'use strict';
// U9.1 (node) — KHUNG Video FX theo lớp SMIX (renderer/vfx.js phần thuần + main/kmix.js `layer.fx` + nối dây kmixlayers/tv.html/fpsmeter):
//  - normList: hình dạng hợp lệ, ≤ 4 mục, `on:false` chỉ ghi khi tắt, `p` ≤ 8 khoá số hữu hạn; rác -> [] (R4)
//  - sổ đăng ký: trùng id / def hỏng bị từ chối; resolveParams kẹp min..max, thiếu = mặc định; plan chỉ lấy mục BẬT + ĐÃ đăng ký, tối đa 4
//  - shader: fragSource chứa thân hiệu ứng, mọi uniform khung; VERT lật hàng đúng cho lượt cuối
//  - dữ liệu kmix: lớp mới không có `fx` (R2); layerSet({fx}) chuẩn hoá/xoá/INVALID/LOCKED; nhân bản mang theo; dữ liệu cũ/hỏng vẫn mở; kế hoạch vẽ chỉ thêm `fx` khi có
//  - nối dây: tv.html nạp vfx.js, kmixlayers gọi syncFx / detach, videos() đưa vật đo, package.json có test
const assert = require('assert'), fs = require('fs'), path = require('path');
const V = require('../renderer/vfx');
const K = require('../main/kmix'), { Kmix } = K;
const read = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
const J = x => JSON.parse(JSON.stringify(x));

// ---------------------------------------------------------------- normList
assert.deepEqual(V.normList(undefined), []); assert.deepEqual(V.normList(null), []); assert.deepEqual(V.normList('x'), []); assert.deepEqual(V.normList({}), []); assert.deepEqual(V.normList([]), []);
assert.deepEqual(V.normList([{ id: 'sepia' }]), [{ id: 'sepia' }], 'mục tối thiểu chỉ có id');
assert.deepEqual(V.normList([{ id: 'sepia', on: true }]), [{ id: 'sepia' }], 'on:true là mặc định -> không ghi');
assert.deepEqual(V.normList([{ id: 'sepia', on: false }]), [{ id: 'sepia', on: false }], 'on:false được giữ');
assert.deepEqual(V.normList([{ id: 'sepia', on: 0 }, { id: 'a', on: 'no' }]), [{ id: 'sepia' }, { id: 'a' }], 'on lạ -> bật');
for (const bad of [null, 1, 'x', [], {}, { id: 5 }, { id: '' }, { id: 'Sepia' }, { id: '1abc' }, { id: 'a b' }, { id: 'a'.repeat(33) }, { id: '__proto__' }, { id: 'a/b' }]) assert.deepEqual(V.normList([bad]), [], 'mục hỏng bị bỏ: ' + JSON.stringify(bad));
assert.equal(V.normList(Array.from({ length: 9 }, (_, i) => ({ id: 'e' + i }))).length, 4, 'tối đa 4 mục (lấy 4 đầu)');
assert.deepEqual(V.normList(Array.from({ length: 9 }, (_, i) => ({ id: 'e' + i }))).map(e => e.id), ['e0', 'e1', 'e2', 'e3']);
assert.deepEqual(V.normList([null, { id: 'ok' }, 7]), [{ id: 'ok' }], 'mục hỏng giữa danh sách không làm hỏng cả danh sách');
{
  const r = V.normList([{ id: 'x', p: { amount: 0.5, bad: 'abc', nan: NaN, inf: Infinity, 'Bad Key': 1, big: 1e9, neg: -1e9 } }])[0];
  assert.deepEqual(Object.keys(r.p).sort(), ['amount', 'big', 'neg'], 'chỉ giữ khoá hợp lệ + số hữu hạn');
  assert.equal(r.p.big, 1e6, 'số quá lớn bị kẹp'); assert.equal(r.p.neg, -1e6);
  const many = {}; for (let i = 0; i < 20; i++) many['k' + i] = i;
  assert.equal(Object.keys(V.normList([{ id: 'x', p: many }])[0].p).length, 8, 'tối đa 8 tham số');
  assert.ok(!('p' in V.normList([{ id: 'x', p: {} }])[0]) && !('p' in V.normList([{ id: 'x', p: { a: 'z' } }])[0]) && !('p' in V.normList([{ id: 'x', p: [1, 2] }])[0]), 'p rỗng/lạ -> không ghi');
}
{ const src = [{ id: 'x', p: { a: 1 } }]; const out = V.normList(src); out[0].p.a = 9; assert.equal(src[0].p.a, 1, 'không đổi dữ liệu đầu vào'); }
assert.equal(V.signature([{ id: 'x', p: { a: 1 } }]), V.signature([{ id: 'x', p: { a: 1 }, junk: 1 }]), 'signature bỏ qua trường thừa');
assert.notEqual(V.signature([{ id: 'x' }]), V.signature([{ id: 'x', on: false }]));
assert.notEqual(V.signature([{ id: 'x', p: { a: 1 } }]), V.signature([{ id: 'x', p: { a: 2 } }]));
assert.notEqual(V.signature([{ id: 'x' }, { id: 'y' }]), V.signature([{ id: 'y' }, { id: 'x' }]), 'thứ tự có nghĩa');

