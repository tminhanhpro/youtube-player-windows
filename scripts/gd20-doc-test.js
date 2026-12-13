'use strict';
// 20.8 — tài liệu GĐ20 (Dự án: lưu / mở) không lệch code. Không cần Electron/mạng.
const fs = require('fs'), path = require('path'), assert = require('assert');
const read = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
const g = read('HUONG_DAN_WINDOWS.md'), P = require('../main/project'), R = require('../main/projectrecent'), S = require('../main/settingsreset');

// 1) tiến độ
const line = g.split('\n').find(l => /^- \[[ x]\] GĐ20/.test(l)); assert.ok(line, 'tiến độ có dòng GĐ20');
assert.ok(/^- \[x\] GĐ20 \(xong\)/.test(line), 'GĐ20 đã đánh dấu xong');
for (const w of ['20.1', '20.2', '20.3', '20.4', '20.5', '20.6', '20.7', '20.8', 'project-test', 'project-io-test', 'project-pack-test', 'project-undo-test', 'project-recent-test', 'settings-reset-test', 'project-missing-test', 'gd20-doc-test', '19 cài đặt', 'settings.backup.json', 'project.backup.json', '**5 MB**'])
  assert.ok(line.includes(w) || w === 'project.backup.json' && line.includes('project.backup.json'), 'dòng tiến độ nhắc tới: ' + w);
assert.ok(!/Các bước 20\.6–20\.8 chưa làm/.test(g), 'không còn câu \"20.6–20.8 chưa làm\"');
assert.ok(!g.includes('chưa có tính năng xuất/nhập bộ bài') && !g.includes('chưa có xuất/nhập bộ bài'), 'không còn câu cũ \"chưa có xuất/nhập bộ bài\"');
assert.ok(!/GĐ20 \(Dự án: lưu\/mở\) là giai đoạn kế tiếp/.test(g), 'không còn câu \"GĐ20 là giai đoạn kế tiếp\"');
assert.ok(!/đang làm dở/.test(g), 'không còn chữ \"đang làm dở\"');

// 2) mục hướng dẫn + con số = hằng số trong code
const i = g.indexOf('## Dự án (lưu / mở)'); assert.ok(i >= 0, 'có mục Dự án (lưu / mở)');
const sec = g.slice(i, g.indexOf('\n## ', i + 5));
assert.equal(P.MAX_BYTES, 5 * 1024 * 1024); assert.equal(R.MAX, 5); assert.equal(S.KEYS.length, 19); assert.equal(P.KEYS.length, 7);
assert.deepEqual(P.KEYS, ['decks', 'clips', 'tplUser', 'tplEvent', 'kmix', 'ledMaps', 'outputs']);
assert.equal(S.FILE, 'settings.backup.json');
assert.deepEqual(S.GROUPS.map(x => x.group), ['Âm thanh', 'Chuyển cảnh', 'Màn LED', 'Dự án']);
for (const w of ['.ytp.json', '**6 thứ**', '**5 MB**', '**5** mục', '**19 cài đặt**', 'project.backup.json', 'settings.backup.json', '`media`', 'ten (2).mp3', '`Ctrl+S`', '`Ctrl+O`', 'KARAOKE không thấy gì mới', 'không có đường nào từ điện thoại', 'Bị mất', 'N ô đang thiếu file', 'GĐ20 đã xong'])
  assert.ok(sec.includes(w), 'mục Dự án nêu: ' + w);
for (const k of ['bộ bài', 'lưới clip', 'mẫu của tôi', 'thông tin lễ cưới', 'SMIX', 'Map LED']) assert.ok(sec.includes(k), 'mục Dự án nêu dữ liệu: ' + k);

