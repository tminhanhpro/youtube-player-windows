'use strict';
// GĐ18.1 — dữ liệu SMIX (main/kmix.js, không cần Electron): lớp mặc định, giới hạn 8 lớp, sửa lớp (alpha/blend/bus/ẩn/solo/vùng), bộ + cột + ô (ô ↔ clip),
// hiện trạng (solo/ẩn/alpha × bus A/B), giới hạn video, xoá/đổi chỗ lớp (ô đi theo), chạy ô / chạy cột / cột kế, dữ liệu hỏng, không lưu phần đang chạy.
const assert = require('assert');
const K = require('../main/kmix');
const { Kmix } = K;

const mem = () => { const m = {}; return { get: (k, d) => (m[k] === undefined ? d : m[k]), set: (k, v) => { m[k] = JSON.parse(JSON.stringify(v)); }, raw: m }; };
const clips = new Set(['k1', 'k2', 'k3', 'k4', 'img1', 'tpl:a:1234']);
const mk = (store, has) => new Kmix(store || mem(), { clipHas: has || (id => clips.has(id)) });

// ---- mặc định: 4 lớp × 6 cột, một bộ, lưu ngay (id ổn định giữa các lần đọc)
let store = mem(), km = mk(store);
let s = km.get();
assert.equal(K.MAX_LAYERS, 8); assert.equal(K.DEFAULT_LAYERS, 4); assert.equal(K.COLS, 6);
assert.equal(s.layers.length, 4, '4 lớp mặc định'); assert.deepEqual(s.layers.map(l => l.name), ['Lớp 1', 'Lớp 2', 'Lớp 3', 'Lớp 4']);
for (const l of s.layers) { assert.equal(l.alpha, 1); assert.equal(l.blend, 'normal'); assert.equal(l.bus, 'T'); assert.equal(l.hidden, false); assert.equal(l.solo, false); assert.equal(l.zoneId, ''); assert.ok(/^l[A-Za-z0-9_-]{4,14}$/.test(l.id)); }
assert.equal(new Set(s.layers.map(l => l.id)).size, 4, 'id lớp không trùng');
assert.equal(s.decks.length, 1); assert.equal(s.decks[0].cols.length, 6); assert.deepEqual(s.decks[0].cols.map(c => c.name), ['Cột 1', 'Cột 2', 'Cột 3', 'Cột 4', 'Cột 5', 'Cột 6']);
assert.equal(s.deck, s.decks[0].id); assert.equal(s.ab, 0.5); assert.equal(s.bpm, 120); assert.equal(s.autoEvery, 0); assert.equal(s.quant, 'none'); assert.equal(s.maxVideos, 6);
assert.deepEqual(km.get().layers.map(l => l.id), s.layers.map(l => l.id), 'id ổn định giữa các lần đọc');
assert.ok(store.raw.kmix && store.raw.kmix.layers.length === 4, 'đã lưu vào store (khoá kmix)');
const [A, B, C, D] = s.layers.map(l => l.id), deck = s.deck;
assert.ok(!('running' in store.raw.kmix) && !JSON.stringify(store.raw.kmix).includes('curCol'), 'phần đang chạy KHÔNG nằm trong file lưu');

