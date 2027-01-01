'use strict';
/**
 * T7 — âm lượng riêng và ghi chú của MỘT bài trong máy. Chỉ ghi khi khác mặc định (dữ liệu cũ không đổi).
 *   of(o) -> { vol?: 0..99, note?: chuỗi ≤ 120 ký tự }   (vol 100 = mặc định nên bỏ; giá trị lạ bỏ)
 */
const { clean } = require('./util');
const MAX_NOTE = 120;
function of(o) {
  const r = {};
  if (!o || typeof o !== 'object') return r;
  const v = o.vol === '' || o.vol == null || typeof o.vol === 'boolean' ? NaN : Number(o.vol);
  if (Number.isFinite(v) && v >= 0 && Math.round(v) < 100) r.vol = Math.round(v);
  const note = typeof o.note === 'string' ? clean(o.note, MAX_NOTE) : '';
  if (note) r.note = note;
  return r;
}
module.exports = { of, MAX_NOTE };
