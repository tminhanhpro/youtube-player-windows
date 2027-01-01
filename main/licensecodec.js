'use strict';
// K1 — base32 Crockford + CRC-16/CCITT-FALSE (thuần).
const ABC = '0123456789ABCDEFGHJKMNPQRSTVWXYZ';
function encode(buf) {
  let bits = 0, v = 0, out = '';
  for (const b of buf) { v = ((v << 8) | b) & 0xfff; bits += 8; while (bits >= 5) out += ABC[(v >>> (bits -= 5)) & 31]; }
  return bits ? out + ABC[(v << (5 - bits)) & 31] : out;
}
const clean = t => String(t || '').toUpperCase().replace(/[\s-]+/g, '');
const fix = t => t.replace(/O/g, '0').replace(/[IL]/g, '1');
function decode(text) {
  let bits = 0, v = 0; const out = [], t = fix(clean(text));
  for (const c of t) {
    const n = ABC.indexOf(c); if (n < 0) return null;
    v = ((v << 5) | n) & 0xfff; bits += 5; if (bits >= 8) out.push((v >>> (bits -= 8)) & 255);
  }
  const b = Buffer.from(out);
  return encode(b) === t ? b : null;   // bit đệm phải bằng 0
}
function crc16(buf) {
  let c = 0xffff;
  for (const b of buf) { c ^= b << 8; for (let i = 0; i < 8; i++) c = (c & 0x8000 ? (c << 1) ^ 0x1021 : c << 1) & 0xffff; }
  return c;
}
module.exports = { ABC, encode, decode, clean, crc16 };