// ---- sửa lớp
let r = km.layerSet(A, { alpha: 0.5, blend: 'add', bus: 'A', zoneId: 'z_left', name: '  Nền  ' });
assert.equal(r.reason, null); assert.deepEqual([r.layer.alpha, r.layer.blend, r.layer.bus, r.layer.zoneId, r.layer.name], [0.5, 'add', 'A', 'z_left', 'Nền']);
assert.equal(km.get().layers[0].blend, 'add', 'đã lưu');
assert.equal(km.layerSet(A, { alpha: 7 }).layer.alpha, 1, 'alpha kẹp 0..1'); assert.equal(km.layerSet(A, { alpha: -3 }).layer.alpha, 0); assert.equal(km.layerSet(A, { alpha: '0.456' }).layer.alpha, 0.46, 'chuỗi số được, làm tròn 0,01');
assert.equal(km.layerSet(A, { blend: 'dodge' }).reason, 'INVALID', 'blend lạ bị từ chối'); assert.equal(km.layerSet(A, { bus: 'C' }).reason, 'INVALID'); assert.equal(km.layerSet(A, { alpha: 'abc' }).reason, 'INVALID');
assert.equal(km.layerSet(A, { hidden: 'yes' }).reason, 'INVALID', 'hidden phải là true/false'); assert.equal(km.layerSet(A, { name: '   ' }).reason, 'INVALID', 'tên rỗng');
assert.equal(km.layerSet(A, { zoneId: 'có dấu/xấu' }).reason, 'INVALID', 'id vùng lạ'); assert.equal(km.layerSet(A, { zoneId: '' }).layer.zoneId, '', 'rỗng = toàn khung');
const before = JSON.stringify(km.get());
assert.equal(km.layerSet(A, { alpha: 0.2, blend: 'zzz' }).reason, 'INVALID'); assert.equal(JSON.stringify(km.get()), before, 'một giá trị sai thì KHÔNG đổi gì cả');
assert.equal(km.layerSet('lKhongCo', { alpha: 1 }).reason, 'NOTFOUND');
assert.equal(km.layerSet(A, { name: 'x'.repeat(40) }).layer.name.length, 16, 'tên tối đa 16 ký tự');
km.layerSet(A, { alpha: 1, blend: 'normal', bus: 'T', name: 'Lớp 1' });

// ---- thêm / xoá lớp: tối đa 8, tối thiểu 1
for (let i = 0; i < 4; i++) assert.equal(km.layerAdd().reason, null);
assert.equal(km.get().layers.length, 8); assert.equal(km.layerAdd().reason, 'MAX', 'tối đa 8 lớp');
assert.deepEqual(km.get().layers.map(l => l.name).slice(4), ['Lớp 5', 'Lớp 6', 'Lớp 7', 'Lớp 8']);
const ids8 = km.get().layers.map(l => l.id);
for (const id of ids8.slice(4)) assert.equal(km.layerRemove(id).reason, null);
assert.equal(km.get().layers.length, 4);

// ---- ô ↔ clip
assert.equal(km.cellSet(deck, 0, 0, 'k1').reason, null); assert.equal(km.cellSet(deck, 1, 0, 'k2').reason, null); assert.equal(km.cellSet(deck, 3, 0, 'img1').reason, null);
assert.equal(km.cellSet(deck, 0, 1, 'k3').reason, null); assert.equal(km.cellSet(deck, 2, 2, 'tpl:a:1234').reason, null, 'id clip tpl có dấu : hợp lệ');
assert.equal(km.cellOf(deck, 0, 0), 'k1'); assert.equal(km.cellOf(deck, 2, 0), null);
assert.equal(km.cellSet(deck, 0, 0, 'khongco').reason, 'NOCLIP', 'clip không còn trong lưới'); assert.equal(km.cellSet(deck, 9, 0, 'k1').reason, 'RANGE'); assert.equal(km.cellSet(deck, 0, 6, 'k1').reason, 'RANGE'); assert.equal(km.cellSet(deck, -1, 0, 'k1').reason, 'RANGE'); assert.equal(km.cellSet(deck, 0.5, 0, 'k1').reason, 'RANGE');
assert.equal(km.cellSet(deck, 0, 0, 'bad id!').reason, 'INVALID'); assert.equal(km.cellSet('dKhongCo', 0, 0, 'k1').reason, 'NOTFOUND');
assert.deepEqual(km.colCells(deck, 0).map(c => [c.index, c.clipId]), [[0, 'k1'], [1, 'k2'], [3, 'img1']], 'cột 0: theo thứ tự lớp, bỏ ô trống');
assert.deepEqual(km.usedCols(deck), [0, 1, 2]);
assert.equal(km.cellSet(deck, 0, 1, null).reason, null); assert.equal(km.cellOf(deck, 0, 1), null, 'null = dọn ô'); assert.deepEqual(km.usedCols(deck), [0, 2]);
km.cellSet(deck, 0, 1, 'k3');
assert.equal(km.colRename(deck, 0, 'Mở màn').reason, null); assert.equal(km.get().decks[0].cols[0].name, 'Mở màn'); assert.equal(km.colRename(deck, 9, 'x').reason, 'RANGE'); assert.equal(km.colRename(deck, 0, '').reason, 'INVALID');

