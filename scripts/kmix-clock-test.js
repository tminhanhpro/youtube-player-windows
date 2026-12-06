'use strict';
// GĐ18.7 — đồng hồ nhịp của SMIX (main/kmixclock.js) với ĐỒNG HỒ GIẢ: BPM lưu vào store (chạy/dừng thì không), gõ nhịp, /2 ×2, Về nhịp 1, Dừng hình,
// tự chuyển cột mỗi N nhịp (bỏ cột trống, quay vòng, chỉ khi đang có lớp chạy), bám nhịp (xếp hàng chờ nhịp / ô nhịp, lỗi báo ngay, nhớ bộ clip lúc bấm, Dừng hết huỷ lệnh chờ),
// rời chế độ SMIX thì tự dừng, checkCell/checkCol của Kmix giống hệt runCell/runCol về mã lý do.
const assert = require('assert');
const { Kmix } = require('../main/kmix');
const { createKmixClock } = require('../main/kmixclock');

const mem = () => { const m = {}; return { get: (k, d) => (m[k] === undefined ? d : m[k]), set: (k, v) => { m[k] = JSON.parse(JSON.stringify(v)); }, raw: m }; };
function fake() {
  let t = 1000, id = 0; const timers = new Map();
  const c = {
    now: () => t,
    setTimer: (f, ms) => { const h = ++id; timers.set(h, { f, at: t + ms }); return h; },
    clearTimer: h => timers.delete(h),
    advanceTo(to) {
      for (;;) {
        let best = null; for (const [h, x] of timers) if (x.at <= to && (!best || x.at < best.x.at)) best = { h, x };
        if (!best) break;
        timers.delete(best.h); t = Math.max(t, best.x.at); best.x.f();
      }
      t = Math.max(t, to);
    },
    advance(ms) { c.advanceTo(t + ms); }
  };
  return c;
}
const CLIPS = new Set(['a', 'b', 'c', 'd', 'e', 'f']);
function make(opts) {
  opts = opts || {};
  const store = opts.store || mem(), km = new Kmix(store, { clipHas: id => CLIPS.has(id) }), clock = fake();
  const log = { kmix: 0, beats: [] }; let on = true;
  const clk = createKmixClock({ kmix: km, active: () => on, now: clock.now, setTimer: clock.setTimer, clearTimer: clock.clearTimer, onKmix: () => { log.kmix++; }, onBeat: i => log.beats.push(i) });
  return { store, km, clock, clk, log, setActive: v => { on = v; } };
}
const runLayers = km => km.runningList().map(r => r.index + ':' + r.col + ':' + r.clipId).join(',');

// ---- mặc định + lưu BPM (chạy/dừng không lưu)
let T = make(), { km, clk, clock, store, log } = T;
assert.deepEqual(clk.info(), { running: false, bpm: 120, n: 0, bar: 0, beat: 0, beatsPerBar: 4, quant: 'none', pending: 0, autoEvery: 0 }, 'mặc định: đồng hồ dừng, 120 BPM, bám nhịp tắt, tự chuyển cột tắt');
let r = clk.setBpm(90); assert.equal(r.reason, null); assert.equal(r.bpm, 90); assert.equal(clk.info().bpm, 90); assert.equal(km.get().bpm, 90, 'BPM được lưu');
assert.equal(clk.setBpm('abc').reason, 'INVALID'); assert.equal(clk.setBpm(NaN).reason, 'INVALID'); assert.equal(clk.info().bpm, 90, 'giá trị sai không đổi gì');
assert.equal(clk.setBpm(5).bpm, 30, 'kẹp thấp 30'); assert.equal(clk.setBpm(999).bpm, 300, 'kẹp cao 300'); assert.equal(clk.setBpm('128.46').bpm, 128.5, 'chuỗi số được, làm tròn 0,1');
assert.ok(log.beats.length >= 4 && log.beats.every(i => i.running === false), 'đổi BPM cũng báo cửa sổ (đồng hồ vẫn dừng)');

// ---- /2, ×2 (lưu, kẹp)
clk.setBpm(100); assert.equal(clk.half().bpm, 50); assert.equal(km.get().bpm, 50); assert.equal(clk.double().bpm, 100); assert.equal(km.get().bpm, 100);
clk.setBpm(40); assert.equal(clk.half().bpm, 30, '/2 kẹp 30'); clk.setBpm(200); assert.equal(clk.double().bpm, 300, '×2 kẹp 300'); assert.equal(km.get().bpm, 300);

