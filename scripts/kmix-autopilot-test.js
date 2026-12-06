'use strict';
// U4.7 (node) — Autopilot RIÊNG TỪNG LỚP của SMIX (main/kmix.js + main/kmixclock.js), đồng hồ giả:
//  - dữ liệu: lớp có `auto:{dir,every}` hoặc không có (R2); dữ liệu lạ -> bỏ; patch sai -> INVALID và KHÔNG đổi gì; lớp khoá -> LOCKED; nhân bản mang theo;
//  - autoStep: kế/trước (quay vòng) / ngẫu nhiên (không bao giờ trùng clip đang chạy); không chạy khi: tắt, lớp chưa chạy clip, đang tạm dừng, hàng chỉ có 1 clip;
//  - theo NHỊP: mỗi N nhịp (kể cả lỡ nhịp), nhiều lớp độc lập, chỉ lớp đang chạy; không đụng «Tự chuyển cột»; cùng nhịp mà cột vừa đổi clip của lớp thì bỏ qua lớp đó;
//  - «khi clip hết» (every = 0): chỉ khi báo ended ĐÚNG clip đang chạy; báo cũ/clip khác bị bỏ; đang tạm dừng thì không chuyển;
//  - rời SMIX thì đồng hồ dừng nên Autopilot theo nhịp dừng; mã nguồn: IPC dùng chung kmixLayerSet, giao diện có hàng chọn Autopilot.
const assert = require('assert'), fs = require('fs'), path = require('path');
const K = require('../main/kmix');
const { Kmix } = K;
const { createKmixClock } = require('../main/kmixclock');
const read = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');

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
const CLIPS = new Set(['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h']);
function make(rng) {
  const store = mem(), km = new Kmix(store, { clipHas: id => CLIPS.has(id), rng }), clock = fake();
  let on = true; const log = { kmix: 0 };
  const clk = createKmixClock({ kmix: km, active: () => on, now: clock.now, setTimer: clock.setTimer, clearTimer: clock.clearTimer, onKmix: () => { log.kmix++; }, onBeat: () => {} });
  return { store, km, clock, clk, log, setActive: v => { on = v; } };
}
const clipAt = (km, L) => { const r = km.runningList().find(x => x.index === L); return r ? r.clipId : null; };
const lid = (km, L) => km.get().layers[L].id;
// hàng lớp 0: cột 0..3 = a b c d ; lớp 1: cột 0..1 = e f ; lớp 2: chỉ cột 0 = g (một clip)
function fill(km) {
  for (const [L, C, c] of [[0, 0, 'a'], [0, 1, 'b'], [0, 2, 'c'], [0, 3, 'd'], [1, 0, 'e'], [1, 1, 'f'], [2, 0, 'g']]) assert.equal(km.cellSet(null, L, C, c).reason, null);
}