// ---- clip bị xoá khỏi lưới -> ô tự trống khi đọc (không báo lỗi)
const alive = new Set(clips); const km2 = new Kmix(store, { clipHas: id => alive.has(id) });
alive.delete('k2'); assert.equal(km2.cellOf(deck, 1, 0), null, 'k2 đã xoá khỏi lưới -> ô trống'); assert.equal(km2.cellOf(deck, 0, 0), 'k1');
km.cellSet(deck, 1, 0, 'k2');

// ---- hiện trạng: solo / ẩn / alpha × bus
km.layerSet(B, { alpha: 0.8, bus: 'A' }); km.layerSet(C, { bus: 'B' });
let e = km.effective();
assert.deepEqual(e.map(x => x.visible), [true, true, true, true]);
assert.equal(e[0].opacity, 1, 'bus T = alpha'); assert.equal(e[1].opacity, 0.4, 'A: 0,8 × (1-0,5)'); assert.equal(e[2].opacity, 0.5, 'B: 1 × 0,5');
km.setAb(0); e = km.effective(); assert.equal(e[1].opacity, 0.8, 'ab=0: A hiện hết'); assert.equal(e[2].opacity, 0, 'ab=0: B tắt hẳn');
km.setAb(1); e = km.effective(); assert.equal(e[1].opacity, 0); assert.equal(e[2].opacity, 1);
assert.equal(km.setAb('x').reason, 'INVALID'); assert.equal(km.setAb(5).ab, 1, 'ab kẹp 0..1'); km.setAb(0.5);
km.layerSet(A, { hidden: true }); e = km.effective(); assert.equal(e[0].visible, false); assert.equal(e[0].opacity, 0, 'ẩn -> không hiện');
km.layerSet(B, { solo: true }); e = km.effective(); assert.deepEqual(e.map(x => x.visible), [false, true, false, false], 'có solo: chỉ lớp solo hiện');
km.layerSet(A, { solo: true }); e = km.effective(); assert.equal(e[0].visible, false, 'ẩn thắng solo'); km.layerSet(A, { hidden: false });
e = km.effective(); assert.deepEqual(e.map(x => x.visible), [true, true, false, false], 'hai lớp solo cùng hiện');
km.layerSet(A, { solo: false }); km.layerSet(B, { solo: false, alpha: 1, bus: 'T' }); km.layerSet(C, { bus: 'T' });
assert.ok(e.every(x => typeof x.id === 'string' && x.blend && 'zoneId' in x), 'hiện trạng có đủ blend/vùng');
assert.equal(K.busFactor('A', 0.25), 0.75); assert.equal(K.busFactor('B', 0.25), 0.25); assert.equal(K.busFactor('T', 0.25), 1); assert.equal(K.busFactor('A', 'abc'), 0.5);

