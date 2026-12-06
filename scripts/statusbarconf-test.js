'use strict';
// U3.2 — main/statusbarconf.js: tuỳ chọn thanh trạng thái theo chế độ (thuần) + nối vào store/main/settingsreset.
const assert = require('assert'), fs = require('fs'), path = require('path'), os = require('os');
const C = require('../main/statusbarconf');
const read = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');

// mặc định: KARAOKE tắt (giữ giao diện cũ, R1), FULL/SMIX bật
assert.deepEqual(C.normalize(undefined), { KARAOKE: false, FULL: true, SMIX: true });
assert.deepEqual(C.normalize({}), C.DEFAULTS);
// giá trị lạ -> mặc định (R4); chỉ boolean thật được nhận
for (const bad of [null, 5, 'x', [], [true], { KARAOKE: 'true', FULL: 1, SMIX: null }, { KARAOKE: undefined }]) assert.deepEqual(C.normalize(bad), C.DEFAULTS, 'giá trị lạ -> mặc định: ' + JSON.stringify(bad));
assert.deepEqual(C.normalize({ KARAOKE: true, FULL: false, SMIX: false, KHAC: true }), { KARAOKE: true, FULL: false, SMIX: false }, 'bỏ khoá lạ');
// isOn: kể cả 'KMIX' cũ -> SMIX; chế độ lạ -> false
assert.equal(C.isOn(undefined, 'KARAOKE'), false); assert.equal(C.isOn(undefined, 'FULL'), true); assert.equal(C.isOn(undefined, 'SMIX'), true);
assert.equal(C.isOn({ SMIX: false }, 'KMIX'), false, "'KMIX' cũ đọc như SMIX"); assert.equal(C.isOn(undefined, 'KMIX'), true);
for (const m of ['', null, 'full', 'XYZ', 7]) assert.equal(C.isOn({ KARAOKE: true, FULL: true, SMIX: true }, m), false, 'chế độ lạ: ' + m);
// setMode: không đổi bản gốc, chế độ lạ/giá trị lạ -> không đổi gì
const base = { KARAOKE: false, FULL: true, SMIX: true };
assert.deepEqual(C.setMode(base, 'KARAOKE', true), { KARAOKE: true, FULL: true, SMIX: true }); assert.deepEqual(base, { KARAOKE: false, FULL: true, SMIX: true }, 'không sửa đối tượng gốc');
assert.deepEqual(C.setMode(base, 'FULL', false), { KARAOKE: false, FULL: false, SMIX: true });
assert.deepEqual(C.setMode(base, 'KMIX', false), { KARAOKE: false, FULL: true, SMIX: false });
assert.deepEqual(C.setMode(base, 'XYZ', false), base); assert.deepEqual(C.setMode(base, 'FULL', 'no'), base); assert.deepEqual(C.setMode(undefined, 'SMIX', false), { KARAOKE: false, FULL: true, SMIX: false });

// store: lưu và đọc lại qua Settings (thư mục tạm); file hỏng -> mặc định
const { Store, Settings } = require('../main/store');
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'sb-'));
{
  const st = new Store(dir), se = new Settings(st);
  assert.deepEqual(se.statusBar, C.DEFAULTS, 'chưa đặt = mặc định');
  se.statusBar = C.setMode(se.statusBar, 'KARAOKE', true); assert.equal(se.statusBar.KARAOKE, true);
  se.statusBar = { FULL: 'bậy' }; assert.deepEqual(se.statusBar, C.DEFAULTS, 'ghi dữ liệu lạ -> chuẩn hoá');
  st.flush && st.flush();
}
// «Về mặc định» KHÔNG đụng tuỳ chọn này (R2): nằm trong KEPT, không nằm trong KEYS
const SR = require('../main/settingsreset');
assert.ok(SR.KEPT.includes('statusBar') && !SR.KEYS.includes('statusBar'), 'statusBar thuộc KEPT, không bị Về mặc định xoá');
// nối vào main.js: 3 lệnh IPC + bộ đo FPS bật khi thanh đang hiện
const main = read('main/main.js');
assert.ok(/appVersion: \(\) => app\.getVersion\(\)/.test(main) && /getStatusBar:/.test(main) && /setStatusBar:/.test(main), 'main.js có appVersion / getStatusBar / setStatusBar');
assert.ok(/setStatusBar:[^\n]*kmixFpsWatchPush\(\)/.test(main), 'đổi tuỳ chọn thì bật/tắt bộ đo FPS ngay');
assert.ok(/function kmixFpsWatchOn\(\)[^\n]*statusBarConf\.isOn\(settings\.statusBar, settings\.uiMode\)/.test(main), 'bộ đo FPS cũng bật khi thanh trạng thái đang hiện ở chế độ này');
assert.ok(!/appVersion|getStatusBar|setStatusBar/.test(read('main/server.js')), 'không có đường từ điện thoại (R3)');
console.log('statusbarconf-test: OK');
