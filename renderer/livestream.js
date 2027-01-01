'use strict';
// GĐ21P.3 — BỘ LẤY HÌNH ĐỂ PHÁT TRỰC TIẾP ở bảng điều khiển (không DOM, không gọi Electron trực tiếp) để test bằng node.
//   Lấy luồng từ NGUỒN CAPTURE DÙNG CHUNG (renderer/capture.js, owner 'live'), cho MediaRecorder tạo WebM (vp8/vp9 + opus) cắt mảnh 1 giây,
//   gửi từng mảnh lên main (`liveChunk`) để main đẩy vào stdin của ffmpeg. Không giữ video trong RAM: mỗi lúc chỉ có mảnh đang gửi.
//
//   const ls = createLiveStreamer({ source, call, MediaRecorder, now, onEnd })
//     source = getCaptureSource() (acquire/release) · call(method, args) = ytp.call · MediaRecorder = window.MediaRecorder (cần isTypeSupported)
//     onEnd(info) gọi MỘT lần khi buổi phát kết thúc vì bất cứ lý do gì (kể cả do người dùng bấm dừng): { why, msg, ms }
//                 why: user · lost · recorder · write · + các lý do của main (idle · quit · overflow · noh264 · badin · net · drop · refused · exit · spawn)
//   await ls.start() -> { ok:true, audio, bps } | { ok:false, why, text }     why: running · busy · mime · recorder · nokey · none · usermissing · run · noh264 · noaac · spawn · + lý do của nguồn capture
//   await ls.stop()  -> { ok:true, why:'user', ms } | { ok:false, why:'idle' }
//   ls.state()       -> { running, ms, gen, sent (byte đã gửi), audio }
//   pickMime(isTypeSupported) -> { mime } | null       failText(why) -> chữ báo người dùng
//
// Nối lại: main tăng `gen` mỗi khi ffmpeg được chạy lại (mất mạng...). ffmpeg mới cần ĐẦU WebM mới, nên thấy `gen` tăng thì bộ này dừng
// MediaRecorder cũ và tạo MediaRecorder mới trên cùng luồng (mảnh đầu của nó có tiêu đề). Mảnh gửi trong lúc chờ nối lại bị main bỏ.
// Thứ tự: xin luồng → tạo MediaRecorder → bảo main chạy ffmpeg → mới bắt đầu lấy hình. Hỏng ở bước nào cũng nhả luồng.
(function (root) {
  const OWNER = 'live';
  const SLICE_MS = 1000;
  const STOP_WAIT_MS = 3000;
  const ABPS = 128000;
  const BPS_MIN = 6000000, BPS_MAX = 16000000;   // luồng trung gian (cục bộ) phải ĐẸP HƠN luồng phát đi: ffmpeg mã hoá lại xuống kbps của YouTube
  // vp8 trước: nhẹ CPU nhất khi mã hoá thời gian thực (ffmpeg sẽ mã hoá lại bằng x264 nên không cần vp9).
  const MIMES = ['video/webm;codecs=vp8,opus', 'video/webm;codecs=vp9,opus', 'video/webm;codecs=vp8', 'video/webm'];

  function pickMime(isSupported) {
    const ok = m => { try { return typeof isSupported === 'function' && isSupported(m) === true; } catch (e) { return false; } };
    for (const m of MIMES) if (ok(m)) return { mime: m };
    return null;
  }
  /** Tốc độ luồng trung gian theo kbps phát đi: gấp đôi, trong khoảng 6–16 Mbps. */
  function interBps(kbps) {
    const k = Number(kbps);
    return Math.min(BPS_MAX, Math.max(BPS_MIN, Number.isFinite(k) && k > 0 ? Math.round(k * 2000) : BPS_MIN));
  }
  function failText(why) {
    switch (why) {
      case 'license': return 'Đây là tính năng Pro. Hãy dùng thử hoặc nhập Key.';
      case 'running': return 'Đang phát trực tiếp rồi.';
      case 'busy': return 'Đang bắt đầu phát, đợi một chút.';
      case 'mime': return 'Máy này không tạo được luồng WebM để phát trực tiếp.';
      case 'recorder': return 'Bộ lấy hình gặp lỗi nên buổi phát dừng.';
      case 'nokey': return 'Chưa có khoá luồng cho nơi phát đã chọn.';
      case 'none': return 'Không tìm thấy ffmpeg.exe. Hãy chọn file ffmpeg.exe hoặc để vào thư mục bin.';
      case 'usermissing': return 'File ffmpeg.exe đã chọn không còn nữa. Hãy chọn lại.';
      case 'run': return 'Không chạy được ffmpeg.';
      case 'noh264': return 'ffmpeg này không có bộ mã hoá H.264 (libx264). Hãy dùng bản ffmpeg "full" hoặc "essentials".';
      case 'noaac': return 'ffmpeg này không có bộ mã hoá âm thanh AAC.';
      case 'spawn': return 'Không chạy được ffmpeg.';
      case 'lost': return 'Màn LED đã đóng nên buổi phát dừng.';
      case 'write': return 'Mất liên lạc với bộ phát nên buổi phát dừng.';
      default: return 'Không bắt đầu được phát trực tiếp.';
    }
  }
  function srcFailText(why) {
    try { if (typeof module !== 'undefined' && module.exports && typeof require === 'function') return require('./capture').failText(why); } catch (e) { /* rơi xuống */ }
    try { if (typeof root.captureFailText === 'function') return root.captureFailText(why); } catch (e) { /* rơi xuống */ }
    return failText(why);
  }

  function createLiveStreamer(env) {
    env = env || {};
    const now = () => { try { const t = typeof env.now === 'function' ? env.now() : Date.now(); return Number.isFinite(t) ? t : Date.now(); } catch (e) { return Date.now(); } };
    const call = async (m, a) => { try { return await env.call(m, a || []); } catch (e) { return null; } };
    const stopWait = Number.isFinite(env.stopWaitMs) && env.stopWaitMs > 0 ? env.stopWaitMs : STOP_WAIT_MS;
    const setT = typeof env.setTimeout === 'function' ? env.setTimeout : (f, ms) => setTimeout(f, ms);
    const clrT = typeof env.clearTimeout === 'function' ? env.clearTimeout : t => clearTimeout(t);
    let run = null, starting = false;   // run: { id, mkMR, gen, seg, t0, sent, audio, why, finish, restarting }

    function emit(info) { if (typeof env.onEnd === 'function') { try { env.onEnd(info); } catch (e) { /* bỏ qua */ } } }

    /** Một ĐOẠN = một MediaRecorder gắn với một `gen`. Mảnh gửi lên main theo ĐÚNG THỨ TỰ; main đáp `gen` mới thì r.regen() */
    function newSeg(r, mr, gen) {
      const g = { mr, gen, queue: Promise.resolve(), stopped: null };
      g.stopped = new Promise(res => { mr.onstop = () => res(); mr.onerror = () => { if (r.seg === g) finish(r, 'recorder'); }; });
      mr.ondataavailable = e => {
        const blob = e && e.data;
        if (!blob || !(blob.size > 0)) return;
        g.queue = g.queue.then(async () => {
          if (r.finish || r.seg !== g) return;               // phiên đã kết thúc hoặc đoạn này đã bị thay thì bỏ mảnh
          let buf = null; try { buf = await blob.arrayBuffer(); } catch (err) { buf = null; }
          if (!buf || r.finish || r.seg !== g) return;
          const res = await call('liveChunk', [r.id, g.gen, buf]);
          if (r.finish) return;
          if (!res) { finish(r, 'write'); return; }
          if (res.ok === false) { finish(r, res.why === 'ended' && res.end ? res.end.why : 'write', res.end && res.end.msg); return; }
          if (!res.wait && !res.stale) r.sent += buf.byteLength || blob.size;
          if (Number.isFinite(res.gen) && res.gen > g.gen) regen(r, res.gen);   // ffmpeg đã được chạy lại: cần đầu WebM mới
        });
      };
      return g;
    }
    async function stopSeg(g) {
      try { if (g.mr.state !== 'inactive') g.mr.stop(); } catch (e) { /* bỏ qua */ }
      let timer; const cap = new Promise(res => { timer = setT(res, stopWait); });
      try { await Promise.race([g.stopped, cap]); } finally { clrT(timer); }
      try { await g.queue; } catch (e) { /* bỏ qua */ }
    }
    /** MediaRecorder mới (đầu WebM mới) cho `gen` mới. Mới chạy TRƯỚC rồi mới dừng cái cũ. */
    function regen(r, gen) {
      if (r.finish || r.restarting || gen <= r.seg.gen) return r.restarting;
      const p = (async () => {
        const old = r.seg;
        let mr = null; try { mr = r.mkMR(); } catch (e) { finish(r, 'recorder'); return; }
        const g = newSeg(r, mr, gen);
        r.seg = g;                                           // từ giờ mảnh của đoạn cũ bị bỏ
        try { mr.start(SLICE_MS); } catch (e) { finish(r, 'recorder'); return; }
        try { if (old.mr.state !== 'inactive') old.mr.stop(); } catch (e) { /* bỏ qua */ }
      })();
      r.restarting = p; p.then(() => { if (r.restarting === p) r.restarting = null; }, () => { if (r.restarting === p) r.restarting = null; });
      return p;
    }

    /** Kết thúc đúng một lần: dừng MediaRecorder, báo main dừng ffmpeg (nếu main chưa tự kết thúc), nhả luồng, báo onEnd. */
    function finish(r, why, msg) {
      if (r.finish) return r.finish;
      r.why = why;
      r.finish = (async () => {
        if (run === r) run = null;
        const mainEnded = !['user', 'lost', 'recorder', 'write'].includes(why);   // lý do của main (idle, refused, drop...) = main đã tự kết thúc rồi
        await stopSeg(r.seg);
        let res = null;
        if (!mainEnded) res = await call('liveStop', [r.id, why === 'user' || why === 'lost' || why === 'recorder' ? why : 'user']);
        try { env.source.release(OWNER); } catch (e) { /* bỏ qua */ }
        const info = { why, msg: msg || (why === 'user' ? '' : failText(why)), ms: Math.max(0, now() - r.t0) };
        if (res && res.ok === false && res.why === 'ended') info.msg = info.msg || '';
        emit(info);
        return info;
      })();
      return r.finish;
    }

    async function start() {
      if (run) return { ok: false, why: 'running', text: failText('running') };
      if (starting) return { ok: false, why: 'busy', text: failText('busy') };
      starting = true;
      let got = false;
      try {
        const MR = env.MediaRecorder;
        const pick = MR && pickMime(MR.isTypeSupported ? m => MR.isTypeSupported(m) : null);
        if (!pick) return { ok: false, why: 'mime', text: failText('mime') };
        const a = await env.source.acquire(OWNER, { onLost: () => { if (run) finish(run, 'lost'); } });
        if (!a || !a.ok) { const why = (a && a.why) || 'failed'; return { ok: false, why, text: srcFailText(why) }; }
        got = true;
        const cfg = await call('getLive', []);
        const bps = interBps(cfg && cfg.kbps), audio = a.stream.getAudioTracks().length > 0;
        const mkMR = () => { const o = { mimeType: pick.mime, videoBitsPerSecond: bps }; if (audio) o.audioBitsPerSecond = ABPS; return new MR(a.stream, o); };
        let mr = null; try { mr = mkMR(); } catch (e) { return { ok: false, why: 'recorder', text: failText('recorder') }; }
        const s = await call('liveStart', [{ audio: audio ? 'input' : 'silent' }]);
        if (!s || s.ok !== true) { const why = (s && s.why) || 'run'; return { ok: false, why, text: failText(why) }; }
        const r = { id: s.id, mkMR, seg: null, t0: now(), sent: 0, audio, why: '', finish: null, restarting: null };
        r.seg = newSeg(r, mr, s.gen);
        run = r;
        try { mr.start(SLICE_MS); } catch (e) {
          run = null; await call('liveStop', [s.id, 'recorder']); return { ok: false, why: 'recorder', text: failText('recorder') };
        }
        got = false;
        return { ok: true, audio, bps };
      } finally {
        if (got) { try { env.source.release(OWNER); } catch (e) { /* bỏ qua */ } }
        starting = false;
      }
    }

    async function stop() {
      const r = run;
      if (!r) return { ok: false, why: 'idle' };
      const info = await finish(r, 'user');
      return Object.assign({ ok: true }, info);
    }
    function state() {
      if (!run) return { running: false, ms: 0, gen: 0, sent: 0, audio: false };
      return { running: true, ms: Math.max(0, now() - run.t0), gen: run.seg.gen, sent: run.sent, audio: run.audio };
    }
    return { start, stop, state };
  }

  const api = { SLICE_MS, BPS_MIN, BPS_MAX, MIMES, pickMime, interBps, failText, createLiveStreamer };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else {
    Object.assign(root, { createLiveStreamer, liveFailText: failText });
    let inst = null;
    /** Bản dùng chung của bảng điều khiển (tạo lúc cần đầu tiên). Chưa có nút/hộp: 21P.4 gắn giao diện. */
    root.getLiveStreamer = onEnd => {
      if (!inst) inst = createLiveStreamer({ source: root.getCaptureSource(), call: (m, a) => root.ytp.call(m, a), MediaRecorder: root.MediaRecorder, onEnd: i => { if (typeof inst.onEnd === 'function') inst.onEnd(i); } });
      if (typeof onEnd === 'function') inst.onEnd = onEnd;
      return inst;
    };
  }
})(typeof window !== 'undefined' ? window : globalThis);
