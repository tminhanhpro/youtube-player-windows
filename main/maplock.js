'use strict';
/**
 * U7.8 — «Khóa show» cho Map LED và hộp Mapping. LOGIC THUẦN (không Electron), test bằng node.
 * Không làm cơ chế thứ hai: cờ khoá CHÍNH LÀ «ĐANG DIỄN» (main/showguard.js `live`, UX.6). Ở đây chỉ quyết định lệnh nào bị chặn.
 *
 *   verdict(method, { live, from, args }) -> null (cho qua) | { reason: 'SHOW_LOCK' }
 *     from: 'map' = lệnh do cửa sổ Map LED gửi · 'mapping' = do hộp Mapping của lớp gửi · khác = cửa sổ chính / TV (không bị chặn ở đây:
 *     cửa sổ chính đã có «giữ nút» của UX.6 cho việc nguy hiểm).
 *   Khi ĐANG DIỄN: Map LED không Lưu / Xoá / Đổi cấu hình đang dùng được; hộp Mapping không ghi `map` của lớp được.
 *   KHÔNG chặn: xem, xuất JSON/PNG, nhập JSON (chỉ ra bản nháp), Blackout, tắt ĐANG DIỄN, mẫu hiệu chuẩn (đã có luật riêng ở main).
 *   R4: `live` chỉ `true` đúng nghĩa mới khoá; giá trị lạ = không khoá (giống showguard).
 */
const MAP_EDITS = Object.freeze(['ledMapSave', 'ledMapRemove', 'setLedMapActive', 'setLedFit', 'setLedSize', 'setLedOffset', 'ledFitDisplay']);
const HOLD_MS = 2000;   // mở khoá Map LED: giữ nút 2 giây (plan U7.8; hộp thoại KHÔNG hỏi mật khẩu)

function verdict(method, ctx) {
  const c = ctx || {};
  if (c.live !== true) return null;
  if (c.from === 'map' && MAP_EDITS.includes(method)) return { reason: 'SHOW_LOCK' };
  if (c.from === 'mapping' && method === 'kmixLayerSet') {
    const patch = Array.isArray(c.args) ? c.args[1] : null;
    if (patch && typeof patch === 'object' && Object.prototype.hasOwnProperty.call(patch, 'map')) return { reason: 'SHOW_LOCK' };
  }
  return null;
}

module.exports = { MAP_EDITS, HOLD_MS, verdict };
