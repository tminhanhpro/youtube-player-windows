'use strict';
// U7.2 (node) — bộ chia nhanh của Map LED (renderer/mapled-core.js: splitZones / applySplit / isPristine / splitError).
// Kiểm: 4 kiểu chia khít kín không chồng, đúng luật vùng của main/outputs.js (≥ 16 px, nằm trong canvas, ≤ 12 vùng), tỉ lệ ép khoảng,
// lỗi (kiểu lạ / canvas hỏng / cột-hàng sai / quá 12 vùng / canvas quá nhỏ), bản nháp qua main/outputs.normMap vẫn giữ đủ vùng.
const assert = require('assert');
const C = require('../renderer/mapled-core');
const O = require('../main/outputs');

const SIZES = [{ w: 1920, h: 1080 }, { w: 1280, h: 384 }, { w: 3840, h: 2160 }, { w: 2560, h: 1384 }, { w: 1001, h: 333 }, { w: 100, h: 50 }, { w: 7680, h: 4320 }];
const area = z => z.w * z.h;

/** Mọi bộ vùng phải: hợp lệ theo main, khít kín (tổng diện tích = canvas), không chồng, id khác nhau, tên không rỗng. */
function mustTile(zones, size, label) {
  assert.ok(zones.length >= 1 && zones.length <= O.MAX_ZONES, label + ': số vùng 1…' + O.MAX_ZONES);
  for (const z of zones) assert.ok(O.checkZone(z, size).ok, label + ': vùng ' + z.id + ' hợp lệ theo main/outputs');
  assert.equal(zones.reduce((s, z) => s + area(z), 0), size.w * size.h, label + ': tổng diện tích = canvas (không hở)');
  assert.deepEqual(C.overlapPairs(zones), [], label + ': không chồng nhau');
  assert.equal(new Set(zones.map(z => z.id)).size, zones.length, label + ': id không trùng');
  assert.ok(zones.every(z => typeof z.name === 'string' && z.name.length > 0 && z.name.length <= C.NAME_MAX), label + ': tên hợp lệ');
}

// 1) Cánh–Giữa–Cánh: 3 vùng, hai cánh bằng nhau, cánh mặc định 20% bề ngang, cao bằng canvas
for (const s of SIZES) {
  const r = C.splitZones('wings', s); assert.ok(r.ok, 'wings ' + s.w + '×' + s.h);
  mustTile(r.zones, s, 'wings ' + s.w + '×' + s.h);
  const [a, m, b] = r.zones;
  assert.deepEqual([a.name, m.name, b.name], ['Cánh trái', 'Giữa', 'Cánh phải']);
  assert.equal(a.w, b.w, 'hai cánh bằng nhau'); assert.equal(a.x, 0); assert.equal(b.x + b.w, s.w);
  assert.equal(a.w, Math.max(16, Math.round(s.w * 0.2))); assert.ok(r.zones.every(z => z.y === 0 && z.h === s.h));
}
assert.deepEqual(C.splitZones('wings', { w: 1920, h: 1080 }).zones.map(z => [z.x, z.w]), [[0, 384], [384, 1152], [1536, 384]], 'số cụ thể 1920×1080');
assert.equal(C.splitZones('wings', { w: 1000, h: 100 }, { wing: 0.3 }).zones[0].w, 300, 'tuỳ chỉnh tỉ lệ cánh');
assert.equal(C.splitZones('wings', { w: 1000, h: 100 }, { wing: 0.99 }).zones[0].w, 450, 'cánh tối đa 45% (ép khoảng)');
assert.equal(C.splitZones('wings', { w: 1000, h: 100 }, { wing: -3 }).zones[0].w, 50, 'cánh tối thiểu 5%');
assert.equal(C.splitZones('wings', { w: 1000, h: 100 }, { wing: 'abc' }).zones[0].w, 200, 'giá trị lạ → mặc định 20%');

// 2) Trái–Phải
for (const s of SIZES) {
  const r = C.splitZones('lr', s); assert.ok(r.ok); mustTile(r.zones, s, 'lr ' + s.w);
  assert.deepEqual(r.zones.map(z => z.name), ['Trái', 'Phải']); assert.ok(Math.abs(r.zones[0].w - r.zones[1].w) <= 1, 'chia đôi (lệch ≤ 1 px)');
}
assert.deepEqual(C.splitZones('lr', { w: 1001, h: 100 }).zones.map(z => z.w), [501, 500], 'số lẻ: phần dư về bên trái, vẫn khít');
assert.equal(C.splitZones('lr', { w: 1000, h: 100 }, { left: 0.25 }).zones[0].w, 250);
assert.equal(C.splitZones('lr', { w: 1000, h: 100 }, { left: 5 }).zones[0].w, 900, 'trái tối đa 90%');

