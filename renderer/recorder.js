'use strict';
// GĐ21G.2 — BỘ GHI ở bảng điều khiển (không DOM, không gọi Electron trực tiếp) để test bằng node.
//   Lấy luồng từ NGUỒN CAPTURE DÙNG CHUNG (renderer/capture.js, owner 'record'), cho MediaRecorder cắt mảnh 1 giây,
//   gửi từng mảnh lên main (`recChunk`) để nối thẳng vào file. Không giữ video trong RAM: mỗi lúc chỉ có mảnh đang gửi.
//
//   const rec = createRecorder({ source, call, MediaRecorder, now, onStop })
//     source         = getCaptureSource() (acquire/release)
//     call(method, args) = ytp.call
//     MediaRecorder  = window.MediaRecorder (cần isTypeSupported)
//     onStop(info)   gọi MỘT lần khi bản ghi kết thúc vì bất cứ lý do gì (kể cả do người dùng bấm dừng):
//                    { why, file, bytes, ms, removed, total, parts } ; why: user · lost · write · recorder · cut
//                    file/bytes = file CUỐI; total = tổng mọi file; parts = [{file,bytes}] các file đã ghi; ms = cả phiên
//     onCut(info)    (GĐ21G.3) mỗi lần tự cắt sang file mới: { file (file vừa đóng), bytes, next (file mới), index (số thứ tự file mới, từ 2) }
//   await rec.start({ bps, cutMin }) -> { ok:true, file, mime, ext, audio, bps, cutMin } | { ok:false, why, text }   cutMin 0 = không cắt, 1..240 phút
//   await rec.startConfigured() = đọc `getRec` ở main (chất lượng + tự cắt) rồi start
//   await rec.stop()          -> { ok:true, why:'user', file, bytes, ms } | { ok:false, why:'idle' }
//   rec.state()               -> { running, file, bytes (file hiện tại), total (mọi file), ms (cả phiên), segMs (file hiện tại), segs, cutMs, mime, ext, audio }
//   pickMime(isTypeSupported) -> { mime, ext }   MP4 `avc1` nếu máy hỗ trợ, không thì WebM
//   failText(why)             -> chữ báo người dùng.  why: running · busy · dir · ext · open · mime · recorder · write · lost · cut
//
// Thứ tự: xin luồng → tạo MediaRecorder → mở file ở main → mới bắt đầu ghi. Hỏng ở bước nào cũng nhả luồng, không để lại file rỗng.
(function (root) {
  const OWNER = 'record';
  const SLICE_MS = 1000;
  const STOP_WAIT_MS = 3000;
  const BPS_MIN = 500000, BPS_MAX = 50000000, BPS_DEFAULT = 8000000;
  const ABPS = 128000;
  const CUT_MAX = 240;
  // Thứ tự ưu tiên: MP4 (H.264) trước; WebM khi máy không có bộ mã H.264.
  const MIMES = [
    { mime: 'video/mp4;codecs=avc1.640028,mp4a.40.2', ext: 'mp4' },
    { mime: 'video/mp4;codecs=avc1,mp4a.40.2', ext: 'mp4' },
    { mime: 'video/mp4;codecs=avc1', ext: 'mp4' },
    { mime: 'video/webm;codecs=vp9,opus', ext: 'webm' },
    { mime: 'video/webm;codecs=vp8,opus', ext: 'webm' },
    { mime: 'video/webm', ext: 'webm' }
  ];

  function pickMime(isSupported) {
    const ok = m => { try { return typeof isSupported === 'function' && isSupported(m) === true; } catch (e) { return false; } };
    for (const c of MIMES) if (ok(c.mime)) return { mime: c.mime, ext: c.ext };
    return null;
  }
  function normBps(v) {
    const n = Number(v);
    if (!Number.isFinite(n) || n <= 0) return BPS_DEFAULT;
    return Math.min(BPS_MAX, Math.max(BPS_MIN, Math.round(n)));
  }
  /** Tự cắt file mỗi N phút: 0 = tắt; 1..CUT_MAX = N phút (số lạ về 0). */
  function normCutMin(v) {
    const n = Number(v);
    if (!Number.isFinite(n) || n < 1) return 0;
    return Math.min(CUT_MAX, Math.round(n));
  }
  function failText(why) {
    switch (why) {
      case 'license': return 'Đây là tính năng Pro. Hãy dùng thử hoặc nhập Key.';
      case 'running': return 'Đang ghi hình rồi.';
      case 'busy': return 'Đang bắt đầu ghi, đợi một chút.';
      case 'dir': return 'Không tạo được thư mục lưu video.';
      case 'ext': case 'mime': return 'Máy này không ghi được định dạng video nào (thiếu bộ mã MP4/WebM).';
      case 'open': return 'Không mở được file để ghi.';
      case 'write': return 'Ghi file thất bại (đầy ổ đĩa hoặc mất ổ lưu?). Bản ghi đã dừng, phần đã ghi vẫn còn.';
      case 'lost': return 'Màn LED đã đóng nên bản ghi dừng. Phần đã ghi vẫn còn.';
      case 'recorder': return 'Bộ ghi hình gặp lỗi nên bản ghi dừng. Phần đã ghi vẫn còn.';
      case 'cut': return 'Không mở được file mới khi tự cắt file nên bản ghi dừng. Các file đã ghi vẫn còn.';
      default: return 'Không bắt đầu được ghi hình.';
    }
  }

  /** Chữ báo khi XIN LUỒNG hỏng (notv · nowin · denied...) dùng lại câu của nguồn capture: một chỗ duy nhất giữ các câu này. */
  function srcFailText(why) {
    try { if (typeof module !== 'undefined' && module.exports && typeof require === 'function') return require('./capture').failText(why); } catch (e) { /* rơi xuống */ }
    try { if (typeof root.captureFailText === 'function') return root.captureFailText(why); } catch (e) { /* rơi xuống */ }
    return failText(why);
  }

  function createRecorder(env) {
    env = env || {};
    const now = () => { try { const t = typeof env.now === 'function' ? env.now() : Date.now(); return Number.isFinite(t) ? t : Date.now(); } catch (e) { return Date.now(); } };
    const call = async (m, a) => { try { return await env.call(m, a || []); } catch (e) { return null; } };
    const stopWait = Number.isFinite(env.stopWaitMs) && env.stopWaitMs > 0 ? env.stopWaitMs : STOP_WAIT_MS;   // test rút ngắn
    const minuteMs = Number.isFinite(env.minuteMs) && env.minuteMs > 0 ? env.minuteMs : 60000;                 // test rút "1 phút" còn vài chục ms
    const setT = typeof env.setTimeout === 'function' ? env.setTimeout : (f, ms) => setTimeout(f, ms);
    const clrT = typeof env.clearTimeout === 'function' ? env.clearTimeout : t => clearTimeout(t);
    // r = một PHIÊN ghi (có thể gồm nhiều file khi tự cắt); g = một ĐOẠN = một MediaRecorder + một file ở main.
    let run = null;            // phiên: { mkMR, mime, ext, audio, t0, cutMs, segs, parts:[{file,bytes}], seg:g, cutTimer, cutting, why, finish }
    let starting = false;

    function emit(info) { if (typeof env.onStop === 'function') { try { env.onStop(info); } catch (e) { /* bỏ qua */ } } }
    function emitCut(info) { if (typeof env.onCut === 'function') { try { env.onCut(info); } catch (e) { /* bỏ qua */ } } }

    /** Tạo một đoạn quanh `mr` (chưa chạy). Mảnh tới trước khi file mở xong thì ĐỢI (g.ready) rồi mới gửi, đúng thứ tự. */
    function newSeg(r, mr) {
      const g = { id: '', file: '', mr, t0: now(), bytes: 0, queue: Promise.resolve(), failed: false, stopped: null, ready: null, open: null };
      g.ready = new Promise(res => { g.open = res; });
      g.stopped = new Promise(res => {
        mr.onstop = () => res();
        mr.onerror = () => { finish(r, 'recorder'); };
      });
      // Mảnh đến thì xếp hàng gửi lên main ĐÚNG THỨ TỰ; gửi hỏng thì chốt bản ghi.
      mr.ondataavailable = e => {
        const blob = e && e.data;
        if (!blob || !(blob.size > 0)) return;
        g.queue = g.queue.then(async () => {
          await g.ready;
          if (g.failed || !g.id) return;                       // đã hỏng (hoặc file chưa mở được) thì không gửi tiếp mảnh sau
          let buf = null; try { buf = await blob.arrayBuffer(); } catch (err) { buf = null; }
          const res = buf ? await call('recChunk', [g.id, buf]) : null;
          if (res && res.ok) g.bytes = res.bytes;
          else { g.failed = true; if (!r.finish) finish(r, 'write'); }
        });
      };
      return g;
    }
    /** Dừng MediaRecorder của đoạn `g`, chờ mảnh cuối vào hàng đợi (treo thì thôi) rồi chờ gửi hết. */
    async function stopSeg(g) {
      try { if (g.mr.state !== 'inactive') g.mr.stop(); } catch (e) { /* bỏ qua */ }
      let timer; const cap = new Promise(res => { timer = setT(res, stopWait); });
      try { await Promise.race([g.stopped, cap]); } finally { clrT(timer); }   // 'stop' của MediaRecorder (mảnh cuối đã vào hàng đợi)
      g.open();                                                               // chưa mở được file thì thả hàng đợi (mảnh bị bỏ)
      try { await g.queue; } catch (e) { /* lỗi đã ghi nhận */ }
    }
    const partsTotal = r => r.parts.reduce((a, p) => a + p.bytes, 0);

    /** Kết thúc phiên `r` đúng một lần: đợi lượt cắt dở (nếu có), dừng đoạn hiện tại, đóng file ở main, nhả luồng. */
    function finish(r, why) {
      if (r.finish) return r.finish;
      r.why = why;
      r.finish = (async () => {
        if (run === r) run = null;                          // từ giờ bắt đầu bản ghi mới được
        if (r.cutTimer) { clrT(r.cutTimer); r.cutTimer = null; }
        try { await r.cutting; } catch (e) { /* lượt cắt hỏng đã tự chốt */ }
        const g = r.seg;
        await stopSeg(g);
        const res = g.id ? await call('recStop', [g.id]) : null;
        try { env.source.release(OWNER); } catch (e) { /* bỏ qua */ }
        if (g.failed && why === 'user') why = 'write';       // bấm dừng nhưng mảnh cuối ghi hỏng: báo thật, đừng báo "xong"
        const removed = !!(res && res.removed);
        const file = (res && res.file) || g.file, bytes = res && res.ok ? res.bytes : g.bytes;
        if (g.id && !removed && bytes > 0) r.parts.push({ file, bytes });
        const last = r.parts[r.parts.length - 1];
        // `file`/`bytes` = file CUỐI; `total` = mọi file; `parts` = danh sách file đã ghi (đoạn cuối rỗng bị xoá thì không có trong đó).
        const info = last
          ? { why, file: last.file, bytes: last.bytes, ms: Math.max(0, now() - r.t0), removed: false, total: partsTotal(r), parts: r.parts.slice() }
          : { why, file: file || '', bytes: 0, ms: Math.max(0, now() - r.t0), removed, total: 0, parts: [] };
        emit(info);
        return info;
      })();
      return r.finish;
    }

    /** Hẹn lượt cắt kế tiếp (nếu bật tự cắt). */
    function scheduleCut(r) {
      if (!r.cutMs || r.finish) return;
      r.cutTimer = setT(() => { r.cutTimer = null; cutNow(r); }, r.cutMs);
    }
    /**
     * Tự cắt file: MediaRecorder MỚI bắt đầu ngay trên cùng luồng (mảnh của nó đợi file mở xong), rồi mới dừng + đóng file cũ và mở file mới ở main.
     * Nhờ vậy chỗ nối chỉ hụt vài khung hình. Hỏng ở đâu thì chốt cả phiên, các file đã đóng vẫn còn.
     */
    function cutNow(r) {
      if (r.finish || r.cutting) return r.cutting;
      const p = (async () => {
        const old = r.seg;
        let mr2 = null;
        try { mr2 = r.mkMR(); } catch (e) { finish(r, 'recorder'); return; }
        const g2 = newSeg(r, mr2);
        try { mr2.start(SLICE_MS); } catch (e) { g2.failed = true; g2.open(); finish(r, 'recorder'); return; }
        await stopSeg(old);
        const res = old.id ? await call('recStop', [old.id]) : null;
        const oldBytes = res && res.ok ? res.bytes : old.bytes, oldFile = (res && res.file) || old.file;
        if (old.id && !(res && res.removed) && oldBytes > 0) r.parts.push({ file: oldFile, bytes: oldBytes });
        r.seg = g2;                                           // từ giờ đoạn mới là đoạn hiện tại (hỏng thì finish dừng đúng nó)
        if (old.failed) { g2.failed = true; g2.open(); finish(r, 'write'); return; }
        const s = await call('recStart', [{ ext: r.ext, cont: true }]);
        if (!s || s.ok !== true) { g2.failed = true; g2.open(); finish(r, 'cut'); return; }
        g2.id = s.id; g2.file = s.file; g2.open();
        r.segs++;
        emitCut({ file: oldFile, bytes: oldBytes, next: s.file, index: r.segs });
        scheduleCut(r);
      })();
      r.cutting = p;
      p.then(() => { if (r.cutting === p) r.cutting = null; }, () => { if (r.cutting === p) r.cutting = null; });
      return p;
    }

    /** opts: { bps, cutMin }  — cutMin 0/không có = không tự cắt; 1..240 = cắt file mỗi N phút. */
    async function start(opts) {
      if (run) return { ok: false, why: 'running', text: failText('running') };
      if (starting) return { ok: false, why: 'busy', text: failText('busy') };
      starting = true;
      let got = null;
      try {
        const MR = env.MediaRecorder;
        const pick = MR && pickMime(MR.isTypeSupported ? m => MR.isTypeSupported(m) : null);
        if (!pick) return { ok: false, why: 'mime', text: failText('mime') };

        // 1) luồng chung (cửa sổ TV + tiếng loa). Mất luồng giữa chừng → chốt bản ghi.
        const a = await env.source.acquire(OWNER, { onLost: () => { if (run) finish(run, 'lost'); } });
        if (!a || !a.ok) { const why = (a && a.why) || 'failed'; return { ok: false, why, text: srcFailText(why) }; }
        got = a;

        // 2) MediaRecorder (chưa chạy)
        const audio = a.stream.getAudioTracks().length > 0;
        const bps = normBps(opts && opts.bps), cutMin = normCutMin(opts && opts.cutMin);
        const mkMR = () => {
          const o = { mimeType: pick.mime, videoBitsPerSecond: bps };
          if (audio) o.audioBitsPerSecond = ABPS;
          return new MR(a.stream, o);
        };
        let mr = null;
        try { mr = mkMR(); } catch (e) { env.source.release(OWNER); got = null; return { ok: false, why: 'recorder', text: failText('recorder') }; }

        // 3) file ở main
        const s = await call('recStart', [{ ext: pick.ext }]);
        if (!s || s.ok !== true) { env.source.release(OWNER); got = null; const why = (s && s.why) || 'open'; return { ok: false, why, text: failText(why) }; }

        const r = { mkMR, mime: pick.mime, ext: pick.ext, audio, t0: now(), cutMs: cutMin * minuteMs, segs: 1, parts: [], seg: null, cutTimer: null, cutting: null, why: '', finish: null };
        const g = newSeg(r, mr); g.id = s.id; g.file = s.file; g.open(); r.seg = g;
        run = r;
        try { mr.start(SLICE_MS); } catch (e) {
          run = null; await call('recStop', [s.id]); env.source.release(OWNER); got = null;
          return { ok: false, why: 'recorder', text: failText('recorder') };
        }
        scheduleCut(r);
        got = null;
        return { ok: true, file: s.file, mime: pick.mime, ext: pick.ext, audio, bps, cutMin };
      } finally {
        if (got) { try { env.source.release(OWNER); } catch (e) { /* bỏ qua */ } }
        starting = false;
      }
    }

    /** Bắt đầu theo Cài đặt Ghi hình đã lưu ở main (`getRec`): chất lượng + tự cắt. Không đọc được cài đặt thì dùng mặc định (8 Mbps, không cắt). */
    async function startConfigured() {
      const c = await call('getRec', []);
      return start({ bps: c && c.bps, cutMin: c && c.rec && c.rec.cutMin });
    }

    async function stop() {
      const r = run;
      if (!r) return { ok: false, why: 'idle' };
      const info = await finish(r, 'user');
      return Object.assign({ ok: true }, info);
    }

    function state() {
      if (!run) return { running: false, file: '', bytes: 0, total: 0, ms: 0, segMs: 0, segs: 0, cutMs: 0, mime: '', ext: '', audio: false };
      const g = run.seg, t = now();
      return { running: true, file: g.file || (run.parts.length ? run.parts[run.parts.length - 1].file : ''), bytes: g.bytes, total: partsTotal(run) + g.bytes, ms: Math.max(0, t - run.t0), segMs: Math.max(0, t - g.t0), segs: run.segs, cutMs: run.cutMs, mime: run.mime, ext: run.ext, audio: run.audio };
    }

    return { start, startConfigured, stop, state };
  }

  const api = { SLICE_MS, BPS_MIN, BPS_MAX, BPS_DEFAULT, CUT_MAX, MIMES, pickMime, normBps, normCutMin, failText, createRecorder };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else {
    Object.assign(root, { createRecorder, recorderFailText: failText, recorderPickMime: pickMime });   // pickMime dùng chung cho Replay (21R.2)
    let inst = null;
    /** Bản dùng chung của bảng điều khiển (tạo lúc cần đầu tiên). Chưa có nút/menu: 21G.4 sẽ gắn giao diện. */
    root.getRecorder = (onStop, onCut) => {
      if (!inst) inst = createRecorder({ source: root.getCaptureSource(), call: (m, a) => root.ytp.call(m, a), MediaRecorder: root.MediaRecorder, onStop: i => { if (typeof inst.onStop === 'function') inst.onStop(i); }, onCut: i => { if (typeof inst.onCut === 'function') inst.onCut(i); } });
      if (typeof onStop === 'function') inst.onStop = onStop;
      if (typeof onCut === 'function') inst.onCut = onCut;
      return inst;
    };
  }
})(typeof window !== 'undefined' ? window : globalThis);
