'use strict';
const fs = require('fs');
const path = require('path');
const { newToken } = require('./util');
const outputs = require('./outputs');
const tvpick = require('./tvpick');
const autorun = require('./autorun');
const recconf = require('./recconf');
const liveconf = require('./liveconf');
const replayconf = require('./replayconf');
const { normRecent } = require('./projectrecent');

/** Lưu cài đặt/thể loại/yêu thích/hàng đợi vào một file JSON (thay SharedPreferences của Android). */
class Store {
  constructor(dir) {
    this.file = path.join(dir, 'settings.json');
    this.data = {};
    // UX.12b: true = máy MỚI (chưa có settings.json lúc mở app) — dùng để quyết định hướng dẫn lần đầu; file có nhưng hỏng vẫn coi là máy cũ.
    this.fresh = !fs.existsSync(this.file);
    try { this.data = JSON.parse(fs.readFileSync(this.file, 'utf8')) || {}; } catch (e) { this.data = {}; this.fresh = e.code === 'ENOENT'; }
    this._t = null;
  }
  get(k, d) { return this.data[k] === undefined ? d : this.data[k]; }
  set(k, v) { this.data[k] = v; this._saveSoon(); }
  /** Bỏ hẳn một khoá (đọc lại ra giá trị mặc định). GĐ20.6: Về mặc định. */
  remove(k) { delete this.data[k]; this._saveSoon(); }
  _saveSoon() {
    if (this._t) return;
    this._t = setTimeout(() => { this._t = null; this.flush(); }, 400);
  }
  flush() {
    try {
      fs.mkdirSync(path.dirname(this.file), { recursive: true });
      const tmp = this.file + '.tmp';
      fs.writeFileSync(tmp, JSON.stringify(this.data));
      fs.renameSync(tmp, this.file);
    } catch (e) { /* bỏ qua */ }
  }
}

/** 3 chế độ giao diện (GĐ11). Giá trị lạ luôn bị ép về KARAOKE = giao diện cũ, không đổi gì. */
const UI_MODES = ['KARAOKE', 'FULL', 'SMIX'];
// 'KMIX' là tên cũ của chế độ SMIX: dữ liệu/điện thoại cũ còn gửi 'KMIX' thì tự đổi sang 'SMIX'.
const normMode = v => { if (v === 'KMIX') v = 'SMIX'; return typeof v === 'string' && UI_MODES.includes(v) ? v : 'KARAOKE'; };

/** Chuyển cảnh Bàn LED (GĐ13.11). Kiểu Quick Play: 'tbar' = theo ô đang gán cho T-Bar; còn lại là kiểu cố định. Giá trị lạ luôn về 'tbar'. */
const QUICK_FX = ['tbar', 'cut', 'fade', 'merge', 'wipe', 'cubezoom', 'stinger1', 'stinger2'];
const normQuickFx = v => (typeof v === 'string' && QUICK_FX.includes(v) ? v : 'tbar');
/** Số giây: chỉ nhận số hữu hạn (hoặc chuỗi số), ép vào [min,max], làm tròn 0,1 giây; null/rỗng/chữ/NaN/mảng -> mặc định (không ép null thành 0). */
function normSec(v, def, min, max) {
  const ok = (typeof v === 'number') || (typeof v === 'string' && v.trim() !== '');
  const n = ok ? Number(v) : NaN;
  if (!Number.isFinite(n)) return def;
  return Math.round(Math.min(max, Math.max(min, n)) * 10) / 10;
}

/**
 * Stinger (GĐ13.14): 2 ô, mỗi ô { file, cutMs }. `file` = đường dẫn video (nên là .webm có nền trong suốt) hoặc '' (chưa chọn);
 * `cutMs` = lúc đổi hình bên dưới, tính từ đầu video stinger (0–10000 ms, mặc định 500). Dữ liệu lạ luôn về mặc định, luôn đủ 2 ô.
 */
