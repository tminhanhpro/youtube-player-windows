'use strict';
// U6.1 (node) — main/layermap.js: chuẩn hoá map từng lớp, căn, đổi cỡ giữ tỉ lệ, homography -> matrix3d (kiểm số).
const assert = require('assert');
const M = require('../main/layermap');
const near = (a, b, eps = 1e-6) => assert.ok(Math.abs(a - b) <= eps, a + ' != ' + b);
const pt = (H, x, y, ex, ey) => { const p = M.applyH(H, x, y); near(p.x, ex, 1e-4); near(p.y, ey, 1e-4); };

// ---- normMap: thiếu/hỏng -> null (R4); giá trị lạ ép về an toàn; chỉ giữ trường khác mặc định
for (const bad of [null, undefined, 5, 'x', [], {}, { x: 1, y: 2, w: 3 }, { x: 'a', y: 0, w: 1, h: 1 }, { x: NaN, y: 0, w: 1, h: 1 }, { x: 0, y: 0, w: Infinity, h: 1 }]) assert.equal(M.normMap(bad), null);
assert.deepEqual(M.normMap({ x: 10, y: 20, w: 300, h: 100 }), { x: 10, y: 20, w: 300, h: 100 }, 'chỉ 4 số: không thêm trường mặc định');
assert.deepEqual(M.normMap({ x: 1e9, y: -1e9, w: 0, h: 1e9 }), { x: 16384, y: -16384, w: 1, h: 16384 }, 'ép khoảng');
assert.equal(M.normMap({ x: 0, y: 0, w: 10, h: 10, rot: 370 }).rot, 10); assert.equal(M.normMap({ x: 0, y: 0, w: 10, h: 10, rot: 190 }).rot, -170); assert.equal(M.normMap({ x: 0, y: 0, w: 10, h: 10, rot: 180 }).rot, 180);
assert.ok(!('rot' in M.normMap({ x: 0, y: 0, w: 10, h: 10, rot: 360 })) && !('rot' in M.normMap({ x: 0, y: 0, w: 10, h: 10, rot: 'x' })), 'xoay 0/lạ -> bỏ');
// crop
const c1 = M.normMap({ x: 0, y: 0, w: 100, h: 100, crop: { l: 0.8, r: 0.8, t: -1, b: 'z' } }); assert.ok(c1.crop.l + c1.crop.r <= 0.9 + 1e-9 && c1.crop.t === 0 && c1.crop.b === 0, 'cắt tổng ≤ 90 %, giá trị lạ = 0'); near(c1.crop.l, c1.crop.r);
assert.ok(!('crop' in M.normMap({ x: 0, y: 0, w: 1, h: 1, crop: { l: 0, t: 0, r: 0, b: 0 } })));
// radius / border
assert.equal(M.normMap({ x: 0, y: 0, w: 100, h: 40, radius: 999 }).radius, 20, 'bo góc ≤ nửa cạnh ngắn'); assert.ok(!('radius' in M.normMap({ x: 0, y: 0, w: 100, h: 40, radius: -5 })));
assert.deepEqual(M.normMap({ x: 0, y: 0, w: 9, h: 9, border: { w: 999, color: '#FF0000' } }).border, { w: 50, color: '#ff0000' }); assert.equal(M.normMap({ x: 0, y: 0, w: 9, h: 9, border: { w: 3, color: 'red' } }).border.color, '#ffffff', 'màu lạ -> trắng'); assert.ok(!('border' in M.normMap({ x: 0, y: 0, w: 9, h: 9, border: { w: 0, color: '#fff000' } })));
// input
assert.deepEqual(M.normMap({ x: 0, y: 0, w: 9, h: 9, input: { x: 0.9, y: 0, w: 0.5, h: 1 } }).input, { x: 0.5, y: 0, w: 0.5, h: 1 }, 'vùng nguồn không vượt mép'); assert.ok(!('input' in M.normMap({ x: 0, y: 0, w: 9, h: 9, input: { x: 0, y: 0, w: 1, h: 1 } })), 'cả khung = mặc định');
assert.equal(M.normMap({ x: 0, y: 0, w: 9, h: 9, input: { x: 0, y: 0, w: 0, h: 5 } }).input.w, 0.01);
// corners: lồi mới giữ; mặc định (= hộp) bỏ; sai -> bỏ
assert.ok(!('corners' in M.normMap({ x: 0, y: 0, w: 100, h: 50, corners: [0, 0, 100, 0, 100, 50, 0, 50] })), 'tứ giác = hộp -> không ghi');
assert.deepEqual(M.normMap({ x: 0, y: 0, w: 100, h: 50, corners: [10, 0, 90, 0, 100, 50, 0, 50] }).corners, [10, 0, 90, 0, 100, 50, 0, 50]);
for (const bad of [[0, 0, 100, 0, 0, 50, 100, 50], [0, 0, 1, 1, 2, 2, 3, 3], [0, 0, 100, 0, 100, 50], 'x', [0, 0, 100, 0, 100, 50, 0, NaN]]) assert.ok(!('corners' in M.normMap({ x: 0, y: 0, w: 100, h: 50, corners: bad })), 'tứ giác lõm/chéo/thẳng/sai độ dài -> bỏ');
const nm = M.normMap({ x: 1, y: 2, w: 30, h: 40, rot: 5, crop: { l: 0.1 }, radius: 3, border: { w: 2, color: '#00ff00' }, input: { x: 0.1, y: 0.1, w: 0.5, h: 0.5 } });
assert.deepEqual(M.normMap(nm), nm, 'chuẩn hoá hai lần = một lần'); const src = { x: 1, y: 2, w: 3, h: 4 }; M.normMap(src); assert.deepEqual(src, { x: 1, y: 2, w: 3, h: 4 }, 'không sửa đầu vào');