// ---- Dừng hình / chạy: không lưu trạng thái chạy
T = make(); ({ km, clk, clock, store, log } = T);
assert.equal(clk.run(true).running, true); assert.equal(clk.info().n, 1, 'bấm chạy = nhịp 1 ngay'); clock.advance(1500); assert.equal(clk.info().n, 4, '120 BPM: 500 ms một nhịp');
assert.equal(clk.run(false).running, false); assert.equal(clk.info().n, 0, 'dừng: về 0');
const nBefore = log.beats.length; clock.advance(5000); assert.equal(log.beats.length, nBefore, 'dừng hình: không còn nhịp nào');
assert.ok(!/running|"n"|beat/.test(JSON.stringify(store.raw.kmix)), 'chạy/dừng KHÔNG nằm trong file lưu');
assert.equal(clk.run(false).running, false, 'dừng lần nữa không lỗi');

// ---- Về nhịp 1
T = make(); ({ km, clk, clock, store, log } = T);
clk.run(true); clock.advance(1250); assert.equal(clk.info().n, 3);
clk.resetTo1(); assert.deepEqual([clk.info().n, clk.info().bar, clk.info().beat], [1, 1, 1], 'Về nhịp 1');
clock.advance(500 * 4); assert.deepEqual([clk.info().n, clk.info().bar, clk.info().beat], [5, 2, 1], 'ô nhịp mới đếm tiếp từ nhịp 1');
T = make(); ({ clk } = T); assert.equal(clk.info().running, false); clk.resetTo1(); assert.equal(clk.info().running, true, 'chưa chạy mà bấm Về nhịp 1 thì bắt đầu chạy');

// ---- Gõ nhịp
T = make(); ({ km, clk, clock, store, log } = T);
r = clk.tap(); assert.deepEqual(r, { reason: null, bpm: null }, 'gõ lần 1 chỉ ghi nhận'); assert.equal(clk.info().running, false); assert.equal(km.get().bpm, 120, 'chưa đổi BPM');
clock.advance(500); r = clk.tap(); assert.equal(r.bpm, 120, '2 lần cách 500 ms = 120'); assert.equal(clk.info().running, true, 'gõ lần 2: đồng hồ chạy theo');
clock.advance(400); clk.tap(); clock.advance(400); r = clk.tap(); assert.equal(r.bpm, 150, 'bốn lần gõ gần nhất, các quãng 500/400/400 ms: trung vị 400 ms = 150 BPM'); assert.equal(km.get().bpm, 150, 'BPM gõ được lưu'); assert.equal(clk.info().bpm, 150);
clock.advance(2500); r = clk.tap(); assert.equal(r.bpm, null, 'nghỉ quá 2 giây thì bắt đầu lượt gõ mới'); assert.equal(km.get().bpm, 150, 'giữ BPM cũ'); assert.equal(clk.info().running, true, 'đồng hồ đang chạy thì cứ chạy');

// ---- checkCell / checkCol giống hệt runCell / runCol về mã lý do (và không chạy gì)
T = make(); ({ km, clk, clock, store, log } = T);
const deck = km.get().deck;
km.cellSet(deck, 0, 0, 'a'); km.cellSet(deck, 1, 0, 'b'); km.cellSet(deck, 0, 1, 'c'); km.cellSet(deck, 0, 3, 'd'); km.cellSet(deck, 2, 3, 'e');
const probes = [[0, 0], [1, 0], [3, 0], [0, 2], [0, 6], [-1, 0], [0, -1], [4, 0], [1.5, 0], [0, 99], ['0', 0]];
for (const [L, C] of probes) {
  const k = new Kmix(mem(), { clipHas: id => CLIPS.has(id) }); k.cellSet(k.get().deck, 0, 0, 'a'); k.cellSet(k.get().deck, 1, 0, 'b'); k.cellSet(k.get().deck, 0, 1, 'c');
  const chk = k.checkCell(L, C), run = k.runCell(L, C);
  assert.equal(chk.reason, run.reason, 'ô ' + L + ':' + C + ' cùng mã lý do'); if (!run.reason) assert.deepEqual([chk.layerId, chk.index, chk.clipId], [run.layerId, run.index, run.clipId]);
}
for (const C of [0, 1, 2, 5, 6, -1, 'x']) {
  const k = new Kmix(mem(), { clipHas: id => CLIPS.has(id) }); k.cellSet(k.get().deck, 0, 0, 'a'); k.cellSet(k.get().deck, 1, 0, 'b');
  const chk = k.checkCol(C), run = k.runCol(C); assert.equal(chk.reason, run.reason, 'cột ' + C + ' cùng mã lý do');
}
const k0 = new Kmix(mem(), { clipHas: () => true }); k0.cellSet(k0.get().deck, 0, 0, 'a'); k0.checkCell(0, 0); k0.checkCol(0);
assert.equal(k0.runningList().length, 0, 'check không chạy gì'); assert.equal(k0.curCol, -1);
assert.equal(k0.checkCell(0, 0, 'dZZZZZ').reason, 'NOTFOUND'); assert.equal(k0.checkCol(0, 'dZZZZZ').reason, 'NOTFOUND');

