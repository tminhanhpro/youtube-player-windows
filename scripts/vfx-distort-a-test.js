'use strict';
// U9.3 (node) — nhóm «Biến dạng (A)» của Video FX (renderer/vfx-distort-a.js): 6 hiệu ứng đã đăng ký; công thức tham chiếu CPU kiểm bằng số có đáp án biết trước;
// tham số mặc định / kẹp khoảng; điểm lấy mẫu luôn hợp lệ; nối dây tv.html. (GPU so với CPU từng điểm ảnh: vfx-distort-a-ui-test.)
const assert = require('assert'), fs = require('fs'), path = require('path');
const V = require('../renderer/vfx'), D = require('../renderer/vfx-distort-a');
const read = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
const A = (id, uv, p, env) => D.apply(id, uv, p, env);
const near = (a, b, m) => a && b && a.length === b.length && a.every((v, i) => Math.abs(v - b[i]) <= (m || 1e-9));

// ---- đăng ký
const WANT = ['mirror', 'tile', 'pixelate', 'zoomrotate', 'crop', 'shake'];
assert.deepEqual(D.IDS, WANT, '6 hiệu ứng đúng thứ tự'); assert.deepEqual(V.list().map(d => d.id), WANT, 'đã đăng ký đủ vào sổ');
for (const d of V.list()) {
  assert.equal(d.group, 'distort', d.id); assert.ok(d.name && d.params.length >= 1 && d.params.length <= 8, d.id);
  assert.equal(d.animated, d.id === 'shake', d.id + ': chỉ Rung là hiệu ứng động');
  assert.ok(d.glsl.includes('texture(uTex') || d.glsl.includes('sampleEdge('), d.id + ' lấy mẫu từ uTex');
  assert.equal(typeof D.ref[d.id], 'function', d.id + ' có bản tham chiếu CPU');
  const f = V.fragSource(d); assert.ok(f.includes(d.glsl)); if (d.lib) assert.ok(f.indexOf(d.lib) < f.indexOf('vec4 fx(') && f.indexOf('uniform sampler2D uTex') < f.indexOf(d.lib), d.id + ': hàm phụ nằm sau uniform, trước fx');
  for (const q of d.params) assert.ok(q.def >= q.min && q.def <= q.max && q.label, d.id + '.' + q.key);
  // mặc định: điểm lấy mẫu hữu hạn trong [0,1] (hoặc null = trong suốt) trên lưới điểm
  for (const u of [0.01, 0.2, 0.5, 0.77, 0.99]) for (const v of [0.01, 0.3, 0.5, 0.88, 0.99]) { const s = A(d.id, [u, v], {}, { aspect: 16 / 9, t: 1.234 }); assert.ok(s === null || (s.length === 2 && s.every(x => Number.isFinite(x) && x >= 0 && x <= 1)), d.id + ' ' + [u, v] + ' ' + s); }
}
for (const id of ['zoomrotate', 'shake']) assert.ok(V.get(id).lib.includes('sampleEdge') && V.get(id).params.some(q => q.key === 'edge'), id + ' dùng edge');
assert.equal(A('khong-co', [0.5, 0.5]), undefined);

