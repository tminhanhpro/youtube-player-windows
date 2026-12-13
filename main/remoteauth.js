'use strict';
/** U16.1 — xác thực điện thoại bằng PIN 2 vai trò, logic thuần (không HTTP, không Electron).
 *  Vai trò: 'operator' (điều khiển phát) < 'admin' (thêm Mapping, nhóm/cấu hình). Token QR cũ = operator (không hỏng người dùng cũ).
 *  PIN: 6 chữ số, sinh bằng crypto.randomInt, hai PIN luôn khác nhau; so sánh thời gian hằng.
 *  Khoá: 5 lần nhập PIN sai liên tiếp từ cùng một địa chỉ → khoá 30 giây (trả retryAfter). Nhập đúng thì xoá bộ đếm.
 *  Token sai KHÔNG tính vào bộ đếm này (server.js đã có giới hạn 10 lần/phút → 429 cho token, giữ nguyên). */
const crypto = require('crypto');
const { constEq } = require('./util');

const ROLES = Object.freeze(['operator', 'admin']);
const RANK = { operator: 1, admin: 2 };
const MAX_FAILS = 5, LOCK_MS = 30000, MAX_KEYS = 500;
const PIN_RE = /^\d{6}$/;

/** Một PIN 6 số (000000–999999, có số 0 đứng đầu). rnd(n) -> số nguyên 0..n-1 (mặc định crypto.randomInt). */
const newPin = (rnd = n => crypto.randomInt(n)) => String(rnd(1000000)).padStart(6, '0');
/** Cặp PIN { operator, admin }, khác nhau. */
function newPins(rnd) {
  const operator = newPin(rnd); let admin = newPin(rnd);
  for (let i = 0; i < 50 && admin === operator; i++) admin = newPin(rnd);
  if (admin === operator) admin = String((Number(operator) + 1) % 1000000).padStart(6, '0');   // rnd hỏng (luôn trả một số) vẫn ra cặp khác nhau
  return { operator, admin };
}
/** Dữ liệu đã lưu -> { operator, admin } hợp lệ, hoặc null (thiếu/hỏng/trùng nhau: bên gọi sinh mới). */
function normPins(v) {
  if (!v || typeof v !== 'object') return null;
  const { operator, admin } = v;
  return typeof operator === 'string' && typeof admin === 'string' && PIN_RE.test(operator) && PIN_RE.test(admin) && operator !== admin ? { operator, admin } : null;
}
/** Vai trò `role` có đủ quyền `need` không (admin ⊇ operator). Giá trị lạ -> false. */
const roleAtLeast = (role, need) => RANK[role] > 0 && RANK[need] > 0 && RANK[role] >= RANK[need];
/** Cổng quyền cho một đường API: { ok:true } | { ok:false, status:401, code:'UNAUTHORIZED' } (chưa đăng nhập) | { ok:false, status:403, code:'FORBIDDEN' } (thiếu quyền). */
function requireRole(role, need) {
  if (!(RANK[role] > 0)) return { ok: false, status: 401, code: 'UNAUTHORIZED' };
  return roleAtLeast(role, need) ? { ok: true } : { ok: false, status: 403, code: 'FORBIDDEN' };
}

/** deps: getPins() -> { operator, admin } | null · getToken() -> string · now() -> ms (mặc định Date.now). */
function createAuth(deps) {
  const now = deps.now || Date.now, fails = new Map();   // ip -> { n, until }
  const state = ip => {
    const t = now(), f = fails.get(ip);
    if (f && f.until && t >= f.until) { fails.delete(ip); return null; }
    return f || null;
  };
  function prune() { if (fails.size <= MAX_KEYS) return; const t = now(); for (const [k, f] of fails) if (f.until && t >= f.until) fails.delete(k); if (fails.size > MAX_KEYS) fails.delete(fails.keys().next().value); }
  /** check({ ip, token?, pin? }) -> { ok, role, locked, retryAfter, reason }
   *  reason: 'TOKEN' | 'PIN' | 'NONE' (không gửi gì) | 'BAD_PIN' | 'LOCKED' | 'NO_PINS' */
  function check(o) {
    o = o || {}; const ip = typeof o.ip === 'string' && o.ip ? o.ip : '?';
    if (typeof o.token === 'string' && o.token && constEq(o.token, deps.getToken())) return { ok: true, role: 'operator', locked: false, retryAfter: 0, reason: 'TOKEN' };
    if (typeof o.pin !== 'string' || !o.pin) return { ok: false, role: null, locked: false, retryAfter: 0, reason: 'NONE' };
    const f = state(ip);
    if (f && f.until) return { ok: false, role: null, locked: true, retryAfter: Math.ceil((f.until - now()) / 1000), reason: 'LOCKED' };
    const pins = normPins(deps.getPins());
    if (!pins) return { ok: false, role: null, locked: false, retryAfter: 0, reason: 'NO_PINS' };
    const isAdmin = constEq(o.pin, pins.admin), isOp = constEq(o.pin, pins.operator);   // luôn so cả hai (thời gian không lộ PIN nào đúng)
    if (isAdmin || isOp) { fails.delete(ip); return { ok: true, role: isAdmin ? 'admin' : 'operator', locked: false, retryAfter: 0, reason: 'PIN' }; }
    const n = (f ? f.n : 0) + 1;
    if (n >= MAX_FAILS) { fails.set(ip, { n, until: now() + LOCK_MS }); prune(); return { ok: false, role: null, locked: true, retryAfter: Math.ceil(LOCK_MS / 1000), reason: 'BAD_PIN' }; }
    fails.set(ip, { n, until: 0 }); prune();
    return { ok: false, role: null, locked: false, retryAfter: 0, reason: 'BAD_PIN' };
  }
  return { check, reset: ip => { fails.delete(ip); }, clear: () => fails.clear(), size: () => fails.size };
}
module.exports = { ROLES, MAX_FAILS, LOCK_MS, PIN_RE, newPin, newPins, normPins, roleAtLeast, requireRole, createAuth };
