'use strict';
// T8.1: chuỗi phím → khoá/mở M/O/W/L/Space; ngoài ĐANG DIỄN không đổi.
const assert = require('assert');
const TG = require('../renderer/typeguard');
const ev = (key, extra) => Object.assign({ key, code: key === ' ' ? 'Space' : 'Key' + key.toUpperCase() }, extra);
const live = { live: true };
let g = TG.create();
assert.equal(g.keydown(ev('m'), live, 0).block, false, 'chưa gõ lạ: M chạy');
assert.deepEqual(g.keydown(ev('a'), live, 100), { block: false, started: true });
for (const k of ['m', 'M', 'o', 'w', 'l', ' ']) assert.equal(g.keydown(ev(k), live, 500).block, true, 'khoá ' + k);
assert.equal(g.keydown(ev('o', { repeat: true }), live, 1700).block, true, 'giữ phím đã bị chặn: vẫn chặn');
g.keyup(ev('o'));
assert.equal(g.keydown(ev('o'), live, 1599).block, true); g.keyup(ev('o'));
assert.equal(g.keydown(ev('o'), live, 1600).block, false, 'hết 1,5 giây');
// gõ tiếp ký tự lạ thì tính lại; chỉ báo lần đầu
g = TG.create();
g.keydown(ev('a'), live, 0);
assert.equal(g.keydown(ev('n'), live, 1000).started, false);
assert.equal(g.keydown(ev(' '), live, 2400).block, true);
// phím lệnh, tổ hợp, ô nhập, phím đã gán: không khoá
for (const [k, c] of [['1', live], ['f', live], ['/', live], ['+', live], ['Enter', live], ['ArrowUp', live], ['a', { live: true, typing: true }], ['b', { live: true, assigned: true }]]) {
  g = TG.create(); g.keydown(ev(k), c, 0); assert.equal(g.locked(10), false, 'không khoá: ' + k);
}
g = TG.create(); g.keydown(ev('a', { altKey: true }), live, 0); g.keydown(ev('s', { ctrlKey: true }), live, 0); assert.equal(g.locked(10), false);
g = TG.create(); g.keydown(ev('Process'), live, 0); assert.equal(g.locked(10), true, 'bộ gõ đang soạn chữ');
// đang giữ M từ trước (hạ nhạc) thì tín hiệu lặp vẫn qua
g = TG.create(); g.keydown(ev('m'), live, 0); g.keydown(ev('a'), live, 100);
assert.equal(g.keydown(ev('m', { repeat: true }), live, 200).block, false);
// ngoài ĐANG DIỄN: không đổi gì
g = TG.create();
g.keydown(ev('a'), { live: false }, 0);
for (const k of TG.GUARDED) assert.equal(g.keydown(ev(k), { live: false }, 10).block, false);
g.keydown(ev('a'), live, 20); g.keydown(ev('x'), { live: false }, 30);
assert.equal(g.keydown(ev('m'), live, 40).block, false, 'rời ĐANG DIỄN thì bỏ khoá');
console.log('typeguard-test: đạt');
