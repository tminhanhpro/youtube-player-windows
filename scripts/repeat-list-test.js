'use strict';
// S3.5b (node) — «Lặp danh sách»: hát xong thì bài USER quay về cuối hàng đợi; tắt / bỏ qua / bài gợi ý thì không.
const assert = require('assert');
const { Controller } = require('../main/controller');
const mem = {};
const c = new Controller({ store: { get: (k, d) => (k in mem ? mem[k] : d), set: (k, v) => { mem[k] = v; } }, settings: {} });
for (const m of ['playItem', 'prefetchHead', 'persist', 'cmd', 'publish', 'bump', 'emit', 'fillSeed']) c[m] = () => {};
c.playItem = it => { c.current = it; };
const song = (id, source) => ({ itemId: id, videoId: id, title: id, channel: '', durationSec: 0, source: source || 'USER', local: null });
const end = () => c.playerEvent('ended', c.current.itemId);
function run(source) { c.queue = [song('b')]; c.current = song('a', source); c.pos = 0; c.dur = 0; end(); }
run(); assert.deepStrictEqual(c.queue.map(x => x.videoId), [], 'tắt: không quay vòng');
c.setRepeatList(true);
run(); assert.strictEqual(c.current.videoId, 'b'); assert.deepStrictEqual(c.queue.map(x => x.videoId), ['a']);
run('SEED'); assert.deepStrictEqual(c.queue.map(x => x.videoId), [], 'bài gợi ý không quay vòng');
c.queue = [song('b')]; c.current = song('a'); c.skip(); assert.deepStrictEqual(c.queue.map(x => x.videoId), [], 'bỏ qua không quay vòng');
c.queue = []; c.current = song('a'); end(); assert.strictEqual(c.current.videoId, 'a', 'một bài: phát lại');
// S3.7b: ⏮ và ■
const log = []; c.cmd = m => log.push(m.type);
c.setRepeatList(false); c.history = []; c.queue = [song('b')]; c.current = song('a'); c.pos = 0;
assert.strictEqual(c.previous(), false, 'chưa có bài trước');
c.skip(); c.pos = 8000; assert.strictEqual(c.previous(), false, 'hát quá 5 giây: về đầu'); assert.strictEqual(c.current.videoId, 'b');
c.pos = 1000; assert.strictEqual(c.previous(), true); assert.strictEqual(c.current.videoId, 'a'); assert.deepStrictEqual(c.queue.map(x => x.videoId), ['b']);
log.length = 0; c.halt(); assert.strictEqual(c.userPaused, true); assert.ok(log.includes('seek'));
console.log('repeat-list-test OK');
