'use strict';
// U2.6 — Xuất toàn màn hình trên màn chính (chế độ thử) + Esc. Logic thuần tvpick/TvManager với `screen`/cửa sổ GIẢ, Settings thật (thư mục tạm).
//  1) tvpick.resolve({fullscreen:true}): target = màn điều khiển (via 'host'), KHÔNG đụng lựa chọn tay; không có màn điều khiển -> làm như thường; chip nói rõ «TOÀN MÀN HÌNH · Esc»
//  2) TvManager: mặc định TẮT (R1: không đổi hành vi cũ); chỉ có một màn: bật công tắc -> cửa sổ Output phủ đúng màn điều khiển; tắt -> đóng (không còn màn ngoài)
//  3) có màn ngoài + bật công tắc -> vẫn phủ màn điều khiển; tắt -> trả về màn ngoài
//  4) «vũ trang»: công tắc ĐƯỢC NHỚ nhưng mở app lại thì KHÔNG tự che giao diện; bấm Bật Output (open) thì phủ; disarm (Esc / Tắt Output) -> thôi phủ, công tắc vẫn nhớ
//  5) afterPlace báo đúng onHost (tạo cửa sổ và đổi màn); info() có fullscreen/onHost; tv-output chỉ đẩy khi nội dung đổi
//  6) Settings.tvFullscreen: mặc định false, lưu/đọc bool, giá trị lạ -> false; nằm trong KEPT của «Về mặc định»
//  7) nối ở main.js: hộp OK/Cancel đúng câu của plan (mặc định Cancel, một hộp một lúc), Esc (before-input-event) -> tắt Output, IPC tvFullscreen chỉ ở cửa sổ chủ, không có đường từ điện thoại
const assert = require('assert'), fs = require('fs'), os = require('os'), path = require('path');
const P = require('../main/tvpick'), { TvManager } = require('../main/tv');
const { Store, Settings } = require('../main/store');
const SR = require('../main/settingsreset');
const D = (id, x, y, w, h, o) => Object.assign({ id, bounds: { x, y, width: w, height: h }, size: { width: w, height: h }, scaleFactor: 1, label: '' }, o || {});
const laptop = D(1, 0, 0, 1920, 1080, { label: 'Laptop' }), tvA = D(2, 1920, 0, 1920, 1080, { label: 'HDMI TV' });

// ---- 1) tvpick ----
assert.equal(P.FULLSCREEN_MSG, 'Output sẽ mở toàn màn hình trên chính màn hình điều khiển và che giao diện.');
assert.equal(P.FULLSCREEN_DETAIL, 'Nhấn Esc trên Output để tắt Output và quay lại giao diện điều khiển.');
assert.equal(P.FULLSCREEN_TEXT, P.FULLSCREEN_MSG + ' ' + P.FULLSCREEN_DETAIL);
let r = P.resolve({ displays: [laptop], hostId: 1, pick: null, fullscreen: true });
assert.equal(r.target.id, 1); assert.equal(r.via, 'host'); assert.equal(r.lost, false);
r = P.resolve({ displays: [laptop], hostId: 1, pick: null });
assert.equal(r.target, null, 'không bật công tắc: chỉ một màn thì không có màn Output (như U2.4)');
r = P.resolve({ displays: [laptop], hostId: 1, pick: null, fullscreen: 'yes' }); assert.equal(r.target, null, 'chỉ đúng true mới có hiệu lực (R4)');
const pk = { id: 2, x: 1920, y: 0, w: 1920, h: 1080 };
r = P.resolve({ displays: [laptop, tvA], hostId: 1, pick: pk, fullscreen: true });
assert.equal(r.target.id, 1); assert.deepEqual(r.pick, pk, 'lựa chọn tay còn nguyên khi phủ màn điều khiển'); assert.equal(r.lost, false);
r = P.resolve({ displays: [laptop, tvA], hostId: 1, pick: pk, fullscreen: false }); assert.equal(r.target.id, 2); assert.equal(r.via, 'id');
r = P.resolve({ displays: [tvA], hostId: 99, pick: null, fullscreen: true }); assert.equal(r.target.id, 2, 'không thấy màn điều khiển: làm như thường');
const rows = P.list([laptop], 1, null, 1);
let c = P.chip({ mode: 'AUTO', active: true, via: 'host', target: rows[0] });
assert.equal(c.on, true); assert.equal(c.text, 'Đang xuất 1920×1080'); assert.ok(c.tip.includes('TOÀN MÀN HÌNH') && c.tip.includes('Esc'));
c = P.chip({ mode: 'AUTO', active: true, via: 'id', target: rows[0] }); assert.ok(!c.tip.includes('TOÀN MÀN HÌNH'), 'màn ngoài: chip như cũ');

