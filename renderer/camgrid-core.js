'use strict';
/**
 * U10.5c-2 — Clip camera trên lưới: LOGIC THUẦN (không DOM, không gọi main) để test bằng node.
 *   baseOf(id)                    phần id clip lưới dùng trong id clip Bàn LED ('cam:<base>:<hash>', xem main/mixer.js camClip)
 *   gridIdOf(ledId, clips)        id clip LƯỚI (loại cam) ứng với id clip Bàn LED; không khớp -> ''
 *   lostByDevices(clips, devs)    enumerateDevices: Set id clip cam mà thiết bị KHÔNG còn trong danh sách; null = không kết luận được
 *                                 (chưa cấp quyền camera thì mọi deviceId đều rỗng; hoặc không có clip cam)
 *   deviceLabel(d, i)             tên hiển thị của thiết bị ('Camera n' nếu chưa có tên)
 *   LOST_TEXT / LOST_HINT         chữ «Mất camera» trên ô + lời giải thích
 * Chỉ để VẼ nhãn trên ô: main không biết camera còn cắm hay không, và ô «Mất camera» vẫn bấm GO được (cửa sổ vẽ thử lại mỗi 3 giây — U10.5b).
 */
(function (root) {
  const LOST_TEXT = 'Mất camera';
  const LOST_HINT = 'Mất camera: không mở được thiết bị này (rút ra, đang bận hoặc Windows chưa cho phép). Cắm lại là tự chạy lại; hoặc bấm ⋯ → Đổi camera…';
  const baseOf = id => String(id == null ? 'x' : id).replace(/[^A-Za-z0-9_-]/g, '').slice(0, 20) || 'x';
  const isCam = c => !!c && c.type === 'cam' && typeof c.id === 'string';
  function gridIdOf(ledId, clips) {
    if (typeof ledId !== 'string' || !Array.isArray(clips)) return '';
    const c = clips.find(x => isCam(x) && ledId.startsWith('cam:' + baseOf(x.id) + ':'));
    return c ? c.id : '';
  }
  function lostByDevices(clips, devs) {
    const cams = (Array.isArray(clips) ? clips : []).filter(c => isCam(c) && typeof c.deviceId === 'string');
    if (!cams.length || !Array.isArray(devs)) return null;
    const have = new Set(devs.filter(d => d && d.kind === 'videoinput' && typeof d.deviceId === 'string' && d.deviceId).map(d => d.deviceId));
    if (!have.size) return null;   // chưa có quyền (deviceId rỗng) hoặc không có camera nào: không đoán
    return new Set(cams.filter(c => !have.has(c.deviceId)).map(c => c.id));
  }
  const deviceLabel = (d, i) => ((d && typeof d.label === 'string' ? d.label : '').trim() || 'Camera ' + ((Number(i) || 0) + 1));
  const api = { LOST_TEXT, LOST_HINT, baseOf, gridIdOf, lostByDevices, deviceLabel };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.ytpCamGrid = api;
})(typeof window !== 'undefined' ? window : globalThis);
