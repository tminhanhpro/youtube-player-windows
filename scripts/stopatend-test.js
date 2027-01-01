'use strict';
// T3.1: «Hết bài: Dừng». Ưu tiên: Lặp bài > Dừng > Lặp danh sách.
const assert = require('assert');
const { Controller, S } = require('../main/controller');
function mk() {
  const c = new Controller({ duckLevel: 20, fadeInSec: 0, restoreQueue: false, seedAutoplay: true, backend: 'IFRAME' }, { get: (k, d) => d, set() {} }, 'x');
  c.playItem = function (it) { this.holdNext = false; this.current = it; this.state = S.PLAYING; };
  c.seedPool = [{ itemId: 's', videoId: 'seedseedsee', source: 'SEED', title: 's' }];
  c.add('aaaaaaaaaaa', 'A', '', 0, 'TV', 'end', false);
  c.add('bbbbbbbbbbb', 'B', '', 0, 'TV', 'end', false);
  return c;
}
const end = c => c.playerEvent('ended', c.current.itemId);
const q = c => c.queue.map(i => i.title).join('');

let c = mk(); c.setStopAtEnd(true); end(c);
assert.strictEqual(c.current, null); assert.strictEqual(c.state, S.IDLE); assert.strictEqual(q(c), 'B');
c.add('ccccccccccc', 'C', '', 0, 'điện thoại', 'end', false);
assert.strictEqual(c.current, null, 'thêm bài không làm tự phát');
c.skip(); assert.strictEqual(c.current.title, 'B', '«Bài tiếp» vẫn chạy');
end(c); c.resume(); assert.strictEqual(c.current.title, 'C', 'bấm Phát cũng sang bài kế');
end(c); assert.strictEqual(c.current, null, 'không tự thêm bài gợi ý');
c.add('ddddddddddd', 'D', '', 0, 'TV', 'next', true, null, true); assert.strictEqual(c.current.title, 'D', 'chọn «phát ngay» vẫn phát');

c = mk(); c.setStopAtEnd(true); c.setRepeat(true); end(c); assert.strictEqual(c.current.title, 'A', 'Lặp bài thắng Dừng');
c = mk(); c.setStopAtEnd(true); c.setRepeatList(true); end(c); assert.strictEqual(c.current, null, 'Dừng thắng Lặp danh sách'); assert.strictEqual(q(c), 'BA');
c = mk(); end(c); assert.strictEqual(c.current.title, 'B', 'tắt công tắc: như cũ');
c = mk(); c.setStopAtEnd(true); c.queueLimit = () => 1; end(c); assert.ok(c.freeQueueFull(), 'giới hạn bản Free vẫn tính khi đang dừng');
assert.strictEqual(c.snapshot().stopAtEnd, true);
console.log('stopatend-test: đạt'); process.exit(0);