// ---------------------------------------------------------------- dữ liệu
{
  const { km } = make(), L0 = lid(km, 0);
  assert.ok(!('auto' in km.get().layers[0]), 'lớp mới KHÔNG có trường auto (R2: tắt như cũ)');
  assert.deepEqual(km.layerSet(L0, { auto: { dir: 'next', every: 4 } }).layer.auto, { dir: 'next', every: 4 });
  assert.deepEqual(km.get().layers[0].auto, { dir: 'next', every: 4 }, 'đã lưu');
  // đổi riêng một trường: giữ trường kia
  assert.deepEqual(km.layerSet(L0, { auto: { every: 8 } }).layer.auto, { dir: 'next', every: 8 });
  assert.deepEqual(km.layerSet(L0, { auto: { dir: 'random' } }).layer.auto, { dir: 'random', every: 8 });
  assert.deepEqual(km.layerSet(L0, { auto: { dir: 'prev', every: 0 } }).layer.auto, { dir: 'prev', every: 0 }, 'every 0 = khi clip hết');
  // tắt
  assert.equal(km.layerSet(L0, { auto: null }).reason, null); assert.ok(!('auto' in km.get().layers[0]), 'tắt -> gỡ khoá khỏi dữ liệu');
  assert.equal(km.layerSet(L0, { auto: { dir: 'next' } }).layer.auto.every, 0, 'bật không nói every -> khi clip hết');
  assert.equal(km.layerSet(L0, { auto: 'off' }).reason, null); assert.ok(!('auto' in km.get().layers[0]), "'off' cũng là tắt");
  // sai: INVALID và không đổi gì
  km.layerSet(L0, { auto: { dir: 'next', every: 4 } });
  for (const bad of [{ dir: 'sideways' }, { dir: 'next', every: 3 }, { dir: 'next', every: -1 }, { dir: 'next', every: 'x' }, { every: 2, dir: 5 }, 'on', 7, [], true]) {
    assert.equal(km.layerSet(L0, { auto: bad }).reason, 'INVALID', 'auto lạ: ' + JSON.stringify(bad));
    assert.deepEqual(km.get().layers[0].auto, { dir: 'next', every: 4 }, 'giá trị sai không đổi gì');
  }
  // chưa bật mà chỉ gửi every -> thiếu dir -> INVALID
  km.layerSet(L0, { auto: null }); assert.equal(km.layerSet(L0, { auto: { every: 4 } }).reason, 'INVALID'); assert.ok(!('auto' in km.get().layers[0]));
  // khoá lớp
  km.layerSet(L0, { auto: { dir: 'next', every: 2 } }); km.layerLock(L0, true);
  assert.equal(km.layerSet(L0, { auto: null }).reason, 'LOCKED', 'lớp khoá không đổi Autopilot'); assert.ok(km.get().layers[0].auto);
  km.layerLock(L0, false);
  // nhân bản mang theo, không dùng chung đối tượng
  const d = km.layerDuplicate(L0); assert.equal(d.reason, null);
  const ls = km.get().layers; assert.deepEqual(ls[1].auto, { dir: 'next', every: 2 });
  km.layerSet(ls[1].id, { auto: { every: 16 } }); assert.equal(km.get().layers[0].auto.every, 2, 'bản sao đổi không làm lớp gốc đổi');
  // dữ liệu lạ khi đọc
  const raw = km.get(); raw.layers[0].auto = { dir: 'zzz', every: 4 }; raw.layers[1].auto = { dir: 'random', every: 7 };
  const san = K.sanitize(raw); assert.ok(!('auto' in san.layers[0]), 'dir lạ -> bỏ'); assert.deepEqual(san.layers[1].auto, { dir: 'random', every: 0 }, 'every lạ -> khi clip hết');
  assert.deepEqual(K.normLayerAuto({ dir: 'prev', every: '8' }), { dir: 'prev', every: 8 }); assert.equal(K.normLayerAuto(null), null); assert.equal(K.normLayerAuto([]), null);
  // dự án cũ không có trường vẫn mở
  assert.ok(K.sanitize({ layers: [{ id: 'lAAAAAA', name: 'x' }] }).layers.every(l => !('auto' in l)));
}