// ---- alignTo
const cv = { w: 1920, h: 1080 }, bx = { x: 500, y: 300, w: 400, h: 200 };
assert.equal(M.alignTo(bx, 'left', cv).x, 0); assert.equal(M.alignTo(bx, 'right', cv).x, 1520); assert.equal(M.alignTo(bx, 'centerH', cv).x, 760);
assert.equal(M.alignTo(bx, 'top', cv).y, 0); assert.equal(M.alignTo(bx, 'bottom', cv).y, 880); assert.equal(M.alignTo(bx, 'centerV', cv).y, 440);
assert.deepEqual([M.alignTo(bx, 'middle', cv).x, M.alignTo(bx, 'middle', cv).y], [760, 440]); assert.equal(M.alignTo(bx, 'left', cv).y, 300, 'căn ngang không đổi y');
assert.deepEqual(M.alignTo(bx, 'xyz', cv), bx, 'tên lạ -> y nguyên'); assert.deepEqual(M.alignTo(bx, 'left', { w: 0, h: 5 }), bx, 'canvas lạ -> y nguyên'); assert.equal(M.alignTo(null, 'left', cv), null);
assert.deepEqual(M.alignTo({ ...bx, corners: [10, 0, 390, 0, 400, 200, 0, 200] }, 'right', cv).corners, [10, 0, 390, 0, 400, 200, 0, 200], 'corners tương đối hộp: không đổi khi dời');

// ---- scalePercent: giữ tỉ lệ + giữ tâm
const s50 = M.scalePercent(bx, 50); assert.deepEqual([s50.w, s50.h], [200, 100]); near(s50.x + s50.w / 2, bx.x + bx.w / 2); near(s50.y + s50.h / 2, bx.y + bx.h / 2); near(s50.w / s50.h, bx.w / bx.h);
assert.deepEqual(M.scalePercent(bx, 100), bx, '100 % = y nguyên'); assert.equal(M.scalePercent(bx, 1e9).w, 4000, 'trần 1000 %'); assert.equal(M.scalePercent(bx, -5).w, 4, 'sàn 1 %'); assert.deepEqual(M.scalePercent(bx, 'x'), bx);
const sc = M.scalePercent({ x: 0, y: 0, w: 100, h: 50, radius: 10, corners: [10, 0, 90, 0, 100, 50, 0, 50] }, 200); assert.deepEqual(sc.corners, [20, 0, 180, 0, 200, 100, 0, 100]); assert.equal(sc.radius, 20);

// ---- homography
const I = M.homography(null, 200, 100); [1, 0, 0, 0, 1, 0, 0, 0, 1].forEach((v, i) => near(I[i], v)); assert.equal(M.matrix3d(I), 'matrix3d(1,0,0,0,0,1,0,0,0,0,1,0,0,0,0,1)', '4 góc vuông = ma trận đơn vị');
const I2 = M.homography([0, 0, 200, 0, 200, 100, 0, 100], 200, 100); [1, 0, 0, 0, 1, 0, 0, 0, 1].forEach((v, i) => near(I2[i], v));
// tịnh tiến + co (affine)
const A = M.homography([10, 20, 110, 20, 110, 70, 10, 70], 200, 100); pt(A, 0, 0, 10, 20); pt(A, 200, 0, 110, 20); pt(A, 200, 100, 110, 70); pt(A, 0, 100, 10, 70); pt(A, 100, 50, 60, 45);
// hình thang: bốn góc khớp, tâm hộp rơi trong tứ giác, đường thẳng vẫn thẳng
const T = [40, 0, 160, 0, 200, 100, 0, 100], P = M.homography(T, 200, 100);
pt(P, 0, 0, 40, 0); pt(P, 200, 0, 160, 0); pt(P, 200, 100, 200, 100); pt(P, 0, 100, 0, 100);
const mid = M.applyH(P, 100, 50); assert.ok(mid.y > 0 && mid.y < 100 && mid.x > 40 && mid.x < 160); near(mid.x, 100, 1e-6);   // đối xứng trái-phải
const e1 = M.applyH(P, 100, 0), e2 = M.applyH(P, 100, 100); near(e1.y, 0, 1e-6); near(e2.y, 100, 1e-6); near(e1.x, 100, 1e-6);   // trung điểm cạnh trên/dưới vẫn ở giữa
// kéo MỘT góc (điểm biết trước): TL dời tới (30,20), các góc còn lại giữ
const Q = M.homography([30, 20, 200, 0, 200, 100, 0, 100], 200, 100); pt(Q, 0, 0, 30, 20); pt(Q, 200, 0, 200, 0); pt(Q, 200, 100, 200, 100); pt(Q, 0, 100, 0, 100);
// xoay 90° bằng cách hoán vị góc (TL->TR...): hộp 100×100 -> điểm (0,0) về góc (100,0)
const Rr = M.homography([100, 0, 100, 100, 0, 100, 0, 0], 100, 100); pt(Rr, 0, 0, 100, 0); pt(Rr, 100, 0, 100, 100); pt(Rr, 100, 100, 0, 100); pt(Rr, 50, 50, 50, 50);
// matrix3d: cột trước, 16 số; trùng ma trận 3×3
const m3 = M.matrix3d(P).match(/^matrix3d\((.*)\)$/)[1].split(',').map(Number); assert.equal(m3.length, 16);
assert.deepEqual([m3[0], m3[4], m3[12]], [P[0], P[1], P[2]].map(v => Math.round(v * 1e6) / 1e6), 'hàng 1 của H nằm ở a,b,c'); assert.deepEqual([m3[3], m3[7], m3[15]], [P[6], P[7], P[8]].map(v => Math.round(v * 1e6) / 1e6), 'hàng 3 (g,h,i) ở cột w');
// không hợp lệ -> null / ''
assert.equal(M.homography([0, 0, 100, 0, 0, 50, 100, 50], 100, 50), null, 'tứ giác chéo'); assert.equal(M.homography([0, 0, 10, 10, 20, 20, 30, 30], 100, 50), null, 'thẳng hàng'); assert.equal(M.homography(null, 0, 10), null); assert.equal(M.homography('x', 10, 10), null);
assert.equal(M.matrix3d(null), ''); assert.equal(M.matrix3d([1, 2, 3]), ''); assert.equal(M.matrix3d([1, 0, 0, 0, 1, 0, 0, 0, NaN]), '');

