'use strict';
// UX.4c — Cài đặt → «Ghi hình & Phát trực tiếp» (Tầng 3), logic + nối dây (không cần Electron).
// Kiểm: mục có trong danh sách (id/nhãn/ready), danh sách hộp được phép mở là danh sách ĐÓNG (tên lạ -> null),
// main.js có lệnh uiOpenDialog đúng luật (chặn tên lạ, chặn KARAOKE, đóng Cài đặt trước rồi mới báo cửa sổ chính),
// dashboard nhận 'open-dialog' và chỉ gọi đúng 3 hàm mở hộp, không có đường từ điện thoại (R3), lối vào cũ ở LED ▾ còn nguyên.
const fs = require('fs'), path = require('path'), assert = require('assert');
const sw = require('../main/settingswin');
const read = p => fs.readFileSync(path.join(__dirname, '..', p), 'utf8');

// 1) mục mới
const sec = sw.SECTIONS.find(s => s.id === 'rec');
assert.ok(sec, 'có mục rec'); assert.equal(sec.label, 'Ghi hình & Phát trực tiếp'); assert.equal(sec.ready, true); assert.equal(sec.stage, 'UX.4c');
assert.equal(sw.hasSection('rec'), true); assert.equal(sw.normSection('rec'), 'rec');
assert.equal(sw.pageUrl(8080, 'rec'), 'http://127.0.0.1:8080/ui/settings.html#rec');
const ids = sw.SECTIONS.map(s => s.id);
assert.ok(ids.indexOf('rec') > ids.indexOf('hotkeys') && ids.indexOf('rec') < ids.indexOf('ui'), 'đặt giữa Phím tắt và Giao diện');

// 2) danh sách hộp được phép: đóng, đúng 3, tên lạ -> null (R4)
assert.deepEqual([...sw.OPEN_DIALOGS], ['rec', 'replay', 'live']);
assert.throws(() => { sw.OPEN_DIALOGS.push('x'); }, TypeError, 'danh sách bị đóng băng');
for (const d of ['rec', 'replay', 'live']) assert.equal(sw.normDialog(d), d);
for (const bad of [undefined, null, 0, 5, {}, [], '', 'REC', 'rec ', 'settings', 'project', '../x', '<script>', 'toString', '__proto__', 'constructor']) assert.equal(sw.normDialog(bad), null, 'tên lạ bị từ chối: ' + String(bad));

// 3) main.js: lệnh uiOpenDialog
const main = read('main/main.js');
const i = main.indexOf('uiOpenDialog: name =>');
assert.ok(i > 0, 'main.js có lệnh uiOpenDialog');
const body = main.slice(i, main.indexOf('\n  },', i) + 5);
assert.ok(body.includes('settingsWin.normDialog(name)'), 'kiểm tên bằng danh sách đóng');
assert.ok(body.includes("settings.uiMode === 'KARAOKE'"), 'KARAOKE không có các hộp này -> không làm gì');
assert.ok(body.includes('win.isDestroyed()'), 'không có cửa sổ chính thì thôi');
assert.ok(body.indexOf('settingsMgr.close()') < body.indexOf("win.webContents.send('open-dialog', d)"), 'đóng Cài đặt (modal) TRƯỚC khi báo cửa sổ chính');
assert.ok(body.indexOf('win.focus()') < body.indexOf("win.webContents.send('open-dialog', d)"), 'đưa cửa sổ chính lên trước rồi mới báo');
assert.ok(!/recStart|liveStart|replayStart|\.start\(|startRec|startLive/.test(body), 'chỉ MỞ hộp, không bắt đầu ghi/phát');

// 4) dashboard: nhận 'open-dialog'
const dash = read('renderer/dashboard.js');
const j = dash.indexOf("bridge.on('open-dialog'");
assert.ok(j > 0, 'dashboard nhận open-dialog');
const line = dash.slice(j, dash.indexOf('\n', j));
assert.ok(line.includes('inKaraoke()') && line.includes('openRecDialog()') && line.includes('openReplayDialog()') && line.includes('openLiveDialog()'), 'kiểm lại chế độ + đúng 3 hộp');
assert.ok(!/ledSys(Rec|Replay|Live)/.test(line), 'không bấm hộ nút menu LED ▾ (gọi thẳng hàm mở hộp)');

// 5) lối vào cũ ở LED ▾ còn nguyên tới UX.13
const html = read('renderer/dashboard.html');
for (const id of ['ledSysRec', 'ledSysReplay', 'ledSysLive']) assert.ok(html.includes('id="' + id + '"'), 'LED ▾ vẫn có ' + id);
assert.ok(/\$\('ledSysRec'\)\.onclick = \(\) => \{ closeLedMenu\(\); openRecDialog\(\); \};/.test(dash), 'nút cũ vẫn mở hộp Ghi hình');

// 6) renderer/settings.js: nội dung mục, chỉ gọi uiOpenDialog (không có lệnh ghi/phát nào)
const st = read('renderer/settings.js');
assert.ok(st.includes('CONTENT.rec = function'), 'có nội dung mục rec');
const seg = st.slice(st.indexOf('CONTENT.rec = function'), st.indexOf("const $ = id => document.getElementById(id);"));
const calls = [...seg.matchAll(/call\('([A-Za-z]+)'/g)].map(x => x[1]);
assert.deepEqual([...new Set(calls)], ['uiOpenDialog'], 'mục rec chỉ gọi uiOpenDialog');
for (const id of ['recOpenRec', 'recOpenReplay', 'recOpenLive']) assert.ok(seg.includes("'" + id + "'"), 'có nút ' + id);
assert.ok(!/recStart|liveStart|replayStart|recStop|liveStop|ffmpeg:|streamKey|liveKey/.test(seg.replace(/Cần ffmpeg\./g, '').replace(/Khoá luồng/g, '')), 'không đụng khoá luồng/ghi/phát');
// danh sách mục ở renderer khớp main (thứ tự + nhãn + ready) — đã có ở settingswin-test, nhắc lại riêng mục này
assert.ok(/id: 'rec', label: 'Ghi hình & Phát trực tiếp', ready: true, stage: 'UX\.4c'/.test(st), 'renderer khai báo mục rec');

// 7) R3: không có đường từ điện thoại / remote
for (const f of ['main/server.js', 'web/app.js', 'web/boot.js', 'web/index.html', 'main/controller.js']) assert.ok(!/uiOpenDialog|open-dialog/.test(read(f)), f + ' không mở được hộp ghi/phát (R3)');

// 8) đã đưa vào package.json
const pk = read('package.json');
assert.ok(pk.includes('settings-rec-test.js') && pk.includes('settings-rec-ui-test.js'), 'đã đưa 2 test vào package.json');
console.log('settings-rec-test: OK');
