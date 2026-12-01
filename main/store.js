'use strict';
const fs = require('fs');
const path = require('path');
const { newToken } = require('./util');

/** Lưu cài đặt/thể loại/yêu thích/hàng đợi vào một file JSON (thay SharedPreferences của Android). */
class Store {
  constructor(dir) {
    this.file = path.join(dir, 'settings.json');
    this.data = {};
    try { this.data = JSON.parse(fs.readFileSync(this.file, 'utf8')) || {}; } catch (e) { this.data = {}; }
    this._t = null;
  }
  get(k, d) { return this.data[k] === undefined ? d : this.data[k]; }
  set(k, v) { this.data[k] = v; this._saveSoon(); }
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
const UI_MODES = ['KARAOKE', 'FULL', 'KMIX'];
const normMode = v => (typeof v === 'string' && UI_MODES.includes(v) ? v : 'KARAOKE');

/** Chuyển cảnh Bàn LED (GĐ13.11). Kiểu Quick Play: 'tbar' = theo ô đang gán cho T-Bar; còn lại là kiểu cố định. Giá trị lạ luôn về 'tbar'. */
const QUICK_FX = ['tbar', 'cut', 'fade', 'merge', 'wipe', 'stinger1', 'stinger2'];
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
  // tải sẵn bài YouTube về máy: thư mục ('' = mặc định <Nhạc>\Youtube Player) và kiểu tải (video = hình + tiếng | audio = chỉ tiếng)
  get dlDir() { const v = this.s.get('dlDir', ''); return typeof v === 'string' ? v : ''; }
  set dlDir(v) { this.s.set('dlDir', typeof v === 'string' ? v.slice(0, 500) : ''); }
  get dlMode() { return this.s.get('dlMode', 'video') === 'audio' ? 'audio' : 'video'; }
  set dlMode(v) { this.s.set('dlMode', v === 'audio' ? 'audio' : 'video'); }
  // chế độ giao diện: KARAOKE (mặc định, y như cũ) | FULL (karaoke + hình LED) | KMIX (nhiều lớp, nhiều vùng LED)
  get uiMode() { return normMode(this.s.get('uiMode', 'KARAOKE')); }
  set uiMode(v) { this.s.set('uiMode', normMode(v)); }
  // ngăn "Bàn LED" (GĐ13) mở hay đóng: nhớ qua các lần đổi chế độ và mở lại app. Mặc định ĐÓNG (R4). Chỉ nhận đúng true.
  get ledDrawerOpen() { return this.s.get('ledDrawerOpen', false) === true; }
  set ledDrawerOpen(v) { this.s.set('ledDrawerOpen', v === true); }
  // "Tự về Karaoke khi có bài mới" (GĐ13.8): bài mới bắt đầu thì Bàn LED tự cắt/chuyển về Karaoke để ca sĩ thấy lời. Mặc định BẬT; chỉ đúng `false` mới tắt.
  get ledAutoK() { return this.s.get('ledAutoK', true) !== false; }
  set ledAutoK(v) { this.s.set('ledAutoK', v !== false); }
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
  get token() {
    let t = this.s.get('token', null);
    if (!t) { t = newToken(); this.s.set('token', t); }
    return t;
  }
  set token(v) { this.s.set('token', v); }
}

module.exports = { Store, Settings, UI_MODES, normMode, QUICK_FX, normQuickFx, normSec, normStinger, normStingers, STINGER_CUT_DEF, STINGER_CUT_MAX };
