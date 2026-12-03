'use strict';
// GĐ17.1 — main/outputs.js (logic thuần, không cần Electron): canvas, vùng, fit, bản Map.
const assert = require('assert');
const O = require('../main/outputs');
const near = (a, b) => assert.ok(Math.abs(a - b) < 1e-9, a + ' ≈ ' + b);

// ---- canvas: giá trị lạ -> auto; custom ép khoảng, làm tròn, nhận chuỗi số
for (const bad of [undefined, null, 5, 'x', [], {}, { mode: 'auto', w: 10, h: 10 }, { mode: 'custom' }, { mode: 'custom', w: 'a', h: 100 }, { mode: 'custom', w: NaN, h: 100 }, { mode: 'custom', w: Infinity, h: 100 }, { mode: 'CUSTOM', w: 1920, h: 1080 }])
  assert.deepEqual(O.normCanvas(bad), { mode: 'auto' }, 'canvas lạ -> auto: ' + JSON.stringify(bad));
assert.deepEqual(O.normCanvas({ mode: 'custom', w: 1280, h: 384 }), { mode: 'custom', w: 1280, h: 384 });
assert.deepEqual(O.normCanvas({ mode: 'custom', w: '1920', h: ' 1080 ' }), { mode: 'custom', w: 1920, h: 1080 }, 'chuỗi số');
assert.deepEqual(O.normCanvas({ mode: 'custom', w: 1280.6, h: 384.4 }), { mode: 'custom', w: 1281, h: 384 }, 'làm tròn');
assert.deepEqual(O.normCanvas({ mode: 'custom', w: 1, h: -50 }), { mode: 'custom', w: O.CANVAS_MIN, h: O.CANVAS_MIN }, 'kẹp cận dưới');
let big = O.normCanvas({ mode: 'custom', w: 99999, h: 99999 });
assert.ok(big.w <= O.CANVAS_MAX_W && big.h <= O.CANVAS_MAX_H && big.w * big.h <= O.CANVAS_MAX_AREA, 'kẹp cận trên và diện tích tối đa (8K): ' + JSON.stringify(big));
assert.deepEqual(O.normCanvas({ mode: 'custom', w: 7680, h: 4320 }), { mode: 'custom', w: 7680, h: 4320 }, '8K đúng bằng mức tối đa vẫn nhận');
assert.deepEqual(O.normCanvas(O.normCanvas({ mode: 'custom', w: 99999, h: 99999 })), big, 'chuẩn hoá hai lần ra cùng kết quả');
assert.equal(O.aspectOf({ mode: 'auto' }), null); assert.equal(O.aspectOf(null), null);
near(O.aspectOf({ mode: 'custom', w: 1280, h: 384 }), 1280 / 384); near(O.aspectOf({ mode: 'custom', w: 1920, h: 1080 }), 16 / 9);
for (const p of O.PRESETS) { assert.deepEqual(O.normSize(p.w, p.h), { w: p.w, h: p.h }, 'cỡ gợi ý hợp lệ: ' + p.name); assert.ok(Object.isFrozen(p)); }
assert.ok(O.PRESETS.some(p => p.w === 1920 && p.h === 1080) && O.PRESETS.some(p => p.w === 2560 && p.h === 1384) && O.PRESETS.some(p => p.w === 1280 && p.h === 384), 'có đủ các cỡ nêu trong đặc tả');

