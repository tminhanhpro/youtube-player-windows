'use strict';
/**
 * GĐ20.5 — Danh sách "Dự án gần đây", LOGIC THUẦN. Tối đa 5 đường dẫn file *.ytp.json, mới nhất ở đầu, không trùng (Windows không phân biệt hoa/thường).
 * Dữ liệu lạ (không phải mảng, phần tử không phải chuỗi, rỗng, dài quá 1024 ký tự) bị bỏ; luôn trả về mảng sạch.
 */
const MAX = 5, MAX_PATH = 1024;
const key = p => p.toLowerCase();

function normRecent(v) {
  const out = [], seen = new Set();
  for (const p of Array.isArray(v) ? v : []) {
    if (typeof p !== 'string' || !p.trim() || p.length > MAX_PATH || /[\u0000-\u001f]/.test(p)) continue;
    if (seen.has(key(p))) continue;
    seen.add(key(p)); out.push(p);
    if (out.length >= MAX) break;
  }
  return out;
}
/** Đưa `p` lên đầu (bỏ bản trùng), cắt còn 5. `p` không hợp lệ thì giữ nguyên danh sách. */
function pushRecent(list, p) {
  if (typeof p !== 'string' || !p.trim() || p.length > MAX_PATH) return normRecent(list);
  return normRecent([p, ...normRecent(list).filter(x => key(x) !== key(p))]);
}
const removeRecent = (list, p) => normRecent(list).filter(x => typeof p !== 'string' || key(x) !== key(p));
const hasRecent = (list, p) => typeof p === 'string' && normRecent(list).some(x => key(x) === key(p));

module.exports = { MAX, MAX_PATH, normRecent, pushRecent, removeRecent, hasRecent };