// ---- giới hạn video giải mã
let ent = [1, 2, 3, 4, 5, 6, 7, 8].map(i => ({ layerId: 'L' + i, isVideo: true, opacity: 1 }));
let lim = K.pickWithinLimit(ent, 6);
assert.deepEqual(lim.play, ['L1', 'L2', 'L3', 'L4', 'L5', 'L6']); assert.deepEqual(lim.skipped, ['L7', 'L8'], 'vượt 6 video: lớp trên bị bỏ + báo'); assert.deepEqual(lim.pause, []);
ent[1].opacity = 0; ent[2].isVideo = false;
lim = K.pickWithinLimit(ent, 6);
assert.deepEqual(lim.pause, ['L2'], 'lớp opacity 0 thì tạm dừng, không chiếm chỗ'); assert.ok(lim.play.includes('L3') && lim.play.includes('L8'), 'hình tĩnh không tính; nhờ lớp 2 nhường chỗ nên L8 chạy được'); assert.deepEqual(lim.skipped, []);
assert.deepEqual(K.pickWithinLimit(ent, 2).skipped.length, 4, 'trần 2: các video còn lại bị bỏ (hình tĩnh vẫn chạy)'); assert.deepEqual(K.pickWithinLimit([], 6), { play: [], pause: [], skipped: [] }); assert.deepEqual(K.pickWithinLimit(ent, 'abc'), K.pickWithinLimit(ent, 6), 'trần lạ về mặc định 6');
assert.equal(km.setMaxVideos(99).maxVideos, 12); assert.equal(km.setMaxVideos(0).maxVideos, 1); assert.equal(km.setMaxVideos('x').reason, 'INVALID'); km.setMaxVideos(6);

// ---- chạy ô / chạy cột / cột kế
assert.equal(km.runCell(2, 0).reason, 'EMPTY', 'ô trống'); assert.equal(km.runCell(9, 0).reason, 'RANGE');
r = km.runCell(0, 0); assert.equal(r.reason, null); assert.equal(r.clipId, 'k1'); assert.deepEqual(km.runningList().map(x => [x.index, x.clipId]), [[0, 'k1']]);
r = km.runCol(1); assert.equal(r.reason, null); assert.deepEqual(r.cells.map(c => c.clipId), ['k3'], 'cột 1 chỉ có 1 ô');
assert.deepEqual(km.runningList().map(x => [x.index, x.clipId]), [[0, 'k3']], 'ô trống ở cột khác thì lớp giữ nguyên; lớp 0 đổi sang clip của cột');
km.runCol(0); assert.deepEqual(km.runningList().map(x => [x.index, x.clipId]), [[0, 'k1'], [1, 'k2'], [3, 'img1']]); assert.equal(km.view().curCol, 0);
assert.equal(km.runCol(5).reason, 'EMPTY', 'cột trống'); assert.equal(km.runCol(8).reason, 'RANGE');
km.stopAll(); assert.equal(km.nextCol().col, 0, 'chưa chạy cột nào: cột đầu có clip'); assert.equal(km.nextCol().col, 1); assert.equal(km.nextCol().col, 2); assert.equal(km.nextCol().col, 0, 'hết thì quay vòng, bỏ cột trống 3,4,5');
assert.equal(km.stopLayer(A).reason, null); assert.equal(km.stopLayer(A).reason, 'NOTFOUND'); assert.ok(!km.runningList().some(x => x.layerId === A));
const empty = mk(mem()); assert.equal(empty.nextCol().reason, 'EMPTY', 'chưa có ô nào: không chạy');
// clip mất trong lúc đang chạy -> lớp tự dừng (không phát clip ma)
const alive2 = new Set(clips), km3 = new Kmix(mem(), { clipHas: id => alive2.has(id) }); const d3 = km3.get().deck; km3.cellSet(d3, 0, 0, 'k1'); km3.runCell(0, 0); assert.equal(km3.runningList().length, 1); alive2.delete('k1'); assert.equal(km3.runningList().length, 0, 'clip mất -> dọn');

// ---- phần đang chạy không bị lưu; mở lại app thì sạch nhưng cấu hình còn
km.runCol(0); const km4 = mk(store); assert.equal(km4.runningList().length, 0, 'đối tượng mới (mở lại app): chưa chạy gì'); assert.equal(km4.cellOf(deck, 0, 0), 'k1', 'cấu hình ô còn nguyên');