// ---- U6.3: hàm cho hộp Mapping (fullMap · setBox · setRot · percentView · fromPercent · resetField)
const CV = { w: 1920, h: 1080 };
assert.deepEqual(M.fullMap(CV), { x: 0, y: 0, w: 1920, h: 1080 }, 'mặc định = phủ kín khung'); assert.equal(M.fullMap(null), null); assert.equal(M.fullMap({ w: 0, h: 10 }), null); assert.equal(M.fullMap({ w: 'a', h: 10 }), null);
const b0 = { x: 100, y: 50, w: 400, h: 200 };
assert.deepEqual(M.setBox(b0, { x: 7 }), { x: 7, y: 50, w: 400, h: 200 }, 'chỉ đổi x'); assert.deepEqual(M.setBox(b0, { w: 800 }), { x: 100, y: 50, w: 800, h: 200 }, 'không giữ tỉ lệ: chỉ đổi w');
const kr = M.setBox(b0, { w: 800 }, { keepRatio: true }); assert.deepEqual([kr.w, kr.h], [800, 400], 'giữ tỉ lệ: h đi theo'); near(kr.x + kr.w / 2, 300); near(kr.y + kr.h / 2, 150);   // tâm giữ nguyên
const kh = M.setBox(b0, { h: 100 }, { keepRatio: true }); assert.deepEqual([kh.w, kh.h], [200, 100], 'đổi h thì w đi theo');
assert.deepEqual(M.setBox(b0, { w: -5, h: 1e9 }), { x: 100, y: 50, w: 1, h: 16384 }, 'ép khoảng'); assert.equal(M.setBox(null, { x: 1 }), null); assert.deepEqual(M.setBox(b0, null), b0, 'patch lạ -> y nguyên');
// xoay + 4 góc: reset:true bỏ cả hai (ô số Enter); không reset thì giữ và co góc theo
const rc = { x: 0, y: 0, w: 100, h: 50, rot: 30, corners: [10, 0, 90, 0, 100, 50, 0, 50] };
const r0 = M.setBox(rc, { x: 5 }, { reset: true }); assert.equal(r0.rot, undefined); assert.equal(r0.corners, undefined); assert.equal(r0.x, 5);
const r1 = M.setBox(rc, { x: 5 }); assert.equal(r1.rot, 30); assert.deepEqual(r1.corners, rc.corners, 'đổi vị trí: góc tương đối hộp nên không đổi');
const r2 = M.setBox(rc, { w: 200, h: 100 }); assert.deepEqual(r2.corners, [20, 0, 180, 0, 200, 100, 0, 100], 'đổi cỡ: góc co theo');
assert.equal(M.setBox({ x: 0, y: 0, w: 100, h: 100, radius: 50 }, { w: 40 }).radius, 20, 'bo góc không vượt nửa cạnh ngắn');
assert.equal(M.setRot(b0, 45).rot, 45); assert.equal(M.setRot({ ...b0, rot: 45 }, 0).rot, undefined, '0° = bỏ xoay'); assert.equal(M.setRot(b0, 190).rot, -170, 'quấn về -180..180'); assert.deepEqual(M.setRot(b0, NaN), b0); assert.equal(M.setRot(null, 5), null);
// % khung
assert.deepEqual(M.percentView({ x: 480, y: 270, w: 960, h: 540, rot: 30 }, CV), { x: 25, y: 25, w: 50, h: 50, rot: 30 }); assert.equal(M.percentView(b0, { w: 0, h: 1 }), null); assert.equal(M.percentView(null, CV), null);
assert.equal(M.fromPercent('x', 25, CV), 480); assert.equal(M.fromPercent('h', 50, CV), 540); assert.equal(M.fromPercent('w', 100, CV), 1920); assert.equal(M.fromPercent('zz', 5, CV), null); assert.equal(M.fromPercent('x', NaN, CV), null); assert.equal(M.fromPercent('x', 5, null), null);
for (const w of ['x', 'y', 'w', 'h']) near(M.fromPercent(w, M.percentView({ x: 123.45, y: 67.8, w: 999, h: 333 }, CV)[w], CV), { x: 123.45, y: 67.8, w: 999, h: 333 }[w], 1.1, 'vòng đi-về % ' + w);   // làm tròn 0,1 % -> sai số < 1,1 px
// ↺ từng mục
const rf = { x: 5, y: 6, w: 100, h: 80, rot: 20 };
assert.equal(M.resetField(rf, 'x', CV).x, 0); assert.equal(M.resetField(rf, 'y', CV).y, 0); assert.equal(M.resetField(rf, 'w', CV).w, 1920); assert.equal(M.resetField(rf, 'h', CV).h, 1080); assert.equal(M.resetField(rf, 'rot', CV).rot, undefined);
assert.equal(M.resetField(rf, 'x', CV).y, 6, 'chỉ đổi đúng mục'); assert.deepEqual(M.resetField(rf, 'lạ', CV), rf, 'mục lạ -> y nguyên'); assert.deepEqual(M.resetField(rf, 'w', null), rf, 'canvas lạ -> y nguyên'); assert.equal(M.resetField(null, 'x', CV), null);
// căn trong khung rồi % khung: «Giữa» = 50 % - nửa rộng
const mid2 = M.alignTo({ x: 0, y: 0, w: 960, h: 540 }, 'middle', CV); assert.deepEqual(M.percentView(mid2, CV), { x: 25, y: 25, w: 50, h: 50, rot: 0 });

