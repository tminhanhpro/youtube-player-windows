'use strict';
// K9 — NƠI DUY NHẤT chứa mọi con số Free/Pro và danh sách tính năng Pro (thuần).
// Chưa có khoá công khai thì KHÔNG khoá gì (tránh khoá mà không kích hoạt được). Không có cờ/biến môi trường tắt kiểm tra.
const TRIAL_DAYS = 7;   // dùng thử: mở hết như Pro
// Giới hạn của bản Free. Đếm thế nào: xem plan_khoa_kich_hoat.md mục 1 (các bước K10–K16 áp vào).
const LIMITS = Object.freeze({
  queue: 7,          // bài đang chờ cùng lúc
  cheerPerDay: 50,   // hiệu ứng cổ vũ mỗi ngày
  freeTemplates: 10, // mẫu Template dùng được
  downloads: 10,     // bài đang có trong kho tải
  customSfx: 5,      // hiệu ứng âm thanh riêng
  scripts: 1,        // kịch bản
  bannerColors: 3    // chữ chào mừng: kiểu mặc định, 3 màu đầu
});
// 10 mẫu Template có sẵn mà bản Free được đưa lên LED / màn chờ (10 mẫu đầu danh sách; muốn đổi thì sửa ở đây).
const FREE_TEMPLATES = Object.freeze(['vuquy-do-hy', 'tan-hon-vang', 'chao-mung-quy-khach', 'an-hoi-hong', 'dam-ngo-ruou-vang', 'dinh-hon-xanh-ngoc', 'gia-tien-nau-do', 'thanh-hon-xanh-navy', 'sinh-nhat-hong-kem', 'thoi-noi-xanh-nang']);
const templateAllowed = (st, id) => limit(st, 'freeTemplates') === Infinity || FREE_TEMPLATES.includes(String(id));
// Tính năng chỉ Pro. methods = lệnh bị chặn ở tiến trình chính; dừng / xoá / hoàn tác không nằm trong danh sách để Free vẫn làm được.
const FEATURES = Object.freeze({
  smix: { name: 'SMIX', methods: ['kmixOpen', 'kmixRunCell', 'kmixRunCol'] },
  ledfx: { name: 'LED FX', methods: ['fxovOn', 'fxbdOn', 'fxscOn'] },
  record: { name: 'Ghi hình', methods: ['recStart'] },
  live: { name: 'Phát trực tiếp', methods: ['liveStart'] },
  mapled: { name: 'Map LED', methods: ['ledMapOpen', 'ledMapSave', 'ledMapImportJson', 'setLedMapActive', 'layerMapOpen', 'layerMapGridSet', 'kmixLayerSet'] },
  multiout: { name: 'Xuất nhiều màn hình', methods: ['tv2Toggle', 'tv2Set'] },
  autorun: { name: 'Tự chạy', methods: ['autoRunStart'] },
  replay: { name: 'Phát lại', methods: ['replayPlay'] },
  tpledit: { name: 'Soạn mẫu Template', methods: ['tplEditorOpen', 'tplUserSave', 'tplKhoSave', 'tplExportPng', 'tplImgPick'] },
  project: { name: 'Lưu/mở dự án', methods: ['projectSave', 'projectOpen', 'projectNew'] }
});
const PRO = Object.freeze(Object.fromEntries(Object.values(FEATURES).flatMap(f => f.methods.map(m => [m, 1]))));
const WHY = 'Tính năng Pro. Hãy dùng thử hoặc nhập Key.';
// K18: lệnh chỉ Pro ở MỘT CHIỀU — tắt / bỏ / đưa về mặc định thì Free vẫn làm được (dữ liệu của khách không bị khoá cứng).
const PRO_IF = Object.freeze({
  setLedMapActive: a => !!a[0],                                       // '' = về canvas trong Cài đặt
  layerMapGridSet: a => !!a[0],
  kmixLayerSet: a => !!(a[1] && (a[1].map != null || a[1].zoneId)),   // ẩn/khoá/trộn/âm lượng lớp không phải Map
  tv2Toggle: (a, ctx) => !(ctx && ctx.tv2Open)                        // đang mở thì tắt được
});
const isPro = (method, args, ctx) => (method === 'setMode' ? /^(SMIX|KMIX)$/i.test(String((args || [])[0]))
  : Object.prototype.hasOwnProperty.call(PRO, method) && (!Object.prototype.hasOwnProperty.call(PRO_IF, method) || PRO_IF[method](args || [], ctx)));
