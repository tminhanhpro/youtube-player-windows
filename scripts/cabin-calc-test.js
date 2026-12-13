'use strict';
// U7.5 (node) — Cabin LED & raster (renderer/cabin.js): số học cột × hàng -> raster W×H, số cabin, mét vuông, nhập theo mét,
// giới hạn canvas 8K, ép giá trị lạ, hít vùng vào lưới cabin (dời / đổi cỡ), và kết quả luôn hợp lệ theo luật vùng của Map LED.
const assert = require('assert');
const CB = require('../renderer/cabin');
const C = require('../renderer/mapled-core');

// ---- cabin có sẵn
assert.deepEqual(CB.PRESETS.map(p => p.id), ['p3', 'p391', 'p26']);
const p3 = CB.presetById('p3');
assert.deepEqual([p3.pw, p3.ph, p3.mmw, p3.mmh], [128, 128, 384, 384], 'P3 128×128 điểm, 3 mm × 128 = 384 mm');
assert.equal(CB.presetById('khong-co'), null);
assert.equal(CB.matchPreset(p3), 'p3');
assert.equal(CB.matchPreset({ ...p3, mmw: 385 }), 'custom', 'sửa một số thì thành tuỳ chỉnh');
assert.equal(CB.matchPreset(null), 'p3', 'giá trị lạ -> mặc định P3');

// ---- raster, số cabin, diện tích (ví dụ trong plan: 120 cabin · 30 m²)
const p391 = CB.presetById('p391');
let r = CB.raster({ cabin: p391, cols: 12, rows: 10 });
assert.deepEqual([r.ok, r.w, r.h, r.count, r.widthM, r.heightM, r.areaM2], [true, 1536, 1280, 120, 6, 5, 30]);
assert.equal(CB.summary(r), '120 cabin · 30 m²');
assert.equal(CB.sizeText(r), '6 × 5 m');
r = CB.raster({ cabin: p3, cols: 10, rows: 6 });
assert.deepEqual([r.w, r.h, r.count, r.widthM, r.heightM, r.areaM2], [1280, 768, 60, 3.84, 2.304, 8.847]);
assert.equal(CB.summary(r), '60 cabin · 8,85 m²', 'diện tích làm tròn 2 chữ số, dấu phẩy');
assert.equal(CB.sizeText(r), '3,84 × 2,304 m');
r = CB.raster({ cabin: { pw: 128, ph: 64, mmw: 500, mmh: 250 }, cols: 4, rows: 8 });   // cabin không vuông
assert.deepEqual([r.w, r.h, r.count, r.areaM2], [512, 512, 32, 4]);
r = CB.raster({ cabin: CB.presetById('p26'), cols: 40, rows: 22 });
assert.deepEqual([r.ok, r.w, r.h], [true, 7680, 4224], 'P2.6 40×22 vừa trong 8K');

// ---- giới hạn canvas: quá rộng / quá cao / quá diện tích -> ok:false (vẫn kèm số để hiện)
r = CB.raster({ cabin: p3, cols: 129, rows: 2 }); assert.equal(r.ok, false); assert.equal(r.w, 16512); assert.ok(/16384/.test(r.error));
r = CB.raster({ cabin: p3, cols: 2, rows: 65 }); assert.equal(r.ok, false); assert.equal(r.h, 8320);
r = CB.raster({ cabin: p3, cols: 120, rows: 32 }); assert.equal(r.ok, false, 'rộng và cao đều trong hạn nhưng diện tích quá 8K');
r = CB.raster({ cabin: p3, cols: 128, rows: 64 }); assert.equal(r.ok, false, '16384 × 8192 vượt trần diện tích 8K');
r = CB.raster({ cabin: p3, cols: 60, rows: 33 }); assert.equal(r.ok, true, '7680 × 4224 hợp lệ');

// ---- ép giá trị lạ (R4)
let n = CB.normState({ cabin: { pw: 5, ph: 5000, mmw: 1, mmh: 99999 }, cols: 0, rows: 99999 });
assert.deepEqual(n, { cabin: { pw: 16, ph: 1024, mmw: 10, mmh: 2000 }, cols: 1, rows: 4096 });
n = CB.normState({ cabin: { pw: '96', ph: '96,5', mmw: '312,5', mmh: 'abc' }, cols: '7', rows: 'x' });
assert.deepEqual(n, { cabin: { pw: 96, ph: 97, mmw: 312.5, mmh: 384 }, cols: 7, rows: 6 }, 'chuỗi số, dấu phẩy, chữ lạ -> mặc định');
for (const bad of [null, undefined, 5, 'x', [], {}]) assert.deepEqual(CB.normState(bad), { cabin: { pw: 128, ph: 128, mmw: 384, mmh: 384 }, cols: 10, rows: 6 });
assert.deepEqual(CB.normState(CB.normState({ cols: 3.6 })), CB.normState({ cols: 3.6 }), 'chuẩn hoá hai lần không đổi');
assert.equal(CB.normState({ cols: 3.6 }).cols, 4);

