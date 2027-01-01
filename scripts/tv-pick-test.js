'use strict';
// U2.4 — Chọn màn hình Output. Logic thuần main/tvpick.js + TvManager (main/tv.js) với `screen`/cửa sổ GIẢ, Settings thật (thư mục tạm).
//  1) tvpick: normPick (giá trị lạ -> null), list/describe (nhãn, điểm ảnh thật = cỡ × Scale, màn chính, màn điều khiển), resolve (id · nhận lại theo vị trí · mất màn -> Tự động nhưng KHÔNG xoá lựa chọn)
//  2) chip: Chưa xuất / Đang xuất 1920×1080 / OFF / thiếu màn / đang mở
//  3) TvManager: Tự động như cũ (R1); có 3 màn thì chọn tay màn thứ 3 -> cửa sổ TV chuyển đúng chỗ; màn điều khiển KHÔNG chọn được; màn không có -> GONE
//  4) đổi cổng (id đổi, vị trí/cỡ giữ) -> nhận lại + cập nhật bản ghi; rút màn đã chọn -> dùng Tự động, cắm lại -> quay về màn đã chọn
//  5) đổi độ phân giải của đúng màn đang xuất -> cửa sổ TV đặt lại khung; tv-output chỉ đẩy khi nội dung đổi
//  6) open(): có màn ngoài -> ok; chỉ một màn -> noScreen (main hiện hộp); OFF -> không mở cửa sổ
//  7) Settings.outputDisplay lưu/đọc/chuẩn hoá; nằm trong KEPT của «Về mặc định» (cài đặt của máy, không bị đặt lại)
//  8) nối đúng ở main.js (deps getPick/setPick, 4 IPC, hộp «Win+P», không chờ hộp) + giao diện không có đường từ điện thoại
const assert = require('assert'), fs = require('fs'), os = require('os'), path = require('path');
const P = require('../main/tvpick'), { TvManager } = require('../main/tv');
const { Store, Settings } = require('../main/store');
const SR = require('../main/settingsreset');

const D = (id, x, y, w, h, o) => Object.assign({ id, bounds: { x, y, width: w, height: h }, size: { width: w, height: h }, scaleFactor: 1, label: '' }, o || {});

// ---- 1) tvpick thuần ----
assert.equal(P.normPick(null), null); assert.equal(P.normPick('x'), null); assert.equal(P.normPick({}), null);
assert.equal(P.normPick({ id: 'a', x: 0, y: 0, w: 10, h: 10 }), null, 'id không phải số');
assert.equal(P.normPick({ id: 2, x: 0, y: 0, w: 0, h: 10 }), null, 'cỡ 0');
assert.equal(P.normPick({ id: -1, x: 0, y: 0, w: 5, h: 5 }), null, 'id âm');
assert.equal(P.normPick({ id: 2, x: NaN, y: 0, w: 5, h: 5 }), null, 'NaN');
assert.deepEqual(P.normPick({ id: 2.4, x: 1920.2, y: -5, w: 1920, h: 1080, thua: 1 }), { id: 2, x: 1920, y: -5, w: 1920, h: 1080 }, 'làm tròn, bỏ trường thừa, cho toạ độ âm (màn đặt bên trái)');

const laptop = D(1, 0, 0, 1920, 1080, { label: 'Màn laptop', scaleFactor: 1.25, size: { width: 1536, height: 864 } });
const tvA = D(2, 1920, 0, 1920, 1080, { label: 'HDMI TV' });
const tvB = D(3, 3840, 0, 1280, 384);
let rows = P.list([laptop, tvA, tvB], 1, null, 1);
assert.equal(rows.length, 3);
assert.deepEqual(rows.map(r => r.n), [1, 2, 3]);
assert.equal(rows[0].host, true); assert.equal(rows[0].primary, true); assert.equal(rows[1].host, false);
assert.equal(rows[0].label, 'Màn 1 · Màn laptop'); assert.equal(rows[2].label, 'Màn 3', 'không có tên: chỉ số thứ tự');
assert.deepEqual([rows[0].pw, rows[0].ph], [1920, 1080], 'điểm ảnh thật = cỡ DIP × Scale (1536×864 ở 125% = 1920×1080)');
assert.deepEqual([rows[2].pw, rows[2].ph, rows[2].x], [1280, 384, 3840]);
assert.deepEqual(P.list(null, 1, null, 1), [], 'danh sách lạ -> rỗng, không lỗi');
assert.deepEqual(P.list([null, {}, { id: 'x' }], 1, null, 1), [], 'mục hỏng bị bỏ');