// ---- U6.4: cắt mép, bo góc, dính mép khung
const cb = { x: 100, y: 50, w: 400, h: 200 };
assert.deepEqual(M.setCrop(cb, { l: 0.1 }).crop, { l: 0.1, t: 0, r: 0, b: 0 }, 'chỉ đặt cạnh trái'); assert.deepEqual(M.setCrop(M.setCrop(cb, { l: 0.1 }), { t: 0.2 }).crop, { l: 0.1, t: 0.2, r: 0, b: 0 }, 'cộng dồn từng cạnh');
assert.equal(M.setCrop(M.setCrop(cb, { l: 0.1 }), { l: 0 }).crop, undefined, 'cả 4 về 0 = bỏ crop'); assert.deepEqual(M.setCrop(cb, { l: 5, r: -3 }).crop, { l: 0.9, t: 0, r: 0, b: 0 }, 'ép 0..0,9');
const c2 = M.setCrop(M.setCrop(cb, { l: 0.5 }), { r: 0.6 }); assert.deepEqual([c2.crop.l, c2.crop.r], [0.5, 0.4], 'cạnh vừa đổi hạ xuống cho cặp ≤ 0,9, cạnh kia giữ'); const c3 = M.setCrop(M.setCrop(cb, { t: 0.7 }), { b: 0.9 }); assert.deepEqual([c3.crop.t, c3.crop.b], [0.7, 0.2]);
assert.deepEqual(M.setCrop(cb, { l: NaN, t: 'a' }), cb, 'số lạ bị bỏ qua'); assert.deepEqual(M.setCrop(cb, null), cb); assert.equal(M.setCrop(null, { l: 0.1 }), null); assert.equal(M.setCrop({ x: 'a' }, { l: 0.1 }), null);
assert.equal(M.setRadius(cb, 30).radius, 30); assert.equal(M.setRadius({ ...cb, radius: 30 }, 0).radius, undefined, '0 = bỏ bo góc'); assert.equal(M.setRadius(cb, 9999).radius, 100, 'tối đa nửa cạnh ngắn (200/2)'); assert.equal(M.setRadius(cb, -4).radius, undefined); assert.deepEqual(M.setRadius(cb, NaN), cb); assert.equal(M.setRadius(null, 5), null);
assert.equal(M.maxRadius(cb), 100); assert.equal(M.maxRadius(null), 0); assert.equal(M.maxRadius({ x: 0, y: 0, w: 3, h: 50 }), 1.5);
const cr = { ...cb, crop: { l: 0.1, t: 0.2, r: 0.3, b: 0.1 }, radius: 20 };
assert.deepEqual(M.resetCropField(cr, 'l').crop, { l: 0, t: 0.2, r: 0.3, b: 0.1 }, '↺ một cạnh'); assert.equal(M.resetCropField(cr, 'radius').radius, undefined); assert.ok(M.resetCropField(cr, 'radius').crop, '↺ bo góc không đụng cắt');
const ca = M.resetCropField(cr, 'all'); assert.equal(ca.crop, undefined); assert.equal(ca.radius, undefined); assert.deepEqual([ca.x, ca.y, ca.w, ca.h], [100, 50, 400, 200], 'bỏ cắt+bo nhưng giữ vị trí cỡ'); assert.deepEqual(M.resetCropField(cr, 'lạ'), cr); assert.equal(M.resetCropField(null, 'l'), null);
// dính mép khung 1920×1080
assert.deepEqual(M.overflow(cb, CV), { l: 0, t: 0, r: 0, b: 0 }, 'nằm gọn trong khung: không tràn');
assert.deepEqual(M.overflow({ x: -100, y: -50, w: 400, h: 200 }, CV), { l: 0.25, t: 0.25, r: 0, b: 0 }); assert.deepEqual(M.overflow({ x: 1800, y: 900, w: 400, h: 400 }, CV), { l: 0, t: 0, r: 0.7, b: 0.55 });
assert.equal(M.overflow({ ...cb, rot: 10 }, CV), null, 'xoay: không có cạnh thẳng'); assert.equal(M.overflow({ ...cb, corners: [10, 0, 400, 0, 400, 200, 0, 200] }, CV), null, 'kéo góc: không có cạnh thẳng'); assert.equal(M.overflow(cb, null), null); assert.equal(M.overflow(null, CV), null);
assert.equal(M.overflow({ x: -4000, y: 0, w: 400, h: 200 }, CV).l, 0.9, 'tràn quá nhiều: trần 0,9');
const tr = { x: -100, y: -50, w: 400, h: 200 };
assert.deepEqual(M.cropToCanvas(tr, CV, 'l').crop, { l: 0.25, t: 0, r: 0, b: 0 }, 'chỉ cạnh trái'); assert.deepEqual(M.cropToCanvas(tr, CV, 'all').crop, { l: 0.25, t: 0.25, r: 0, b: 0 }, 'cả 4 mép: chỉ cạnh nào tràn');
assert.deepEqual(M.cropToCanvas(tr, CV, 'r'), tr, 'cạnh phải không tràn: y nguyên'); assert.deepEqual(M.cropToCanvas(tr, CV, 'zz'), tr, 'cạnh lạ: y nguyên'); assert.deepEqual(M.cropToCanvas({ ...tr, rot: 5 }, CV, 'all'), { ...tr, rot: 5 }, 'xoay: y nguyên'); assert.deepEqual(M.cropToCanvas(tr, { w: 0, h: 1 }, 'all'), tr); assert.equal(M.cropToCanvas(null, CV, 'all'), null);
// sau khi cắt: mép hiện của hộp nằm đúng mép khung (x + l·w = 0 ; y + t·h = 0 ; x + w − r·w = W)
const ct = M.cropToCanvas({ x: -100, y: -50, w: 400, h: 200 }, CV, 'all'); near(ct.x + ct.crop.l * ct.w, 0); near(ct.y + ct.crop.t * ct.h, 0);
const cr2 = M.cropToCanvas({ x: 1800, y: 900, w: 400, h: 400 }, CV, 'all'); near(cr2.x + cr2.w - cr2.crop.r * cr2.w, 1920); near(cr2.y + cr2.h - cr2.crop.b * cr2.h, 1080);
assert.deepEqual(M.cropToCanvas(M.cropToCanvas(tr, CV, 'all'), CV, 'all'), M.cropToCanvas(tr, CV, 'all'), 'bấm lần hai: không đổi (idempotent)');
// ---- U6.5: viền màu + vùng nguồn (Input Mapping)
const bb = { x: 0, y: 0, w: 400, h: 200 };
assert.deepEqual(M.setBorder(bb, { w: 10 }).border, { w: 10, color: '#ffffff' }, 'đặt độ dày: màu mặc định trắng'); assert.deepEqual(M.setBorder(M.setBorder(bb, { w: 10 }), { color: '#FF0000' }).border, { w: 10, color: '#ff0000' }, 'đổi màu giữ độ dày, màu về chữ thường');
assert.deepEqual(M.setBorder(bb, { color: '#00ff00' }).border, { w: M.DEFAULT_BORDER_W, color: '#00ff00' }, 'chưa có viền mà chọn màu: bật viền mặc định'); assert.equal(M.DEFAULT_BORDER_W, 4);
assert.equal(M.setBorder(M.setBorder(bb, { w: 10 }), { w: 0 }).border, undefined, '0 px = bỏ viền'); assert.equal(M.setBorder(bb, { w: 0, color: '#ff0000' }).border, undefined, 'w 0 + màu: vẫn không viền');
assert.equal(M.setBorder(bb, { w: 999 }).border.w, 50, 'ép tối đa 50 px'); assert.equal(M.setBorder(bb, { w: -5 }).border, undefined, 'số âm = bỏ viền');
const b10 = M.setBorder(bb, { w: 10, color: '#112233' }); assert.deepEqual(M.setBorder(b10, { color: 'đỏ' }).border, b10.border, 'màu lạ bị bỏ qua'); assert.deepEqual(M.setBorder(b10, { color: '#12345' }).border, b10.border, 'màu thiếu số bị bỏ qua'); assert.deepEqual(M.setBorder(b10, { w: NaN }).border, b10.border, 'số lạ bị bỏ qua'); assert.deepEqual(M.setBorder(b10, null), b10);
assert.equal(M.setBorder(null, { w: 3 }), null); assert.equal(M.setBorder({ x: 'a' }, { w: 3 }), null);
assert.equal(M.resetBorderField(b10, 'w').border, undefined, '↺ độ dày = bỏ viền'); assert.equal(M.resetBorderField(b10, 'all').border, undefined); assert.deepEqual(M.resetBorderField(b10, 'color').border, { w: 10, color: '#ffffff' }, '↺ màu = trắng, giữ độ dày'); assert.deepEqual(M.resetBorderField(bb, 'color'), bb, 'chưa có viền: y nguyên'); assert.deepEqual(M.resetBorderField(b10, 'zz'), b10);
assert.deepEqual(M.resetBorderField({ ...b10, crop: { l: 0.1, t: 0, r: 0, b: 0 }, radius: 5 }, 'all').crop, { l: 0.1, t: 0, r: 0, b: 0 }, 'bỏ viền không đụng cắt mép/bo góc');
// vùng nguồn
assert.deepEqual(M.inputOf(bb), { x: 0, y: 0, w: 1, h: 1 }, 'chưa đặt = cả khung hình'); assert.equal(M.inputOf(null), null);
assert.deepEqual(M.setInput(bb, { w: 0.5 }).input, { x: 0, y: 0, w: 0.5, h: 1 }, 'chỉ đổi rộng'); assert.deepEqual(M.setInput(M.setInput(bb, { x: 0.25, w: 0.5 }), { y: 0.5, h: 0.5 }).input, { x: 0.25, y: 0.5, w: 0.5, h: 0.5 }, 'cộng dồn từng trường');
assert.deepEqual(M.setInput(bb, { x: 0.9, w: 0.5 }).input, { x: 0.5, y: 0, w: 0.5, h: 1 }, 'tràn phải: dời x vào cho vừa'); assert.deepEqual(M.setInput(M.setInput(bb, { x: 0.4, w: 0.5 }), { w: 1 }), bb, 'về cả khung = bỏ input'); assert.equal(M.setInput(bb, { w: 0 }).input.w, 0.01, 'rộng tối thiểu 1 %'); assert.equal(M.setInput(bb, { x: -3 }).input, undefined, 'x âm kẹp về 0 = cả khung');
assert.deepEqual(M.setInput(bb, { w: NaN, x: 'a' }), bb, 'số lạ bị bỏ qua'); assert.equal(M.setInput(null, { w: 0.5 }), null); assert.deepEqual(M.setInput(bb, 5), bb);
assert.deepEqual(M.inputView(M.setInput(bb, { x: 0.123, w: 0.5 })), { x: 12.3, y: 0, w: 50, h: 100 }, '% làm tròn 0,1'); assert.deepEqual(M.inputView(bb), { x: 0, y: 0, w: 100, h: 100 });
assert.equal(M.resetInput(M.setInput(bb, { w: 0.5 })).input, undefined); assert.deepEqual(M.resetInput(M.setInput({ ...bb, border: { w: 3, color: '#ffffff' } }, { w: 0.5 })).border, { w: 3, color: '#ffffff' }, 'bỏ input giữ viền');
assert.deepEqual(M.inputPreset(bb, 'left').input, { x: 0, y: 0, w: 0.5, h: 1 }); assert.deepEqual(M.inputPreset(bb, 'right').input, { x: 0.5, y: 0, w: 0.5, h: 1 }); assert.deepEqual(M.inputPreset(bb, 'top').input, { x: 0, y: 0, w: 1, h: 0.5 }); assert.deepEqual(M.inputPreset(bb, 'bottom').input, { x: 0, y: 0.5, w: 1, h: 0.5 }); assert.deepEqual(M.inputPreset(bb, 'center').input, { x: 0.25, y: 0.25, w: 0.5, h: 0.5 });
assert.equal(M.inputPreset(M.inputPreset(bb, 'left'), 'all').input, undefined, 'Cả khung hình = bỏ input'); assert.deepEqual(M.inputPreset(bb, 'zz'), bb, 'tên lạ: y nguyên');
// kéo khung (điểm 0..1)
const S0 = { x: 0.2, y: 0.2, w: 0.4, h: 0.4 };
assert.deepEqual(M.dragInput(S0, 'move', { x: 0.3, y: 0.3 }, { x: 0.4, y: 0.35 }), { x: 0.3, y: 0.25, w: 0.4, h: 0.4 }, 'dời'); assert.deepEqual(M.dragInput(S0, 'move', { x: 0.3, y: 0.3 }, { x: 5, y: -5 }), { x: 0.6, y: 0, w: 0.4, h: 0.4 }, 'dời: kẹp trong khung hình');
assert.deepEqual(M.dragInput(S0, 'se', { x: 0.6, y: 0.6 }, { x: 0.9, y: 0.8 }), { x: 0.2, y: 0.2, w: 0.7, h: 0.6 }, 'kéo góc dưới-phải: góc trên-trái đứng yên'); assert.deepEqual(M.dragInput(S0, 'nw', { x: 0.2, y: 0.2 }, { x: 0.1, y: 0 }), { x: 0.1, y: 0, w: 0.5, h: 0.6 }, 'kéo góc trên-trái: góc dưới-phải đứng yên');
assert.deepEqual(M.dragInput(S0, 'ne', { x: 0.6, y: 0.2 }, { x: 0.8, y: 0.1 }), { x: 0.2, y: 0.1, w: 0.6, h: 0.5 }); assert.deepEqual(M.dragInput(S0, 'sw', { x: 0.2, y: 0.6 }, { x: 0.1, y: 0.9 }), { x: 0.1, y: 0.2, w: 0.5, h: 0.7 });
assert.deepEqual(M.dragInput(S0, 'nw', { x: 0.2, y: 0.2 }, { x: 0.8, y: 0.8 }), { x: 0.6, y: 0.6, w: 0.2, h: 0.2 }, 'kéo góc lật qua góc đối: tự đổi chiều'); assert.deepEqual(M.dragInput(S0, 'se', { x: 0.6, y: 0.6 }, { x: 9, y: 9 }), { x: 0.2, y: 0.2, w: 0.8, h: 0.8 }, 'kéo ra ngoài: kẹp mép khung hình');
assert.deepEqual(M.dragInput(S0, 'new', { x: 0.7, y: 0.7 }, { x: 0.9, y: 0.95 }), { x: 0.7, y: 0.7, w: 0.2, h: 0.25 }, 'vẽ khung mới'); assert.deepEqual(M.dragInput(S0, 'new', { x: 0.9, y: 0.9 }, { x: 0.5, y: 0.5 }), { x: 0.5, y: 0.5, w: 0.4, h: 0.4 }, 'vẽ ngược chiều'); assert.equal(M.dragInput(S0, 'new', { x: 0.5, y: 0.5 }, { x: 0.5, y: 0.5 }).w, 0.01, 'bấm không kéo: tối thiểu 1 %');
assert.equal(M.dragInput(S0, 'zz', { x: 0, y: 0 }, { x: 1, y: 1 }), null, 'kiểu lạ'); assert.equal(M.dragInput(null, 'move', { x: 0, y: 0 }, { x: 1, y: 1 }), null); assert.equal(M.dragInput(S0, 'move', { x: NaN, y: 0 }, { x: 1, y: 1 }), null);
// ghép: kéo rồi áp vào map -> normMap giữ nguyên
const di = M.dragInput(S0, 'se', { x: 0.6, y: 0.6 }, { x: 0.9, y: 0.8 }); assert.deepEqual(M.setInput(bb, di).input, di, 'vùng kéo ra áp vào map không bị đổi');
// ---- U6.6: kéo trực tiếp (hình học) + lịch sử Hoàn tác / Làm lại
const gb = { x: 100, y: 50, w: 400, h: 200 };
const p0s = M.cornerCanvasPoints(gb); assert.deepEqual(p0s, [{ x: 100, y: 50 }, { x: 500, y: 50 }, { x: 500, y: 250 }, { x: 100, y: 250 }], 'hộp thẳng: 4 góc của hộp');
const p90 = M.cornerCanvasPoints({ ...gb, rot: 90 }); near(p90[0].x, 400); near(p90[0].y, -50); near(p90[2].x, 200); near(p90[2].y, 350, 0.01, 'xoay 90° quanh tâm (300,150): góc TL → (400,-50)');
const pc = M.cornerCanvasPoints({ ...gb, corners: [20, 10, 380, 0, 400, 200, 0, 190] }); assert.deepEqual(pc[0], { x: 120, y: 60 }, 'corners tính theo hộp rồi dời'); assert.equal(M.cornerCanvasPoints(null), null);
for (const rot of [0, 30, -75, 180]) { const mm = { ...gb, rot }, pts = M.cornerCanvasPoints(mm); for (let i = 0; i < 4; i++) { const q = M.canvasToLocal(mm, pts[i].x, pts[i].y), e = [[0, 0], [400, 0], [400, 200], [0, 200]][i]; near(q.x, e[0], 0.01, 'canvasToLocal ngược xoay ' + rot); near(q.y, e[1], 0.01); } }
assert.equal(M.canvasToLocal(gb, NaN, 1), null); assert.equal(M.canvasToLocal(null, 1, 1), null);
// kéo góc BR sang (480,270) trên hộp thẳng
const pin = M.setCornerAt(gb, 2, 480, 270); assert.deepEqual(pin.corners, [0, 0, 400, 0, 380, 220, 0, 200], 'góc BR dời trong toạ độ hộp'); assert.deepEqual([pin.x, pin.y, pin.w, pin.h], [100, 50, 400, 200], 'kéo góc không đổi hộp');
assert.deepEqual(M.cornerCanvasPoints(pin)[2], { x: 480, y: 270 }, 'chấm nằm đúng chỗ vừa kéo'); const Hh = M.homography(pin.corners, pin.w, pin.h); const eh = M.applyH(Hh, 400, 200); near(eh.x, 380); near(eh.y, 220, 0.001, 'ma trận đưa góc BR của hộp tới đúng chỗ');
// có xoay: chấm vẫn trùng chỗ kéo
const pr = M.setCornerAt({ ...gb, rot: 30 }, 1, 600, 80); const prp = M.cornerCanvasPoints(pr)[1]; near(prp.x, 600, 0.05); near(prp.y, 80, 0.05, 'xoay + kéo góc: chấm trùng chỗ kéo'); assert.equal(pr.rot, 30);
// kéo hai góc liên tiếp (cộng dồn), rồi kéo về đúng góc hình chữ nhật = bỏ corners
const p2 = M.setCornerAt(pin, 0, 130, 70); assert.deepEqual(p2.corners.slice(0, 2), [30, 20]); assert.deepEqual(p2.corners.slice(4, 6), [380, 220], 'góc đã kéo trước đó giữ nguyên');
assert.equal(M.setCornerAt(pin, 2, 500, 250).corners, undefined, 'kéo BR về đúng góc cũ = hộp thẳng, bỏ corners');
// không hợp lệ: kéo TL qua BR làm tứ giác chéo/lõm -> y nguyên; pinCorner trả null
assert.equal(M.pinCorner(gb, 0, 480, 240), null, 'kéo TL sát BR làm lõm/chéo: null'); assert.deepEqual(M.setCornerAt(gb, 0, 600, 300), gb, 'không hợp lệ: giữ nguyên'); assert.equal(M.pinCorner(gb, 7, 1, 1), null); assert.equal(M.pinCorner(gb, 1.5, 1, 1), null); assert.deepEqual(M.setCornerAt(gb, 0, NaN, 1), gb); assert.equal(M.setCornerAt(null, 0, 1, 1), null);
assert.ok(M.pinCorner(gb, 0, 150, 90), 'kéo hợp lệ trả map mới');
// dời, thẳng lại góc
assert.deepEqual([M.moveBy(gb, 10, -20).x, M.moveBy(gb, 10, -20).y], [110, 30]); assert.deepEqual(M.moveBy(gb, NaN, 1), gb); assert.equal(M.moveBy(null, 1, 1), null); assert.equal(M.moveBy({ ...gb, corners: pin.corners }, 5, 5).corners.join(), pin.corners.join(), 'dời không đụng góc');
const cl = M.clearCorners({ ...pin, rot: 20, border: { w: 3, color: '#ffffff' } }); assert.equal(cl.corners, undefined); assert.equal(cl.rot, 20); assert.deepEqual(cl.border, { w: 3, color: '#ffffff' }); assert.deepEqual(M.clearCorners(gb), gb); assert.equal(M.clearCorners(null), null);
// điểm trong tứ giác
const qd = M.cornerCanvasPoints(gb); assert.equal(M.pointInQuad(qd, 300, 150), true); assert.equal(M.pointInQuad(qd, 50, 150), false); assert.equal(M.pointInQuad(qd, 300, 300), false); assert.equal(M.pointInQuad(M.cornerCanvasPoints({ ...gb, rot: 45 }), 300, 150), true, 'tâm hộp xoay vẫn trong'); assert.equal(M.pointInQuad(null, 1, 1), false); assert.equal(M.pointInQuad(qd, NaN, 1), false);
// lịch sử
let H = M.histNew(); assert.deepEqual(H, { undo: [], redo: [] }); assert.equal(M.HIST_MAX, 50);
H = M.histPush(H, 'A', null, gb); H = M.histPush(H, 'A', gb, { ...gb, x: 5 }); assert.equal(H.undo.length, 2);
assert.equal(M.histPush(H, 'A', gb, { ...gb }).undo.length, 2, 'không đổi gì: bỏ qua'); assert.equal(M.histPush(H, 'A', null, null).undo.length, 2, 'null → null: bỏ qua'); assert.equal(M.histPush(H, '', null, gb).undo.length, 2, 'id lạ: bỏ qua'); assert.equal(M.histPush(null, 'A', null, gb).undo.length, 1, 'lịch sử hỏng: tạo mới');
let u = M.histUndo(H); assert.deepEqual(u.entry.after, { ...gb, x: 5 }); assert.deepEqual(u.entry.before, gb); assert.equal(u.hist.undo.length, 1); assert.equal(u.hist.redo.length, 1); assert.equal(H.undo.length, 2, 'hàm thuần: không đổi bản gốc');
const u2 = M.histUndo(u.hist); assert.equal(u2.entry.before, null, 'bước đầu: trước đó chưa có Mapping'); assert.equal(M.histUndo(u2.hist), null, 'hết bước'); const rd = M.histRedo(u2.hist); assert.deepEqual(rd.entry.after, gb); assert.equal(rd.hist.undo.length, 1);
assert.equal(M.histRedo(M.histNew()), null); assert.equal(M.histUndo(null), null);
assert.equal(M.histPush(u.hist, 'A', gb, { ...gb, y: 9 }).redo.length, 0, 'thao tác mới xoá hàng Làm lại');
let big = M.histNew(); for (let i = 0; i < 120; i++) big = M.histPush(big, 'A', { ...gb, x: i }, { ...gb, x: i + 1 }); assert.equal(big.undo.length, 50, 'giữ 50 bước mới nhất'); assert.equal(big.undo[0].before.x, 70); assert.equal(big.undo[49].after.x, 120);
assert.equal(M.histPush(M.histNew(), 'A', null, gb, 3).undo.length, 1); { let h3 = M.histNew(); for (let i = 0; i < 5; i++) h3 = M.histPush(h3, 'A', { ...gb, x: i }, { ...gb, x: i + 1 }, 3); assert.equal(h3.undo.length, 3, 'trần tuỳ chọn'); }
console.log('layermap-test: OK');
