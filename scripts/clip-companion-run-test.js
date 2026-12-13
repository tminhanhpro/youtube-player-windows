'use strict';
// U10.4b (node) — VIDEO PHÁT KÈM: bấm ô SMIX thì chạy thêm clip kèm trên lớp khác.
//  1) Kmix.runCell: clip kèm chạy trên đúng lớp; không ghi đè lớp vừa bấm; chuỗi A→B→C; vòng dữ liệu hỏng vẫn dừng; trần 7;
//  2) lớp không tồn tại / clip kèm không còn → bỏ qua + báo lý do; không ném lỗi;
//  3) Kmix.runCol: lớp đã có clip chính của cột không bị ghi đè; hai ô kèm cùng lớp giữ cái đến trước;
//  4) clip không có clip kèm: kết quả y như cũ (không có khoá `companions` trong kết quả — R2); không nối companionsOf cũng y như cũ;
//  5) Dừng lớp / Dừng hết / Autopilot / đồng hồ nhịp (bám nhịp) cùng dùng đường chạy ô;
//  6) tích hợp với Clips thật (clip kèm lưu trong lưới); main.js đã nối companionsOf; giao diện có compText.
const assert = require('assert'), fs = require('fs'), os = require('os'), path = require('path');
const { Kmix } = require('../main/kmix'), { Clips } = require('../main/clips'), { createKmixClock } = require('../main/kmixclock');

const mem = () => { const m = {}; return { get: (k, d) => (m[k] === undefined ? d : JSON.parse(JSON.stringify(m[k]))), set: (k, v) => { m[k] = JSON.parse(JSON.stringify(v)); }, raw: m }; };
const ids = ['kaaaaa', 'kbbbbb', 'kccccc', 'kddddd', 'keeeee', 'kfffff', 'kggggg', 'khhhhh', 'kiiiii'];
const G = {};                                           // id -> companions
const mk = opts => { const km = new Kmix(mem(), Object.assign({ clipHas: id => ids.includes(id), companionsOf: id => G[id] || [] }, opts || {})); return km; };
const reset = () => { for (const k of Object.keys(G)) delete G[k]; };
const fill = (km, L, c, id) => assert.equal(km.cellSet(km.get().deck, L, c, id).reason, null);
const runIdx = km => Object.fromEntries(km.runningList().map(r => [r.index, r.clipId]));

// ---- 1) chạy kèm cơ bản
let km = mk(); reset(); const d0 = km.get().deck;
fill(km, 0, 0, 'kaaaaa');
G.kaaaaa = [{ layer: 1, clipId: 'kbbbbb' }, { layer: 2, clipId: 'kccccc' }];
let r = km.runCell(0, 0, d0);
assert.equal(r.reason, null); assert.equal(r.clipId, 'kaaaaa');
assert.deepEqual(r.companions.ran.map(x => [x.index, x.clipId, x.from]), [[1, 'kbbbbb', 'kaaaaa'], [2, 'kccccc', 'kaaaaa']]);
assert.deepEqual(r.companions.skipped, []);
assert.deepEqual(runIdx(km), { 0: 'kaaaaa', 1: 'kbbbbb', 2: 'kccccc' }, 'clip chính + 2 clip kèm đang chạy');
assert.equal(km.runningList().find(x => x.index === 1).col, null, 'clip kèm không thuộc cột nào');
assert.equal(km.runningList().find(x => x.index === 0).col, 0);

// clip kèm chạy từ đầu: tạm dừng cũ bị xoá
km.transportSet(km.get().layers[1].id, { paused: true });
km.runCell(0, 0, d0);
assert.equal((km.tp[km.get().layers[1].id] || {}).paused, undefined, 'chạy kèm lại → lớp kèm chạy từ đầu, không còn tạm dừng');

// chuỗi A→B→C (kèm của kèm)
km = mk(); reset(); fill(km, 0, 0, 'kaaaaa');
G.kaaaaa = [{ layer: 1, clipId: 'kbbbbb' }]; G.kbbbbb = [{ layer: 2, clipId: 'kccccc' }];
r = km.runCell(0, 0, km.get().deck); assert.deepEqual(r.companions.ran.map(x => x.clipId), ['kbbbbb', 'kccccc'], 'kèm của clip kèm cũng chạy');
assert.deepEqual(runIdx(km), { 0: 'kaaaaa', 1: 'kbbbbb', 2: 'kccccc' });