let r = P.resolve({ displays: [laptop, tvA, tvB], hostId: 1, pick: null });
assert.equal(r.target.id, 2); assert.equal(r.via, 'auto'); assert.equal(r.lost, false); assert.equal(r.pick, null, 'Tự động: màn ngoài ĐẦU TIÊN như cũ');
r = P.resolve({ displays: [laptop, tvA, tvB], hostId: 1, pick: { id: 3, x: 3840, y: 0, w: 1280, h: 384 } });
assert.equal(r.target.id, 3); assert.equal(r.via, 'id'); assert.equal(r.lost, false);
r = P.resolve({ displays: [laptop, tvA, tvB], hostId: 1, pick: { id: 1, x: 0, y: 0, w: 1920, h: 1080 } });
assert.equal(r.target.id, 2, 'đã chọn trúng màn điều khiển (do kéo cửa sổ chính) -> không dùng, quay về Tự động'); assert.equal(r.lost, true);
assert.equal(P.resolve({ displays: [laptop], hostId: 1, pick: null }).target, null, 'chỉ một màn: không có màn xuất');
assert.equal(P.resolve({ displays: [laptop], hostId: 1, pick: null }).via, null);
r = P.resolve({ displays: [laptop, D(9, 3840, 0, 1280, 384)], hostId: 1, pick: { id: 3, x: 3840, y: 0, w: 1280, h: 384 } });
assert.equal(r.target.id, 9); assert.equal(r.via, 'bounds', 'id đổi do đổi cổng, đúng vị trí/cỡ cũ -> nhận lại'); assert.equal(r.pick.id, 9, 'bản ghi mới có id mới');
r = P.resolve({ displays: [laptop, tvA], hostId: 1, pick: { id: 3, x: 3840, y: 0, w: 1280, h: 384 } });
assert.equal(r.target.id, 2); assert.equal(r.lost, true); assert.equal(r.via, 'auto'); assert.deepEqual(r.pick, { id: 3, x: 3840, y: 0, w: 1280, h: 384 }, 'mất màn: GIỮ lựa chọn để cắm lại là nhận lại');
r = P.resolve({ displays: [laptop], hostId: 1, pick: { id: 3, x: 3840, y: 0, w: 1280, h: 384 } });
assert.equal(r.target, null); assert.equal(r.lost, true);
assert.equal(P.resolve(null).target, null, 'đầu vào lạ không ném lỗi');
assert.equal(P.resolve({ displays: [tvA], hostId: null, pick: null }).target.id, 2, 'không biết màn điều khiển: lấy màn đầu');

// ---- 2) chip ----
const tgt = rows[1];
assert.deepEqual(P.chip({ mode: 'AUTO', active: true, target: tgt }), { on: true, text: 'Đang xuất 1920×1080', tip: 'Đang xuất ra «Màn 2 · HDMI TV» (1920×1080 điểm ảnh).' });
let c = P.chip({ mode: 'OFF', active: false, target: tgt }); assert.equal(c.text, 'Chưa xuất'); assert.equal(c.on, false); assert.ok(c.tip.includes('TẮT'));
c = P.chip({ mode: 'AUTO', active: false, target: null }); assert.equal(c.text, 'Chưa xuất'); assert.equal(c.tip, 'Chưa thấy màn hình TV/LED thứ hai. Cắm HDMI, nhấn Windows + P và chọn Mở rộng, rồi nhấn PHÁT lại.');
assert.equal(P.NO_SCREEN_TEXT, P.NO_SCREEN_MSG + ' ' + P.NO_SCREEN_DETAIL);
c = P.chip({ mode: 'AUTO', active: false, target: tgt }); assert.ok(c.tip.startsWith('Đang mở cửa sổ Output')); assert.equal(c.on, false);
assert.equal(P.chip(null).text, 'Chưa xuất', 'đầu vào lạ');

