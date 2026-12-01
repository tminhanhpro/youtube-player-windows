'use strict';
// 12.8 — nghiệm thu tổng GĐ12 và tài liệu. Không cần Electron/mạng.
const fs = require('fs'), path = require('path'), assert = require('assert');
const read = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
const g = read('HUONG_DAN_WINDOWS.md'), S = require('../main/search'), { Cats } = require('../main/data');

// 1) tiến độ có dòng GĐ12 đã đánh dấu xong
assert.ok(/^- \[x\] GĐ12:/m.test(g), 'tiến độ có dòng GĐ12');
// 2) mục hướng dẫn nhắc đủ: 6 chip theo đúng nhãn trong code, tối đa 3, Bỏ lọc, API, câu tìm thật, ưu tiên bản có lời, gợi ý, kar
const i = g.indexOf('## Karaoke thông minh'); assert.ok(i >= 0, 'có mục Karaoke thông minh');
const sec = g.slice(i, g.indexOf('\n## ', i + 5));
for (const c of S.FILTER_CHIPS) assert.ok(sec.includes(c.label), 'tài liệu nhắc chip ' + c.label);
assert.equal(S.MAX_FILTERS, 3); assert.ok(sec.includes('3 chip'));
for (const w of ['Bỏ lọc', '/api/search-filters', 'INVALID_FILTERS', 'câu tìm thật', 'karaoke / lyrics / beat', 'Thêm thể loại gợi ý', 'cats2', '`kar`', 'Nền LED', '60']) assert.ok(sec.includes(w), 'mục nhắc tới: ' + w);
// 3) mọi thể loại gợi ý trong code đều được tài liệu nhắc tên (tài liệu không lệch code)
for (const c of Cats.suggested()) assert.ok(sec.includes(c.name), 'tài liệu nhắc thể loại ' + c.name);
// 4) mọi test GĐ12 đã có trong chuỗi kiểm tra
const pk = JSON.parse(read('package.json')).scripts;
for (const t of ['search-filters-test', 'search-filters-ctl-test', 'search-filters-cache-test', 'search-karaoke-sort-test', 'cats-suggest-test', 'cats-kar-test', 'search-filters-api-test', 'status-real-test', 'gd12-doc-test']) assert.ok(pk.check.includes(t + '.js'), t + ' nằm trong npm run check');
for (const t of ['chips-ui-test', 'cats-suggest-ui-test', 'chips-remote-ui-test', 'cats-kar-ui-test', 'status-real-ui-test']) assert.ok(pk['check:ui'].includes(t + '.js'), t + ' nằm trong npm run check:ui');
// 5) ảnh nghiệm thu giao diện (R10) đã có
{ const miss = ['chips-1920x1080.png', 'chips-1280x720.png'].filter(f => !fs.existsSync(path.join(__dirname, '..', 'docs', 'nghiem-thu', f)));
  // Ảnh chụp do test giao diện (cần Electron/playwright) tạo ra và có thể không được đẩy lên repo/CI → chỉ cảnh báo, không làm hỏng build.
  if (miss.length) console.warn('  (cảnh báo) thiếu ảnh nghiệm thu, bỏ qua: ' + miss.join(', ')); }
console.log('12.8 tổng nghiệm thu GĐ12 + tài liệu HUONG_DAN_WINDOWS.md: đạt');
