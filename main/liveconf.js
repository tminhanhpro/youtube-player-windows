'use strict';
/**
 * GĐ21P.1 + U14.1a — CÀI ĐẶT PHÁT TRỰC TIẾP (YouTube / Facebook / RTMP khác) + KHOÁ LUỒNG BÍ MẬT, LOGIC THUẦN (không đụng Electron/đĩa: mã hoá, hộp chọn file, cài đặt đưa vào qua `env`).
 *   Settings.live = { kbps, fps, ffmpeg, target, customUrl, keys:{youtube, facebook, custom} }
 *     kbps       tốc độ video, kilobit/giây, số nguyên 500..20000 (mặc định 4500 = 4,5 Mbps Full HD 30)
 *     fps        24 · 25 · 30 · 50 · 60 (mặc định 30)
 *     ffmpeg     đường dẫn ffmpeg.exe do người dùng chọn ('' = tự tìm trong bin/); chỉ chọn qua hộp thoại của main
 *     target     đích phát: 'youtube' (mặc định) · 'facebook' · 'custom' — CHỈ các giá trị trong TARGETS (một hằng số duy nhất)
 *     customUrl  máy chủ của đích 'custom' (chỉ `rtmp://` / `rtmps://`, KHÔNG gồm khoá) — xem normServer
 *     keys.<đích>  KHOÁ LUỒNG ĐÃ MÃ HOÁ của từng đích (base64 của safeStorage.encryptString). KHÔNG BAO GIỜ lưu chữ rõ; máy không mã hoá được thì TỪ CHỐI lưu ('nosafe')
 *                  Mỗi đích một khoá riêng: đổi đích không làm mất khoá đích kia, và khoá của đích này không bao giờ bị gửi tới máy chủ của đích khác.
 *     (Bản cũ có `keyEnc` = khoá YouTube: tự chuyển thành keys.youtube khi đọc.)
 *   Máy chủ chỉ có thể là: YouTube `rtmp://a.rtmp.youtube.com/live2` · Facebook `rtmps://live-api-s.facebook.com:443/rtmp` · hoặc địa chỉ người dùng tự nhập cho đích 'custom' (qua normServer).
 *   normLive(v) · normKey(text) -> khoá sạch hoặc '' · normServer(text) -> địa chỉ sạch (không có / cuối) hoặc '' · serverOf(target, customUrl) -> máy chủ hoặc ''
 *   const lc = createLiveConfig(env)
 *   env = { get() -> live thô · set(live) · crypt:{ available() · encrypt(text) -> base64 · decrypt(b64) -> text } · pickFile(defaultPath) -> Promise<string> · exists(p) -> bool · isLive() -> bool }
 *   lc.get()          -> { kbps, mbps, fps, ffmpeg, target, targets:[{id,name,fixed}], customUrl, hasKey, hasKeys:{youtube,facebook,custom}, canEncrypt, server, limits }
 *                        hasKey = đích ĐANG CHỌN đã có khoá · server = máy chủ của đích đang chọn ('' nếu 'custom' chưa nhập) — KHÔNG có khoá, cũng không có keys, để không lọt sang giao diện
 *   lc.set({mbps?, fps?}) -> như get() · trường không phải số thì giữ nguyên · số ngoài khoảng bị ép (không nhận target/customUrl/keys từ đây)
 *   lc.setTarget(id)  -> { ok:true, ...get() } | { ok:false, why:'busy'|'bad' }          (đang phát thì không đổi đích)
 *   lc.setCustomUrl(text) -> { ok:true, ...get() } | { ok:false, why:'busy'|'empty'|'bad' }   (text rỗng = xoá địa chỉ: why 'empty' và giữ nguyên)
 *   lc.clearCustomUrl()   -> { ok:true, ...get() } | { ok:false, why:'busy' }
 *   lc.setKey(text)   -> { ok:true, ...get() } | { ok:false, why:'busy'|'empty'|'bad'|'nosafe'|'fail' }   (khoá của ĐÍCH ĐANG CHỌN; dán cả đường dẫn rtmp://…/KHOÁ thì lấy đoạn cuối)
 *   lc.clearKey()     -> { ok:true, ...get() } | { ok:false, why:'busy' }                                 (xoá khoá của đích đang chọn)
 *   lc.pickFfmpeg()   -> { ok:true, ...get() } | { ok:false, why:'busy'|'cancel'|'bad'|'missing' }     lc.resetFfmpeg() -> như clearKey
 *   lc.takeKey()      -> khoá chữ rõ của đích đang chọn HOẶC '' — CHỈ cho main (bộ phát); KHÔNG đưa vào `methods`, KHÔNG ghi log
 *   lc.takeServer()   -> máy chủ của đích đang chọn HOẶC '' (không phải bí mật nhưng cũng chỉ cho main)
 *   lc.redact(text)   -> text với mọi chỗ có khoá (của MỌI đích) thay bằng ***  (dùng cho mọi thông báo lỗi/log của ffmpeg)
 * Đang phát thì không đổi đích / địa chỉ / khoá / ffmpeg ('busy'); kbps và fps chỉ có hiệu lực từ lần Bắt đầu kế tiếp.
 */