// ---------------------------------------------------------------- sổ đăng ký
const DEF = { id: 'tstgain', name: 'Test gain', group: 'color', params: [{ key: 'amount', label: 'Mức', min: 0, max: 2, def: 1 }, { key: 'shift', label: 'Lệch', min: -1, max: 1, def: 0 }], glsl: 'vec4 c = texture(uTex, uv); return vec4(c.rgb * uP[0] + uP[1], c.a);' };
assert.deepEqual(V.list(), [], 'U9.1 chưa đăng ký hiệu ứng nào (các hiệu ứng thật ở U9.2–U9.4)');
assert.equal(V.register(DEF), true); assert.equal(V.register(DEF), false, 'trùng id bị từ chối');
for (const bad of [null, 5, {}, { id: 'x' }, { id: 'X', glsl: 'return vec4(1.0);' }, { id: 'x', glsl: '  ' }, { id: 'x', glsl: 'a'.repeat(4001) },
  { id: 'x', glsl: 'return vec4(1.0);', params: 'no' }, { id: 'x', glsl: 'return vec4(1.0);', params: Array.from({ length: 9 }, (_, i) => ({ key: 'k' + i, min: 0, max: 1, def: 0 })) },
  { id: 'x', glsl: 'return vec4(1.0);', params: [{ key: 'a', min: 1, max: 0, def: 0 }] }, { id: 'x', glsl: 'return vec4(1.0);', params: [{ key: 'a', min: 0, max: 1, def: 2 }] },
  { id: 'x', glsl: 'return vec4(1.0);', params: [{ key: 'a', min: 0, max: 1, def: 0 }, { key: 'a', min: 0, max: 1, def: 0 }] }, { id: 'x', glsl: 'return vec4(1.0);', params: [{ key: 'Bad Key', min: 0, max: 1, def: 0 }] }]) assert.equal(V.register(bad), false, 'def hỏng bị từ chối: ' + JSON.stringify(bad).slice(0, 60));
const d = V.get('tstgain'); assert.ok(d && Object.isFrozen(d) && Object.isFrozen(d.params), 'def đã đăng ký đóng băng (không ai sửa được)');
assert.equal(V.get('khong-co'), null); assert.equal(V.list().length, 1);
assert.deepEqual(V.resolveParams(d, undefined), [1, 0], 'thiếu = mặc định');
assert.deepEqual(V.resolveParams(d, { amount: 5, shift: -9 }), [2, -1], 'kẹp min..max');
assert.deepEqual(V.resolveParams(d, { amount: 'a', shift: NaN }), [1, 0], 'giá trị lạ -> mặc định');
assert.deepEqual(V.resolveParams(d, { amount: 0.5 }), [0.5, 0]);

// ---------------------------------------------------------------- plan
assert.deepEqual(V.plan(undefined), []); assert.deepEqual(V.plan([{ id: 'khong-co' }]), [], 'id chưa đăng ký bị bỏ qua (nhưng vẫn nằm trong dữ liệu)');
assert.deepEqual(V.plan([{ id: 'tstgain', on: false }]), [], 'mục tắt bị bỏ qua');
{
  const p = V.plan([{ id: 'khong-co' }, { id: 'tstgain', p: { amount: 0.25 } }]);
  assert.equal(p.length, 1); assert.equal(p[0].id, 'tstgain'); assert.deepEqual(p[0].params, [0.25, 0]); assert.equal(p[0].animated, false);
  assert.equal(V.plan(Array.from({ length: 6 }, () => ({ id: 'tstgain' }))).length, 4, 'tối đa 4 hiệu ứng mỗi lớp');
}
assert.equal(V.register({ id: 'tstanim', glsl: 'return texture(uTex, uv);', animated: true }), true); assert.equal(V.plan([{ id: 'tstanim' }])[0].animated, true);
assert.equal(V.unregister('tstanim'), true); assert.equal(V.get('tstanim'), null);

