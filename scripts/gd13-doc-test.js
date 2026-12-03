'use strict';
// 13.10 — tài liệu GĐ13 (phần đã làm) không lệch code. Không cần Electron/mạng.
const fs = require('fs'), path = require('path'), assert = require('assert');
const read = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
const g = read('HUONG_DAN_WINDOWS.md');
const { TRANS_TYPES, WIPE_DIRS, DEFAULT_TRANS } = require('../main/mixer');
const { Settings, Store } = require('../main/store');

// 1) tiến độ có dòng GĐ13 (đang làm hoặc đã xong), nhắc đúng các việc đã có
assert.ok(/^- \[[ x]\] GĐ13/m.test(g), 'tiến độ có dòng GĐ13');
// 2) mục Bàn LED có đủ nút/tính năng theo đúng nhãn trong giao diện thật
const i = g.indexOf('## Bàn LED (chế độ FULL)'); assert.ok(i >= 0, 'có mục Bàn LED');
const sec = g.slice(i, g.indexOf('\n## ', i + 5));
const html = read('renderer/dashboard.html');
for (const id of ['ledToggle', 'ledPick', 'ledCut', 'ledFade', 'ledTbar', 'ledFtb', 'ledK', 'ledGear', 'ledAutoK', 'ledQuick']) assert.ok(html.includes('id="' + id + '"'), 'giao diện có #' + id);
for (const w of ['CHỌN CLIP', 'CUT', 'FADE', 'T-BAR', 'FTB', 'KARAOKE ↔ LED', 'Preview', 'Tự về Karaoke khi có bài mới', 'ledAutoK', 'ledDrawerOpen', 'Karaoke vẫn chạy bên dưới', 'tắt tiếng', 'QUICK PLAY', 'Theo T-Bar', 'quickPlayFx', 'quickPlaySec', '0,2–5', 'ftbSec', 'Thời gian FTB', '0,2–10', 'Escape', 'Home', 'End', 'PageUp']) assert.ok(sec.includes(w), 'mục Bàn LED nhắc tới: ' + w);
// 3) kiểu chuyển cảnh trong tài liệu = kiểu trong code; thời gian trong menu = thời gian tài liệu nêu
assert.deepEqual(TRANS_TYPES, ['cut', 'fade', 'merge', 'wipe', 'cubezoom']); for (const w of ['Fade', 'Merge', 'Wipe', 'CubeZoom']) assert.ok(sec.includes(w), 'tài liệu nhắc kiểu ' + w);
assert.equal(WIPE_DIRS.length, 4); for (const a of ['←', '→', '↑', '↓']) assert.ok(sec.includes(a), 'tài liệu nhắc hướng ' + a);
assert.deepEqual(DEFAULT_TRANS, { type: 'fade', ms: 800 }); assert.ok(sec.includes('0,8 giây'), 'tài liệu nêu mặc định 0,8 giây');
const ms = [...html.matchAll(/data-ms="(\d+)"/g)].map(m => Number(m[1])); assert.deepEqual(ms, [300, 500, 1000, 2000, 3000]);
for (const w of ['0,3', '0,5', '1', '2', '3 giây']) assert.ok(sec.includes(w), 'tài liệu nhắc thời gian ' + w);
// 4) mặc định trong tài liệu = mặc định trong code (ngăn đóng sẵn, tự về Karaoke BẬT)
const st = new Settings(new Store(fs.mkdtempSync(path.join(require('os').tmpdir(), 'g13-'))));
assert.equal(st.ledDrawerOpen, false); assert.equal(st.ledAutoK, true); assert.equal(st.quickPlayFx, 'tbar'); assert.equal(st.quickPlaySec, 1); assert.equal(st.ftbSec, 1); assert.ok(sec.includes('Theo T-Bar** (mặc định')); assert.ok(sec.includes('mặc định **BẬT**'));
for (const w of ['CubeZoom', 'hai mặt của một khối lập phương', 'GĐ13 đã xong', 'chạy như Fade', '4 ô T-Bar', 'tbarSlots', 'tbarActive', 'T-BAR 1 · Fade', '4 Ô T-BAR', 'Wipe ←', '0,2–5', 'đã chốt']) assert.ok(sec.includes(w), 'mục 4 ô T-Bar nhắc tới: ' + w);
assert.deepEqual(st.tbarSlots.map(x => x.fx), ['fade', 'merge', 'wipe', 'wipe']); assert.equal(st.tbarActive, 0);
// 5) mục Chế độ không còn câu "chưa có ngăn này"
assert.ok(!g.includes('Hiện chưa có ngăn này trên màn hình'), 'đã bỏ câu cũ');
// 6) mọi test GĐ13 đã làm nằm trong chuỗi kiểm tra
const pk = JSON.parse(read('package.json')).scripts;
for (const t of ['mixer-test', 'led-drawer-test', 'mixer-tbar-test', 'led-autok-test', 'gd13-doc-test', 'settings-led-test', 'led-quick-test', 'led-ftb-test', 'stinger-test']) assert.ok(pk.check.includes(t + '.js'), t + ' nằm trong npm run check');
for (const t of ['mixer-render-test', 'tv-mixer-test', 'mixer-trans-test', 'mixer-fx-test', 'led-drawer-ui-test', 'led-tbar-ui-test', 'led-autok-ui-test', 'led-chain-ui-test', 'led-quick-ui-test', 'led-ftb-ui-test', 'stinger-tv-test', 'stinger-ui-test', 'led-stinger-chain-ui-test', 'tbar-slots-ui-test', 'cubezoom-test']) assert.ok(pk['check:ui'].includes(t + '.js'), t + ' nằm trong npm run check:ui');
// 6b) Stinger (13.14): tài liệu khớp code/giao diện
for (const w of ['Stinger', '.webm', 'Cắt … ms', '0–10000', 'mặc định 500', 'Stinger 1', 'Stinger 2', 'không tiếng', 'không** chạy ở Preview', 'Fade', 'stingers', 'File bị mất', 'gõ số thoải mái']) assert.ok(sec.includes(w), 'mục Bàn LED nhắc tới Stinger: ' + w);
for (const id of ['stWarn']) assert.ok(html.includes('id="' + id + '"'), 'giao diện có #' + id);
for (const a of ['data-qfx="stinger1"', 'data-qfx="stinger2"', 'data-stpick="1"', 'data-stpick="2"', 'data-stcut="1"', 'data-stcut="2"', 'data-stclr="1"', 'data-stclr="2"']) assert.ok(html.includes(a), 'giao diện có ' + a);
assert.ok(read('renderer/tv.html').includes('id="stingerVid"'), 'cửa sổ TV có video stinger');
assert.deepEqual(st.stingers, [{ file: '', cutMs: 500 }, { file: '', cutMs: 500 }]); assert.ok(sec.includes('mặc định 500'), 'mặc định cắt 500 ms = tài liệu');
assert.ok(/bước 1–17/.test(g.split('\n').find(l => /^- \[[ x]\] GĐ13/.test(l)) || ''), 'tiến độ ghi đã xong tới bước 17');
// 7) ảnh nghiệm thu giao diện (R10)
for (const f of ['led-drawer-closed-1920x1080.png', 'led-drawer-open-1920x1080.png', 'led-tbar-open-1920x1080.png', 'led-quick-menu-1920x1080.png', 'led-quick-menu-1280x720.png', 'led-ftb-menu-1920x1080.png', 'led-ftb-menu-1280x720.png', 'led-stinger-menu-1920x1080.png', 'led-stinger-menu-1280x720.png', 'led-stinger-chain-1920x1080.png', 'led-tbar-slots-gear-1920x1080.png', 'led-tbar-slots-menu-1920x1080.png', 'led-tbar-slots-1280x720.png', 'led-cubezoom-giua-chung-1280x720.png']) assert.ok(process.env.CI || fs.existsSync(path.join(__dirname, '..', 'docs', 'nghiem-thu', f)), 'có ảnh nghiệm thu ' + f);
console.log('13.10 tài liệu GĐ13 (tiến độ, mục Bàn LED khớp giao diện + mặc định, test nằm trong chuỗi, ảnh nghiệm thu): đạt');