const path = require('path');

const KBPS_MIN = 500, KBPS_MAX = 20000, KBPS_DEF = 4500;
const FPS_LIST = [24, 25, 30, 50, 60], FPS_DEF = 30;
/** Danh sách đích cho phép — NGUỒN DUY NHẤT. `server` cố định = máy chủ ghim sẵn (khoá chỉ được gửi tới đó); `server:null` = người dùng tự nhập (đích 'custom', qua normServer). */
const TARGETS = Object.freeze({
  youtube: Object.freeze({ id: 'youtube', name: 'YouTube', server: 'rtmp://a.rtmp.youtube.com/live2' }),
  facebook: Object.freeze({ id: 'facebook', name: 'Facebook', server: 'rtmps://live-api-s.facebook.com:443/rtmp' }),
  custom: Object.freeze({ id: 'custom', name: 'RTMP khác', server: null })
});
const TARGET_IDS = Object.freeze(Object.keys(TARGETS)), TARGET_DEF = 'youtube';
const SERVER = TARGETS.youtube.server;   // giữ cho mã cũ (livecmd tới bước U14.1b)
const SERVER_MAX = 200;
const KEY_MIN = 4, KEY_MAX = 100, ENC_MAX = 4000, PATH_MAX = 500;

function numOf(v) {
  if (typeof v === 'string' && v.trim() === '') return NaN;
  if (typeof v !== 'number' && typeof v !== 'string') return NaN;
  return Number(typeof v === 'string' ? v.replace(',', '.') : v);
}
function clampInt(v, lo, hi, def) { const n = numOf(v); return Number.isFinite(n) ? Math.min(hi, Math.max(lo, Math.round(n))) : def; }
function normFps(v, def) {
  const n = numOf(v); if (!Number.isFinite(n)) return def != null ? def : FPS_DEF;
  let best = FPS_LIST[0]; for (const f of FPS_LIST) if (Math.abs(f - n) < Math.abs(best - n)) best = f; return best;
}
function normFile(v) {
  if (typeof v !== 'string') return '';
  const s = v.trim();
  if (!s || s.length > PATH_MAX || /[\u0000-\u001f]/.test(s)) return '';
  return path.win32.isAbsolute(s) || path.posix.isAbsolute(s) ? s : '';
}
function normEnc(v) { return typeof v === 'string' && v.length <= ENC_MAX && /^[A-Za-z0-9+/=]+$/.test(v) ? v : ''; }
function normTarget(v) { return typeof v === 'string' && Object.prototype.hasOwnProperty.call(TARGETS, v) ? v : TARGET_DEF; }
/**
 * Địa chỉ máy chủ RTMP tự nhập (đích 'custom'): chỉ `rtmp://` hoặc `rtmps://`, máy chủ = chữ/số/chấm/gạch ngang (hoặc [IPv6 không hỗ trợ]), cổng 1..65535 tuỳ chọn,
 * đường dẫn chỉ chữ/số/`._-` và `/`. CẤM: tên đăng nhập@, `?`, `#`, `\`, khoảng trắng, dấu nháy, `..`, ký tự điều khiển, tiếng Việt/ký tự lạ. Bỏ `/` ở cuối. Sai thì ''.
 * (Khoá luồng KHÔNG nằm trong địa chỉ này: dán cả `rtmp://host/app/KHOÁ` thì địa chỉ đó là máy chủ — hãy dán khoá ở ô khoá.)
 */