const STINGER_CUT_DEF = 500, STINGER_CUT_MAX = 10000;
function normStinger(s) {
  s = s && typeof s === 'object' && !Array.isArray(s) ? s : {};
  const ok = typeof s.cutMs === 'number' || (typeof s.cutMs === 'string' && s.cutMs.trim() !== '');
  const n = ok ? Number(s.cutMs) : NaN;
  return { file: typeof s.file === 'string' ? s.file.slice(0, 1024) : '', cutMs: Number.isFinite(n) ? Math.min(STINGER_CUT_MAX, Math.max(0, Math.round(n))) : STINGER_CUT_DEF };
}
const normStingers = v => { const a = Array.isArray(v) ? v : []; return [normStinger(a[0]), normStinger(a[1])]; };

/**
 * 4 ô T-Bar (GĐ13.16): mỗi ô nhớ một kiểu chuyển cảnh { fx:'fade'|'merge'|'wipe'|'cubezoom', ms (200–5000), dir:'left'|'right'|'up'|'down' }.
 * `tbarActive` (0–3) là ô đang gán cho cần T-Bar và cho Quick Play "Theo T-Bar". Giá trị lạ luôn về mặc định (kiểu lạ -> fade); luôn đủ 4 ô.
 * Mặc định để 4 nút khác nhau thấy ngay: 1 Fade · 2 Merge · 3 Wipe ← · 4 Wipe → (cùng 0,8 giây như nút FADE).
 */
const TBAR_FX = ['fade', 'merge', 'wipe', 'cubezoom'], TBAR_DIRS = ['left', 'right', 'up', 'down'];
const TBAR_MS_DEF = 800, TBAR_MS_MIN = 200, TBAR_MS_MAX = 5000;
const TBAR_DEFAULTS = [{ fx: 'fade', ms: TBAR_MS_DEF, dir: 'left' }, { fx: 'merge', ms: TBAR_MS_DEF, dir: 'left' }, { fx: 'wipe', ms: TBAR_MS_DEF, dir: 'left' }, { fx: 'wipe', ms: TBAR_MS_DEF, dir: 'right' }];
function normTbarSlot(s, i) {
  const d = TBAR_DEFAULTS[i] || TBAR_DEFAULTS[0];
  if (!s || typeof s !== 'object' || Array.isArray(s)) return { ...d };
  const fx = TBAR_FX.includes(s.fx) ? s.fx : 'fade';
  const ok = typeof s.ms === 'number' || (typeof s.ms === 'string' && s.ms.trim() !== '');
  const n = ok ? Number(s.ms) : NaN;
  return { fx, ms: Number.isFinite(n) ? Math.min(TBAR_MS_MAX, Math.max(TBAR_MS_MIN, Math.round(n))) : TBAR_MS_DEF, dir: TBAR_DIRS.includes(s.dir) ? s.dir : 'left' };
}
const normTbarSlots = v => { const a = Array.isArray(v) ? v : []; return [0, 1, 2, 3].map(i => normTbarSlot(a[i], i)); };
/** Chỉ số ô T-Bar hợp lệ (0–3) hoặc -1. Chỉ nhận số/chuỗi số: null, '', true, [] KHÔNG bị ép thành ô 1. */
const tbarIndex = v => { const n = typeof v === 'number' || (typeof v === 'string' && v.trim() !== '') ? Number(v) : NaN; return Number.isInteger(n) && n >= 0 && n <= 3 ? n : -1; };
const normTbarActive = v => Math.max(0, tbarIndex(v));

/**
 * Thiết bị âm thanh ra (GĐ15.6): lưu theo `deviceId`, không theo tên. 'default' = Tự động (HDMI nếu có, không thì mặc định Windows).
 * Chỉ nhận chuỗi không rỗng (tối đa 300 ký tự); null/số/mảng/chuỗi rỗng -> 'default'. Chuỗi 'communications' cũng về 'default' (không phải thiết bị thật).
 */
const SINK_DEFAULT = 'default';
const normSink = v => (typeof v === 'string' && v.trim() !== '' && v.length <= 300 && v.trim() !== 'communications' ? v.trim() : SINK_DEFAULT);