// ---------------------------------------------------------------- autoStep: kế / trước / ngẫu nhiên
{
  const { km } = make(() => 0), L0 = lid(km, 0), L1 = lid(km, 1), L2 = lid(km, 2); fill(km);
  assert.equal(km.autoStep(L0).reason, 'OFF', 'chưa bật Autopilot');
  km.layerSet(L0, { auto: { dir: 'next', every: 4 } });
  assert.equal(km.autoStep(L0).reason, 'NOTRUNNING', 'lớp chưa chạy clip -> không tự bật lên');
  assert.equal(km.autoStep('lNOPE0000').reason, 'NOTFOUND');
  km.runCell(0, 0);
  const seq = []; for (let i = 0; i < 5; i++) { assert.equal(km.autoStep(L0).reason, null); seq.push(clipAt(km, 0)); }
  assert.deepEqual(seq, ['b', 'c', 'd', 'a', 'b'], '▶▶ chạy clip kế, quay vòng');
  km.layerSet(L0, { auto: { dir: 'prev', every: 4 } });
  const back = []; for (let i = 0; i < 3; i++) { km.autoStep(L0); back.push(clipAt(km, 0)); }
  assert.deepEqual(back, ['a', 'd', 'c'], '◀◀ chạy clip trước, quay vòng');
  // bỏ qua cột trống: hàng lớp 1 chỉ có cột 0 và 1
  km.layerSet(L1, { auto: { dir: 'next', every: 1 } }); km.runCell(1, 1); km.autoStep(L1); assert.equal(clipAt(km, 1), 'e');
  // hàng chỉ 1 clip -> không có gì để chuyển
  km.layerSet(L2, { auto: { dir: 'random', every: 1 } }); km.runCell(2, 0); assert.equal(km.autoStep(L2).reason, 'SINGLE'); assert.equal(clipAt(km, 2), 'g');
  // tạm dừng -> không chuyển
  km.transportSet(L0, { paused: true }); const before = clipAt(km, 0);
  assert.equal(km.autoStep(L0).reason, 'PAUSED'); assert.equal(clipAt(km, 0), before, 'lớp tạm dừng thì giữ nguyên');
  km.transportSet(L0, { paused: false }); assert.equal(km.autoStep(L0).reason, null);
  // lớp khoá vẫn chuyển được (khoá chỉ chặn SỬA, không chặn phát — như chạy ô)
  km.layerLock(L0, true); assert.equal(km.autoStep(L0).reason, null, 'lớp khoá vẫn tự chạy clip'); km.layerLock(L0, false);
  // chạy clip mới thì tạm dừng/lặp cũ bị xoá (như runCell)
}
{
  // ngẫu nhiên: không bao giờ trùng clip đang chạy, rơi vào đúng phần tử theo số ngẫu nhiên
  const seq = [0, 0.999999, 0.5, 0.34, 0.67, 1, NaN, 0.1]; let i = 0;
  const { km } = make(() => seq[i++ % seq.length]), L0 = lid(km, 0); fill(km);
  km.layerSet(L0, { auto: { dir: 'random', every: 1 } }); km.runCell(0, 1);   // đang ở b; bể còn a c d
  assert.equal(km.autoStep(L0).reason, null); assert.equal(clipAt(km, 0), 'a', 'rng 0 -> phần tử đầu của bể (a c d)');
  km.autoStep(L0); assert.equal(clipAt(km, 0), 'd', 'rng ~1 -> phần tử cuối (b c d -> d)');
  km.autoStep(L0); assert.equal(clipAt(km, 0), 'b', 'rng 0,5 trên (a b c) -> b... (bể a b c)');
  for (let k = 0; k < 60; k++) { const was = clipAt(km, 0); assert.equal(km.autoStep(L0).reason, null); assert.notEqual(clipAt(km, 0), was, 'ngẫu nhiên không trùng clip đang chạy'); }
  // rng trả số lạ (1, NaN, âm) vẫn trong bể
  const w = make(() => 7), L = lid(w.km, 0); fill(w.km); w.km.layerSet(L, { auto: { dir: 'random', every: 1 } }); w.km.runCell(0, 0);
  assert.equal(w.km.autoStep(L).reason, null); assert.ok(['b', 'c', 'd'].includes(clipAt(w.km, 0)), 'rng > 1 bị kẹp');
}

