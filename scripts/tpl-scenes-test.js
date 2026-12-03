'use strict';
// GĐ16.8a — phần thuần của chuỗi cảnh (renderer/tpl-edit.js): thêm / nhân bản / xoá / dời cảnh, đọc thời gian, giới hạn khớp main/templates.js.
const assert = require('assert');
const E = require('../renderer/tpl-edit');
const M = require('../main/templates');
const { Templates } = M;

const L = (id, text) => ({ id, type: 'text', text: text || id });
const S = (ms, ...ids) => ({ ms, layers: ids.map(i => L(i)) });
const ids = arr => arr.map(s => s.layers.map(l => l.id).join('+') + '@' + s.ms);

// 1) hằng số khớp main
assert.equal(E.MAX_SCENES, M.MAX_SCENES); assert.equal(E.SCENE_MS_MIN, M.SCENE_MS_MIN); assert.equal(E.SCENE_MS_MAX, M.SCENE_MS_MAX);
assert.equal(E.countLayers({ scenes: [S(1, 'a')] }), 1); assert.equal(40, M.MAX_LAYERS);
console.log('16.8a hằng số (6 cảnh, 1,5–60 giây, 40 lớp) khớp main/templates.js: đạt');

// 2) thời gian
assert.equal(E.sceneMs({ ms: 8000 }), 8000); assert.equal(E.sceneMs({ ms: 100 }), 1500); assert.equal(E.sceneMs({ ms: 9e9 }), 60000);
assert.equal(E.sceneMs({}), 8000); assert.equal(E.sceneMs(null), 8000); assert.equal(E.sceneMs({ ms: 'abc' }), 8000); assert.equal(E.sceneMs({ ms: '4500' }), 4500); assert.equal(E.sceneMs({ ms: 2500.6 }), 2501);
assert.equal(E.fmtSec(8000), '8'); assert.equal(E.fmtSec(8500), '8,5'); assert.equal(E.fmtSec(1500), '1,5'); assert.equal(E.fmtSec(60000), '60');
assert.equal(E.sceneLabel(1, { ms: 6500 }), 'Cảnh 2 · 6,5 giây');
assert.deepEqual(E.parseSeconds('8'), { ms: 8000, clamped: false }); assert.deepEqual(E.parseSeconds('8,5'), { ms: 8500, clamped: false }); assert.deepEqual(E.parseSeconds(' 8.5 '), { ms: 8500, clamped: false });
assert.deepEqual(E.parseSeconds('12 giây'), { ms: 12000, clamped: false }); assert.deepEqual(E.parseSeconds('7s'), { ms: 7000, clamped: false });
assert.deepEqual(E.parseSeconds('0.2'), { ms: 1500, clamped: true }, 'quá ngắn -> 1,5 giây và báo bị kẹp');
assert.deepEqual(E.parseSeconds('120'), { ms: 60000, clamped: true }, 'quá dài -> 60 giây và báo bị kẹp');
assert.deepEqual(E.parseSeconds('1.5'), { ms: 1500, clamped: false }); assert.deepEqual(E.parseSeconds('60'), { ms: 60000, clamped: false });
for (const bad of ['', '  ', 'abc', '-3', '1,2,3', '8 phút', null, undefined, '１２']) assert.equal(E.parseSeconds(bad), null, 'không phải số: ' + JSON.stringify(bad));
assert.equal(E.chainMs([S(8000, 'a'), S(2000, 'b'), { layers: [] }]), 18000, 'cảnh thiếu ms tính 8 giây'); assert.equal(E.chainMs(null), 0);
assert.equal(E.nextScene(0, 3), 1); assert.equal(E.nextScene(2, 3), 0, 'hết cảnh cuối quay về cảnh đầu (tự lặp)'); assert.equal(E.nextScene(0, 1), 0); assert.equal(E.nextScene(0, 0), 0);
console.log('16.8a thời gian cảnh: đọc "8,5", kẹp 1,5–60 giây, nhãn, tổng vòng, tự lặp: đạt');

// 3) thêm cảnh
const base = [S(8000, 'a', 'b'), S(5000, 'c')];
const before = JSON.stringify(base);
let r = E.addScene(base, 0);
assert.ok(r.ok); assert.equal(r.index, 1, 'thêm ngay sau cảnh 1'); assert.equal(r.scenes.length, 3); assert.equal(r.scenes[1].ms, 8000, 'thời gian theo cảnh đứng trước');
assert.equal(r.scenes[1].layers.length, 1); assert.equal(r.scenes[1].layers[0].type, 'text'); assert.equal(r.scenes[1].layers[0].id, 't1');
assert.equal(JSON.stringify(base), before, 'không đổi mảng gốc');
r = E.addScene(base, 1); assert.equal(r.index, 2); assert.equal(r.scenes[2].ms, 5000);
r = E.addScene(base, 99); assert.equal(r.index, 2, 'chỉ số sai -> thêm vào cuối'); r = E.addScene(base); assert.equal(r.index, 2);
r = E.addScene([], 0); assert.ok(r.ok); assert.equal(r.scenes.length, 1); assert.equal(r.scenes[0].ms, 8000);
// cảnh mới qua main: hợp lệ
const T = new Templates({ get: (k, d) => d, set() {} });
const tpl = Object.assign({}, T.get('vuquy-do-hy')); tpl.scenes = E.addScene(tpl.scenes, 0).scenes;
assert.deepEqual(M.problems(tpl), [], 'mẫu có cảnh mới vẫn qua kiểm tra của main: ' + M.problems(tpl).join('; '));
assert.equal(M.sanitizeTemplate(tpl).scenes.length, tpl.scenes.length);
// đủ 6 cảnh
let six = [S(3000, 'a')]; for (let i = 0; i < 5; i++) six = E.addScene(six, six.length - 1).scenes;
assert.equal(six.length, 6); r = E.addScene(six, 0); assert.ok(!r.ok); assert.equal(r.reason, 'MAX'); assert.equal(r.scenes.length, 6);
// đủ 40 lớp: cảnh mới trống (không có lớp mẫu) nhưng vẫn thêm được
const full = [{ ms: 8000, layers: Array.from({ length: 40 }, (_, i) => L('x' + i)) }];
r = E.addScene(full, 0); assert.ok(r.ok); assert.equal(r.scenes[1].layers.length, 0, 'đủ 40 lớp thì cảnh mới để trống');
console.log('16.8a thêm cảnh (vị trí, thời gian, lớp mẫu, đủ 6 cảnh, đủ 40 lớp, qua kiểm tra của main): đạt');

