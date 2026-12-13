'use strict';
// U12.2b.c — lớp `image`: dữ liệu (làm sạch + kiểm), trần 40 lớp, mẫu cũ không đổi (R2), nhãn/biểu tượng/hiệu ứng ở trình soạn.
const assert = require('assert'), fs = require('fs'), path = require('path');
const T = require('../main/templates'), E = require('../renderer/tpl-edit'), P = require('../renderer/tpl.js'), A = require('../renderer/tpl-anim.js');

const IMG = (o) => Object.assign({ id: 'i1', type: 'image', src: 'I_0123456789', x: 30, y: 40, w: 20, h: 25 }, o || {});
const tpl = (layers) => ({ id: 'tt', name: 'Thử', group: 'g', scenes: [{ ms: 5000, layers }] });

// 1. làm sạch: giữ đúng trường, giá trị lạ về mặc định, kẹp khoảng
{
  const used = new Set();
  const l = T.sanitizeLayer(IMG({ fit: 'cover', radius: 12.345, opacity: 0.5, rotate: 15, junk: 1 }), used);
  assert.deepStrictEqual(l, { id: 'i1', type: 'image', x: 30, y: 40, w: 20, src: 'I_0123456789', h: 25, fit: 'cover', radius: 12.35, opacity: 0.5, rotate: 15 });
  const d = T.sanitizeLayer(IMG({ id: 'i2', fit: 'stretch', radius: 999, opacity: 9, rotate: -999, w: 0, h: 'abc' }), new Set());
  assert.equal(d.fit, 'contain', 'fit lạ -> contain'); assert.equal(d.radius, 50); assert.equal(d.opacity, 1); assert.equal(d.rotate, -180);
  assert.equal(d.w, 1); assert.equal(d.h, 50, 'h chữ -> mặc định 50');
  const m = T.sanitizeLayer({ id: 'i3', type: 'image', src: 'I_0123456789' }, new Set());
  assert.equal(m.w, 50); assert.equal(m.h, 50); assert.equal(m.x, 50); assert.equal(m.fit, 'contain'); assert.equal(m.radius, 0);
}
// 2. src sai thì bỏ lớp (không ném lỗi); đường dẫn/URL không bao giờ lọt vào src
for (const bad of [undefined, null, '', 'I_', 'I_xyz', 'I_0123456789a', 'i_0123456789', 'U_0123456789', '../a.png', 'http://x/a.png', 'file:///c:/a.png', 'I_0123456789/../x', 5, {}, []])
  assert.equal(T.sanitizeLayer(IMG({ src: bad }), new Set()), null, 'src sai: ' + JSON.stringify(bad));
assert.ok(T.isImageId('I_abcdef0123')); assert.ok(!T.isImageId('I_ABCDEF0123'), 'id là chữ hex thường');

// 3. hiệu ứng: ảnh dùng được fade/slide/zoom/glow, không dùng type/shimmer (chỉ chữ)
for (const k of ['fade', 'slide-left', 'zoom', 'glow']) assert.equal(T.sanitizeLayer(IMG({ anim: { in: k } }), new Set()).anim.in, k);
for (const k of ['type', 'shimmer']) assert.equal(T.sanitizeLayer(IMG({ anim: { in: k } }), new Set()).anim, undefined, k + ' chỉ cho chữ');
assert.equal(P.animNorm({ in: 'shimmer' }, 'image').in, 'none'); assert.equal(P.animNorm({ in: 'zoom' }, 'image').in, 'zoom');
assert.equal(P.animNorm({ in: 'shimmer' }, 'text').in, 'shimmer', 'lớp chữ vẫn như cũ');

