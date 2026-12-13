'use strict';
// U12.13d (node) — tài liệu Template (font 58 họ, bộ lọc nhóm, Kho màn chờ) đủ ý; số liệu khớp dữ liệu thật; không còn câu cũ «8 font nhúng sẵn».
const assert = require('assert'), fs = require('fs'), path = require('path');
const root = path.join(__dirname, '..');
const doc = fs.readFileSync(path.join(root, 'HUONG_DAN_WINDOWS.md'), 'utf8');
assert.ok(!/dùng 8 font nhúng sẵn/.test(doc), 'còn câu cũ «8 font nhúng sẵn»');
assert.ok(!/đủ cả 8 font/.test(doc), 'còn câu cũ «đủ cả 8 font»');
const sec = doc.slice(doc.indexOf('## U12.13 — Bộ lọc mẫu + Kho màn chờ (tổng kết)'));
assert.ok(sec.length > 100, 'thiếu mục tổng kết U12.13');
for (const k of ['163 mẫu', '19 nhóm', 'standbyKho', 'standbykho.js', 'tplKhoList', 'tplKhoSave', 'tplKhoUse', 'tplKhoRemove', 'tpl-kho.js', 'u12-doc-test', 'standby-kho-ui-test', 'Chưa kiểm chứng', 'U12.2b']) assert.ok(sec.includes(k), 'tổng kết thiếu: ' + k);
const tpl = doc.slice(doc.indexOf('## Soạn mẫu Template (cửa sổ riêng)'));
for (const k of ['Kho màn chờ', 'tối đa **12**', 'Lưu vào kho', 'Về mặc định', 'chưa đi cùng file dự án', 'không đổi', 'Tầng 2', 'KARAOKE']) assert.ok(tpl.includes(k), 'mục Soạn mẫu thiếu: ' + k);
const fontSec = doc.slice(doc.indexOf('## Font cho Template'), doc.indexOf('## Mẫu Template có sẵn'));
for (const k of ['58 họ', 'Chữ viết tay (12)', 'Có chân sang trọng (16)', 'Không chân (19)', 'Trang trí (11)', 'Nạp font từ máy']) assert.ok(fontSec.includes(k), 'mục Font thiếu: ' + k);
// số liệu khớp dữ liệu thật
const idx = JSON.parse(fs.readFileSync(path.join(root, 'renderer', 'templates', 'index.json'), 'utf8'));
assert.strictEqual((Array.isArray(idx) ? idx : idx.files || idx.templates).length, 163, 'số mẫu có sẵn đổi: sửa tài liệu');
const { Templates } = require('../main/templates'); const T = new Templates({ get: (k, d) => d, set() {} });
assert.strictEqual(new Set(T.list().builtin.map(t => t.group)).size, 19, 'số nhóm mẫu đổi: sửa tài liệu');
assert.strictEqual(require('../main/templates').FONTS.length, 58, 'số họ font đổi: sửa tài liệu');
const pkg = fs.readFileSync(path.join(root, 'package.json'), 'utf8');
for (const t of ['standby-store-test.js', 'u12-doc-test.js', 'tpl-filter-test.js', 'standby-kho-ui-test.js', 'tpl-filter-ui-test.js']) assert.ok(pkg.includes(t), t + ' chưa vào package.json');
assert.ok(fs.existsSync(path.join(root, 'docs', 'nghiem-thu', 'u12.13c-kho-man-cho.jpg')) && fs.existsSync(path.join(root, 'docs', 'nghiem-thu', 'u12.13a-loc-nhom.jpg')), 'thiếu ảnh nghiệm thu');
console.log('u12-doc-test: OK');
