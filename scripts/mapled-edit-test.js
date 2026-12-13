'use strict';
// U7.3 (node) — công cụ chỉnh sửa của Map LED (renderer/mapled-core.js).
// U7.3.a: mức zoom (bước +/−, trần theo cỡ canvas), bước thước, vạch thước, lưới 8/16/32 và hít lưới khi dời/đổi cỡ.
// U7.3.b: khung bao, căn 6 kiểu, chia đều ngang/dọc, dời nhóm, chọn khung, lịch sử Hoàn tác/Làm lại.
const assert = require('assert');
const C = require('../renderer/mapled-core');
const O = require('../main/outputs');
const Z = (id, x, y, w, h) => ({ id, name: id, x, y, w, h });
const S = { w: 1920, h: 1080 };

// ---- zoom
assert.deepEqual([...C.ZOOM_LEVELS], [10, 25, 50, 75, 100, 150, 200, 300, 400, 800]);
assert.equal(C.zoomMax(S), 800); assert.equal(C.zoomMax({ w: 7680, h: 4320 }), 416, '8K: khung xem ≤ 32000 px → trần 416%');
assert.equal(C.zoomMax({ w: 16384, h: 100 }), 195, 'canvas rất rộng: trần thấp hơn'); assert.equal(C.zoomMax({ w: 100000, h: 100 }), 32);
for (const [v, want] of [[100, 100], [5, 10], [9999, 800], ['150', 150], [37.6, 38], ['abc', 100], [null, 100], [undefined, 100], [NaN, 100], [Infinity, 100]]) assert.equal(C.clampZoom(v, S), want, 'clampZoom(' + v + ')');
assert.equal(C.clampZoom(800, { w: 7680, h: 4320 }), 416, 'kẹp theo trần của canvas lớn');
assert.equal(C.zoomStep(100, 1, S), 150); assert.equal(C.zoomStep(100, -1, S), 75);
assert.equal(C.zoomStep(42, 1, S), 50, 'từ mức giữa các bậc → bậc kế tiếp'); assert.equal(C.zoomStep(42, -1, S), 25);
assert.equal(C.zoomStep(10, -1, S), 10, 'đã nhỏ nhất thì giữ'); assert.equal(C.zoomStep(800, 1, S), 800, 'đã lớn nhất thì giữ');
{ const big = { w: 7680, h: 4320 }; assert.ok(C.zoomStep(400, 1, big) <= C.zoomMax(big), 'không vượt trần'); assert.equal(C.zoomStep(300, 1, big), 400); }
assert.equal(C.zoomStep('x', 1, S), 150, 'số lạ → coi như 100%');
{ let v = 10, n = 0; while (n++ < 30) { const nx = C.zoomStep(v, 1, S); if (nx === v) break; assert.ok(nx > v); v = nx; } assert.equal(v, 800, 'bấm + liên tục tới đúng 800'); n = 0; while (n++ < 30) { const nx = C.zoomStep(v, -1, S); if (nx === v) break; assert.ok(nx < v); v = nx; } assert.equal(v, 10, 'bấm − liên tục về đúng 10'); }

// ---- thước
assert.equal(C.rulerStep(1), 100, '1:1 → mỗi 100 px một vạch (≥ 60 px màn hình)'); assert.equal(C.rulerStep(0.5), 200); assert.equal(C.rulerStep(0.25), 500); assert.equal(C.rulerStep(8), 10);
assert.equal(C.rulerStep(0.01), 5000, 'thu rất nhỏ → bước lớn nhất'); assert.equal(C.rulerStep('x'), 100); assert.equal(C.rulerStep(1, 30), 50, 'khoảng cách tối thiểu tuỳ chỉnh');
for (const k of [0.1, 0.2, 0.33, 0.5, 1, 2, 4, 8]) { const s = C.rulerStep(k); assert.ok(s * k >= 60 || s === 5000, 'bước thước đủ thưa ở k=' + k); }
assert.deepEqual(C.rulerTicks(1000, 200), [0, 200, 400, 600, 800, 1000]); assert.deepEqual(C.rulerTicks(1080, 500), [0, 500, 1000]); assert.deepEqual(C.rulerTicks(0, 100), [0]);
assert.ok(C.rulerTicks(16384, 1).length <= 2001, 'trần số vạch (không treo giao diện)');

