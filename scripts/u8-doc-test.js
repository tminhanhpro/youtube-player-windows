'use strict';
// U8.6 (node) — tài liệu mục «Cài đặt nguồn của clip» đủ các phần U8.1 → U8.6 và không còn câu hẹn cũ «U8.6 sẽ…».
const assert = require('assert'), fs = require('fs'), path = require('path');
const doc = fs.readFileSync(path.join(__dirname, '..', 'HUONG_DAN_WINDOWS.md'), 'utf8');
for (const h of ['## Cài đặt nguồn của clip — nền dữ liệu và khung kết xuất (U8.1)', '## Hộp «⚙ Cài đặt nguồn» — tab Chung (U8.2)', '## Hộp «⚙ Cài đặt nguồn» — tab Màu sắc (U8.3)',
  '## Hộp «⚙ Cài đặt nguồn» — tab Vị trí & cắt (U8.4)', '## Hộp «⚙ Cài đặt nguồn» — tab Tách phông (U8.5)', '## Cài đặt nguồn của clip — áp trên Program / SMIX và lưu dự án (U8.6)']) assert.ok(doc.includes(h), 'thiếu mục: ' + h);
const u86 = doc.slice(doc.indexOf('## Cài đặt nguồn của clip — áp trên Program / SMIX'));
for (const k of ['ngay tại chỗ', 'không chạy lại từ đầu', 'Lớp SMIX', 'Preview', 'Lặp lại', '250 ms', 'Lưu dự án', 'Đóng gói', 'giống hệt', 'cũ', 'KARAOKE không đổi',
  'restyle', 'clipfx-project-test', 'clipfx-live-ui-test', 'u8-doc-test', 'Chưa thử trên Windows thật']) assert.ok(u86.includes(k), 'mục U8.6 thiếu: ' + k);
assert.ok(!/U8\.6 sẽ áp/.test(doc), 'không còn câu «U8.6 sẽ áp…»');
assert.ok(!/không bị đổi giữa chừng\*\*; bản đang chiếu/.test(doc), 'không còn câu «Program không bị đổi giữa chừng»');
assert.ok(!/việc của U8\.6/.test(doc), 'không còn câu «việc của U8.6»');
const pkg = fs.readFileSync(path.join(__dirname, '..', 'package.json'), 'utf8');
for (const t of ['u8-doc-test.js', 'clipfx-project-test.js', 'clipfx-live-ui-test.js']) assert.ok(pkg.includes(t), 'đã đưa vào package.json: ' + t);
console.log('u8-doc-test: OK');