// ---- bấm ô / cột khi chưa bám nhịp: chạy ngay
assert.equal(clk.info().quant, 'none');
r = clk.runCell(0, 0); assert.equal(r.reason, null); assert.ok(!r.queued); assert.equal(runLayers(km), '0:0:a', 'bấm ô = chạy ngay'); assert.equal(log.kmix, 1, 'báo cửa sổ');
assert.equal(clk.runCell(0, 2).reason, 'EMPTY', 'ô trống'); assert.equal(clk.runCell(9, 0).reason, 'RANGE'); assert.equal(clk.runCol(2).reason, 'EMPTY', 'cột trống'); assert.equal(clk.runCol(40).reason, 'RANGE'); assert.equal(log.kmix, 1, 'lỗi không báo');
r = clk.runCol(0); assert.equal(r.reason, null); assert.equal(r.cells.length, 2); assert.equal(runLayers(km), '0:0:a,1:0:b', 'chạy cả cột');

// ---- tự chuyển cột mỗi N nhịp
T = make(); ({ km, clk, clock, store, log } = T);
const dk = km.get().deck; for (const [L, C, id] of [[0, 0, 'a'], [1, 0, 'b'], [0, 1, 'c'], [0, 3, 'd'], [2, 3, 'e']]) km.cellSet(dk, L, C, id);
assert.equal(clk.setAuto(5).reason, 'INVALID'); assert.equal(clk.setAuto('x').reason, 'INVALID'); assert.equal(clk.info().autoEvery, 0, 'số lạ không đổi gì');
assert.equal(clk.setAuto(4).reason, null); assert.equal(clk.info().autoEvery, 4); assert.equal(km.get().autoEvery, 4, 'lưu');
clk.run(true); clock.advance(500 * 10);
assert.equal(runLayers(km), '', 'chưa có lớp nào chạy thì tự chuyển cột KHÔNG tự bật gì');
clk.runCol(0); assert.equal(km.curCol, 0); clk.resetTo1();   // nhịp 1 tính từ lúc này
const kmixN = log.kmix;
clock.advance(500 * 2); assert.equal(clk.info().n, 3); assert.equal(km.curCol, 0, 'chưa tới nhịp bội của 4');
clock.advance(500); assert.equal(clk.info().n, 4); assert.equal(km.curCol, 1, 'qua nhịp bội của 4: sang cột kế'); assert.ok(log.kmix > kmixN, 'báo cửa sổ');
clock.advance(500 * 4); assert.equal(km.curCol, 3, 'bỏ qua cột trống (cột 3 có clip, cột 2 không)'); assert.equal(runLayers(km), '0:3:d,1:0:b,2:3:e', 'ô trống thì lớp giữ nguyên cái đang chạy');
clock.advance(500 * 4); assert.equal(km.curCol, 0, 'quay vòng về cột đầu có clip');
clk.setAuto(0); clock.advance(500 * 20); assert.equal(km.curCol, 0, 'tắt tự chuyển cột thì đứng yên');
clk.setAuto(8); clk.resetTo1(); clock.advance(500 * 6); assert.equal(clk.info().n, 7); assert.equal(km.curCol, 0, 'mỗi 8 nhịp: nhịp 7 chưa tới'); clock.advance(500); assert.equal(clk.info().n, 8); assert.equal(km.curCol, 1, 'nhịp 8 (tính từ Về nhịp 1) thì sang cột kế');
// Dừng hết: không tự bật lại
clk.stopAll(); assert.equal(runLayers(km), ''); clock.advance(500 * 40); assert.equal(runLayers(km), '', 'sau Dừng hết, tự chuyển cột yên lặng cho tới khi người dùng chạy lại');
clk.runCol(3); clock.advance(500 * 8); assert.equal(km.curCol, 0, 'chạy lại cột thì tự chuyển cột tiếp tục');
// Dừng hình: đứng yên
clk.run(false); const col = km.curCol; clock.advance(500 * 40); assert.equal(km.curCol, col, 'Dừng hình: không tự chuyển cột nữa, hình giữ nguyên');