// ---------------------------------------------------------------- shader
{
  const f = V.fragSource(d);
  assert.ok(f.startsWith('#version 300 es\n'), 'GLSL ES 3.00'); assert.ok(f.includes(DEF.glsl), 'thân hiệu ứng được nhúng nguyên văn');
  for (const u of ['uniform sampler2D uTex', 'uniform float uTime', 'uniform vec2 uRes', 'uniform float uP[8]', 'vec4 fx(vec2 uv)', 'o = fx(vUv)']) assert.ok(f.includes(u), 'thiếu: ' + u);
  assert.ok(V.VERT.startsWith('#version 300 es') && V.VERT.includes('uniform float uScreen') && /mix\(p\.y, 1\.0 - p\.y, uScreen\)/.test(V.VERT), 'lượt cuối (ra canvas) lật hàng, lượt giữa không lật');
  assert.ok(V.fragSource(d).indexOf('vec4 fx(vec2 uv)') < V.fragSource(d).indexOf('void main'), 'hàm hiệu ứng nằm trước main');
}

// ---------------------------------------------------------------- không có DOM
assert.equal(V.supported(), false, 'node không có WebGL -> supported() = false'); assert.equal(V.attach({}, {}, [{ id: 'tstgain' }]), null); assert.equal(V.count(), 0);
assert.equal(V.attach({ tagName: 'VIDEO' }, {}, []), null, 'không hiệu ứng nào dùng được -> null (hình hiện như cũ)');

