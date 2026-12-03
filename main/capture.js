'use strict';
/**
 * GĐ21R.1 (= 21G.1) — NGUỒN CAPTURE DÙNG CHUNG cho Ghi hình, Phát lại (Replay) và Phát trực tiếp.
 * Một chỗ duy nhất quyết định "cái gì được phép bị ghi": CHỈ cửa sổ TV của app (hình LED đang ra) + tiếng đang ra loa (loopback).
 * KHÔNG bao giờ ghi cửa sổ/màn hình khác, kể cả khi không tìm thấy cửa sổ TV (không có đường lùi sang "cửa sổ đầu tiên").
 *
 * Không dùng Electron trực tiếp: mọi thứ ngoài truyền vào `env` nên test bằng node.
 *   const cap = createCapture(env)
 *   env = {
 *     hasTv() -> bool                    LED đang mở (có cửa sổ TV sẵn sàng)
 *     tvSourceId() -> string             id nguồn của cửa sổ TV (BrowserWindow.getMediaSourceId()), '' nếu không có
 *     listWindows() -> Promise<[{id}]>   desktopCapturer.getSources({ types: ['window'] })
 *     now() · timeoutMs                  (tuỳ chọn; test dùng đồng hồ giả)
 *   }
 *   cap.open()              -> { ok:true } | { ok:false, why:'notv' }   "mở cổng" 10 giây, dùng được ĐÚNG MỘT lần (renderer gọi ngay trước getDisplayMedia)
 *   cap.handle(req, cb)     gắn vào session.setDisplayMediaRequestHandler; gọi cb đúng một lần: { video, audio:'loopback' } hoặc {} (từ chối)
 *   cap.state()             -> { armed, lastWhy }                        lý do từ chối gần nhất (renderer hỏi để báo cho người dùng)
 *
 * Lý do (why): notv · notarmed · frame · novideo · nowin · error
 * Quy tắc: chỉ trang bảng điều khiển của app (http://127.0.0.1, đường dẫn /ui/dashboard.html, khung trên cùng) xin được; khung YouTube nhúng,
 * cửa sổ TV, trang ngoài đều bị từ chối. Không có "cổng" đang mở (chưa gọi open() hoặc quá 10 giây hoặc đã dùng) cũng bị từ chối.
 * Không truyền `useSystemPicker` khi cài (nó bỏ qua handler này và hiện hộp chọn màn hình của Windows).
 */
const perm = require('./perm');

const ARM_MS = 10000;                 // cổng mở bao lâu thì tự đóng
const LIST_TIMEOUT_MS = 3000;         // desktopCapturer.getSources treo thì thôi
const DASH_PATH = '/ui/dashboard.html';

/** Chọn nguồn đúng id (so sánh chính xác). Không khớp thì null — KHÔNG lùi sang nguồn khác. */
function pickSource(sources, wantedId) {
  if (typeof wantedId !== 'string' || !wantedId) return null;
  if (!Array.isArray(sources)) return null;
  for (const s of sources) if (s && typeof s.id === 'string' && s.id === wantedId) return s;
  return null;
}

/** Khung xin ghi hình có hợp lệ không: trang bảng điều khiển cục bộ. */
function frameOk(origin, frameUrl) {
  if (!perm.isLocal(origin) || !perm.isLocal(frameUrl)) return false;
  try { return new URL(String(frameUrl)).pathname === DASH_PATH; } catch (e) { return false; }
}

function createCapture(env) {
  env = env || {};
  const fn = (k, d) => (typeof env[k] === 'function' ? env[k] : d);
  const now = () => { try { const t = fn('now', Date.now)(); return Number.isFinite(t) ? t : Date.now(); } catch (e) { return Date.now(); } };
  const limit = Number.isFinite(env.timeoutMs) && env.timeoutMs > 0 ? env.timeoutMs : LIST_TIMEOUT_MS;
  let armedUntil = 0, lastWhy = '';

  const hasTv = () => { try { return fn('hasTv', () => false)() === true; } catch (e) { return false; } };
  const armed = () => armedUntil > 0 && now() <= armedUntil;

  function open() {
    if (!hasTv()) { lastWhy = 'notv'; return { ok: false, why: 'notv' }; }
    armedUntil = now() + ARM_MS; lastWhy = '';
    return { ok: true };
  }

  async function sources() {
    let timer;
    const t = new Promise(res => { timer = setTimeout(() => res(null), limit); });
    try { return await Promise.race([Promise.resolve().then(() => fn('listWindows', async () => [])()), t]); } finally { clearTimeout(timer); }
  }

  /** request: { securityOrigin, frame:{url}|null, videoRequested, audioRequested }; cb: (streams) => void */
  async function handle(request, cb) {
    let called = false;
    const done = v => { if (called) return; called = true; try { cb(v); } catch (e) { /* bỏ qua */ } };
    const deny = why => { lastWhy = why; done({}); return { ok: false, why }; };
    try {
      const wasArmed = armed(); armedUntil = 0;                    // dùng một lần: mở cổng xong chỉ một yêu cầu đi qua
      if (!wasArmed) return deny('notarmed');
      const req = request && typeof request === 'object' ? request : {};
      let furl = ''; try { furl = req.frame && typeof req.frame.url === 'string' ? req.frame.url : ''; } catch (e) { furl = ''; }
      if (!frameOk(req.securityOrigin, furl)) return deny('frame');
      if (req.videoRequested === false) return deny('novideo');
      if (!hasTv()) return deny('notv');
      let id = ''; try { id = String(fn('tvSourceId', () => '')() || ''); } catch (e) { id = ''; }
      let list = null; try { list = await sources(); } catch (e) { list = null; }
      const src = pickSource(list, id);
      if (!src) return deny('nowin');
      lastWhy = '';
      const out = { video: src };
      if (req.audioRequested !== false) out.audio = 'loopback';     // tiếng đang ra loa (kể cả tiếng hệ thống Windows)
      done(out);
      return { ok: true, audio: out.audio === 'loopback' };
    } catch (e) { return deny('error'); }
  }

  return { open, handle, state: () => ({ armed: armed(), lastWhy }) };
}

/** Gắn vào session Electron. */
function install(ses, cap) {
  ses.setDisplayMediaRequestHandler((request, callback) => { cap.handle(request, callback); });
}

module.exports = { ARM_MS, LIST_TIMEOUT_MS, DASH_PATH, pickSource, frameOk, createCapture, install };
