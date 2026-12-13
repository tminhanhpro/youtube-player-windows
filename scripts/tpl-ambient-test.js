'use strict';
// U12.4b.b — nền động của mẫu `ambient:{fxId,params}` (logic thuần): làm sạch, problems(), mẫu cũ không đổi (R2), giá trị lạ về an toàn (R4),
// id nền động trỏ đúng LED FX phủ được trong sổ hiệu ứng (nạp giống main.js).
const assert = require('assert'), path = require('path');
const T = require('../main/templates');
const FXGEN = require('../renderer/fx-gen'), PART = require('../renderer/fx-particles');
for (const lot of ['fx-lot-cuoi', 'fx-lot-letet', 'fx-lot-sankhau', 'fx-lot-anhsang', 'fx-lot-thiennhien', 'fx-lot-vuinhon', 'fx-lot-congnghe']) require('../renderer/' + lot).register(FXGEN, PART);

const L = { id: 'a', type: 'text', text: 'Chúc mừng' }, mk = amb => ({ id: 'abc', name: 'T', ...(amb === undefined ? {} : { ambient: amb }), scenes: [{ layers: [L] }] });
// 1) mẫu cũ: không có trường ambient
assert.ok(!('ambient' in T.sanitizeTemplate(mk())), 'mẫu cũ không có ambient');
for (const bad of [null, 'petals', 5, [], {}, { fxId: 5 }, { fxId: '' }, { fxId: 'a b' }, { fxId: 'x'.repeat(41) }, { fxId: '<script>' }, { params: {} }]) assert.ok(!('ambient' in T.sanitizeTemplate(mk(bad))), 'ambient lạ bị bỏ: ' + JSON.stringify(bad));
// 2) hợp lệ + ép số/màu
assert.deepStrictEqual(T.sanitizeTemplate(mk({ fxId: 'petals' })).ambient, { fxId: 'petals', params: {} }, 'không tham số = {}');
assert.deepStrictEqual(T.sanitizeTemplate(mk({ fxId: 'cw_tim_vang', params: { color: '#FFAA00', speed: '0.5', density: 1.5 } })).ambient, { fxId: 'cw_tim_vang', params: { color: '#ffaa00', speed: 0.5, density: 1.5 } });
assert.deepStrictEqual(T.sanitizeTemplate(mk({ fxId: 'petals', params: { color: '#fa0', speed: 99, density: -4 } })).ambient.params, { color: '#ffaa00', speed: 3, density: 0.25 }, 'số bị ép vào khoảng, #rgb nở ra #rrggbb');
assert.deepStrictEqual(T.sanitizeTemplate(mk({ fxId: 'petals', params: { color: 'đỏ', speed: 'nhanh' } })).ambient.params, { speed: 1 }, 'màu sai bỏ, số sai về mặc định');
assert.deepStrictEqual(T.sanitizeTemplate(mk({ fxId: 'petals', params: { color: '#11223344' } })).ambient.params, {}, 'không nhận màu có alpha');
assert.deepStrictEqual(T.sanitizeTemplate(mk({ fxId: 'petals', params: 'x' })).ambient, { fxId: 'petals', params: {} });
// 3) resolve() giữ ambient, không đụng mẫu gốc
const t = T.sanitizeTemplate(mk({ fxId: 'petals', params: { speed: 2 } })), snap = JSON.stringify(t), r = T.resolve(t, {});
assert.deepStrictEqual(r.ambient, t.ambient); assert.strictEqual(JSON.stringify(t), snap);
// 4) problems()
const prob = a => T.problems(mk(a)).filter(p => /ambient/.test(p));
assert.deepStrictEqual(prob({ fxId: 'petals', params: { color: '#ffffff', speed: 1, density: 1 } }), []); assert.deepStrictEqual(prob(undefined), []);
assert.strictEqual(prob('x').length, 1); assert.strictEqual(prob({ fxId: 'a b' }).length, 1); assert.strictEqual(prob({ fxId: 'petals', params: 5 }).length, 1);
assert.strictEqual(prob({ fxId: 'petals', params: { color: 'x', speed: 9, density: 0 } }).length, 3);
// 5) mẫu có sẵn: sạch; nếu có ambient thì id phải là LED FX phủ được
const Lb = T.loadBuiltin(path.join(__dirname, '..', 'renderer', 'templates'));
assert.deepStrictEqual(Lb.problems, []);
let withAmb = 0;
for (const x of Lb.list) if (x.ambient) { withAmb++; const d = FXGEN.get(x.ambient.fxId); assert.ok(d && d.overlay === true, x.id + ': nền động ' + x.ambient.fxId + ' phải là LED FX phủ được'); }
// 6) các id dùng cho nền động cưới có thật
for (const id of ['petals', 'sakura', 'hearts', 'cw_canhhoa_hong', 'cw_tim_vang', 'cw_nhan_lo_lung']) { const d = FXGEN.get(id); assert.ok(d && d.overlay === true, id + ' là LED FX phủ được'); }
console.log('U12.4b.b nền động (làm sạch, problems, resolve, id có thật; ' + withAmb + ' mẫu có sẵn dùng): đạt');
