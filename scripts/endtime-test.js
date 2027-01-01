'use strict';
// T5.1: giờ hết nhạc.
const assert = require('assert');
const { text } = require('../renderer/endtime');
const at = (h, m) => new Date(2026, 11, 31, h, m, 0).getTime();
const cur = { durationSec: 300 };
const s = o => Object.assign({ nowPlaying: cur, durationMs: 300000, positionMs: 60000, queue: [{ durationSec: 240 }] }, o);
assert.strictEqual(text(s(), at(22, 0)), 'Hết nhạc lúc 22:08');
assert.strictEqual(text(s(), at(23, 55)), 'Hết nhạc lúc 00:03', 'qua nửa đêm');
assert.strictEqual(text(s({ queue: [{ durationSec: 240 }, { durationSec: 0 }] }), at(22, 0)), 'Hết nhạc sau 22:08');
assert.strictEqual(text(s({ durationMs: 0, nowPlaying: { durationSec: 0 } }), at(22, 0)), 'Hết nhạc sau 22:04');
assert.strictEqual(text(s({ repeat: true }), at(22, 0)), '');
assert.strictEqual(text(s({ repeatList: true }), at(22, 0)), '');
assert.strictEqual(text(s({ stopAtEnd: true }), at(22, 0)), 'Hết nhạc lúc 22:04');
assert.strictEqual(text(s({ stopAtEnd: true, repeatList: true }), at(22, 0)), 'Hết nhạc lúc 22:04', 'Dừng thắng Lặp danh sách');
assert.strictEqual(text(s({ nowPlaying: { local: true, durationSec: 300, trim: { out: 120 } }, queue: [{ local: true, durationSec: 600, trim: { in: 30, out: 210 } }] }), at(22, 0)), 'Hết nhạc lúc 22:04', 'tính theo đoạn cắt');
assert.strictEqual(text({ nowPlaying: null, queue: [] }, at(22, 0)), '');
console.log('endtime-test: đạt');