// 3) nút / nhãn nêu trong tài liệu có thật trong giao diện; KHÔNG có nút mới ở thanh trên (R2) và phím tắt chỉ FULL/SMIX (R6)
const html = read('renderer/dashboard.html'), js = read('renderer/dashboard.js');
const settingsJs = read('renderer/settings.js'), ledOpts = html.slice(html.indexOf('id="ledOpts"'));
for (const id of ['projNew', 'projSave', 'projOpen']) assert.ok(html.includes('id="' + id + '"'), 'thanh Dự án có #' + id);   // UX.5d: Mới/Lưu/Mở ở thanh Dự án
for (const w of ['Hoàn tác mở dự án', 'Dự án gần đây', 'Lưu kèm file']) assert.ok(settingsJs.includes(w), 'Cài đặt → Dự án có: ' + w);
for (const id of ['ledProjSave', 'ledProjOpen', 'ledProjUndo', 'ledProjPack', 'ledProjRecent']) assert.ok(!html.includes('id="' + id + '"'), 'UX.5d: #' + id + ' đã rời ⚙ Bàn LED');
assert.ok(!ledOpts.includes('aria-label="Dự án"'), 'UX.5d: ⚙ Bàn LED không còn nhóm Dự án');
const topS = html.indexOf('<header class="top">'), topE = html.indexOf('</header>', topS); assert.ok(topS >= 0 && topE > topS, 'có thanh trên <header class="top">');
assert.ok(!/ledProj|ledReset|projProg/.test(html.slice(topS, topE)), 'thanh trên không có nút dự án/về mặc định');
assert.ok(!html.includes('id="ledReset"'), 'UX.5b: nút Về mặc định đã rời ⚙ Bàn LED (nay ở Cài đặt → Dự án)');
assert.ok(read('renderer/settings.js').includes('Về mặc định') && read('renderer/settings.js').includes('CONTENT.project'), 'Cài đặt → Dự án có nút Về mặc định');
assert.ok(/m-full[\s\S]{0,40}m-kmix|m-kmix[\s\S]{0,40}m-full/.test(js.slice(js.indexOf("e.key === 's' || e.key === 'S'") - 100, js.indexOf("e.key === 's' || e.key === 'S'") + 400)), 'Ctrl+S/Ctrl+O chỉ bật ở FULL và SMIX');

// 4) liên kết với phần khác
assert.ok(g.includes('**GĐ19 đã xong.**') && g.includes('## Nền động LED FX'), 'mục GĐ19 còn nguyên');
assert.ok(g.indexOf('## Màn LED: cỡ xuất ra') < i && i < g.indexOf('## Chẩn đoán lỗi phát video'), 'mục Dự án nằm sau mục Màn LED, trước mục Chẩn đoán');

// 5) mọi test GĐ20 nằm trong chuỗi kiểm tra và file có thật; mọi test nhắc trong tài liệu có thật
const pk = JSON.parse(read('package.json')).scripts;
const node = ['project-test', 'project-io-test', 'project-pack-test', 'project-undo-test', 'project-recent-test', 'settings-reset-test', 'project-missing-test', 'gd20-doc-test'];
const ui = ['project-ui-test', 'project-pack-ui-test', 'project-undo-ui-test', 'project-recent-ui-test', 'settings-reset-ui-test', 'project-missing-ui-test'];
for (const t of node) assert.ok(pk.check.includes('scripts/' + t + '.js'), t + ' nằm trong npm run check');
for (const t of ui) assert.ok(pk['check:ui'].includes('scripts/' + t + '.js'), t + ' nằm trong npm run check:ui');
for (const t of [...node, ...ui]) assert.ok(fs.existsSync(path.join(__dirname, t + '.js')), 'có file scripts/' + t + '.js');
for (const m of sec.matchAll(/scripts\/([\w-]+\.js)/g)) assert.ok(fs.existsSync(path.join(__dirname, m[1])), 'tài liệu nhắc test có thật: ' + m[1]);
for (const t of [...node, ...ui]) assert.ok(sec.includes('scripts/' + t + '.js'), 'tài liệu liệt kê test: ' + t);
console.log('20.8 tài liệu GĐ20: tiến độ, mục Dự án (số liệu = hằng số trong code, nút Mới/Lưu/Mở ở thanh Dự án, phần còn lại ở Cài đặt → Dự án, Ctrl+S/O chỉ FULL/SMIX), toàn bộ test GĐ20 nằm trong check / check:ui: đạt');