// ---------------------------------------------------------------- theo NHỊP (đồng hồ giả)
{
  const T = make(), { km, clk, clock } = T, L0 = lid(km, 0), L1 = lid(km, 1); fill(km);
  km.layerSet(L0, { auto: { dir: 'next', every: 2 } }); km.layerSet(L1, { auto: { dir: 'next', every: 4 } });
  clk.setBpm(120);   // 1 nhịp = 500 ms
  km.runCell(0, 0); km.runCell(1, 0);
  clk.run(true);   // nhịp 1 ngay lúc bấm
  assert.deepEqual([clipAt(km, 0), clipAt(km, 1)], ['a', 'e'], 'nhịp 1: chưa chuyển');
  clock.advance(500);   // nhịp 2 -> lớp 0 (mỗi 2)
  assert.deepEqual([clipAt(km, 0), clipAt(km, 1)], ['b', 'e'], 'nhịp 2: chỉ lớp mỗi-2 chuyển');
  clock.advance(500);   // 3
  assert.deepEqual([clipAt(km, 0), clipAt(km, 1)], ['b', 'e']);
  clock.advance(500);   // 4 -> cả hai
  assert.deepEqual([clipAt(km, 0), clipAt(km, 1)], ['c', 'f'], 'nhịp 4: cả hai lớp chuyển độc lập');
  const kmixBefore = T.log.kmix;
  clock.advance(1000);  // 5,6 -> lớp 0
  assert.equal(clipAt(km, 0), 'd'); assert.ok(T.log.kmix > kmixBefore, 'có đổi clip thì báo cửa sổ');
  // tạm dừng một lớp -> lớp đó đứng, lớp kia vẫn chuyển
  km.transportSet(L0, { paused: true }); const was = clipAt(km, 0);
  clock.advance(2000); assert.equal(clipAt(km, 0), was, 'lớp tạm dừng không bị Autopilot đổi clip');
  // lớp dừng hẳn thì Autopilot KHÔNG tự bật lại
  km.stopLayer(L1); clock.advance(4000); assert.equal(clipAt(km, 1), null, 'lớp đã dừng vẫn dừng');
  // chạy tiếp: 1000 ms = 2 nhịp = đúng một bội của 2 -> chuyển đúng một lần
  km.transportSet(L0, { paused: false }); km.runCell(0, 0);
  clock.advance(1000);
  assert.equal(clipAt(km, 0), 'b', 'hai nhịp trôi qua -> chuyển đúng một lần (a -> b)');
  // Dừng hết: yên lặng
  clk.stopAll(); clock.advance(4000); assert.equal(clipAt(km, 0), null);
  clk.run(false);
}
{
  // đồng hồ dừng -> Autopilot theo nhịp không chạy
  const { km, clk, clock } = make(), L0 = lid(km, 0); fill(km);
  km.layerSet(L0, { auto: { dir: 'next', every: 1 } }); km.runCell(0, 0); clock.advance(5000); assert.equal(clipAt(km, 0), 'a', 'đồng hồ chưa chạy thì không tự chuyển');
  clk.run(true); clock.advance(500); assert.equal(clipAt(km, 0), 'c', 'chạy: nhịp 1 (a->b) rồi nhịp 2 (b->c)');
  clk.run(false); clock.advance(5000); assert.equal(clipAt(km, 0), 'c', 'dừng hình thì giữ nguyên');
}
{
  // rời SMIX: đồng hồ tự dừng ở nhịp kế -> Autopilot theo nhịp dừng
  const { km, clk, clock, setActive } = make(), L0 = lid(km, 0); fill(km);
  km.layerSet(L0, { auto: { dir: 'next', every: 1 } }); km.runCell(0, 0); clk.run(true);
  setActive(false); clock.advance(500); const a = clipAt(km, 0); clock.advance(5000);
  assert.equal(clipAt(km, 0), a, 'rời SMIX: không chuyển nữa'); assert.equal(clk.info().running, false);
}
{
  // KHÔNG đụng «Tự chuyển cột»: cột vẫn tự chuyển như cũ khi lớp không có Autopilot
  const { km, clk, clock } = make(); fill(km);
  clk.setAuto(4); km.runCol(0); clk.run(true); clock.advance(1500);   // nhịp 4 = 1500ms sau nhịp 1
  assert.equal(km.get().autoEvery, 4); assert.equal(clipAt(km, 0), 'b', 'Tự chuyển cột vẫn chạy như cũ (cột 1)');
}
{
  // cùng nhịp mà «Tự chuyển cột» vừa đổi clip của lớp -> lớp đó bỏ qua Autopilot nhịp này (không chuyển hai lần)
  const { km, clk, clock } = make(), L0 = lid(km, 0), L1 = lid(km, 1); fill(km);
  clk.setAuto(4); km.layerSet(L0, { auto: { dir: 'next', every: 4 } });
  km.runCol(0);   // a (lớp 0), e (lớp 1)
  clk.run(true); clock.advance(1500);   // nhịp 4: nextCol -> cột 1 (b, f); Autopilot lớp 0 cũng tới hạn nhưng bị bỏ qua
  assert.deepEqual([clipAt(km, 0), clipAt(km, 1)], ['b', 'f'], 'chỉ một lần chuyển (do cột), không phải hai');
  clock.advance(2000);   // nhịp 8: cột -> cột 2 (c), lớp 1 chỉ có 2 clip nên giữ f; lớp 0 bỏ qua nhịp này
  assert.equal(clipAt(km, 0), 'c');
}

