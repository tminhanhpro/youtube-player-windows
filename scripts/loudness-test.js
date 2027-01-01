'use strict';
// T6.1: từ mẫu âm thanh ra hệ số 0–1 (tín hiệu giả).
const assert = require('assert');
const L = require('../main/loudness');
const sr = 8000;
const sine = (amp, sec) => Float32Array.from({ length: sr * sec }, (_, i) => amp * Math.sin(2 * Math.PI * 440 * i / sr));
const near = (a, b, t) => assert.ok(Math.abs(a - b) <= (t || 0.01), a + ' ≠ ' + b);
near(L.level([sine(1, 2)], sr), -3.01, 0.05);
near(L.measure([sine(1, 2)], sr), 0.25);                         // -3 dB: hạ tới sàn
near(L.measure([sine(0.5, 2)], sr), Math.pow(10, (-16 + 9.03) / 20));
assert.strictEqual(L.measure([sine(0.05, 2)], sr), 1, 'bài nhỏ không nâng');
assert.strictEqual(L.measure([new Float32Array(sr * 2)], sr), 1, 'im lặng');
assert.strictEqual(L.measure([], sr), 1);
const gap = new Float32Array(sr * 20); gap.set(sine(0.5, 2));
near(L.level([gap], sr), -9.03, 0.05);                            // đoạn lặng dài không kéo mức xuống
const quietTail = new Float32Array(sr * 10); quietTail.set(sine(0.5, 2)); quietTail.set(sine(0.02, 8), sr * 2);
near(L.level([quietTail], sr), -9.03, 0.05);
near(L.level([sine(0.5, 2), sine(0.5, 2)], sr), -9.03, 0.05);
console.log('loudness-test: đạt');
