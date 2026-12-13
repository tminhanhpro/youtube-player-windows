'use strict';
// U1.1 — Khung cửa sổ Cài đặt thống nhất (logic thuần, không cần Electron).
// Mỗi giai đoạn sau chỉ việc đánh dấu mục của mình là `ready: true` rồi cắm nội dung vào renderer/settings.js.
// Mục chưa làm hiện "Sắp có".
// UX.5c — mục «Dự án» thêm Hoàn tác mở dự án / Lưu kèm file / Dự án gần đây (xem normProjectRun).
// UX.4c — thêm mục «Ghi hình & Phát trực tiếp» (Tầng 3): 3 nút mở đúng các hộp có sẵn ở cửa sổ chính (xem OPEN_DIALOGS).

/** 11 mục menu trái, theo thứ tự hiển thị. `ready`: mục đã có nội dung thật. */
const SECTIONS = Object.freeze([
  { id: 'size',     label: 'Kích thước đầu ra',    ready: true,  stage: 'U1.2' },
  { id: 'wings',    label: 'Chế độ cánh gà',       ready: true,  stage: 'U5.3' },
  { id: 'mapping',  label: 'Mapping',              ready: true,  stage: 'U6.7' },
  { id: 'gpu',      label: 'Card đồ hoạ',          ready: true,  stage: 'U18.1' },
  { id: 'remote',   label: 'Điều khiển điện thoại', ready: true,  stage: 'U16.3b' },
  { id: 'hotkeys',  label: 'Phím tắt',             ready: true,  stage: 'U17.3c' },
  { id: 'project',  label: 'Dự án',                ready: true,  stage: 'UX.5c' },
  { id: 'rec',      label: 'Ghi hình & Phát trực tiếp', ready: true, stage: 'UX.4c' },
  { id: 'ui',       label: 'Giao diện',            ready: true,  stage: 'U3.2' },
  { id: 'update',   label: 'Cập nhật',             ready: false, stage: 'U20.3' },
  { id: 'about',    label: 'Thông tin',            ready: true,  stage: 'U3.3' }
].map(s => Object.freeze(s)));

const DEFAULT_SECTION = SECTIONS[0].id;

/**
 * UX.4c — các hộp thoại của cửa sổ CHỦ mà Cài đặt được phép nhờ mở (danh sách đóng, không nhận tên lạ).
 * Cài đặt chỉ là lối vào; thư mục, bitrate, khoá luồng, thời lượng đệm vẫn do chính các hộp đó quản (không có bản sao thứ hai).
 */
const OPEN_DIALOGS = Object.freeze(['rec', 'replay', 'live']);
/** R4: tên lạ → null (không mở gì), không ném lỗi. */
const normDialog = name => (typeof name === 'string' && OPEN_DIALOGS.includes(name) ? name : null);

/**
 * UX.5c — việc về dự án mà Cài đặt được nhờ cửa sổ CHỦ chạy: hoàn tác lần mở dự án, mở lại một dự án gần đây.
 * Mở lại chỉ nhận SỐ THỨ TỰ (0..4) trong danh sách «Dự án gần đây» — Cài đặt không gửi đường dẫn; main tự tra. R4: giá trị lạ → null.
 */
const MAX_RECENT_RUN = 5;
function normProjectRun(kind, index) {
  if (kind === 'undo') return { kind: 'undo' };
  if (kind === 'open' && (typeof index === 'number' || (typeof index === 'string' && /^[0-9]{1,2}$/.test(index)))) { const i = Number(index); if (Number.isInteger(i) && i >= 0 && i < MAX_RECENT_RUN) return { kind: 'open', index: i }; }
  return null;
}

const listSections = () => SECTIONS.map(s => ({ id: s.id, label: s.label, ready: s.ready, stage: s.stage }));
const hasSection = id => typeof id === 'string' && SECTIONS.some(s => s.id === id);
/** R4: giá trị lạ → mục đầu tiên, không ném lỗi. */
const normSection = id => (hasSection(id) ? id : DEFAULT_SECTION);

/** Địa chỉ trang Cài đặt (chỉ trang cục bộ do server của app phát). */
function pageUrl(port, sectionId) {
  const p = Number(port);
  if (!Number.isInteger(p) || p < 1 || p > 65535) throw new Error('Cổng không hợp lệ');
  return 'http://127.0.0.1:' + p + '/ui/settings.html#' + normSection(sectionId);
}

/**
 * Quản lý đúng MỘT cửa sổ Cài đặt.
 * createWindow(sectionId) -> cửa sổ có isDestroyed(), isMinimized(), restore(), focus(), close(), on('closed', fn)
 * selectSection(win, sectionId) (tuỳ chọn): đổi mục khi cửa sổ đã mở.
 * Mở lần nữa thì đưa cửa sổ cũ lên trước (và đổi mục nếu người gọi chỉ định), không tạo cửa sổ thứ hai.
 */
function createManager({ createWindow, selectSection } = {}) {
  if (typeof createWindow !== 'function') throw new Error('Thiếu createWindow');
  let win = null;
  const alive = () => !!win && !(typeof win.isDestroyed === 'function' && win.isDestroyed());
  return {
    isOpen: () => alive(),
    open(sectionId) {
      if (alive()) {
        if (typeof win.isMinimized === 'function' && win.isMinimized()) win.restore();
        if (sectionId != null && typeof selectSection === 'function') selectSection(win, normSection(sectionId));
        win.focus();
        return true;
      }
      const w = createWindow(normSection(sectionId));
      win = w;
      w.on('closed', () => { if (win === w) win = null; });
      return true;
    },
    close() { if (alive()) { win.close(); return true; } return false; }
  };
}

module.exports = { SECTIONS, DEFAULT_SECTION, OPEN_DIALOGS, MAX_RECENT_RUN, normDialog, normProjectRun, listSections, hasSection, normSection, pageUrl, createManager };
