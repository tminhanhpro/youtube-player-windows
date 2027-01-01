'use strict';
/**
 * U2.4 — Chọn màn hình Output. LOGIC THUẦN (không Electron): nhận danh sách màn hình dạng `screen.getAllDisplays()` (hoặc bản giả khi test).
 *   normPick(v)        -> { id, x, y, w, h } | null   (giá trị lạ/thiếu -> null, không ném lỗi — R4)
 *   describe(d, i, primaryId, hostId, pickId) -> một dòng cho danh sách: { id, n, label, name, x, y, w, h, pw, ph, scale, primary, host, picked }
 *   list(displays, hostId, pick, primaryId) -> mảng dòng như trên (màn điều khiển `host:true` KHÔNG chọn được ở U2.4; xuất trên màn chính là U2.6)
 *   resolve({ displays, hostId, pick, fullscreen }) -> { target, via, lost, pick }
 *        U2.6: fullscreen=true (công tắc «Toàn màn hình» đang có hiệu lực) -> target = CHÍNH màn điều khiển, via 'host' (không đụng/xoá lựa chọn tay `pick`); không thấy màn điều khiển thì làm như thường.
 *        via: 'host' (U2.6) | 'id' (nhận đúng id) | 'bounds' (id đổi vì đổi cổng nhưng đúng vị trí/cỡ cũ -> nhận lại) | 'auto' (màn ngoài đầu tiên) | null (không có màn nào)
 *        lost: có đặt tay nhưng màn đó không còn -> đang dùng Tự động. `pick` = bản ghi mới cần lưu (id/vị trí cập nhật) hoặc giữ nguyên.
 *        Màn đã chọn KHÔNG bị xoá khi mất: cắm lại là nhận lại.
 *   chip(info)         -> { text, tip, on } cho nhãn «Chưa xuất / Đang xuất 1920×1080» trên thanh trên
 * Kích thước ghi theo ĐIỂM ẢNH THẬT (cỡ màn × Scale của Windows), cùng cách ledScaleInfo ở main.js.
 */
const NO_SCREEN_MSG = 'Chưa thấy màn hình TV/LED thứ hai.';
const NO_SCREEN_DETAIL = 'Cắm HDMI, nhấn Windows + P và chọn Mở rộng, rồi nhấn PHÁT lại.';
const NO_SCREEN_TEXT = NO_SCREEN_MSG + ' ' + NO_SCREEN_DETAIL;
// U2.6: xuất toàn màn hình ngay trên màn hình điều khiển (chế độ thử khi chỉ có một màn)
const FULLSCREEN_MSG = 'Output sẽ mở toàn màn hình trên chính màn hình điều khiển và che giao diện.';
const FULLSCREEN_DETAIL = 'Nhấn Esc trên Output để tắt Output và quay lại giao diện điều khiển.';
const FULLSCREEN_TEXT = FULLSCREEN_MSG + ' ' + FULLSCREEN_DETAIL;

const num = v => (typeof v === 'number' && Number.isFinite(v) ? v : null);
const int = v => { const n = num(v); return n === null ? null : Math.round(n); };

function normPick(v) {
  if (!v || typeof v !== 'object') return null;
  const id = int(v.id), x = int(v.x), y = int(v.y), w = int(v.w), h = int(v.h);
  if (id === null || id < 0 || x === null || y === null || w === null || h === null || w <= 0 || h <= 0) return null;
  return { id, x, y, w, h };
}

function boundsOf(d) {
  const b = d && d.bounds && typeof d.bounds === 'object' ? d.bounds : {};
  return { x: int(b.x) || 0, y: int(b.y) || 0, w: int(b.width) || 0, h: int(b.height) || 0 };
}

function describe(d, i, primaryId, hostId, pickId) {
  const b = boundsOf(d), sf = num(d && d.scaleFactor) > 0 ? d.scaleFactor : 1;
  const sz = d && d.size && num(d.size.width) > 0 && num(d.size.height) > 0 ? d.size : { width: b.w, height: b.h };
  const name = typeof (d && d.label) === 'string' ? d.label.trim().slice(0, 60) : '';
  const id = int(d && d.id);
  return {
    id, n: i + 1, name, label: 'Màn ' + (i + 1) + (name ? ' · ' + name : ''),
    x: b.x, y: b.y, w: b.w, h: b.h, pw: Math.round(sz.width * sf), ph: Math.round(sz.height * sf), scale: sf,
    primary: id === primaryId, host: id === hostId, picked: pickId !== null && pickId !== undefined && id === pickId
  };
}

function list(displays, hostId, pick, primaryId) {
  const all = Array.isArray(displays) ? displays.filter(d => d && int(d.id) !== null) : [];
  return all.map((d, i) => describe(d, i, primaryId, hostId, pick ? pick.id : null));
}

function resolve(o) {
  const all = Array.isArray(o && o.displays) ? o.displays.filter(d => d && int(d.id) !== null) : [];
  const hostId = o ? o.hostId : null;
  const pick = normPick(o && o.pick);
  const cand = all.filter(d => d.id !== hostId);
  if (o && o.fullscreen === true) {   // U2.6: phủ cả màn điều khiển (để thử khi chỉ có một màn)
    const h = all.find(d => d.id === hostId);
    if (h) return { target: h, via: 'host', lost: false, pick };
  }
  if (pick) {
    let d = cand.find(x => x.id === pick.id), via = 'id';
    if (!d) { d = cand.find(x => { const b = boundsOf(x); return b.x === pick.x && b.y === pick.y && b.w === pick.w && b.h === pick.h; }); via = 'bounds'; }
    if (d) { const b = boundsOf(d); return { target: d, via, lost: false, pick: { id: d.id, x: b.x, y: b.y, w: b.w, h: b.h } }; }
    const a = cand[0] || null;
    return { target: a, via: a ? 'auto' : null, lost: true, pick };
  }
  const a = cand[0] || null;
  return { target: a, via: a ? 'auto' : null, lost: false, pick: null };
}

/** info = { mode: 'AUTO'|'OFF', active, windowOpen, target: dòng|null, lost, pickedLabel? } */
function chip(info) {
  const i = info && typeof info === 'object' ? info : {};
  if (i.active && i.target && i.via === 'host') return { on: true, text: 'Đang xuất ' + i.target.pw + '×' + i.target.ph, tip: 'Đang xuất TOÀN MÀN HÌNH trên «' + i.target.label + '» (màn hình điều khiển). Nhấn Esc trên Output để tắt.' };
  if (i.active && i.target) return { on: true, text: 'Đang xuất ' + i.target.pw + '×' + i.target.ph, tip: 'Đang xuất ra «' + i.target.label + '» (' + i.target.pw + '×' + i.target.ph + ' điểm ảnh).' };
  if (i.mode === 'OFF') return { on: false, text: 'Chưa xuất', tip: 'Output đang TẮT. Bấm «Bật Output» để xuất ra màn hình ngoài.' };
  if (!i.target) return { on: false, text: 'Chưa xuất', tip: NO_SCREEN_TEXT };
  return { on: false, text: 'Chưa xuất', tip: 'Đang mở cửa sổ Output trên «' + i.target.label + '»…' };
}

module.exports = { NO_SCREEN_MSG, NO_SCREEN_DETAIL, NO_SCREEN_TEXT, FULLSCREEN_MSG, FULLSCREEN_DETAIL, FULLSCREEN_TEXT, normPick, describe, list, resolve, chip };
