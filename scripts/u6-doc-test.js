'use strict';
// U6.7 (node) — tài liệu mục «Mapping từng Layer» đủ các phần của U6.1 → U6.7 và không còn câu hẹn cũ.
const assert = require('assert'), fs = require('fs'), path = require('path');
const doc = fs.readFileSync(path.join(__dirname, '..', 'HUONG_DAN_WINDOWS.md'), 'utf8');
for (const h of ['phần dữ liệu và toán (U6.1', 'bộ vẽ ở cửa sổ Output (U6.2', 'hộp Mapping, tab «Vị trí · Kích thước» (U6.3', 'tab «Cắt mép · Bo góc» (U6.4', 'tab «Viền màu» và «Input Mapping» (U6.5', 'kéo trực tiếp trên Preview, Hoàn tác / Làm lại (U6.6', 'ba cửa mở hộp và lưu trong dự án (U6.7']) {
  assert.ok(doc.includes('### Mapping từng Layer — ' + h), 'thiếu mục tài liệu: ' + h);
}
const u67 = doc.slice(doc.indexOf('### Mapping từng Layer — ba cửa mở hộp'));
for (const k of ['Mapping layer này', '▭ Mapping', 'Cài đặt → Mapping', 'Mở hộp thoại Mapping', 'Bỏ Mapping', 'Về mặc định', 'Đóng gói', 'giống hệt', 'layermap-project-test', 'u6-doc-test', 'Chưa thử trên Windows thật']) assert.ok(u67.includes(k), 'mục U6.7 thiếu: ' + k);
assert.ok(!/hộp Mapping đầy đủ làm ở U6\./.test(doc), 'không còn câu «hộp Mapping đầy đủ làm ở U6»');
assert.ok(!/Chưa lưu vào dự án \(làm ở U6\.7\)/.test(doc), 'không còn câu «chưa lưu vào dự án»');
assert.ok(fs.readFileSync(path.join(__dirname, '..', 'package.json'), 'utf8').includes('u6-doc-test.js'), 'đã đưa vào package.json');
console.log('u6-doc-test: OK');
