'use strict';
// 19.6 — tài liệu GĐ19 (LED FX) không lệch code. Không cần Electron/mạng.
const fs = require('fs'), path = require('path'), assert = require('assert');
const read = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
const g = read('HUONG_DAN_WINDOWS.md'), F = require('../renderer/fx-gen'), K = require('../main/kmix');

// 1) tiến độ
const line = g.split('\n').find(l => /^- \[[ x]\] GĐ19/.test(l)); assert.ok(line, 'tiến độ có dòng GĐ19');
assert.ok(/^- \[x\] GĐ19 \(xong\)/.test(line), 'GĐ19 đã đánh dấu xong');
for (const w of ['19.1–19.6', '19.4', '19.5', '19.6', 'fx-all-test', 'fx-all-ui-test', 'gd19-doc-test', '30 khung/giây', 'Cánh hoa hồng rơi', 'Hoa anh đào', 'Trái tim bay', '60 hạt']) assert.ok(line.includes(w), 'dòng tiến độ nhắc tới: ' + w);
assert.ok(!/đang làm dở/.test(g), 'không còn chữ "đang làm dở" trong hướng dẫn');
assert.ok(!/GĐ19\) chưa có file/.test(g) && !g.includes('chưa vẽ được'), 'không còn câu cũ nói nền động ở KMIX "chưa vẽ được"');

// 2) mục hướng dẫn + con số = hằng số trong code
const i = g.indexOf('## Nền động LED FX'); assert.ok(i >= 0, 'có mục Nền động LED FX');
const sec = g.slice(i, g.indexOf('\n## ', i + 5));
assert.equal(F.FPS_CAP, 30); assert.equal(F.SPEED_MIN, 0.2); assert.equal(F.SPEED_MAX, 3); assert.equal(F.PULSE_SEC, 0.4); assert.equal(F.FLASH_MAX, 0.24); assert.equal(K.MAX_VIDEOS_DEF, 6);
assert.deepEqual([F.get('plasma').w, F.get('plasma').h, F.get('wave').w, F.get('wave').h], [160, 90, 960, 540]);
for (const w of ['8 hiệu ứng có sẵn', 'nhóm **Nền** (5)', 'đúng **60 hạt**', '**6** hình cùng lúc', '**0,2× đến 3×**', '**0,4 giây**', '**tối đa 24%**', '**160 × 90**', '**960 × 540**', '**30 khung/giây**', '**FPS ≥ 25**', 'trần 6 video', '**13 FPS**', '**chưa đo trên máy thật', 'khoá `clips`', 'Bị mất', 'GĐ19 đã xong'])
  assert.ok(sec.includes(w), 'mục Nền động nêu: ' + w);
// đủ 8 hiệu ứng theo đúng tên trong code, đúng nhóm
for (const d of F.list()) assert.ok(sec.includes(d.name), 'tài liệu nêu hiệu ứng: ' + d.name);
assert.equal(F.list().filter(x => x.group === 'Nền').length, 5); assert.equal(F.list().filter(x => x.group === 'Cưới').length, 3);

// 3) nút / nhãn nêu trong tài liệu có thật trong giao diện
const html = read('renderer/dashboard.html'), js = read('renderer/dashboard.js');
for (const w of ['✨ Nền động', 'Đổi hiệu ứng…', '⚙ Tuỳ chọn…', '↺ Mặc định', 'Theo nhịp', 'Xoá khỏi lưới', 'Cut']) assert.ok(html.includes(w), 'dashboard.html có: ' + w);
assert.ok(/FX_THUMB_MAX = 6/.test(js), 'hộp chọn xem trước tối đa 6 hình như tài liệu');
assert.ok(read('renderer/dashboard.html').includes('Mở KMIX'), 'KMIX còn nút Mở KMIX');

// 4) liên kết với phần khác
assert.ok(g.includes('**GĐ18 đã xong.**') && g.includes('## KMIX (chế độ KMIX): cửa sổ ma trận lớp × cột'), 'mục GĐ18 còn nguyên');
assert.ok(g.includes('## Màn LED: cỡ xuất ra, Map LED, Test pattern, cảnh báo'), 'mục GĐ17 còn nguyên');
assert.ok(g.indexOf('## KMIX (chế độ KMIX)') < i && i < g.indexOf('## Màn LED: cỡ xuất ra'), 'mục Nền động nằm giữa mục KMIX và mục Màn LED');

// 5) mọi test GĐ19 nằm trong chuỗi kiểm tra và file có thật; mọi test nhắc trong tài liệu có thật
const pk = JSON.parse(read('package.json')).scripts;
const node = ['fx-gen-test', 'fx-clip-test', 'fx-opts-test', 'fx-all-test', 'gd19-doc-test'];
const ui = ['fx-gen-ui-test', 'fx-clip-ui-test', 'fx-opts-ui-test', 'fx-all-ui-test'];
for (const t of node) assert.ok(pk.check.includes('scripts/' + t + '.js'), t + ' nằm trong npm run check');
for (const t of ui) assert.ok(pk['check:ui'].includes('scripts/' + t + '.js'), t + ' nằm trong npm run check:ui');
for (const t of [...node, ...ui]) assert.ok(fs.existsSync(path.join(__dirname, t + '.js')), 'có file scripts/' + t + '.js');
for (const m of sec.matchAll(/scripts\/([\w-]+\.js)/g)) assert.ok(fs.existsSync(path.join(__dirname, m[1])), 'tài liệu nhắc test có thật: ' + m[1]);
for (const t of [...node, ...ui]) assert.ok(sec.includes('scripts/' + t + '.js'), 'tài liệu liệt kê test: ' + t);
console.log('19.6 tài liệu GĐ19: tiến độ, mục Nền động LED FX (số liệu = hằng số trong code, 8 hiệu ứng, nút có thật), toàn bộ test GĐ19 nằm trong check / check:ui: đạt');
