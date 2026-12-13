'use strict';
// U7.4 (node) — hình của vùng LED (renderer/zoneshape.js + main/outputs.js + renderer/mapled-core.js).
// Kiểm: danh sách 10 hình, chuẩn hoá giá trị lạ -> chữ nhật, clip-path (đa giác nằm trong 0..100%, chạm đủ 4 cạnh, đối xứng với sao/tim),
// vẽ đường viền lên canvas giả, zone.shape đi qua normZone/normMap/upsertMap/effective/dự án (R2: dữ liệu cũ y nguyên), Hoàn tác/so sánh bản nháp của Map LED.
const assert = require('assert');
const ZS = require('../renderer/zoneshape');
const O = require('../main/outputs');
const C = require('../renderer/mapled-core');
const P = require('../main/project');

const IDS = ['rect', 'round', 'ellipse', 'hex', 'oct', 'tri', 'diamond', 'star', 'heart', 'lotus'];
assert.deepEqual([...ZS.IDS], IDS, 'đúng 10 hình theo thứ tự plan (chữ nhật đứng đầu)');
assert.equal(new Set(ZS.IDS).size, 10); assert.equal(ZS.DEFAULT, 'rect');
assert.ok(ZS.SHAPES.every(s => typeof s.name === 'string' && s.name.length > 0), 'mỗi hình có tên tiếng Việt');
assert.ok(Object.isFrozen(ZS.SHAPES) && Object.isFrozen(ZS.SHAPES[0]), 'danh sách bị đóng băng');
assert.deepEqual(O.ZONE_SHAPES.map(s => s.id), IDS, 'outputs.ZONE_SHAPES = danh sách dùng chung');

// ---- chuẩn hoá
for (const id of IDS) assert.equal(ZS.normShape(id), id);
for (const bad of [undefined, null, 0, 1, true, {}, [], '', ' hex', 'HEX', 'Hex', 'circle', 'rect ', '__proto__', 'constructor']) assert.equal(ZS.normShape(bad), 'rect', 'lạ -> rect: ' + JSON.stringify(bad));

