'use strict';
const assert = require('assert');
const { viewFor } = require('../main/mirrorview');
const { layout } = require('../renderer/mirrorlayout');
const maps = [
  { id: 'm1', name: 'Sân khấu A', canvas: { w: 1280, h: 384 }, zones: [{ id: 'z1', name: 'Trái', x: 0, y: 0, w: 640, h: 384 }, { id: 'z2', name: 'Phải', x: 640, y: 0, w: 640, h: 384, shape: 'ellipse' }] },
  { id: 'm2', name: 'Dải', canvas: { w: 1920, h: 1080 }, content: 'span', zones: [{ id: 'z1', name: 'Giữa', x: 480, y: 0, w: 960, h: 1080 }] }
];
// nguồn program / thiếu / lạ / Map đã xoá -> program
for (const o of [undefined, null, {}, { source: 'program' }, { source: 5 }, { source: 'map:khong-co' }, { source: 'map:' }]) assert.deepStrictEqual(viewFor(o, maps), { kind: 'program' });
assert.deepStrictEqual(viewFor({ source: 'map:m1' }, 'rac'), { kind: 'program' });
// nguồn map
const v1 = viewFor({ source: 'map:m1' }, maps);
assert.strictEqual(v1.kind, 'map'); assert.strictEqual(v1.mapId, 'm1'); assert.strictEqual(v1.content, 'zones');
assert.deepStrictEqual(v1.canvas, { w: 1280, h: 384 });
assert.deepStrictEqual(v1.zones.map(z => z.shape), ['rect', 'ellipse']);
assert.strictEqual(viewFor({ source: 'map:m2' }, maps).content, 'span');
// layout: «Theo vùng» = phủ kín từng vùng, canh giữa, không méo
const video = { w: 1920, h: 1080 };
const L1 = layout(v1, video);
assert.strictEqual(L1.w, 1280); assert.strictEqual(L1.h, 384); assert.strictEqual(L1.items.length, 2);
for (const it of L1.items) {
  assert.ok(Math.abs(it.dw / it.dh - 1920 / 1080) < 1e-9, 'giữ tỉ lệ');
  assert.ok(it.dx <= it.clip.x + 1e-9 && it.dy <= it.clip.y + 1e-9 && it.dx + it.dw >= it.clip.x + it.clip.w - 1e-9 && it.dy + it.dh >= it.clip.y + it.clip.h - 1e-9, 'phủ kín vùng');
  assert.ok(Math.abs((it.dx + it.dw / 2) - (it.clip.x + it.clip.w / 2)) < 1e-9, 'canh giữa ngang');
}
assert.strictEqual(L1.items[1].shape, 'ellipse');
// layout: «Trải dài» = cùng một hình kéo kín cả canvas, mỗi vùng chỉ là cửa sổ nhìn
const L2 = layout(viewFor({ source: 'map:m2' }, maps), video);
assert.deepStrictEqual(L2.items, [{ dx: 0, dy: 0, dw: 1920, dh: 1080, clip: { x: 480, y: 0, w: 960, h: 1080 }, shape: 'rect' }]);
// dữ liệu hỏng -> null, không ném lỗi
for (const [v, vd] of [[null, video], [{ kind: 'program' }, video], [v1, null], [v1, { w: 0, h: 10 }], [v1, { w: 'a', h: 1 }], [{ kind: 'map', canvas: { w: 0, h: 5 }, zones: [] }, video], [{ kind: 'map', canvas: { w: 10, h: 10 }, zones: [{ x: 0, y: 0, w: -1, h: 4 }] }, video]]) assert.strictEqual(layout(v, vd), null);
// không sửa dữ liệu gốc
assert.strictEqual(maps[0].zones[1].shape, 'ellipse'); assert.strictEqual(Object.keys(maps[1]).includes('source'), false);
console.log('mirrorview-test: OK');
