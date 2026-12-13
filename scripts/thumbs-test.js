'use strict';
// GĐ14.4 — ảnh thu nhỏ clip (phần lưu trữ, không cần Electron): chỉ nhận JPEG thật, id an toàn, giới hạn kích thước, ghi nguyên tử, dọn ảnh mồ côi.
const assert = require('assert'), fs = require('fs'), os = require('os'), path = require('path');
const { Thumbs, LIB_ID_OK } = require('../main/thumbs');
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
// U10.2c-2 — ảnh thu nhỏ mục thư viện: thư mục riêng, id `m…` (id clip `k…` bị từ chối và ngược lại), dọn theo kho
const ldir = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'libthumbs-')), 'libthumbs'), lt = new Thumbs(ldir, LIB_ID_OK);
assert.equal(lt.save('mAAAAA11', url(jpeg)), true); assert.equal(lt.has('mAAAAA11'), true); assert.ok(fs.existsSync(path.join(ldir, 'mAAAAA11.jpg')));
for (const bad of ['kAAAAA11', '../mAAAAA11', 'mAAAAA11/..', 'm', '', null, 7, {}, ['mAAAAA11']]) assert.equal(lt.save(bad, url(jpeg)), false, 'kho thư viện không nhận id: ' + JSON.stringify(bad));
assert.equal(th.save('mAAAAA11', url(jpeg)), false, 'ảnh clip không nhận id mục thư viện'); assert.equal(lt.file(['mAAAAA11']), null, 'id dạng mảng không lọt qua String()');
assert.equal(lt.save('mBBBBB22', url(Buffer.from('<script>'))), false, 'vẫn chỉ nhận JPEG thật'); lt.save('mCCCCC33', url(jpeg)); fs.writeFileSync(path.join(ldir, 'kXXXXX11.jpg'), 'x');
assert.deepEqual(lt.ids().sort(), ['mAAAAA11', 'mCCCCC33'], 'ids() chỉ liệt kê id mục thư viện');
assert.equal(lt.prune(new Set(['mAAAAA11'])), 2, 'dọn mục bị bỏ khỏi kho + file lạ'); assert.deepEqual(lt.ids(), ['mAAAAA11']);
assert.equal(new Thumbs(ldir).file('mAAAAA11'), null, 'không truyền biểu thức thì vẫn là id clip (không đổi hành vi cũ)');
console.log('14.4 thumbs (chỉ JPEG thật, id an toàn, giới hạn kích thước, ghi nguyên tử, dọn ảnh mồ côi) + U10.2c-2 (kho ảnh thư viện id m…): đạt');