// ---- xoá lớp: ô của lớp trên dồn xuống; đổi chỗ lớp: ô đi theo
const km5 = mk(mem()), d5 = km5.get().deck, L5 = km5.get().layers.map(l => l.id);
km5.cellSet(d5, 0, 0, 'k1'); km5.cellSet(d5, 1, 0, 'k2'); km5.cellSet(d5, 2, 1, 'k3'); km5.cellSet(d5, 3, 2, 'k4');
km5.runCell(2, 1); km5.runCell(1, 0);
assert.equal(km5.layerRemove(L5[1]).reason, null);
assert.deepEqual(km5.get().layers.map(l => l.id), [L5[0], L5[2], L5[3]]);
assert.equal(km5.cellOf(d5, 0, 0), 'k1'); assert.equal(km5.cellOf(d5, 1, 1), 'k3', 'ô lớp 3 dồn xuống vị trí 2'); assert.equal(km5.cellOf(d5, 2, 2), 'k4'); assert.equal(km5.cellOf(d5, 1, 0), null, 'ô của lớp bị xoá biến mất');
assert.deepEqual(km5.runningList().map(x => [x.layerId, x.clipId]), [[L5[2], 'k3']], 'phần đang chạy của lớp bị xoá cũng bỏ');
assert.equal(km5.layerMove(L5[3], 0).index, 0); assert.deepEqual(km5.get().layers.map(l => l.id), [L5[3], L5[0], L5[2]]);
assert.equal(km5.cellOf(d5, 0, 2), 'k4', 'ô đi theo lớp khi đổi chỗ'); assert.equal(km5.cellOf(d5, 1, 0), 'k1'); assert.equal(km5.cellOf(d5, 2, 1), 'k3');
assert.equal(km5.layerMove(L5[3], 99).index, 2, 'kẹp vào cuối'); assert.equal(km5.layerMove(L5[3], 'x').reason, 'INVALID'); assert.equal(km5.layerMove('lKhongCo', 0).reason, 'NOTFOUND');
const one = mk(mem()); const oids = one.get().layers.map(l => l.id); for (let i = 1; i < 4; i++) assert.equal(one.layerRemove(oids[i]).reason, null); assert.equal(one.layerRemove(oids[0]).reason, 'MIN', 'còn tối thiểu 1 lớp');

// ---- bộ (deck)
const km6 = mk(mem()), s6 = km6.get(); const d6 = s6.deck;
km6.cellSet(d6, 0, 0, 'k1');
r = km6.deckAdd('  Đám cưới  '); assert.equal(r.reason, null); assert.equal(r.deck.name, 'Đám cưới'); assert.equal(km6.get().deck, r.deck.id, 'bộ mới thành bộ đang dùng'); assert.equal(km6.cellOf(r.deck.id, 0, 0), null, 'bộ mới trống');
assert.equal(km6.cellOf(d6, 0, 0), 'k1', 'bộ cũ giữ nguyên'); assert.equal(km6.deckAdd('').deck.name, 'Bộ 3', 'tên rỗng: đặt tên mặc định');
for (let i = 0; i < 3; i++) km6.deckAdd('b' + i); assert.equal(km6.get().decks.length, 6); assert.equal(km6.deckAdd('x').reason, 'MAX', 'tối đa 6 bộ');
assert.equal(km6.deckUse(d6).reason, null); assert.equal(km6.get().deck, d6); assert.equal(km6.deckUse('dKhongCo').reason, 'NOTFOUND');
assert.equal(km6.deckRename(d6, 'Karaoke').reason, null); assert.equal(km6.get().decks[0].name, 'Karaoke'); assert.equal(km6.deckRename(d6, '').reason, 'INVALID');
assert.equal(km6.deckRemove(d6).reason, null); assert.notEqual(km6.get().deck, d6, 'xoá bộ đang dùng -> chuyển sang bộ khác'); assert.equal(km6.get().decks.length, 5);
const only = mk(mem()); assert.equal(only.deckRemove(only.get().deck).reason, 'MIN', 'còn tối thiểu 1 bộ');
assert.equal(km6.runCell(0, 0, 'dKhongCo').reason, 'NOTFOUND');