// ---- bám nhịp
T = make(); ({ km, clk, clock, store, log } = T);
const d2 = km.get().deck; for (const [L, C, id] of [[0, 0, 'a'], [1, 0, 'b'], [0, 1, 'c']]) km.cellSet(d2, L, C, id);
assert.equal(clk.setQuant('xx').reason, 'INVALID'); assert.equal(clk.info().quant, 'none');
assert.equal(clk.setQuant('beat').reason, null); assert.equal(km.get().quant, 'beat', 'lưu');
r = clk.runCell(0, 0); assert.ok(!r.queued && runLayers(km) === '0:0:a', 'đồng hồ chưa chạy thì bám nhịp không có tác dụng: chạy ngay'); clk.stopAll();
clk.run(true); clock.advance(200);   // đang giữa nhịp 1 và 2
r = clk.runCell(0, 0); assert.deepEqual(r, { reason: null, queued: 'beat' }); assert.equal(runLayers(km), '', 'chưa chạy: chờ nhịp kế'); assert.equal(clk.info().pending, 1, 'báo có lệnh chờ');
assert.equal(log.beats[log.beats.length - 1].pending, 1, 'cửa sổ được báo ngay');
clock.advance(299); assert.equal(runLayers(km), ''); clock.advance(1); assert.equal(runLayers(km), '0:0:a', 'chạy đúng nhịp kế'); assert.equal(clk.info().pending, 0);
assert.equal(log.beats[log.beats.length - 1].pending, 0, 'báo hết lệnh chờ');
// lỗi báo ngay, không xếp hàng
assert.equal(clk.runCell(0, 4).reason, 'EMPTY'); assert.equal(clk.runCol(5).reason, 'EMPTY'); assert.equal(clk.runCell(0, 77).reason, 'RANGE'); assert.equal(clk.info().pending, 0, 'lỗi không xếp hàng');
// theo ô nhịp: chỉ chạy ở nhịp 1 của ô nhịp kế
clk.stopAll(); clk.setQuant('bar'); clk.resetTo1(); clock.advance(500 * 2 + 100);   // đang ở nhịp 3 của ô nhịp 1
r = clk.runCol(0); assert.deepEqual(r, { reason: null, queued: 'bar' });
clock.advance(400); assert.equal(clk.info().beat, 4); assert.equal(runLayers(km), '', 'nhịp 4 chưa phải đầu ô nhịp');
clock.advance(500); assert.deepEqual([clk.info().bar, clk.info().beat], [2, 1]); assert.equal(runLayers(km), '0:0:a,1:0:b', 'chạy ở nhịp 1 của ô nhịp kế');
assert.equal(km.curCol, 0);
// nhớ bộ clip lúc bấm
clk.stopAll(); clk.setQuant('beat'); km.deckAdd('Bộ phụ'); const deckB = km.get().deck; km.cellSet(deckB, 0, 0, 'f'); km.deckUse(d2);
clock.advance(100); clk.runCell(0, 0); km.deckUse(deckB); clock.advance(500);
assert.equal(runLayers(km), '0:0:a', 'lệnh chờ chạy bộ clip lúc bấm (không phải bộ vừa đổi sang)');
// Dừng hết huỷ lệnh đang chờ
clk.stopAll(); clk.setQuant('beat'); clock.advance(100); clk.runCell(0, 0); assert.equal(clk.info().pending, 1);
clk.stopAll(); assert.equal(clk.info().pending, 0, 'Dừng hết huỷ lệnh chờ'); clock.advance(2000); assert.equal(runLayers(km), '', 'lệnh cũ không bật lại hình');
// U4.2: đổi cấu trúc lớp (xoá/đổi chỗ/nhân bản) -> huỷ lệnh chờ nhịp (nhớ lớp theo số thứ tự, sẽ trỏ nhầm), KHÔNG dừng lớp đang chạy
clk.setQuant('beat'); clock.advance(100); assert.ok(!clk.runCell(0, 0).reason); assert.equal(clk.info().pending, 1);
const beatsBefore = log.beats.length; assert.equal(clk.cancelPending(), true, 'có lệnh bị huỷ'); assert.equal(clk.info().pending, 0); assert.ok(log.beats.length > beatsBefore, 'cửa sổ được báo hết lệnh chờ');
clock.advance(2000); assert.equal(runLayers(km), '', 'lệnh đã huỷ không chạy nữa'); assert.equal(clk.cancelPending(), false, 'không còn gì để huỷ');
km.runCell(0, 0); const live = runLayers(km); assert.ok(live !== ''); assert.equal(clk.cancelPending(), false); assert.equal(runLayers(km), live, 'huỷ lệnh chờ không dừng lớp đang chạy'); clk.stopAll();
// đồng hồ dừng thì lệnh đang chờ chạy luôn
km.deckUse(d2); clock.advance(100); clk.runCell(0, 0); assert.equal(runLayers(km), ''); clk.run(false); assert.equal(runLayers(km), '0:0:a', 'Dừng hình: lệnh đang chờ chạy luôn, không treo mãi'); assert.equal(clk.info().pending, 0);
// đổi kiểu bám nhịp không ảnh hưởng lệnh đã xếp
clk.stopAll(); clk.setQuant('bar'); clk.run(true); clock.advance(100); clk.runCell(0, 0); clk.setQuant('beat'); assert.equal(clk.info().pending, 1); clock.advance(500); assert.equal(runLayers(km), '', 'lệnh theo ô nhịp vẫn chờ ô nhịp');

