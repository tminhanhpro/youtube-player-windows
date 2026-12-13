'use strict';
const assert = require('assert');
const { info, apply } = require('../main/tv2conf');
const maps = [{ id: 'm1', name: 'Sân khấu A', canvas: { w: 1280, h: 384 }, zones: [{ id: 'z', name: 'Z', x: 0, y: 0, w: 640, h: 384 }] }];
const displays = [{ id: 1, w: 1920, h: 1080 }, { id: 2, w: 1920, h: 1080 }, { id: 3, w: 1280, h: 720 }];
// info: chưa có Output B -> Program, chưa nhớ màn; màn chủ + màn LED đang bận không liệt kê
let i = info({ outputs: [], maps, displays, hostId: 1, busy: 2 });
assert.strictEqual(i.source, 'program'); assert.strictEqual(i.displayId, null); assert.strictEqual(i.usable, true);
assert.deepStrictEqual(i.displays, [{ id: 3, label: 'Màn 1 (1280×720)' }]);
assert.deepStrictEqual(i.sources.map(s => s.id), ['program', 'map:m1']);
// info: nhớ màn còn cắm -> giữ; rút màn -> null; Map đã xoá -> Program
i = info({ outputs: [{ id: 'B', displayId: 3, source: 'map:m1' }], maps, displays, hostId: 1, busy: 2 });
assert.strictEqual(i.source, 'map:m1'); assert.strictEqual(i.displayId, 3);
assert.strictEqual(info({ outputs: [{ id: 'B', displayId: 9 }], maps, displays, hostId: 1, busy: null }).displayId, null);
assert.strictEqual(info({ outputs: [{ id: 'B', source: 'map:m1' }], maps: [], displays, hostId: 1 }).source, 'program');
assert.strictEqual(info({ outputs: [], maps, displays: [{ id: 1, w: 1, h: 1 }], hostId: 1 }).usable, false);
assert.doesNotThrow(() => info()); assert.doesNotThrow(() => info({ outputs: 'x', maps: 5, displays: 7 }));
// apply: nguồn
let r = apply([], maps, { source: 'map:m1' }, [3]);
assert.ok(r.ok); assert.deepStrictEqual(r.outputs.map(o => [o.id, o.source, o.displayId]), [['B', 'map:m1', null]]);
r = apply(r.outputs, maps, { source: 'program' }, [3]); assert.strictEqual(r.outputs[0].source, 'program');
for (const bad of ['map:khong-co', 'map:', 'x', 5, null, {}]) assert.deepStrictEqual([apply([], maps, { source: bad }, [3]).ok, apply([], maps, { source: bad }, [3]).error], [false, 'SOURCE']);
// apply: màn
r = apply([], maps, { displayId: 3 }, [3]); assert.ok(r.ok); assert.strictEqual(r.outputs[0].displayId, 3);
assert.strictEqual(apply([], maps, { displayId: 2 }, [3]).error, 'DISPLAY');
assert.strictEqual(apply([], maps, { displayId: '3' }, [3]).error, 'DISPLAY');
r = apply(r.outputs, maps, { displayId: null }, [3]); assert.ok(r.ok); assert.strictEqual(r.outputs[0].displayId, null);
// giữ Output A, không đụng dữ liệu gốc, cả hai cùng lúc
const src = [{ id: 'A', name: 'LED', displayId: 1 }, { id: 'B', displayId: 3 }]; const copy = JSON.stringify(src);
r = apply(src, maps, { source: 'map:m1', displayId: null }, [3]);
assert.strictEqual(JSON.stringify(src), copy); assert.deepStrictEqual(r.outputs.map(o => o.id), ['A', 'B']); assert.strictEqual(r.outputs[0].displayId, 1);
assert.deepStrictEqual([r.outputs[1].source, r.outputs[1].displayId], ['map:m1', null]);
for (const p of [undefined, null, {}, 5]) assert.strictEqual(apply([], maps, p, [3]).error, 'EMPTY');
console.log('tv2conf-test: OK');
