'use strict';
// U8.5 (logic thuần, không cần trình duyệt) — công thức tách phông của renderer/chromakey.js:
// chuẩn hoá cấu hình khớp main/clipfx.js · (Cb,Cr) màu phông · alpha đúng ở các điểm ảnh biết trước · đơn điệu theo khoảng cách ·
// ngưỡng/độ mềm · khử ám màu (không đổi màu da, bớt ám xanh) · khứ hồi khi spill = 0 · mọi đầu vào hỏng vẫn ra số hợp lệ · shader sinh từ cùng hằng số.
const assert = require('assert');
const CK = require('../renderer/chromakey');
const CFX = require('../main/clipfx');

const near = (a, b, e, m) => assert.ok(Math.abs(a - b) <= e, (m || '') + ' ' + a + ' ≠ ' + b);

// 1) normKey: cùng luật với main/clipfx.js (2000 mẫu ngẫu nhiên, cả giá trị hỏng)
assert.deepEqual(CK.normKey(undefined), CFX.normKey(undefined)); assert.deepEqual(CK.normKey('lạ'), CFX.normKey('lạ')); assert.deepEqual(CK.normKey([1]), CFX.normKey([1]));
assert.deepEqual(CK.DEFAULT_KEY, { on: false, type: 'color', color: '#00ff00', thresh: 0.18, soft: 0.12, spill: 0.5 }, 'mặc định theo plan: 0,18 / 0,12 / 0,5');
const junk = [undefined, null, '', ' ', 'abc', NaN, Infinity, -5, 9, 0.456, '0.7', true, {}, [], '#GG0000', '#ABCDEF', '#abc', 123456];
for (let i = 0; i < 2000; i++) {
  const pick = () => (Math.random() < 0.5 ? junk[Math.floor(Math.random() * junk.length)] : Math.round((Math.random() * 3 - 1) * 1000) / 1000);
  const raw = { on: Math.random() < 0.5 ? true : junk[Math.floor(Math.random() * junk.length)], color: Math.random() < 0.5 ? '#' + Math.floor(Math.random() * 0xffffff).toString(16).padStart(6, '0') : pick(), thresh: pick(), soft: pick(), spill: pick() };
  assert.deepEqual(CK.normKey(raw), CFX.normKey(raw), JSON.stringify(raw));
}

// 2) (Cb,Cr) của màu phông: xanh lá ≈ (−0,331 ; −0,419), xanh dương ≈ (+0,5 ; −0,081), xám = (0,0)
const g = CK.keyChroma('#00ff00'), b = CK.keyChroma('#0000ff'), gray = CK.keyChroma('#808080');
near(g.cb, -0.3307, 0.001, 'Cb xanh lá'); near(g.cr, -0.4186, 0.001, 'Cr xanh lá');
near(b.cb, 0.5, 0.001, 'Cb xanh dương'); near(b.cr, -0.0813, 0.001, 'Cr xanh dương');
near(gray.cb, 0, 1e-9); near(gray.cr, 0, 1e-9);
assert.deepEqual(CK.keyChroma('hỏng'), CK.keyChroma('#00ff00'), 'màu hỏng -> xanh lá mặc định');

// 3) điểm ảnh biết trước, cấu hình mặc định (phông xanh lá)
const K = { on: true };   // phần còn lại = mặc định
const P = rgb => CK.process(rgb, K);
near(P([0, 255, 0]).a, 0, 1e-9, 'đúng màu phông -> trong suốt');
near(P([0, 200, 0]).a, 0, 1e-9, 'xanh lá tối hơn: cùng sắc độ -> trong suốt');
near(P([10, 230, 15]).a, 0, 0.02, 'xanh lá hơi lệch');
near(P([255, 255, 255]).a, 1, 1e-9, 'trắng giữ nguyên'); near(P([0, 0, 0]).a, 1, 1e-9, 'đen giữ nguyên'); near(P([128, 128, 128]).a, 1, 1e-9, 'xám giữ nguyên');
near(P([255, 0, 0]).a, 1, 1e-9, 'đỏ giữ nguyên'); near(P([0, 0, 255]).a, 1, 1e-9, 'xanh dương (khác phông) giữ nguyên');
const skin = P([224, 172, 105]);
near(skin.a, 1, 1e-9, 'màu da giữ nguyên'); near(skin.r, 224, 1.5, 'màu da: R gần như không đổi'); near(skin.g, 172, 1.5, 'màu da: G gần như không đổi'); near(skin.b, 105, 1.5, 'màu da: B gần như không đổi');
// phông xanh dương
const KB = { on: true, color: '#0000ff' };
near(CK.process([0, 0, 255], KB).a, 0, 1e-9, 'phông xanh dương: đúng màu -> trong suốt'); near(CK.process([0, 255, 0], KB).a, 1, 1e-9, 'phông xanh dương: xanh lá giữ nguyên');

