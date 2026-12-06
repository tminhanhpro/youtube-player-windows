'use strict';
// U4.3 — ma trận SMIX tối đa 16 cột (mặc định vẫn 6) + 4 chế độ trộn mới (lighten, overlay, difference, color-dodge).
// Thuần (không cần Electron): colAdd có trần, không đổi chỉ số cột cũ, dữ liệu cũ (6–12 cột, blend cũ) vẫn đọc được (R2), blend lạ -> 'normal' (R4),
// bộ vẽ tv (kmixlayers.js) ánh xạ đủ blend sang CSS mix-blend-mode, nút «＋ Cột» và 4 lựa chọn trộn có trong giao diện cửa sổ SMIX.
const assert = require('assert'), fs = require('fs'), path = require('path');
const K = require('../main/kmix');
const { Kmix } = K;
const mem = () => { const m = {}; return { get: (k, d) => (m[k] === undefined ? d : m[k]), set: (k, v) => { m[k] = JSON.parse(JSON.stringify(v)); }, raw: m }; };
const mk = store => new Kmix(store || mem(), { clipHas: () => true });

// ---- hằng số: mặc định không đổi cho người dùng cũ
assert.equal(K.COLS, 6, 'mặc định vẫn 6 cột'); assert.equal(K.MAX_COLS, 16, 'trần 16 cột');
assert.deepEqual([...K.BLENDS].slice(0, 4), ['normal', 'add', 'multiply', 'screen'], '4 blend cũ giữ nguyên thứ tự');
assert.deepEqual([...K.BLENDS].slice(4), ['lighten', 'overlay', 'difference', 'color-dodge'], '4 blend mới');
assert.equal(new Set(K.BLENDS).size, K.BLENDS.length, 'không trùng blend');

// ---- colAdd: 6 -> 16, đúng tên, đúng trần, không làm xê dịch ô
let km = mk(); let s = km.get(); const deck = s.deck;
assert.equal(s.decks[0].cols.length, 6);
km.cellSet(deck, 0, 0, 'a'); km.cellSet(deck, 1, 5, 'b');
let before = JSON.stringify(km.get().decks[0].cells);
let r = km.colAdd(deck); assert.equal(r.reason, null); assert.equal(r.col, 6); assert.equal(r.count, 7);
assert.equal(km.get().decks[0].cols[6].name, 'Cột 7');
assert.equal(JSON.stringify(km.get().decks[0].cells), before, 'thêm cột không đổi ô cũ');
assert.deepEqual(km.get().decks[0].cols.slice(0, 6).map(c => c.name), ['Cột 1', 'Cột 2', 'Cột 3', 'Cột 4', 'Cột 5', 'Cột 6'], 'tên cột cũ giữ');
for (let i = 7; i < 16; i++) { r = km.colAdd(deck); assert.equal(r.reason, null, 'thêm tới cột ' + (i + 1)); assert.equal(r.count, i + 1); }
assert.equal(km.get().decks[0].cols.length, 16);
r = km.colAdd(deck); assert.equal(r.reason, 'MAX', 'quá 16 cột bị từ chối'); assert.equal(km.get().decks[0].cols.length, 16, 'bị từ chối thì không đổi gì');
assert.equal(km.colAdd('khong-co').reason, 'NOTFOUND'); assert.equal(km.colAdd().reason, 'MAX', 'không nêu bộ = bộ đang chọn');

// ---- cột thứ 16 dùng được: gán ô, chạy cột
assert.equal(km.cellSet(deck, 2, 15, 'z').reason, null, 'ô ở cột 16 gán được');
assert.equal(km.get().decks[0].cells['2:15'], 'z');
assert.equal(km.cellSet(deck, 2, 16, 'z').reason, 'RANGE', 'cột 17 không có');
assert.equal(km.runCol(15, deck).reason, null, 'chạy được cột 16'); assert.equal(km.view().curCol, 15);
assert.equal(km.nextCol(deck).col, 0, 'nextCol quay vòng từ cột 16 về cột đầu có clip (cột 1)');

// ---- cột đã thêm sống qua tải lại (lưu + đọc)
const st = mem(); km = mk(st); const d2 = km.get().deck; km.colAdd(d2); km.colAdd(d2); km.cellSet(d2, 0, 7, 'q');
const km2 = mk(st); assert.equal(km2.get().decks[0].cols.length, 8, 'đọc lại còn 8 cột'); assert.equal(km2.get().decks[0].cells['0:7'], 'q');