// ---- 3-6) TvManager ----
function rig(startDisplays, startMode, store) {
  const sent = []; let nextId = 1, made = 0;
  const mkWin = b => {
    const w = { destroyed: false, bounds: b, handlers: {}, webContents: { id: nextId++, send: (ch, d) => sent.push([w.webContents.id, ch, d]) },
      isDestroyed: () => w.destroyed, getBounds: () => w.bounds, setBounds: x => { w.bounds = x; w.setBoundsCalls = (w.setBoundsCalls || 0) + 1; },
      destroy: () => { w.destroyed = true; (w.handlers.closed || []).forEach(h => h()); }, on: (ev, cb) => { (w.handlers[ev] = w.handlers[ev] || []).push(cb); } };
    return w;
  };
  const st = { displays: startDisplays, mode: startMode || 'AUTO' };
  const dash = mkWin({ x: 100, y: 100, width: 1000, height: 700 });
  const screen = {
    getAllDisplays: () => st.displays, getPrimaryDisplay: () => st.displays[0],
    getDisplayMatching: b => st.displays.find(d => b.x >= d.bounds.x && b.x < d.bounds.x + d.bounds.width) || st.displays[0]
  };
  const opts = { screen, makeWindow: d => { made++; return mkWin(d.bounds); }, getDash: () => dash, ctl: { current: null, pos: 0, state: 'IDLE', userPaused: false, volume: 80, playerEvent() {} }, getMode: () => st.mode };
  if (store) { opts.getPick = () => store.outputDisplay; opts.setPick = v => { store.outputDisplay = v; }; }
  const tv = new TvManager(opts);
  return { tv, st, sent, dash, made: () => made, outputs: () => sent.filter(m => m[0] === dash.webContents.id && m[1] === 'tv-output').map(m => m[2]) };
}

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'ytp-pick-'));
const settings = new Settings(new Store(tmp));
assert.equal(settings.outputDisplay, null, 'mặc định: Tự động');

let g = rig([laptop, tvA, tvB], 'AUTO', settings);
g.tv.sync(); assert.equal(g.made(), 1, 'Tự động: mở cửa sổ TV trên màn ngoài đầu tiên (như cũ)');
assert.deepEqual(g.tv.tv.bounds, tvA.bounds); assert.equal(g.tv.info().target.id, 2);
let inf = g.tv.info();
assert.equal(inf.mode, 'AUTO'); assert.equal(inf.displays.length, 3); assert.equal(inf.windowOpen, true); assert.equal(inf.active, false);
assert.equal(inf.chip.text, 'Chưa xuất', 'cửa sổ mở nhưng chưa sẵn sàng');
g.tv.onPlayerReady(g.tv.tv.webContents.id);
assert.equal(g.tv.info().chip.text, 'Đang xuất 1920×1080'); assert.equal(g.tv.info().active, true);
let last = g.outputs().pop(); assert.equal(last.chip.text, 'Đang xuất 1920×1080', 'giao diện được báo qua tv-output');

// chọn tay màn thứ 3 (1280×384): cửa sổ TV chuyển đúng chỗ, bản ghi được lưu
let res = g.tv.setPick(3);
assert.equal(res.ok, true); assert.deepEqual(g.tv.tv.bounds, tvB.bounds, 'cửa sổ TV dời sang màn đã chọn'); assert.equal(g.tv.displayId, 3);
assert.deepEqual(settings.outputDisplay, { id: 3, x: 3840, y: 0, w: 1280, h: 384 }, 'lưu id + vị trí + cỡ');
assert.equal(res.info.target.id, 3); assert.equal(res.info.pickId, 3); assert.equal(res.info.displays.find(d => d.id === 3).picked, true);
assert.equal(g.tv.external().id, 3, 'external() (dùng cho Scale/cảnh báo cắt của LED) theo lựa chọn');
// chọn Tự động
res = g.tv.setPick(null); assert.equal(res.ok, true); assert.equal(settings.outputDisplay, null); assert.deepEqual(g.tv.tv.bounds, tvA.bounds, 'Tự động: về màn ngoài đầu tiên');
res = g.tv.setPick(''); assert.equal(res.ok, true);
// không chọn được: màn điều khiển, màn không có, giá trị lạ
res = g.tv.setPick(1); assert.equal(res.ok, false); assert.equal(res.reason, 'HOST'); assert.equal(settings.outputDisplay, null, 'không ghi gì');
res = g.tv.setPick(99); assert.equal(res.ok, false); assert.equal(res.reason, 'GONE');
res = g.tv.setPick('abc'); assert.equal(res.ok, false); assert.equal(res.reason, 'BAD');
res = g.tv.setPick({}); assert.equal(res.ok, false);
assert.equal(settings.outputDisplay, null);

