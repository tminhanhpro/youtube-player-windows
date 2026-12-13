'use strict';
// U5.3 (node) — dữ liệu giao diện cánh gà: Kmix.view().wing (main/kmix.js).
//  - dự án không có lớp cánh gà: view() KHÔNG có khoá `wing` (R2, giao diện cũ y nguyên);
//  - có lớp cánh gà: wing = { mode, count, ids, sourceLayerId, grouped }; grouped chỉ khi nhân đôi/chia và ≥ 2 cánh;
//  - đổi lớp thường <-> cánh gà qua layerSet({role}); đổi chế độ không đụng ô/lớp/phần đang chạy.
const assert = require('assert'), fs = require('fs'), path = require('path');
const { Kmix } = require('../main/kmix');
const read = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
const mem = () => { const m = {}; return { get: (k, d) => (m[k] === undefined ? d : m[k]), set: (k, v) => { m[k] = JSON.parse(JSON.stringify(v)); } }; };
const km = new Kmix(mem(), { clipHas: id => ['a', 'b', 'c'].includes(id) });
const ids = [0, 1, 2, 3].map(i => km.get().layers[i].id);

assert.ok(!('wing' in km.view()), 'chưa có cánh gà: view() không có `wing` (R2)');
km.layerSet(ids[1], { role: 'wing' });
let w = km.view().wing;
assert.deepEqual(w, { mode: 'independent', count: 1, ids: [ids[1]], sourceLayerId: null, grouped: false }, '1 cánh, độc lập');
km.layerSet(ids[2], { role: 'wing' });
w = km.view().wing; assert.equal(w.count, 2); assert.deepEqual(w.ids, [ids[1], ids[2]], 'thứ tự lớp (dưới -> trên)'); assert.equal(w.grouped, false, 'độc lập: không gộp thẻ');
assert.equal(km.setWingMode('duplicate').reason, null);
w = km.view().wing; assert.equal(w.mode, 'duplicate'); assert.equal(w.grouped, true, 'nhân đôi + 2 cánh: gộp một thẻ'); assert.equal(w.sourceLayerId, null, 'chưa chạy gì: chưa có lớp dẫn đầu');
km.cellSet(null, 2, 0, 'b'); km.runCell(2, 0);
assert.equal(km.view().wing.sourceLayerId, ids[2], 'lớp dẫn đầu = cánh đầu tiên đang có clip');
km.setWingMode('split'); assert.equal(km.view().wing.mode, 'split'); assert.equal(km.view().wing.grouped, true);
const before = JSON.stringify({ l: km.get().layers, d: km.get().decks, r: km.runningList() });
for (const m of ['independent', 'duplicate', 'split']) { km.setWingMode(m); assert.equal(JSON.stringify({ l: km.get().layers, d: km.get().decks, r: km.runningList() }), before, m + ': không đổi ô/lớp/phần đang chạy'); }
assert.equal(km.setWingMode('bậy').reason, 'INVALID', 'giá trị lạ -> INVALID'); assert.equal(km.view().wing.mode, 'split', 'giá trị lạ không đổi chế độ'); km.setWingMode('duplicate');
km.layerSet(ids[1], { role: 'normal' }); w = km.view().wing; assert.equal(w.count, 1); assert.equal(w.grouped, false, 'còn 1 cánh: không gộp thẻ');
km.layerSet(ids[2], { role: 'normal' }); assert.ok(!('wing' in km.view()), 'hết cánh gà: `wing` biến mất');

// nối dây (R3): IPC chỉ ở cửa sổ chủ, không có đường từ điện thoại
const main = read('main/main.js'), server = read('main/server.js');
assert.ok(/kmixWingModeSet:\s*v => kmixDone\(kmix\.setWingMode\(v\)\)/.test(main), 'IPC kmixWingModeSet có ở main');
assert.ok(!/kmixWingModeSet|setWingMode/.test(server) && !/kmixWingModeSet/.test(read('main/preload.js')), 'điện thoại/preload không có đường tới đổi chế độ cánh gà');
console.log('kmix-wing-view-test: OK');
