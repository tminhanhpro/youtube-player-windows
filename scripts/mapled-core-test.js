'use strict';
// GĐ17.6 (node) — logic thuần của cửa sổ Map LED (renderer/mapled-core.js): cùng luật với main/outputs.js, dời/đổi cỡ/hít mép, vùng & bản mới, đổi cỡ canvas.
const assert = require('assert');
const C = require('../renderer/mapled-core');
const O = require('../main/outputs');
const Z = (id, x, y, w, h) => ({ id, name: id, x, y, w, h });
const S = { w: 1920, h: 1080 };

// 0) hằng số và hàm dùng chung khớp với main (không lệch luật giữa cửa sổ và nơi lưu)
assert.equal(C.MIN_ZONE, O.MIN_ZONE); assert.equal(C.MAX_ZONES, O.MAX_ZONES); assert.equal(C.MAX_MAPS, O.MAX_MAPS); assert.equal(C.NAME_MAX, O.NAME_MAX);
{
  let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const pick = [0, 1, 15, 16, 17, 100, 1279.6, 1920, 5000, 20000, 'abc', '640', ' 480 ', '', null, undefined, NaN, Infinity, -5];
  for (let i = 0; i < 400; i++) {
    const w = pick[Math.floor(rnd() * pick.length)], h = pick[Math.floor(rnd() * pick.length)];
    assert.deepEqual(C.normSize(w, h), O.normSize(w, h), 'normSize khớp: ' + w + '×' + h);
    const size = O.normSize(1 + Math.floor(rnd() * 3000), 1 + Math.floor(rnd() * 2000)) || S;
    const z = { id: 'a', name: 'a', x: Math.floor(rnd() * 4000) - 500, y: Math.floor(rnd() * 3000) - 500, w: Math.floor(rnd() * 3000), h: Math.floor(rnd() * 3000) };
    assert.deepEqual(C.clampZone(z, size), O.clampZone(z, size), 'clampZone khớp');
    assert.ok(O.checkZone(C.clampZone(z, size), size).ok, 'sau clamp luôn hợp lệ');
  }
  const zs = [Z('a', 0, 0, 100, 100), Z('b', 50, 50, 100, 100), Z('c', 500, 500, 20, 20)];
  assert.deepEqual(C.overlapPairs(zs), O.overlapPairs(zs));
}

// 1) moveZone: dời, giữ cỡ, kẹp trong canvas
assert.deepEqual(C.moveZone(Z('a', 100, 100, 200, 300), 5, -7, S), Z('a', 105, 93, 200, 300));
assert.deepEqual(C.moveZone(Z('a', 10, 10, 200, 300), -50, -50, S), Z('a', 0, 0, 200, 300), 'không âm');
assert.deepEqual(C.moveZone(Z('a', 1700, 700, 200, 300), 999, 999, S), Z('a', 1720, 780, 200, 300), 'không ra ngoài phải/dưới');
assert.deepEqual(C.moveZone(Z('a', 10, 10, 20, 20), 0.4, 0.6, S), Z('a', 10, 11, 20, 20), 'làm tròn điểm ảnh (snap 1 px)');

// 2) resizeZone: 8 hướng, mép đối diện đứng yên, tối thiểu MIN_ZONE, không ra ngoài canvas
{
  const z = Z('a', 100, 100, 200, 200);
  assert.deepEqual(C.resizeZone(z, 'se', 30, 40, S), Z('a', 100, 100, 230, 240));
  assert.deepEqual(C.resizeZone(z, 'nw', -30, -40, S), Z('a', 70, 60, 230, 240));
  assert.deepEqual(C.resizeZone(z, 'ne', 10, -10, S), Z('a', 100, 90, 210, 210));
  assert.deepEqual(C.resizeZone(z, 'sw', -10, 10, S), Z('a', 90, 100, 210, 210));
  assert.deepEqual(C.resizeZone(z, 'e', 50, 999, S), Z('a', 100, 100, 250, 200), 'chỉ đổi theo hướng kéo');
  assert.deepEqual(C.resizeZone(z, 's', 999, 50, S), Z('a', 100, 100, 200, 250));
  assert.deepEqual(C.resizeZone(z, 'w', 20, 0, S), Z('a', 120, 100, 180, 200));
  assert.deepEqual(C.resizeZone(z, 'n', 0, 20, S), Z('a', 100, 120, 200, 180));
  // kéo quá tay: tối thiểu 16, mép đối diện giữ nguyên
  assert.deepEqual(C.resizeZone(z, 'e', -999, 0, S), Z('a', 100, 100, 16, 200));
  assert.deepEqual(C.resizeZone(z, 'w', 999, 0, S), Z('a', 284, 100, 16, 200));
  assert.deepEqual(C.resizeZone(z, 'n', 0, 999, S), Z('a', 100, 284, 200, 16));
  // không ra ngoài canvas
  assert.deepEqual(C.resizeZone(z, 'se', 9999, 9999, S), Z('a', 100, 100, 1820, 980));
  assert.deepEqual(C.resizeZone(z, 'nw', -9999, -9999, S), Z('a', 0, 0, 300, 300));
  assert.deepEqual(C.resizeZone(z, '', 50, 50, S), z, 'không có hướng -> giữ nguyên');
  assert.deepEqual(C.resizeZone(z, 'xyz', 50, 50, S), z, 'hướng lạ -> giữ nguyên');
  for (const h of ['n', 's', 'e', 'w', 'ne', 'nw', 'se', 'sw']) for (const d of [-5000, -37, 0, 41, 5000]) {
    const r = C.resizeZone(z, h, d, -d, S); assert.ok(O.checkZone(r, S).ok, 'luôn hợp lệ: ' + h + ' ' + d);
  }
}