// ---------------------------------------------------------------- dữ liệu kmix (layer.fx)
const mem = () => { const m = {}; return { get: (k, dflt) => (m[k] === undefined ? dflt : m[k]), set: (k, v) => { m[k] = JSON.parse(JSON.stringify(v)); }, raw: m }; };
const mk = () => { const st = mem(); const km = new Kmix(st, { clipHas: () => true }); km._st = st; return km; };
const clipOf = (id, extra) => ({ id, kind: 'video', url: 'http://x/' + id, loop: true, audio: false, ...(extra || {}) });
{
  const km = mk(), L = km.get().layers, id0 = L[0].id;
  assert.ok(L.every(l => !('fx' in l)), 'lớp mới KHÔNG có trường fx (R2)');
  km.cellSet(null, 0, 0, 'cA'); km.runCol(0);
  assert.ok(km.plan(clipOf, true).layers.every(r => !('fx' in r)), 'chưa đặt -> kế hoạch vẽ y như cũ, không có fx');
  let r = km.layerSet(id0, { fx: [{ id: 'tstgain', p: { amount: 1.5 } }, { id: 'zz', on: false }] });
  assert.equal(r.reason, null); assert.deepEqual(km.get().layers[0].fx, [{ id: 'tstgain', p: { amount: 1.5 } }, { id: 'zz', on: false }], 'lưu chuẩn hoá (id lạ vẫn giữ)');
  const row = km.plan(clipOf, true).layers[0]; assert.deepEqual(row.fx, [{ id: 'tstgain', p: { amount: 1.5 } }, { id: 'zz', on: false }], 'kế hoạch vẽ mang fx');
  assert.ok(!('fx' in km.plan(clipOf, true).layers[1]), 'lớp khác không có fx');
  r = km.layerSet(id0, { fx: Array.from({ length: 8 }, (_, i) => ({ id: 'e' + i })) }); assert.equal(km.get().layers[0].fx.length, 4, 'quá 4 mục -> lấy 4 đầu');
  assert.equal(km.layerSet(id0, { fx: 'abc' }).reason, 'INVALID'); assert.equal(km.layerSet(id0, { fx: 7 }).reason, 'INVALID'); assert.equal(km.layerSet(id0, { fx: { id: 'x' } }).reason, 'INVALID');
  assert.equal(km.get().layers[0].fx.length, 4, 'giá trị sai không đổi gì');
  assert.equal(km.layerSet(id0, { fx: [null, 5] }).reason, null); assert.ok(!('fx' in km.get().layers[0]), 'toàn mục hỏng -> như bỏ hết (không để mảng rỗng)');
  km.layerSet(id0, { fx: [{ id: 'a' }] }); assert.equal(km.layerSet(id0, { fx: null }).reason, null); assert.ok(!('fx' in km.get().layers[0]), 'null = bỏ hết');
  km.layerSet(id0, { fx: [{ id: 'a' }] }); km.layerSet(id0, { fx: [] }); assert.ok(!('fx' in km.get().layers[0]), '[] = bỏ hết');
  // khoá / nhân bản
  km.layerSet(id0, { fx: [{ id: 'a', p: { v: 1 } }] }); km.layerLock(id0, true); assert.equal(km.layerSet(id0, { fx: [] }).reason, 'LOCKED', 'lớp khoá không đổi hiệu ứng'); km.layerLock(id0, false);
  const dup = km.layerDuplicate(id0); assert.equal(dup.reason, null);
  const g = km.get().layers; assert.deepEqual(g[1].fx, [{ id: 'a', p: { v: 1 } }], 'bản sao mang theo Video FX');
  g[1].fx[0].p.v = 99; assert.equal(km.get().layers[0].fx[0].p.v, 1, 'bản riêng, không dùng chung đối tượng');
  km.layerSet(g[1].id, { fx: [{ id: 'a', p: { v: 5 } }] }); assert.equal(km.get().layers[0].fx[0].p.v, 1, 'sửa bản sao không đổi lớp gốc');
}
{
  // dữ liệu cũ / hỏng
  const st = mem(), km = new Kmix(st, { clipHas: () => true }); const s = km.get(); const raw = J(s);
  raw.layers[0].fx = 'rác'; raw.layers[1].fx = [{ id: 'ok' }, { id: 'BAD ID' }]; raw.layers[2].fx = Array.from({ length: 9 }, (_, i) => ({ id: 'e' + i })); delete raw.layers[3].fx;
  const san = K.sanitize(raw);
  assert.ok(!('fx' in san.layers[0]), 'fx không phải mảng -> bỏ'); assert.deepEqual(san.layers[1].fx, [{ id: 'ok' }]); assert.equal(san.layers[2].fx.length, 4); assert.ok(!('fx' in san.layers[3]));
  assert.deepEqual(J(K.sanitize(J(K.sanitize(raw)))), J(san), 'sanitize ổn định (lưu rồi mở lại giống hệt)');
  const old = J(km.get()); assert.ok(old.layers.every(l => !('fx' in l)), 'dự án cũ không có fx vẫn mở y như cũ');
}

// ---------------------------------------------------------------- nối dây
{
  const tv = read('renderer/tv.html'), i1 = tv.indexOf('vfx.js'), i2 = tv.indexOf('mixer.js'), i3 = tv.indexOf('kmixlayers.js');
  assert.ok(i1 > 0, 'tv.html nạp vfx.js'); assert.ok(i1 < i3, 'vfx.js nạp trước kmixlayers.js');
  const kl = read('renderer/kmixlayers.js');
  assert.ok(/function syncFx\(/.test(kl) && /syncFx\(L, p\.fx, pc\.cfx, !!wing\)/.test(kl), 'kmixlayers gọi syncFx cho lớp có clip');
  assert.ok(/function detachFx\(/.test(kl) && /function unload\(L\) \{ detachFx\(L\)/.test(kl) && /layers\.delete\(id\); detachFx\(L\)/.test(kl), 'dọn bộ vẽ khi dỡ clip / xoá lớp');
  assert.ok(/fxc \? fxc\.meter : el/.test(kl), 'videos() đưa vật đo của bộ vẽ cho đồng hồ FPS');
  assert.ok(/canvas\.mx-key/.test(kl) && /!!wing/.test(kl), 'không áp cho clip đang tách phông và lớp cánh gà');
  assert.ok(/mx-vfx/.test(kl), 'Mapping (object-view-box) áp cả cho canvas hiệu ứng');
  assert.ok(read('main/vfxlist.js').includes("require('../renderer/vfx')"), 'cầu nối main -> renderer/vfx.js');
  assert.ok(read('package.json').includes('vfx-core-test.js') && read('package.json').includes('vfx-ui-test.js'), 'test đã vào package.json');
}
console.log('vfx-core-test: OK');