// ---- mirror: đáp án biết trước
assert.ok(near(A('mirror', [0.8, 0.3]), [0.2, 0.3]), 'mode 0 Trái→Phải'); assert.ok(near(A('mirror', [0.2, 0.3]), [0.2, 0.3]), 'mode 0: nửa trái giữ nguyên');
assert.ok(near(A('mirror', [0.2, 0.3], { mode: 1 }), [0.8, 0.3]), 'mode 1 Phải→Trái'); assert.ok(near(A('mirror', [0.8, 0.3], { mode: 1 }), [0.8, 0.3]));
assert.ok(near(A('mirror', [0.3, 0.8], { mode: 2 }), [0.3, 0.2]), 'mode 2 Trên→Dưới'); assert.ok(near(A('mirror', [0.3, 0.2], { mode: 3 }), [0.3, 0.8]), 'mode 3 Dưới→Trên');
assert.ok(near(A('mirror', [0.9, 0.9], { mode: 4 }), [0.1, 0.1]), 'mode 4 bốn góc'); assert.ok(near(A('mirror', [0.9, 0.2], { mode: 4 }), [0.1, 0.2]));
assert.ok(near(A('mirror', [0.8, 0.3], { pos: 0.25 }), [0.3, 0.3]), 'trục lệch: gập lặp, không ra ngoài ảnh (2·0,25 − 0,8 = −0,3 → 0,3)');
assert.ok(near(A('mirror', [0.1, 0.3], { mode: 1, pos: 0.75 }), [0.6, 0.3]), 'phải→trái, trục 0,75 (1,5 − 0,1 = 1,4 → gập 0,6)');
assert.ok(near(A('mirror', [0.8, 0.3], { mode: 0.4 }), [0.2, 0.3]), 'mode làm tròn'); assert.ok(near(A('mirror', [0.8, 0.3], { mode: 99 }), A('mirror', [0.8, 0.3], { mode: 4 })), 'kẹp max');
for (let i = 0; i <= 20; i++) for (const m of [0, 1, 2, 3, 4]) for (const pos of [0.1, 0.5, 0.9]) { const s = A('mirror', [i / 20, 1 - i / 20], { mode: m, pos }); assert.ok(s.every(x => x >= -1e-12 && x <= 1 + 1e-12), 'mirror trong ảnh ' + m + ' ' + pos + ' ' + s); }

// ---- tile
assert.ok(near(A('tile', [0.75, 0.25]), [0.5, 0.5]), '2×2'); assert.ok(near(A('tile', [0.6, 0.1]), [0.2, 0.2]), 'ô trên-phải = nguyên ảnh thu nhỏ');
assert.ok(near(A('tile', [0.6, 0.1], { flip: 1 }), [0.8, 0.2]), 'ô lẻ lật gương theo ngang'); assert.ok(near(A('tile', [0.6, 0.6], { flip: 1 }), [0.8, 0.8]), 'ô lẻ cả hai chiều');
assert.ok(near(A('tile', [0.1, 0.1], { flip: 1 }), [0.2, 0.2]), 'ô chẵn không lật');
assert.ok(near(A('tile', [0.5, 0.5], { cols: 3, rows: 1 }), [0.5, 0.5]), '3×1: 0,5·3 = 1,5'); assert.ok(near(A('tile', [0.5, 0.5], { cols: 2.4 }), A('tile', [0.5, 0.5], { cols: 2 })), 'làm tròn 2,4 → 2');
assert.ok(near(A('tile', [0.5, 0.5], { cols: 2.6, rows: 1 }), A('tile', [0.5, 0.5], { cols: 3, rows: 1 })), 'làm tròn 2,6 → 3'); assert.ok(near(A('tile', [0.3, 0.3], { cols: 1, rows: 1 }), [0.3, 0.3]), '1×1 = nguyên bản');
assert.ok(near(A('tile', [0.3, 0.3], { cols: 99, rows: -5 }), A('tile', [0.3, 0.3], { cols: 8, rows: 1 })), 'kẹp khoảng');

// ---- pixelate
assert.ok(near(A('pixelate', [0.34, 0.34], { cells: 10 }), [0.35, 0.35]), 'tâm ô'); assert.ok(near(A('pixelate', [0.0, 0.0], { cells: 10 }), [0.05, 0.05]));
assert.ok(near(A('pixelate', [0.34, 0.34], { cells: 10 }, { aspect: 2 }), [0.35, 0.3]), 'khung rộng gấp đôi: số hàng giảm một nửa, ô vẫn vuông');
assert.ok(near(A('pixelate', [0.5, 0.999], { cells: 10 }, { aspect: 1.8868 }), [0.55, 1]), 'ô cuối bị kẹp ≤ 1'); assert.ok(near(A('pixelate', [0.34, 0.34], { cells: 10.4 }), A('pixelate', [0.34, 0.34], { cells: 10 })));
for (const c of [2, 7, 40, 200]) { const seen = new Set(); for (let i = 0; i < 400; i++) seen.add(A('pixelate', [i / 400, 0.5], { cells: c })[0].toFixed(6)); assert.equal(seen.size, c, 'đúng ' + c + ' ô theo chiều ngang'); }

