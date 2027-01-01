'use strict';
// T4.1: xoá khỏi hàng đợi rồi hoàn tác trong 10 giây: đúng chỗ, không tạo bài trùng, không tự phát.
const assert = require('assert');
const { Controller, S } = require('../main/controller');
const ids = 'abcd';
function mk() {
  const c = new Controller({ duckLevel: 20, fadeInSec: 0, restoreQueue: false, seedAutoplay: false, backend: 'IFRAME' }, { get: (k, d) => d, set() {} }, 'x');
  c.playItem = function (it) { this.holdNext = false; this.current = it; this.state = S.PLAYING; };
  for (const x of ids) c.add(x.repeat(11), x.toUpperCase(), '', 0, 'TV', 'end', false);
  return c;
}
const q = c => c.queue.map(i => i.title).join('');
const id = (c, t) => c.queue.find(i => i.title === t).itemId;

let c = mk(), x = id(c, 'C'); c.remove(x); assert.strictEqual(q(c), 'BD');
assert.strictEqual(c.undoRemove(x), 'ok'); assert.strictEqual(q(c), 'BCD'); assert.strictEqual(c.current.title, 'A');
assert.strictEqual(c.undoRemove(x), 'expired', 'chỉ hoàn tác một lần');

const b = id(c, 'B'), d = id(c, 'D'); c.remove(b); c.remove(d);
assert.strictEqual(c.undoRemove(d), 'ok'); assert.strictEqual(c.undoRemove(b), 'ok'); assert.strictEqual(q(c), 'BCD', 'xoá hai bài, trả ngược thứ tự thì đúng như cũ');

x = id(c, 'D'); c.remove(x); c.add('ddddddddddd', 'D', '', 0, 'TV', 'end', false);
assert.strictEqual(c.undoRemove(x), 'dup'); assert.strictEqual(q(c), 'BCD');

x = id(c, 'C'); c.remove(x); const now = Date.now; Date.now = () => now() + 10001;
assert.strictEqual(c.undoRemove(x), 'expired'); Date.now = now; assert.strictEqual(q(c), 'BD');

x = id(c, 'B'); c.remove(x); c.queueLimit = () => 1; assert.strictEqual(c.undoRemove(x), 'full'); c.queueLimit = () => 200;
assert.strictEqual(c.undoRemove(x), 'ok', 'còn hạn thì thử lại được');
console.log('undoremove-test: đạt'); process.exit(0);