// không ghi đè lớp vừa bấm
km = mk(); reset(); fill(km, 1, 0, 'kaaaaa'); G.kaaaaa = [{ layer: 1, clipId: 'kbbbbb' }, { layer: 0, clipId: 'kccccc' }];
r = km.runCell(1, 0, km.get().deck);
assert.deepEqual(r.companions.skipped.map(x => [x.layer, x.why]), [[1, 'SAMELAYER']]); assert.deepEqual(r.companions.ran.map(x => x.index), [0]);
assert.equal(runIdx(km)[1], 'kaaaaa', 'lớp vừa bấm giữ clip được bấm');

// vòng trong dữ liệu hỏng vẫn dừng
km = mk(); reset(); fill(km, 0, 0, 'kaaaaa'); G.kaaaaa = [{ layer: 1, clipId: 'kbbbbb' }]; G.kbbbbb = [{ layer: 2, clipId: 'kaaaaa' }];
r = km.runCell(0, 0, km.get().deck); assert.deepEqual(r.companions.ran.map(x => x.clipId), ['kbbbbb']); assert.deepEqual(r.companions.skipped.map(x => x.why), ['LOOP']);

// ---- 2) lớp không tồn tại, clip kèm mất, listOf ném lỗi
km = mk(); reset(); fill(km, 0, 0, 'kaaaaa'); assert.equal(km.get().layers.length, 4);
G.kaaaaa = [{ layer: 6, clipId: 'kbbbbb' }, { layer: 1, clipId: 'kzzzzz' }, { layer: 2, clipId: 'kccccc' }];
r = km.runCell(0, 0, km.get().deck);
assert.deepEqual(r.companions.ran.map(x => x.clipId), ['kccccc']);
assert.deepEqual(r.companions.skipped.map(x => x.why).sort(), ['MISSING', 'NOLAYER'], 'lớp 6 chưa có (SMIX mới 4 lớp) / clip kèm không còn → bỏ qua và báo');
assert.equal(r.reason, null, 'clip chính vẫn chạy bình thường');
km = mk({ companionsOf: () => { throw new Error('boom'); } }); fill(km, 0, 0, 'kaaaaa');
assert.doesNotThrow(() => { r = km.runCell(0, 0, km.get().deck); }); assert.equal(r.reason, null); assert.ok(!('companions' in r), 'lỗi đọc clip kèm → chạy như cũ');

// ---- 3) runCol
km = mk(); reset(); const dd = km.get().deck;
fill(km, 0, 2, 'kaaaaa'); fill(km, 1, 2, 'kbbbbb');
G.kaaaaa = [{ layer: 1, clipId: 'kccccc' }, { layer: 2, clipId: 'kddddd' }];    // lớp 1 đã có clip chính của cột → bỏ; lớp 2 chạy
G.kbbbbb = [{ layer: 2, clipId: 'keeeee' }, { layer: 3, clipId: 'kfffff' }];    // lớp 2 đã có clip kèm của ô trước → bỏ; lớp 3 chạy
r = km.runCol(2, dd);
assert.equal(r.reason, null); assert.equal(r.cells.length, 2);
assert.deepEqual(runIdx(km), { 0: 'kaaaaa', 1: 'kbbbbb', 2: 'kddddd', 3: 'kfffff' });
assert.deepEqual(r.companions.ran.map(x => [x.index, x.clipId]), [[2, 'kddddd'], [3, 'kfffff']]);
assert.deepEqual(r.companions.skipped.map(x => x.why).sort(), ['LAYERTAKEN', 'LAYERTAKEN']);
assert.equal(km.curCol, 2);

// ---- 4) không có clip kèm = như cũ
km = mk(); reset(); fill(km, 0, 0, 'kaaaaa'); fill(km, 1, 0, 'kbbbbb');
r = km.runCell(0, 0, km.get().deck); assert.deepEqual(Object.keys(r).sort(), ['clipId', 'index', 'layerId', 'reason'], 'kết quả không có khoá companions');
r = km.runCol(0, km.get().deck); assert.ok(!('companions' in r)); assert.deepEqual(Object.keys(r).sort(), ['cells', 'col', 'reason']);
const old = new Kmix(mem(), { clipHas: id => ids.includes(id) });   // không nối companionsOf (bản cũ)
old.cellSet(old.get().deck, 0, 0, 'kaaaaa'); r = old.runCell(0, 0, old.get().deck); assert.ok(!('companions' in r)); assert.equal(old.runningList().length, 1);
assert.equal(km.runCell(0, 3, km.get().deck).reason, 'EMPTY', 'ô trống vẫn EMPTY'); assert.equal(km.runCell(9, 0, km.get().deck).reason, 'RANGE');

