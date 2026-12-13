'use strict';
// U9.4 (node) — nhóm «Biến dạng (B)» của Video FX (renderer/vfx-distort-b.js): 6 hiệu ứng đã đăng ký; công thức tham chiếu CPU kiểm bằng số có đáp án biết trước và bằng tính chất
// (đối xứng, bất biến, giới hạn); tham số mặc định / kẹp khoảng; nối dây tv.html. (GPU so với CPU từng điểm ảnh: vfx-distort-b-ui-test.)
const assert = require('assert'), fs = require('fs'), path = require('path');
const V = require('../renderer/vfx'), A = require('../renderer/vfx-distort-a'), B = require('../renderer/vfx-distort-b');
const read = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
const F = (id, uv, p, env) => B.apply(id, uv, p, env);
const near = (a, b, m) => a && b && a.length === b.length && a.every((v, i) => Math.abs(v - b[i]) <= (m || 1e-9));

// ---- đăng ký
const WANT = ['kaleido', 'twirl', 'wavewarp', 'ripple', 'fisheye', 'tunnel'];
assert.deepEqual(B.IDS, WANT, '6 hiệu ứng đúng thứ tự'); assert.deepEqual(V.list().map(d => d.id), [...A.IDS, ...WANT], 'nhóm A rồi nhóm B trong sổ đăng ký');
for (const id of WANT) {
  const d = V.get(id); assert.equal(d.group, 'distort', id); assert.ok(d.name && d.params.length >= 1 && d.params.length <= 8, id);
  assert.equal(d.animated, ['wavewarp', 'ripple', 'tunnel'].includes(id), id + ': hiệu ứng động đúng nhóm');
  assert.ok(d.glsl.includes('texture(uTex') || d.glsl.includes('sampleEdge('), id); assert.equal(typeof B.ref[id], 'function', id);
  const f = V.fragSource(d); assert.ok(f.includes(d.glsl) && f.indexOf('uniform sampler2D uTex') < f.indexOf(d.lib) && f.indexOf(d.lib) < f.indexOf('vec4 fx('), id + ': hàm phụ đúng chỗ');
  for (const q of d.params) assert.ok(q.def >= q.min && q.def <= q.max && q.label, id + '.' + q.key);
  if (id !== 'tunnel') assert.ok(d.params.some(q => q.key === 'edge') && d.lib.includes('sampleEdge'), id + ' dùng edge');
  for (const asp of [1, 16 / 9, 4]) for (const t of [0, 0.37, 12.5]) for (const u of [0, 0.01, 0.2, 0.5, 0.77, 1]) for (const v of [0, 0.3, 0.5, 0.88, 1]) {
    const s = F(id, [u, v], {}, { aspect: asp, t }); assert.ok(s === null || (s.length === 2 && s.every(x => Number.isFinite(x) && x >= 0 && x <= 1)), id + ' ' + [u, v] + ' ' + s);   // kể cả đúng tâm (không NaN)
  }
}
assert.equal(F('khong-co', [0.5, 0.5]), undefined);