// ---- vùng: không âm, nằm trong canvas, cạnh ≥ 16
const S = { w: 1920, h: 1080 };
const Z = (x, y, w, h) => ({ id: 'a', name: 'A', x, y, w, h });
assert.deepEqual(O.checkZone(Z(0, 0, 1920, 1080), S), { ok: true, reason: null }, 'toàn canvas hợp lệ');
assert.equal(O.checkZone(Z(100, 50, 16, 16), S).ok, true, 'đúng 16 px vẫn nhận');
assert.equal(O.checkZone(Z(1904, 1064, 16, 16), S).ok, true, 'sát góc dưới-phải vẫn nhận');
assert.equal(O.checkZone(Z(-1, 0, 100, 100), S).reason, 'NEG'); assert.equal(O.checkZone(Z(0, -5, 100, 100), S).reason, 'NEG');
assert.equal(O.checkZone(Z(0, 0, 15, 100), S).reason, 'SMALL'); assert.equal(O.checkZone(Z(0, 0, 100, 15), S).reason, 'SMALL'); assert.equal(O.checkZone(Z(0, 0, 0, 0), S).reason, 'SMALL');
assert.equal(O.checkZone(Z(1900, 0, 100, 100), S).reason, 'OUTSIDE'); assert.equal(O.checkZone(Z(0, 1000, 100, 100), S).reason, 'OUTSIDE'); assert.equal(O.checkZone(Z(0, 0, 1921, 100), S).reason, 'OUTSIDE');
assert.equal(O.checkZone(Z(0.5, 0, 100, 100), S).reason, 'BAD', 'số lẻ chưa chuẩn hoá bị báo'); assert.equal(O.checkZone(Z(NaN, 0, 100, 100), S).reason, 'BAD');
assert.equal(O.checkZone(null, S).reason, 'BAD'); assert.equal(O.checkZone(Z(0, 0, 10, 10), null).reason, 'BAD'); assert.equal(O.checkZone(Z(0, 0, 10, 10), { w: 0, h: 5 }).reason, 'BAD');
// normZone: làm tròn + nhận chuỗi số; id hỏng / vùng lệch -> null (không tự kéo vào)
assert.deepEqual(O.normZone({ id: 'trai', name: ' Cánh  trái ', x: '10.4', y: 20, w: '300', h: 200.6 }, S), { id: 'trai', name: 'Cánh trái', x: 10, y: 20, w: 300, h: 201 });
assert.equal(O.normZone({ id: 'trai', x: 1800, y: 0, w: 300, h: 100 }, S), null, 'vùng lệch ra ngoài -> null');
assert.equal(O.normZone({ id: 'trai', x: 0, y: 0, w: 5, h: 100 }, S), null);
for (const id of ['', 'a b', 'a/b', '../x', 'x'.repeat(25), 7, null, undefined]) assert.equal(O.normZone({ id, x: 0, y: 0, w: 100, h: 100 }, S), null, 'id lạ: ' + id);
assert.equal(O.normZone({ id: 'z', x: 'a', y: 0, w: 100, h: 100 }, S), null); assert.equal(O.normZone('x', S), null); assert.equal(O.normZone(null, S), null);
assert.equal(O.normZone({ id: 'z', x: 0, y: 0, w: 100, h: 100 }, S).name, 'z', 'không có tên -> lấy id');
assert.equal(O.normZone({ id: 'z', name: 'x'.repeat(80), x: 0, y: 0, w: 100, h: 100 }, S).name.length, O.NAME_MAX, 'tên cắt ngắn');
assert.equal(O.normZone({ id: 'z', name: 'a\u0000b\nc', x: 0, y: 0, w: 100, h: 100 }, S).name, 'a b c', 'ký tự điều khiển -> khoảng trắng');
// clampZone: kéo vào trong canvas, giữ cỡ
assert.deepEqual(O.clampZone(Z(-50, -50, 300, 200), S), Z(0, 0, 300, 200));
assert.deepEqual(O.clampZone(Z(1800, 1000, 300, 200), S), Z(1620, 880, 300, 200));
assert.deepEqual(O.clampZone(Z(0, 0, 5000, 5000), S), Z(0, 0, 1920, 1080), 'quá lớn -> thu về canvas');
assert.deepEqual(O.clampZone(Z(10, 10, 1, 1), S), Z(10, 10, 16, 16), 'quá nhỏ -> nâng lên 16');
for (const z of [Z(-9, 3, 40, 40), Z(1919, 1079, 700, 700), Z(500, 500, 2, 900)]) assert.equal(O.checkZone(O.clampZone(z, S), S).ok, true, 'clampZone luôn ra vùng hợp lệ');
// fullZone + chồng nhau
assert.deepEqual(O.fullZone(S), { id: O.FULL_ZONE_ID, name: 'Toàn màn', x: 0, y: 0, w: 1920, h: 1080 }); assert.equal(O.checkZone(O.fullZone({ w: 1280, h: 384 }), { w: 1280, h: 384 }).ok, true);
assert.equal(O.overlaps(Z(0, 0, 100, 100), Z(100, 0, 100, 100)), false, 'chạm cạnh không tính chồng'); assert.equal(O.overlaps(Z(0, 0, 100, 100), Z(99, 99, 100, 100)), true);
assert.deepEqual(O.overlapPairs([{ ...Z(0, 0, 100, 100), id: 'a' }, { ...Z(50, 50, 100, 100), id: 'b' }, { ...Z(500, 0, 100, 100), id: 'c' }]), [['a', 'b']]);
assert.deepEqual(O.overlapPairs([]), []);

