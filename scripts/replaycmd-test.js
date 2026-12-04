'use strict';
// GĐ21R.4 — main/replaycmd.js (logic thuần): kiểm đầu vào, ép tốc độ, trần số đoạn / dung lượng, chỉ gửi cho TV, KARAOKE bị từ chối, dừng an toàn.
const assert = require('assert');
const R = require('../main/replaycmd'), RC = require('../main/replayconf');

const ab = n => new Uint8Array(n).fill(7).buffer;
assert.equal(R.MAX_SEGS, 31); assert.equal(R.MAX_BYTES, 256 * 1024 * 1024);
assert.equal(R.MAX_SEGS * 2000 >= RC.BUF_MAX * 1000, true, 'đủ chỗ cho bộ đệm tối đa 60 giây (2 giây một đoạn)');

// mime
assert.equal(R.normMime('video/mp4;codecs=avc1.42E01E,mp4a.40.2'), 'video/mp4'); assert.equal(R.normMime('VIDEO/WEBM;codecs=vp9'), 'video/webm');
for (const m of [undefined, null, 5, '', 'text/html', 'video/x-evil']) assert.equal(R.normMime(m), 'video/webm', 'mime lạ về webm: ' + m);

// buildReplayCmd: hợp lệ
let b = R.buildReplayCmd({ src: [ab(10), new Uint8Array([1, 2, 3, 4, 5]).subarray(1, 4), ab(2)], mime: 'video/mp4;codecs=x', rate: 0.5 });
assert.equal(b.ok, true); assert.equal(b.cmd.type, 'replay'); assert.equal(b.cmd.segs, 3); assert.equal(b.cmd.bytes, 15); assert.equal(b.cmd.mime, 'video/mp4'); assert.equal(b.cmd.rate, 0.5);
assert.ok(b.cmd.src.every(x => x instanceof ArrayBuffer), 'mọi đoạn là ArrayBuffer');
assert.deepEqual([...new Uint8Array(b.cmd.src[1])], [2, 3, 4], 'TypedArray cắt đúng phần nhìn thấy, không lấy cả bộ đệm gốc');
// tốc độ: ép về tốc độ cho phép gần nhất; lạ thì mặc định 0,5
for (const [i, o] of [[0.1, 0.25], [0.6, 0.5], [0.7, 0.75], [5, 1], ['0,25', 0.25], ['x', 0.5], [undefined, 0.5], [null, 0.5]]) assert.equal(R.buildReplayCmd({ src: [ab(1)], rate: i }).cmd.rate, o, 'rate ' + i);
// bị từ chối
const why = x => R.buildReplayCmd(x).why;
for (const x of [undefined, null, 5, 'a', {}, { src: 'x' }, { src: {} }]) assert.equal(why(x), 'args', 'args: ' + JSON.stringify(x));
assert.equal(why({ src: [] }), 'empty');
assert.equal(why({ src: Array.from({ length: 32 }, () => ab(1)) }), 'toomany'); assert.equal(R.buildReplayCmd({ src: Array.from({ length: 31 }, () => ab(1)) }).ok, true, '31 đoạn vẫn nhận');
for (const bad of [ab(0), 'chuỗi', 5, null, undefined, {}, [1, 2], { byteLength: 3 }]) assert.equal(why({ src: [ab(3), bad] }), 'badseg', 'đoạn hỏng: ' + JSON.stringify(bad));
assert.equal(why({ src: [new ArrayBuffer(R.MAX_BYTES / 2 + 1), new ArrayBuffer(R.MAX_BYTES / 2)] }), 'toobig'); assert.equal(R.buildReplayCmd({ src: [new ArrayBuffer(R.MAX_BYTES / 2), new ArrayBuffer(R.MAX_BYTES / 2)] }).ok, true, 'đúng trần thì nhận');

// createReplayPlay
function mk(o) { const sent = []; const env = Object.assign({ hasTv: () => true, mode: () => 'FULL', send: c => { sent.push(c); } }, o || {}); return { rp: R.createReplayPlay(env), sent }; }
let t = mk(); let r = t.rp.play({ src: [ab(4), ab(6)], mime: 'video/webm', rate: 0.25 });
assert.deepEqual(r, { ok: true, segs: 2, bytes: 10, rate: 0.25 }); assert.equal(t.sent.length, 1); assert.equal(t.sent[0].type, 'replay'); assert.equal(t.sent[0].rate, 0.25); assert.equal(t.sent[0].stop, undefined);
t = mk({ mode: () => 'SMIX' }); assert.equal(t.rp.play({ src: [ab(1)] }).ok, true, 'SMIX được phát lại');
t = mk({ mode: () => 'KARAOKE' }); assert.deepEqual(t.rp.play({ src: [ab(1)] }), { ok: false, why: 'nomode' }); assert.equal(t.sent.length, 0, 'KARAOKE không gửi gì');
t = mk({ hasTv: () => false }); assert.deepEqual(t.rp.play({ src: [ab(1)] }), { ok: false, why: 'notv' }); assert.equal(t.sent.length, 0, 'chưa có màn LED không gửi gì');
t = mk({ mode: () => 'KARAOKE', hasTv: () => false }); assert.equal(t.rp.play({ src: [ab(1)] }).why, 'nomode', 'KARAOKE báo trước');
t = mk(); assert.equal(t.rp.play({ src: [] }).why, 'empty'); assert.equal(t.sent.length, 0, 'đầu vào hỏng không gửi gì');
t = mk({ send: () => false }); assert.equal(t.rp.play({ src: [ab(1)] }).why, 'nosend', 'cửa sổ TV mất giữa chừng');
t = mk({ send: () => { throw new Error('boom'); } }); assert.equal(t.rp.play({ src: [ab(1)] }).why, 'nosend', 'gửi lỗi không làm sập main');
t = mk({ mode: () => { throw new Error('x'); } }); assert.equal(t.rp.play({ src: [ab(1)] }).ok, true, 'đọc chế độ lỗi thì coi như không phải KARAOKE');
// stop
t = mk(); assert.deepEqual(t.rp.stop(), { ok: true }); assert.deepEqual(t.sent, [{ type: 'replay', stop: true }]); t.rp.stop(); assert.equal(t.sent.length, 2, 'dừng nhiều lần vẫn an toàn');
t = mk({ hasTv: () => false }); assert.deepEqual(t.rp.stop(), { ok: false, why: 'notv' }); assert.equal(t.sent.length, 0);
t = mk({ mode: () => 'KARAOKE' }); assert.equal(t.rp.stop().ok, true, 'dừng luôn dùng được kể cả KARAOKE');
t = mk({ send: () => { throw new Error('boom'); } }); assert.equal(t.rp.stop().ok, true);
assert.equal(R.createReplayPlay().play({ src: [ab(1)] }).why, 'notv', 'không có env thì không sập');

console.log('replaycmd-test: ĐẠT');
