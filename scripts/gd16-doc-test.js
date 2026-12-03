'use strict';
// 16.11 — tài liệu GĐ16 (Template cưới) không lệch code. Không cần Electron/mạng.
const fs = require('fs'), path = require('path'), assert = require('assert');
const read = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
const g = read('HUONG_DAN_WINDOWS.md');

// 1) tiến độ
const line = g.split('\n').find(l => /^- \[[ x]\] GĐ16/.test(l)); assert.ok(line, 'tiến độ có dòng GĐ16');
assert.ok(/^- \[x\] GĐ16 \(xong\)/.test(line), 'GĐ16 đã đánh dấu xong');
for (const w of ['lịch âm', '11 mẫu', 'Thông tin lễ cưới', 'Hoàn tác', 'Xuất PNG', 'Lên Preview', 'Lên LED', 'màn chờ', 'lưới clip', 'Kịch Bản', 'điện thoại']) assert.ok(line.includes(w), 'dòng tiến độ nhắc tới: ' + w);

// 2) mục riêng + con số = hằng số trong code
const i = g.indexOf('## Soạn mẫu Template'); assert.ok(i >= 0, 'có mục Soạn mẫu Template');
const sec = g.slice(i, g.indexOf('\n## ', i + 5));
const T = read('main/templates.js'), ED = read('renderer/tpl-edit.js');
assert.ok(/MAX_USER = 30, MAX_SCENES = 6, MAX_LAYERS = 40/.test(T), 'code: 30 mẫu / 6 cảnh / 40 lớp');
assert.ok(/SCENE_MS_MIN = 1500, SCENE_MS_MAX = 60000/.test(T), 'code: cảnh 1,5 đến 60 giây');
assert.ok(/HIST_LIMIT = 50/.test(ED), 'code: hoàn tác 50 bước');
for (const w of ['**30**', '**6 cảnh**', '**40 lớp**', '**1,5 đến 60 giây**', '**50 bước**', '1920×1080']) assert.ok(sec.includes(w), 'tài liệu nêu: ' + w);
assert.ok(/MAX_NAME = 40/.test(T) && sec.includes('tên tối đa 40 ký tự'), 'tên mẫu tối đa 40');

// 3) nút và phím nêu trong tài liệu có thật trong giao diện
const html = read('renderer/tpl-editor.html'), js = read('renderer/tpl-editor.js'), dh = read('renderer/dashboard.html');
for (const w of ['Lưu mẫu', 'Lưu bản mới', 'Xoá mẫu', 'Xuất PNG', 'Lên Preview', 'Lên LED', 'Đặt làm màn chờ', 'Phát thử', 'Nhân bản']) assert.ok(html.includes(w) || js.includes(w), 'giao diện soạn mẫu có: ' + w);
assert.ok(dh.includes('Soạn mẫu Template'), 'menu ⚙ có Soạn mẫu Template'); assert.ok(dh.includes('id="clipTplAdd"'), 'lưới clip có nút Mẫu');
assert.ok(read('renderer/dashboard.js').includes("'Mẫu Template'"), 'Kịch Bản có thẻ Mẫu Template');
assert.ok(js.includes("'s' || e.key === 'S'"), 'Ctrl+S lưu mẫu');

// 4) liên kết với phần khác của tài liệu
assert.ok(sec.includes('**GĐ16 đã xong.**'), 'mục ghi GĐ16 đã xong'); assert.ok(g.includes('**GĐ15 đã xong.**') && g.includes('**GĐ14 đã xong.**'), 'GĐ14, GĐ15 vẫn ghi đã xong');
assert.ok(g.includes('## Mẫu Template có sẵn') && g.includes('### Thông tin lễ cưới (nhập một lần)') && g.includes('## Font cho Template'), 'các mục Template cũ còn nguyên');

// 5) mọi test GĐ16 nằm trong chuỗi kiểm tra và file có thật
const pk = JSON.parse(read('package.json')).scripts;
const node = ['lunar-test', 'templates-test', 'fonts-test', 'tpl-event-test', 'tpl-edit-test', 'tpl-scenes-test', 'tplexport-test', 'tplstage-test', 'clips-tpl-test', 'deck-tpl-test', 'mixer-remote-tpl-test', 'gd16-doc-test'];
const ui = ['tpl-render-test', 'fonts-ui-test', 'templates-builtin-test', 'tpl-event-ui-test', 'tpl-editor-ui-test', 'tpl-editor-drag-ui-test', 'tpl-editor-keys-ui-test', 'tpl-editor-undo-ui-test', 'tpl-editor-scenes-ui-test', 'tpl-editor-play-ui-test', 'tpl-editor-save-ui-test', 'tpl-png-ui-test', 'tpl-stage-ui-test', 'tpl-led-ui-test', 'tpl-standby-ui-test', 'clips-tpl-ui-test', 'deck-tpl-ui-test'];
for (const t of node) assert.ok(pk.check.includes('scripts/' + t + '.js'), t + ' nằm trong npm run check');
for (const t of ui) assert.ok(pk['check:ui'].includes('scripts/' + t + '.js'), t + ' nằm trong npm run check:ui');
for (const t of [...node, ...ui]) assert.ok(fs.existsSync(path.join(__dirname, t + '.js')), 'có file scripts/' + t + '.js');

// 6) ảnh nghiệm thu (R10)
for (const f of ['16.4-font-tieng-viet.png', '16.7a-trinh-soan-1920x1080.png', '16.9c-editor-len-preview.png', '16.10b-chon-mau-vao-luoi.png', 'karaoke-1920x1080.png']) assert.ok(process.env.CI || fs.existsSync(path.join(__dirname, '..', 'docs', 'nghiem-thu', f)), 'có ảnh nghiệm thu ' + f);
console.log('16.11 tài liệu GĐ16 (tiến độ, mục Soạn mẫu khớp hằng số + giao diện, test nằm trong chuỗi, ảnh nghiệm thu): đạt');
