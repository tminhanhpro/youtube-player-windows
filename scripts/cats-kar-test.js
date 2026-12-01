'use strict';
// 12.9 — trường `kar` của thể loại ('on' | 'off' | không có): đọc/lưu/toJson không làm rơi, dữ liệu cũ vẫn đọc y như trước, sửa/di chuyển qua API không mất. Không cần mạng.
const assert = require('assert');
const fs = require('fs'), os = require('os'), path = require('path');
const { Store, Settings } = require('../main/store');
const { Controller } = require('../main/controller');
const { KaraokeServer } = require('../main/server');
const { Cats } = require('../main/data');

const fresh = () => new Store(fs.mkdtempSync(path.join(os.tmpdir(), 'ytp-kar-')));

// 1) dữ liệu cũ (cats2 chỉ có name/q/custom): đọc ra y như trước, KHÔNG tự sinh trường kar; toJson cũng không có khóa kar
let st = fresh();
const oldData = [{ name: 'Bolero', q: 'nhạc bolero', custom: false }, { name: 'Rap Việt', q: 'rap viet', custom: true }];
st.set('cats2', oldData);
let list = Cats.load(st);
assert.deepStrictEqual(list, oldData); assert.ok(list.every(c => !('kar' in c)));
assert.deepStrictEqual(Cats.toJson(list), [{ index: 0, name: 'Bolero', q: 'nhạc bolero', custom: false }, { index: 1, name: 'Rap Việt', q: 'rap viet', custom: true }]);

// 2) có kar 'on'/'off': lưu rồi đọc lại còn nguyên, toJson trả ra; giá trị lạ bị bỏ (không làm hỏng mục)
st = fresh();
Cats.save(st, [
  { name: 'A', q: 'a', custom: true, kar: 'on' }, { name: 'B', q: 'b', custom: false, kar: 'off' }, { name: 'C', q: 'c', custom: true },
  { name: 'D', q: 'd', custom: true, kar: 'ON' }, { name: 'E', q: 'e', custom: true, kar: true }, { name: 'F', q: 'f', custom: true, kar: null }, { name: 'G', q: 'g', custom: true, kar: 'bat' }]);
list = Cats.load(st);
assert.deepStrictEqual(list.map(c => c.kar), ['on', 'off', undefined, undefined, undefined, undefined, undefined]);
assert.deepStrictEqual(list.map(c => c.name), ['A', 'B', 'C', 'D', 'E', 'F', 'G'], 'giá trị kar lạ không làm mất mục');
assert.ok(!('kar' in list[2]) && !('kar' in list[3]), 'không có/giá trị lạ: không có khóa kar');
assert.deepStrictEqual(Cats.toJson(list).map(c => c.kar), ['on', 'off', undefined, undefined, undefined, undefined, undefined]);
assert.deepStrictEqual(Cats.toJson(list)[0], { index: 0, name: 'A', q: 'a', custom: true, kar: 'on' });
assert.strictEqual(Cats.normKar('on'), 'on'); assert.strictEqual(Cats.normKar('off'), 'off'); assert.strictEqual(Cats.normKar('x'), undefined);

// 3) nối thể loại gợi ý không làm rơi kar của mục sẵn có, và giữ kar của mục gợi ý
const have = [{ name: 'Nền LED', q: 'led', custom: true, kar: 'off' }];
let r = Cats.withSuggested(have, [{ name: 'X', q: 'x', custom: false, kar: 'on' }, { name: 'Y', q: 'y', custom: false }]);
assert.deepStrictEqual(r.list, [{ name: 'Nền LED', q: 'led', custom: true, kar: 'off' }, { name: 'X', q: 'x', custom: false, kar: 'on' }, { name: 'Y', q: 'y', custom: false }]);
r = Cats.withSuggested(Cats.load((() => { const s = fresh(); Cats.save(s, [{ name: 'Z', q: 'z', custom: true, kar: 'on' }]); return s; })()));
assert.strictEqual(r.list[0].kar, 'on'); assert.strictEqual(r.added, 15);

// 4) qua API điện thoại: GET có kar; sửa tên/từ khoá, di chuyển, thêm mục khác, xoá mục khác đều không làm rơi kar
(async () => {
  const store = fresh(), settings = new Settings(store); settings.seedAutoplay = false;
  Cats.save(store, [{ name: 'Nền LED', q: 'visual led', custom: true, kar: 'off' }, { name: 'Hot', q: 'nhạc hot', custom: true, kar: 'on' }, { name: 'Trơn', q: 'tron', custom: true }]);
  const ctl = new Controller(settings, store, path.join(__dirname, '..', 'main', 'seed.json'));
  const srv = new KaraokeServer({ ctl, settings, store, webDir: path.join(__dirname, '..', 'web'), uiDir: path.join(__dirname, '..', 'renderer') });
  const port = await srv.listen(); ctl.start();
  const call = async (m, p, b) => { const x = await fetch('http://127.0.0.1:' + port + p, { method: m, headers: { 'content-type': 'application/json' }, body: b === undefined ? undefined : JSON.stringify(b) }); return { s: x.status, b: await x.json() }; };
  const kars = x => x.b.cats.map(c => c.kar);

  let x = await call('GET', '/api/cats'); assert.deepStrictEqual(kars(x), ['off', 'on', undefined]);
  x = await call('POST', '/api/cats/update', { index: 0, oldName: 'Nền LED', name: 'Nền LED mới', q: 'visual led 2' });
  assert.strictEqual(x.s, 200); assert.deepStrictEqual(kars(x), ['off', 'on', undefined], 'sửa tên + từ khoá: kar còn nguyên'); assert.strictEqual(x.b.cats[0].name, 'Nền LED mới');
  x = await call('POST', '/api/cats/update', { index: 2, oldName: 'Trơn', name: 'Trơn 2', q: 'tron 2' }); assert.deepStrictEqual(kars(x), ['off', 'on', undefined], 'mục không có kar vẫn không có');
  x = await call('POST', '/api/cats/move', { index: 1, oldName: 'Hot', to: 0 }); assert.deepStrictEqual(x.b.cats.map(c => c.name), ['Hot', 'Nền LED mới', 'Trơn 2']); assert.deepStrictEqual(kars(x), ['on', 'off', undefined], 'di chuyển: kar đi theo mục');
  x = await call('POST', '/api/cats/add', { name: 'Mới', q: 'moi' }); assert.strictEqual(x.b.cats.length, 4); assert.strictEqual(x.b.cats[3].kar, undefined, 'mục tự thêm không có kar');
  x = await call('POST', '/api/cats/delete', { index: 2, oldName: 'Trơn 2' }); assert.deepStrictEqual(kars(x), ['on', 'off', undefined], 'xoá mục khác: kar các mục còn lại nguyên');
  x = await call('POST', '/api/cats/reset', {}); assert.deepStrictEqual(Cats.load(store).slice(-3).map(c => c.kar), ['on', 'off', undefined].slice(0, 3), 'khôi phục mặc định chỉ thêm mục còn thiếu, mục cũ giữ kar');
  assert.strictEqual(Cats.load(store).find(c => c.name === 'Hot').kar, 'on'); assert.strictEqual(Cats.load(store).find(c => c.name === 'Nền LED mới').kar, 'off');

  console.log('12.9 trường kar của thể loại (dữ liệu cũ y nguyên, đọc/lưu/toJson, giá trị lạ bị bỏ, sửa/di chuyển/xoá/khôi phục không làm rơi): đạt');
  process.exit(0);
})().catch(e => { console.error(e); process.exit(1); });