// 3) hít mép
{
  const zones = [Z('mid', 480, 0, 960, 1080), Z('me', 0, 0, 100, 100)];
  const t = C.snapTargets(zones, 'me', S);
  assert.deepEqual(t.xs.sort((a, b) => a - b), [0, 480, 1440, 1920]); assert.deepEqual(t.ys.sort((a, b) => a - b), [0, 1080], 'bỏ vùng đang kéo');
  // dời: mép phải của vùng 1 gần mép trái vùng giữa -> hít
  assert.deepEqual(C.snapMove(Z('me', 374, 3, 100, 100), t, 8), Z('me', 380, 0, 100, 100), 'mép phải hít 480, mép trên hít 0');
  assert.deepEqual(C.snapMove(Z('me', 300, 400, 100, 100), t, 8), Z('me', 300, 400, 100, 100), 'xa thì không hít');
  assert.deepEqual(C.snapMove(Z('me', 1440 + 5, 500, 100, 100), t, 8).x, 1440, 'mép trái hít mép phải vùng giữa');
  assert.deepEqual(C.snapMove(Z('me', 1815, 500, 100, 100), t, 8).x, 1820, 'mép phải hít mép canvas');
  // đổi cỡ: chỉ mép đang kéo mới hít
  assert.deepEqual(C.snapResize(Z('me', 100, 100, 375, 200), 'e', t, 8, S), Z('me', 100, 100, 380, 200), 'kéo mép phải, hít 480');
  assert.deepEqual(C.snapResize(Z('me', 100, 100, 375, 200), 's', t, 8, S), Z('me', 100, 100, 375, 200), 'không kéo mép phải thì không hít');
  assert.deepEqual(C.snapResize(Z('me', 3, 4, 200, 200), 'nw', t, 8, S), Z('me', 0, 0, 203, 204), 'hít mép trái/trên, mép dưới/phải đứng yên');
  { const r = C.snapResize(Z('me', 100, 100, 20, 20), 'w', { xs: [118], ys: [] }, 8, S); assert.ok(O.checkZone(r, S).ok && r.w >= 16, 'hít không làm nhỏ hơn MIN_ZONE'); }
}

// 4) phím mũi tên
assert.deepEqual(C.keyStep('ArrowLeft', false, false), { dx: -1, dy: 0, resize: false });
assert.deepEqual(C.keyStep('ArrowDown', true, false), { dx: 0, dy: 10, resize: false });
assert.deepEqual(C.keyStep('ArrowRight', false, true), { dx: 1, dy: 0, resize: true });
assert.deepEqual(C.keyStep('ArrowUp', true, true), { dx: 0, dy: -10, resize: true });
for (const k of ['a', 'Enter', 'Tab', '', undefined, null]) assert.equal(C.keyStep(k, false, false), null);
assert.deepEqual(C.resizeByKey(Z('a', 10, 10, 100, 100), C.keyStep('ArrowRight', true, true), S), Z('a', 10, 10, 110, 100));
assert.deepEqual(C.resizeByKey(Z('a', 10, 10, 20, 100), C.keyStep('ArrowLeft', true, true), S), Z('a', 10, 10, 16, 100), 'thu nhỏ không dưới 16');

