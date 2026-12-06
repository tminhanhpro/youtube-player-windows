'use strict';
// 18.9 — tài liệu GĐ18 (SMIX) không lệch code. Không cần Electron/mạng.
const fs = require('fs'), path = require('path'), assert = require('assert');
const read = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
const g = read('HUONG_DAN_WINDOWS.md'), K = require('../main/kmix'), B = require('../main/beat'), F = require('../main/kmixfps');

// 1) tiến độ
const line = g.split('\n').find(l => /^- \[[ x]\] GĐ18/.test(l)); assert.ok(line, 'tiến độ có dòng GĐ18');
assert.ok(/^- \[x\] GĐ18 \(xong\)/.test(line), 'GĐ18 đã đánh dấu xong');
for (const w of ['18.1', '18.2', '18.3', '18.4', '18.5', '18.6', '18.7', '18.8', '18.9', 'kmix-all-test', 'A/B', 'BPM', 'FPS']) assert.ok(line.includes(w), 'dòng tiến độ nhắc tới: ' + w);
assert.ok(!/đang làm dở/.test(g), 'không còn chữ "đang làm dở" trong hướng dẫn');

// 2) mục SMIX + con số = hằng số trong code
const i = g.indexOf('## SMIX (chế độ SMIX): cửa sổ ma trận lớp × cột'); assert.ok(i >= 0, 'có mục SMIX');
const sec = g.slice(i, g.indexOf('\n## ', i + 5));
assert.equal(K.DEFAULT_LAYERS, 4); assert.equal(K.COLS, 6); assert.equal(K.MAX_DECKS, 6); assert.equal(K.MAX_VIDEOS_DEF, 6); 
assert.deepEqual([K.BPM_MIN, K.BPM_MAX, K.BPM_DEF], [30, 300, 120]); assert.deepEqual([...K.AUTO_EVERY], [0, 4, 8, 16]); assert.deepEqual([...K.QUANTS], ['none', 'beat', 'bar']);
assert.equal(B.TAP_KEEP, 4); assert.equal(B.TAP_GAP_MS, 2000); assert.equal(F.STALE_MS, 3500);
for (const w of ['4 lớp × 6 cột', '**6 video giải mã cùng lúc**', '`maxVideos`, 1–12', 'tối đa 6 bộ', '**30 đến 300**', 'mặc định 120', 'trung vị của 4 lần gõ gần nhất', '**2 giây**', 'Mỗi 4 / 8 / 16 nhịp', '**bù trôi**', 'Quá 3,5 giây', 'Hàng Nhịp (BPM) (18.7)', 'Thanh A/B (18.5)', 'Gán lớp → vùng LED (18.6', 'Vẽ lên màn LED (18.4)', 'Đồng hồ FPS + cảnh báo quá tải (18.8)'])
  assert.ok(sec.includes(w), 'mục SMIX nêu: ' + w);
assert.deepEqual([...K.BLENDS].slice(0, 4), ['normal', 'add', 'multiply', 'screen'], 'bốn chế độ trộn đầu như tài liệu GĐ18 (U4.3 thêm 4 chế độ sau chúng)');
for (const w of ['Bình thường', 'Cộng', 'Nhân', 'Làm sáng']) assert.ok(sec.includes(w), 'tài liệu nêu chế độ trộn ' + w);

// 3) nút / nhãn nêu trong tài liệu có thật trong cửa sổ SMIX
const html = read('renderer/kmix.html'), js = read('renderer/kmix.js');
for (const w of ['Gõ nhịp', '/2', '×2', 'Về nhịp 1', 'Tự chuyển cột', 'Bám nhịp', 'Mỗi 4 nhịp', 'Mỗi 8 nhịp', 'Mỗi 16 nhịp', 'Tắt (chạy ngay)', 'Theo nhịp', 'Theo ô nhịp', 'Dừng hết', 'FPS']) assert.ok(html.includes(w), 'kmix.html có: ' + w);
assert.ok(js.includes('▶ Chạy nhịp') && js.includes('⏸ Dừng hình'), 'nút chạy/dừng nhịp đúng nhãn trong tài liệu');
assert.ok(/e\.key === 't'/.test(js), 'phím T = gõ nhịp');
assert.ok(read('renderer/dashboard.html').includes('Mở SMIX'), 'dashboard có nút Mở SMIX');

// 4) liên kết với phần khác
assert.ok(sec.includes('**GĐ18 đã xong.**'), 'mục ghi GĐ18 đã xong'); assert.ok(g.includes('**GĐ17 đã xong.**') && g.includes('## Màn LED: cỡ xuất ra, Map LED, Test pattern, cảnh báo'), 'mục GĐ17 còn nguyên');

// 5) mọi test GĐ18 nằm trong chuỗi kiểm tra và file có thật; mọi test nhắc trong tài liệu có thật
const pk = JSON.parse(read('package.json')).scripts;
const node = ['kmix-test', 'beat-test', 'kmix-main-test', 'kmix-plan-test', 'kmix-render-main-test', 'kmix-clock-test', 'kmix-beat-main-test', 'kmix-fps-test', 'kmix-fps-main-test', 'kmix-all-test', 'gd18-doc-test'];
const ui = ['kmix-ui-test', 'kmix-layers-ui-test', 'kmix-beat-ui-test', 'kmix-fps-ui-test'];
for (const t of node) assert.ok(pk.check.includes('scripts/' + t + '.js'), t + ' nằm trong npm run check');
for (const t of ui) assert.ok(pk['check:ui'].includes('scripts/' + t + '.js'), t + ' nằm trong npm run check:ui');
for (const t of [...node, ...ui]) assert.ok(fs.existsSync(path.join(__dirname, t + '.js')), 'có file scripts/' + t + '.js');
for (const m of sec.matchAll(/scripts\/([\w-]+\.js)/g)) assert.ok(fs.existsSync(path.join(__dirname, m[1])), 'tài liệu nhắc test có thật: ' + m[1]);
console.log('18.9 tài liệu GĐ18: tiến độ, mục SMIX (số liệu = hằng số trong code, nút/phím có thật), toàn bộ test GĐ18 nằm trong check / check:ui: đạt');
