'use strict';
// GĐ14.4 — ảnh thu nhỏ clip (phần lưu trữ, không cần Electron): chỉ nhận JPEG thật, id an toàn, giới hạn kích thước, ghi nguyên tử, dọn ảnh mồ côi.
const assert = require('assert'), fs = require('fs'), os = require('os'), path = require('path');
const { Thumbs } = require('../main/thumbs');
const dir = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'thumbs-')), 'thumbs');   // thư mục chưa tồn tại: tự tạo
const th = new Thumbs(dir);
const jpeg = Buffer.concat([Buffer.from([0xFF, 0xD8, 0xFF, 0xE0]), Buffer.alloc(500, 7)]);
const url = b => 'data:image/jpeg;base64,' + b.toString('base64');

assert.equal(th.has('kAAAAA11'), false); assert.deepEqual(th.ids(), []); assert.equal(th.prune(new Set()), 0, 'chưa có thư mục: không lỗi');
assert.equal(th.save('kAAAAA11', url(jpeg)), true); assert.equal(th.has('kAAAAA11'), true);
assert.ok(fs.readFileSync(path.join(dir, 'kAAAAA11.jpg')).equals(jpeg), 'ghi đúng nội dung'); assert.ok(!fs.readdirSync(dir).some(n => n.endsWith('.tmp')), 'không để lại file tạm');
assert.equal(th.save('kAAAAA11', url(Buffer.concat([jpeg, Buffer.from([1])]))), true, 'ghi đè được'); assert.equal(fs.statSync(path.join(dir, 'kAAAAA11.jpg')).size, jpeg.length + 1);
// id lạ (đi ra ngoài thư mục, sai dạng) không ghi gì
for (const bad of ['../x', 'k/../../a', 'kAAAAA11/..', '', null, undefined, 5, 'sAAAAA11', 'k', 'kAAAAA11.jpg']) assert.equal(th.save(bad, url(jpeg)), false, 'id lạ: ' + bad);
assert.deepEqual(th.ids(), ['kAAAAA11'], 'không có file nào ngoài ý muốn');
// nội dung lạ
assert.equal(th.save('kBBBBB22', url(Buffer.from('<script>alert(1)</script>'))), false, 'không phải JPEG (sai đầu file)');
assert.equal(th.save('kBBBBB22', 'data:image/png;base64,' + jpeg.toString('base64')), false, 'sai kiểu dữ liệu');
assert.equal(th.save('kBBBBB22', 'data:image/jpeg;base64,@@@'), false); assert.equal(th.save('kBBBBB22', jpeg.toString('base64')), false); assert.equal(th.save('kBBBBB22', {}), false);
assert.equal(th.save('kBBBBB22', url(Buffer.concat([Buffer.from([0xFF, 0xD8, 0xFF]), Buffer.alloc(200 * 1024)]))), false, 'quá lớn');
assert.equal(th.save('kBBBBB22', 'data:image/jpeg;base64,' + 'A'.repeat(300000)), false, 'chuỗi quá dài bị chặn trước khi giải mã');
assert.equal(th.has('kBBBBB22'), false);
// dọn mồ côi
th.save('kCCCCC33', url(jpeg)); th.save('kDDDDD44', url(jpeg)); fs.writeFileSync(path.join(dir, 'kEEEEE55.jpg.tmp'), 'x'); fs.writeFileSync(path.join(dir, 'rac.txt'), 'x');
assert.equal(th.prune(new Set(['kAAAAA11', 'kCCCCC33'])), 3, 'xoá kDDDDD44, file tạm, file lạ'); assert.deepEqual(th.ids().sort(), ['kAAAAA11', 'kCCCCC33']);
assert.equal(th.prune(['kAAAAA11']), 1); assert.deepEqual(th.ids(), ['kAAAAA11']); assert.equal(th.prune(new Set()), 1); assert.deepEqual(th.ids(), []);
console.log('14.4 thumbs (chỉ JPEG thật, id an toàn, giới hạn kích thước, ghi nguyên tử, dọn ảnh mồ côi): đạt');
