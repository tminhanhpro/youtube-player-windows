'use strict';
// U9.6d (node) — ngân sách hiệu năng Video FX: bảng điểm đủ mọi hiệu ứng đã đăng ký, cộng điểm lớp + composition, ẩn/solo, trần 6 bộ vẽ,
// mức ok/near/over, câu cảnh báo khi quá tải chỉ đúng hiệu ứng nặng nhất, đầu vào lạ không ném lỗi, và dây nối ở kmix.html / kmix.js / kmixcomp.js.
const assert = require('assert'), fs = require('fs'), path = require('path');
const rd = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
const B = require('../renderer/vfx-budget');

// 1) mọi hiệu ứng đã viết trong ba file đều có điểm RIÊNG (không rơi vào điểm mặc định)
const ids = [];
for (const f of ['renderer/vfx-color.js', 'renderer/vfx-distort-a.js', 'renderer/vfx-distort-b.js']) for (const m of rd(f).matchAll(/id:\s*'([a-z0-9_-]+)'/g)) ids.push(m[1]);
assert.strictEqual(ids.length, 23, '23 hiệu ứng (11 Màu + 12 Biến dạng)');
for (const id of ids) assert.ok(Object.prototype.hasOwnProperty.call(B.COST, id), 'thiếu điểm cho ' + id);
for (const k of Object.keys(B.COST)) assert.ok(ids.includes(k), 'điểm cho hiệu ứng không tồn tại: ' + k);
assert.strictEqual(B.costOf('sepia'), 1); assert.strictEqual(B.costOf('kaleido'), 3); assert.strictEqual(B.costOf('khong-co'), 2); assert.strictEqual(B.costOf(null), 2);
assert.strictEqual(B.costOf('constructor'), 2, 'id kiểu Object.prototype không lọt');

// 2) điểm từng phần
assert.strictEqual(B.layerCost([]), 0); assert.strictEqual(B.layerCost(null), 0);
assert.strictEqual(B.layerCost([{ id: 'sepia' }]), B.PER_LAYER + 1);
assert.strictEqual(B.layerCost([{ id: 'sepia', on: false }]), 0, 'mọi mục tắt = 0');
assert.strictEqual(B.layerCost([{ id: 'sepia', on: false }, { id: 'tunnel' }]), B.PER_LAYER + 3, 'mục tắt không tính');
assert.strictEqual(B.layerCost([{ id: 'tunnel' }, { id: 'tunnel' }, { id: 'tunnel' }, { id: 'tunnel' }, { id: 'tunnel' }]), B.PER_LAYER + 12, 'chỉ 4 mục đầu');
assert.strictEqual(B.compCost([]), 0); assert.strictEqual(B.compCost([{ id: 'invert', on: false }]), 0);
assert.strictEqual(B.compCost([{ id: 'invert' }, { id: 'sepia' }]), B.COMP_BASE + 2 * B.COMP_STEP);
assert.strictEqual(B.compCost(Array.from({ length: 20 }, () => ({ id: 'invert' }))), B.COMP_BASE + 8 * B.COMP_STEP, 'tối đa 8 bước');

// 3) assess: ví dụ trong tài liệu (21/24) và các mức
const names = { kaleido: 'Kaleidoscope', tunnel: 'Tunnel', twirl: 'Twirl', ripple: 'Ripple', sepia: 'Sepia', invert: 'Invert' };
const nameOf = id => names[id] || id;
const st = { layers: [{ id: 'a', name: 'Lớp 1', fx: [{ id: 'kaleido' }, { id: 'tunnel' }, { id: 'twirl' }, { id: 'ripple' }] }, { id: 'b', name: 'Lớp 2', fx: [{ id: 'sepia' }] }, { id: 'c', name: 'Lớp 3' }], compFx: [{ id: 'invert' }] };
let r = B.assess(st, { nameOf });
assert.strictEqual(r.total, 21); assert.strictEqual(r.budget, 24); assert.strictEqual(r.level, 'near'); assert.strictEqual(r.ctl, 2); assert.strictEqual(r.ctlOver, false);
assert.strictEqual(r.items.length, 3); assert.strictEqual(r.effects.length, 6); assert.deepStrictEqual(r.warn, [], 'gần trần mà máy chưa quá tải: chưa cảnh báo ở thanh dưới');
assert.ok(/21\/24/.test(r.label) && /88%/.test(r.title) && /chưa đo trên máy thật/.test(r.title));
assert.strictEqual(B.assess({ layers: [], compFx: [] }).level, 'ok'); assert.strictEqual(B.assess({ layers: [], compFx: [] }).total, 0);
assert.ok(/Chưa có hiệu ứng/.test(B.assess({}).title));
assert.strictEqual(B.assess({ layers: [{ id: 'a', fx: [{ id: 'invert' }] }] }).level, 'ok');
// đúng ranh giới: 18/24 = 75% -> near; 17/24 -> ok; 25/24 -> over; 24/24 -> near (không vượt)
const mk = n => ({ layers: [{ id: 'a', fx: [{ id: 'sepia' }] }], compFx: [] });   // 3 điểm
assert.strictEqual(B.assess(mk(), { budget: 4 }).level, 'near');   // 3/4 = 75%
assert.strictEqual(B.assess(mk(), { budget: 4.1 }).level, 'ok');   // 73%
assert.strictEqual(B.assess(mk(), { budget: 3 }).level, 'near');   // 100% chưa vượt
assert.strictEqual(B.assess(mk(), { budget: 2.9 }).level, 'over');
assert.strictEqual(B.assess(mk(), { budget: -5 }).budget, 24, 'ngân sách xấu → mặc định'); assert.strictEqual(B.assess(mk(), { budget: NaN }).budget, 24);