function normServer(text) {
  if (typeof text !== 'string') return '';
  let s = text.trim();
  if (!s || s.length > SERVER_MAX) return '';
  const m = /^(rtmps?):\/\/([A-Za-z0-9](?:[A-Za-z0-9.-]*[A-Za-z0-9])?)(?::(\d{1,5}))?((?:\/[A-Za-z0-9._-]+)*)\/?$/i.exec(s);
  if (!m) return '';
  const host = m[2], port = m[3], rest = m[4] || '';
  if (/\.\./.test(host) || /(^|\/)\.\.?(\/|$)/.test(rest) || /\.\./.test(rest)) return '';
  if (port != null) { const n = Number(port); if (!(n >= 1 && n <= 65535) || /^0\d/.test(port)) return ''; }
  return m[1].toLowerCase() + '://' + host.toLowerCase() + (port != null ? ':' + Number(port) : '') + rest;
}
/** Máy chủ (không gồm khoá) của một đích; 'custom' chưa nhập/sai -> ''. */
function serverOf(target, customUrl) {
  const t = TARGETS[normTarget(target)];
  return t.server != null ? t.server : normServer(customUrl);
}
function normKeys(o) {
  const k = o && typeof o.keys === 'object' && o.keys && !Array.isArray(o.keys) ? o.keys : {};
  const out = {};
  for (const id of TARGET_IDS) out[id] = normEnc(k[id]);
  if (!out.youtube) out.youtube = normEnc(o && o.keyEnc);   // bản cũ: keyEnc là khoá YouTube
  return out;
}
function normLive(v) {
  const o = v && typeof v === 'object' && !Array.isArray(v) ? v : {};
  return { kbps: clampInt(o.kbps, KBPS_MIN, KBPS_MAX, KBPS_DEF), fps: normFps(o.fps), ffmpeg: normFile(o.ffmpeg), target: normTarget(o.target), customUrl: normServer(o.customUrl), keys: normKeys(o) };
}
/** Khoá luồng: chỉ chữ, số, gạch ngang/gạch dưới, 4..100 ký tự. Dán cả `rtmp://…/live2/KHOÁ` thì lấy đoạn sau dấu `/` cuối. Sai thì ''. */
function normKey(text) {
  if (typeof text !== 'string') return '';
  let s = text.trim(); const i = s.lastIndexOf('/'); if (i >= 0) s = s.slice(i + 1);
  s = s.trim();
  return s.length >= KEY_MIN && s.length <= KEY_MAX && /^[A-Za-z0-9_-]+$/.test(s) ? s : '';
}