// ---- nhập theo mét
let m = CB.fromMeters({ cabin: p391 }, 6, 5); assert.deepEqual([m.cols, m.rows], [12, 10]);
m = CB.fromMeters({ cabin: p3 }, 4, 3); assert.deepEqual([m.cols, m.rows], [10, 8], '4 m / 0,384 = 10,4 -> 10; 3 m / 0,384 = 7,81 -> 8');
m = CB.fromMeters({ cabin: p3 }, '4,5', '2,5'); assert.deepEqual([m.cols, m.rows], [12, 7]);
m = CB.fromMeters({ cabin: p3 }, 0.05, 0.05); assert.deepEqual([m.cols, m.rows], [1, 1], 'nhỏ quá thì tối thiểu 1 cabin');
m = CB.fromMeters({ cabin: p3 }, 99999, 99999); assert.deepEqual([m.cols, m.rows], [4096, 4096], 'kẹp trần; raster sẽ báo vượt canvas');
assert.equal(CB.raster(m).ok, false);
for (const [a, b] of [[0, 3], [3, 0], [-1, 2], ['x', 2], [NaN, 2], [null, 2], [2, undefined]]) assert.equal(CB.fromMeters({ cabin: p3 }, a, b), null, 'mét không hợp lệ -> null: ' + a + ',' + b);
assert.equal(CB.fromMeters({ cabin: p3 }, 6, 5).cabin.mmw, 384, 'giữ nguyên cabin');

// ---- raster hợp lệ thì main/outputs + Map LED chấp nhận đúng cỡ đó
for (const st of [{ cabin: p3, cols: 10, rows: 6 }, { cabin: p391, cols: 12, rows: 10 }, { cabin: CB.presetById('p26'), cols: 40, rows: 22 }]) {
  const q = CB.raster(st); assert.deepEqual(C.normSize(q.w, q.h), { w: q.w, h: q.h });
}

// ---- hít vào lưới cabin: dời
const size = { w: 1280, h: 768 }, cab = { pw: 128, ph: 128, mmw: 384, mmh: 384 };
let z = CB.snapMove({ x: 130, y: 60, w: 200, h: 100 }, cab, size); assert.deepEqual([z.x, z.y, z.w, z.h], [128, 0, 200, 100], '130->128, 60->0 (60/128 = 0,47), cỡ giữ nguyên');
z = CB.snapMove({ x: 200, y: 200, w: 100, h: 100 }, cab, size); assert.deepEqual([z.x, z.y], [256, 256], '200/128 = 1,56 -> 2');
z = CB.snapMove({ x: 1100, y: 700, w: 160, h: 60 }, cab, size); assert.deepEqual([z.x, z.y], [1120, 640], 'X: bội 1152 vượt canvas -> kẹp sát mép phải (1280-160); Y: 700/128 = 5,47 -> 640 (còn trong canvas)');
z = CB.snapMove({ x: 0, y: 0, w: 1280, h: 768 }, cab, size); assert.deepEqual([z.x, z.y], [0, 0]);
z = CB.snapMove({ x: 50, y: 50, w: 5000, h: 5000 }, cab, size); assert.deepEqual([z.x, z.y], [0, 0], 'vùng to hơn canvas: không âm');
z = CB.snapMove({ x: 70, y: 70, w: 100, h: 100, id: 'z1', name: 'A', shape: 'star' }, { pw: 50, ph: 25, mmw: 100, mmh: 100 }, size);
assert.deepEqual([z.x, z.y, z.id, z.name, z.shape], [50, 75, 'z1', 'A', 'star'], 'cabin không vuông: X theo cột, Y theo hàng; giữ các trường khác');

