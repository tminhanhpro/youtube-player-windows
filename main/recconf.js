'use strict';
/**
 * GĐ21G.3 — CÀI ĐẶT GHI HÌNH, LOGIC THUẦN (không đụng Electron/đĩa: hộp chọn thư mục, thử ghi thư mục, cài đặt đưa vào qua `env`).
 *   Settings.rec = { mbps, cutMin, dir }
 *     mbps    chất lượng video, megabit/giây, số nguyên 1..50 (mặc định 8 = Full HD)
 *     cutMin  tự cắt file mỗi N phút: 0 = không cắt, 1..240 (mặc định 30 để một file không phình quá lớn)
 *     dir     thư mục lưu; '' = mặc định `Videos\SLED Control Center` (chỉ chọn qua hộp thoại của main, renderer KHÔNG gửi đường dẫn)
 *   normRec(v)                -> rec đã chuẩn hoá (dữ liệu lạ về mặc định, từng trường riêng)
 *   const rc = createRecConfig(env)
 *   env = { get() -> rec thô · set(rec) · defaultDir() · pick(defaultPath) -> Promise<string> ('' = bỏ qua) · writable(dir) -> Promise<bool> · isRecording() -> bool }
 *   rc.get()        -> { rec, bps, dir, defaultDir, custom, limits }
 *   rc.set({mbps?,cutMin?}) -> như get() · chỉ nhận hai số; trường lạ/ngoài khoảng được ép về khoảng, trường không phải số thì giữ nguyên. KHÔNG nhận dir.
 *   rc.pickDir()    -> { ok:true, ...get() } | { ok:false, why:'busy'|'cancel'|'bad'|'nowrite' }
 *   rc.resetDir()   -> { ok:true, ...get() } | { ok:false, why:'busy' }
 *   rc.dirNow()     -> thư mục đang dùng (bộ ghi file hỏi mỗi lần bắt đầu file mới)
 * Đang ghi thì không đổi thư mục ('busy'); chất lượng và số phút chỉ có hiệu lực từ lần bấm Bắt đầu kế tiếp.
 */
const path = require('path');

const MBPS_MIN = 1, MBPS_MAX = 50, MBPS_DEF = 8;
const CUT_MIN = 0, CUT_MAX = 240, CUT_DEF = 30;
const DIR_MAX = 500;

/** Chỉ nhận số hoặc chuỗi số (mảng/đối tượng/boolean/rỗng không tính). */
function numOf(v) {
  if (typeof v === 'string' && v.trim() === '') return NaN;
  if (typeof v !== 'number' && typeof v !== 'string') return NaN;
  return Number(v);
}
function clampInt(v, lo, hi, def) {
  const n = numOf(v);
  if (!Number.isFinite(n)) return def;
  return Math.min(hi, Math.max(lo, Math.round(n)));
}
/** Đường dẫn tuyệt đối (kiểu Windows hoặc POSIX), không có ký tự điều khiển, không dài quá. Không thì ''. */
function normDir(v) {
  if (typeof v !== 'string') return '';
  const s = v.trim();
  if (!s || s.length > DIR_MAX || /[\u0000-\u001f]/.test(s)) return '';
  return path.win32.isAbsolute(s) || path.posix.isAbsolute(s) ? s : '';
}
function normRec(v) {
  const o = v && typeof v === 'object' && !Array.isArray(v) ? v : {};
  return { mbps: clampInt(o.mbps, MBPS_MIN, MBPS_MAX, MBPS_DEF), cutMin: clampInt(o.cutMin, CUT_MIN, CUT_MAX, CUT_DEF), dir: normDir(o.dir), ...(o.mp4 === true ? { mp4: true } : {}) };
}

function createRecConfig(env) {
  env = env || {};
  const cur = () => normRec(typeof env.get === 'function' ? env.get() : null);
  const defDir = () => { try { return String(env.defaultDir() || ''); } catch (e) { return ''; } };
  const dirNow = () => { const r = cur(); return r.dir || defDir(); };
  const busy = () => { try { return typeof env.isRecording === 'function' && env.isRecording() === true; } catch (e) { return false; } };
  function get() {
    const rec = cur();
    return { rec, bps: rec.mbps * 1000000, dir: rec.dir || defDir(), defaultDir: defDir(), custom: !!rec.dir,
      limits: { mbpsMin: MBPS_MIN, mbpsMax: MBPS_MAX, cutMax: CUT_MAX } };
  }
  function set(o) {
    const c = cur(), p = o && typeof o === 'object' ? o : {};
    const next = { ...c };
    next.mbps = clampInt(p.mbps, MBPS_MIN, MBPS_MAX, c.mbps);       // không phải số thì giữ nguyên giá trị đang có
    next.cutMin = clampInt(p.cutMin, CUT_MIN, CUT_MAX, c.cutMin);
    if (p.mp4 === true) next.mp4 = true; else if (p.mp4 === false) delete next.mp4;
    if (typeof env.set === 'function') env.set(next);
    return get();
  }
  async function pickDir() {
    if (busy()) return { ok: false, why: 'busy' };
    let p = '';
    try { p = await env.pick(dirNow()); } catch (e) { p = ''; }
    if (!p) return { ok: false, why: 'cancel' };
    const d = normDir(p);
    if (!d) return { ok: false, why: 'bad' };
    let ok = false; try { ok = (await env.writable(d)) === true; } catch (e) { ok = false; }
    if (!ok) return { ok: false, why: 'nowrite' };
    if (busy()) return { ok: false, why: 'busy' };                       // bấm Bắt đầu trong lúc hộp chọn đang mở
    const same = path.resolve(d) === path.resolve(defDir());
    if (typeof env.set === 'function') env.set({ ...cur(), dir: same ? '' : d });
    return { ok: true, ...get() };
  }
  function resetDir() {
    if (busy()) return { ok: false, why: 'busy' };
    if (typeof env.set === 'function') env.set({ ...cur(), dir: '' });
    return { ok: true, ...get() };
  }
  return { get, set, pickDir, resetDir, dirNow };
}

module.exports = { MBPS_MIN, MBPS_MAX, MBPS_DEF, CUT_MIN, CUT_MAX, CUT_DEF, DIR_MAX, normDir, normRec, createRecConfig };
