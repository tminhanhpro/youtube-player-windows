'use strict';
// GĐ18.9 (node) — TEST TỔNG SMIX: chạy cả chuỗi 18.1 → 18.8 với dữ liệu thật (Kmix + đồng hồ nhịp + kế hoạch vẽ + bộ lọc FPS), đồng hồ giả, không cần Electron/mạng.
// Một buổi diễn giả lập: dựng ma trận → chạy cột → chỉnh lớp (độ mờ, trộn, A/B, vùng) → bật nhịp, tự chuyển cột, bám nhịp → quá tải/FPS → Dừng hết → mở lại app (lưu đúng, không lưu phần đang chạy).
const assert = require('assert');
const K = require('../main/kmix');
const { createKmixClock } = require('../main/kmixclock');
const { createKmixFps } = require('../main/kmixfps');
const { Kmix } = K;

const mem = () => { const m = {}; return { get: (k, d) => (m[k] === undefined ? d : JSON.parse(JSON.stringify(m[k]))), set: (k, v) => { m[k] = JSON.parse(JSON.stringify(v)); }, raw: m }; };
function fake() {
  let t = 1000, id = 0; const timers = new Map();
  const c = {
    now: () => t, setTimer: (f, ms) => { const h = ++id; timers.set(h, { f, at: t + ms }); return h; }, clearTimer: h => timers.delete(h),
    advanceTo(to) { for (;;) { let b = null; for (const [h, x] of timers) if (x.at <= to && (!b || x.at < b.x.at)) b = { h, x }; if (!b) break; timers.delete(b.h); t = Math.max(t, b.x.at); b.x.f(); } t = Math.max(t, to); },
    advance(ms) { c.advanceTo(t + ms); }
  };
  return c;
}
const CL = {};
for (let i = 1; i <= 8; i++) CL['v' + i] = { id: 'v' + i, kind: 'video', url: 'http://127.0.0.1/v' + i };
CL.i1 = { id: 'i1', kind: 'image', url: 'http://127.0.0.1/i1' }; CL.t1 = { id: 't1', kind: 'tpl', url: '', tpl: { scenes: [{}] } };
function boot(store) {
  store = store || mem(); const km = new Kmix(store, { clipHas: id => id in CL }), clock = fake(); let active = true; const beats = []; let pushes = 0;
  const clk = createKmixClock({ kmix: km, active: () => active, now: clock.now, setTimer: clock.setTimer, clearTimer: clock.clearTimer, onKmix: () => { pushes++; }, onBeat: i => beats.push(i) });
  return { store, km, clk, clock, beats, setActive: v => { active = v; }, pushes: () => pushes, plan: act => km.plan(id => CL[id] || null, act === undefined ? active : act) };
}

// 1) Mặc định: 4 lớp × 6 cột, đồng hồ dừng, chưa có gì chạy
let T = boot(), { km, clk, clock } = T;
let s = km.get(); const deck = s.deck, ids = s.layers.map(l => l.id);
assert.equal(s.layers.length, K.DEFAULT_LAYERS); assert.equal(s.layers.length, 4); assert.equal(K.COLS, 6); assert.equal(s.decks[0].cols.length, 6, 'mặc định 4 lớp × 6 cột');
assert.equal(K.MAX_LAYERS, 8); assert.equal(K.MAX_DECKS, 6); assert.equal(K.MAX_VIDEOS_DEF, 6); assert.deepEqual([...K.BLENDS], ['normal', 'add', 'multiply', 'screen', 'lighten', 'overlay', 'difference', 'color-dodge']); assert.deepEqual([...K.BUSES], ['T', 'A', 'B']); assert.deepEqual([...K.AUTO_EVERY], [0, 4, 8, 16]);
assert.deepEqual([K.BPM_MIN, K.BPM_MAX, K.BPM_DEF], [30, 300, 120]);
assert.equal(clk.info().running, false); assert.deepEqual(T.plan().layers.map(l => l.state), ['empty', 'empty', 'empty', 'empty']);

// 2) Dựng ma trận: cột 0 = nền + tpl, cột 1 = 4 video, cột 2 = chỉ lớp 0 và 2 (cột 3 để trống hẳn)
const put = (L, C, id) => assert.equal(km.cellSet(deck, L, C, id).reason, null, 'gán ô ' + L + ':' + C);
put(0, 0, 'v1'); put(1, 0, 'i1'); put(2, 0, 't1');
put(0, 1, 'v2'); put(1, 1, 'v3'); put(2, 1, 'v4'); put(3, 1, 'v5');
put(0, 2, 'v6'); put(2, 2, 'v7');
assert.equal(km.cellSet(deck, 0, 4, 'khong-co').reason, 'NOCLIP', 'clip không có trong lưới thì từ chối');
assert.deepEqual(km.usedCols(deck), [0, 1, 2], 'cột có clip: 0,1,2 (cột trống không tính)');

