'use strict';
// T6.2: đo một lần, lần sau lấy từ bộ nhớ đệm; file đổi thì đo lại; file quá lớn bỏ qua.
const assert = require('assert');
const { LoudCache, MAX_BYTES } = require('../main/loudcache');
const mem = {}; const store = { get: (k, d) => (k in mem ? JSON.parse(mem[k]) : d), set: (k, v) => { mem[k] = JSON.stringify(v); } };
const files = { '/a.mp3': { size: 10, mtimeMs: 1 }, '/big.mp4': { size: MAX_BYTES + 1, mtimeMs: 1 } };
const stat = p => { if (!files[p]) throw new Error('mất'); return Object.assign({ isFile: () => true }, files[p]); };
let c = new LoudCache(store, stat);
let j = c.next(['/gone.mp3', '/big.mp4', '/a.mp3']);
assert.strictEqual(j.file, '/a.mp3'); assert.strictEqual(c.gain('/big.mp4'), 1); assert.strictEqual(c.gain('/a.mp3'), null);
assert.strictEqual(c.done('khoá lạ', 0.5), false);
assert.strictEqual(c.done(j.key, 0.5), true); assert.strictEqual(c.gain('/a.mp3'), 0.5);
c = new LoudCache(store, stat);
assert.strictEqual(c.next(['/a.mp3']), null, 'mở lại app không đo lại');
files['/a.mp3'].mtimeMs = 2; j = c.next(['/a.mp3']); assert.ok(j, 'file sửa thì đo lại');
c.done(j.key, null); assert.strictEqual(c.next(['/a.mp3']), null, 'đọc lỗi: thôi thử trong lần này');
assert.ok(new LoudCache(store, stat).next(['/a.mp3']), 'lần mở sau thử lại');
console.log('loudcache-test: đạt');