// ---- fit(zone, content)
const zn = { x: 100, y: 50, w: 400, h: 200 };
let f = O.fit(zn, { w: 1920, h: 1080 });                // cover, nội dung 16:9 vào vùng 2:1 -> đầy bề ngang, tràn dọc
near(f.w, 400); near(f.h, 225); near(f.x, 100); near(f.y, 50 - 12.5); assert.deepEqual(f.clip, zn); near(f.scaleX, 400 / 1920); near(f.scaleY, f.scaleX);
f = O.fit(zn, { w: 1000, h: 1000 }, 'cover'); near(f.w, 400); near(f.h, 400); near(f.y, 50 - 100);
f = O.fit(zn, { w: 1920, h: 1080 }, 'contain'); near(f.h, 200); near(f.w, 200 * 1920 / 1080); near(f.y, 50); near(f.x, 100 + (400 - f.w) / 2);
f = O.fit(zn, { w: 1920, h: 1080 }, 'stretch'); near(f.x, 100); near(f.y, 50); near(f.w, 400); near(f.h, 200); near(f.scaleX, 400 / 1920); near(f.scaleY, 200 / 1080);
f = O.fit(zn, { w: 400, h: 200 }); near(f.scaleX, 1); near(f.x, 100); near(f.y, 50);
assert.deepEqual(O.fit(zn, { w: 1, h: 1 }, 'lạ').clip, zn, 'mode lạ -> cover');
near(O.fit(zn, { w: 1920, h: 1080 }, 'lạ').h, 225);
for (const [z, c] of [[null, { w: 1, h: 1 }], [zn, null], [zn, { w: 0, h: 10 }], [zn, { w: 10, h: -1 }], [{ x: 0, y: 0, w: 0, h: 10 }, { w: 10, h: 10 }], [zn, { w: NaN, h: 10 }]]) assert.equal(O.fit(z, c), null);
// cover luôn phủ kín vùng (mọi tỉ lệ), contain luôn nằm gọn
for (const [cw, ch] of [[1920, 1080], [1080, 1920], [100, 100], [3840, 200], [7, 900]]) {
  const c = O.fit(zn, { w: cw, h: ch }), t = O.fit(zn, { w: cw, h: ch }, 'contain');
  assert.ok(c.x <= zn.x + 1e-9 && c.y <= zn.y + 1e-9 && c.x + c.w >= zn.x + zn.w - 1e-9 && c.y + c.h >= zn.y + zn.h - 1e-9, 'cover phủ kín: ' + cw + '×' + ch);
  assert.ok(t.x >= zn.x - 1e-9 && t.y >= zn.y - 1e-9 && t.x + t.w <= zn.x + zn.w + 1e-9 && t.y + t.h <= zn.y + zn.h + 1e-9, 'contain nằm gọn: ' + cw + '×' + ch);
}

