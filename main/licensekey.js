'use strict';
// K3 — Khoá theo spec: SLED- + base32(payload 27 byte + chữ ký Ed25519 64 byte + CRC 2 byte).
const crypto = require('crypto'), fs = require('fs');
const C = require('./licensecodec');
const PREFIX = 'SLED-', EPOCH = Date.UTC(2020, 0, 1), FOREVER = 0xffff;
const day = now => { const d = new Date(now); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); };
const dayNum = iso => Math.round((Date.parse(iso) - EPOCH) / 864e5);
const isoOf = n => new Date(EPOCH + n * 864e5).toISOString().slice(0, 10);
const signed = payload => Buffer.concat([Buffer.from('SLED-LIC1\0'), payload]);
const machineBytes = code => C.decode(code);
function makeKey(code, privateKey, until, o = {}) {
  const p = Buffer.alloc(27), m = machineBytes(code);
  if (!m || m.length !== 10) throw new Error('Mã máy không hợp lệ');
  p[0] = 1; p[1] = o.pkg || 1;
  p.writeUInt16BE(dayNum(day(o.now || Date.now())), 2);
  p.writeUInt16BE(until ? dayNum(until) : FOREVER, 4);
  p[6] = o.maxMachines || 1;
  if (o.customer) Buffer.from(o.customer, 'hex').copy(p, 7, 0, 6);
  p.writeUInt32BE(o.serial === undefined ? crypto.randomBytes(4).readUInt32BE() : o.serial, 13);
  m.copy(p, 17);
  const body = Buffer.concat([p, crypto.sign(null, signed(p), privateKey)]), crc = Buffer.alloc(2);
  crc.writeUInt16BE(C.crc16(body));
  return PREFIX + C.encode(Buffer.concat([body, crc])).match(/.{1,5}/g).join('-');
}
function parse(key) {
  const t = C.clean(key);
  if (t.length > 300 || !t.startsWith('SLED')) return null;
  const b = C.decode(t.slice(4));
  if (!b || b.length !== 93 || C.crc16(b.subarray(0, 91)) !== b.readUInt16BE(91) || b[0] !== 1) return null;
  return { p: b.subarray(0, 27), sig: b.subarray(27, 91) };
}
// Mã khách: 6 byte đầu SHA-256 của số điện thoại (chỉ chữ số).
const customerCode = phone => crypto.createHash('sha256').update(String(phone || '').replace(/\D/g, '')).digest('hex').slice(0, 12);
const NOBODY = '000000000000';
function verifyKey(key, code, publicKey, now = Date.now(), o = {}) {
  if (!publicKey) return { ok: false, reason: 'NOPUB' };
  const k = parse(key);
  if (!k) return { ok: false, reason: 'not_found' };
  const p = k.p;
  try { if (!crypto.verify(null, signed(p), publicKey, k.sig)) return { ok: false, reason: 'bad_signature' }; }
  catch (e) { return { ok: false, reason: 'bad_signature' }; }
  const m = machineBytes(code);
  if (!m || !m.equals(p.subarray(17))) return { ok: false, reason: 'machine_mismatch' };
  const customer = p.subarray(7, 13).toString('hex'), serial = p.readUInt32BE(13);
  if (o.customer && o.customer !== NOBODY && customer !== o.customer) return { ok: false, reason: 'customer_mismatch' };
  if ((o.blacklist || require('./license-blacklist')).includes(serial)) return { ok: false, reason: 'disabled' };
  const exp = p.readUInt16BE(4), until = exp === FOREVER ? '' : isoOf(exp);
  if (o.maxSeen && dayNum(o.maxSeen) - dayNum(day(now)) > 2) return { ok: false, reason: 'clock_back' };
  if (until && day(now) > until) return { ok: false, reason: 'expired', until };
  const daysLeft = until ? exp - dayNum(day(now)) : null;
  return { ok: true, until, daysLeft, warn: daysLeft !== null && daysLeft <= 7, pkg: p[1], issued: isoOf(p.readUInt16BE(2)), maxMachines: p[6], customer, serial };
}
const read = file => { try { return JSON.parse(fs.readFileSync(file, 'utf8')) || {}; } catch (e) { return {}; } };
const write = (file, s) => fs.writeFileSync(file, JSON.stringify(s));
// K6 — huỷ Key trên máy này theo số serial, trả mã chuyển để người bán cấp Key cho máy mới.
function release(file, code, publicKey, now = Date.now()) {
  const s = read(file);
  const r = verifyKey(s.key, code, publicKey, now);
  if (!r.ok) return { ok: false, message: 'Máy này chưa kích hoạt.' };
  delete s.key; s.released = (s.released || []).concat(r.serial);
  s.transfer = 'SLEDX-' + Buffer.from(JSON.stringify({ m: code, s: r.serial, d: day(now) })).toString('base64url');
  try { write(file, s); } catch (e) { return { ok: false, message: 'Không lưu được.' }; }
  return { ok: true, transfer: s.transfer };
}
// U21.1c — dùng thử 7 ngày. Chưa thu họ tên/SĐT vì chưa có địa chỉ nhận.
const { TRIAL_DAYS } = require('./licensegate');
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
const TEXT = { RELEASED: 'Key này đã chuyển sang máy khác.',  NOPUB: 'Bản build này chưa có khoá công khai nên chưa kích hoạt được.', not_found: 'Key không đúng hoặc gõ sai ký tự.', bad_signature: 'Key không hợp lệ.', machine_mismatch: 'Key này dành cho máy khác.', expired: 'Key đã hết hạn.', clock_back: 'Giờ máy bị lùi. Hãy chỉnh lại ngày giờ.', customer_mismatch: 'Key này của khách hàng khác.', disabled: 'Key đã bị vô hiệu.', SAVE: 'Không lưu được Key.' };
function status(file, code, publicKey, now) {
  try { const s = JSON.parse(fs.readFileSync(file, 'utf8'));
    if (!s.key) return { ok: false, reason: 'NONE' };   // chưa nhập khoá: không phải «khoá sai»
    const r = verifyKey(s.key, code, publicKey, now, { customer: s.license_customer, maxSeen: s.license_max_seen });
    const today = day(now === undefined ? Date.now() : now);
    if (r.ok && !(s.license_max_seen >= today)) { s.license_max_seen = today; try { write(file, s); } catch (e) { /* bỏ qua */ } }
    return r; } catch (e) { return { ok: false, reason: 'NONE' }; }
}
function activate(file, key, code, publicKey, now) {
  const s = read(file);
  let r = verifyKey(key, code, publicKey, now, { customer: s.license_customer, maxSeen: s.license_max_seen });
  if (r.ok && (s.released || []).includes(r.serial)) r = { ok: false, reason: 'RELEASED' };
  if (r.ok) { try { delete s.transfer; if (r.customer !== NOBODY) s.license_customer = r.customer; write(file, Object.assign(s, { key: String(key).replace(/\s+/g, '') })); } catch (e) { r = { ok: false, reason: 'SAVE' }; } }
  return r.ok ? r : { ok: false, reason: r.reason, message: TEXT[r.reason] };
}
module.exports = { PREFIX, makeKey, customerCode, verifyKey, status, activate, release, read, trial, startTrial };