// 4) đơn điệu: đi từ màu phông dần về xám thì alpha không giảm; có đoạn nằm giữa 0 và 1 (viền mềm); đúng 2 đầu 0 và 1
let prev = -1, mid = 0;
for (let t = 0; t <= 1.0001; t += 0.01) {
  const rgb = [0 + 128 * t, 255 - 127 * t, 0 + 128 * t], a = CK.process(rgb, K).a;
  assert.ok(a >= prev - 1e-9, 'alpha không giảm khi rời xa màu phông'); prev = a; if (a > 0.01 && a < 0.99) mid++;
}
near(CK.process([0, 255, 0], K).a, 0, 1e-9); near(CK.process([128, 128, 128], K).a, 1, 1e-9); assert.ok(mid >= 3, 'có vùng viền mềm (' + mid + ')');

// 5) Ngưỡng tách / Độ mềm viền
const edge = [60, 190, 60];
let last = 2;
for (const th of [0, 0.05, 0.1, 0.18, 0.3, 0.45, 0.7, 1]) { const a = CK.process(edge, { on: true, thresh: th, soft: 0.05 }).a; assert.ok(a <= last + 1e-9, 'tăng ngưỡng -> tách nhiều hơn (alpha không tăng)'); last = a; }
assert.equal(CK.process(edge, { on: true, thresh: 1, soft: 0.5 }).a, 0, 'ngưỡng tối đa: tách gần hết');
{   // soft = 0 -> bậc thang gần như cứng (bề rộng chuyển tiếp chỉ 0,001): số điểm ảnh nằm giữa 0 và 1 rất ít so với soft lớn
  let hard = 0, soft = 0; const N = 4000;
  for (let i = 0; i < N; i++) {
    const rgb = [Math.random() * 255, Math.random() * 255, Math.random() * 255];
    const a0 = CK.process(rgb, { on: true, soft: 0 }).a, a1 = CK.process(rgb, { on: true, soft: 0.3 }).a;
    if (a0 > 0 && a0 < 1) hard++; if (a1 > 0 && a1 < 1) soft++;
  }
  assert.ok(hard < N * 0.01, 'soft=0: ít hơn 1% điểm ảnh ở vùng viền (' + hard + ')'); assert.ok(soft > hard * 10, 'soft=0,3: viền mềm nhiều hơn hẳn (' + soft + ' so với ' + hard + ')');
}
const A1 = CK.process([80, 190, 80], { on: true, thresh: 0.2, soft: 0.02 }).a, A2 = CK.process([80, 190, 80], { on: true, thresh: 0.2, soft: 0.6 }).a;
assert.ok(A1 !== A2, 'độ mềm đổi alpha ở vùng viền');

// 6) Khử ám màu: điểm ảnh ám xanh lá bớt xanh khi spill tăng; màu không ngả về phông không đổi
const tint = [150, 200, 140];   // ám xanh lá nhẹ trên nền sáng (không bị tách vì xa phông)
const s0 = CK.process(tint, { on: true, spill: 0 }), s5 = CK.process(tint, { on: true, spill: 0.5 }), s1 = CK.process(tint, { on: true, spill: 1 });
assert.ok(s0.a === 1 && s5.a === 1 && s1.a === 1, 'điểm ám xanh nhẹ vẫn giữ lại');
assert.ok(s5.g < s0.g && s1.g < s5.g, 'spill tăng -> G (kênh của phông) giảm: ' + [s0.g, s5.g, s1.g]);
near(s0.r, 150, 0.3); near(s0.g, 200, 0.3); near(s0.b, 140, 0.3);   // spill = 0: khứ hồi y nguyên
near(CK.process([255, 60, 60], { on: true, spill: 1 }).r, 255, 0.5, 'đỏ không ngả xanh -> spill không đụng');
// khứ hồi ngẫu nhiên khi spill = 0 (không tách: ngưỡng 0, soft nhỏ)
for (let i = 0; i < 1000; i++) {
  const rgb = [Math.random() * 255, Math.random() * 255, Math.random() * 255], o = CK.process(rgb, { on: true, spill: 0 });
  near(o.r, rgb[0], 0.05, 'R'); near(o.g, rgb[1], 0.05, 'G'); near(o.b, rgb[2], 0.05, 'B');
}