// ---- map
const M = { id: 'm_sk1', name: 'Sân khấu A', canvas: { w: 2560, h: 1384 }, zones: [{ id: 'giua', name: 'Giữa', x: 320, y: 0, w: 1920, h: 1080 }, { id: 'trai', name: 'Cánh trái', x: 0, y: 0, w: 320, h: 1080 }, { id: 'phai', name: 'Cánh phải', x: 2240, y: 0, w: 320, h: 1080 }] };
let m = O.normMap(M); assert.deepEqual(m, M, 'map hợp lệ giữ nguyên'); assert.deepEqual(O.normMap(m), m, 'chuẩn hoá hai lần ra cùng kết quả');
assert.deepEqual(O.overlapPairs(m.zones), [], 'ba vùng sát nhau không chồng');
m = O.normMap({ ...M, zones: [M.zones[0], { id: 'hong', x: -5, y: 0, w: 100, h: 100 }, { id: 'giua', name: 'Trùng id', x: 0, y: 0, w: 100, h: 100 }, 'rác', null, M.zones[1]] });
assert.deepEqual(m.zones.map(z => z.id), ['giua', 'trai'], 'bỏ vùng hỏng, vùng trùng id, rác');
m = O.normMap({ ...M, zones: [] }); assert.deepEqual(m.zones, [O.fullZone(M.canvas)], 'không còn vùng -> 1 vùng toàn canvas'); m = O.normMap({ ...M, zones: 'x' }); assert.deepEqual(m.zones, [O.fullZone(M.canvas)]); m = O.normMap({ ...M, zones: undefined }); assert.equal(m.zones.length, 1);
m = O.normMap({ ...M, zones: Array.from({ length: 30 }, (_, i) => ({ id: 'z' + i, x: 0, y: 0, w: 100, h: 100 })) }); assert.equal(m.zones.length, O.MAX_ZONES, 'tối đa ' + O.MAX_ZONES + ' vùng');
m = O.normMap({ ...M, canvas: { w: '800', h: '600' }, zones: [{ id: 'a', x: 0, y: 0, w: 800, h: 600 }] }); assert.deepEqual(m.canvas, { w: 800, h: 600 }); assert.equal(m.zones.length, 1);
m = O.normMap({ ...M, canvas: { w: 800, h: 600 } }); assert.deepEqual(m.zones, [O.fullZone({ w: 800, h: 600 })], 'vùng của canvas 2560 không nằm trong canvas 800×600 -> chỉ còn vùng toàn canvas');
for (const bad of [null, undefined, 'x', 5, [], {}, { ...M, id: '' }, { ...M, id: 'a b' }, { ...M, id: 3 }, { ...M, canvas: null }, { ...M, canvas: { w: 'a', h: 5 } }, { ...M, canvas: 'x' }]) assert.equal(O.normMap(bad), null, 'map hỏng -> null: ' + JSON.stringify(bad));
assert.equal(O.normMap({ ...M, name: '' }).name, 'Cấu hình'); assert.equal(O.normMap({ ...M, name: 'y'.repeat(99) }).name.length, O.NAME_MAX);
// danh sách map
assert.deepEqual(O.normMaps(undefined), []); assert.deepEqual(O.normMaps('x'), []); assert.deepEqual(O.normMaps([null, 3, {}]), []);
let L = O.normMaps([M, { ...M, name: 'Bản trùng id' }, { ...M, id: 'm_sk2' }, { ...M, id: 'm_sk3', name: 'SÂN KHẤU A' }, { id: 'hong' }]);
assert.deepEqual(L.map(x => x.id), ['m_sk1', 'm_sk2', 'm_sk3'], 'bỏ map trùng id và map hỏng');
assert.deepEqual(L.map(x => x.name), ['Sân khấu A', 'Sân khấu A (2)', 'SÂN KHẤU A (3)'], 'tên trùng (không phân biệt hoa/thường) thêm số');
L = O.normMaps(Array.from({ length: 25 }, (_, i) => ({ ...M, id: 'm' + i, name: 'N' + i }))); assert.equal(L.length, O.MAX_MAPS, 'tối đa ' + O.MAX_MAPS + ' map');
assert.deepEqual(O.normMaps(L), L, 'chuẩn hoá danh sách hai lần ra cùng kết quả');
// uniqueName
assert.equal(O.uniqueName('Sân khấu A', new Set()), 'Sân khấu A'); assert.equal(O.uniqueName('Sân khấu A', ['sân khấu a']), 'Sân khấu A (2)'); assert.equal(O.uniqueName('A', ['a', 'a (2)']), 'A (3)'); assert.equal(O.uniqueName('', ['cấu hình']), 'Cấu hình (2)');
const long = 'x'.repeat(O.NAME_MAX); const u = O.uniqueName(long, [long]); assert.ok(u.length <= O.NAME_MAX && u.endsWith(' (2)') && u !== long, 'tên dài vẫn ≤ ' + O.NAME_MAX + ': ' + u);
// activeMap
L = O.normMaps([M, { ...M, id: 'm_sk2' }]);
assert.equal(O.activeMap(L, 'm_sk2').id, 'm_sk2'); for (const id of ['', 'khong-co', null, undefined, 5]) assert.equal(O.activeMap(L, id), null); assert.equal(O.activeMap(null, 'm_sk1'), null);
// không thay đổi dữ liệu đầu vào
const frozen = JSON.parse(JSON.stringify(M)); O.normMap(frozen); O.normMaps([frozen]); O.clampZone(frozen.zones[0], frozen.canvas); O.fit(frozen.zones[0], { w: 10, h: 10 }); assert.deepEqual(frozen, M, 'không sửa đầu vào');
// module thuần: không kéo Electron
assert.ok(!/require\(['"]electron['"]\)/.test(require('fs').readFileSync(require.resolve('../main/outputs'), 'utf8')), 'outputs.js không phụ thuộc Electron');
console.log('17.1 outputs: canvas auto/custom (ép khoảng, làm tròn), vùng (không âm, trong canvas, ≥16 px, clamp), fit cover/contain/stretch, map (bỏ hỏng/trùng, tên duy nhất, giới hạn): đạt');