// 5) vùng mới / id / tên
{
  assert.equal(C.newZoneId([]), 'z1'); assert.equal(C.newZoneId([Z('z1', 0, 0, 20, 20), Z('z3', 0, 0, 20, 20)]), 'z2');
  const zs = [{ id: 'z_full', name: 'Toàn màn', x: 0, y: 0, w: 1920, h: 1080 }];
  const n = C.newZone(zs, S); assert.equal(n.id, 'z1'); assert.ok(O.checkZone(n, S).ok); assert.equal(n.w, 480); assert.equal(n.h, 540); assert.equal(n.name, 'Vùng 2');
  const tiny = C.newZone([], { w: 40, h: 20 }); assert.ok(O.checkZone(tiny, { w: 40, h: 20 }).ok, 'canvas nhỏ vẫn ra vùng hợp lệ');
  const many = Array.from({ length: C.MAX_ZONES }, (_, i) => Z('q' + i, 0, 0, 20, 20)); assert.equal(C.newZone(many, S), null, 'đủ vùng -> null');
  // vùng mới mỗi lần mỗi khác id
  let list = []; for (let i = 0; i < C.MAX_ZONES; i++) { const z = C.newZone(list, S); assert.ok(z && O.checkZone(z, S).ok); list.push(z); } assert.equal(new Set(list.map(z => z.id)).size, C.MAX_ZONES);
  // id Map hợp lệ với main, không trùng; tên mới không trùng
  const id = C.newMapId([{ id: 'm_00000000' }], () => 0); assert.ok(C.ID_OK.test(id) && id !== 'm_00000000', 'không trùng: ' + id);
  for (let i = 0; i < 200; i++) assert.ok(/^[A-Za-z0-9_-]{1,24}$/.test(C.newMapId([])));
  assert.equal(C.newMapName([]), 'Cấu hình 1'); assert.equal(C.newMapName([{ name: 'Cấu hình 1' }, { name: 'CẤU HÌNH 2' }]), 'Cấu hình 3');
  const d = C.newDraft([]); assert.deepEqual(d.canvas, { w: 1920, h: 1080 }); assert.equal(d.zones.length, 1); assert.deepEqual(O.normMap(d).zones, d.zones, 'bản nháp mới main nhận nguyên vẹn');
}

// 6) đổi cỡ canvas: vùng kẹp lại; cỡ lạ giữ bản cũ; draftOf là bản sao sâu; canon phát hiện chỉnh sửa
{
  const d = { id: 'm1', name: 'A', canvas: { w: 1920, h: 1080 }, zones: [Z('l', 0, 0, 400, 1080), Z('r', 1520, 0, 400, 1080)] };
  const r = C.resizeCanvas(d, 1280, 384);
  assert.deepEqual(r.canvas, { w: 1280, h: 384 }); for (const z of r.zones) assert.ok(O.checkZone(z, r.canvas).ok, 'vùng sau đổi cỡ hợp lệ: ' + z.id);
  assert.deepEqual(r.zones[1], Z('r', 880, 0, 400, 384)); assert.equal(d.canvas.w, 1920, 'không sửa bản gốc'); assert.equal(d.zones[1].x, 1520);
  assert.equal(C.resizeCanvas(d, 'abc', 5), d, 'cỡ lạ giữ nguyên'); assert.deepEqual(C.resizeCanvas(d, '1280', ' 384 ').canvas, { w: 1280, h: 384 });
  assert.ok(O.normMap(r) && O.normMap(r).zones.length === 2, 'main nhận đủ 2 vùng sau đổi cỡ');
  const c = C.draftOf({ id: 'm1', name: 'A', canvas: { w: 10, h: 10 }, zones: [Z('a', 0, 0, 10, 10)], extra: 1 }); assert.deepEqual(Object.keys(c), ['id', 'name', 'canvas', 'zones']);
  const m = { id: 'm1', name: 'A', canvas: { w: 1920, h: 1080 }, zones: [Z('l', 0, 0, 400, 1080)] }, k = C.draftOf(m); k.zones[0].x = 99; k.canvas.w = 1; assert.equal(m.zones[0].x, 0); assert.equal(m.canvas.w, 1920);
  assert.equal(C.canon(C.draftOf(m)), C.canon(m)); k.zones[0].x = 99; assert.notEqual(C.canon(k), C.canon(m));
  assert.equal(C.canon({ ...m, name: '  A  ' }), C.canon(m), 'khoảng trắng thừa không tính là sửa');
}

// 7) fitScale
assert.equal(C.fitScale(960, 540, S), 0.5); assert.equal(C.fitScale(10000, 10000, { w: 100, h: 100 }), 1.5, 'tối đa 1,5'); assert.ok(C.fitScale(0, 0, S) > 0 && C.fitScale(-5, 100, S) > 0, 'khung 0 không chia 0');

console.log('17.6 mapled-core (khớp luật main, dời/đổi cỡ 8 hướng, hít mép, phím, vùng/Map mới, đổi cỡ canvas, so bản nháp): đạt');
