'use strict';
/**
 * GĐ21R.3 — CÀI ĐẶT PHÁT LẠI (Replay), LOGIC THUẦN (không đụng Electron/đĩa: đọc/ghi cài đặt đưa vào qua `env`).
 *   Settings.replayBufSec  số giây tối đa giữ trong bộ đệm, số nguyên 10..60 (mặc định 30)
 *   Settings.replayRate    tốc độ phát lại: 0,25 · 0,5 · 0,75 · 1 (mặc định 0,5)
 *   Tick "Bật bộ đệm" KHÔNG lưu: mỗi lần mở app bộ đệm luôn TẮT (mặc định TẮT, vì tốn CPU/RAM và cần đang mở màn LED).
 *   normBufSec(v) · normRate(v)   -> giá trị đã chuẩn hoá (không phải số thì về mặc định; số lạ ép về khoảng / về tốc độ gần nhất)
 *   const rc = createReplayConfig(env)
 *   env = { getBufSec() · setBufSec(n) · getRate() · setRate(r) }
 *   rc.get()                  -> { bufSec, rate, limits:{ bufMin, bufMax, rates } }
 *   rc.set({bufSec?, rate?})  -> như get(); trường không phải số thì giữ nguyên giá trị đang có
 * Số giây chỉ có hiệu lực từ lần bật bộ đệm kế tiếp; tốc độ có hiệu lực ở lần Phát lại kế tiếp.
 */
const BUF_MIN = 10, BUF_MAX = 60, BUF_DEF = 30;
const RATES = [0.25, 0.5, 0.75, 1], RATE_DEF = 0.5;

function numOf(v) {
  if (typeof v === 'string' && v.trim() === '') return NaN;
  if (typeof v !== 'number' && typeof v !== 'string') return NaN;
  return Number(typeof v === 'string' ? v.replace(',', '.') : v);
}
function normBufSec(v, def) {
  const n = numOf(v);
  return Number.isFinite(n) ? Math.min(BUF_MAX, Math.max(BUF_MIN, Math.round(n))) : (def != null ? def : BUF_DEF);
}
/** Số bất kỳ -> tốc độ cho phép gần nhất (hoà thì lấy tốc độ chậm hơn); không phải số -> mặc định. */
function normRate(v, def) {
  const n = numOf(v);
  if (!Number.isFinite(n)) return def != null ? def : RATE_DEF;
  let best = RATES[0];
  for (const r of RATES) if (Math.abs(r - n) < Math.abs(best - n)) best = r;
  return best;
}

function createReplayConfig(env) {
  env = env || {};
  const rd = f => { try { return typeof env[f] === 'function' ? env[f]() : undefined; } catch (e) { return undefined; } };
  const cur = () => ({ bufSec: normBufSec(rd('getBufSec')), rate: normRate(rd('getRate')) });
  function get() { const c = cur(); return { bufSec: c.bufSec, rate: c.rate, limits: { bufMin: BUF_MIN, bufMax: BUF_MAX, rates: RATES.slice() } }; }
  function set(o) {
    const c = cur(), p = o && typeof o === 'object' ? o : {};
    const next = { bufSec: normBufSec(p.bufSec, c.bufSec), rate: normRate(p.rate, c.rate) };
    if (typeof env.setBufSec === 'function') env.setBufSec(next.bufSec);
    if (typeof env.setRate === 'function') env.setRate(next.rate);
    return get();
  }
  return { get, set };
}

module.exports = { BUF_MIN, BUF_MAX, BUF_DEF, RATES, RATE_DEF, normBufSec, normRate, createReplayConfig };
