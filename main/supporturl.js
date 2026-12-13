'use strict';
// U19.3 — địa chỉ «trang hỗ trợ» (thuần). normalize(x) -> chuỗi https hợp lệ | '' (trống/không nhận).
// Chỉ nhận https; gõ thiếu giao thức (zalo.me/..., m.me/...) thì thêm https://. Không nhận file:, javascript:, http:, có tài khoản/mật khẩu.
const MAX = 500;
function normalize(x) {
  if (typeof x !== 'string') return '';
  let s = x.trim();
  if (!s || s.length > MAX || /[\u0000-\u0020\u007f\\]/.test(s)) return '';
  if (!/^[a-z][a-z0-9+.-]*:/i.test(s)) s = 'https://' + s;
  let u;
  try { u = new URL(s); } catch (e) { return ''; }
  if (u.protocol !== 'https:' || u.username || u.password || !u.hostname.includes('.')) return '';
  return u.href.length <= MAX ? u.href : '';
}
module.exports = { MAX, normalize };
