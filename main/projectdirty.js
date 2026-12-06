'use strict';
/**
 * U2.1 — Trạng thái "chưa lưu" (dirty) của dự án. LOGIC THUẦN (không Electron, không đĩa), test bằng node.
 *
 * So ảnh chụp 6 khoá dự án (decks, clips, tplUser, tplEvent, kmix, ledMaps — đúng `project.collect`) với lần Lưu / Mở / Mới gần nhất,
 * bằng mã băm SHA-256 của JSON CHUẨN HOÁ (khoá đối tượng xếp thứ tự chữ cái nên thứ tự khoá không ảnh hưởng; thứ tự phần tử mảng vẫn tính).
 *   Mở app mới = sạch (lần hỏi đầu tiên chụp ảnh gốc ngay).   Tên dự án mặc định "Dự án mới".
 *   Sửa dữ liệu -> dirty; Lưu -> sạch; sửa rồi hoàn về đúng như cũ -> lại sạch (so nội dung, không đếm số lần sửa).
 *   Đổi tên một mình KHÔNG làm dự án thành chưa lưu (tên chỉ ghi vào file lúc Lưu).
 *   Hoàn tác mở dự án (projectundo): `undoLoad()` trả ảnh gốc + tên về trước lần Mở gần nhất; nếu trước đó đang chưa lưu thì vẫn chưa lưu.
 * Chỉ ĐỌC dữ liệu qua `collect()`; không ghi gì vào store, không đụng nhạc/LED (R11). collect ném lỗi -> coi là chưa lưu (an toàn: hỏi lưu còn hơn mất dữ liệu).
 */
const crypto = require('crypto');

const DEFAULT_NAME = 'Dự án mới', MAX_NAME = 60;

/** Chuỗi JSON chuẩn hoá: khoá đối tượng xếp A-Z, bỏ khoá undefined, số/chuỗi/boolean/null giữ nguyên. */
function canon(v) {
  if (Array.isArray(v)) return '[' + v.map(x => (x === undefined ? 'null' : canon(x))).join(',') + ']';
  if (v && typeof v === 'object') {
    return '{' + Object.keys(v).sort().filter(k => v[k] !== undefined).map(k => JSON.stringify(k) + ':' + canon(v[k])).join(',') + '}';
  }
  return JSON.stringify(v === undefined ? null : v);
}
/** Mã băm (hex) của dữ liệu dự án đã chuẩn hoá. */
const hashOf = data => crypto.createHash('sha256').update(canon(data), 'utf8').digest('hex');
/** Tên hợp lệ: bỏ ký tự điều khiển, gộp khoảng trắng, tối đa 60 ký tự; rỗng/không phải chuỗi -> "Dự án mới". */
function cleanName(v) {
  const s = typeof v === 'string' ? v.replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim() : '';
  return s.slice(0, MAX_NAME).trim() || DEFAULT_NAME;
}

/**
 * createTracker({ collect, prime? }) — collect() -> dữ liệu 6 khoá đã làm sạch (thường `() => project.collect(store)`); prime() mồi dữ liệu mặc định (xem bên dưới).
 *   name()                    tên dự án hiện tại (mặc định "Dự án mới")
 *   isDirty()                 true nếu dữ liệu khác ảnh gốc (lần hỏi đầu tiên: chụp ảnh gốc và trả false)
 *   state()                   { name, dirty }
 *   rename(name)              đổi tên, không đổi trạng thái chưa lưu
 *   markSaved(name?)          vừa Lưu xong: ảnh gốc = dữ liệu bây giờ (và đặt tên nếu có)
 *   markOpened(name?)         vừa Mở dự án xong: như markSaved, nhưng nhớ ảnh gốc + tên cũ để hoàn tác được
 *   markNew()                 vừa nạp dự án trống: ảnh gốc = dữ liệu bây giờ, tên về "Dự án mới" (nhớ bản cũ như markOpened)
 *   undoLoad()                hoàn tác mở/Mới: trả ảnh gốc + tên về trước lần đó; false nếu không có gì để hoàn tác
 */
function createTracker({ collect, prime } = {}) {
  if (typeof collect !== 'function') throw new Error('Thiếu collect');
  let base = null, nm = DEFAULT_NAME, prev = null, primed = false;
  // `prime` (tuỳ chọn) chạy ĐÚNG MỘT LẦN trước lần chụp đầu. Cần khi store còn trống: Clips/Kmix sinh id tab/lớp ngẫu nhiên và chỉ ghi vào store lần đọc đầu,
  // nên nếu chưa "mồi" thì hai lần collect liên tiếp cho hai kết quả khác nhau (luôn thấy chưa lưu). Ở main: prime = () => { clips.list(); kmix.get(); }.
  const snap = () => {
    if (!primed) { primed = true; if (typeof prime === 'function') { try { prime(); } catch (e) { /* bỏ qua */ } } }
    try { return hashOf(collect()); } catch (e) { return null; }   // null = không đọc được
  };
  const baseline = () => { base = snap(); };
  return {
    name: () => nm,
    isDirty() {
      if (base === null) { baseline(); if (base !== null) return false; return true; }   // lần đầu: mở app = sạch; đọc lỗi = coi là chưa lưu
      const now = snap();
      return now === null || now !== base;
    },
    state() { return { name: nm, dirty: this.isDirty() }; },
    rename(name) { nm = cleanName(name); return nm; },
    markSaved(name) { if (name !== undefined) nm = cleanName(name); baseline(); return this.state(); },
    markOpened(name) { prev = { base, nm }; nm = cleanName(name); baseline(); return this.state(); },
    markNew() { prev = { base, nm }; nm = DEFAULT_NAME; baseline(); return this.state(); },
    undoLoad() { if (!prev) return false; base = prev.base; nm = prev.nm; prev = null; return true; }
  };
}

module.exports = { DEFAULT_NAME, MAX_NAME, canon, hashOf, cleanName, createTracker };