// ---- rời chế độ SMIX: đồng hồ tự dừng, không chuyển cột, lệnh chờ bị huỷ
T = make(); ({ km, clk, clock, store, log } = T);
const d3 = km.get().deck; for (const [L, C, id] of [[0, 0, 'a'], [0, 1, 'c']]) km.cellSet(d3, L, C, id);
clk.setAuto(4); clk.setQuant('beat'); clk.runCol(0); clk.run(true); clock.advance(100); clk.runCell(0, 1); assert.equal(clk.info().pending, 1);
T.setActive(false); clock.advance(500);
assert.equal(clk.info().running, false, 'không ở SMIX: đồng hồ dừng ở nhịp kế'); assert.equal(clk.info().pending, 0, 'lệnh chờ bị huỷ'); assert.equal(runLayers(km), '0:0:a', 'không chạy gì thêm'); clock.advance(500 * 30); assert.equal(km.curCol, 0, 'không tự chuyển cột');
T.setActive(true); assert.equal(clk.info().running, false, 'vào lại SMIX: đồng hồ vẫn dừng, người dùng tự bật'); assert.equal(clk.info().quant, 'beat'); assert.equal(clk.info().autoEvery, 4, 'cài đặt vẫn còn');

// ---- mở lại app: BPM/tự chuyển cột/bám nhịp còn, đồng hồ dừng
const keep = mem(); T = make({ store: keep }); T.clk.setBpm(140); T.clk.setAuto(8); T.clk.setQuant('bar'); T.clk.run(true); T.clk.dispose();
const T2 = make({ store: keep });
assert.deepEqual(T2.clk.info(), { running: false, bpm: 140, n: 0, bar: 0, beat: 0, beatsPerBar: 4, quant: 'bar', pending: 0, autoEvery: 8 }, 'mở lại: giữ cài đặt, đồng hồ dừng');

// ---- callback hỏng không làm đứng đồng hồ
{
  const km2 = new Kmix(mem(), { clipHas: () => true }), c2 = fake(); km2.cellSet(km2.get().deck, 0, 0, 'a');
  const k2 = createKmixClock({ kmix: km2, now: c2.now, setTimer: c2.setTimer, clearTimer: c2.clearTimer, onKmix: () => { throw new Error('x'); }, onBeat: () => { throw new Error('y'); } });
  assert.doesNotThrow(() => { k2.runCell(0, 0); k2.run(true); c2.advance(2000); k2.setBpm(100); k2.tap(); k2.stopAll(); k2.dispose(); });
  assert.throws(() => createKmixClock({}), /kmix/);
}

console.log('18.7 đồng hồ nhịp SMIX (BPM lưu, chạy/dừng không lưu, gõ nhịp, /2 ×2, Về nhịp 1, Dừng hình, tự chuyển cột mỗi N nhịp, bám nhịp theo nhịp/ô nhịp, lỗi báo ngay, Dừng hết huỷ lệnh chờ, rời SMIX tự dừng): đạt');
