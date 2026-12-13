'use strict';
// U12.4 — kiểu tô chữ (thuần, không cần trình duyệt): paintCss của renderer/tpl.js, làm sạch ở main/templates.js, setPaint của renderer/tpl-paint.js.
const assert = require('assert');
const T = require('../main/templates');
const P = require('../renderer/tpl.js');
const U = require('../renderer/tpl-paint.js');

// 1) danh sách trùng nhau ở ba nơi
assert.deepStrictEqual(T.PAINTS, P.PAINTS, 'PAINTS main = renderer');
assert.deepStrictEqual(U.CHOICES.map(c => c[0]), P.PAINTS, 'ô chọn có đủ 5 kiểu');
assert.deepStrictEqual(U.CHOICES.map(c => c[1]), ['Một màu', 'Ánh kim vàng', 'Ánh kim bạc', 'Vàng hồng', 'Gradient 2 màu']);

// 2) paintCss
const solid = P.paintCss({ color: '#ff0000' });
assert.strictEqual(solid.paint, 'solid'); assert.strictEqual(solid.color, '#ff0000'); assert.strictEqual(solid.clip, false); assert.strictEqual(solid.backgroundImage, '');
assert.strictEqual(P.paintCss({ shadow: true }).textShadow, '0 4px 14px rgba(0,0,0,.55)', 'một màu giữ đúng bóng cũ');
assert.strictEqual(P.paintCss({}).textShadow, '', 'không bóng như cũ');
for (const k of ['gold', 'silver', 'rose']) {
  const o = P.paintCss({ paint: k, color: '#123456', shadow: true, edge: true });
  assert.strictEqual(o.color, 'transparent'); assert.ok(o.clip && o.pad);
  assert.ok(o.backgroundImage.startsWith('linear-gradient(180deg,' + P.METAL[k].stops[0]), k + ' dùng bảng màu cố định');
  assert.ok(!o.backgroundImage.includes('#123456'), k + ' không lấy màu lớp');
  assert.ok(o.filter.startsWith('drop-shadow'), k + ' bóng = filter (không text-shadow)'); assert.strictEqual(o.textShadow, '');
  assert.ok(o.stroke.includes(P.METAL[k].edge));
  assert.strictEqual(P.paintCss({ paint: k }).filter, '', k + ' tắt bóng'); assert.strictEqual(P.paintCss({ paint: k }).stroke, '', k + ' tắt viền');
}
const g = P.paintCss({ paint: 'grad', color: '#ff0000', color2: '#0000ff', gradAngle: 45 });
assert.strictEqual(g.backgroundImage, 'linear-gradient(45deg,#ff0000,#0000ff)');
assert.strictEqual(P.paintCss({ paint: 'grad', color: '#ff0000', gradAngle: 999 }).backgroundImage, 'linear-gradient(360deg,#ff0000,#ffd27a)', 'góc bị ép, màu 2 mặc định');
// giá trị lạ -> an toàn, không bao giờ đưa chuỗi dữ liệu vào CSS
const evil = P.paintCss({ paint: 'grad', color: 'red;background:url(x)', color2: '#000);x:url(y' });
assert.strictEqual(evil.backgroundImage, 'linear-gradient(90deg,#ffffff,#ffd27a)');
assert.strictEqual(P.paintCss({ paint: 'neon' }).paint, 'solid', 'kiểu lạ -> một màu');
assert.strictEqual(P.paintCss(null).paint, 'solid');
console.log('U12.4 paintCss: 5 kiểu, ánh kim bảng màu cố định, bóng = filter, giá trị lạ về an toàn: đạt');

// 3) làm sạch dữ liệu (R2: mẫu cũ ra y như trước)
const used = () => new Set();
const base = { id: 'a', type: 'text', text: 'Chúc mừng' };
const plain = T.sanitizeLayer(base, used());
for (const k of ['paint', 'color2', 'gradAngle', 'edge']) assert.ok(!(k in plain), 'lớp cũ không có ' + k);
assert.ok(!('paint' in T.sanitizeLayer({ ...base, paint: 'solid' }, used())), 'solid không ghi');
assert.ok(!('paint' in T.sanitizeLayer({ ...base, paint: 'neon' }, used())), 'kiểu lạ bị bỏ');
const gold = T.sanitizeLayer({ ...base, paint: 'gold', color2: '#000000', gradAngle: 10, edge: true }, used());
assert.strictEqual(gold.paint, 'gold'); assert.strictEqual(gold.edge, true); assert.ok(!('color2' in gold) && !('gradAngle' in gold), 'ánh kim không giữ trường gradient');
const gr = T.sanitizeLayer({ ...base, paint: 'grad', color2: 'xanh', gradAngle: '400' }, used());
assert.strictEqual(gr.color2, '#ffd27a'); assert.strictEqual(gr.gradAngle, 360);
assert.ok(!('edge' in T.sanitizeLayer({ ...base, edge: 'yes' }, used())), 'edge chỉ nhận true');
assert.deepStrictEqual(T.problems({ id: 'x', name: 'x', scenes: [{ layers: [{ id: 'a', type: 'text', text: 'a', paint: 'neon', color2: 'z', gradAngle: 500 }] }] }).filter(p => /paint|color2|gradAngle/.test(p)).length, 3);
assert.deepStrictEqual(T.problems({ id: 'x', name: 'x', scenes: [{ layers: [{ id: 'a', type: 'text', text: 'a', paint: 'rose', edge: true }] }] }), []);
// mọi mẫu có sẵn vẫn sạch và không đổi
const L = T.loadBuiltin(require('path').join(__dirname, '..', 'renderer', 'templates')), lib = L.list;
assert.ok(lib.length >= 11); assert.deepStrictEqual(L.problems, []);
for (const t of lib) for (const sc of t.scenes) for (const l of sc.layers) assert.ok(!('paint' in l) || T.PAINTS.includes(l.paint));
console.log('U12.4 làm sạch: trường tuỳ chọn, mẫu cũ không đổi, problems() báo kiểu/màu/góc lạ: đạt');

// 4) setPaint (thao tác của ô chọn)
const l = { type: 'text', color: '#ffffff' };
assert.strictEqual(U.setPaint(l, 'gold'), true); assert.strictEqual(l.paint, 'gold'); assert.ok(l.shadow && l.edge, 'ánh kim lần đầu bật bóng + viền');
l.edge = false; assert.strictEqual(U.setPaint(l, 'silver'), true); assert.strictEqual(l.edge, false, 'đổi giữa các ánh kim giữ lựa chọn của người dùng');
assert.strictEqual(U.setPaint(l, 'silver'), false, 'cùng kiểu: không đổi (không ghi Hoàn tác)');
assert.strictEqual(U.setPaint(l, 'grad'), true); assert.strictEqual(l.color2, '#ffd27a'); assert.strictEqual(l.gradAngle, 90);
assert.strictEqual(U.setPaint(l, 'solid'), true); assert.ok(!('paint' in l) && !('color2' in l) && !('gradAngle' in l));
assert.strictEqual(U.setPaint(l, 'neon'), false); assert.strictEqual(U.setPaint({ type: 'shape' }, 'gold'), false);
console.log('U12.4 setPaint: bật sẵn bóng/viền cho ánh kim, về Một màu dọn trường thừa: đạt');
console.log('tpl-fill-test: OK');