// 4) vượt trần: câu cảnh báo có tên hiệu ứng nặng nhất
const heavy = { layers: [1, 2, 3].map(i => ({ id: 'L' + i, name: 'Lớp ' + i, fx: [{ id: 'kaleido' }, { id: 'tunnel' }, { id: 'twirl' }] })), compFx: [] };   // 3 × 11 = 33
r = B.assess(heavy, { nameOf }); assert.strictEqual(r.total, 33); assert.strictEqual(r.level, 'over'); assert.strictEqual(r.warn.length, 1);
assert.ok(/33\/24/.test(r.warn[0]) && /Kaleidoscope \(Lớp 1\)/.test(r.warn[0]), r.warn[0]);

// 5) ẩn / solo
const hid = { layers: [{ id: 'a', fx: [{ id: 'tunnel' }], hidden: true }, { id: 'b', fx: [{ id: 'sepia' }] }] };
assert.strictEqual(B.assess(hid).total, B.PER_LAYER + 1, 'lớp ẩn không tính'); assert.strictEqual(B.assess(hid).ctl, 1);
const solo = { layers: [{ id: 'a', fx: [{ id: 'tunnel' }], solo: true }, { id: 'b', fx: [{ id: 'sepia' }] }] };
assert.strictEqual(B.assess(solo).total, B.PER_LAYER + 3, 'có solo thì lớp khác không tính');
const soloHid = { layers: [{ id: 'a', fx: [{ id: 'tunnel' }], solo: true, hidden: true }, { id: 'b', fx: [{ id: 'sepia' }] }] };
assert.strictEqual(B.assess(soloHid).total, B.PER_LAYER + 1, 'solo nhưng ẩn thì không làm lớp khác mất');

// 6) trần 6 bộ vẽ
const seven = { layers: Array.from({ length: 7 }, (_, i) => ({ id: 'L' + i, name: 'Lớp ' + (i + 1), fx: [{ id: 'sepia' }] })) };   // 7 × 3 = 21
r = B.assess(seven); assert.strictEqual(r.ctl, 7); assert.strictEqual(r.ctlOver, true); assert.strictEqual(r.level, 'near');
assert.ok(r.warn.length === 1 && /7 lớp/.test(r.warn[0]) && /6 lớp/.test(r.warn[0]), r.warn.join('|'));
assert.strictEqual(B.assess({ layers: seven.layers.slice(0, 6) }).ctlOver, false);

