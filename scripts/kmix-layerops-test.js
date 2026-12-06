'use strict';
// U4.1 — thao tác lớp SMIX (main/kmix.js, thuần, không cần Electron): nhân bản (cả ô ở mọi bộ), đưa ra trước/sau, đổi tên, khoá lớp,
// tối đa 8 / tối thiểu 1, xoá lớp giữa thì ô lớp trên dịch xuống đúng, lớp khoá không bị sửa, dữ liệu cũ không có `locked` vẫn đọc được (R2).
const assert = require('assert');
const K = require('../main/kmix');
const { Kmix } = K;
const mem = () => { const m = {}; return { get: (k, d) => (m[k] === undefined ? d : m[k]), set: (k, v) => { m[k] = JSON.parse(JSON.stringify(v)); }, raw: m }; };
const mk = store => new Kmix(store || mem(), { clipHas: () => true });
const names = km => km.get().layers.map(l => l.name);
const ids = km => km.get().layers.map(l => l.id);
const cells = (km, d) => { const dk = km.get().decks.find(x => x.id === d); return JSON.stringify(Object.keys(dk.cells).sort().map(k => k + '=' + dk.cells[k])); };

// ---- resolveMove (thuần)
assert.equal(K.resolveMove(5, 2, 'front'), 4); assert.equal(K.resolveMove(5, 2, 'back'), 0);
assert.equal(K.resolveMove(5, 2, 'up'), 3); assert.equal(K.resolveMove(5, 4, 'up'), 4, 'đã ở trên cùng thì đứng yên');
assert.equal(K.resolveMove(5, 2, 'down'), 1); assert.equal(K.resolveMove(5, 0, 'down'), 0);
assert.equal(K.resolveMove(5, 2, 99), 4); assert.equal(K.resolveMove(5, 2, -9), 0); assert.equal(K.resolveMove(5, 2, 'x'), null); assert.equal(K.resolveMove(5, 2, NaN), null);

// ---- đưa ra trước / sau (đổi thứ tự = thứ tự vẽ đè), ô đi theo lớp
let km = mk(); let s = km.get(); const [A, B, C, D] = ids(km), deck = s.deck;
km.cellSet(deck, 0, 0, 'a0'); km.cellSet(deck, 1, 1, 'b1'); km.cellSet(deck, 2, 2, 'c2'); km.cellSet(deck, 3, 3, 'd3');
assert.equal(km.layerMove(A, 'front').index, 3, 'front = trên cùng'); assert.deepEqual(ids(km), [B, C, D, A]);
assert.equal(cells(km, deck), JSON.stringify(['0:1=b1', '1:2=c2', '2:3=d3', '3:0=a0']), 'ô đi theo lớp');
assert.equal(km.layerMove(A, 'back').index, 0); assert.deepEqual(ids(km), [A, B, C, D]);
assert.equal(cells(km, deck), JSON.stringify(['0:0=a0', '1:1=b1', '2:2=c2', '3:3=d3']));
assert.equal(km.layerMove(B, 'up').index, 2); assert.deepEqual(ids(km), [A, C, B, D]); assert.equal(km.layerMove(B, 'down').index, 1); assert.deepEqual(ids(km), [A, B, C, D]);
assert.equal(km.layerMove(A, 'giua').reason, 'INVALID'); assert.equal(km.layerMove('lKhongCo', 'front').reason, 'NOTFOUND');
assert.equal(km.layerMove(D, 'front').index, 3, 'đã ở trên cùng: không đổi'); assert.deepEqual(ids(km), [A, B, C, D]);

// ---- đổi tên
assert.equal(km.layerRename(B, '  Nền sao  ').layer.name, 'Nền sao'); assert.equal(km.layerRename(B, '   ').reason, 'INVALID'); assert.equal(km.layerRename('lKhongCo', 'x').reason, 'NOTFOUND');
assert.equal(km.layerRename(B, 'x'.repeat(40)).layer.name.length, 16, 'tên tối đa 16 ký tự'); km.layerRename(B, 'Lớp 2');

