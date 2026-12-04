'use strict';
// GĐ21R.2 — BỘ ĐỆM PHÁT LẠI (Replay) ở bảng điều khiển (không DOM, không gọi Electron trực tiếp) để test bằng node.
//   Lấy luồng từ NGUỒN CAPTURE DÙNG CHUNG (renderer/capture.js, owner 'replay') — cùng luồng với Ghi hình, không mở thêm luồng thứ hai.
//   ⚠️ Các mảnh `MediaRecorder` sau mảnh đầu KHÔNG tự phát được riêng, nên không cắt tuỳ ý giữa dòng: ghi theo ĐOẠN 2 GIÂY,
//   MỖI ĐOẠN MỘT MediaRecorder RIÊNG (tự đầy đủ, phát được một mình); giữ N đoạn gần nhất bằng Blob trong RAM, đoạn cũ nhất bị bỏ (vòng).
//   Đánh đổi: chỗ nối đoạn có thể hụt/trùng vài khung hình; \"5 giây vừa qua\" làm tròn LÊN theo đoạn 2 giây (3 đoạn = 6 giây).
//
//   const rb = createReplayBuffer({ source, MediaRecorder, Blob, now, setTimeout, clearTimeout, onStop })
//     source        = getCaptureSource() (acquire/release)
//     onStop(info)  gọi MỘT lần khi bộ đệm dừng vì bất cứ lý do gì (kể cả người dùng tắt): { why, ms, segs, bytes }  why: user · lost · recorder
//                   segs/bytes = số đoạn / dung lượng đã GIẢI PHÓNG lúc dừng
//   await rb.start({ bufSec, bps }) -> { ok:true, mime, ext, audio, bufSec, bps, segMs } | { ok:false, why, text }
//        bufSec 10–60 (mặc định 30) = số giây tối đa giữ lại; bps 1–20 Mbps (mặc định 8)
//   await rb.stop()   -> { ok:true, why:'user', segs, bytes } | { ok:false, why:'idle' }   Tắt là GIẢI PHÓNG bộ đệm NGAY và nhả luồng
//   rb.clear()        -> số đoạn đã xoá (vẫn chạy, bắt đầu đệm lại từ đầu)
//   rb.state()        -> { running, ms, sec (làm tròn), segs, bytes, bufSec, maxSegs, mime, ext, audio, oldestAt }   ms = tổng thời lượng các đoạn ĐÃ XONG
//   rb.select({ lastSec })  -> { ok:true, blobs:[Blob...], segs, ms, short } | { ok:false, why }   N giây gần nhất (làm tròn lên theo đoạn); short = bộ đệm chưa đủ N giây
//   rb.select({ fromTs })   -> như trên, từ ĐOẠN CHỨA mốc thời gian `fromTs` (cùng đồng hồ `now`) trở đi
//        why: off · empty · old (mốc đã rớt khỏi bộ đệm: KHÔNG phát bậy) · wait (mốc nằm trong đoạn đang ghi dở, đợi ≤ 2 giây) · nomark
//   failText(why) -> chữ báo người dùng.  why: off · empty · old · wait · nomark · running · busy · mime · recorder · lost (+ các lý do của nguồn capture)
//
// Thứ tự: xin luồng → tạo MediaRecorder đầu tiên → mới chạy. Đoạn mới LUÔN chạy trước khi đoạn cũ dừng (chỗ nối trùng nhẹ, không hụt dài).
(function (root) {
  const OWNER = 'replay';
  const SEG_MS = 2000;
  const BUF_MIN = 10, BUF_MAX = 60, BUF_DEF = 30;
  const BPS_MIN = 1000000, BPS_MAX = 20000000, BPS_DEF = 8000000, ABPS = 128000;
  const MIN_SEG_MS = 500;                       // đoạn ngắn hơn thế (vừa tạo đã dừng) bỏ đi
  const MAX_BYTES = 256 * 1024 * 1024;          // chốt an toàn RAM: bitrate cao + 60 giây vẫn không vượt (20 Mbps × 60 giây ≈ 150 MB)
  const STOP_WAIT_MS = 3000;

  const clampInt = (v, lo, hi, def) => { const n = (typeof v === 'number' || (typeof v === 'string' && v.trim() !== '')) ? Number(v) : NaN; return Number.isFinite(n) ? Math.min(hi, Math.max(lo, Math.round(n))) : def; };
  const normBufSec = v => clampInt(v, BUF_MIN, BUF_MAX, BUF_DEF);
  const normBps = v => clampInt(v, BPS_MIN, BPS_MAX, BPS_DEF);

  function pickMime(isSupported) {
    try { if (typeof module !== 'undefined' && module.exports && typeof require === 'function') return require('./recorder').pickMime(isSupported); } catch (e) { /* rơi xuống */ }
    try { if (typeof root.recorderPickMime === 'function') return root.recorderPickMime(isSupported); } catch (e) { /* rơi xuống */ }
    return null;
  }
  function srcFailText(why) {
    try { if (typeof module !== 'undefined' && module.exports && typeof require === 'function') return require('./capture').failText(why); } catch (e) { /* rơi xuống */ }
    try { if (typeof root.captureFailText === 'function') return root.captureFailText(why); } catch (e) { /* rơi xuống */ }
    return failText(why);
  }
  function failText(why) {
    switch (why) {
      case 'off': return 'Bộ đệm phát lại đang tắt.';
      case 'empty': return 'Bộ đệm chưa có hình, đợi vài giây.';
      case 'old': return 'Điểm đánh dấu đã quá cũ.';
      case 'wait': return 'Điểm đánh dấu còn quá mới, đợi tối đa 2 giây rồi bấm lại.';
      case 'nomark': return 'Chưa đánh dấu điểm.';
      case 'running': return 'Bộ đệm phát lại đang chạy rồi.';
      case 'busy': return 'Đang bật bộ đệm phát lại, đợi một chút.';
      case 'mime': return 'Máy này không ghi được định dạng video nào (thiếu bộ mã MP4/WebM).';
      case 'recorder': return 'Bộ ghi hình gặp lỗi nên bộ đệm phát lại dừng.';
      case 'lost': return 'Màn LED đã đóng nên bộ đệm phát lại dừng.';
      default: return 'Không bật được bộ đệm phát lại.';
    }
  }

  function createReplayBuffer(env) {
    env = env || {};
    const now = () => { try { const t = typeof env.now === 'function' ? env.now() : Date.now(); return Number.isFinite(t) ? t : Date.now(); } catch (e) { return Date.now(); } };
    const stopWait = Number.isFinite(env.stopWaitMs) && env.stopWaitMs > 0 ? env.stopWaitMs : STOP_WAIT_MS;
    const segMs = Number.isFinite(env.segMs) && env.segMs >= 100 ? env.segMs : SEG_MS;                      // test rút ngắn
    const setT = typeof env.setTimeout === 'function' ? env.setTimeout : (f, ms) => setTimeout(f, ms);
    const clrT = typeof env.clearTimeout === 'function' ? env.clearTimeout : t => clearTimeout(t);
    const MR = env.MediaRecorder;
    const BlobCtor = env.Blob || (typeof Blob !== 'undefined' ? Blob : null);
    let run = null, starting = false;

    function emit(info) { if (typeof env.onStop === 'function') { try { env.onStop(info); } catch (e) { /* bỏ qua */ } } }
    const fail = why => ({ ok: false, why, text: failText(why) });

    /** Bỏ đoạn cũ nhất tới khi vừa số đoạn tối đa (và không quá trần RAM); luôn giữ ít nhất 1 đoạn. */
    function trim(r) {
      while (r.segs.length > r.maxSegs || (r.segs.length > 1 && r.bytes > MAX_BYTES)) { const s = r.segs.shift(); r.bytes -= s.bytes; }
    }

    /** Một đoạn = một MediaRecorder không cắt mảnh (đoạn dừng thì ra MỘT Blob tự đầy đủ). */
    function newSeg(r) {
      const mr = new MR(r.stream, { mimeType: r.mime, videoBitsPerSecond: r.bps, audioBitsPerSecond: ABPS });
      const g = { mr, t0: now(), parts: [], done: null };
      g.done = new Promise(res => {
        mr.onstop = () => res();
        mr.onerror = () => { res(); if (run === r) finish(r, 'recorder'); };
      });
      mr.ondataavailable = e => { if (e && e.data && e.data.size > 0) g.parts.push(e.data); };
      return g;
    }

    /** Dừng đoạn `g` rồi (nếu bộ đệm còn sống) cất Blob của nó vào vòng. Gọi nối đuôi nhau (r.closeQ) để đoạn vào vòng ĐÚNG THỨ TỰ. */
    async function closeSeg(r, g, t1) {
      try { if (g.mr.state !== 'inactive') g.mr.stop(); } catch (e) { /* bỏ qua */ }
      let timer; const cap = new Promise(res => { timer = setT(res, stopWait); });
      try { await Promise.race([g.done, cap]); } finally { clrT(timer); }
      if (run !== r || r.ended) return;                    // đã tắt / mất luồng: không giữ gì nữa
      if (!g.parts.length || t1 - g.t0 < MIN_SEG_MS) return;
      let blob = null;
      try { blob = g.parts.length === 1 ? g.parts[0] : new BlobCtor(g.parts, { type: r.mime }); } catch (e) { blob = null; }
      g.parts = [];
      if (!blob || !(blob.size > 0)) return;
      r.segs.push({ blob, t0: g.t0, t1, ms: t1 - g.t0, bytes: blob.size }); r.bytes += blob.size; trim(r);
    }

    function schedule(r) {
      if (r.ended) return;
      r.timer = setT(() => rotate(r), Math.max(0, r.nextAt - now()));
    }
    function rotate(r) {
      if (run !== r || r.ended) return;
      r.timer = null;
      const old = r.seg, t1 = now();
      let g = null;
      try { g = newSeg(r); g.mr.start(); } catch (e) { finish(r, 'recorder'); return; }   // đoạn mới chạy TRƯỚC khi đoạn cũ dừng
      r.seg = g;
      r.closeQ = r.closeQ.then(() => closeSeg(r, old, t1));
      r.nextAt += segMs; if (r.nextAt < now()) r.nextAt = now() + segMs;                   // hẹn bù trôi; bị trễ nhiều thì không bắn dồn
      schedule(r);
    }

    /** Kết thúc đúng một lần: GIẢI PHÓNG bộ đệm ngay (đồng bộ), dừng đoạn đang chạy, nhả luồng, báo onStop. */
    function finish(r, why) {
      if (r.finish) return r.finish;
      if (run === r) run = null;                           // từ giờ bật lại được
      r.ended = true;
      if (r.timer) { clrT(r.timer); r.timer = null; }
      const freed = { segs: r.segs.length, bytes: r.bytes };
      r.segs = []; r.bytes = 0;                            // thả Blob ngay, không đợi gì
      r.finish = (async () => {
        const g = r.seg;
        try { if (g && g.mr.state !== 'inactive') g.mr.stop(); } catch (e) { /* bỏ qua */ }
        if (g) { let timer; const cap = new Promise(res => { timer = setT(res, stopWait); }); try { await Promise.race([g.done, cap]); } finally { clrT(timer); } g.parts = []; }
        try { env.source.release(OWNER); } catch (e) { /* bỏ qua */ }
        const info = { why, ms: Math.max(0, now() - r.t0), segs: freed.segs, bytes: freed.bytes };
        emit(info);
        return info;
      })();
      return r.finish;
    }

    async function start(o) {
      if (run) return fail('running');
      if (starting) return fail('busy');
      starting = true;
      try {
        if (typeof MR !== 'function' || !BlobCtor) return fail('mime');
        const pm = pickMime(m => { try { return MR.isTypeSupported(m) === true; } catch (e) { return false; } });
        if (!pm) return fail('mime');
        const bufSec = normBufSec(o && o.bufSec), bps = normBps(o && o.bps);
        const ref = { r: null };
        let a = null;
        try { a = await env.source.acquire(OWNER, { onLost: () => { const r = ref.r; if (r && run === r) finish(r, 'lost'); } }); } catch (e) { a = { ok: false, why: 'failed' }; }
        if (!a || !a.ok) return { ok: false, why: (a && a.why) || 'failed', text: srcFailText(a && a.why) };
        const audio = !!(a.info && a.info.audio);
        const r = { stream: a.stream, mime: pm.mime, ext: pm.ext, bps, bufSec, maxSegs: Math.max(1, Math.ceil(bufSec * 1000 / segMs)), segs: [], bytes: 0, audio,
          t0: now(), seg: null, timer: null, nextAt: 0, ended: false, closeQ: Promise.resolve(), finish: null };
        ref.r = r;
        try { const g = newSeg(r); g.mr.start(); r.seg = g; } catch (e) { try { env.source.release(OWNER); } catch (e2) { /* bỏ qua */ } return fail('recorder'); }
        run = r; r.nextAt = now() + segMs; schedule(r);
        return { ok: true, mime: r.mime, ext: r.ext, audio, bufSec, bps, segMs };
      } finally { starting = false; }
    }

    async function stop() {
      const r = run;
      if (!r) return { ok: false, why: 'idle' };
      const freed = { segs: r.segs.length, bytes: r.bytes };
      await finish(r, 'user');
      return { ok: true, why: 'user', segs: freed.segs, bytes: freed.bytes };
    }

    function clear() {
      const r = run; if (!r) return 0;
      const n = r.segs.length; r.segs = []; r.bytes = 0; return n;
    }

    const sumMs = segs => segs.reduce((a, s) => a + s.ms, 0);
    function state() {
      if (!run) return { running: false, ms: 0, sec: 0, segs: 0, bytes: 0, bufSec: 0, maxSegs: 0, mime: '', ext: '', audio: false, oldestAt: 0 };
      const r = run, ms = sumMs(r.segs);
      return { running: true, ms, sec: Math.round(ms / 1000), segs: r.segs.length, bytes: r.bytes, bufSec: r.bufSec, maxSegs: r.maxSegs, mime: r.mime, ext: r.ext, audio: r.audio, oldestAt: r.segs.length ? r.segs[0].t0 : 0 };
    }

    function pack(pick, wantMs) {
      const ms = sumMs(pick);
      return { ok: true, segs: pick.map(s => ({ t0: s.t0, t1: s.t1, ms: s.ms, bytes: s.bytes })), blobs: pick.map(s => s.blob), ms, short: wantMs != null && ms < wantMs };
    }
    /** Chọn đoạn để phát lại. Không đổi bộ đệm; Blob trả về vẫn thuộc bộ đệm (người dùng phát xong tự thả tham chiếu). */
    function select(q) {
      const r = run; if (!r) return fail('off');
      q = q && typeof q === 'object' ? q : {};
      const segs = r.segs;
      if (q.lastSec != null) {
        const sec = clampInt(q.lastSec, 1, BUF_MAX, 5);
        if (!segs.length) return fail('empty');
        const n = Math.min(segs.length, Math.ceil(sec * 1000 / segMs));
        return pack(segs.slice(-n), sec * 1000);
      }
      const ts = typeof q.fromTs === 'number' ? q.fromTs : NaN;
      if (!Number.isFinite(ts)) return fail('nomark');
      if (!segs.length) return fail(ts < r.t0 ? 'old' : 'empty');
      if (ts < segs[0].t0) return fail('old');             // mốc đã rớt khỏi bộ đệm
      const pick = segs.filter(s => s.t1 > ts);            // đoạn chứa mốc, rồi các đoạn sau nó
      if (!pick.length) return fail('wait');               // mốc nằm trong đoạn đang ghi dở
      return pack(pick, null);
    }

    return { start, stop, clear, state, select };
  }

  const api = { SEG_MS, BUF_MIN, BUF_MAX, BUF_DEF, BPS_MIN, BPS_MAX, BPS_DEF, MAX_BYTES, normBufSec, normBps, failText, createReplayBuffer };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else {
    Object.assign(root, { createReplayBuffer, replayFailText: failText });
    let inst = null;
    /** Bản dùng chung của bảng điều khiển (tạo lúc cần đầu tiên). Chưa có nút/hộp: 21R.3 sẽ gắn giao diện. */
    root.getReplayBuffer = onStop => {
      if (!inst) inst = createReplayBuffer({ source: root.getCaptureSource(), MediaRecorder: root.MediaRecorder, Blob: root.Blob, onStop: i => { if (typeof inst.onStop === 'function') inst.onStop(i); } });
      if (typeof onStop === 'function') inst.onStop = onStop;
      return inst;
    };
  }
})(typeof window !== 'undefined' ? window : globalThis);