// ---- lưới
assert.deepEqual([...C.GRID_STEPS], [0, 8, 16, 32]);
for (const [v, want] of [[8, 8], ['16', 16], [32, 32], [0, 0], [10, 0], [-8, 0], ['abc', 0], [null, 0], [undefined, 0], [NaN, 0]]) assert.equal(C.normGrid(v), want, 'normGrid(' + v + ')');
assert.deepEqual(C.gridSnapMove(Z('a', 21, 35, 200, 100), 16, S), Z('a', 16, 32, 200, 100), 'góc trái-trên làm tròn vào lưới 16');
assert.deepEqual(C.gridSnapMove(Z('a', 27, 5, 200, 100), 16, S), Z('a', 32, 0, 200, 100));
assert.deepEqual(C.gridSnapMove(Z('a', 21, 35, 200, 100), 0, S), Z('a', 21, 35, 200, 100), 'lưới tắt: giữ nguyên');
assert.deepEqual(C.gridSnapMove(Z('a', 21, 35, 200, 100), 7, S), Z('a', 21, 35, 200, 100), 'bước lạ coi như tắt');
assert.deepEqual(C.gridSnapMove(Z('a', 1915, 1075, 100, 100), 32, S), Z('a', 1820, 980, 100, 100), 'không ra ngoài canvas sau khi hít (kẹp trong)');
assert.deepEqual(C.gridSnapResize(Z('a', 100, 100, 203, 201), 'se', 16, S), Z('a', 100, 100, 204, 204), 'mép phải-dưới (303, 301) → (304, 304)');
assert.deepEqual(C.gridSnapResize(Z('a', 101, 99, 200, 200), 'nw', 8, S), Z('a', 104, 96, 197, 203), 'chỉ mép trái và trên hít; mép phải/dưới đứng yên (301, 299)');
assert.deepEqual(C.gridSnapResize(Z('a', 101, 99, 200, 200), 'e', 8, S), Z('a', 101, 99, 203, 200), 'đổi cỡ chỉ chạm mép đang kéo (301 → 304)');
assert.equal(C.gridSnapResize(Z('a', 100, 100, 20, 20), 'w', 32, S).w >= C.MIN_ZONE, true, 'giữ MIN_ZONE');
assert.deepEqual(C.gridSnapResize(Z('a', 100, 100, 200, 200), 'se', 0, S), Z('a', 100, 100, 200, 200), 'lưới tắt: giữ nguyên');
// mọi kết quả đều hợp lệ theo main
{
  let seed = 11; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i < 600; i++) {
    const size = { w: 64 + Math.floor(rnd() * 3000), h: 64 + Math.floor(rnd() * 2000) };
    const z = C.clampZone(Z('a', Math.floor(rnd() * size.w), Math.floor(rnd() * size.h), 16 + Math.floor(rnd() * 800), 16 + Math.floor(rnd() * 600)), size);
    const g = [8, 16, 32][i % 3], hd = ['n', 's', 'e', 'w', 'ne', 'nw', 'se', 'sw'][i % 8];
    assert.ok(O.checkZone(C.gridSnapMove(z, g, size), size).ok, 'gridSnapMove hợp lệ');
    assert.ok(O.checkZone(C.gridSnapResize(C.resizeZone(z, hd, Math.floor(rnd() * 200) - 100, Math.floor(rnd() * 200) - 100, size), hd, g, size), size).ok, 'gridSnapResize hợp lệ');
  }
}

// ================================================================ U7.3.b
const ids = zs => zs.map(z => z.id).join(',');
const geo = zs => zs.map(z => [z.id, z.x, z.y, z.w, z.h]);
const G = [Z('a', 100, 100, 200, 100), Z('b', 400, 300, 100, 200), Z('c', 900, 50, 300, 150), Z('d', 0, 0, 50, 50)];

// ---- khung bao
assert.deepEqual(C.bbox(G, ['a', 'b']), { x: 100, y: 100, w: 400, h: 400 }); assert.deepEqual(C.bbox(G, ['a']), { x: 100, y: 100, w: 200, h: 100 });
assert.equal(C.bbox(G, []), null); assert.equal(C.bbox(G, ['zzz']), null); assert.equal(C.bbox([], ['a']), null); assert.equal(C.bbox(null, ['a']), null);