// 7) quá tải (FPS 18.8) + có hiệu ứng → chỉ hiệu ứng nặng nhất, ưu tiên lớp chạy chậm
const two = { layers: [{ id: 'a', name: 'Lớp 1', fx: [{ id: 'tunnel' }] }, { id: 'b', name: 'Lớp 2', fx: [{ id: 'sepia' }, { id: 'tile' }] }] };
r = B.assess(two, { nameOf, fps: { overloaded: true, slow: ['b'], rafBad: false } });
assert.ok(r.warn.length === 1 && /tắt tile \(Lớp 2\)/.test(r.warn[0]), 'lớp chậm là Lớp 2 → tile, dù tunnel nặng hơn: ' + r.warn.join('|'));
r = B.assess(two, { nameOf, fps: { overloaded: true, slow: [], rafBad: true } });
assert.ok(/tắt Tunnel \(Lớp 1\)|tắt tunnel \(Lớp 1\)/.test(r.warn[0]), 'không rõ lớp nào chậm → nặng nhất chung: ' + r.warn.join('|'));
r = B.assess(two, { nameOf, fps: { overloaded: true, slow: ['zzz'] } });
assert.ok(/Tunnel \(Lớp 1\)/.test(r.warn[0]), 'lớp chậm không có hiệu ứng → nặng nhất chung');
assert.deepStrictEqual(B.assess(two, { fps: { overloaded: true, slow: ['b'], hidden: true } }).warn, [], 'cửa sổ LED ẩn: không đánh giá quá tải');
assert.deepStrictEqual(B.assess(two, { fps: { overloaded: false, slow: [] } }).warn, [], 'FPS ổn: không cảnh báo');
assert.deepStrictEqual(B.assess({ layers: [{ id: 'a', name: 'L', fx: [] }] }, { fps: { overloaded: true, slow: ['a'] } }).warn, [], 'quá tải mà không có hiệu ứng: câu này không đổ lỗi cho hiệu ứng');
r = B.assess({ layers: [], compFx: [{ id: 'invert' }] }, { nameOf, fps: { overloaded: true, rafBad: true } });
assert.ok(/Invert \(Composition effects\)/.test(r.warn[0]), r.warn[0]);
// quá tải + vượt trần + hơn 6 lớp: đủ 3 câu, thứ tự cố định
const all = { layers: Array.from({ length: 7 }, (_, i) => ({ id: 'L' + i, name: 'Lớp ' + (i + 1), fx: [{ id: 'kaleido' }, { id: 'tunnel' }] })) };
r = B.assess(all, { nameOf, fps: { overloaded: true, slow: ['L3'] } }); assert.strictEqual(r.warn.length, 3);
assert.ok(/hơn|7 lớp/.test(r.warn[0]) && /rất nặng/.test(r.warn[1]) && /quá tải/.test(r.warn[2]));

// 8) đầu vào lạ không ném lỗi (R4)
for (const bad of [undefined, null, 0, 'x', [], { layers: 'x' }, { layers: [null, 1, 'a', { fx: 'x' }, { fx: [null, 3, {}] }], compFx: 'x' }, { layers: Array.from({ length: 99 }, () => ({ fx: [{ id: 'tunnel' }] })) }]) {
  const x = B.assess(bad, { nameOf: () => { throw new Error('boom'); }, fps: 'x', budget: 'x' });
  assert.ok(Number.isFinite(x.total) && x.total >= 0 && ['ok', 'near', 'over'].includes(x.level) && Array.isArray(x.warn), JSON.stringify(bad));
}
assert.ok(B.assess({ layers: Array.from({ length: 99 }, () => ({ fx: [{ id: 'tunnel' }] })) }).ctl <= 12, 'tối đa 12 lớp được xét');
assert.strictEqual(B.assess({ layers: [{ id: 'a', fx: [{ id: 'tunnel' }] }] }, { nameOf: () => { throw new Error('x'); } }).effects[0].name, 'tunnel', 'nameOf lỗi → dùng id');

// 9) dây nối ở giao diện (không đụng IPC, không đụng KARAOKE)
const html = rd('renderer/kmix.html'), js = rd('renderer/kmix.js'), comp = rd('renderer/kmixcomp.js'), pre = rd('main/preload.js');
assert.ok(html.indexOf('vfx-budget.js') > html.indexOf('vfx-comp.js') && html.indexOf('vfx-budget.js') < html.indexOf('kmix' + 'comp.js'), 'vfx-budget.js nạp sau vfx-comp.js, trước kmixcomp.js');
assert.ok(/id="cpBudget"/.test(html) && /#cpBudget:empty\{display:none\}/.test(html), 'có dòng #cpBudget (rỗng thì ẩn)');
assert.ok(/function budgetInfo\(/.test(js) && /parts\.push\(\.\.\.bi\.warn\)/.test(js), 'warnText có câu ngân sách');
assert.ok(/budgetInfo\(null\)/.test(comp) && /\$\('cpBudget'\)/.test(comp), 'hộp Composition effects vẽ dòng ngân sách');
assert.ok(!/budget/i.test(pre), 'không thêm kênh IPC cho ngân sách');
assert.ok(!/vfx-budget/.test(rd('renderer/dashboard.html')), 'KARAOKE/dashboard không nạp vfx-budget');
console.log('vfx-budget-test: OK');