// 3) Dải chữ dưới
for (const s of SIZES) {
  const r = C.splitZones('bottom', s); assert.ok(r.ok); mustTile(r.zones, s, 'bottom ' + s.w);
  const [top, band] = r.zones; assert.deepEqual([top.name, band.name], ['Hình chính', 'Dải chữ']);
  assert.ok(top.w === s.w && band.w === s.w && top.x === 0 && band.x === 0 && top.y === 0 && band.y === top.h && band.y + band.h === s.h);
  assert.equal(band.h, Math.max(16, Math.round(s.h * 0.15)), 'dải chữ 15% bề cao, tối thiểu 16 px');
}
assert.equal(C.splitZones('bottom', { w: 1920, h: 1080 }, { band: 0.25 }).zones[1].h, 270);
assert.equal(C.splitZones('bottom', { w: 1920, h: 1000 }, { band: 0.9 }).zones[1].h, 500, 'dải tối đa 50% bề cao');

// 4) Lưới cột × hàng
for (const s of SIZES) for (const [c, r0] of [[1, 1], [2, 2], [3, 1], [1, 4], [4, 3], [6, 2], [12, 1], [1, 12], [3, 4]]) {
  const r = C.splitZones('grid', s, { cols: c, rows: r0 });
  if (s.w / c < 16 || s.h / r0 < 16) { assert.ok(!r.ok && r.error === 'SMALL', 'quá nhỏ ' + s.w + '×' + s.h + ' ' + c + 'x' + r0); continue; }
  assert.ok(r.ok, 'grid ' + s.w + '×' + s.h + ' ' + c + 'x' + r0); mustTile(r.zones, s, 'grid ' + c + 'x' + r0);
  assert.equal(r.zones.length, c * r0);
  const xs = new Set(r.zones.map(z => z.x)), ys = new Set(r.zones.map(z => z.y)); assert.equal(xs.size, c); assert.equal(ys.size, r0);
}
assert.deepEqual(C.splitZones('grid', { w: 1000, h: 100 }, { cols: 3, rows: 1 }).zones.map(z => [z.x, z.w]), [[0, 333], [333, 334], [667, 333]], 'phần dư rải đều, khít');
assert.deepEqual(C.splitZones('grid', { w: 1920, h: 1080 }, { cols: 2, rows: 2 }).zones.map(z => z.name), ['Ô 1.1', 'Ô 1.2', 'Ô 2.1', 'Ô 2.2'], 'đánh tên hàng.cột, theo hàng');
assert.deepEqual(C.splitZones('grid', { w: 1920, h: 1080 }, { cols: '3', rows: '2' }).zones.length, 6, 'nhận số dạng chuỗi (ô nhập)');
for (const bad of [{ cols: 0, rows: 2 }, { cols: 2, rows: -1 }, { cols: 1.5, rows: 2 }, { cols: 'x', rows: 2 }, {}, { cols: NaN, rows: 1 }, null, undefined]) assert.equal(C.splitZones('grid', { w: 1920, h: 1080 }, bad).error, 'BAD', 'cột/hàng sai: ' + JSON.stringify(bad));
assert.equal(C.splitZones('grid', { w: 1920, h: 1080 }, { cols: 4, rows: 4 }).error, 'TOO_MANY', '16 > 12 vùng');
assert.equal(C.splitZones('grid', { w: 1920, h: 1080 }, { cols: 13, rows: 1 }).error, 'TOO_MANY');
assert.ok(C.splitZones('grid', { w: 1920, h: 1080 }, { cols: 4, rows: 3 }).ok, 'đúng 12 vùng thì được');