// ---- clip-path
assert.equal(ZS.clipPath('rect'), ''); assert.equal(ZS.clipPath(undefined), ''); assert.equal(ZS.clipPath('xyz'), ''); assert.equal(ZS.clipPath('__proto__'), '');
assert.equal(ZS.clipPath('ellipse'), 'ellipse(50% 50% at 50% 50%)');
assert.equal(ZS.clipPath('round'), 'inset(0 round ' + ZS.ROUND_PCT + '%)');
const COUNT = { hex: 6, oct: 8, tri: 3, diamond: 4, star: 10, heart: 48, lotus: 80 };
const parsePoly = s => { const m = /^polygon\((.+)\)$/.exec(s); assert.ok(m, 'dạng polygon(...): ' + s.slice(0, 40)); return m[1].split(',').map(p => p.trim().split(/\s+/).map(v => { assert.ok(/^-?\d+(\.\d+)?%$/.test(v), 'giá trị %: ' + v); return parseFloat(v); })); };
for (const [id, n] of Object.entries(COUNT)) {
  const pts = parsePoly(ZS.clipPath(id)); assert.equal(pts.length, n, id + ': số đỉnh');
  assert.ok(pts.every(([x, y]) => x >= 0 && x <= 100 && y >= 0 && y <= 100), id + ': mọi đỉnh nằm trong khung 0..100%');
  assert.equal(Math.min(...pts.map(p => p[0])), 0, id + ': chạm cạnh trái'); assert.equal(Math.max(...pts.map(p => p[0])), 100, id + ': chạm cạnh phải');
  assert.equal(Math.min(...pts.map(p => p[1])), 0, id + ': chạm cạnh trên'); assert.equal(Math.max(...pts.map(p => p[1])), 100, id + ': chạm cạnh dưới');
}
// đối xứng trái-phải: với mỗi đỉnh (x,y) có đỉnh (100-x, y) (sai số làm tròn 0.5%)
for (const id of ['hex', 'oct', 'tri', 'diamond', 'star', 'heart', 'lotus']) {
  const pts = parsePoly(ZS.clipPath(id));
  for (const [x, y] of pts) assert.ok(pts.some(([a, b]) => Math.abs(a - (100 - x)) < 0.6 && Math.abs(b - y) < 0.6), id + ': đối xứng trái-phải tại (' + x + ',' + y + ')');
}
// sao: đỉnh trên cùng ở giữa, 5 đỉnh ngoài + 5 đỉnh trong; tam giác: đỉnh ở giữa trên; tim: có chỗ lõm ở giữa trên
const star = parsePoly(ZS.clipPath('star')); assert.ok(Math.abs(star[0][0] - 50) < 0.6 && star[0][1] === 0, 'sao: đỉnh đầu ở giữa phía trên');
assert.deepEqual(parsePoly(ZS.clipPath('tri')), [[50, 0], [100, 100], [0, 100]]);
const heart = parsePoly(ZS.clipPath('heart')), mid = heart.filter(([x]) => Math.abs(x - 50) < 3), topMid = Math.min(...mid.map(p => p[1]));
assert.ok(topMid > 8 && topMid < 40, 'tim: giữa phía trên bị lõm xuống (y=' + topMid + ')');
// clipPath không có ký tự lạ có thể chèn CSS
for (const id of IDS) assert.ok(!/[;{}<>"']/.test(ZS.clipPath(id)), id + ': chuỗi CSS sạch');

// ---- unitPoints trả bản sao
assert.equal(ZS.unitPoints('rect'), null); assert.equal(ZS.unitPoints('ellipse'), null); assert.equal(ZS.unitPoints('xx'), null);
const u = ZS.unitPoints('hex'); u[0][0] = 99; assert.equal(ZS.unitPoints('hex')[0][0], 0.25, 'sửa bản sao không đổi gốc');

// ---- applyClip
{ const st = { clipPath: 'x' }; ZS.applyClip(st, 'hex'); assert.ok(st.clipPath.startsWith('polygon(')); ZS.applyClip(st, 'rect'); assert.equal(st.clipPath, ''); ZS.applyClip(null, 'hex'); }

// ---- tracePath (canvas giả)
{
  const rec = () => { const c = []; const ctx = new Proxy({}, { get: (_, k) => (...a) => { c.push([k, ...a]); } }); return { ctx, c }; };
  let r = rec(); ZS.tracePath(r.ctx, 'rect', 1, 2, 30, 40); assert.deepEqual(r.c.map(x => x[0]), ['beginPath', 'rect']);
  r = rec(); ZS.tracePath(r.ctx, 'ellipse', 0, 0, 100, 50); assert.deepEqual(r.c[1].slice(0, 3), ['ellipse', 50, 25]);
  r = rec(); ZS.tracePath(r.ctx, 'round', 0, 0, 100, 100); assert.equal(r.c.filter(x => x[0] === 'ellipse').length, 4, 'bo góc: 4 cung');
  for (const [id, n] of Object.entries(COUNT)) { r = rec(); ZS.tracePath(r.ctx, id, 10, 20, 200, 100); assert.equal(r.c.filter(x => x[0] === 'moveTo' || x[0] === 'lineTo').length, n, id + ': số đỉnh vẽ'); assert.equal(r.c[r.c.length - 1][0], 'closePath'); }
  r = rec(); ZS.tracePath(r.ctx, 'tri', 10, 20, 200, 100); assert.deepEqual(r.c[1], ['moveTo', 110, 20], 'toạ độ = x + u*w, y + v*h');
}

// ---- main/outputs.normZone / normMap / upsertMap / effective
const size = { w: 1920, h: 1080 };
const base = { id: 'z1', name: 'Giữa', x: 100, y: 100, w: 400, h: 300 };
assert.deepEqual(O.normZone(base, size), base, 'vùng cũ (không shape) giữ nguyên dạng');
assert.deepEqual(O.normZone({ ...base, shape: 'rect' }, size), base, 'shape rect không ghi vào dữ liệu');
assert.deepEqual(O.normZone({ ...base, shape: 'nonsense' }, size), base, 'hình lạ -> bỏ, không ném lỗi (R4)');
assert.deepEqual(O.normZone({ ...base, shape: 'HEX' }, size), base, 'phân biệt hoa/thường');
for (const id of IDS.slice(1)) assert.equal(O.normZone({ ...base, shape: id }, size).shape, id);
assert.equal(O.normZone({ ...base, shape: 'heart', w: 4 }, size), null, 'vùng nhỏ hơn 16 px vẫn bị loại dù có hình');
assert.equal(O.shapeClip('star'), ZS.clipPath('star'));

const map = { id: 'm1', name: 'Sân khấu', canvas: size, zones: [{ ...base, shape: 'ellipse' }, { id: 'z2', name: 'B', x: 600, y: 100, w: 300, h: 300 }, { id: 'z3', name: 'C', x: 1000, y: 100, w: 300, h: 300, shape: 'star' }] };
const nm = O.normMap(map);
assert.deepEqual(nm.zones.map(z => z.shape), ['ellipse', undefined, 'star']); assert.ok(!('shape' in nm.zones[1]), 'vùng chữ nhật không có khoá shape');
assert.deepEqual(O.normMap(nm), nm, 'chuẩn hoá hai lần = một lần');
const up = O.upsertMap([], nm); const lst = Array.isArray(up) ? up : up.maps || up.list || up;
assert.equal(O.normMaps(lst)[0].zones[2].shape, 'star', 'qua normMaps/upsertMap vẫn còn hình');
const eff = O.effective({ mode: 'auto' }, O.normMaps(lst), nm.id);
assert.deepEqual(eff.zones.map(z => z.shape), ['ellipse', undefined, 'star'], 'effective() giao hình cho bộ vẽ');
const old = O.effective({ mode: 'custom', w: 1920, h: 1080 }, [], null); assert.ok(old.zones.every(z => !('shape' in z)), 'không Map: vùng toàn canvas không có hình');

// ---- dự án (*.ytp.json): có hình thì giữ; file cũ không có thì y nguyên
{
  const out = P.sanitizeAll({ ledMaps: [map] });
  assert.deepEqual(out.ledMaps[0].zones.map(z => z.shape), ['ellipse', undefined, 'star'], 'dự án giữ hình vùng');
  const oldMap = { id: 'm0', name: 'Cũ', canvas: size, zones: [base] };
  assert.deepEqual(P.sanitizeAll({ ledMaps: [oldMap] }).ledMaps[0], O.normMap(oldMap)); assert.ok(!('shape' in P.sanitizeAll({ ledMaps: [oldMap] }).ledMaps[0].zones[0]));
}

// ---- Map LED (mapled-core): bản nháp, so sánh, Hoàn tác
assert.equal(C.shapeOf({ shape: 'hex' }), 'hex'); assert.equal(C.shapeOf({}), 'rect'); assert.equal(C.shapeOf(null), 'rect'); assert.equal(C.shapeOf({ shape: 'zz' }), 'rect');
assert.deepEqual(C.ZONE_SHAPES.map(s => s.id), IDS);
const d = C.draftOf(nm); assert.deepEqual(d.zones.map(z => z.shape), ['ellipse', undefined, 'star'], 'draftOf giữ hình'); assert.ok(!('shape' in d.zones[1]));
const d2 = JSON.parse(JSON.stringify(d)); d2.zones[1].shape = 'tri';
assert.notEqual(C.canon(d), C.canon(d2), 'đổi hình = bản nháp có thay đổi chưa lưu');
const d3 = JSON.parse(JSON.stringify(d)); d3.zones[0].shape = 'rect'; assert.notEqual(C.canon(d), C.canon(d3));
const d4 = JSON.parse(JSON.stringify(d)); d4.zones[1].shape = 'rect'; assert.equal(C.canon(d), C.canon(d4), 'rect tường minh = không có hình (cùng bản nháp)');
assert.notEqual(C.snapOf(d), C.snapOf(d2), 'ảnh chụp Hoàn tác phân biệt hình');
const back = C.snapParse(C.snapOf(d)); assert.deepEqual(back.zones.map(z => z.shape), ['ellipse', undefined, 'star'], 'snapParse trả lại hình');
// ảnh chụp cũ (6 phần tử, không hình) vẫn đọc được; ảnh chụp 7 phần tử với hình lạ -> bỏ hình
assert.deepEqual(C.snapParse('{"c":[1920,1080],"z":[["a","A",0,0,100,100]]}').zones[0], { id: 'a', name: 'A', x: 0, y: 0, w: 100, h: 100 });
assert.ok(!('shape' in C.snapParse('{"c":[1920,1080],"z":[["a","A",0,0,100,100,"zzz"]]}').zones[0]));
assert.equal(C.snapParse('{"c":[1920,1080],"z":[["a","A",0,0,100]]}'), null, 'thiếu số -> hỏng');
assert.equal(C.snapParse('{"c":[1920,1080],"z":[["a","A",0,0,100,100,"hex","thừa"]]}'), null, 'thừa phần tử -> hỏng');
{ const h = C.histNew(), b = C.snapOf(d); C.histPush(h, b); const cur = C.snapOf(d2); const s = C.histUndo(h, cur); assert.equal(s, b); assert.equal(C.snapParse(s).zones[1].shape, undefined, 'Hoàn tác trả hình cũ'); assert.equal(C.histRedo(h, s), cur); }
// dời/căn/đổi cỡ giữ hình
const mv = C.moveZone(d.zones[2], 50, 50, size); assert.equal(mv.shape, 'star');
assert.equal(C.alignZones(d.zones, ['z1', 'z3'], 'top', size).find(z => z.id === 'z3').shape, 'star');
assert.equal(C.resizeZone(d.zones[0], 'se', 20, 20, size).shape, 'ellipse');
console.log('outputs-shape-test: OK');