// 3) Chạy cột: lớp trống giữ nguyên clip đang chạy
assert.equal(clk.runCol(0).reason, null);
let p = T.plan(); assert.deepEqual(p.layers.map(l => l.state), ['play', 'play', 'play', 'empty']); assert.equal(p.playing, 3);
assert.equal(clk.runCol(2).reason, null); p = T.plan();
assert.deepEqual(p.layers.map(l => l.clip && l.clip.id), ['v6', 'i1', 'v7', null], 'cột 2: lớp 0 và 2 đổi clip, lớp 1 giữ nguyên hình tĩnh');
assert.equal(clk.runCol(3).reason, 'EMPTY', 'cột chưa có clip: báo rõ, không đổi gì'); assert.deepEqual(T.plan().layers.map(l => l.clip && l.clip.id), ['v6', 'i1', 'v7', null]);
assert.equal(clk.runCell(3, 5).reason, 'EMPTY', 'ô trống không chạy');

// 4) Chỉnh lớp: độ mờ, blend, ẩn/riêng (không ảnh hưởng clip), tắt lớp
clk.runCol(1);   // 4 video
assert.equal(km.layerSet(ids[1], { alpha: 0.4, blend: 'add' }).reason, null); assert.equal(km.layerSet(ids[1], { blend: 'lạ' }).reason, 'INVALID', 'blend lạ bị từ chối');
p = T.plan(); assert.equal(p.layers[1].opacity, 0.4); assert.equal(p.layers[1].blend, 'add'); assert.equal(p.playing, 4);
km.layerSet(ids[3], { hidden: true }); p = T.plan(); assert.equal(p.layers[3].state, 'pause', 'lớp ẩn thì tạm dừng, giữ clip'); assert.equal(p.layers[3].clip.id, 'v5'); assert.equal(p.playing, 3);
km.layerSet(ids[3], { hidden: false }); km.layerSet(ids[2], { solo: true }); p = T.plan();
assert.deepEqual(p.layers.map(l => l.state), ['pause', 'pause', 'play', 'pause'], 'Riêng: chỉ lớp này chạy, các lớp khác tạm dừng'); km.layerSet(ids[2], { solo: false });

// 5) Thanh A/B + bus
km.layerSet(ids[1], { alpha: 1, blend: 'normal' }); km.layerSet(ids[0], { bus: 'A', alpha: 0.8 }); km.layerSet(ids[3], { bus: 'B' });
km.setAb(0.25); p = T.plan(); assert.deepEqual([p.layers[0].opacity, p.layers[3].opacity, p.layers[1].opacity], [0.6, 0.25, 1], 'A: 0,8 × 0,75 = 0,6 · B: 0,25 · T: không đổi');
km.setAb(1); p = T.plan(); assert.deepEqual([p.layers[0].state, p.layers[3].state], ['pause', 'play'], 'kéo hết sang B: lớp A tạm dừng nhả giải mã');
km.setAb(0.5); km.layerSet(ids[0], { bus: 'T', alpha: 1 }); km.layerSet(ids[3], { bus: 'T' });

// 6) Gán lớp → vùng LED (đa cánh)
km.layerSet(ids[0], { zoneId: 'canhTrai' }); km.layerSet(ids[1], { zoneId: 'canhPhai' }); km.layerSet(ids[2], { zoneId: 'nen' });
p = T.plan(); assert.deepEqual(p.layers.slice(0, 3).map(l => l.clip.zoneId), ['canhTrai', 'canhPhai', 'nen'], 'mỗi lớp một vùng = nhiều cánh'); assert.ok(!('zoneId' in p.layers[3].clip), 'lớp không gán vùng thì chiếu toàn khung');
assert.equal(km.layerSet(ids[0], { zoneId: '../x' }).reason, 'INVALID', 'mã vùng sai bị từ chối');

