'use strict';
// GĐ21R.1 (= 21G.1) — NGUỒN CAPTURE DÙNG CHUNG ở bảng điều khiển (không DOM, không gọi Electron trực tiếp) để test bằng node.
//   Ghi hình, Phát lại (Replay), Phát trực tiếp đều xin hình từ ĐÂY: một luồng `getDisplayMedia` duy nhất (cửa sổ TV + tiếng loa),
//   ai cũng nhận cùng một MediaStream; chỉ khi người dùng cuối cùng nhả thì mới tắt luồng (tắt Ghi hình mà Replay còn bật thì luồng vẫn sống).
//
//   const src = createCaptureSource({ call, getDisplayMedia, fps })
//     call(method, args)        = ytp.call (hỏi main: captureOpen / captureState)
//     getDisplayMedia(constraints) = navigator.mediaDevices.getDisplayMedia (main trả về đúng cửa sổ TV, không hiện hộp chọn)
//     fps                       khung hình/giây xin (mặc định 30, ép 5–60)
//   await src.acquire(owner, { onLost })  -> { ok:true, stream, info } | { ok:false, why }
//        owner: 'record' | 'replay' | 'live' (chuỗi ngắn chữ/số/-/_; gọi lại cùng owner thì không đếm đôi)
//        onLost(why) gọi khi luồng mất giữa chừng (đóng màn LED / rút HDMI): luồng đã bị bỏ, mọi owner phải tự dừng
//   src.release(owner)         -> true nếu owner đó đang giữ; hết owner thì tắt luồng
//   src.active() · src.owners() · src.info() -> { width, height, fps, audio } | null · src.stream()
//   failText(why)              -> chữ báo người dùng.  why: notv · nowin · notarmed · frame · novideo · denied · nostream · failed · owner · released
(function (root) {
  const FPS_MIN = 5, FPS_MAX = 60, FPS_DEFAULT = 30;
  const OWNER_RE = /^[A-Za-z][A-Za-z0-9_-]{0,23}$/;

  function normFps(v) {
    const n = Number(v);
    if (!Number.isFinite(n) || n <= 0) return FPS_DEFAULT;
    return Math.min(FPS_MAX, Math.max(FPS_MIN, Math.round(n)));
  }

  function failText(why) {
    switch (why) {
      case 'notv': return 'Chưa mở màn LED (chưa có cửa sổ TV) nên chưa có hình để lấy.';
      case 'nowin': return 'Không tìm thấy cửa sổ TV để lấy hình. Thử tắt rồi mở lại màn LED.';
      case 'notarmed': case 'frame': case 'novideo': case 'denied': return 'Không được phép lấy hình từ cửa sổ TV.';
      case 'nostream': return 'Không lấy được hình từ cửa sổ TV.';
      case 'owner': return 'Tên nơi dùng nguồn hình không hợp lệ.';
      case 'released': return 'Đã nhả nguồn hình trước khi lấy xong.';
      default: return 'Không lấy được hình từ cửa sổ TV.';
    }
  }

  const tracksOf = (s, kind) => { try { return kind === 'a' ? s.getAudioTracks() : s.getVideoTracks(); } catch (e) { return []; } };
  const stopStream = s => { try { for (const t of s.getTracks()) { try { t.stop(); } catch (e) { /* bỏ qua */ } } } catch (e) { /* bỏ qua */ } };
  const live = s => { const v = tracksOf(s, 'v')[0]; return !!v && v.readyState !== 'ended'; };

  function createCaptureSource(env) {
    env = env || {};
    const fps = normFps(env.fps);
    let stream = null, pending = null;
    const owners = new Map();   // owner -> onLost | null

    const callMain = async (m) => { try { return await env.call(m, []); } catch (e) { return null; } };

    function info() {
      if (!stream) return null;
      let st = {}; try { st = tracksOf(stream, 'v')[0].getSettings() || {}; } catch (e) { st = {}; }
      return { width: Number(st.width) || 0, height: Number(st.height) || 0, fps: Number(st.frameRate) || fps, audio: tracksOf(stream, 'a').length > 0 };
    }

    function lost(s, why) {
      if (s !== stream) return;                                  // luồng cũ đã thay/nhả rồi
      const cbs = Array.from(owners.values());
      stream = null; owners.clear(); stopStream(s);
      for (const cb of cbs) if (typeof cb === 'function') { try { cb(why); } catch (e) { /* bỏ qua */ } }
    }

    async function open() {
      const gate = await callMain('captureOpen');
      if (!gate || gate.ok !== true) return { ok: false, why: (gate && typeof gate.why === 'string' && gate.why) || 'failed' };
      let s = null;
      try {
        s = await env.getDisplayMedia({ video: { frameRate: { ideal: fps, max: fps } }, audio: true });
      } catch (e) {
        const st = await callMain('captureState');               // main nói rõ vì sao từ chối (nowin / frame ...)
        const why = st && typeof st.lastWhy === 'string' && st.lastWhy ? st.lastWhy : (e && e.name === 'NotAllowedError' ? 'denied' : 'failed');
        return { ok: false, why };
      }
      if (!s || tracksOf(s, 'v').length === 0) { if (s) stopStream(s); return { ok: false, why: 'nostream' }; }
      stream = s;
      const vt = tracksOf(s, 'v')[0];
      try { vt.addEventListener('ended', () => lost(s, 'ended')); } catch (e) { /* bỏ qua */ }
      return { ok: true };
    }

    async function acquire(owner, opts) {
      if (typeof owner !== 'string' || !OWNER_RE.test(owner)) return { ok: false, why: 'owner' };
      const onLost = opts && typeof opts.onLost === 'function' ? opts.onLost : null;
      if (stream && !live(stream)) lost(stream, 'ended');        // luồng đã chết mà chưa ai biết: dọn (báo các owner CŨ) rồi mở lại
      owners.set(owner, onLost);
      if (stream) return { ok: true, stream, info: info() };
      if (!pending) pending = open().then(r => { pending = null; return r; });
      const r = await pending;
      if (!r.ok) { owners.delete(owner); return r; }
      if (!owners.has(owner)) { if (owners.size === 0 && stream) { stopStream(stream); stream = null; } return { ok: false, why: 'released' }; }
      return { ok: true, stream, info: info() };
    }

    function release(owner) {
      const had = owners.delete(owner);
      if (owners.size === 0 && !pending && stream) { const s = stream; stream = null; stopStream(s); }
      return had;
    }

    return { acquire, release, active: () => !!stream && live(stream), owners: () => Array.from(owners.keys()), info, stream: () => stream };
  }

  const api = { FPS_MIN, FPS_MAX, FPS_DEFAULT, normFps, failText, createCaptureSource };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else {
    Object.assign(root, { createCaptureSource, captureFailText: failText });
    let inst = null;
    /** Bản dùng chung của bảng điều khiển (tạo lúc cần đầu tiên). */
    root.getCaptureSource = () => (inst || (inst = createCaptureSource({
      call: (m, a) => root.ytp.call(m, a),
      getDisplayMedia: c => root.navigator.mediaDevices.getDisplayMedia(c)
    })));
  }
})(typeof window !== 'undefined' ? window : globalThis);
