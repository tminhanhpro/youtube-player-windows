'use strict';
// U12.4b.c — phần thuần của ô hiệu ứng / nền động trong trình soạn (renderer/tpl-anim.js): setAnim, setAmbient, choicesFor.
// Kết quả phải đi qua được làm sạch của main/templates.js mà không đổi (không có giá trị nào bị ép lại).
const assert = require('assert');
const A = require('../renderer/tpl-anim');
const T = require('../main/templates');

// danh sách kiểu trùng ANIMS của main + renderer
assert.deepStrictEqual(A.CHOICES.map(c => c[0]), T.ANIMS, 'CHOICES trùng ANIMS của main/templates.js');
assert.strictEqual(A.choicesFor('text').length, 10); assert.strictEqual(A.choicesFor('shape').length, 8, 'lớp hình không có Gõ chữ / Vệt sáng');
assert.ok(!A.choicesFor('shape').some(c => c[0] === 'type' || c[0] === 'shimmer'));

const txt = () => ({ id: 'a', type: 'text', text: 'Chúc mừng' }), shp = () => ({ id: 'b', type: 'shape', shape: 'rect' });
let l = txt();
assert.strictEqual(A.setAnim(l, { in: 'zoom' }), true); assert.deepStrictEqual(l.anim, { in: 'zoom', delay: 0, dur: 1000, loop: false });
assert.strictEqual(A.setAnim(l, { in: 'zoom' }), false, 'không đổi -> false');
assert.strictEqual(A.setAnim(l, { delay: 500 }), true); assert.strictEqual(A.setAnim(l, { dur: 2000 }), true); assert.strictEqual(A.setAnim(l, { loop: true }), true);
assert.deepStrictEqual(l.anim, { in: 'zoom', delay: 500, dur: 2000, loop: true });
assert.deepStrictEqual(T.sanitizeAnim(l.anim, 'text'), l.anim, 'đi qua làm sạch của main không đổi');
A.setAnim(l, { delay: 99999, dur: 1 }); assert.deepStrictEqual([l.anim.delay, l.anim.dur], [20000, 100], 'ép vào khoảng an toàn');
A.setAnim(l, { dur: 'abc' }); assert.strictEqual(l.anim.dur, 100, 'giá trị lạ giữ giá trị cũ');
A.setAnim(l, { in: 'type' }); assert.strictEqual(l.anim.in, 'type'); assert.strictEqual(l.anim.loop, true, 'đổi kiểu giữ trễ/dài/lặp');
assert.strictEqual(A.setAnim(l, { in: 'none' }), true); assert.strictEqual(l.anim, undefined, 'Không = bỏ trường (mẫu cũ giữ nguyên)');
assert.strictEqual(A.setAnim(l, { in: 'bay-lung-tung' }), false); assert.strictEqual(l.anim, undefined);
const s = shp(); assert.strictEqual(A.setAnim(s, { in: 'shimmer' }), false, 'lớp hình không nhận vệt sáng'); assert.strictEqual(s.anim, undefined);
assert.strictEqual(A.setAnim(s, { in: 'fade' }), true); assert.strictEqual(s.anim.in, 'fade');
assert.strictEqual(A.setAnim({ type: 'image' }, { in: 'fade' }), true, 'U12.2b.c: lớp ảnh nhận hiệu ứng (trừ gõ chữ/vệt sáng)'); assert.strictEqual(A.setAnim({ type: 'image' }, { in: 'type' }), false); assert.strictEqual(A.setAnim({ type: 'banana' }, { in: 'fade' }), false); assert.strictEqual(A.setAnim(null, { in: 'fade' }), false);
console.log('setAnim: kiểu / trễ / dài / lặp, ép an toàn, Không = bỏ trường, lớp hình không gõ chữ: đạt');

const t = { id: 'x', scenes: [] };
assert.strictEqual(A.setAmbient(t, { fxId: 'cw_canhhoa_hong' }), true); assert.deepStrictEqual(t.ambient, { fxId: 'cw_canhhoa_hong', params: {} });
assert.strictEqual(A.setAmbient(t, { density: 1.5 }), true); assert.strictEqual(A.setAmbient(t, { speed: 0.6 }), true);
assert.deepStrictEqual(t.ambient.params, { density: 1.5, speed: 0.6 });
assert.deepStrictEqual(T.sanitizeAmbient(t.ambient), t.ambient, 'đi qua làm sạch của main không đổi');
assert.strictEqual(A.setAmbient(t, { density: 1 }), true); assert.deepStrictEqual(t.ambient.params, { speed: 0.6 }, 'Vừa (1) = không ghi');
assert.strictEqual(A.setAmbient(t, { density: 9 }), true); assert.strictEqual(t.ambient.params.density, 2, 'ép trần 2');
t.ambient.params.color = '#ff0000'; A.setAmbient(t, { fxId: 'cw_tim_vang' }); assert.deepStrictEqual(t.ambient, { fxId: 'cw_tim_vang', params: { speed: 0.6, density: 2, color: '#ff0000' } }, 'đổi hiệu ứng giữ thông số + màu');
assert.strictEqual(A.setAmbient(t, { fxId: 'cw_tim_vang' }), false);
assert.strictEqual(A.setAmbient(t, { fxId: '' }), true); assert.strictEqual(t.ambient, undefined, 'Không có nền động = bỏ trường');
assert.strictEqual(A.setAmbient(t, { fxId: '../xau' }), false); assert.strictEqual(t.ambient, undefined, 'id lạ không ghi');
assert.strictEqual(A.setAmbient(null, { fxId: 'a' }), false);
console.log('setAmbient: chọn / mật độ / tốc độ, mặc định không ghi, giữ màu, bỏ trường, id lạ: đạt');
console.log('tpl-animset-test: OK');
