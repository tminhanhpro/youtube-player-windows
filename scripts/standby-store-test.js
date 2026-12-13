'use strict';
// U12.13b — Kho màn chờ (lõi): lưu / ghi đè theo tên / xoá / giới hạn / dữ liệu hỏng. Không cần Electron.
const assert = require('assert');
const { normClip } = require('../main/mixer');
const K = require('../main/standbykho');
const settingsreset = require('../main/settingsreset');

const mem = init => { const m = Object.assign({}, init); return { get: (k, d) => (m[k] === undefined ? d : JSON.parse(JSON.stringify(m[k]))), set: (k, v) => { m[k] = JSON.parse(JSON.stringify(v)); }, raw: m }; };
const tpl = t => ({ id: 'x', name: t, group: 'g', bg: { type: 'solid', color: '#102' }, scenes: [{ sec: 4, layers: [{ id: 'a', type: 'text', text: t, x: 50, y: 50, w: 80, h: 20 }] }] });
let t = 1000; const st = mem(); const k = K.create(st, { normClip, now: () => t++ });

assert.deepStrictEqual(k.list(), []);
const a = k.save('  Lễ   cưới  tối ', tpl('A')); assert.ok(a.ok && !a.replaced && a.name === 'Lễ cưới tối' && /^sk_[0-9a-f]{8}$/.test(a.id));
const b = k.save('Chào khách', tpl('B')); assert.ok(b.ok);
assert.deepStrictEqual(k.list().map(o => o.name), ['Chào khách', 'Lễ cưới tối'], 'mới nhất ở đầu');
assert.ok(k.list().every(o => o.tpl === undefined), 'list không kèm tpl');

// trùng tên (không phân biệt hoa/thường) -> ghi đè, giữ id, đưa lên đầu
const a2 = k.save('LỄ CƯỚI TỐI', tpl('A2')); assert.ok(a2.ok && a2.replaced && a2.id === a.id);
assert.strictEqual(k.list().length, 2); assert.strictEqual(k.list()[0].id, a.id);
assert.strictEqual(k.get(a.id).tpl.scenes[0].layers[0].text, 'A2');
assert.strictEqual(k.get('sk_00000000'), null);

// mẫu hỏng không vào kho; tên rỗng -> «Màn chờ»; tên dài bị cắt 40 ký tự
assert.deepStrictEqual(k.save('X', null), { ok: false, reason: 'INVALID' });
assert.deepStrictEqual(k.save('X', { scenes: [] }), { ok: false, reason: 'INVALID' });
assert.deepStrictEqual(k.save('X', { scenes: [{ pad: 'x'.repeat(210000) }] }), { ok: false, reason: 'INVALID' });
assert.strictEqual(k.save('   ', tpl('C')).name, 'Màn chờ');
assert.strictEqual(k.save('d'.repeat(80), tpl('D')).name.length, K.NAME_MAX);

// đầy 12 mục: tên mới bị từ chối, tên cũ vẫn ghi đè được
for (let i = k.list().length; i < K.MAX; i++) assert.ok(k.save('Mẫu ' + i, tpl('m' + i)).ok);
assert.strictEqual(k.list().length, K.MAX);
assert.deepStrictEqual(k.save('Tên mới hẳn', tpl('Z')), { ok: false, reason: 'FULL' });
assert.ok(k.save('chào khách', tpl('B2')).replaced);

// xoá
assert.strictEqual(k.remove('sk_00000000'), false);
assert.strictEqual(k.remove(b.id), true); assert.strictEqual(k.list().length, K.MAX - 1); assert.strictEqual(k.get(b.id), null);
assert.ok(k.save('Tên mới hẳn', tpl('Z')).ok, 'xoá rồi thì lưu được tên mới');

// dữ liệu hỏng trong store: bỏ mục lỗi, id trùng, quá MAX; không ném lỗi
const bad = mem({ standbyKho: [null, 5, { id: 'sk_aaaaaaaa', name: 'ok', tpl: tpl('o') }, { id: 'sk_aaaaaaaa', name: 'trùng', tpl: tpl('o') }, { id: 'xx', name: 'idLạ', tpl: tpl('o') }, { id: 'sk_bbbbbbbb', name: 'hỏng', tpl: { scenes: [] } }] });
assert.deepStrictEqual(K.create(bad, { normClip }).list().map(o => o.name), ['ok']);
assert.deepStrictEqual(K.create(mem({ standbyKho: 'không phải mảng' }), { normClip }).list(), []);
const many = mem({ standbyKho: Array.from({ length: 40 }, (_, i) => ({ id: 'sk_' + String(i).padStart(8, '0'), name: 'n' + i, tpl: tpl('n') })) });
assert.strictEqual(K.create(many, { normClip }).list().length, K.MAX);

