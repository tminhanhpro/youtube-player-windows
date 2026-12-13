'use strict';
// U6.2 (node) — Mapping từng lớp ở bộ vẽ + kế hoạch:
//  - kế hoạch (main/kmix.js): lớp có map -> hàng có `map` đã chuẩn hoá; lớp không có map -> KHÔNG có trường `map` (y như cũ, R2); map hỏng -> bỏ (R4);
//    layerSet({map}) ghi/gỡ/INVALID, lớp khoá -> LOCKED; nhân bản mang theo map (bản riêng); sanitize giữ map hợp lệ, bỏ map hỏng.
//  - layerMapStyle (renderer/kmixlayers.js): chuỗi transform/clip-path/viền/vùng nguồn kiểm bằng số: co theo cỡ khung/canvas, xoay 90° đưa điểm biết trước tới đúng chỗ, 4 góc -> matrix3d.
const assert = require('assert');
const K = require('../main/kmix'), { Kmix } = K;
const KL = require('../renderer/kmixlayers');
const LM = require('../renderer/layermap-core');
const J = x => JSON.parse(JSON.stringify(x));
const mem = () => { const m = {}; return { get: (k, d) => (m[k] === undefined ? d : m[k]), set: (k, v) => { m[k] = JSON.parse(JSON.stringify(v)); } }; };
const CLIPS = { v1: 'video', i1: 'image' };
const clipOf = id => (CLIPS[id] ? { id, kind: CLIPS[id], url: 'u/' + id } : null);
const near = (a, b, e = 1e-4) => assert.ok(Math.abs(a - b) <= e, a + ' != ' + b);
assert.strictEqual(require('../main/layermap'), LM, 'main/layermap.js là cầu nối tới renderer/layermap-core.js');

// ---- kế hoạch
{
  const km = new Kmix(mem(), { clipHas: id => !!CLIPS[id] });
  const ids = km.get().layers.map(l => l.id);
  assert.equal(km.cellSet(null, 0, 0, 'v1').reason, null); assert.equal(km.runCell(0, 0).reason, null);
  assert.equal(km.cellSet(null, 1, 0, 'i1').reason, null); assert.equal(km.runCell(1, 0).reason, null);
  let p = J(km.plan(clipOf, true));
  assert.ok(p.layers.every(r => !('map' in r)), 'không ai đặt map: kế hoạch y như cũ, không có trường map');
  // đặt map cho lớp 0
  const r = km.layerSet(ids[0], { map: { x: 100, y: 50, w: 400, h: 200, rot: 370, crop: { l: 0.1 }, border: { w: 3, color: '#FF0000' } } });
  assert.equal(r.reason, null); assert.equal(r.layer.map.rot, 10, 'chuẩn hoá: 370° -> 10°'); assert.equal(r.layer.map.border.color, '#ff0000');
  p = J(km.plan(clipOf, true));
  assert.deepEqual(p.layers[0].map, { x: 100, y: 50, w: 400, h: 200, rot: 10, crop: { l: 0.1, t: 0, r: 0, b: 0 }, border: { w: 3, color: '#ff0000' } });
  assert.ok(!('map' in p.layers[1]), 'lớp khác không bị ảnh hưởng'); assert.ok(!('map' in p.layers[2]), 'lớp trống không có map');
  // lớp trống (không clip) cũng không phát map; lớp có map nhưng chưa chạy -> không hàng play
  // INVALID không đổi gì
  assert.equal(km.layerSet(ids[0], { map: { x: 'a' } }).reason, 'INVALID'); assert.equal(km.layerSet(ids[0], { map: 5 }).reason, 'INVALID');
  assert.deepEqual(J(km.get().layers[0].map).x, 100, 'INVALID giữ nguyên map cũ');
  // nhân bản mang theo map, độc lập
  const d = km.layerDuplicate ? km.layerDuplicate(ids[0]) : null;
  if (d) { assert.equal(d.reason, null); assert.deepEqual(d.layer.map, km.get().layers[0].map); assert.notStrictEqual(d.layer.map, km.get().layers[0].map); }
  // khoá -> LOCKED
  assert.equal(km.layerLock(ids[1], true).reason, null); assert.equal(km.layerSet(ids[1], { map: { x: 0, y: 0, w: 10, h: 10 } }).reason, 'LOCKED');
  // gỡ
  assert.equal(km.layerSet(ids[0], { map: null }).reason, null); assert.ok(!('map' in km.get().layers[0]), 'map:null gỡ khỏi dữ liệu'); assert.ok(J(km.plan(clipOf, true)).layers.every(r => !('map' in r)));
}
// ---- sanitize: dữ liệu cũ không có map mở bình thường; map hỏng bị bỏ
{
  const store = mem(); const km = new Kmix(store, { clipHas: () => true }); const s = J(km.get());
  s.layers[0].map = { x: 1, y: 2, w: 30, h: 40 }; s.layers[1].map = { x: 'bad' }; s.layers[2].map = 'zzz';
  store.set('kmix', s); const g = J(new Kmix(store, { clipHas: () => true }).get());
  assert.deepEqual(g.layers[0].map, { x: 1, y: 2, w: 30, h: 40 }); assert.ok(!('map' in g.layers[1]) && !('map' in g.layers[2]), 'map hỏng -> bỏ');
  assert.ok(!('map' in g.layers[3]), 'lớp cũ không có map vẫn không có');
}