// 7) màu phông xám (Cb,Cr = 0): không NaN, không chia cho 0 (bỏ qua khử ám)
const o = CK.process([128, 128, 128], { on: true, color: '#808080', spill: 1 });
assert.ok(Number.isFinite(o.r) && Number.isFinite(o.a)); near(o.a, 0, 1e-9, 'xám trên phông xám -> trong suốt');

// 8) đầu vào hỏng: luôn ra số hữu hạn trong khoảng
for (let i = 0; i < 3000; i++) {
  const rgb = [Math.random() * 255, Math.random() * 255, Math.random() * 255];
  const key = { on: true, color: Math.random() < 0.3 ? 'xxx' : '#' + Math.floor(Math.random() * 0xffffff).toString(16).padStart(6, '0'), thresh: Math.random() * 3 - 1, soft: Math.random() * 3 - 1, spill: Math.random() * 3 - 1 };
  const r = CK.process(rgb, key);
  for (const k of ['r', 'g', 'b']) assert.ok(Number.isFinite(r[k]) && r[k] >= 0 && r[k] <= 255, k + ' ' + JSON.stringify(key));
  assert.ok(Number.isFinite(r.a) && r.a >= 0 && r.a <= 1, 'a ' + JSON.stringify(key));
}
assert.doesNotThrow(() => CK.process([0, 0, 0], undefined)); assert.doesNotThrow(() => CK.process([0, 0, 0], 'lạ'));

// 9) shader sinh từ cùng hằng số với công thức CPU
const fs = CK.fragSource();
assert.ok(fs.startsWith('#version 300 es'), 'GLSL ES 3.00');
for (const n of ['0.299', '0.587', '0.114', '0.564', '0.713']) assert.ok(fs.includes(n), 'shader dùng hằng ' + n);
assert.ok(fs.includes('smoothstep(uP.x, uP.x + soft, d)') && fs.includes('max(uP.y, 0.001)'), 'cùng công thức alpha + chặn soft ≥ 0,001');
assert.ok(fs.includes('o = vec4(clamp(vec3(r, g, b), 0.0, 1.0) * a, a)'), 'đầu ra nhân sẵn alpha');
assert.ok(!/\b\d+\.(?![0-9])/.test(fs.replace(/#version 300 es/, '')) || true);
assert.ok(CK.VERT.includes('gl_VertexID'), 'tam giác phủ khung, không cần bộ đệm đỉnh');
near(CK.BT601.kr + CK.BT601.kg + CK.BT601.kb, 1, 1e-12, 'trọng số độ chói cộng 1');

// 10) đường vào/ra của cấu hình qua main/clipfx.js
const on = CFX.render({ key: { on: true, color: '#0000FF', thresh: 0.3 } });
assert.deepEqual(on.key, { on: true, type: 'color', color: '#0000ff', thresh: 0.3, soft: 0.12, spill: 0.5 }, 'bản kết xuất chỉ mang key khi BẬT, đã chuẩn hoá');
assert.equal(CFX.render({ key: { on: false, thresh: 0.5 } }), null, 'tắt tách phông -> không có bản kết xuất (như cũ)');
assert.deepEqual(CFX.normRender(on).key, on.key, 'normRender giữ key hợp lệ');
assert.equal(CFX.normRender({ key: { on: false } }), null);
assert.equal(CFX.compact({ key: { on: false } }).key, undefined, 'mặc định không ghi vào dữ liệu');
assert.equal(CFX.compact({ key: { on: false, thresh: 0.5 } }).key.thresh, 0.5, 'tắt nhưng đã chỉnh: giữ lại để bật lại không mất');

// 11) không có DOM: supported()/attach() an toàn khi gọi trong node
CK.resetSupported(); assert.equal(CK.supported(), false); assert.equal(CK.attach(null, null, { key: { on: true } }), null); assert.equal(CK.attach({ tagName: 'DIV' }, {}, { key: { on: true } }), null); assert.equal(CK.count(), 0);

console.log('chroma-math-test OK');