// ---- kaleido: đáp án + đối xứng
{ const K = (uv, p, env) => F('kaleido', uv, p, env), k2 = { segments: 2 };
  assert.ok(near(K([0.7, 0.5], k2), [0.7, 0.5]), 'góc 0 giữ nguyên'); assert.ok(near(K([0.5, 0.7], k2), [0.5, 0.7]), 'góc 90° (giữa múi 180°) giữ nguyên');
  const s = Math.sqrt(2) / 10; assert.ok(near(K([0.5 - s, 0.5 + s], k2), [0.5 + s, 0.5 + s], 1e-9), 'góc 135° gập về 45°');
  assert.ok(near(K([0.7, 0.5], { segments: 4, zoom: 2 }), [0.6, 0.5]), 'zoom 2: bán kính một nửa'); assert.ok(near(K([0.5, 0.5], {}), [0.5, 0.5]), 'tâm giữ nguyên (không NaN)');
  assert.ok(near(K([0.7, 0.5], { angle: 90, segments: 2 }), [0.5, 0.7], 1e-9), 'angle xoay nội dung (0° → 90°)');
  for (const n of [2, 3, 6, 11, 16]) for (const asp of [1, 16 / 9]) for (let i = 0; i < 60; i++) {
    const u = 0.05 + (i * 0.37) % 0.9, v = 0.05 + (i * 0.61) % 0.9; const a = K([u, v], { segments: n }, { aspect: asp }), b = K([u, 1 - v], { segments: n }, { aspect: asp });
    assert.ok(near(a, b, 1e-9), 'phản chiếu qua trục ngang cho cùng điểm nguồn (n=' + n + ')');
    const d = [(u - 0.5) * asp, v - 0.5], th = 2 * Math.PI / n, c = Math.cos(th), si = Math.sin(th), r = [d[0] * c - d[1] * si, d[0] * si + d[1] * c], uv2 = [r[0] / asp + 0.5, r[1] + 0.5];
    if (uv2.every(x => x > 0 && x < 1)) assert.ok(near(a, K(uv2, { segments: n }, { aspect: asp }), 1e-7), 'xoay một múi cho cùng điểm nguồn (n=' + n + ')'); } }

// ---- twirl
{ const T = (uv, p, env) => F('twirl', uv, p, env);
  assert.ok(near(T([0.3, 0.4], { angle: 0 }), [0.3, 0.4]), 'góc 0 = nguyên bản'); assert.ok(near(T([0.95, 0.5], { radius: 0.3 }), [0.95, 0.5]), 'ngoài bán kính giữ nguyên'); assert.ok(near(T([0.5, 0.5], {}), [0.5, 0.5]), 'tâm đứng yên');
  assert.ok(near(T([0.75, 0.5], { angle: 360, radius: 0.5 }), [0.5, 0.25], 1e-9), 'r = R/2 → t = 0,5 → 360°·0,25 = 90° (theo chiều kim đồng hồ)'); assert.ok(near(T([0.75, 0.5], { angle: -360, radius: 0.5 }), [0.5, 0.75], 1e-9), 'góc âm: ngược lại');
  { const s = T([0.6, 0.5], { angle: 180, radius: 0.5 }, { aspect: 2 }); const d = 0.2, t = 1 - d / 0.5, a = Math.PI * t * t; assert.ok(near(s, [(d * Math.cos(a)) / 2 + 0.5, -d * Math.sin(a) + 0.5], 1e-9), 'bù tỉ lệ khung'); }
  for (let i = 0; i < 40; i++) { const u = (i * 0.173) % 1, v = (i * 0.311) % 1, a = T([u, v], { angle: 300, radius: 1 }, { edge: 2 }); assert.ok(a && a.every(x => x >= 0 && x <= 1)); }
  const c = T([0.8, 0.5], { cx: 0.8, cy: 0.5, angle: 400 }); assert.ok(near(c, [0.8, 0.5]), 'tâm tuỳ chỉnh đứng yên'); }