// ---- căn (theo khung bao của vùng đang chọn; vùng khác đứng yên)
const al = (k, sel) => geo(C.alignZones(G, sel, k, S));
assert.deepEqual(al('left', ['a', 'b', 'c']), [['a', 100, 100, 200, 100], ['b', 100, 300, 100, 200], ['c', 100, 50, 300, 150], ['d', 0, 0, 50, 50]], 'căn trái: theo mép trái của vùng trái nhất (a = 100), d không đổi');
assert.deepEqual(al('right', ['a', 'b']).slice(0, 2), [['a', 300, 100, 200, 100], ['b', 400, 300, 100, 200]], 'căn phải: mép phải chung = 500');
assert.deepEqual(al('hcenter', ['a', 'b']).slice(0, 2), [['a', 200, 100, 200, 100], ['b', 250, 300, 100, 200]], 'giữa ngang: tâm khung bao x = 300');
assert.deepEqual(al('top', ['a', 'b', 'c']).map(q => q[2]), [50, 50, 50, 0], 'căn trên = 50');
assert.deepEqual(al('bottom', ['a', 'b']).slice(0, 2), [['a', 100, 400, 200, 100], ['b', 400, 300, 100, 200]], 'căn dưới: mép dưới chung = 500');
assert.deepEqual(al('vmiddle', ['a', 'b']).slice(0, 2), [['a', 100, 250, 200, 100], ['b', 400, 200, 100, 200]], 'giữa dọc: tâm khung bao y = 300');
for (const k of C.ALIGN_KINDS) { const out = C.alignZones(G, ['a', 'b', 'c'], k, S); assert.ok(out.every((z, i) => z.w === G[i].w && z.h === G[i].h && z.name === G[i].name), 'căn không đổi cỡ/tên: ' + k); assert.equal(G[0].x, 100, 'không sửa mảng cũ'); }
assert.strictEqual(C.alignZones(G, ['a'], 'left', S), G, 'chỉ 1 vùng: trả lại đúng mảng cũ'); assert.strictEqual(C.alignZones(G, ['a', 'b'], 'giữa', S), G, 'kiểu lạ: giữ nguyên');
assert.strictEqual(C.alignZones(G, [], 'left', S), G); assert.strictEqual(C.alignZones(G, ['a', 'zzz'], 'left', S), G, 'id lạ không tính là vùng thứ hai');
{ const once = C.alignZones(G, ['a', 'b', 'c'], 'hcenter', S); assert.deepEqual(geo(C.alignZones(once, ['a', 'b', 'c'], 'hcenter', S)), geo(once), 'căn hai lần = một lần (idempotent)'); }

