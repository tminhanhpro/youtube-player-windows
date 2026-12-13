'use strict';
// U12.13a — logic thuần lọc mẫu theo nhóm (renderer/tpl-filter.js): đếm đúng, giữ thứ tự nhóm, lọc đúng, giá trị lạ/nhóm biến mất -> Tất cả,
// và khớp kho mẫu có sẵn THẬT (mọi mẫu có đúng một nhóm; tổng các nhóm = tổng mẫu).
const assert = require('assert'), path = require('path');
const F = require('../renderer/tpl-filter'), T = require('../main/templates');
const mk = (id, group) => ({ id, name: id, group, builtin: !!group, scenes: 1, layers: 1 });
const L = { builtin: [mk('a1', 'Vu Quy'), mk('b1', 'Tân Hôn'), mk('a2', 'Vu Quy'), mk('c1', 'Cảm ơn')], user: [{ id: 'u1', name: 'u1', group: 'Của tôi', builtin: false }] };

let o = F.options(L);
assert.deepEqual(o.map(x => x.label), ['Tất cả (5)', 'Vu Quy (2)', 'Tân Hôn (1)', 'Cảm ơn (1)', 'Mẫu của tôi (1)'], 'nhãn + đếm, nhóm theo thứ tự xuất hiện');
assert.deepEqual(o.map(x => x.key), ['all', 'g:Vu Quy', 'g:Tân Hôn', 'g:Cảm ơn', 'user']);
let v = F.apply(L, 'all'); assert.equal(v.groups.length, 3); assert.equal(v.user.length, 1); assert.ok(v.showBuiltin && v.showUser);
v = F.apply(L, 'g:Vu Quy'); assert.deepEqual(v.groups.map(g => [g.name, g.items.map(t => t.id)]), [['Vu Quy', ['a1', 'a2']]]); assert.equal(v.user.length, 0); assert.ok(v.showBuiltin && !v.showUser);
v = F.apply(L, 'user'); assert.equal(v.groups.length, 0); assert.equal(v.user.length, 1); assert.ok(!v.showBuiltin && v.showUser);
for (const bad of ['g:Không có', '', null, undefined, 'x', 5]) assert.equal(F.valid(L, bad), 'all', 'giá trị lạ -> Tất cả: ' + bad);
assert.equal(F.valid(L, 'user'), 'user');
// danh sách rỗng / thiếu không ném lỗi
assert.deepEqual(F.options(null).map(x => x.label), ['Tất cả (0)', 'Mẫu của tôi (0)']); assert.equal(F.apply({}, 'g:x').groups.length, 0);
// nhóm thiếu tên -> «Khác»
assert.equal(F.options({ builtin: [{ id: 'z' }], user: [] })[1].label, 'Khác (1)');
console.log('12.13a lọc nhóm (logic): nhãn, đếm, thứ tự, lọc, giá trị lạ -> Tất cả: đạt');

// kho mẫu thật
const real = T.loadBuiltin(path.join(__dirname, '..', 'renderer', 'templates')), RL = { builtin: real.list, user: [] };
const ro = F.options(RL), groups = ro.filter(x => x.key.startsWith('g:'));
assert.equal(ro[0].count, real.list.length, 'Tất cả = tổng mẫu có sẵn');
assert.equal(groups.reduce((n, g) => n + g.count, 0), real.list.length, 'tổng các nhóm = tổng mẫu (mỗi mẫu đúng một nhóm)');
for (const g of groups) assert.equal(F.apply(RL, g.key).groups.flatMap(x => x.items).length, g.count, g.key + ': lọc ra đúng số đếm');
assert.ok(groups.length >= 14, 'nhiều nhóm: ' + groups.length);
console.log('12.13a lọc nhóm trên ' + real.list.length + ' mẫu có sẵn / ' + groups.length + ' nhóm: đạt');