// 4) đổi cổng: id đổi, vị trí/cỡ giữ -> nhận lại + cập nhật bản ghi
g.tv.setPick(3);
g.st.displays = [laptop, tvA, D(7, 3840, 0, 1280, 384)]; g.tv.sync();
assert.equal(g.tv.displayId, 7, 'nhận lại màn đã chọn dù id đổi'); assert.deepEqual(settings.outputDisplay, { id: 7, x: 3840, y: 0, w: 1280, h: 384 }, 'bản ghi cập nhật id mới');
// rút màn đã chọn -> Tự động (màn A), GIỮ lựa chọn
g.st.displays = [laptop, tvA]; g.tv.sync();
assert.equal(g.tv.displayId, 2); assert.deepEqual(g.tv.tv.bounds, tvA.bounds); assert.equal(g.tv.info().lost, true);
assert.deepEqual(settings.outputDisplay, { id: 7, x: 3840, y: 0, w: 1280, h: 384 }, 'mất màn: lựa chọn còn đó');
assert.equal(g.tv.info().pickId, 7);
// cắm lại -> quay về màn đã chọn
g.st.displays = [laptop, tvA, D(8, 3840, 0, 1280, 384)]; g.tv.sync();
assert.equal(g.tv.displayId, 8); assert.deepEqual(g.tv.tv.bounds, { x: 3840, y: 0, width: 1280, height: 384 }); assert.equal(g.tv.info().lost, false);
// rút hết màn ngoài: đóng cửa sổ; cắm lại thì mở lại
g.st.displays = [laptop]; g.tv.sync(); assert.equal(g.tv.tv, null); assert.equal(g.tv.info().target, null); assert.equal(g.tv.info().chip.text, 'Chưa xuất');
g.st.displays = [laptop, D(5, 3840, 0, 1280, 384)]; g.tv.sync(); assert.ok(g.tv.tv, 'cắm lại -> mở cửa sổ'); assert.equal(g.tv.displayId, 5);

// 5) đổi độ phân giải của đúng màn đang xuất; tv-output chỉ đẩy khi đổi
g = rig([laptop, tvA], 'AUTO', null);
g.tv.sync(); g.tv.onPlayerReady(g.tv.tv.webContents.id);
const n0 = g.outputs().length; g.tv.sync(); g.tv.sync(); g.dash.bounds = { x: 120, y: 120, width: 1000, height: 700 }; g.tv.sync();
assert.equal(g.outputs().length, n0, 'sync lặp / kéo cửa sổ chính (nội dung không đổi) không đẩy lại tv-output');
const w0 = g.tv.tv.setBoundsCalls || 0;
g.st.displays = [laptop, D(2, 1920, 0, 1280, 720)]; g.tv.sync();
assert.equal(g.tv.tv.setBoundsCalls, w0 + 1, 'đổi độ phân giải: đặt lại khung cửa sổ TV'); assert.deepEqual(g.tv.tv.bounds, { x: 1920, y: 0, width: 1280, height: 720 });
assert.equal(g.outputs().pop().target.pw, 1280); assert.ok(g.outputs().length > n0, 'nội dung đổi -> có đẩy');
// không có getPick/setPick: vẫn chọn tay trong phiên (bộ nhớ)
g.st.displays = [laptop, tvA, tvB]; g.tv.sync(); assert.equal(g.tv.setPick(3).ok, true); assert.equal(g.tv.displayId, 3);