// 4. problems(): ảnh hợp lệ sạch; ảnh sai báo đúng chỗ
assert.deepStrictEqual(T.problems(tpl([IMG()])), []);
{
  const p = T.problems(tpl([IMG({ src: 'abc' }), IMG({ id: 'i2', fit: 'zz' }), IMG({ id: 'i3', h: 0, anim: { in: 'shimmer' } })])).join('\n');
  assert.ok(/layers\[0\]\.src không phải id ảnh/.test(p), p); assert.ok(/layers\[1\]\.fit lạ/.test(p), p);
  assert.ok(/layers\[2\]\.h ngoài/.test(p), p); assert.ok(/layers\[2\]\.anim\.in shimmer chỉ dùng cho lớp chữ/.test(p), p);
}
// 5. lớp ảnh tính vào trần 40 lớp của cả mẫu
{
  const many = Array.from({ length: 45 }, (_, i) => IMG({ id: 'i' + i }));
  assert.ok(T.problems(tpl(many)).some(s => /quá 40 lớp/.test(s)));
  const san = T.sanitizeTemplate(tpl(many)); assert.equal(san.scenes[0].layers.length, T.MAX_LAYERS);
  const mix = [...Array.from({ length: 39 }, (_, i) => ({ id: 't' + i, type: 'text', text: 'a' })), IMG(), IMG({ id: 'i9' })];
  assert.equal(T.sanitizeTemplate(tpl(mix)).scenes[0].layers.length, 40, 'lớp thứ 41 bị cắt');
}
// 6. resolve() cho lớp ảnh đi qua nguyên vẹn (không có chữ để điền)
{
  const r = T.resolve(tpl([IMG(), { id: 't1', type: 'text', text: '{chuRe}' }]), { chuRe: 'An' });
  assert.equal(r.scenes[0].layers[0].type, 'image'); assert.equal(r.scenes[0].layers[0].src, 'I_0123456789'); assert.equal(r.scenes[0].layers[1].text, 'An');
}
// 7. R2: mọi mẫu có sẵn làm sạch ra y như trước (không có lớp ảnh nào, không đổi một ký tự) và đều không có lỗi
{
  const dir = path.join(__dirname, '..', 'renderer', 'templates'); let n = 0;
  for (const f of fs.readdirSync(dir).filter(x => x.endsWith('.json') && x !== 'index.json')) {
    const t = JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8'));
    assert.deepStrictEqual(T.problems(t), [], f);
    for (const sc of t.scenes) for (const l of sc.layers) assert.ok(l.type === 'text' || l.type === 'shape', f + ': mẫu cũ không có lớp ảnh');
    assert.ok(T.sanitizeTemplate(t), f); n++;
  }
  assert.ok(n >= 100, 'đã kiểm ' + n + ' mẫu có sẵn');
}
// 8. trình soạn: nhãn, biểu tượng, chạm chọn, kéo đổi cỡ (như hình), hiệu ứng
assert.equal(E.labelOf(IMG()), 'Hình ảnh'); assert.equal(E.iconOf(IMG()), '▣'); assert.equal(E.iconOf({ type: 'text' }), 'T'); assert.equal(E.iconOf({ type: 'shape' }), '▭');
assert.equal(E.hitTest([{ id: 'a', type: 'text', rect: { l: 0, t: 0, w: 50, h: 50 } }, { id: 'i1', type: 'image', rect: { l: 10, t: 10, w: 20, h: 20 } }], 15, 15), 'i1', 'ảnh nằm trên thì trúng ảnh');
assert.equal(E.hitTest([{ id: 'i1', type: 'image', rect: { l: 10, t: 10, w: 20, h: 20 } }], 60, 60), null);
{
  const r = E.resizePatch(IMG({ x: 20, y: 20, w: 20, h: 20 }), 'se', { l: 10, t: 10, w: 20, h: 20 }, 5, 5);
  assert.ok(r && r.patch.w > 20 && r.patch.h > 20 && r.patch.x > 20, JSON.stringify(r));
  assert.deepStrictEqual(E.handlesFor(IMG()).length, 8);
  assert.deepStrictEqual(E.handlesFor(IMG({ rotate: 10 })), [], 'ảnh xoay: không có chấm (như hình)');
}
{
  const l = IMG(); assert.equal(A.setAnim(l, { in: 'fade' }), true); assert.equal(l.anim.in, 'fade');
  assert.equal(A.setAnim(l, { in: 'shimmer' }), true, 'chuyển sang kiểu chỉ-chữ thì bỏ hiệu ứng'); assert.equal(l.anim, undefined);
}
console.log('tpl-image-layer-test: đạt');
