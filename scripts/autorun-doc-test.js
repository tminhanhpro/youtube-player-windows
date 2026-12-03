'use strict';
// 21A.5 — test tổng Tự chạy (node, không cần Electron/mạng): tài liệu không lệch code, hằng số khớp giữa main / giao diện / hướng dẫn,
// đủ 7 test Tự chạy nằm trong chuỗi check, không có nút mới ở thanh trên (R2), điện thoại không có đường vào, Về mặc định không đụng Tự chạy.
const fs = require('fs'), path = require('path'), assert = require('assert');
const read = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
const g = read('HUONG_DAN_WINDOWS.md'), pkg = JSON.parse(read('package.json'));
const A = require('../main/autorun'), UI = require('../renderer/autorunui'), SR = require('../main/settingsreset'), { QUICK_FX } = require('../main/store');

// 1) tiến độ: GĐ21A đã xong, nêu đủ 21A.1–21A.5 và đủ test; dòng GĐ21 (Long View) còn nguyên; GĐ20 còn nguyên
const lines = g.split('\n');
const line = lines.find(l => /^- \[x\] GĐ21A \(xong\)/.test(l)); assert.ok(line, 'tiến độ có dòng GĐ21A đã đánh dấu xong');
for (const w of ['21A.1', '21A.2', '21A.3', '21A.4', '21A.5', '**50**', '0–600', 'Theo ô T-Bar', 'bù trôi', 'chạy hết', '10 giây', 'MC đang bấm `M`', 'Về mặc định', 'holdSec',
  'autorun-test', 'autorun-main-test', 'autorun-dlg-test', 'autorun-deck-test', 'autorun-doc-test', 'autorun-ended-ui-test', 'autorun-dlg-ui-test', 'autorun-deck-ui-test'])
  assert.ok(line.includes(w), 'dòng tiến độ GĐ21A nhắc tới: ' + w);