// 6) open()
g = rig([laptop], 'AUTO', null);
let o = g.tv.open(); assert.equal(o.ok, false); assert.equal(o.noScreen, true); assert.equal(g.made(), 0, 'chỉ một màn: không mở cửa sổ'); assert.equal(o.info.chip.tip, P.NO_SCREEN_TEXT);
g.st.displays = [laptop, tvA]; o = g.tv.open(); assert.equal(o.ok, true); assert.equal(o.noScreen, false); assert.equal(g.made(), 1, 'có màn ngoài: mở ngay (không đợi sự kiện màn hình)');
g = rig([laptop, tvA], 'OFF', null);
o = g.tv.open(); assert.equal(o.ok, true, 'có màn nhưng đang OFF: open() chỉ dò màn'); assert.equal(g.made(), 0, 'OFF: không mở cửa sổ'); assert.equal(g.tv.info().mode, 'OFF'); assert.equal(g.tv.info().chip.text, 'Chưa xuất');
g.st.mode = 'AUTO'; g.tv.sync(); assert.equal(g.made(), 1);
// cửa sổ chính đã đóng: không ném lỗi
const g2 = rig([laptop, tvA], 'AUTO', null); g2.dash.destroyed = true;
assert.equal(g2.tv.external(), null); assert.equal(g2.tv.info().target, null); assert.equal(g2.tv.setPick(2).ok, false); assert.doesNotThrow(() => g2.tv.sync());

// ---- 7) Settings + Về mặc định ----
settings.outputDisplay = { id: 4, x: 10, y: 20, w: 800, h: 600 };
settings.s.flush(); assert.deepEqual(new Settings(new Store(tmp)).outputDisplay, { id: 4, x: 10, y: 20, w: 800, h: 600 }, 'ghi ra settings.json rồi đọc lại đúng');
settings.outputDisplay = { id: 'lạ' }; assert.equal(settings.outputDisplay, null, 'giá trị lạ -> Tự động');
settings.s.set('outputDisplay', 'hỏng'); assert.equal(settings.outputDisplay, null, 'file hỏng -> Tự động, không lỗi');
assert.ok(SR.KEPT.includes('outputDisplay'), 'màn Output là cài đặt của MÁY: «Về mặc định» không đụng'); assert.ok(!SR.KEYS.includes('outputDisplay'));
const P2 = require('../main/project'); assert.ok(!P2.KEYS.includes('outputDisplay'), 'không thuộc 6 khoá dự án (mở dự án ở máy khác không đổi màn Output)');

// ---- 8) nối ở main.js ----
const main = fs.readFileSync(path.join(__dirname, '..', 'main', 'main.js'), 'utf8');
assert.ok(/getPick: \(\) => settings\.outputDisplay/.test(main) && /setPick: rec => \{ settings\.outputDisplay = rec; \}/.test(main), 'TvManager nhận getPick/setPick từ Settings');
for (const m of ['tvInfo', 'tvDisplays', 'tvPick', 'tvOpen']) assert.ok(new RegExp('\\n  ' + m + ': ').test(main), 'IPC ' + m);
assert.ok(/tvOpen: \(\) => \{[^\n]*noScreenDialog\(\)/.test(main), 'tvOpen hiện hộp khi không có màn ngoài');
assert.ok(/NO_SCREEN_MSG[^\n]*NO_SCREEN_DETAIL/.test(main), 'hộp dùng đúng câu hướng dẫn Win+P');
assert.ok(/function noScreenDialog\(\) \{\s*if \(noScreenAsking\) return;/.test(main), 'một hộp một lúc');
const dlg = main.slice(main.indexOf('function noScreenDialog'), main.indexOf('/** Ô T-Bar đang chọn'));
assert.ok(!/await dialog/.test(dlg), 'hộp không chặn luồng gọi (không await)');
const srv = fs.readFileSync(path.join(__dirname, '..', 'main', 'server.js'), 'utf8');
for (const m of ['tvInfo', 'tvDisplays', 'tvPick', 'tvOpen', 'outputDisplay']) assert.ok(!srv.includes(m), m + ' không có đường từ điện thoại (R3)');
const ui = fs.readFileSync(path.join(__dirname, '..', 'renderer', 'dashboard.js'), 'utf8');
for (const id of ['outSel', 'outRefresh', 'outToggle', 'outChip']) assert.ok(ui.includes("$('" + id + "')"), 'giao diện dùng #' + id);

console.log('tv-pick-test: OK');
