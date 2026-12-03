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
//                    { why, file, bytes, ms, removed } ; why: user · lost · write · recorder
//   await rec.start({ bps })  -> { ok:true, file, mime, ext, audio } | { ok:false, why, text }
//   await rec.stop()          -> { ok:true, why:'user', file, bytes, ms } | { ok:false, why:'idle' }
//   rec.state()               -> { running, file, bytes, ms, mime, ext, audio }
//   pickMime(isTypeSupported) -> { mime, ext }   MP4 `avc1` nếu máy hỗ trợ, không thì WebM
//   failText(why)             -> chữ báo người dùng.  why: running · busy · dir · ext · open · mime · recorder · write · lost
//
// Thứ tự: xin luồng → tạo MediaRecorder → mở file ở main → mới bắt đầu ghi. Hỏng ở bước nào cũng nhả luồng, không để lại file rỗng.
(function (root) {
  const OWNER = 'record';
  const SLICE_MS = 1000;
  const STOP_WAIT_MS = 3000;
  const BPS_MIN = 500000, BPS_MAX = 50000000, BPS_DEFAULT = 8000000;
  const ABPS = 128000;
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
  function failText(why) {
    switch (why) {
      case 'running': return 'Đang ghi hình rồi.';
      case 'busy': return 'Đang bắt đầu ghi, đợi một chút.';
      case 'dir': return 'Không tạo được thư mục lưu video.';
      case 'ext': case 'mime': return 'Máy này không ghi được định dạng video nào (thiếu bộ mã MP4/WebM).';
      case 'open': return 'Không mở được file để ghi.';
      case 'write': return 'Ghi file thất bại (đầy ổ đĩa hoặc mất ổ lưu?). Bản ghi đã dừng, phần đã ghi vẫn còn.';
      case 'lost': return 'Màn LED đã đóng nên bản ghi dừng. Phần đã ghi vẫn còn.';
      case 'recorder': return 'Bộ ghi hình gặp lỗi nên bản ghi dừng. Phần đã ghi vẫn còn.';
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
    let run = null;            // { id, file, mr, mime, ext, audio, t0, bytes, queue, failed, why, finish:Promise, stopped:Promise }
    let starting = false;

    function emit(info) { if (typeof env.onStop === 'function') { try { env.onStop(info); } catch (e) { /* bỏ qua */ } } }

    /** Kết thúc bản ghi `r` đúng một lần: dừng MediaRecorder, chờ mảnh cuối gửi xong, đóng file ở main, nhả luồng. */
    function finish(r, why) {
      if (r.finish) return r.finish;
      r.why = why;
      r.finish = (async () => {
        if (run === r) run = null;                          // từ giờ bắt đầu bản ghi mới được
        try { if (r.mr.state !== 'inactive') r.mr.stop(); } catch (e) { /* bỏ qua */ }
        let timer; const cap = new Promise(res => { timer = setTimeout(res, stopWait); });
        try { await Promise.race([r.stopped, cap]); } finally { clearTimeout(timer); }   // 'stop' của MediaRecorder (mảnh cuối đã vào hàng đợi); treo thì thôi
        try { await r.queue; } catch (e) { /* lỗi đã ghi nhận */ }
        const res = await call('recStop', [r.id]);
        try { env.source.release(OWNER); } catch (e) { /* bỏ qua */ }
        if (r.failed && why === 'user') why = 'write';       // bấm dừng nhưng mảnh cuối ghi hỏng: báo thật, đừng báo "xong"
        const info = { why, file: (res && res.file) || r.file, bytes: res && res.ok ? res.bytes : r.bytes, ms: Math.max(0, now() - r.t0), removed: !!(res && res.removed) };
        emit(info);
        return info;
      })();
      return r.finish;
    }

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
        let mr = null;
        try {
          const o = { mimeType: pick.mime, videoBitsPerSecond: normBps(opts && opts.bps) };
          if (audio) o.audioBitsPerSecond = ABPS;
          mr = new MR(a.stream, o);
        } catch (e) { env.source.release(OWNER); got = null; return { ok: false, why: 'recorder', text: failText('recorder') }; }

        // 3) file ở main
        const s = await call('recStart', [{ ext: pick.ext }]);
        if (!s || s.ok !== true) { env.source.release(OWNER); got = null; const why = (s && s.why) || 'open'; return { ok: false, why, text: failText(why) }; }

        const r = { id: s.id, file: s.file, mr, mime: pick.mime, ext: pick.ext, audio, t0: now(), bytes: 0, queue: Promise.resolve(), failed: false, why: '', finish: null, stopped: null };
        r.stopped = new Promise(res => {
          mr.onstop = () => res();
          mr.onerror = () => { finish(r, 'recorder'); };
        });
        // Mảnh đến thì xếp hàng gửi lên main ĐÚNG THỨ TỰ; gửi hỏng thì chốt bản ghi.
        mr.ondataavailable = e => {
          const blob = e && e.data;
          if (!blob || !(blob.size > 0)) return;
          r.queue = r.queue.then(async () => {
            if (r.failed) return;                              // đã hỏng thì không gửi tiếp mảnh sau
            let buf = null; try { buf = await blob.arrayBuffer(); } catch (err) { buf = null; }
            const res = buf ? await call('recChunk', [r.id, buf]) : null;
            if (res && res.ok) r.bytes = res.bytes;
            else { r.failed = true; if (!r.finish) finish(r, 'write'); }
          });
        };
        run = r;
        try { mr.start(SLICE_MS); } catch (e) {
          run = null; await call('recStop', [r.id]); env.source.release(OWNER); got = null;
          return { ok: false, why: 'recorder', text: failText('recorder') };
        }
        got = null;
        return { ok: true, file: r.file, mime: r.mime, ext: r.ext, audio };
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
      if (!run) return { running: false, file: '', bytes: 0, ms: 0, mime: '', ext: '', audio: false };
      return { running: true, file: run.file, bytes: run.bytes, ms: Math.max(0, now() - run.t0), mime: run.mime, ext: run.ext, audio: run.audio };
    }

    return { start, stop, state };
  }

  const api = { SLICE_MS, BPS_MIN, BPS_MAX, BPS_DEFAULT, MIMES, pickMime, normBps, failText, createRecorder };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else {
    Object.assign(root, { createRecorder, recorderFailText: failText });
    let inst = null;
    /** Bản dùng chung của bảng điều khiển (tạo lúc cần đầu tiên). Chưa có nút/menu: 21G.4 sẽ gắn giao diện. */
    root.getRecorder = (onStop) => {
      if (!inst) inst = createRecorder({ source: root.getCaptureSource(), call: (m, a) => root.ytp.call(m, a), MediaRecorder: root.MediaRecorder, onStop: i => { if (typeof inst.onStop === 'function') inst.onStop(i); } });
      if (typeof onStop === 'function') inst.onStop = onStop;
      return inst;
    };
  }
})(typeof window !== 'undefined' ? window : globalThis);
