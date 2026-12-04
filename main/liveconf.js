'use strict';
/**
 * GĐ21P.1 — CÀI ĐẶT PHÁT TRỰC TIẾP (YouTube Live) + KHOÁ LUỒNG BÍ MẬT, LOGIC THUẦN (không đụng Electron/đĩa: mã hoá, hộp chọn file, cài đặt đưa vào qua `env`).
 *   Settings.live = { kbps, fps, ffmpeg, keyEnc }
 *     kbps    tốc độ video, kilobit/giây, số nguyên 500..20000 (mặc định 4500 = 4,5 Mbps Full HD 30)
 *     fps     24 · 25 · 30 · 50 · 60 (mặc định 30)
 *     ffmpeg  đường dẫn ffmpeg.exe do người dùng chọn ('' = tự tìm trong bin/, làm ở 21P.2); chỉ chọn qua hộp thoại của main
 *     keyEnc  KHOÁ LUỒNG ĐÃ MÃ HOÁ (base64 của safeStorage.encryptString). KHÔNG BAO GIỜ lưu chữ rõ; máy không mã hoá được thì TỪ CHỐI lưu ('nosafe')
 *   Máy chủ phát cố định `rtmp://a.rtmp.youtube.com/live2` (không cho đổi: khoá luồng chỉ được gửi tới YouTube).
 *   normLive(v) · normKey(text) -> khoá sạch hoặc ''
 *   const lc = createLiveConfig(env)
 *   env = { get() -> live thô · set(live) · crypt:{ available() · encrypt(text) -> base64 · decrypt(b64) -> text } · pickFile(defaultPath) -> Promise<string> · exists(p) -> bool · isLive() -> bool }
 *   lc.get()          -> { kbps, mbps, fps, ffmpeg, hasKey, canEncrypt, server, limits }   (KHÔNG có khoá, cũng không có keyEnc, để không lọt sang giao diện)
 *   lc.set({mbps?, fps?}) -> như get() · trường không phải số thì giữ nguyên · số ngoài khoảng bị ép
 *   lc.setKey(text)   -> { ok:true, ...get() } | { ok:false, why:'busy'|'empty'|'bad'|'nosafe'|'fail' }   (dán cả đường dẫn rtmp://…/live2/KHOÁ thì lấy đoạn cuối)
 *   lc.clearKey()     -> { ok:true, ...get() } | { ok:false, why:'busy' }
 *   lc.pickFfmpeg()   -> { ok:true, ...get() } | { ok:false, why:'busy'|'cancel'|'bad'|'missing' }     lc.resetFfmpeg() -> như clearKey
 *   lc.takeKey()      -> khoá chữ rõ HOẶC '' — CHỈ cho main (bộ phát 21P.3); KHÔNG đưa vào `methods`, KHÔNG ghi log
 *   lc.redact(text)   -> text với mọi chỗ có khoá thay bằng ***  (dùng cho mọi thông báo lỗi/log của ffmpeg)
 * Đang phát thì không đổi khoá / ffmpeg ('busy'); kbps và fps chỉ có hiệu lực từ lần Bắt đầu kế tiếp.
 */
const path = require('path');

const KBPS_MIN = 500, KBPS_MAX = 20000, KBPS_DEF = 4500;
const FPS_LIST = [24, 25, 30, 50, 60], FPS_DEF = 30;
const SERVER = 'rtmp://a.rtmp.youtube.com/live2';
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
function normLive(v) {
  const o = v && typeof v === 'object' && !Array.isArray(v) ? v : {};
  const enc = typeof o.keyEnc === 'string' && o.keyEnc.length <= ENC_MAX && /^[A-Za-z0-9+/=]+$/.test(o.keyEnc) ? o.keyEnc : '';
  return { kbps: clampInt(o.kbps, KBPS_MIN, KBPS_MAX, KBPS_DEF), fps: normFps(o.fps), ffmpeg: normFile(o.ffmpeg), keyEnc: enc };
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
    return { kbps: c.kbps, mbps: c.kbps / 1000, fps: c.fps, ffmpeg: c.ffmpeg, hasKey: !!c.keyEnc, canEncrypt: canEnc(), server: SERVER,
      limits: { kbpsMin: KBPS_MIN, kbpsMax: KBPS_MAX, fps: FPS_LIST.slice() } };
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
    put({ ...cur(), keyEnc: enc });
    return { ok: true, ...get() };
  }
  function clearKey() { if (busy()) return { ok: false, why: 'busy' }; put({ ...cur(), keyEnc: '' }); return { ok: true, ...get() }; }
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
  function takeKey() {
    const c = cur(); if (!c.keyEnc || !canEnc()) return '';
    try { return normKey(String(crypt.decrypt(c.keyEnc) || '')); } catch (e) { return ''; }
  }
  function redact(text) {
    const s = typeof text === 'string' ? text : String(text == null ? '' : text), k = takeKey();
    return k ? s.split(k).join('***') : s;
  }
  return { get, set, setKey, clearKey, pickFfmpeg, resetFfmpeg, takeKey, redact };
}

module.exports = { KBPS_MIN, KBPS_MAX, KBPS_DEF, FPS_LIST, FPS_DEF, SERVER, KEY_MIN, KEY_MAX, normLive, normKey, normFps, createLiveConfig };