// 4) nhân bản cảnh
r = E.duplicateScene(base, 0);
assert.ok(r.ok); assert.equal(r.index, 1); assert.deepEqual(ids(r.scenes), ['a+b@8000', 'a+b@8000', 'c@5000']);
r.scenes[1].layers[0].text = 'ĐÃ SỬA'; assert.equal(r.scenes[0].layers[0].text, 'a', 'bản sao độc lập với bản gốc (sửa bản sao không đổi gốc)');
assert.equal(JSON.stringify(base), before);
r = E.duplicateScene(base, 5); assert.ok(!r.ok); assert.equal(r.reason, 'NONE'); r = E.duplicateScene(base, -1); assert.equal(r.reason, 'NONE'); r = E.duplicateScene(null, 0); assert.equal(r.reason, 'NONE');
r = E.duplicateScene(six, 0); assert.ok(!r.ok); assert.equal(r.reason, 'MAX');
const big = [{ ms: 8000, layers: Array.from({ length: 25 }, (_, i) => L('x' + i)) }];
r = E.duplicateScene(big, 0); assert.ok(!r.ok); assert.equal(r.reason, 'LAYERS', '25 + 25 = 50 > 40'); assert.equal(r.need, 25); assert.equal(r.have, 25);
const mid = [{ ms: 8000, layers: Array.from({ length: 20 }, (_, i) => L('x' + i)) }]; r = E.duplicateScene(mid, 0); assert.ok(r.ok, '20 + 20 = 40 vừa đủ');
assert.deepEqual(M.problems(Object.assign({}, T.get('vuquy-do-hy'), { scenes: r.scenes })), [], 'đúng 40 lớp vẫn qua kiểm tra của main');
console.log('16.8a nhân bản cảnh (bản sao độc lập, đủ 6 cảnh, vượt 40 lớp, vừa đủ 40): đạt');

// 5) xoá cảnh
r = E.removeScene(base, 0); assert.ok(r.ok); assert.deepEqual(ids(r.scenes), ['c@5000']); assert.equal(r.index, 0);
r = E.removeScene([S(1500, 'a'), S(2000, 'b'), S(3000, 'c')], 2); assert.deepEqual(ids(r.scenes), ['a@1500', 'b@2000']); assert.equal(r.index, 1, 'xoá cảnh cuối: chọn cảnh ngay trước');
r = E.removeScene([S(1500, 'a'), S(2000, 'b'), S(3000, 'c')], 1); assert.equal(r.index, 0);
r = E.removeScene([S(8000, 'a')], 0); assert.ok(!r.ok); assert.equal(r.reason, 'LAST'); assert.equal(r.scenes.length, 1, 'luôn giữ ít nhất 1 cảnh');
r = E.removeScene(base, 9); assert.equal(r.reason, 'NONE'); assert.equal(JSON.stringify(base), before);
console.log('16.8a xoá cảnh (chọn cảnh kế, không xoá cảnh cuối cùng): đạt');

// 6) dời cảnh
const three = [S(1500, 'a'), S(2000, 'b'), S(3000, 'c')];
r = E.moveScene(three, 0, 1); assert.ok(r.moved); assert.equal(r.index, 1); assert.deepEqual(ids(r.scenes), ['b@2000', 'a@1500', 'c@3000']);
r = E.moveScene(three, 2, -1); assert.deepEqual(ids(r.scenes), ['a@1500', 'c@3000', 'b@2000']); assert.equal(r.index, 1);
r = E.moveScene(three, 0, -1); assert.ok(!r.moved); assert.equal(r.index, 0); r = E.moveScene(three, 2, 1); assert.ok(!r.moved); assert.equal(r.index, 2);
r = E.moveScene(three, 7, 1); assert.ok(!r.moved); assert.equal(r.index, -1); assert.deepEqual(ids(three), ['a@1500', 'b@2000', 'c@3000'], 'mảng gốc không đổi');
console.log('16.8a dời cảnh trái/phải (dừng ở đầu/cuối): đạt');

// 7) chuỗi thao tác dài vẫn hợp lệ với main
let s = T.get('thoi-noi-xanh-nang').scenes; const cfg = Object.assign({}, T.get('thoi-noi-xanh-nang'));
s = E.addScene(s, 0).scenes; s = E.duplicateScene(s, 1).scenes; s = E.moveScene(s, 0, 1).scenes; s = E.removeScene(s, 2).scenes;
cfg.scenes = s; assert.deepEqual(M.problems(cfg), [], 'chuỗi thao tác: ' + M.problems(cfg).join('; ')); assert.ok(E.countLayers(cfg) <= 40);
console.log('16.8a chuỗi thao tác dài: mẫu vẫn qua kiểm tra của main: đạt');
console.log('tpl-scenes-test: đạt');