// ---- zoomrotate
assert.ok(near(A('zoomrotate', [0.3, 0.4]), [0.3, 0.4]), 'mặc định = nguyên bản'); assert.ok(near(A('zoomrotate', [0.75, 0.5], { zoom: 2 }), [0.625, 0.5]), 'phóng 2×: lấy nửa ảnh quanh tâm');
assert.ok(near(A('zoomrotate', [0.75, 0.5], { zoom: 2 }, { aspect: 2 }), [0.625, 0.5]), 'tỉ lệ khung không ảnh hưởng phóng'); assert.ok(near(A('zoomrotate', [0.5, 0.5], { zoom: 3, cx: 0.5 }), [0.5, 0.5]), 'tâm đứng yên');
assert.ok(near(A('zoomrotate', [0.7, 0.5], { angle: 90 }), [0.5, 0.3]), 'xoay 90° theo chiều kim đồng hồ: điểm nguồn phía trên hiện ở bên phải');
assert.ok(near(A('zoomrotate', [0.7, 0.5], { angle: -90 }), [0.5, 0.7]), 'xoay −90°'); assert.ok(near(A('zoomrotate', [0.3, 0.4], { angle: 180 }), [0.7, 0.6]), 'xoay 180° đối xứng qua tâm');
{ const s = A('zoomrotate', [0.7, 0.5], { angle: 90 }, { aspect: 2 }); assert.ok(near(s, [0.5, 0.5 - 0.2 * 2], 1e-9), 'aspect 2: d=(0,4·…) -> ' + s); }
assert.ok(near(A('zoomrotate', [0.9, 0.9], { zoom: 2, cx: 0.9, cy: 0.9 }), [0.9, 0.9]), 'tâm tuỳ chỉnh đứng yên');
assert.equal(A('zoomrotate', [0.05, 0.5], { zoom: 0.5 }), null, 'thu nhỏ, edge 0 = trong suốt'); assert.ok(near(A('zoomrotate', [0.05, 0.5], { zoom: 0.5, edge: 1 }), [0, 0.5]), 'edge 1 kéo mép'); assert.ok(near(A('zoomrotate', [0.05, 0.5], { zoom: 0.5, edge: 2 }), [0.4, 0.5]), 'edge 2 gương');
assert.ok(near(A('zoomrotate', [0.3, 0.4], { zoom: 0, edge: 1 }), A('zoomrotate', [0.3, 0.4], { zoom: 0.25, edge: 1 })), 'kẹp min zoom'); assert.ok(A('zoomrotate', [0.3, 0.4], { zoom: 'x', angle: NaN }) !== undefined, 'giá trị lạ = mặc định');

// ---- crop
assert.ok(near(A('crop', [0.5, 0.5]), [0.5, 0.5]), 'mặc định = nguyên bản'); assert.ok(near(A('crop', [0, 0], { left: 0.2, right: 0.2 }), [0.2, 0]), 'phóng đầy khung: mép trái ra x = 0,2');
assert.ok(near(A('crop', [1, 1], { left: 0.2, right: 0.2, bottom: 0.5 }), [0.8, 0.5]), 'mép phải/dưới'); assert.ok(near(A('crop', [0.5, 0.5], { left: 0.4 }), [0.7, 0.5]), 'chỉ cắt trái 0,4: giữa khung = 0,7');
assert.equal(A('crop', [0.1, 0.5], { left: 0.2, right: 0.2, stretch: 0 }), null, 'giữ vị trí: phần cắt trong suốt'); assert.ok(near(A('crop', [0.5, 0.5], { left: 0.2, right: 0.2, stretch: 0 }), [0.5, 0.5]), 'phần giữ lại nguyên chỗ');
assert.equal(A('crop', [0.5, 0.05], { top: 0.1, stretch: 0 }), null); assert.equal(A('crop', [0.5, 0.97], { bottom: 0.05, stretch: 0 }), null);
{ const s = A('crop', [0, 0], { left: 0.9, right: 0.9 }); assert.ok(near(s, [0.95 / 2, 0], 1e-9), 'kẹp tổng hai mép ≤ 0,95: ' + s); const e = A('crop', [1, 0], { left: 0.9, right: 0.9 }); assert.ok(near(e, [1 - 0.475, 0], 1e-9)); assert.ok(e[0] > s[0], 'vẫn còn dải ảnh ở giữa'); }