// 5) lỗi chung
assert.equal(C.splitZones('abc', { w: 1920, h: 1080 }).error, 'KIND');
assert.equal(C.splitZones(undefined, { w: 1920, h: 1080 }).error, 'KIND');
for (const bad of [null, undefined, {}, { w: 'x', h: 5 }, 'abc']) assert.equal(C.splitZones('lr', bad).error, 'SIZE', 'canvas hỏng: ' + JSON.stringify(bad));
assert.equal(C.splitZones('wings', { w: 40, h: 1080 }).error, 'SMALL', 'canvas 40 px không chia được 3 vùng ≥ 16');
assert.equal(C.splitZones('wings', { w: 100, h: 100 }, { wing: 0.05 }).zones[0].w, 16, 'cánh nhỏ hơn 16 px thì nâng lên 16 px');
assert.equal(C.splitZones('bottom', { w: 1920, h: 30 }).error, 'SMALL', 'cao 30 px: dải chữ + hình chính không đủ 16 px mỗi vùng');
assert.deepEqual(C.splitZones('lr', { w: 1920, h: 1080 }, { left: 0.5 }), C.splitZones('lr', { w: 1920, h: 1080 }, { left: 0.5 }), 'cùng đầu vào → cùng kết quả');
for (const k of ['KIND', 'SIZE', 'BAD', 'TOO_MANY', 'SMALL']) assert.ok(/\S/.test(C.splitError(k)), 'có câu báo lỗi cho ' + k);
assert.ok(C.splitError('TOO_MANY').includes(String(C.MAX_ZONES)) && C.splitError('SMALL').includes(String(C.MIN_ZONE)), 'câu báo lỗi nêu đúng số giới hạn');
assert.deepEqual(C.SPLIT_KINDS, ['wings', 'lr', 'bottom', 'grid']);

// 6) applySplit / isPristine: chỉ thay vùng, giữ id + tên + canvas, không sửa bản gốc; lỗi thì trả lại bản cũ
{
  const d = C.newDraft([], () => 0.5);
  assert.ok(C.isPristine(d), 'bản mới = một vùng phủ kín');
  const snap = JSON.stringify(d);
  const r = C.applySplit(d, 'wings'); assert.ok(r.ok); assert.equal(JSON.stringify(d), snap, 'không sửa bản gốc');
  assert.equal(r.draft.id, d.id); assert.equal(r.draft.name, d.name); assert.deepEqual(r.draft.canvas, d.canvas); assert.equal(r.draft.zones.length, 3);
  assert.ok(!C.isPristine(r.draft), 'sau khi chia không còn là bản trống');
  assert.ok(!C.isPristine({ ...d, zones: [{ ...d.zones[0], w: 960 }] }), 'một vùng nhưng chưa phủ kín thì KHÔNG coi là trống');
  const bad = C.applySplit(r.draft, 'grid', { cols: 9, rows: 9 }); assert.ok(!bad.ok && bad.error === 'TOO_MANY' && bad.draft === r.draft, 'lỗi: giữ nguyên bản nháp');
  // chia xong rồi chia lại vẫn hợp lệ (id z1… bắt đầu lại, không dồn thêm)
  const again = C.applySplit(r.draft, 'grid', { cols: 2, rows: 2 }); assert.ok(again.ok); assert.deepEqual(again.draft.zones.map(z => z.id), ['z1', 'z2', 'z3', 'z4']);
  // sau khi chia, các thao tác cũ vẫn chạy: đổi cỡ canvas kẹp vùng, canon đổi (để biết là đã sửa)
  assert.notEqual(C.canon(r.draft), C.canon(d), 'canon khác → giao diện biết bản nháp đã thay đổi');
  const rz = C.resizeCanvas(r.draft, 1280, 720); assert.equal(rz.zones.length, 3); for (const z of rz.zones) assert.ok(O.checkZone(z, rz.canvas).ok, 'đổi cỡ canvas sau khi chia vẫn hợp lệ');
}

// 7) Qua main: lưu một bản chia nhanh → đủ vùng, khớp từng điểm ảnh (không bị bỏ vì "hỏng")
{
  for (const [kind, o, n] of [['wings', {}, 3], ['lr', {}, 2], ['bottom', {}, 2], ['grid', { cols: 4, rows: 3 }, 12]]) {
    const d = C.applySplit(C.newDraft([], () => 0.3), kind, o).draft;
    const m = O.normMap(d); assert.ok(m, kind + ': main nhận bản Map'); assert.equal(m.zones.length, n, kind + ': main giữ đủ ' + n + ' vùng');
    assert.deepEqual(m.zones.map(z => [z.x, z.y, z.w, z.h]), d.zones.map(z => [z.x, z.y, z.w, z.h]), kind + ': toạ độ không đổi qua main');
    const up = O.upsertMap([], d); assert.ok(up.ok, kind + ': upsertMap lưu được');
  }
}

console.log('mapled-presets-test: OK');
