'use strict';
// U19.1 — phần thuần của «Phóng to Preview/Program»: fit() chọn cỡ khung phóng, giữ tỉ lệ, chừa lề, không ném lỗi với số lạ.
const assert = require('assert');
const { fit, MARGIN } = require('../renderer/zoompanel');
const near = (a, b, t, m) => assert.ok(Math.abs(a - b) <= t, (m || '') + ' ' + a + ' ≠ ' + b);
// màn rộng 1920×1080, khung 16:9: bị giới hạn bởi chiều cao
let f = fit(16 / 9, 1920, 1080); near(f.h, 1080 * (1 - 2 * MARGIN), 1, 'chiều cao chừa lề'); near(f.w / f.h, 16 / 9, 0.01, 'giữ tỉ lệ');
// khung dẹt 10:3: bị giới hạn bởi chiều rộng
f = fit(1280 / 384, 1920, 1080); near(f.w, 1920 * (1 - 2 * MARGIN), 1, 'chiều rộng chừa lề'); near(f.w / f.h, 1280 / 384, 0.02);
// khung dọc 9:16 trên màn ngang: theo chiều cao
f = fit(9 / 16, 1920, 1080); near(f.h, 1080 * (1 - 2 * MARGIN), 2); assert.ok(f.w < f.h);
// không bao giờ vượt màn
for (const [ar, w, h] of [[16 / 9, 800, 600], [3, 500, 900], [0.5, 1000, 300], [1, 1, 1]]) { f = fit(ar, w, h); assert.ok(f.w <= w && f.h <= h && f.w >= 1 && f.h >= 1, JSON.stringify([ar, w, h, f])); }
// số lạ → ép về 16:9, không ném lỗi (R4)
for (const bad of [0, -1, NaN, Infinity, null, undefined, 'x', 1e9]) { f = fit(bad, 1920, 1080); near(f.ar, 16 / 9, 1e-9, 'tỉ lệ lạ → 16:9'); }
assert.doesNotThrow(() => fit(16 / 9, 0, 0)); assert.doesNotThrow(() => fit(16 / 9, NaN, undefined));
// lề lạ → dùng lề mặc định
assert.deepEqual(fit(16 / 9, 1920, 1080, 0.9), fit(16 / 9, 1920, 1080)); assert.deepEqual(fit(16 / 9, 1920, 1080, -1), fit(16 / 9, 1920, 1080));
console.log('zoom-fit-test: OK');