// ---- nhân bản: chèn ngay trên lớp gốc, sao ô ở MỌI bộ, lớp trên dồn lên
km = mk(); s = km.get(); const [a, b, c, d] = ids(km); const d1 = s.deck; const d2 = km.deckAdd('Bộ phụ').deck.id;
km.layerSet(b, { alpha: 0.4, blend: 'screen', bus: 'A', hidden: true, zoneId: 'z_left', name: 'Nền sao' });
km.cellSet(d1, 1, 0, 'k1'); km.cellSet(d1, 1, 3, 'k2'); km.cellSet(d1, 2, 1, 'k3'); km.cellSet(d1, 3, 5, 'k4'); km.cellSet(d2, 1, 2, 'k5'); km.cellSet(d2, 0, 0, 'k6');
const r = km.layerDuplicate(b);
assert.equal(r.reason, null); assert.equal(r.index, 2); assert.equal(km.get().layers.length, 5);
const L = km.get().layers; assert.deepEqual(L.map(l => l.id).filter(x => x !== r.layer.id), [a, b, c, d], 'thứ tự các lớp cũ không đổi'); assert.equal(L[2].id, r.layer.id, 'bản sao nằm ngay trên lớp gốc');
assert.notEqual(r.layer.id, b); assert.equal(L[2].name, 'Nền sao 2'); assert.deepEqual([L[2].alpha, L[2].blend, L[2].bus, L[2].hidden, L[2].zoneId], [0.4, 'screen', 'A', true, 'z_left'], 'sao đủ thuộc tính');
assert.equal(cells(km, d1), JSON.stringify(['1:0=k1', '1:3=k2', '2:0=k1', '2:3=k2', '3:1=k3', '4:5=k4']), 'bộ 1: ô sao sang bản sao, lớp trên dồn lên');
assert.equal(cells(km, d2), JSON.stringify(['0:0=k6', '1:2=k5', '2:2=k5']), 'bộ 2 cũng được sao');
assert.equal(km.layerDuplicate(b).layer.name, 'Nền sao 3', 'tên không trùng'); assert.equal(km.layerDuplicate(a).layer.name, 'Lớp 1 2');
assert.equal(km.get().layers.length, 7);
assert.equal(km.layerDuplicate(c).reason, null); assert.equal(km.get().layers.length, 8); assert.equal(km.layerDuplicate(c).reason, 'MAX', 'tối đa 8 lớp'); assert.equal(km.get().layers.length, 8);
assert.equal(km.layerDuplicate('lKhongCo').reason, 'NOTFOUND');
const longName = mk(); const lid = ids(longName)[0]; longName.layerRename(lid, 'x'.repeat(16)); assert.equal(longName.layerDuplicate(lid).layer.name.length <= 16, true, 'tên bản sao vẫn ≤ 16 ký tự');
// bản sao không mang cờ chạy / khoá
km = mk(); const [p0] = ids(km); km.cellSet(km.get().deck, 0, 0, 'k1'); km.runCell(0, 0); km.layerLock(p0, true);
const dup = km.layerDuplicate(p0); assert.equal(dup.layer.locked, false, 'bản sao không bị khoá theo'); assert.equal(km.runningList().length, 1, 'bản sao không chạy sẵn'); assert.equal(km.get().layers[0].locked, true, 'lớp gốc vẫn khoá');