// 7) Trần video: 6 video cùng lúc; lớp thấp được giữ chỗ trước
{ const U = boot(); const k2 = U.km, d2 = k2.get().deck, i2 = k2.get().layers.map(l => l.id);
  for (let i = 0; i < 4; i++) k2.layerAdd(); const L8 = k2.get().layers; assert.equal(L8.length, 8); assert.equal(k2.layerAdd().reason, 'MAX', 'tối đa 8 lớp');
  for (let i = 0; i < 8; i++) k2.cellSet(d2, i, 0, 'v' + (i + 1)); U.clk.runCol(0);
  const q = U.plan(); assert.equal(q.playing, 6, 'chỉ 6 video chạy cùng lúc'); assert.equal(q.skipped.length, 2, 'báo 2 lớp vượt trần');
  assert.deepEqual(q.layers.slice(0, 6).map(l => l.state), Array(6).fill('play'), 'lớp thấp chạy trước'); assert.ok(q.layers.slice(6).every(l => l.state !== 'play'), 'lớp cao vượt trần không chạy');
  k2.setMaxVideos(8); assert.equal(U.plan().playing, 8, 'đổi maxVideos thì trần đổi'); }

// 8) Rời SMIX: plan không còn lớp nào hiện, trạng thái giữ nguyên
p = T.plan(false); assert.equal(p.active, false); assert.equal(p.playing, 0); assert.ok(p.layers.every(l => l.state !== 'play'), 'rời SMIX thì dọn khỏi màn LED');
assert.equal(km.runningList().length, 4, 'nhưng SMIX vẫn nhớ đang chạy gì'); assert.equal(T.plan(true).playing > 0, true, 'quay lại thì vẽ lại như cũ');

// 9) Nhịp: BPM, gõ nhịp, /2 ×2, tự chuyển cột, bám nhịp, Dừng hết huỷ lệnh chờ
assert.equal(clk.setBpm(128).reason, null); assert.equal(clk.info().bpm, 128); assert.equal(clk.setBpm('abc').reason, 'INVALID'); assert.equal(clk.setBpm(9999).bpm, 300, 'BPM kẹp về 300'); assert.equal(clk.setBpm(120).bpm, 120);
clk.half(); assert.equal(clk.info().bpm, 60); clk.double(); clk.double(); assert.equal(clk.info().bpm, 240); clk.setBpm(120);
{ const t0 = clock.now(); clk.tap(); clock.advance(500); clk.tap(); clock.advance(500); clk.tap(); assert.equal(clk.info().bpm, 120, 'gõ cách 500 ms = 120 BPM'); assert.ok(clock.now() >= t0); }
clk.setBpm(120); clk.stopAll(); assert.equal(km.runningList().length, 0, 'Dừng hết');
assert.equal(clk.setAuto(4).reason, null); assert.equal(clk.setAuto(5).reason, 'INVALID'); assert.equal(clk.info().autoEvery, 4);
clk.runCol(0); clk.run(true); assert.equal(clk.info().running, true);
const cols = () => [...new Set(km.runningList().map(r => r.col))].join(',');
const col0 = cols(); clock.advance(8 * 500 + 10);   // 8 nhịp ở 120 BPM
assert.notEqual(cols(), col0, 'đủ 4 nhịp thì tự chạy cột kế tiếp'); assert.ok(T.pushes() > 0, 'chuyển cột thì báo cửa sổ SMIX');
const seen = new Set(); for (let i = 0; i < 12; i++) { clock.advance(2000); seen.add(cols()); } assert.ok(seen.size >= 2, 'quay vòng qua nhiều cột có clip'); assert.ok([...seen].every(c => !c.split(',').includes('3')), 'không bao giờ rơi vào cột trống');
clk.setAuto(0); const frozen = cols(); clock.advance(10000); assert.equal(cols(), frozen, 'tắt tự chuyển cột thì đứng yên');
// bám nhịp
clk.stopAll(); clk.runCol(1); clk.setQuant('beat'); const before = cols(); assert.equal(before, '1'); const r = clk.runCol(2); assert.equal(r.reason, null); assert.equal(r.queued, 'beat', 'bám nhịp: xếp hàng chờ nhịp');
assert.equal(cols(), before, 'chưa tới nhịp thì chưa đổi'); clock.advance(600); assert.notEqual(cols(), before, 'tới nhịp thì chạy'); 
assert.equal(clk.runCell(3, 5).reason, 'EMPTY', 'lỗi vẫn báo ngay dù đang bám nhịp');
clk.setQuant('bar'); const r2 = clk.runCol(0); assert.equal(r2.queued, 'bar'); assert.equal(clk.info().pending, 1); clk.stopAll(); assert.equal(clk.info().pending, 0, 'Dừng hết huỷ lệnh đang chờ'); const aft = cols(); clock.advance(5000); assert.equal(cols(), aft, 'lệnh đã huỷ không chạy');
// rời SMIX thì đồng hồ tự dừng
clk.run(true); T.setActive(false); clock.advance(1200); assert.equal(clk.info().running, false, 'rời SMIX: đồng hồ tự dừng ở nhịp kế');