assert.ok(!lines.some(l => /^- \[ \] GĐ21A/.test(l)), 'không còn dòng GĐ21A chưa xong');
const l21 = lines.find(l => /^- \[[ x]\] GĐ21 \(/.test(l)); assert.ok(l21 && l21.includes('21L.1–21L.4') && l21.includes('Tự chạy đã xong') && l21.includes('chưa làm'), 'dòng GĐ21 nói Long View xong, Tự chạy xong, mục khác chưa làm');
assert.ok(!/Các mục khác của GĐ21 \(Tự chạy/.test(g), 'không còn câu nói Tự chạy chưa làm');
assert.ok(!/Còn lại: 21A\.3/.test(g), 'không còn chữ \"Còn lại: 21A.3\"');
assert.ok(g.includes('- [x] GĐ20 (xong)') && g.includes('**GĐ20 đã xong.**') && g.includes('**Long View (21L) đã xong.**'), 'GĐ20 và Long View còn nguyên');

// 2) mục hướng dẫn + con số = hằng số trong code
const i = g.indexOf('## Tự chạy (các ô clip lần lượt lên LED)'); assert.ok(i >= 0, 'có mục Tự chạy');
const sec = g.slice(i, g.indexOf('\n## ', i + 5));
assert.equal(A.MAX_ITEMS, 50); assert.equal(A.SEC_MAX, 600); assert.equal(UI.MAX_ITEMS, A.MAX_ITEMS, 'giao diện khớp main (số mục)'); assert.equal(UI.SEC_MAX, A.SEC_MAX, 'giao diện khớp main (số giây)');
assert.equal(A.DEFAULT_HOLD_MS, 10000, 'ảnh/mẫu giữ 10 giây'); assert.ok(/DEFAULT_HOLD_SEC = 10\b/.test(read('renderer/autorunui.js')), 'giao diện cũng nói 10 giây');
assert.deepEqual(UI.FX_OPTIONS.map(o => o[0]), QUICK_FX, '8 kiểu chuyển cảnh của hộp = QUICK_FX của main (cùng thứ tự)');
assert.equal(UI.FX_OPTIONS.length, 8, '8 kiểu chuyển cảnh');
for (const [, label] of UI.FX_OPTIONS) assert.ok(sec.includes(label), 'hướng dẫn nêu kiểu chuyển cảnh: ' + label);
for (const w of ['LED ▾ → Tự chạy…', '**Esc**', '**ĐÓNG**', 'không dừng Tự chạy', 'Chạy theo', 'Danh sách ô clip (bên dưới)', 'Thêm ô', 'Thêm tất cả', 'Xoá danh sách', '▲ ▼', '✕', '**50 mục**', '**1–600**', 'Chưa có mục nào',
  '**0** thì video **chạy hết', '**10 giây**', '**lặp vòng**', '**Lặp lại**', '**Trộn ngẫu nhiên**', '**BẮT ĐẦU TỰ CHẠY**', '**DỪNG**', '**SANG MỤC KẾ**', 'lưu danh sách trước', 'Đang dừng', 'Đang chạy (n/m)', 'chờ video chạy hết', 'đang chờ MC thả phím M',
  'sẽ bị bỏ qua', 'thông báo nổi', 'tự dừng', 'bài karaoke mới', 'Tự về Karaoke', 'KARAOKE', '`M`', '**Giữ … giây**', 'Clip LED', 'mẫu chữ', 'không có đường nào từ điện thoại', 'không đụng nhạc và hàng đợi', 'không đi theo file Dự án', 'Về mặc định', '**Tự chạy (21A) đã xong.**'])
  assert.ok(sec.includes(w), 'mục Tự chạy nêu: ' + w);
assert.deepEqual([...A.DECK_RUN_TYPES].sort(), ['clip', 'tpl'], 'bộ bài chỉ chạy lá clip và tpl (đúng như hướng dẫn)');
assert.ok(SR.KEPT.includes('autoRun') && !SR.KEYS.includes('autoRun'), 'Về mặc định không đụng danh sách Tự chạy');
assert.ok(!read('main/project.js').includes('autoRun') && !read('main/projectio.js').includes('autoRun'), 'file Dự án không chứa Tự chạy (đúng như hướng dẫn)');

// 3) bảng menu LED nêu Tự chạy…; nhãn/nút nêu trong tài liệu có thật; KHÔNG có nút mới ở thanh trên (R2); điện thoại không có đường vào
assert.ok(/\| \*\*Tự chạy…\*\* \|/.test(g), 'bảng menu LED có dòng Tự chạy…');
const html = read('renderer/dashboard.html'), js = read('renderer/dashboard.js'), srv = read('main/server.js'), mainJs = read('main/main.js');
assert.ok(html.includes('id="ledSysAuto"') && html.includes('<b>Tự chạy…</b>') && html.includes('<script src="autorunui.js">'), 'menu LED có mục Tự chạy… và nạp autorunui.js');
const topS = html.indexOf('<header class="top">'), topE = html.indexOf('</header>', topS); assert.ok(topS >= 0 && topE > topS);
const topBtns = (html.slice(topS, topE).match(/<button /g) || []).length; assert.ok(topBtns > 0);
assert.ok(!/id="(arBtn|autoRunBtn|ledAuto)"/.test(html), 'không có nút Tự chạy riêng ở thanh trên (R2)');
for (const w of ['BẮT ĐẦU TỰ CHẠY', 'SANG MỤC KẾ', 'Chạy theo', 'Danh sách ô clip (bên dưới)', 'Thêm ô', 'Thêm tất cả', 'Xoá danh sách', 'Chưa có mục nào', "'ĐÓNG'", 'Số giây giữ mục này'])
  assert.ok(js.includes(w) || read('renderer/autorunui.js').includes(w), 'giao diện có: ' + w);
assert.ok(!/autoRun/i.test(srv) && !/autorun/i.test(read('web/app.js')), 'điện thoại (server.js, web/app.js) không có đường vào Tự chạy');
for (const m of ['autoRunStart', 'autoRunStop', 'autoRunNext', 'getAutoRun', 'setAutoRun']) assert.ok(mainJs.includes(m + ':'), 'main có lệnh ' + m);
assert.ok(/'hold'|khold/.test(js) && js.includes("'cardUpdate', [d.id, c.id, { holdSec:"), 'lá clip/tpl có ô Giữ … giây gửi cardUpdate holdSec');

// 4) chuỗi check đủ test Tự chạy (node + giao diện) và các file test có thật
const chk = pkg.scripts.check.split(' && '), ui = pkg.scripts['check:ui'].split(' && ');
for (const t of ['autorun-test', 'autorun-main-test', 'autorun-dlg-test', 'autorun-deck-test', 'autorun-doc-test']) { assert.ok(chk.includes('node scripts/' + t + '.js'), 'npm run check có ' + t); assert.ok(fs.existsSync(path.join(__dirname, t + '.js')), t + ' có file'); }
for (const t of ['autorun-ended-ui-test', 'autorun-dlg-ui-test', 'autorun-deck-ui-test']) { assert.ok(ui.includes('node scripts/' + t + '.js'), 'npm run check:ui có ' + t); assert.ok(fs.existsSync(path.join(__dirname, t + '.js')), t + ' có file'); }
assert.ok(chk.indexOf('node scripts/autorun-doc-test.js') > chk.indexOf('node scripts/autorun-deck-test.js'), 'test tài liệu chạy sau các test logic');
assert.equal(new Set(chk).size, chk.length, 'chuỗi check không có test trùng'); assert.equal(new Set(ui).size, ui.length, 'chuỗi check:ui không có test trùng');
assert.ok(!/đang làm dở/.test(g), 'không còn chữ \"đang làm dở\"');

console.log('21A.5 Tự chạy (test tổng): tiến độ GĐ21A xong + hướng dẫn khớp hằng số code (50 mục, 0–600 giây, 10 giây, 8 kiểu chuyển cảnh, chỉ lá clip/tpl), Về mặc định và file Dự án không đụng Tự chạy, không nút mới ở thanh trên, điện thoại không có đường vào, đủ 8 test trong check/check:ui: đạt');