// ---- 5) dừng, autopilot, đồng hồ nhịp
km = mk(); reset(); fill(km, 0, 0, 'kaaaaa'); fill(km, 0, 1, 'kbbbbb'); G.kaaaaa = [{ layer: 1, clipId: 'kccccc' }]; G.kbbbbb = [{ layer: 2, clipId: 'kddddd' }];
km.runCell(0, 0, km.get().deck); assert.equal(Object.keys(runIdx(km)).length, 2);
assert.equal(km.stopLayer(km.get().layers[0].id).reason, null); assert.deepEqual(runIdx(km), { 1: 'kccccc' }, 'dừng lớp chính: clip kèm vẫn chạy (lớp độc lập)');
assert.equal(km.stopAll().stopped, 1); assert.deepEqual(runIdx(km), {});
km.runCell(0, 0, km.get().deck); const st = km.stepClip(km.get().layers[0].id, 'next', km.get().deck);
assert.equal(st.reason, null); assert.equal(st.clipId, 'kbbbbb'); assert.deepEqual(st.companions.ran.map(x => x.clipId), ['kddddd'], 'Autopilot/Kế tiếp: clip mới lên lớp thì clip kèm của nó chạy theo');
const lay = km.get().layers; assert.equal(runIdx(km)[1], 'kccccc', 'clip kèm cũ ở lớp khác (không bị clip kèm mới đụng tới) vẫn chạy');
// đồng hồ nhịp: không bám nhịp → chạy ngay, kết quả có companions; bám nhịp → xếp hàng, tới nhịp mới chạy kèm
let t = 0; const timers = []; const clock = () => createKmixClock({ kmix: km, active: () => true, now: () => t, setTimer: (f, ms) => { timers.push({ f, at: t + ms }); return timers.length; }, clearTimer: () => {} });
km = mk(); reset(); fill(km, 0, 0, 'kaaaaa'); G.kaaaaa = [{ layer: 1, clipId: 'kbbbbb' }];
const clk = clock(); r = clk.runCell(0, 0); assert.equal(r.reason, null); assert.deepEqual(r.companions.ran.map(x => x.clipId), ['kbbbbb'], 'đồng hồ: chạy ngay thì có clip kèm');
km.stopAll(); clk.setQuant('beat'); clk.run(true); r = clk.runCell(0, 0); assert.equal(r.queued, 'beat'); assert.deepEqual(runIdx(km), {}, 'đang chờ nhịp: chưa chạy gì, kể cả clip kèm');
clk.dispose();

// ---- 6) tích hợp Clips thật
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'cc-')); const vid = path.join(tmp, 'a.mp4'), img = path.join(tmp, 'b.png'); fs.writeFileSync(vid, 'x'); fs.writeFileSync(img, 'x');
const cl = new Clips(mem()), TAB = cl.list().tabs[0].id;
cl.clipSet(TAB, 0, { type: 'local', file: vid, name: 'A' }); cl.clipSet(TAB, 1, { type: 'image', file: img, name: 'B' }); cl.clipSet(TAB, 2, { type: 'fx', fxId: 'aurora' });
const cid = i => cl.list().tabs[0].slots[i].id;
assert.deepEqual(cl.clipUpdate(TAB, 0, { companions: [{ layer: 1, clipId: cid(1) }, { layer: 2, clipId: cid(2) }] }).companionsDropped, []);
const real = new Kmix(mem(), { clipHas: id => !!cl.find(id), companionsOf: id => { const f = cl.find(id); return f && f.clip && Array.isArray(f.clip.companions) ? f.clip.companions : []; } });
real.cellSet(real.get().deck, 0, 0, cid(0));
r = real.runCell(0, 0, real.get().deck); assert.deepEqual(r.companions.ran.map(x => [x.index, x.clipId]), [[1, cid(1)], [2, cid(2)]], 'clip kèm đọc từ lưới Bàn LED (hình + nền động)');
const goneId = cid(1); assert.equal(cl.clipClear(TAB, 1).reason, null);
real.stopAll(); r = real.runCell(0, 0, real.get().deck); assert.ok(r.companions.ran.every(x => x.clipId !== goneId) && r.companions.ran.length === 1, 'xoá clip kèm khỏi lưới → không còn chạy');
fs.rmSync(tmp, { recursive: true, force: true });

// ---- main.js + giao diện
const mainSrc = fs.readFileSync(path.join(__dirname, '..', 'main', 'main.js'), 'utf8'), ui = fs.readFileSync(path.join(__dirname, '..', 'renderer', 'kmix.js'), 'utf8');
assert.ok(/new Kmix\(store, \{[^\n]*companionsOf:/.test(mainSrc), 'main.js nối companionsOf cho Kmix');
assert.ok(ui.includes('function compText') && ui.includes('compText(r.companions)'), 'giao diện báo clip chạy kèm (ô + cột)');
console.log('clip-companion-run-test: OK');