// ---- layerMapStyle (số)
const CV = { w: 1920, h: 1080 }, BX = { w: 960, h: 540 };
assert.equal(KL.layerMapStyle(null, CV, BX), null); assert.equal(KL.layerMapStyle({ x: 'a' }, CV, BX), null, 'map hỏng -> null (lớp thường)');
assert.equal(KL.layerMapStyle({ x: 0, y: 0, w: 10, h: 10 }, { w: 0, h: 1080 }, BX), null, 'canvas lạ -> null'); assert.equal(KL.layerMapStyle({ x: 0, y: 0, w: 10, h: 10 }, CV, { w: 960, h: NaN }), null);
{
  const s = KL.layerMapStyle({ x: 100, y: 50, w: 400, h: 200 }, CV, BX);
  assert.deepEqual([s.width, s.height], [400, 200]); assert.equal(s.transform, 'scale(0.5,0.5) translate(100px,50px)'); assert.equal(s.clipPath, ''); assert.equal(s.border, null); assert.equal(s.ovb, '');
}
{ // canvas Tự động (canvas = khung): scale 1
  const s = KL.layerMapStyle({ x: 10, y: 20, w: 100, h: 50 }, { w: 1280, h: 720 }, { w: 1280, h: 720 }); assert.equal(s.transform, 'scale(1,1) translate(10px,20px)');
}
{ // cắt + bo + viền + vùng nguồn
  const s = KL.layerMapStyle({ x: 0, y: 0, w: 400, h: 200, crop: { l: 0.1, t: 0.2, r: 0, b: 0 }, radius: 10, border: { w: 4, color: '#00ff00' }, input: { x: 0.25, y: 0, w: 0.5, h: 0.5 } }, CV, BX);
  assert.equal(s.clipPath, 'inset(20% 0% 0% 10% round 10px)'); assert.deepEqual(s.border, { inset: '20% 0% 0% 10%', width: 4, color: '#00ff00', radius: 10 }); assert.equal(s.ovb, 'inset(0% 25% 50% 25%)');
  assert.equal(KL.layerMapStyle({ x: 0, y: 0, w: 400, h: 200, radius: 5 }, CV, BX).clipPath, 'inset(0 round 5px)');
}
// transform tương đương toán: parse chuỗi -> áp lên điểm (xoay 90° quanh tâm hộp rồi tịnh tiến)
function evalT(str, px, py) {
  // áp các phép từ PHẢI sang TRÁI lên điểm (px,py)
  const ops = []; str.replace(/(scale|translate|rotate|matrix3d)\(([^)]*)\)/g, (_, n, a) => { ops.push([n, a.split(',').map(v => parseFloat(v))]); });
  let x = px, y = py;
  for (let i = ops.length - 1; i >= 0; i--) {
    const [n, a] = ops[i];
    if (n === 'scale') { x *= a[0]; y *= a[1]; } else if (n === 'translate') { x += a[0]; y += a[1]; }
    else if (n === 'rotate') { const r = a[0] * Math.PI / 180, c = Math.cos(r), s = Math.sin(r); [x, y] = [x * c - y * s, x * s + y * c]; }
    else { const m = a; const w = m[3] * x + m[7] * y + m[15]; [x, y] = [(m[0] * x + m[4] * y + m[12]) / w, (m[1] * x + m[5] * y + m[13]) / w]; }
  }
  return [x, y];
}
{
  // hộp 400×200 ở (100,50), xoay 90°: tâm hộp (300,150); góc trên-trái (0,0) cục bộ -> sau xoay quanh tâm: (300+100, 150-200)=(400,-50)... kiểm bằng toán trực tiếp
  const s = KL.layerMapStyle({ x: 100, y: 50, w: 400, h: 200, rot: 90 }, { w: 1000, h: 1000 }, { w: 1000, h: 1000 });
  const [tx, ty] = evalT(s.transform, 0, 0); near(tx, 100 + 200 + 100, 1e-3); near(ty, 50 + 100 - 200, 1e-3);   // (0,0)->(w/2,h/2)+R(-w/2,-h/2): (200,100)+(100,-200)=(300,-100) -> +(100,50)
  const [cx, cy] = evalT(s.transform, 200, 100); near(cx, 300, 1e-3); near(cy, 150, 1e-3);   // tâm hộp đứng yên
}
{
  // 4 góc: kéo góc TR xuống; điểm (w,0) cục bộ phải tới đúng toạ độ góc (cộng tịnh tiến x,y)
  const m = { x: 10, y: 20, w: 100, h: 50, corners: [0, 0, 100, 10, 100, 50, 0, 50] };
  const s = KL.layerMapStyle(m, { w: 500, h: 500 }, { w: 500, h: 500 }); assert.ok(/matrix3d\(/.test(s.transform));
  const [ax, ay] = evalT(s.transform, 100, 0); near(ax, 110, 1e-3); near(ay, 30, 1e-3);
  const [bx, by] = evalT(s.transform, 0, 50); near(bx, 10, 1e-3); near(by, 70, 1e-3);
  const [dx, dy] = evalT(s.transform, 100, 50); near(dx, 110, 1e-3); near(dy, 70, 1e-3);
}
// inputSrc
assert.deepEqual(KL.inputSrc({ x: 0, y: 0, w: 1, h: 1 }, null), { x: 0, y: 0, w: 1, h: 1 });
{ const r = KL.inputSrc({ x: 1 / 3, y: 0, w: 1 / 3, h: 1 }, { x: 0.5, y: 0.5, w: 0.5, h: 0.5 }); near(r.x, 1 / 3 + 1 / 6); near(r.y, 0.5); near(r.w, 1 / 6); near(r.h, 0.5); }
console.log('layermap-render-test OK');