// ---- khoá lớp
km = mk(); s = km.get(); const [x0, x1, x2, x3] = ids(km); const dk = s.deck;
km.cellSet(dk, 1, 0, 'k1'); km.cellSet(dk, 2, 1, 'k2');
assert.equal(km.layerLock(x1, true).reason, null); assert.equal(km.get().layers[1].locked, true);
const snap = JSON.stringify(km.get());
for (const patch of [{ alpha: 0.2 }, { name: 'Đổi' }, { blend: 'add' }, { hidden: true }, { solo: true }, { bus: 'A' }, { zoneId: 'z_a' }, { alpha: 0.2, locked: false }]) assert.equal(km.layerSet(x1, patch).reason, 'LOCKED', 'lớp khoá không cho sửa ' + JSON.stringify(patch));
assert.equal(km.layerRename(x1, 'Đổi').reason, 'LOCKED'); assert.equal(km.layerRemove(x1).reason, 'LOCKED'); assert.equal(km.layerMove(x1, 'front').reason, 'LOCKED');
assert.equal(km.cellSet(dk, 1, 0, 'k3').reason, 'LOCKED', 'không đổi ô của lớp khoá'); assert.equal(km.cellSet(dk, 1, 0, '').reason, 'LOCKED', 'không dọn ô của lớp khoá');
assert.equal(JSON.stringify(km.get()), snap, 'mọi thao tác bị từ chối đều KHÔNG đổi gì');
assert.equal(km.layerLock(x1, 'yes').reason, 'INVALID', 'locked phải là true/false'); assert.equal(km.layerLock('lKhongCo', true).reason, 'NOTFOUND');
assert.equal(km.layerSet(x0, { alpha: 0.5 }).reason, null, 'lớp khác vẫn sửa được'); assert.equal(km.cellSet(dk, 0, 0, 'k4').reason, null);
// lớp khác vẫn đổi chỗ quanh lớp khoá; ô lớp khoá đi theo
assert.equal(km.layerMove(x0, 'front').reason, null); assert.deepEqual(ids(km), [x1, x2, x3, x0]); assert.equal(cells(km, dk), JSON.stringify(['0:0=k1', '1:1=k2', '3:0=k4']), 'ô đi theo lớp, lớp khoá vẫn giữ clip');
assert.equal(km.layerRemove(x2).reason, null, 'xoá lớp khác'); assert.equal(cells(km, dk), JSON.stringify(['0:0=k1', '2:0=k4']));
// chạy (phát) ô của lớp khoá vẫn được; mở khoá rồi sửa được
assert.equal(km.runCell(0, 0).reason, null, 'phát ô của lớp khoá là được'); assert.equal(km.stopLayer(x1).reason, null, 'dừng lớp khoá là được');
assert.equal(km.layerLock(x1, false).reason, null); assert.equal(km.layerSet(x1, { alpha: 0.3 }).layer.alpha, 0.3); assert.equal(km.layerRemove(x1).reason, null);
// khoá không cản "nhân bản" lớp khoá (chỉ đọc, bản sao mở khoá)
km = mk(); const [y0] = ids(km); km.layerLock(y0, true); assert.equal(km.layerDuplicate(y0).reason, null, 'nhân bản lớp khoá được (bản sao mở khoá)');

// ---- xoá lớp giữa: ô lớp trên dịch xuống đúng (kiểm lại kỹ cùng nhân bản)
km = mk(); s = km.get(); const [m0, m1, m2, m3] = ids(km); const dm = s.deck;
for (let i = 0; i < 4; i++) km.cellSet(dm, i, i, 'c' + i);
assert.equal(km.layerRemove(m1).reason, null); assert.equal(cells(km, dm), JSON.stringify(['0:0=c0', '1:2=c2', '2:3=c3']), 'ô của lớp bị xoá mất, lớp trên dịch xuống');
assert.equal(km.layerAdd().reason, null); assert.equal(km.get().layers.length, 4);
for (const id of ids(km).slice(1)) km.layerRemove(id); assert.equal(km.layerRemove(ids(km)[0]).reason, 'MIN', 'còn tối thiểu 1 lớp');

// ---- dữ liệu cũ không có `locked` (R2) / giá trị lạ -> false, không ném lỗi
const old = K.sanitize({ layers: [{ id: 'lOld0001', name: 'Cũ' }, { id: 'lOld0002', name: 'Lạ', locked: 'yes' }, { id: 'lOld0003', name: 'Khoá', locked: true }] });
assert.deepEqual(old.layers.map(l => l.locked), [false, false, true]);
const st = mem(); st.set('kmix', { v: 1, layers: [{ id: 'lOld0001', name: 'Cũ', alpha: 1, blend: 'normal', hidden: false, solo: false, bus: 'T' }] });
assert.equal(mk(st).get().layers[0].locked, false, 'bản lưu cũ mở được, lớp không bị khoá');
console.log('U4.1 thao tác lớp SMIX (nhân bản kèm ô ở mọi bộ, front/back/up/down, đổi tên, khoá lớp, MAX/MIN, remap ô khi xoá, dữ liệu cũ): đạt');
