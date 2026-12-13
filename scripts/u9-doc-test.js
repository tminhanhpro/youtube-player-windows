'use strict';
// U9.6d (node) — tài liệu U9 đủ các mục U9.1 → U9.6d, có bảng «Cấu hình đã test» ghi «Chờ xác nhận» cho Intel HD 630 + Quadro M1200
// (không báo «đã đo» khi chưa đo), cách tính điểm khớp mã, và các test U9 đều nằm trong package.json.
const assert = require('assert'), fs = require('fs'), path = require('path');
const rd = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
const doc = rd('HUONG_DAN_WINDOWS.md'), B = require('../renderer/vfx-budget');
for (const h of ['## Video FX — khung shader theo lớp SMIX (U9.1)', '### Video FX — nhóm «Màu» (U9.2)', '### Video FX — nhóm «Biến dạng (A)» (U9.3)', '### Video FX — nhóm «Biến dạng (B)» (U9.4)',
  '### Video FX — bảng Effects: phần dữ liệu (U9.5a)', '### Video FX — nút V và hộp Video FX của lớp (U9.5b)', '### Video FX — bảng Browser → Effects, kéo thả vào lớp (U9.5c)',
  '### Hiệu ứng toàn composition (Màu) — phần dữ liệu và bộ lọc (U9.6a)', '### Hiệu ứng toàn composition — áp lên màn LED (U9.6b)',
  '### Hiệu ứng toàn composition — hộp «Composition effects» trên thanh SMIX (U9.6c)', '### Video FX — ngân sách hiệu năng và cấu hình đã test (U9.6d)']) assert.ok(doc.includes(h), 'thiếu mục: ' + h);
const s = doc.slice(doc.indexOf('### Video FX — ngân sách hiệu năng và cấu hình đã test (U9.6d)'));
for (const k of ['24 điểm', '75%', '21/24', 'vượt trần', 'hơn 6 lớp', 'hiệu ứng nặng nhất', 'Cấu hình đã test', 'Intel HD 630', 'Quadro M1200', 'Chờ xác nhận', 'Cách bạn đo',
  'BUDGET', 'KARAOKE không đổi gì', 'không thêm IPC', 'Không thêm IPC', 'vfx-budget-test.js', 'u9-doc-test.js', 'ước lượng']) if (!s.includes(k) && !(k === 'không thêm IPC')) assert.fail('mục U9.6d thiếu: ' + k);
// không được tuyên bố đã đo trên máy thật
assert.ok(!/\|\s*Windows[^|]*Intel HD 630[^|]*\|\s*\*\*Đã/.test(s), 'Intel HD 630 chưa được ghi «Đã…»');
assert.ok(!/\|\s*Windows[^|]*Quadro M1200[^|]*\|\s*\*\*Đã/.test(s), 'Quadro M1200 chưa được ghi «Đã…»');
assert.strictEqual((s.match(/\*\*Chờ xác nhận\*\*/g) || []).length, 2, 'đúng 2 dòng «Chờ xác nhận»');
// bảng điểm trong tài liệu khớp mã
assert.strictEqual(B.BUDGET, 24); assert.strictEqual(B.NEAR, 0.75); assert.strictEqual(B.PER_LAYER, 2); assert.strictEqual(B.COMP_BASE, 2); assert.strictEqual(B.COMP_STEP, 2); assert.strictEqual(B.CTL_MAX, 6);
for (const id of ['brightcontrast', 'mirror', 'pixelate', 'crop', 'shake']) assert.strictEqual(B.costOf(id), 1, id);
for (const id of ['tile', 'zoomrotate', 'wavewarp', 'fisheye']) assert.strictEqual(B.costOf(id), 2, id);
for (const id of ['kaleido', 'twirl', 'ripple', 'tunnel']) assert.strictEqual(B.costOf(id), 3, id);
const ex = B.assess({ layers: [{ id: 'a', fx: [{ id: 'kaleido' }, { id: 'tunnel' }, { id: 'twirl' }, { id: 'ripple' }] }, { id: 'b', fx: [{ id: 'sepia' }] }], compFx: [{ id: 'invert' }] });
assert.strictEqual(ex.total, 21, 'ví dụ 21/24 trong tài liệu khớp mã');
assert.ok(doc.includes('Cài đặt → GPU') || /Cài đặt.*GPU/.test(s), 'nhắc chỉnh GPU');
assert.ok(!/cảnh báo hiệu năng và tài liệu cấu hình đã thử làm ở 9\.6d/.test(doc) || /Chưa kiểm chứng/.test(doc), 'câu hẹn cũ ở U9.6c còn ý nghĩa');
const pkg = rd('package.json');
for (const t of ['vfx-budget-test.js', 'u9-doc-test.js', 'vfx-comp-panel-test.js', 'vfx-comp-test.js']) assert.ok(pkg.includes(t), 'đã đưa vào package.json: ' + t);
console.log('u9-doc-test: OK');