// 10) FPS: lọc số liệu (lớp lạ bị bỏ, số bị kẹp), lớp chậm thì báo quá tải, số liệu cũ tự hết hạn
{ let now = 5000; const F = createKmixFps({ layerIds: () => ids, now: () => now });
  assert.equal(F.info(), null, 'chưa có số liệu thì không báo gì'); assert.equal(F.ingest('rác'), null); assert.equal(F.ingest({ layers: 'sai' }), null);
  const i1 = F.ingest({ raf: 60, playing: 2, layers: [{ id: ids[0], fps: 30, nominal: 30, playing: true }, { id: 'lopla', fps: 30, playing: true }, { id: ids[1], fps: 99999, playing: true }] });
  assert.deepEqual(i1.layers.map(l => l.id), [ids[0], ids[1]], 'lớp lạ bị bỏ'); assert.equal(i1.layers[1].fps, 1000, 'số quá lớn bị kẹp'); assert.equal(i1.overloaded, false, 'chạy đủ tốc độ thì không báo oan');
  const i2 = F.ingest({ raf: 60, playing: 1, layers: [{ id: ids[1], fps: 11, nominal: 30, playing: true, bad: true }] });
  assert.equal(i2.overloaded, true); assert.deepEqual(i2.slow, [ids[1]], 'lớp chậm bị gọi đúng tên');
  assert.equal(F.ingest({ layers: [{ id: ids[2], fps: 5, playing: false, bad: true }] }).overloaded, false, 'lớp không chạy không bị đổ lỗi');
  assert.equal(F.ingest({ layers: [], rafBad: true }).overloaded, true, 'cả màn vẽ chậm thì báo chung');
  now += FpsStale(); assert.equal(F.info(), null, 'quá 3,5 giây không có số liệu mới thì bỏ số cũ'); }
function FpsStale() { return require('../main/kmixfps').STALE_MS + 1; }

// 11) Lưu trữ: mở lại app = cấu hình còn, phần đang chạy và đồng hồ bắt đầu sạch
{ const store = T.store; const U = boot(store); const s2 = U.km.get();
  assert.equal(s2.layers.length, 4); assert.equal(s2.layers[1].alpha, 1); assert.equal(s2.layers[0].zoneId, 'canhTrai', 'vùng của lớp được lưu'); assert.equal(s2.bpm, 120); assert.equal(s2.quant, 'bar', 'bám nhịp được lưu');
  assert.equal(U.km.cellOf(s2.deck, 0, 0), 'v1', 'ô được lưu'); assert.equal(U.km.runningList().length, 0, 'phần đang chạy không lưu'); assert.equal(U.clk.info().running, false, 'đồng hồ mở lại là đang dừng');
  assert.ok(!JSON.stringify(store.raw.kmix).includes('"running"'), 'không lưu trạng thái đang chạy'); }

// 12) Dữ liệu hỏng trong settings.json được làm sạch, không ném lỗi
{ const st = mem(); st.set('kmix', { layers: [{ id: 'l!!', alpha: 9, blend: 'x', bus: 'Z' }, 5, null], decks: 'sai', ab: 'abc', bpm: -5, autoEvery: 7, quant: 'zzz', maxVideos: 99 });
  const U = boot(st), v = U.km.get(); assert.ok(v.layers.length >= 1 && v.layers.length <= 8); assert.ok(v.layers.every(l => l.alpha >= 0 && l.alpha <= 1 && K.BLENDS.includes(l.blend) && K.BUSES.includes(l.bus)), 'lớp hỏng được sửa về giá trị hợp lệ');
  assert.ok(v.bpm >= 30 && v.bpm <= 300); assert.ok(K.AUTO_EVERY.includes(v.autoEvery)); assert.ok(K.QUANTS.includes(v.quant)); assert.ok(v.decks.length >= 1); assert.ok(v.ab >= 0 && v.ab <= 1); assert.ok(v.maxVideos >= 1 && v.maxVideos <= 12); }

console.log('18.9 test tổng SMIX: ô → lớp → A/B → vùng → trần video → nhịp (tự chuyển cột, bám nhịp, Dừng hết) → FPS → lưu/mở lại → dữ liệu hỏng: đạt');