/** Các cài đặt có giá trị mặc định giống bản Android. */
class Settings {
  constructor(store) { this.s = store; }
  // AUTO | STREAM | IFRAME
  get backend() { return this.s.get('backend', 'AUTO'); }
  set backend(v) { this.s.set('backend', v); }
  get maxHeight() { return this.s.get('maxHeight', 720); }
  set maxHeight(v) { this.s.set('maxHeight', v); }
  get tickerMode() { return this.s.get('tickerMode', 'ALWAYS'); }
  set tickerMode(v) { this.s.set('tickerMode', v); }
  get tickerSpeed() { return this.s.get('tickerSpeed', 80); }
  set tickerSpeed(v) { this.s.set('tickerSpeed', v); }
  get seedAutoplay() { return this.s.get('seedAutoplay', true); }
  set seedAutoplay(v) { this.s.set('seedAutoplay', !!v); }
  get restoreQueue() { return this.s.get('restoreQueue', true); }
  set restoreQueue(v) { this.s.set('restoreQueue', !!v); }
  get gridCols() { return Math.min(3, Math.max(1, this.s.get('gridCols', 3))); }
  set gridCols(v) { this.s.set('gridCols', Math.min(3, Math.max(1, v))); }
  get fullscreenSec() { return Math.min(120, Math.max(0, this.s.get('fullscreenSec', 5))); }
  set fullscreenSec(v) { this.s.set('fullscreenSec', Math.min(120, Math.max(0, v))); }
  // MC nói: nhạc hạ còn bao nhiêu % · fade vào đầu bài · fade out khi bấm nút
  get duckLevel() { return Math.min(60, Math.max(0, Number(this.s.get('duckLevel', 20)) | 0)); }
  set duckLevel(v) { this.s.set('duckLevel', Math.min(60, Math.max(0, Number(v) | 0))); }
  // tự hạ nhạc khi hiệu ứng âm thanh riêng đang phát (mức hạ dùng chung duckLevel)
  get sfxDuck() { return !!this.s.get('sfxDuck', false); }
  set sfxDuck(v) { this.s.set('sfxDuck', !!v); }
  get fadeInSec() { return Math.min(10, Math.max(0, Number(this.s.get('fadeInSec', 2)) | 0)); }
  set fadeInSec(v) { this.s.set('fadeInSec', Math.min(10, Math.max(0, Number(v) | 0))); }
  get fadeOutSec() { return Math.min(20, Math.max(1, Number(this.s.get('fadeOutSec', 4)) | 0)); }
  set fadeOutSec(v) { this.s.set('fadeOutSec', Math.min(20, Math.max(1, Number(v) | 0))); }
  // giao diện máy tính điều khiển: dark (mặc định) | light
  get theme() { return this.s.get('theme', 'dark') === 'light' ? 'light' : 'dark'; }
  set theme(v) { this.s.set('theme', v === 'light' ? 'light' : 'dark'); }
  get qrHidden() { return this.s.get('qrHidden', false); }
  set qrHidden(v) { this.s.set('qrHidden', !!v); }
  // AUTO: có màn hình ngoài thì xuất ra; OFF: không bao giờ xuất
  get tvOutput() { return this.s.get('tvOutput', 'AUTO'); }
  set tvOutput(v) { this.s.set('tvOutput', v === 'OFF' ? 'OFF' : 'AUTO'); }
  // U2.4: màn hình Output chọn tay { id, x, y, w, h } (id Electron + vị trí/cỡ để nhận lại khi đổi cổng) | null = Tự động (màn ngoài đầu tiên). Cài đặt của MÁY này, không thuộc dự án.
  /** U2.6: công tắc «Toàn màn hình» của Output (phủ cả màn điều khiển). Mặc định TẮT; nhớ lựa chọn. */
  get tvFullscreen() { return this.s.get('tvFullscreen', false) === true; }
  set tvFullscreen(v) { this.s.set('tvFullscreen', v === true); }
  get outputDisplay() { return tvpick.normPick(this.s.get('outputDisplay', null)); }
  set outputDisplay(v) { this.s.set('outputDisplay', tvpick.normPick(v)); }
  // tải sẵn bài YouTube về máy: thư mục ('' = mặc định <Nhạc>\SLED Control Center) và kiểu tải (video = hình + tiếng | audio = chỉ tiếng)
  get dlDir() { const v = this.s.get('dlDir', ''); return typeof v === 'string' ? v : ''; }
  set dlDir(v) { this.s.set('dlDir', typeof v === 'string' ? v.slice(0, 500) : ''); }
  get dlMode() { return this.s.get('dlMode', 'video') === 'audio' ? 'audio' : 'video'; }
  set dlMode(v) { this.s.set('dlMode', v === 'audio' ? 'audio' : 'video'); }
  // chế độ giao diện: KARAOKE (mặc định, y như cũ) | FULL (karaoke + hình LED) | SMIX (nhiều lớp, nhiều vùng LED)
  get uiMode() { return normMode(this.s.get('uiMode', 'KARAOKE')); }
  set uiMode(v) { this.s.set('uiMode', normMode(v)); }
  // S9.2d: bố cục KARAOKE 'new' | 'classic'; null = chưa chọn (cửa sổ chính dùng cái đã nhớ cũ)
  get karLayout() { const v = this.s.get('karLayout', null); return v === 'new' || v === 'classic' ? v : null; }
  set karLayout(v) { this.s.set('karLayout', v === 'new' ? 'new' : 'classic'); }
  // ngăn "Bàn LED" (GĐ13) mở hay đóng: nhớ qua các lần đổi chế độ và mở lại app. Mặc định ĐÓNG (R4). Chỉ nhận đúng true.
  get ledDrawerOpen() { return this.s.get('ledDrawerOpen', false) === true; }
  set ledDrawerOpen(v) { this.s.set('ledDrawerOpen', v === true); }
  // "Tự về Karaoke khi có bài mới" (GĐ13.8): bài mới bắt đầu thì Bàn LED tự cắt/chuyển về Karaoke để ca sĩ thấy lời. Mặc định BẬT; chỉ đúng `false` mới tắt.
  get ledAutoK() { return this.s.get('ledAutoK', true) !== false; }
  set ledAutoK(v) { this.s.set('ledAutoK', v !== false); }
  // "Gói file vào thư mục dự án" (GĐ20.3): khi Lưu dự án, chép nhạc/clip được dùng vào <thư mục file dự án>/media. Mặc định TẮT (chép file tốn ổ đĩa); chỉ đúng `true` mới bật.
  // Long View (GĐ21L.3): 30 giây cuối đổi cam, 10 giây cuối đỏ. Mặc định BẬT; chỉ đúng `false` mới tắt. Là tuỳ chọn hiển thị nên KHÔNG nằm trong "Về mặc định" (xem KEPT ở settingsreset.js).
  get longViewWarn() { return this.s.get('longViewWarn', true) !== false; }
  set longViewWarn(v) { this.s.set('longViewWarn', v !== false); }
  // Thanh trạng thái dưới đáy (U3.2): { KARAOKE, FULL, SMIX } bật/tắt theo chế độ (mặc định tắt ở KARAOKE, bật ở FULL/SMIX). Tuỳ chọn hiển thị của máy: KHÔNG nằm trong \"Về mặc định\" (xem KEPT ở settingsreset.js) và không đi theo file Dự án.
  get statusBar() { return require('./statusbarconf').normalize(this.s.get('statusBar', undefined)); }
  set statusBar(v) { this.s.set('statusBar', require('./statusbarconf').normalize(v)); }
  // Phím tắt tuỳ chỉnh (U17.2): [{ id, action, arg, accel }] ≤ 60 (main/hotkeys.js chuẩn hoá). Tuỳ chọn của MÁY NÀY: KHÔNG đi theo file Dự án, KHÔNG nằm trong "Về mặc định" (KEPT ở settingsreset.js). Mặc định rỗng = app y như cũ.
  get hotkeys() { return require('./hotkeys').normList(this.s.get('hotkeys', undefined)); }
  set hotkeys(v) { this.s.set('hotkeys', require('./hotkeys').normList(v)); }
  // Phím tắt TOÀN CỤC (U17.3a): true = đăng ký globalShortcut khi app không được chọn (main/hotkeysglobal.js). Mặc định TẮT để khỏi cướp phím của app khác. Tuỳ chọn của MÁY NÀY (KEPT ở settingsreset.js).
  get hotkeysGlobal() { return this.s.get('hotkeysGlobal', false) === true; }
  set hotkeysGlobal(v) { this.s.set('hotkeysGlobal', v === true); }
  // Đoạn của buổi tiệc & gợi ý nút (UX.2c): { on, sections:[{id,name,hints}] }. Tuỳ chọn của máy: KHÔNG đi theo file Dự án, KHÔNG nằm trong "Về mặc định" (KEPT ở settingsreset.js).
  get sectionsConf() { return require('../renderer/sections').normalize(this.s.get('sectionsConf', undefined)); }
  set sectionsConf(v) { this.s.set('sectionsConf', require('../renderer/sections').normalize(v)); }
  // Mức dùng lệnh + nút đã ghim ra ngoài (UX.9): { on, pins, counts, hinted, since } — chỉ id lệnh + số lần bấm, ở lại trên máy này. Tuỳ chọn của máy: KHÔNG đi theo file Dự án, KHÔNG nằm trong "Về mặc định" (KEPT ở settingsreset.js).
  get uiUsage() { return require('../renderer/usage').normalize(this.s.get('uiUsage', undefined)); }
  set uiUsage(v) { this.s.set('uiUsage', require('../renderer/usage').normalize(v)); }
  // Bố cục giao diện (UX.10): { v:1, FULL:slot, SMIX:slot } — thu gọn Hàng đợi, bề rộng các cột, cỡ ô clip, khoá kích thước, bố cục mẫu. Tuỳ chọn của máy: KHÔNG đi theo file Dự án, KHÔNG nằm trong "Về mặc định" (KEPT ở settingsreset.js). KARAOKE không có bố cục riêng (R15).
  get uiLayout() { return require('../renderer/layout').normalize(this.s.get('uiLayout', undefined)); }
  set uiLayout(v) { this.s.set('uiLayout', require('../renderer/layout').normalize(v)); }
  // Thanh trên (UX.11): { labels, openBy } — hiện chữ cạnh biểu tượng, cách mở thêm các menu (bấm / di chuột / chuột phải). Tuỳ chọn của máy: KHÔNG đi theo file Dự án, KHÔNG nằm trong «Về mặc định» (KEPT).
  get uiTopbar() { return require('../renderer/topbar').normalize(this.s.get('uiTopbar', undefined)); }
  set uiTopbar(v) { this.s.set('uiTopbar', require('../renderer/topbar').normalize(v)); }
  // Hướng dẫn lần đầu (UX.12b): { v, status, step, at } — chỉ FULL/SMIX; ở lại trên máy này (không theo file Dự án, KEPT ở settingsreset.js, không có trên remote).
  get onboarding() { return require('../renderer/onboard').normalize(this.s.get('onboarding', undefined)); }
  set onboarding(v) { this.s.set('onboarding', require('../renderer/onboard').normalize(v)); }
  get projectPack() { return this.s.get('projectPack', false) === true; }
  set projectPack(v) { this.s.set('projectPack', v === true); }
  // "Dự án gần đây" (GĐ20.5): tối đa 5 đường dẫn file .ytp.json, mới nhất ở đầu; dữ liệu lạ -> bỏ.
  get projectRecent() { return normRecent(this.s.get('projectRecent', [])); }
  set projectRecent(v) { this.s.set('projectRecent', normRecent(v)); }
  // Quick Play (GĐ13): đưa clip đang soi trước lên LED bằng hiệu ứng/thời gian đã chọn. Kiểu mặc định 'tbar' (theo ô T-Bar); 0,2–5 giây, mặc định 1.
  get quickPlayFx() { return normQuickFx(this.s.get('quickPlayFx', 'tbar')); }
  set quickPlayFx(v) { this.s.set('quickPlayFx', normQuickFx(v)); }
  get quickPlaySec() { return normSec(this.s.get('quickPlaySec', 1), 1, 0.2, 5); }
  set quickPlaySec(v) { this.s.set('quickPlaySec', normSec(v, 1, 0.2, 5)); }
  // Thời gian FTB (GĐ13): 0,2–10 giây, mặc định 1.
  get ftbSec() { return normSec(this.s.get('ftbSec', 1), 1, 0.2, 10); }
  set ftbSec(v) { this.s.set('ftbSec', normSec(v, 1, 0.2, 10)); }
  // Stinger (GĐ13.14): 2 ô video chạy che màn LED lúc chuyển cảnh; đọc không ghi, giá trị lạ ép về mặc định.
  get stingers() { return normStingers(this.s.get('stingers', null)); }
  set stingers(v) { this.s.set('stingers', normStingers(v)); }
  // 4 ô T-Bar (GĐ13.16): đọc không ghi, giá trị lạ ép về mặc định (ô thiếu -> mặc định của ô đó; kiểu lạ -> fade).
  get tbarSlots() { return normTbarSlots(this.s.get('tbarSlots', null)); }
  set tbarSlots(v) { this.s.set('tbarSlots', normTbarSlots(v)); }
  get tbarActive() { return normTbarActive(this.s.get('tbarActive', 0)); }
  set tbarActive(v) { this.s.set('tbarActive', normTbarActive(v)); }
  // Khoá âm lượng Master (GĐ15.1): khoá thì phím +/-/=, thanh gạt và điện thoại không đổi được âm lượng (lỗi LOCKED). Mặc định MỞ; chỉ đúng `true` mới khoá.
  get masterLock() { return this.s.get('masterLock', false) === true; }
  set masterLock(v) { this.s.set('masterLock', v === true); }
  // Loa ra (GĐ15.6): deviceId thiết bị âm thanh cho nhạc + clip LED + hiệu ứng riêng; 'default' = Tự động. Chọn tay thì thắng chọn tự động.
  /** T1: khi mất loa chọn tay: 'pause' (mặc định) | 'auto' (về Tự động như trước). */
  get sinkLostMode() { return this.s.get('sinkLostMode', 'pause') === 'auto' ? 'auto' : 'pause'; }
  set sinkLostMode(v) { this.s.set('sinkLostMode', v === 'auto' ? 'auto' : 'pause'); }
  /** T6: «Cân độ to» (hạ bài to) cho file trong máy. Mặc định TẮT; chỉ đúng `true` mới bật. */
  get loudNorm() { return this.s.get('loudNorm', false) === true; }
  set loudNorm(v) { this.s.set('loudNorm', v === true); }
  get audioSink() { return normSink(this.s.get('audioSink', SINK_DEFAULT)); }
  set audioSink(v) { this.s.set('audioSink', normSink(v)); }
  // Tai nghe nghe trước (GĐ15.7): thiết bị cho clip trong Preview + công tắc. Mặc định TẮT; chỉ đúng `true` mới bật.
  get previewSink() { return normSink(this.s.get('previewSink', SINK_DEFAULT)); }
  set previewSink(v) { this.s.set('previewSink', normSink(v)); }
  get previewMonitor() { return this.s.get('previewMonitor', false) === true; }
  set previewMonitor(v) { this.s.set('previewMonitor', v === true); }
  // Output LED (GĐ17.2): canvas xuất ra LED ({mode:'auto'} | {mode:'custom',w,h}), danh sách Map LED có tên và Map đang dùng ('' = không dùng Map). Đọc không ghi; dữ liệu lạ luôn ép về an toàn.
  get ledCanvas() { return outputs.normCanvas(this.s.get('ledCanvas', null)); }
  set ledCanvas(v) { this.s.set('ledCanvas', outputs.normCanvas(v)); }
  get ledMaps() { return outputs.normMaps(this.s.get('ledMaps', null)); }
  set ledMaps(v) { this.s.set('ledMaps', outputs.normMaps(v)); }
  get ledMapActive() { const id = this.s.get('ledMapActive', ''); return typeof id === 'string' && outputs.activeMap(this.ledMaps, id) ? id : ''; }
  set ledMapActive(v) { this.s.set('ledMapActive', typeof v === 'string' ? v : ''); }
  // Test pattern (GĐ17.5): kích thước một cabinet (điểm ảnh) để vẽ lưới đánh số ô. Mẫu đang chọn không lưu (màn TEST là chế độ tạm, mở lại app về LIVE).
  // Tự chạy (GĐ21A.1): danh sách ô clip lần lượt lên LED { items:[{clipId,sec}], fx, loop, shuffle }. Đọc không tự ghi; giá trị lạ ép về mặc định. Dữ liệu của người dùng nên KHÔNG nằm trong "Về mặc định" (xem KEPT ở settingsreset.js).
  get autoRun() { return autorun.normConfig(this.s.get('autoRun', null), normQuickFx); }
  set autoRun(v) { this.s.set('autoRun', autorun.normConfig(v, normQuickFx)); }
  // Ghi hình (GĐ21G.3): { mbps, cutMin, dir } (xem main/recconf.js). Đọc không tự ghi; giá trị lạ ép về mặc định từng trường. Thư mục do người dùng chọn nên KHÔNG nằm trong "Về mặc định".
  get rec() { return recconf.normRec(this.s.get('rec', null)); }
  set rec(v) { this.s.set('rec', recconf.normRec(v)); }
  // Phát trực tiếp (GĐ21P.1, U14.1a): { kbps, fps, ffmpeg, target, customUrl, keys:{youtube,facebook,custom} } (xem main/liveconf.js). keys.* là khoá luồng ĐÃ MÃ HOÁ bằng safeStorage (mỗi đích một khoá), không bao giờ lưu chữ rõ; không nằm trong "Về mặc định" và không đi theo file Dự án.
  get live() { return liveconf.normLive(this.s.get('live', null)); }
  set live(v) { this.s.set('live', liveconf.normLive(v)); }
  // Phát lại (GĐ21R.3): số giây bộ đệm (10–60, mặc định 30) và tốc độ phát lại (0,25/0,5/0,75/1, mặc định 0,5), xem main/replayconf.js. Đọc không tự ghi; giá trị lạ ép về mặc định. Là tuỳ chọn nên KHÔNG nằm trong "Về mặc định" (xem KEPT ở settingsreset.js).
  get replayBufSec() { return replayconf.normBufSec(this.s.get('replayBufSec', null)); }
  set replayBufSec(v) { this.s.set('replayBufSec', replayconf.normBufSec(v)); }
  get replayRate() { return replayconf.normRate(this.s.get('replayRate', null)); }
  set replayRate(v) { this.s.set('replayRate', replayconf.normRate(v)); }
  get ledTestCab() { return outputs.normCab(this.s.get('ledTestCab', null)); }
  set ledTestCab(v) { this.s.set('ledTestCab', outputs.normCab(v)); }
  get token() {
    let t = this.s.get('token', null);
    if (!t) { t = newToken(); this.s.set('token', t); }
    return t;
  }
  set token(v) { this.s.set('token', v); }
  // U16.1/16.2: PIN điện thoại 2 vai trò { operator, admin } (6 số, khác nhau). Thiếu/hỏng thì sinh mới và lưu ngay (như token). KHÔNG nằm trong «Về mặc định» (KEPT ở settingsreset.js) và không vào gói dự án.
  get pins() {
    const remoteauth = require('./remoteauth');
    let p = remoteauth.normPins(this.s.get('pins', null));
    if (!p) { p = remoteauth.newPins(); this.s.set('pins', p); }
    return p;
  }
  set pins(v) { const p = require('./remoteauth').normPins(v); if (p) this.s.set('pins', p); }
  // U16.3a: cấu hình Remote { enabled, host, port } (xem main/remotecfg.js). Đọc không tự ghi; giá trị lạ ép về mặc định (bật, tự chọn địa chỉ, tự chọn cổng). Tuỳ chọn của máy: KHÔNG nằm trong «Về mặc định» (KEPT ở settingsreset.js), không vào gói dự án.
  get remote() { return require('./remotecfg').normCfg(this.s.get('remote', null)); }
  set remote(v) { this.s.set('remote', require('./remotecfg').normCfg(v)); }
}

module.exports = { Store, Settings, SINK_DEFAULT, normSink, UI_MODES, normMode, QUICK_FX, normQuickFx, normSec, normStinger, normStingers, STINGER_CUT_DEF, STINGER_CUT_MAX, TBAR_FX, TBAR_DIRS, TBAR_DEFAULTS, TBAR_MS_DEF, TBAR_MS_MIN, TBAR_MS_MAX, normTbarSlot, normTbarSlots, normTbarActive, tbarIndex };