// ---- 2-5) TvManager ----
function rig(displays, mode, store) {
  const sent = [], placed = []; let nextId = 1, made = 0;
  const mkWin = b => {
    const w = { destroyed: false, bounds: b, handlers: {}, webContents: { id: nextId++, send: (ch, d) => sent.push([w.webContents.id, ch, d]) },
      isDestroyed: () => w.destroyed, getBounds: () => w.bounds, setBounds: x => { w.bounds = x; },
      destroy: () => { w.destroyed = true; (w.handlers.closed || []).forEach(h => h()); }, on: (ev, cb) => { (w.handlers[ev] = w.handlers[ev] || []).push(cb); } };
    return w;
  };
  const st = { displays, mode: mode || 'AUTO' };
  const dash = mkWin({ x: 100, y: 100, width: 1000, height: 700 });
  const screen = { getAllDisplays: () => st.displays, getPrimaryDisplay: () => st.displays[0], getDisplayMatching: b => st.displays.find(d => b.x >= d.bounds.x && b.x < d.bounds.x + d.bounds.width) || st.displays[0] };
  const o = { screen, makeWindow: d => { made++; return mkWin(d.bounds); }, getDash: () => dash, ctl: { current: null, pos: 0, state: 'IDLE', userPaused: false, volume: 80, playerEvent() {} }, getMode: () => st.mode, afterPlace: (w, onHost) => placed.push(onHost) };
  if (store) { o.getFullscreen = () => store.tvFullscreen; o.setFullscreen = v => { store.tvFullscreen = v; }; o.getPick = () => store.outputDisplay; o.setPick = v => { store.outputDisplay = v; }; }
  const tv = new TvManager(o);
  return { tv, st, sent, dash, placed, made: () => made, outputs: () => sent.filter(m => m[0] === dash.webContents.id && m[1] === 'tv-output').map(m => m[2]) };
}
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'ytp-fs-'));
const settings = new Settings(new Store(tmp));
assert.equal(settings.tvFullscreen, false, 'mặc định TẮT');

// 2) chỉ có một màn
let g = rig([laptop], 'AUTO', settings);
g.tv.sync(); assert.equal(g.made(), 0, 'công tắc tắt + một màn: không mở gì (như U2.4)');
let o = g.tv.open(); assert.equal(o.noScreen, true, 'Bật Output khi công tắc tắt: vẫn báo thiếu màn');
let res = g.tv.setFullscreen(true);
assert.equal(res.ok, true); assert.equal(settings.tvFullscreen, true, 'lưu công tắc'); assert.equal(g.made(), 1, 'bật công tắc: mở cửa sổ Output');
assert.deepEqual(g.tv.tv.bounds, laptop.bounds, 'cửa sổ Output phủ đúng màn điều khiển');
assert.equal(res.info.fullscreen, true); assert.equal(res.info.onHost, true); assert.equal(res.info.target.id, 1); assert.equal(res.info.via, 'host');
assert.deepEqual(g.placed, [true], 'afterPlace báo onHost=true (để main lấy tiêu điểm cho Esc)');
g.tv.onPlayerReady(g.tv.tv.webContents.id); assert.equal(g.tv.info().chip.on, true); assert.ok(g.tv.info().chip.tip.includes('Esc'));
assert.equal(g.tv.external().id, 1, 'external() (Scale/cảnh báo cắt) theo màn đang phủ');
res = g.tv.setFullscreen(false); assert.equal(res.ok, true); assert.equal(settings.tvFullscreen, false);
assert.equal(g.tv.tv, null, 'tắt công tắc, chỉ một màn: Output đóng'); assert.equal(g.tv.info().onHost, false);