function createLiveConfig(env) {
  env = env || {};
  const cur = () => normLive(typeof env.get === 'function' ? env.get() : null);
  const busy = () => { try { return typeof env.isLive === 'function' && env.isLive() === true; } catch (e) { return false; } };
  const crypt = env.crypt || {};
  const canEnc = () => { try { return typeof crypt.available === 'function' && crypt.available() === true; } catch (e) { return false; } };
  const put = next => { if (typeof env.set === 'function') env.set(next); };
  function get() {
    const c = cur();
    return { kbps: c.kbps, mbps: c.kbps / 1000, fps: c.fps, ffmpeg: c.ffmpeg, target: c.target, targets: TARGET_IDS.map(id => ({ id, name: TARGETS[id].name, fixed: TARGETS[id].server != null })),
      customUrl: c.customUrl, hasKey: !!c.keys[c.target], hasKeys: { youtube: !!c.keys.youtube, facebook: !!c.keys.facebook, custom: !!c.keys.custom }, canEncrypt: canEnc(), server: serverOf(c.target, c.customUrl),
      limits: { kbpsMin: KBPS_MIN, kbpsMax: KBPS_MAX, fps: FPS_LIST.slice(), targets: TARGET_IDS.slice() } };
  }
  function set(o) {
    const c = cur(), p = o && typeof o === 'object' ? o : {};
    const m = numOf(p.mbps);
    put({ ...c, kbps: Number.isFinite(m) ? clampInt(m * 1000, KBPS_MIN, KBPS_MAX, c.kbps) : c.kbps, fps: normFps(p.fps, c.fps) });
    return get();
  }
  function setKey(text) {
    if (busy()) return { ok: false, why: 'busy' };
    if (typeof text !== 'string' || !text.trim()) return { ok: false, why: 'empty' };
    const k = normKey(text); if (!k) return { ok: false, why: 'bad' };
    if (!canEnc()) return { ok: false, why: 'nosafe' };
    let enc = '';
    try { enc = String(crypt.encrypt(k) || ''); } catch (e) { enc = ''; }
    if (!enc || enc.includes(k) || !/^[A-Za-z0-9+/=]+$/.test(enc) || enc.length > ENC_MAX) return { ok: false, why: 'fail' };   // không bao giờ nhận kết quả còn chứa khoá chữ rõ
    const c = cur(); put({ ...c, keys: { ...c.keys, [c.target]: enc } });   // chỉ ghi khoá của đích đang chọn
    return { ok: true, ...get() };
  }
  function clearKey() { if (busy()) return { ok: false, why: 'busy' }; const c = cur(); put({ ...c, keys: { ...c.keys, [c.target]: '' } }); return { ok: true, ...get() }; }
  function setTarget(id) {
    if (busy()) return { ok: false, why: 'busy' };
    if (typeof id !== 'string' || !Object.prototype.hasOwnProperty.call(TARGETS, id)) return { ok: false, why: 'bad' };
    put({ ...cur(), target: id }); return { ok: true, ...get() };
  }
  function setCustomUrl(text) {
    if (busy()) return { ok: false, why: 'busy' };
    if (typeof text !== 'string' || !text.trim()) return { ok: false, why: 'empty' };
    const u = normServer(text); if (!u) return { ok: false, why: 'bad' };
    put({ ...cur(), customUrl: u }); return { ok: true, ...get() };
  }
  function clearCustomUrl() { if (busy()) return { ok: false, why: 'busy' }; put({ ...cur(), customUrl: '' }); return { ok: true, ...get() }; }
  async function pickFfmpeg() {
    if (busy()) return { ok: false, why: 'busy' };
    let p = '';
    try { p = await env.pickFile(cur().ffmpeg); } catch (e) { p = ''; }
    if (!p) return { ok: false, why: 'cancel' };
    const f = normFile(p); if (!f || !/^ffmpeg(\.exe)?$/i.test(path.win32.basename(f.replace(/\//g, '\\')))) return { ok: false, why: 'bad' };
    let ok = false; try { ok = typeof env.exists === 'function' && env.exists(f) === true; } catch (e) { ok = false; }
    if (!ok) return { ok: false, why: 'missing' };
    put({ ...cur(), ffmpeg: f });
    return { ok: true, ...get() };
  }
  function resetFfmpeg() { if (busy()) return { ok: false, why: 'busy' }; put({ ...cur(), ffmpeg: '' }); return { ok: true, ...get() }; }
  function decodeKey(enc) {
    if (!enc || !canEnc()) return '';
    try { return normKey(String(crypt.decrypt(enc) || '')); } catch (e) { return ''; }
  }
  function takeKey() { const c = cur(); return decodeKey(c.keys[c.target]); }
  function takeServer() { const c = cur(); return serverOf(c.target, c.customUrl); }
  function redact(text) {
    let s = typeof text === 'string' ? text : String(text == null ? '' : text);
    const c = cur();
    for (const id of TARGET_IDS) { const k = decodeKey(c.keys[id]); if (k) s = s.split(k).join('***'); }   // khoá của MỌI đích (không chỉ đích đang chọn)
    return s;
  }
  return { get, set, setTarget, setCustomUrl, clearCustomUrl, setKey, clearKey, pickFfmpeg, resetFfmpeg, takeKey, takeServer, redact };
}

module.exports = { KBPS_MIN, KBPS_MAX, KBPS_DEF, FPS_LIST, FPS_DEF, SERVER, TARGETS, TARGET_IDS, TARGET_DEF, KEY_MIN, KEY_MAX, normLive, normKey, normServer, normTarget, serverOf, normFps, createLiveConfig };