// ---- BPM / tự chuyển / quantize
assert.equal(km.setBpm(128.46).bpm, 128.5, 'làm tròn 0,1'); assert.equal(km.setBpm(5).bpm, 30); assert.equal(km.setBpm(999).bpm, 300); assert.equal(km.setBpm('x').reason, 'INVALID'); assert.equal(km.setBpm(null).reason, 'INVALID');
assert.equal(km.setAutoEvery(8).autoEvery, 8); assert.equal(km.setAutoEvery(5).reason, 'INVALID', 'chỉ 0/4/8/16'); assert.equal(km.setAutoEvery('16').autoEvery, 16); km.setAutoEvery(0);
assert.equal(km.setQuant('bar').quant, 'bar'); assert.equal(km.setQuant('x').reason, 'INVALID');

// ---- dữ liệu hỏng
for (const bad of [null, 5, 'x', [], { layers: 'x', decks: 7 }, { layers: [null, 3, {}], decks: [null, { id: 'x' }] }]) {
  const g = new Kmix({ get: () => bad, set() {} }).get();
  assert.equal(g.layers.length, 4, 'hỏng -> 4 lớp mặc định'); assert.equal(g.decks.length, 1); assert.equal(g.decks[0].cols.length, 6); assert.equal(g.bpm, 120); assert.equal(g.deck, g.decks[0].id);
}
const messy = K.sanitize({
  layers: [{ id: 'lAAAAA', name: 5, alpha: 'x', blend: 'lạ', bus: 'Z', hidden: 'có', solo: 1, zoneId: '!!' }, { id: 'lAAAAA', name: 'trùng id' }, ...Array.from({ length: 12 }, (_, i) => ({ id: 'lBBB' + i + 'xx' }))],
  decks: [{ id: 'dAAAAA', name: 'x', cols: [{ name: 1 }, null], cells: { '0:0': 'k1', '9:0': 'k1', '0:99': 'k1', 'abc': 'k1', '0:1': 7, '0:2': 'có dấu!' } }, { id: 'dAAAAA', name: 'trùng' }],
  deck: 'dKhongCo', ab: 'x', bpm: 'x', autoEvery: 7, quant: 'x', maxVideos: 'x'
});
assert.equal(messy.layers.length, 8, 'tối đa 8 lớp'); assert.equal(messy.layers[0].name, '5'); assert.equal(messy.layers[0].alpha, 1); assert.equal(messy.layers[0].blend, 'normal'); assert.equal(messy.layers[0].bus, 'T'); assert.equal(messy.layers[0].hidden, false); assert.equal(messy.layers[0].solo, false); assert.equal(messy.layers[0].zoneId, '');
assert.equal(new Set(messy.layers.map(l => l.id)).size, 8, 'bỏ lớp trùng id');
assert.equal(messy.decks.length, 1, 'bỏ bộ trùng id'); assert.equal(messy.decks[0].cols.length, 6, 'cột thiếu được bù đủ 6'); assert.deepEqual(messy.decks[0].cells, { '0:0': 'k1' }, 'ô sai khoá/sai id bị bỏ');
assert.equal(messy.deck, 'dAAAAA', 'bộ đang dùng lạ -> bộ đầu'); assert.deepEqual([messy.ab, messy.bpm, messy.autoEvery, messy.quant, messy.maxVideos], [0.5, 120, 0, 'none', 6]);
// ô trỏ lớp đã không còn (ít lớp hơn) bị bỏ
assert.deepEqual(K.sanitize({ layers: [{ id: 'lAAAAA' }], decks: [{ id: 'dAAAAA', cells: { '0:0': 'k1', '1:0': 'k2' } }] }).decks[0].cells, { '0:0': 'k1' });

// ---- R11: file này chỉ là dữ liệu
const src = require('fs').readFileSync(require('path').join(__dirname, '..', 'main', 'kmix.js'), 'utf8');
assert.ok(!/require\('(electron|\.\/(controller|mixer|player|tv|main))'\)/.test(src), 'kmix.js không đụng nhạc/hàng đợi/Bàn LED/Electron (R11)');
console.log('18.1 dữ liệu SMIX (lớp, bộ, cột, ô ↔ clip, solo/ẩn/alpha×bus, trần video, xoá/đổi chỗ lớp, chạy ô/cột/cột kế, dữ liệu hỏng, không lưu phần đang chạy): đạt');