// 3) có màn ngoài
g = rig([laptop, tvA], 'AUTO', settings);
g.tv.sync(); assert.equal(g.tv.displayId, 2, 'công tắc tắt: màn ngoài như cũ (R1)'); assert.deepEqual(g.placed, [false]);
g.tv.setFullscreen(true); assert.equal(g.tv.displayId, 1, 'bật công tắc: phủ màn điều khiển'); assert.deepEqual(g.tv.tv.bounds, laptop.bounds); assert.deepEqual(g.placed, [false, true]);
g.tv.setFullscreen(false); assert.equal(g.tv.displayId, 2, 'tắt: về màn ngoài'); assert.deepEqual(g.tv.tv.bounds, tvA.bounds); assert.deepEqual(g.placed, [false, true, false]);

// 4) vũ trang: công tắc nhớ nhưng mở app lại không tự che giao diện
g.tv.setFullscreen(true); assert.equal(settings.tvFullscreen, true);
g.tv.disarm(); g.tv.sync();
assert.equal(settings.tvFullscreen, true, 'Esc/Tắt Output: công tắc vẫn được nhớ'); assert.equal(g.tv.displayId, 2, 'hết vũ trang: Output về màn ngoài');
const g2 = rig([laptop], 'AUTO', settings);   // «mở app lại»: công tắc đã bật từ lần trước
g2.tv.sync(); assert.equal(g2.made(), 0, 'mở app với công tắc đã bật: KHÔNG tự phủ màn điều khiển');
assert.equal(g2.tv.info().fullscreen, true); assert.equal(g2.tv.info().onHost, false);
o = g2.tv.open(); assert.equal(o.ok, true); assert.equal(o.noScreen, false, 'Bật Output với công tắc bật: phủ màn điều khiển'); assert.equal(g2.made(), 1); assert.deepEqual(g2.tv.tv.bounds, laptop.bounds);
g2.tv.disarm(); g2.st.mode = 'OFF'; g2.tv.sync(); assert.equal(g2.tv.tv, null, 'Esc = tắt Output: đóng cửa sổ');
g2.st.mode = 'AUTO'; g2.tv.sync(); assert.equal(g2.made(), 1, 'đồng bộ lại cũng không tự phủ lại sau Esc');
// OFF: công tắc bật cũng không mở
const g3 = rig([laptop], 'OFF', settings); g3.tv.armed = true; g3.tv.sync(); assert.equal(g3.made(), 0, 'Output OFF thì không mở dù công tắc bật');

// 5) tv-output chỉ đẩy khi đổi
settings.tvFullscreen = false;
const g4 = rig([laptop], 'AUTO', settings); g4.tv.sync(); const n0 = g4.outputs().length; g4.tv.sync(); g4.tv.sync();
assert.equal(g4.outputs().length, n0, 'sync lặp lại cùng nội dung: không đẩy thêm');
g4.tv.setFullscreen(true); assert.ok(g4.outputs().length > n0, 'đổi công tắc: đẩy cho giao diện'); assert.equal(g4.outputs().pop().fullscreen, true);
// bộ nhớ trong khi không có getFullscreen/setFullscreen (tuỳ chọn)
const g5 = rig([laptop], 'AUTO'); assert.equal(g5.tv.readFs(), false); g5.tv.setFullscreen(true); assert.equal(g5.tv.readFs(), true); assert.equal(g5.made(), 1);
// afterPlace lỗi không làm hỏng luồng
const g6 = rig([laptop, tvA], 'AUTO'); g6.tv.d.afterPlace = () => { throw new Error('x'); }; g6.tv.sync(); assert.equal(g6.made(), 1, 'afterPlace ném lỗi: bỏ qua');