// ---- wavewarp
{ const W = (uv, p, env) => F('wavewarp', uv, p, env), q = { ampx: 0.05, freq: 4, speed: 0, edge: 1 };
  assert.ok(near(W([0.5, 0.0625], q), [0.55, 0.0625], 1e-9), 'sin = 1 ở 1/4 chu kỳ'); assert.ok(near(W([0.5, 0.1875], q), [0.45, 0.1875], 1e-9), 'sin = −1 ở 3/4');
  assert.ok(near(W([0.5, 0.5], q), [0.5, 0.5], 1e-9), 'sin = 0'); assert.ok(near(W([0.0625, 0.5], { ampx: 0, ampy: 0.04, freq: 4, speed: 0 }), [0.0625, 0.54], 1e-9), 'sóng dọc');
  assert.ok(near(W([0.5, 0.0], { ampx: 0.05, freq: 4, speed: 1 }, { t: 0.25 }), [0.55, 0.0], 1e-9), 'tốc độ 1: 0,25 s = lệch pha 1/4'); assert.ok(near(W([0.5, 0.0625], { ampx: 0.05, freq: 4, speed: 2 }, { t: 0.5 }), [0.55, 0.0625], 1e-9), 'tuần hoàn');
  assert.ok(near(W([0.3, 0.4], { ampx: 0, ampy: 0 }), [0.3, 0.4]), 'biên độ 0 = nguyên bản');
  for (let i = 0; i < 300; i++) { const s = W([0.5, i / 300], { ampx: 0.12, freq: 7, speed: 1.3 }, { t: i * 0.07 }); assert.ok(Math.abs(s[0] - 0.5) <= 0.12 + 1e-12, 'dịch không vượt biên độ'); }
  assert.ok(!near(W([0.5, 0.3], {}, { t: 0 }), W([0.5, 0.3], {}, { t: 0.4 }), 1e-4), 'đổi theo thời gian'); }

// ---- ripple
{ const R = (uv, p, env) => F('ripple', uv, p, env);
  assert.ok(near(R([0.5, 0.5], {}, { t: 1 }), [0.5, 0.5]), 'tâm đứng yên'); assert.ok(near(R([0.7, 0.4], { amp: 0 }, { t: 3 }), [0.7, 0.4]), 'biên độ 0 = nguyên bản');
  assert.ok(near(R([0.5 + 0.225, 0.5], { amp: 0.02, wavelength: 0.1, speed: 0, decay: 0 }), [0.5 + 0.225 + 0.02, 0.5], 1e-9), 'sin = 1: đẩy ra ngoài theo bán kính');
  assert.ok(near(R([0.5 + 0.25, 0.5], { amp: 0.02, wavelength: 0.1, speed: 0, decay: 0 }), [0.75, 0.5], 1e-9), 'sin = 0');
  { const s = R([0.5, 0.5 + 0.225], { amp: 0.02, wavelength: 0.1, speed: 0, decay: 1 }); assert.ok(near(s, [0.5, 0.5 + 0.225 + 0.02 * Math.exp(-0.225)], 1e-9), 'tắt dần exp(−decay·r)'); }
  { const a = R([0.5 + 0.225, 0.5], { amp: 0.02, wavelength: 0.1, speed: 1, decay: 0 }, { t: 0 }), b = R([0.5 + 0.225, 0.5], { amp: 0.02, wavelength: 0.1, speed: 1, decay: 0 }, { t: 1 }); assert.ok(near(a, b, 1e-9), 'tuần hoàn theo 1/speed giây'); }
  for (let i = 0; i < 200; i++) { const u = (i * 0.137) % 1, v = (i * 0.291) % 1, s = R([u, v], { amp: 0.08, decay: 0 }, { t: i * 0.1, aspect: 1 }); assert.ok(Math.hypot(s[0] - u, s[1] - v) <= 0.08 + 1e-9 || s[0] === 0 || s[0] === 1 || s[1] === 0 || s[1] === 1, 'dời không vượt biên độ (trừ kẹp mép)'); } }