// ---- dữ liệu cũ / hỏng (R2, R4)
const old = mem(); old.set('kmix', { layers: [{ id: 'lAAAAA', blend: 'screen' }], decks: [{ id: 'dAAAAA', cols: Array.from({ length: 12 }, (_, i) => ({ name: 'C' + i })), cells: { '0:11': 'k1' } }] });
const ko = mk(old); assert.equal(ko.get().decks[0].cols.length, 12, 'bản cũ 12 cột vẫn nguyên'); assert.equal(ko.get().layers[0].blend, 'screen');
const big = mem(); big.set('kmix', { decks: [{ id: 'dBBBBB', cols: Array.from({ length: 40 }, () => ({})), cells: { '0:15': 'k1', '0:16': 'k2' } }] });
const kb = mk(big); assert.equal(kb.get().decks[0].cols.length, 16, 'dữ liệu quá lớn bị cắt về 16'); assert.deepEqual(Object.keys(kb.get().decks[0].cells), ['0:15'], 'ô ngoài cột 16 bị bỏ');
const bad = mem(); bad.set('kmix', { layers: [{ id: 'lAAAAA', blend: 'color-burn' }] });
assert.equal(mk(bad).get().layers[0].blend, 'normal', 'blend lạ -> normal');

// ---- blend mới: đặt được, lưu được, giá trị lạ bị từ chối mà không đổi gì
km = mk(); const L = km.get().layers[0].id;
for (const b of ['lighten', 'overlay', 'difference', 'color-dodge', 'add', 'normal']) { const x = km.layerSet(L, { blend: b }); assert.equal(x.reason, null, b); assert.equal(km.get().layers[0].blend, b); }
km.layerSet(L, { blend: 'overlay' });
assert.equal(km.layerSet(L, { blend: 'colordodge' }).reason, 'INVALID'); assert.equal(km.layerSet(L, { blend: 'Overlay' }).reason, 'INVALID'); assert.equal(km.layerSet(L, { blend: 5 }).reason, 'INVALID');
assert.equal(km.get().layers[0].blend, 'overlay', 'giá trị lạ không đổi gì');
km.layerSet(L, { locked: true }); assert.equal(km.layerSet(L, { blend: 'lighten' }).reason, 'LOCKED', 'lớp khoá không đổi blend'); km.layerSet(L, { locked: false });
// nhân bản lớp giữ blend mới
km.layerSet(L, { blend: 'difference' }); const dup = km.layerDuplicate(L); assert.equal(dup.reason, null); assert.equal(dup.layer.blend, 'difference', 'nhân bản giữ blend');
// kế hoạch vẽ chuyển blend sang tv
const plan = km.plan(id => ({ id, kind: 'image', src: 'x.png' }), true); assert.ok(plan.layers.length >= 1);
assert.ok(K.BLENDS.includes(plan.layers.find(l => l.id === L).blend), 'plan mang blend mới');

// ---- bộ vẽ tv: mọi blend có ánh xạ CSS (add = plus-lighter như cũ)
const kl = fs.readFileSync(path.join(__dirname, '..', 'renderer', 'kmixlayers.js'), 'utf8');
const m = /const BLEND_CSS = (\{[^}]*\})/.exec(kl); assert.ok(m, 'tìm thấy BLEND_CSS');
const CSS = new Function('return ' + m[1])();
assert.equal(CSS.add, 'plus-lighter', 'cộng = plus-lighter (như cũ)');
for (const [k, v] of Object.entries({ normal: 'normal', multiply: 'multiply', screen: 'screen', lighten: 'lighten', overlay: 'overlay', difference: 'difference', 'color-dodge': 'color-dodge' })) assert.equal(CSS[k], v, k);
for (const b of K.BLENDS) assert.ok(CSS[b], 'mọi blend của dữ liệu đều có CSS: ' + b);
assert.deepEqual(Object.keys(CSS).sort(), [...K.BLENDS].sort(), 'bộ vẽ không có blend thừa/thiếu so với dữ liệu');

// ---- giao diện cửa sổ SMIX: nút «＋ Cột» + 4 lựa chọn trộn mới + lệnh IPC
const html = fs.readFileSync(path.join(__dirname, '..', 'renderer', 'kmix.html'), 'utf8'), js = fs.readFileSync(path.join(__dirname, '..', 'renderer', 'kmix.js'), 'utf8'), main = fs.readFileSync(path.join(__dirname, '..', 'main', 'main.js'), 'utf8');
assert.ok(/id="bColAdd"/.test(html), 'có nút ＋ Cột');
const opts = [...html.matchAll(/<select id="lpBlend"[^>]*>([\s\S]*?)<\/select>/g)][0][1];
assert.deepEqual([...opts.matchAll(/<option value="([^"]+)"/g)].map(x => x[1]), [...K.BLENDS], 'danh sách trộn trong ⚙ lớp khớp dữ liệu, cùng thứ tự');
assert.ok(/kmixColAdd/.test(js) && /kmixColAdd:\s*deckId\s*=>/.test(main), 'nút gọi đúng lệnh IPC và main có lệnh đó');
assert.ok(/d\.cols\.length >= 16/.test(js), 'nút mờ khi đủ 16 cột');
console.log('kmix-cols-blend-test: OK');