// ---- chia đều
const dist = (zs, sel, ax) => C.distributeZones(zs, sel, ax, S);
{
  const r = dist(G, ['a', 'b', 'c'], 'h'), by = id => r.find(z => z.id === id);
  assert.equal(by('a').x, 100, 'vùng đầu đứng yên'); assert.equal(by('c').x, 900, 'vùng cuối đứng yên');
  const gap1 = by('b').x - (by('a').x + by('a').w), gap2 = by('c').x - (by('b').x + by('b').w); assert.equal(gap1, gap2, 'hai khoảng hở bằng nhau (' + gap1 + ')'); assert.equal(gap1, 250, '(1200 − 100 − (200 + 100 + 300)) / 2 = 250');
  assert.deepEqual(r.find(z => z.id === 'd'), G[3], 'vùng không chọn giữ nguyên'); assert.deepEqual([by('b').y, by('b').w, by('b').h], [300, 100, 200], 'chỉ đổi trục x');
}
{ const r = dist(G, ['c', 'a', 'b'], 'h'); assert.deepEqual(geo(r), geo(dist(G, ['a', 'b', 'c'], 'h')), 'thứ tự id đưa vào không ảnh hưởng (sắp theo vị trí)'); }
{ const r = dist(G, ['a', 'b', 'c'], 'v'), by = id => r.find(z => z.id === id); assert.equal(by('c').y, 50, 'đầu (c: y=50) đứng yên'); assert.equal(by('b').y, 300, 'cuối (b: y=300) đứng yên'); const gap = by('a').y - (by('c').y + by('c').h); assert.equal(by('b').y - (by('a').y + by('a').h), gap, 'khoảng hở dọc bằng nhau'); }
assert.strictEqual(dist(G, ['a', 'b'], 'h'), G, '2 vùng: không chia đều'); assert.strictEqual(dist(G, ['a', 'b', 'c'], 'x'), G, 'trục lạ');
{ // phần dư làm tròn: 3 vùng 100 px trong 1000 px → khoảng hở lệch tối đa 1 px; 5 vùng: tổng vẫn khít
  const zs = [Z('p', 0, 0, 100, 100), Z('q', 111, 0, 100, 100), Z('r', 222, 0, 100, 100), Z('s', 333, 0, 100, 100), Z('t', 900, 0, 100, 100)];
  const r = dist(zs, ['p', 'q', 'r', 's', 't'], 'h'), gaps = []; for (let i = 1; i < r.length; i++) gaps.push(r[i].x - (r[i - 1].x + r[i - 1].w));
  assert.ok(Math.max(...gaps) - Math.min(...gaps) <= 1, 'lệch tối đa 1 px: ' + gaps); assert.equal(r[0].x, 0); assert.equal(r[4].x, 900);
}
{ // vùng chồng nhau (khoảng hở âm) vẫn hợp lệ, không ra ngoài canvas
  const zs = [Z('p', 0, 0, 600, 100), Z('q', 100, 0, 600, 100), Z('r', 400, 0, 600, 100)]; const r = dist(zs, ['p', 'q', 'r'], 'h'); assert.ok(r.every(z => O.checkZone(z, S).ok), 'hợp lệ khi chồng nhau');
}

// ---- dời nhóm
{
  const r = C.moveGroup(G, ['a', 'b'], 50, -30, S), by = id => r.find(z => z.id === id);
  assert.deepEqual([by('a').x, by('a').y, by('b').x, by('b').y], [150, 70, 450, 270], 'cả nhóm cùng độ dời'); assert.deepEqual(by('c'), G[2]); assert.deepEqual(by('d'), G[3]);
  const L = C.moveGroup(G, ['a', 'b'], -9999, -9999, S); assert.equal(Math.min(...L.filter(z => z.id === 'a' || z.id === 'b').map(z => z.x)), 0, 'kẹp trái theo khung bao'); assert.equal(Math.min(...L.filter(z => z.id === 'a' || z.id === 'b').map(z => z.y)), 0);
  assert.equal(L.find(z => z.id === 'b').x - L.find(z => z.id === 'a').x, 300, 'giữ vị trí tương đối khi bị kẹp');
  const R = C.moveGroup(G, ['b', 'c'], 99999, 99999, S); assert.equal(Math.max(...R.filter(z => z.id === 'b' || z.id === 'c').map(z => z.x + z.w)), 1920, 'kẹp phải'); assert.equal(Math.max(...R.filter(z => z.id === 'b' || z.id === 'c').map(z => z.y + z.h)), 1080, 'kẹp dưới');
  assert.strictEqual(C.moveGroup(G, ['zzz'], 5, 5, S), G, 'id lạ: giữ nguyên');
}

// ---- chọn khung
assert.deepEqual(C.pickRect(G, { x1: 0, y1: 0, x2: 120, y2: 120 }), ['a', 'd'], 'chạm vùng a (100..300) và d (0..50)');
assert.deepEqual(C.pickRect(G, { x1: 120, y1: 120, x2: 0, y2: 0 }), ['a', 'd'], 'kéo ngược chiều vẫn đúng');
assert.deepEqual(C.pickRect(G, { x1: 300, y1: 100, x2: 400, y2: 300 }), [], 'chỉ chạm mép (a kết thúc ở 300, b bắt đầu ở 400) thì không tính'); assert.deepEqual(C.pickRect(G, { x1: 0, y1: 0, x2: 1920, y2: 1080 }), ['a', 'b', 'c', 'd']);
assert.deepEqual(C.pickRect(G, { x1: 5, y1: 5, x2: 5, y2: 5 }), ['d'], 'bấm một điểm trong vùng'); assert.deepEqual(C.pickRect(null, { x1: 0, y1: 0, x2: 9, y2: 9 }), []);