// K17: Free không được VÀO SMIX (mọi nguồn: máy tính, điện thoại, phím tắt). Đang ở SMIX lúc hết hạn thì giữ nguyên, không cắt thứ đang chiếu.
const modeAllowed = (st, next, cur) => !(st && st.locked && /^(SMIX|KMIX)$/i.test(String(next)) && next !== cur);
// Lúc MỞ APP (chưa chiếu gì): Free mà chế độ đã lưu là SMIX thì mở ở FULL.
const startMode = (st, mode) => (modeAllowed(st, mode) ? mode : 'FULL');
// K17: tự cắt file khi đang ghi gọi recStop rồi recStart ngay; hết hạn giữa chừng không được làm đứt bản ghi.
// Chỉ cho đúng MỘT lần recStart {cont:true} trong 15 giây sau một recStop thành công.
function createRecContinue(now = Date.now) {
  let at = 0;
  return { stopped: () => { at = now(); }, take: o => { const ok = !!(o && o.cont === true) && at > 0 && now() - at < 15000; if (ok) at = 0; return ok; } };
}
// reason = lý do Key không dùng được (từ licensekey.status). Hết hạn hoặc lùi giờ = bản Free.
function state({ pub, licensed, trial, reason }) {
  if (!pub || licensed) return { locked: false, tier: 'pro', label: '' };
  const on = reason !== 'clock_back' && !!trial && trial.started && trial.left > 0;
  return on ? { locked: false, tier: 'trial', label: 'Dùng thử: còn ' + trial.left + ' ngày' } : { locked: true, tier: 'free', label: 'Bản Free' };
}
// Giới hạn đang áp cho trạng thái st: bản Free trả con số, còn lại là vô hạn.
function limit(st, name) {
  if (!Object.prototype.hasOwnProperty.call(LIMITS, name)) throw new Error('Unknown limit ' + name);
  return st && st.locked ? LIMITS[name] : Infinity;
}
// Câu báo khi bản Free chạm giới hạn (dùng chung cho máy tính và điện thoại).
const MESSAGES = {
  queue: n => 'Bản Free chỉ cho chờ ' + n + ' bài. Hát bớt rồi thêm tiếp, hoặc nhập Key Pro.',
  cheerPerDay: n => 'Hôm nay đã hết ' + n + ' lượt cổ vũ của bản Free. Mai có lại, hoặc nhập Key Pro.',
  downloads: n => 'Bản Free chỉ giữ được ' + n + ' bài tải sẵn. Xoá bớt file trong thư mục tải, hoặc nhập Key Pro.',
  customSfx: n => 'Bản Free chỉ có ' + n + ' hiệu ứng âm thanh riêng. Xoá bớt rồi thêm, hoặc nhập Key Pro.',
  scripts: n => 'Bản Free chỉ có ' + n + ' kịch bản. Sửa kịch bản đang có, hoặc nhập Key Pro.',
  freeTemplates: n => 'Bản Free chỉ dùng được ' + n + ' mẫu Template có sẵn đầu tiên. Chọn một trong số đó, hoặc nhập Key Pro.',
  bannerColors: n => 'Bản Free dùng chữ cỡ mặc định và ' + n + ' màu đầu; chữ đã đổi về kiểu cơ bản. Nhập Key Pro để giữ kiểu riêng.'
};
const freeMsg = name => MESSAGES[name](LIMITS[name]);
module.exports = { modeAllowed, startMode, createRecContinue, FREE_TEMPLATES, templateAllowed, freeMsg, TRIAL_DAYS, LIMITS, FEATURES, PRO, WHY, isPro, state, limit };