// ---- 6) Settings + KEPT ----
const s2 = new Settings(new Store(fs.mkdtempSync(path.join(os.tmpdir(), 'ytp-fs2-'))));
s2.tvFullscreen = true; assert.equal(s2.tvFullscreen, true); s2.tvFullscreen = 'yes'; assert.equal(s2.tvFullscreen, false, 'giá trị lạ -> false');
s2.s.set('tvFullscreen', 'rác'); assert.equal(s2.tvFullscreen, false);
assert.ok(SR.KEPT.includes('tvFullscreen'), 'cài đặt của máy: «Về mặc định» không đụng'); assert.ok(!SR.KEYS.includes('tvFullscreen'));

// ---- 7) nối ở main.js ----
const main = fs.readFileSync(path.join(__dirname, '..', 'main', 'main.js'), 'utf8');
assert.ok(/getFullscreen: \(\) => settings\.tvFullscreen/.test(main) && /setFullscreen: on => \{ settings\.tvFullscreen = on; \}/.test(main) && /afterPlace: tvAfterPlace/.test(main), 'TvManager nhận công tắc từ Settings');
assert.ok(/\n  tvFullscreen: on => tvFullscreenSet\(on === true\),/.test(main), 'IPC tvFullscreen');
const dlg = main.slice(main.indexOf('async function tvFullscreenSet'), main.indexOf('/** U2.4: hộp hướng dẫn'));
assert.ok(/buttons: \['OK', 'Cancel'\]/.test(dlg) && /defaultId: 1/.test(dlg) && /cancelId: 1/.test(dlg), 'hộp OK/Cancel, mặc định Cancel');
assert.ok(dlg.includes('tvpickMod.FULLSCREEN_MSG') && dlg.includes('tvpickMod.FULLSCREEN_DETAIL'), 'đúng câu trong plan');
assert.ok(/if \(on !== true\) return tv\.setFullscreen\(false\)/.test(dlg), 'tắt công tắc không hỏi');
assert.ok(/if \(fsAsking\) return/.test(dlg), 'một hộp một lúc');
assert.ok(dlg.indexOf("r.response !== 0") < dlg.indexOf('tv.setFullscreen(true)'), 'chỉ bật SAU KHI bấm OK');
const win = main.slice(main.indexOf('function createTvWindow'), main.indexOf('// ---- GĐ16.9b'));
assert.ok(/before-input-event', \(e, input\) => \{\s*e\.preventDefault\(\);\s*if \(input && input\.type === 'keyDown' && input\.key === 'Escape'/.test(win), 'Esc trên Output -> tắt Output; phím khác vẫn bị chặn');
assert.ok(/focusable: true/.test(win), 'cửa sổ Output nhận được phím (để Esc dùng được kể cả ở màn ngoài)'); assert.ok(win.includes('showInactive'), 'mở vẫn không cướp phím của laptop');
const esc = main.slice(main.indexOf('function tvEscape'), main.indexOf('function tvAfterPlace'));
assert.ok(/settings\.tvOutput = 'OFF'; tv\.disarm\(\); tv\.sync\(\)/.test(esc), 'Esc = tắt Output + huỷ phủ'); assert.ok(/win\.focus\(\)/.test(esc), 'trả tiêu điểm về giao diện điều khiển');
assert.ok(!/tvFullscreen/.test(esc), 'Esc không đổi công tắc (nhớ lựa chọn)');
assert.ok(/k === 'tvOutput'\) \{ if \(settings\.tvOutput === 'OFF'\) tv\.disarm\(\)/.test(main), 'Tắt Output bằng nút cũng huỷ phủ');
assert.ok(!/tvFullscreen/.test(main.slice(main.indexOf('const SETTING_KEYS'), main.indexOf('const SETTING_KEYS') + 600)), 'không đi đường setSetting chung (tránh bỏ qua hộp xác nhận)');
const srv = fs.readFileSync(path.join(__dirname, '..', 'main', 'server.js'), 'utf8');
for (const m of ['tvFullscreen', 'tvEscape']) assert.ok(!srv.includes(m), m + ' không có đường từ điện thoại (R3)');
const ui = fs.readFileSync(path.join(__dirname, '..', 'renderer', 'dashboard.js'), 'utf8');
assert.ok(ui.includes("$('outFs')") && ui.includes("'tvFullscreen'"), 'giao diện có công tắc');
console.log('tv-esc-test: OK');