// ---------------------------------------------------------------- «khi clip hết» (every = 0)
{
  const { km } = make(() => 0), L0 = lid(km, 0), L1 = lid(km, 1); fill(km);
  km.layerSet(L0, { auto: { dir: 'next', every: 0 } }); km.layerSet(L1, { auto: { dir: 'next', every: 4 } });
  km.runCell(0, 0); km.runCell(1, 0);
  assert.deepEqual(km.autoEnded([{ id: L0, t: 3, d: 3, state: 'play', clip: 'a' }]), [], 'chưa hết thì thôi');
  assert.deepEqual(km.autoEnded([{ id: L0, t: 3, d: 3, state: 'ended' }]), [], 'báo thiếu clip -> bỏ (tránh chuyển nhầm vì báo cũ)');
  assert.deepEqual(km.autoEnded([{ id: L0, t: 3, d: 3, state: 'ended', clip: 'zzz' }]), [], 'báo của clip khác (đã đổi) -> bỏ');
  assert.deepEqual(km.autoEnded([{ id: L1, t: 3, d: 3, state: 'ended', clip: 'e' }]), [], 'lớp Autopilot theo nhịp: hết clip không làm gì');
  assert.equal(clipAt(km, 0), 'a');
  assert.deepEqual(km.autoEnded([{ id: L0, t: 3, d: 3, state: 'ended', clip: 'a' }]), [L0], 'hết đúng clip đang chạy -> chuyển');
  assert.equal(clipAt(km, 0), 'b');
  // báo lặp lại cho clip cũ (sau khi đã chuyển) không chuyển thêm
  assert.deepEqual(km.autoEnded([{ id: L0, t: 3, d: 3, state: 'ended', clip: 'a' }]), [], 'báo trễ của clip cũ bị bỏ'); assert.equal(clipAt(km, 0), 'b');
  // tạm dừng thì không chuyển
  km.transportSet(L0, { paused: true }); assert.deepEqual(km.autoEnded([{ id: L0, t: 3, d: 3, state: 'ended', clip: 'b' }]), []); assert.equal(clipAt(km, 0), 'b');
  km.transportSet(L0, { paused: false });
  // thành công thì «Xoá lớp» (emptyMode clear) không dừng lớp nữa vì clip đã đổi
  km.setEmptyMode('clear'); const rows = [{ id: L0, t: 3, d: 3, state: 'ended', clip: 'b' }];
  assert.deepEqual(km.autoEnded(rows), [L0]); assert.deepEqual(km.endedLayers(rows), [], 'Autopilot đã chuyển sang clip khác -> không bị Xoá lớp'); assert.equal(clipAt(km, 0), 'c');
  // hàng chỉ có 1 clip + Xoá lớp: Autopilot không làm gì, Xoá lớp vẫn dừng lớp như U4.5
  const L2 = lid(km, 2); km.layerSet(L2, { auto: { dir: 'next', every: 0 } }); km.runCell(2, 0);
  const r2 = [{ id: L2, t: 3, d: 3, state: 'ended', clip: 'g' }];
  assert.deepEqual(km.autoEnded(r2), []); assert.deepEqual(km.endedLayers(r2), [L2], 'hàng 1 clip: giữ hành vi U4.5');
  assert.deepEqual(km.autoEnded(null), []); assert.deepEqual(km.autoEnded('x'), []);
}

// ---------------------------------------------------------------- mã nguồn: nối main / giao diện
{
  const main = read('main/main.js'), ui = read('renderer/kmix.js'), html = read('renderer/kmix.html'), clock = read('main/kmixclock.js');
  assert.ok(/kmix\.autoEnded\(rows\)/.test(main), 'main: báo ended đi qua Autopilot');
  assert.ok(main.indexOf('kmix.autoEnded(rows)') < main.indexOf('kmix.endedLayers(rows)'), 'Autopilot chạy TRƯỚC «Xoá lớp»');
  assert.ok(/kmixLayerSet:\s*\(id, patch\)/.test(main), 'đổi Autopilot đi chung kênh kmixLayerSet (chỉ cửa sổ chủ gọi được, không có đường từ điện thoại)');
  assert.ok(!/auto/.test(read('main/server.js').split('kmix')[1] || ''), 'điện thoại/remote không có đường tới Autopilot');
  assert.ok(/autoBeatLayers/.test(clock) && /autoStep/.test(clock), 'đồng hồ nhịp gọi Autopilot');
  assert.ok(/class="l5"|'l5'/.test(ui) && /async function setAuto/.test(ui) && /\.l5/.test(html), 'giao diện: hàng chọn Autopilot trên mỗi lớp');
  for (const w of ['Khi clip hết', 'Mỗi 4 nhịp', 'Ngẫu nhiên']) assert.ok(ui.includes(w), 'nhãn: ' + w);
}
console.log('kmix-autopilot-test: OK');
