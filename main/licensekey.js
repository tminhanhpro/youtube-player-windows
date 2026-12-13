'use strict';
// U21.2 — Key gắn máy, kiểm offline: SLED-<base64url(JSON {m,e?})>.<base64url(chữ ký Ed25519)>
const crypto = require('crypto'), fs = require('fs');
const PREFIX = 'SLED-';
const day = now => { const d = new Date(now); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); };
function makeKey(code, privateKey, until) {
  const body = Buffer.from(JSON.stringify({ m: code, e: until || undefined, i: crypto.randomBytes(4).toString('hex') })).toString('base64url');
  return PREFIX + body + '.' + crypto.sign(null, Buffer.from(body), privateKey).toString('base64url');
}
function verifyKey(key, code, publicKey, now = Date.now()) {
  if (!publicKey) return { ok: false, reason: 'NOPUB' };
  const t = String(key || '').replace(/\s+/g, '');
  const m = t.length <= 300 && /^SLED-([A-Za-z0-9_-]+)\.([A-Za-z0-9_-]{86})$/.exec(t);
  if (!m) return { ok: false, reason: 'FORMAT' };
  try {
    if (!crypto.verify(null, Buffer.from(m[1]), publicKey, Buffer.from(m[2], 'base64url'))) return { ok: false, reason: 'SIGN' };
    const p = JSON.parse(Buffer.from(m[1], 'base64url').toString('utf8'));
    if (p.m !== code) return { ok: false, reason: 'MACHINE' };
    if (p.e && (!/^\d{4}-\d{2}-\d{2}$/.test(p.e) || day(now) > p.e)) return { ok: false, reason: 'EXPIRED' };
    return { ok: true, until: p.e || '' };
  } catch (e) { return { ok: false, reason: 'FORMAT' }; }
}
const read = file => { try { return JSON.parse(fs.readFileSync(file, 'utf8')) || {}; } catch (e) { return {}; } };
const write = (file, s) => fs.writeFileSync(file, JSON.stringify(s));
const keyId = key => crypto.createHash('sha256').update(String(key).replace(/\s+/g, '')).digest('hex').slice(0, 16);
// U21.1b — huỷ Key trên máy này, trả mã xác nhận để người bán cấp Key cho máy mới.
function release(file, code, publicKey, now = Date.now()) {
  const s = read(file);
  if (!verifyKey(s.key, code, publicKey, now).ok) return { ok: false, message: 'Máy này chưa kích hoạt.' };
  const k = keyId(s.key);
  delete s.key; s.released = (s.released || []).concat(k);
  s.transfer = 'SLEDX-' + Buffer.from(JSON.stringify({ m: code, k, d: day(now) })).toString('base64url');
  try { write(file, s); } catch (e) { return { ok: false, message: 'Không lưu được.' }; }
  return { ok: true, transfer: s.transfer };
}
// U21.1c — dùng thử 7 ngày. Chưa thu họ tên/SĐT vì chưa có địa chỉ nhận.
const TRIAL_DAYS = 7;
function trial(file, now = Date.now()) {
  const s = read(file), start = s.trial;
  if (!start) return { started: false, left: TRIAL_DAYS };
  const n = Math.round((Date.parse(day(now)) - Date.parse(start)) / 864e5);
  const today = day(now);
  if (s.seen && today < s.seen) return { started: true, left: 0 };   // đồng hồ bị chỉnh lùi
  if (start && s.seen !== today) { s.seen = today; try { write(file, s); } catch (e) { /* bỏ qua */ } }
  return { started: true, left: n >= 0 && n < TRIAL_DAYS ? TRIAL_DAYS - n : 0 };   // lùi đồng hồ → hết hạn
}
function startTrial(file, now = Date.now()) {
  const s = read(file);
  if (!s.trial) { s.trial = day(now); try { write(file, s); } catch (e) { return { started: false, left: TRIAL_DAYS }; } }
  return trial(file, now);
}
const TEXT = { RELEASED: 'Key này đã chuyển sang máy khác.',  NOPUB: 'Bản build này chưa có khoá công khai nên chưa kích hoạt được.', FORMAT: 'Key không đúng dạng.', SIGN: 'Key không hợp lệ.', MACHINE: 'Key này dành cho máy khác.', EXPIRED: 'Key đã hết hạn.', SAVE: 'Không lưu được Key.' };
function status(file, code, publicKey, now) {
  try { return verifyKey(JSON.parse(fs.readFileSync(file, 'utf8')).key, code, publicKey, now); } catch (e) { return { ok: false, reason: 'NONE' }; }
}
function activate(file, key, code, publicKey, now) {
  let r = verifyKey(key, code, publicKey, now);
  const s = read(file);
  if (r.ok && (s.released || []).includes(keyId(key))) r = { ok: false, reason: 'RELEASED' };
  if (r.ok) { try { delete s.transfer; write(file, Object.assign(s, { key: String(key).replace(/\s+/g, '') })); } catch (e) { r = { ok: false, reason: 'SAVE' }; } }
  return r.ok ? r : { ok: false, reason: r.reason, message: TEXT[r.reason] };
}
module.exports = { PREFIX, makeKey, verifyKey, status, activate, release, read, trial, startTrial };