// ---- shake
assert.ok(near(A('shake', [0.4, 0.6], { amount: 0, rotate: 0 }, { t: 3.7 }), [0.4, 0.6]), 'biên độ 0, không xoay = nguyên bản');
{ const off = (t, p) => { const s = A('shake', [0.5, 0.5], Object.assign({ edge: 2 }, p), { t }); return [s[0] - 0.5, s[1] - 0.5]; };
  const o = off(0, { amount: 0.1 }); assert.ok(near(o, [0.1 * 0.5 * Math.sin(1.3) / 1.5, 0.1 * (Math.sin(0.7) + 0.5 * Math.sin(2.1)) / 1.5], 1e-12), 'công thức tại t = 0: ' + o);
  let maxx = 0; for (let i = 0; i < 2000; i++) { const q = off(i * 0.013, { amount: 0.08, speed: 7 }); maxx = Math.max(maxx, Math.abs(q[0]), Math.abs(q[1])); assert.ok(Math.abs(q[0]) <= 0.08 + 1e-9 && Math.abs(q[1]) <= 0.08 + 1e-9, 'dời không vượt biên độ'); }
  assert.ok(maxx > 0.06, 'có dao động thật (' + maxx + ')');
  assert.ok(!near(off(0.01, { amount: 0.1 }), off(0.05, { amount: 0.1 }), 1e-4), 'thay đổi theo thời gian');
  assert.deepEqual(off(1.5, { amount: 0.1, speed: 9 }), off(1.5, { amount: 0.1, speed: 9 }), 'xác định (không ngẫu nhiên)');
  const f1 = off(0.2, { amount: 0.1, speed: 4 }), f2 = off(0.1, { amount: 0.1, speed: 8 }); assert.ok(near(f1, f2, 1e-12), 'tốc độ gấp đôi = thời gian nhanh gấp đôi'); }
assert.ok(!near(A('shake', [0.8, 0.5], { amount: 0, rotate: 15 }, { t: 0.05 }), [0.8, 0.5], 1e-4), 'có xoay rung')

// ---- chuẩn hoá qua danh sách của lớp
assert.deepEqual(V.normList([{ id: 'zoomrotate', p: { zoom: 2, angle: 30 } }, { id: 'shake', on: false }]), [{ id: 'zoomrotate', p: { zoom: 2, angle: 30 } }, { id: 'shake', on: false }]);
assert.equal(V.plan([{ id: 'mirror' }, { id: 'tile', on: false }, { id: 'pixelate' }, { id: 'shake' }]).length, 3, 'plan bỏ mục tắt'); assert.equal(V.plan([{ id: 'shake' }])[0].animated, true);
assert.equal(V.plan([{ id: 'mirror' }, { id: 'tile' }, { id: 'pixelate' }, { id: 'crop' }, { id: 'shake' }]).length, 4, 'trần 4 hiệu ứng/lớp');

// ---- nối dây
{ const tv = read('renderer/tv.html'); const a = tv.indexOf('vfx-color.js'), b = tv.indexOf('vfx-distort-a.js'), c = tv.indexOf('kmixlayers.js'); assert.ok(a > 0 && b > a && b < c, 'tv.html nạp vfx-distort-a.js sau vfx-color.js, trước kmixlayers.js'); }
assert.ok(read('renderer/vfx.js').includes('drawNow(tFix)'), 'drawNow nhận thời gian cố định để test hiệu ứng động');
assert.ok(read('package.json').includes('vfx-distort-a-test.js') && read('package.json').includes('vfx-distort-a-ui-test.js'));
console.log('vfx-distort-a-test: OK');