// ---- fisheye
{ const E = (uv, p, env) => F('fisheye', uv, p, env);
  assert.ok(near(E([0.3, 0.4], { strength: 0 }), [0.3, 0.4]), 'độ phồng 0 = nguyên bản'); assert.ok(near(E([0.5, 0.5], {}), [0.5, 0.5]), 'tâm đứng yên');
  assert.ok(near(E([0.95, 0.5], { radius: 0.4 }), [0.95, 0.5]), 'ngoài bán kính giữ nguyên'); assert.ok(near(E([0.5 + 0.35, 0.5], { strength: 0.6, radius: 0.7 }), [0.5 + 0.1925, 0.5], 1e-9), 'phồng: lấy mẫu gần tâm hơn');
  assert.ok(near(E([0.5 + 0.35, 0.5], { strength: -0.5, radius: 0.7 }), [0.5 + 0.35 * 1.375, 0.5], 1e-9), 'thắt: lấy mẫu xa tâm hơn');
  { let prev = -1; for (let i = 0; i <= 100; i++) { const d = i / 100 * 0.4, s = E([0.5 + d, 0.5], { strength: 0.8, radius: 0.4, edge: 1 })[0] - 0.5; assert.ok(s >= prev - 1e-12, 'đơn điệu (không gập hình)'); prev = s; } assert.ok(Math.abs(prev - 0.4) < 1e-9, 'liền mạch ở mép bán kính'); }
  { const s = E([0.5 + 0.2, 0.5], { strength: 0.5, radius: 0.5, edge: 1 }, { aspect: 2 }); const d = 0.4, p = d / 0.5, f = 1 - 0.5 * (1 - p * p); assert.ok(near(s, [d * f / 2 + 0.5, 0.5], 1e-9), 'bù tỉ lệ khung'); } }

// ---- tunnel
{ const U = (uv, p, env) => F('tunnel', uv, p, env), q = { arms: 1, depth: 0.15, speed: 0, spin: 0 };
  assert.ok(near(U([0.8, 0.5], q), [0, 1], 1e-9), 'θ = 0, r = 0,3: u = 0, z = fract(0,5) = 0,5 → gập đỉnh 1'); assert.ok(near(U([0.5, 0.8], q), [A.fold(2 * 0.25), 1], 1e-9), 'θ = 90°: a = 0,25');
  assert.ok(near(U([0.8, 0.5], { arms: 1, depth: 0.15, speed: 0.25, spin: 0 }, { t: 1 }), [0, A.fold(2 * (0.5 - 0.25))], 1e-9), 'bay: z lùi theo thời gian');
  assert.ok(near(U([0.8, 0.5], { arms: 1, depth: 0.15, speed: 0, spin: 0.25 }, { t: 1 }), [A.fold(2 * 0.25), 1], 1e-9), 'xoay: a tiến theo thời gian');
  { const a = U([0.8, 0.5], { arms: 3, depth: 0.1, speed: 0.5, spin: 0.5 }, { t: 0 }), b = U([0.8, 0.5], { arms: 3, depth: 0.1, speed: 0.5, spin: 0.5 }, { t: 2 }); assert.ok(near(a, b, 1e-9), 'tuần hoàn khi speed·t và spin·t nguyên'); }
  { const a = U([0.2, 0.5], { arms: 2 }), b = U([0.2, 0.5 - 1e-9], { arms: 2 }); assert.ok(near(a, b, 1e-6), 'không có đường nối ở θ = ±π (arms nguyên)'); }
  assert.ok(near(U([0.5, 0.5], {}), U([0.5, 0.5], {}), 0) && U([0.5, 0.5], {}).every(Number.isFinite), 'tâm không NaN'); }

// ---- chuẩn hoá qua danh sách của lớp + nối dây
assert.deepEqual(V.normList([{ id: 'twirl', p: { angle: 90 } }, { id: 'tunnel', on: false }]), [{ id: 'twirl', p: { angle: 90 } }, { id: 'tunnel', on: false }]);
assert.equal(V.plan([{ id: 'kaleido' }, { id: 'ripple', on: false }, { id: 'fisheye' }]).length, 2); assert.equal(V.plan([{ id: 'tunnel' }])[0].animated, true);
{ const tv = read('renderer/tv.html'); const a = tv.indexOf('vfx-distort-a.js'), b = tv.indexOf('vfx-distort-b.js'), c = tv.indexOf('kmixlayers.js'); assert.ok(a > 0 && b > a && b < c, 'tv.html nạp vfx-distort-b.js sau vfx-distort-a.js, trước kmixlayers.js'); }
assert.ok(read('package.json').includes('vfx-distort-b-test.js') && read('package.json').includes('vfx-distort-b-ui-test.js'));
console.log('vfx-distort-b-test: OK');
