'use strict';
const assert = require('assert'), S = require('../renderer/stage3d-core');
const st = { cabin: { pw: 128, ph: 128, mmw: 500, mmh: 500 }, cols: 12, rows: 6 };
const near = (a, b, e = 0.02) => assert.ok(Math.abs(a - b) <= e, a + ' ≠ ' + b);
// chuẩn hoá giá trị lạ
assert.deepStrictEqual(S.normShape(null), { shape: 'flat', joint: 5, view: 30 });
assert.deepStrictEqual(S.normShape({ shape: 'x', joint: 99, view: -999 }), { shape: 'flat', joint: 30, view: -80 });
assert.strictEqual(S.normShape({ joint: 'abc' }).joint, 5);
// phẳng: dây cung = bề ngang, sâu 0, không bán kính
let p = S.plan(st, { shape: 'flat' });
near(p.chordM, 6); near(p.depthM, 0); near(p.widthM, 6); near(p.heightM, 3); assert.strictEqual(p.radiusM, null); assert.strictEqual(p.arcDeg, 0);
assert.ok(p.text.startsWith('Màn phẳng') && p.text.includes('72 cabin'));
// cong: khớp 5°, 12 cột → tổng 55°, bán kính = w / (2 sin(j/2))
p = S.plan(st, { shape: 'curve', joint: 5 });
near(p.arcDeg, 55); near(p.radiusM, 0.5 / (2 * Math.sin(Math.PI * 2.5 / 180)), 0.01);
assert.ok(p.depthM > 0.3 && p.chordM < 6, 'cong thì dây cung ngắn hơn và có độ sâu');
// hai đầu ra phía khán giả (z lớn), giữa sâu nhất (z nhỏ nhất = 0); đối xứng
const g = p.groups; assert.strictEqual(g.length, 12);
assert.ok(g[0].z > g[5].z && g[11].z > g[6].z); near(g[0].z, g[11].z, 0.001); near(g[0].x, -g[11].x, 0.001);
assert.ok(g[0].headingDeg * g[11].headingDeg < 0, 'hai đầu nghiêng ngược chiều');
// khớp 0 khi cong = phẳng
near(S.plan(st, { shape: 'curve', joint: 0 }).depthM, 0);
// 1 cột: không có khớp
p = S.plan({ ...st, cols: 1 }, { shape: 'curve', joint: 20 }); assert.strictEqual(p.arcDeg, 0); assert.ok(p.text.startsWith('Màn phẳng'));
// nhiều cột: gom nhóm ≤ 64, tổng góc ≤ 360 và báo giới hạn
p = S.plan({ ...st, cols: 4096 }, { shape: 'curve', joint: 30 });
assert.ok(p.groups.length <= 64 && p.groups.length > 1); assert.ok(p.arcDeg <= 360.01 && p.clamped); assert.ok(p.text.includes('360'));
assert.strictEqual(p.groups.reduce((a, q) => a + q.span, 0), 4096);
// giá trị bậy không ném lỗi (R4)
assert.ok(S.plan(null, null).ok); assert.ok(S.plan({ cols: 'x', rows: -3 }, { shape: 'curve', joint: NaN }).ok);
console.log('stage3d-core-test OK');