// ---- lịch sử Hoàn tác / Làm lại
{
  const d0 = { canvas: S, zones: [Z('a', 0, 0, 100, 100)] }, d1 = { canvas: S, zones: [Z('a', 10, 0, 100, 100)] }, d2 = { canvas: S, zones: [Z('a', 10, 20, 100, 100), Z('b', 0, 0, 50, 50)] };
  const s0 = C.snapOf(d0), s1 = C.snapOf(d1), s2 = C.snapOf(d2); assert.notEqual(s0, s1);
  const back = C.snapParse(s2); assert.deepEqual(back, { canvas: S, zones: d2.zones }, 'ảnh chụp → dữ liệu khớp từng trường');
  const h = C.histNew(); assert.equal(C.histUndo(h, s0), null, 'chưa có gì: không hoàn tác'); assert.equal(C.histRedo(h, s0), null);
  C.histPush(h, s0); C.histPush(h, s1);                       // sửa 0→1, 1→2
  assert.equal(C.histUndo(h, s2), s1, 'hoàn tác 1: về trạng thái 1'); assert.equal(C.histUndo(h, s1), s0, 'hoàn tác 2: về trạng thái 0'); assert.equal(C.histUndo(h, s0), null, 'hết bước');
  assert.equal(C.histRedo(h, s0), s1, 'làm lại 1'); assert.equal(C.histRedo(h, s1), s2, 'làm lại 2'); assert.equal(C.histRedo(h, s2), null);
  C.histUndo(h, s2); assert.equal(h.redo.length, 1); C.histPush(h, s0); assert.equal(h.redo.length, 0, 'sửa mới thì bỏ chuỗi Làm lại');
  const h2 = C.histNew(); C.histPush(h2, s0); C.histPush(h2, s0); assert.equal(h2.undo.length, 1, 'trùng ảnh chụp trên cùng thì không ghi thêm');
  const h3 = C.histNew(); for (let i = 0; i < C.HIST_MAX + 30; i++) C.histPush(h3, C.snapOf({ canvas: S, zones: [Z('a', i, 0, 100, 100)] })); assert.equal(h3.undo.length, C.HIST_MAX, 'tối đa ' + C.HIST_MAX + ' bước');
  assert.equal(C.snapParse(C.snapOf({ canvas: S, zones: [Z('a', 9, 9, 99, 99)] })).zones[0].x, 9, 'bước cũ nhất bị bỏ trước, bước mới nhất còn');
}
for (const bad of ['', 'x', '{}', '{"c":[1],"z":[]}', '{"c":[1920,1080],"z":[["a","a",1,2,3]]}', '{"c":[1920,1080],"z":[[1,"a",1,2,3,4]]}', '{"c":["1","2"],"z":[]}', 'null', undefined, 5]) assert.equal(C.snapParse(bad), null, 'ảnh chụp hỏng bị từ chối: ' + bad);
{ // mọi kết quả căn/chia đều/dời nhóm đều hợp lệ theo main
  let seed = 5; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i < 400; i++) {
    const size = { w: 200 + Math.floor(rnd() * 3000), h: 200 + Math.floor(rnd() * 2000) }, n = 3 + Math.floor(rnd() * 5);
    const zs = Array.from({ length: n }, (_, j) => C.clampZone(Z('z' + j, Math.floor(rnd() * size.w), Math.floor(rnd() * size.h), 16 + Math.floor(rnd() * 600), 16 + Math.floor(rnd() * 400)), size)), sel = zs.map(z => z.id);
    const k = C.ALIGN_KINDS[i % 6], out = [C.alignZones(zs, sel, k, size), C.distributeZones(zs, sel, i % 2 ? 'h' : 'v', size), C.moveGroup(zs, sel, Math.floor(rnd() * 800) - 400, Math.floor(rnd() * 800) - 400, size)];
    for (const r of out) assert.ok(r.every(z => O.checkZone(z, size).ok) && r.length === zs.length && ids(r) === ids(zs), 'kết quả hợp lệ (vòng ' + i + ')');
  }
}

console.log('mapled-edit-test: OK');