// «Về mặc định» không bao giờ xoá kho này
assert.ok(settingsreset.KEPT.includes('standbyKho') && !settingsreset.KEYS.includes('standbyKho'));
console.log('standby-store-test: OK');

// ---------------- U12.13c: dịch vụ IPC (list/save/use/remove) + nối main
{
  const st2 = mem(); const kho = K.create(st2, { normClip }); const calls = []; let scr = 'LIVE';
  const svc = K.createService({ kho, resolveClip: d => (d && Array.isArray(d.scenes) && d.scenes.length ? normClip({ id: 'tpl:standby', kind: 'tpl', tpl: d, name: d.name }) : null), setStandby: o => calls.push(o), getScreen: () => scr });
  assert.deepStrictEqual(svc.list(), { ok: true, items: [], max: K.MAX });
  assert.deepStrictEqual(svc.save(null, 'x'), { ok: false, reason: 'INVALID' });
  const r1 = svc.save(tpl('Mẫu một'), ''); assert.ok(r1.ok && r1.name === 'Mẫu một', 'tên trống -> lấy tên mẫu');
  const r2 = svc.save(tpl('Mẫu hai'), 'Tiệc tối'); assert.ok(r2.ok && r2.name === 'Tiệc tối');
  assert.strictEqual(calls.length, 0, 'lưu vào kho KHÔNG đổi màn chờ đang đặt');
  assert.deepStrictEqual(svc.list().items.map(o => o.name), ['Tiệc tối', 'Mẫu một']);
  scr = 'STANDBY'; const u = svc.use(r1.id); assert.ok(u.ok && u.screen === 'STANDBY' && u.name === 'Mẫu một');
  assert.strictEqual(calls.length, 1); assert.strictEqual(calls[0].tpl.scenes[0].layers[0].text, 'Mẫu một');
  assert.deepStrictEqual(svc.use('sk_00000000'), { ok: false, reason: 'NOTFOUND' }); assert.deepStrictEqual(svc.use(5), { ok: false, reason: 'NOTFOUND' });
  const bad = K.createService({ kho, resolveClip: () => null, setStandby: () => { throw new Error('x'); } });
  assert.deepStrictEqual(bad.use(r2.id), { ok: false, reason: 'ERR' });
  assert.deepStrictEqual(svc.remove(r1.id), { ok: true }); assert.deepStrictEqual(svc.remove(r1.id), { ok: false, reason: 'NOTFOUND' });
  assert.strictEqual(calls.length, 1, 'xoá khỏi kho không đụng màn chờ đang đặt');
  const main = require('fs').readFileSync(require('path').join(__dirname, '..', 'main', 'main.js'), 'utf8');
  for (const k of ['tplKhoList', 'tplKhoSave', 'tplKhoUse', 'tplKhoRemove']) assert.ok(main.includes(k + ':'), 'main thiếu ' + k);
  assert.ok(/createService\(\{.*setStandby:\s*standbyTplSet/.test(main), 'dùng đúng standbyTplSet (cùng đường với «Đặt làm màn chờ»)');
  console.log('standby-store-test (13c IPC): OK');
}

// ---------------- U12.13c-b: câu báo của giao diện (renderer/tpl-kho.js, phần thuần)
{
  const U = require('../renderer/tpl-kho');
  assert.strictEqual(U.saveMsg({ ok: true, name: 'A', replaced: false }), 'Đã lưu "A" vào kho màn chờ.');
  assert.ok(/Đã cập nhật "A"/.test(U.saveMsg({ ok: true, name: 'A', replaced: true })));
  assert.strictEqual(U.saveMsg({ ok: false, reason: 'FULL' }), U.MSG.FULL); assert.strictEqual(U.saveMsg({ ok: false, reason: 'INVALID' }), U.MSG.INVALID);
  assert.strictEqual(U.saveMsg(null), U.MSG.ERR); assert.strictEqual(U.saveMsg({ ok: false, reason: 'LẠ' }), U.MSG.ERR);
  assert.ok(/đã đổi ngay/.test(U.useMsg({ ok: true, name: 'A', screen: 'STANDBY' }))); assert.ok(/Bấm nút Màn chờ/.test(U.useMsg({ ok: true, name: 'A', screen: 'LIVE' })));
  assert.strictEqual(U.useMsg({ ok: false, reason: 'NOTFOUND' }), U.MSG.NOTFOUND);
  console.log('standby-store-test (13c-b câu báo): OK');
}