// ---- hít vào lưới cabin: đổi cỡ (chỉ mép đang kéo)
z = CB.snapResize({ x: 128, y: 0, w: 250, h: 200 }, 'se', cab, size, 16); assert.deepEqual([z.x, z.y, z.w, z.h], [128, 0, 256, 256], 'mép phải 378->384, mép dưới 200->256');
z = CB.snapResize({ x: 130, y: 20, w: 250, h: 200 }, 'e', cab, size, 16); assert.deepEqual([z.x, z.y, z.w, z.h], [130, 20, 254, 200], 'chỉ mép phải đổi; mép trái/trên đứng yên');
z = CB.snapResize({ x: 130, y: 70, w: 250, h: 200 }, 'nw', cab, size, 16); assert.deepEqual([z.x, z.y, z.w, z.h], [128, 128, 252, 142], 'hai mép trái/trên hít, mép phải/dưới giữ (380, 270)');
z = CB.snapResize({ x: 1000, y: 0, w: 270, h: 100 }, 'e', cab, size, 16); assert.equal(z.x + z.w, 1280, 'mép 1270->1280 (bội 10 của 128) hợp lệ');
const odd = { w: 1000, h: 500 };
z = CB.snapResize({ x: 800, y: 0, w: 190, h: 100 }, 'e', cab, odd, 16); assert.equal(z.x + z.w, 1000, 'mép 990 -> 1024 vượt canvas 1000 -> kẹp 1000 (canvas không chia hết cabin)');
z = CB.snapResize({ x: 120, y: 0, w: 20, h: 100 }, 'w', cab, size, 16); assert.deepEqual([z.x, z.w], [124, 16], 'mép trái 120->128 sẽ hẹp hơn 16 -> kẹp để vùng còn 16');
z = CB.snapResize({ x: 10, y: 10, w: 100, h: 100 }, '', cab, size, 16); assert.deepEqual([z.x, z.y, z.w, z.h], [10, 10, 100, 100], 'không có mép nào đang kéo -> không đổi');
z = CB.snapResize({ x: 10, y: 10, w: 100, h: 100 }, 'se', cab, size); assert.ok(z.w >= 16 && z.h >= 16, 'thiếu minZone -> mặc định 16');

// ---- quét ngẫu nhiên (hạt giống cố định): kết quả luôn hợp lệ theo luật vùng và mép đang kéo nằm trên lưới (hoặc mép canvas/giới hạn 16 px)
let seed = 12345; const rnd = () => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed / 0x7fffffff; };
const ri = (a, b) => a + Math.floor(rnd() * (b - a + 1));
const HANDLES = ['n', 's', 'e', 'w', 'ne', 'nw', 'se', 'sw'];
for (let i = 0; i < 4000; i++) {
  const sz = { w: ri(64, 4000), h: ri(64, 2200) }, cb = { pw: ri(16, 300), ph: ri(16, 300), mmw: 100, mmh: 100 };
  const w = ri(16, sz.w), h = ri(16, sz.h), zr = { x: ri(0, sz.w - w), y: ri(0, sz.h - h), w, h };
  const mv = CB.snapMove(zr, cb, sz);
  assert.ok(mv.x >= 0 && mv.y >= 0 && mv.x + mv.w <= sz.w && mv.y + mv.h <= sz.h && mv.w === w && mv.h === h, 'dời luôn trong canvas, giữ cỡ');
  assert.ok(mv.x % cb.pw === 0 || mv.x === sz.w - w || mv.x === 0, 'X trên lưới hoặc sát mép');
  const hd = HANDLES[ri(0, 7)], rs = CB.snapResize(zr, hd, cb, sz, 16);
  assert.ok(Number.isInteger(rs.x + rs.y + rs.w + rs.h), 'số nguyên');
  assert.ok(rs.x >= 0 && rs.y >= 0 && rs.w >= 16 && rs.h >= 16 && rs.x + rs.w <= sz.w && rs.y + rs.h <= sz.h, 'đổi cỡ luôn hợp lệ: ' + JSON.stringify({ zr, hd, cb, sz, rs }));
  if (!hd.includes('e') && !hd.includes('w')) assert.ok(rs.x === zr.x && rs.w === zr.w, 'mép ngang không kéo thì đứng yên');
  if (!hd.includes('n') && !hd.includes('s')) assert.ok(rs.y === zr.y && rs.h === zr.h, 'mép dọc không kéo thì đứng yên');
  if (hd.includes('e') && rs.x + rs.w < sz.w) assert.ok((rs.x + rs.w) % cb.pw === 0 || rs.w === 16, 'mép phải đang kéo nằm trên lưới (trừ khi bị giới hạn 16 px)');
  if (hd.includes('s') && rs.y + rs.h < sz.h) assert.ok((rs.y + rs.h) % cb.ph === 0 || rs.h === 16, 'mép dưới đang kéo nằm trên lưới (trừ khi bị giới hạn 16 px)');
}
console.log('cabin-calc-test: OK');
