'use strict';
// 17.11 — tài liệu GĐ17 (Output LED + Map LED) không lệch code. Không cần Electron/mạng.
const fs = require('fs'), path = require('path'), assert = require('assert');
const read = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
const g = read('HUONG_DAN_WINDOWS.md'), O = require('../main/outputs');

// 1) tiến độ
const line = g.split('\n').find(l => /^- \[[ x]\] GĐ17/.test(l)); assert.ok(line, 'tiến độ có dòng GĐ17');
assert.ok(/^- \[x\] GĐ17 \(xong\)/.test(line), 'GĐ17 đã đánh dấu xong');
for (const w of ['17.11', '17.10', '17.9', '17.8', '17.7', '17.6', '17.5', '17.4', '17.3', 'Map LED', 'Test pattern', '17B']) assert.ok(line.includes(w), 'dòng tiến độ nhắc tới: ' + w);

// 2) mục riêng + con số = hằng số trong code
const i = g.indexOf('## Màn LED: cỡ xuất ra, Map LED, Test pattern, cảnh báo'); assert.ok(i >= 0, 'có mục Màn LED');
const sec = g.slice(i, g.indexOf('\n## ', i + 5));
assert.equal(O.MIN_ZONE, 16); assert.equal(O.MAX_ZONES, 12); assert.equal(O.MAX_MAPS, 10); assert.equal(O.CANVAS_MAX_W, 16384); assert.equal(O.CANVAS_MAX_H, 8192); assert.equal(O.CAB_MIN, 16); assert.equal(O.CAB_MAX, 1024);
for (const w of ['**16**', '**12** vùng', '**10** cấu hình', '**16384 × 8192**', '16–1024', 'góc trên bên trái']) assert.ok(sec.includes(w), 'tài liệu nêu: ' + w);
assert.equal(O.PRESETS.length, 5); for (const p of O.PRESETS) assert.ok(sec.includes(p.w + ' × ' + p.h), 'tài liệu nêu cỡ có sẵn ' + p.w + ' × ' + p.h);
assert.equal(O.PATTERNS.length, 9, 'code có 9 mẫu test'); for (const n of ['Ô cờ 1 điểm ảnh', 'Lưới cabinet đánh số', 'Thanh màu', 'Dải chuyển sắc', 'Viền biên + đường chéo', 'Trắng', 'Đỏ', 'Lục', 'Lam']) { assert.ok(O.PATTERNS.some(p => p.name === n), 'code có mẫu ' + n); assert.ok(sec.includes(n), 'tài liệu nêu mẫu ' + n); }

// 3) nút nêu trong tài liệu có thật
const dh = read('renderer/dashboard.html'), dj = read('renderer/dashboard.js'), mh = read('renderer/mapled.html');
for (const w of ['Mở Map LED…', 'Test pattern ▸', 'Blackout', 'Màn chờ', 'Tắt LED']) assert.ok(dh.includes(w), 'menu LED có: ' + w);
assert.ok(dj.includes('Kích thước xuất ra LED') && dj.includes('Nhập Rộng × Cao…'), 'Cài đặt có Kích thước xuất ra LED');
for (const w of ['Dùng cấu hình này', 'Lưu bản mới']) assert.ok(mh.includes(w), 'cửa sổ Map LED có: ' + w);
assert.ok(dj.includes('Dừng test') || dh.includes('Dừng test'), 'có nút Dừng test');

// 4) liên kết với phần khác
assert.ok(sec.includes('**GĐ17 đã xong.**'), 'mục ghi GĐ17 đã xong'); assert.ok(g.includes('**GĐ16 đã xong.**') && g.includes('## Menu LED (nút "LED ▾" trong Bàn LED)'), 'mục cũ còn nguyên');

// 5) mọi test GĐ17 nằm trong chuỗi kiểm tra và file có thật
const pk = JSON.parse(read('package.json')).scripts;
const node = ['outputs-test', 'led-output-test', 'led-stage-test', 'led-zone-test', 'testpat-test', 'mapled-core-test', 'mapled-main-test', 'led-sys-test', 'led-size-test', 'led-crop-test', 'monitor-test', 'gd17-doc-test'];
const ui = ['led-stage-ui-test', 'led-zone-ui-test', 'led-testpat-ui-test', 'mapled-ui-test', 'led-sys-ui-test', 'led-size-ui-test', 'led-aspect-ui-test', 'led-crop-ui-test'];
for (const t of node) assert.ok(pk.check.includes('scripts/' + t + '.js'), t + ' nằm trong npm run check');
for (const t of ui) assert.ok(pk['check:ui'].includes('scripts/' + t + '.js'), t + ' nằm trong npm run check:ui');
for (const t of [...node, ...ui]) assert.ok(fs.existsSync(path.join(__dirname, t + '.js')), 'có file scripts/' + t + '.js');
console.log('17.11 tài liệu GĐ17: tiến độ, mục Màn LED (số liệu = hằng số trong code, 5 cỡ, 9 mẫu test, nút có thật), toàn bộ test GĐ17 nằm trong check / check:ui: đạt');
