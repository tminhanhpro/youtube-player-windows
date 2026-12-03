'use strict';
// GĐ18.8 — bộ đo FPS (renderer/fpsmeter.js) bằng node: video giả có requestVideoFrameCallback + đồng hồ giả.
// Kiểm: 30 fps ổn định không báo; chậm liên tục mới BAD (sau holdMs) và chỉ hết khi ổn lại (clearMs); clip 15 fps gốc không bị báo oan; mediaTime chạy chậm; khung bị bỏ;
// lặp clip (mediaTime nhảy lùi); lớp tạm dừng/đang tải/cửa sổ ẩn không bị đổ lỗi; không có API thì fps null; bỏ theo dõi thì huỷ hẹn; rAF chậm khi có video chạy; trần 12 lớp.
const assert = require('assert');
const { createFpsMeter, makeGate, DEFAULTS } = require('../renderer/fpsmeter');

let T = 0;
const now = () => T;
function fakeVideo(over) {
  const v = { readyState: 4, seeking: false, paused: false, ended: false, cb: null, nextH: 1, cancelled: [], q: { droppedVideoFrames: 0, totalVideoFrames: 0 } };
  v.requestVideoFrameCallback = f => { v.cb = f; return v.nextH++; };
  v.cancelVideoFrameCallback = h => { v.cancelled.push(h); v.cb = null; };
  v.getVideoPlaybackQuality = () => ({ droppedVideoFrames: v.q.droppedVideoFrames, totalVideoFrames: v.q.totalVideoFrames });
  return Object.assign(v, over || {});
}
let rafCb = null, rafN = 0;
const raf = f => { rafCb = f; return ++rafN; }, caf = () => { rafCb = null; };
/** Chạy `ms` mili giây giả; mỗi `step` ms phát một khung cho mọi video (mt tiến theo `speed`× đồng hồ), và một nhịp rAF. */
function run(vs, ms, o) {
  o = o || {}; const step = o.step || 33.333, speed = o.speed == null ? 1 : o.speed;
  for (let t = 0; t < ms; t += step) {
    T += step;
    for (const v of vs) { if (v.cb && !v.paused && !o.skipFrames) { v.mt = (v.mt || 0) + step / 1000 * speed; if (o.loopAt && v.mt > o.loopAt) v.mt = 0; const f = v.cb; v.cb = null; f(T, { mediaTime: v.mt }); v.q.totalVideoFrames++; if (o.dropEvery && Math.round(T / step) % o.dropEvery === 0) v.q.droppedVideoFrames++; } }
    if (rafCb && !o.rafSlow) { const f = rafCb; rafCb = null; f(T); }
    else if (rafCb && o.rafSlow && Math.round(T / step) % o.rafSlow === 0) { const f = rafCb; rafCb = null; f(T); }
  }
}
/** Như run() nhưng gọi measure() mỗi 1 giây giả (đúng nhịp của cửa sổ TV) vì cổng giữ/nhả chỉ cập nhật khi đo. */
function runM(m, vs, ms, o) { for (let t = 0; t < ms; t += 1000) { run(vs, Math.min(1000, ms - t), o); m.measure(); } }
const mk = o => createFpsMeter(Object.assign({ now, raf, caf, hidden: () => false }, o || {}));
const L = (m, id) => m.measure().layers.find(x => x.id === id);

// 0) cổng giữ/nhả
{
  const g = makeGate(3000, 2000);
  assert.equal(g.update(true, 0), false); assert.equal(g.update(true, 2999), false); assert.equal(g.update(true, 3000), true);
  assert.equal(g.update(false, 3100), true, 'vừa ổn lại vẫn còn BAD'); assert.equal(g.update(false, 5099), true); assert.equal(g.update(false, 5100), false);
  assert.equal(g.update(true, 6000), false, 'chậm lại: đếm giữ từ đầu'); g.update(true, 9000); assert.equal(g.bad(), true); g.reset(); assert.equal(g.bad(), false);
  assert.equal(DEFAULTS.holdMs, 3000); assert.equal(DEFAULTS.clearMs, 2000);
}

// 1) 30 fps ổn định: fps ≈ 30, nominal ≈ 30, rate ≈ 1, không BAD, rAF ≈ 30
{
  T = 1000; const m = mk(), v = fakeVideo(); m.start(); m.sync([{ id: 'a', el: v, playing: true }]);
  run([v], 2500); let r = m.measure(); let a = r.layers[0];
  assert.ok(a.fps >= 28 && a.fps <= 32, 'fps ' + a.fps); assert.ok(a.nominal >= 28 && a.nominal <= 32, 'nominal ' + a.nominal); assert.ok(a.rate >= 0.95 && a.rate <= 1.05, 'rate ' + a.rate);
  assert.equal(a.bad, false); assert.equal(r.rafBad, false); assert.equal(r.playing, 1); assert.equal(r.hidden, false); assert.ok(r.raf >= 28 && r.raf <= 32, 'raf ' + r.raf);
  runM(m, [v], 6000); assert.equal(L(m, 'a').bad, false, 'chạy ổn lâu vẫn không BAD'); m.stop();
}

// 2) vừa mới theo dõi (chưa đủ 1 giây): chưa có số, không báo
{
  T = 0; const m = mk(), v = fakeVideo(); m.start(); m.sync([{ id: 'a', el: v, playing: true }]); run([v], 400);
  const a = L(m, 'a'); assert.equal(a.fps, null); assert.equal(a.bad, false); assert.equal(m.measure().raf, null); m.stop();
}

// 3) chậm: video chỉ ra 10 khung/giây dù clip gốc 30 -> BAD sau ≥ 3 giây chậm liên tục, hết BAD sau khi ổn lại ≥ 2 giây
{
  T = 0; const m = mk(), v = fakeVideo(); m.start(); m.sync([{ id: 'a', el: v, playing: true }]);
  run([v], 2200);                              // 30 fps ổn định, nominal ≈ 30
  assert.equal(L(m, 'a').bad, false);
  // đuối: mỗi 100ms mới ra một khung, mediaTime vẫn tiến đúng 33ms/khung => rate ~0.33
  let badAt = null, t0 = T;
  for (let i = 0; i < 80 && badAt == null; i++) { run([v], 100, { step: 100, speed: 0.333 }); if (L(m, 'a').bad) badAt = T - t0; }
  assert.ok(badAt != null, 'phải báo BAD'); assert.ok(badAt >= 3000, 'không báo trước holdMs (' + badAt + ')');
  const a = L(m, 'a'); assert.ok(a.fps <= 12, 'fps chậm ' + a.fps); assert.ok(a.rate != null && a.rate < 0.85, 'rate ' + a.rate);
  // ổn lại: vẫn BAD một lúc rồi tắt
  runM(m, [v], 1000); assert.equal(L(m, 'a').bad, true, 'còn BAD ngay khi vừa ổn lại'); runM(m, [v], 4500); assert.equal(L(m, 'a').bad, false, 'ổn đủ lâu thì hết BAD');
  m.stop();
}

// 4) chậm thoáng qua (< 3 giây) không báo
{
  T = 0; const m = mk(), v = fakeVideo(); m.start(); m.sync([{ id: 'a', el: v, playing: true }]); run([v], 2200);
  for (let i = 0; i < 15; i++) { run([v], 100, { step: 100, speed: 0.333 }); assert.equal(L(m, 'a').bad, false, 'chậm 1,5 giây chưa báo'); }
  run([v], 4000); assert.equal(L(m, 'a').bad, false); m.stop();
}

// 5) clip gốc 15 fps chạy đủ 15 fps: KHÔNG bị báo oan (so với tốc độ gốc, không so với 20 cố định)
{
  T = 0; const m = mk(), v = fakeVideo(); m.start(); m.sync([{ id: 'a', el: v, playing: true }]); runM(m, [v], 9000, { step: 66.667 });
  const a = L(m, 'a'); assert.ok(a.fps >= 13 && a.fps <= 17, 'fps ' + a.fps); assert.ok(a.nominal >= 13 && a.nominal <= 17, 'nominal ' + a.nominal); assert.equal(a.bad, false); m.stop();
}

// 6) bỏ khung: > 15% khung bị bỏ -> chậm (dù fps/rate chưa tệ)
{
  T = 0; const m = mk(), v = fakeVideo(); m.start(); m.sync([{ id: 'a', el: v, playing: true }]);
  runM(m, [v], 9000, { dropEvery: 4 });   // 25% bị bỏ
  const a = L(m, 'a'); assert.ok(a.drop != null && a.drop > 0.15, 'drop ' + a.drop); assert.equal(a.bad, true); m.stop();
}
{
  T = 0; const m = mk(), v = fakeVideo(); m.start(); m.sync([{ id: 'a', el: v, playing: true }]);
  runM(m, [v], 9000, { dropEvery: 20 });  // 5% -> chấp nhận
  assert.equal(L(m, 'a').bad, false); m.stop();
}

// 7) lặp clip (mediaTime nhảy lùi) không làm rate/nominal sai
{
  T = 0; const m = mk(), v = fakeVideo(); m.start(); m.sync([{ id: 'a', el: v, playing: true }]); runM(m, [v], 9000, { loopAt: 0.5 });
  const a = L(m, 'a'); assert.ok(a.rate >= 0.9 && a.rate <= 1.1, 'rate ' + a.rate); assert.ok(a.nominal >= 28 && a.nominal <= 32); assert.equal(a.bad, false); m.stop();
}

// 8) không đổ lỗi: tạm dừng / đang tải / đang tua / cửa sổ ẩn / lớp không playing
{
  T = 0; let hid = false; const m = mk({ hidden: () => hid }), v = fakeVideo(); m.start(); m.sync([{ id: 'a', el: v, playing: true }]); run([v], 2200);
  // đang tải: không khung nào + readyState thấp -> không BAD dù lâu
  v.readyState = 1; runM(m, [v], 8000, { skipFrames: true }); assert.equal(L(m, 'a').bad, false, 'đang tải thì không báo');
  v.readyState = 4; v.seeking = true; runM(m, [v], 8000, { skipFrames: true }); assert.equal(L(m, 'a').bad, false, 'đang tua thì không báo'); v.seeking = false;
  hid = true; runM(m, [v], 8000, { skipFrames: true }); let r = m.measure(); assert.equal(r.hidden, true); assert.equal(r.raf, null); assert.equal(r.layers[0].bad, false, 'cửa sổ ẩn thì không báo'); hid = false;
  // lớp không playing (độ mờ 0 / tạm dừng): không đo
  m.sync([{ id: 'a', el: v, playing: false }]); v.paused = true; runM(m, [v], 8000, { skipFrames: true }); assert.equal(L(m, 'a').bad, false); assert.equal(m.measure().playing, 0); m.stop();
}

// 9) chạy lại sau khi tạm dừng: đo lại từ đầu (khoảng nghỉ không bị tính là chậm)
{
  T = 0; const m = mk(), v = fakeVideo(); m.start(); m.sync([{ id: 'a', el: v, playing: true }]); run([v], 2500);
  m.sync([{ id: 'a', el: v, playing: false }]); v.paused = true; run([v], 10000, { skipFrames: true });
  v.paused = false; m.sync([{ id: 'a', el: v, playing: true }]); run([v], 400);
  const a = L(m, 'a'); assert.equal(a.fps, null, 'vừa chạy lại chưa đủ cửa sổ đo'); assert.equal(a.bad, false);
  run([v], 2000); const b = L(m, 'a'); assert.ok(b.fps >= 27, 'fps ' + b.fps); assert.equal(b.bad, false); m.stop();
}

// 10) không có requestVideoFrameCallback: fps null, không bao giờ BAD, không ném lỗi
{
  T = 0; const m = mk(), v = { readyState: 4, paused: false }; m.start(); m.sync([{ id: 'a', el: v, playing: true }]); T += 9000;
  const a = L(m, 'a'); assert.equal(a.fps, null); assert.equal(a.bad, false); m.stop();
}

// 11) đổi video của lớp (clip mới): bản ghi cũ bị huỷ hẹn, bản ghi mới bắt đầu sạch; bỏ lớp thì huỷ hẹn
{
  T = 0; const m = mk(), v1 = fakeVideo(), v2 = fakeVideo(); m.start();
  m.sync([{ id: 'a', el: v1, playing: true }]); assert.deepEqual(m.tracked(), ['a']);
  m.sync([{ id: 'a', el: v2, playing: true }]); assert.equal(v1.cancelled.length, 1, 'video cũ bị huỷ hẹn'); assert.ok(v2.cb, 'video mới được hẹn');
  m.sync([]); assert.deepEqual(m.tracked(), []); assert.equal(v2.cancelled.length, 1);
  m.sync([{ id: 'a', el: v2, playing: true }, { id: 7, el: v1, playing: true }, null, { id: 'x' }]); assert.deepEqual(m.tracked(), ['a'], 'phần tử hỏng bị bỏ'); m.stop();
}

// 12) stop(): huỷ mọi hẹn, không còn rAF; sync khi chưa chạy không làm gì
{
  T = 0; const m = mk(), v = fakeVideo(); m.sync([{ id: 'a', el: v, playing: true }]); assert.deepEqual(m.tracked(), [], 'chưa start thì không theo dõi');
  m.start(); assert.ok(rafCb); m.sync([{ id: 'a', el: v, playing: true }]); m.stop(); assert.equal(rafCb, null); assert.equal(v.cancelled.length, 1); assert.deepEqual(m.tracked(), []); assert.equal(m.running(), false);
  m.start(); m.start(); assert.ok(m.running()); m.stop();
}

// 13) rAF của cả cửa sổ quá chậm khi có video chạy -> rafBad sau holdMs; không có video chạy thì không báo
{
  T = 0; const m = mk(), v = fakeVideo(); m.start(); m.sync([{ id: 'a', el: v, playing: true }]);
  let bad = false, t0 = T; for (let i = 0; i < 120 && !bad; i++) { run([v], 100, { step: 100, rafSlow: 1 }); bad = m.measure().rafBad; }   // rAF mỗi 100ms = 10 fps
  assert.ok(bad, 'rafBad'); assert.ok(T - t0 >= 3000);
  m.sync([{ id: 'a', el: v, playing: false }]); assert.equal(m.measure().rafBad, false, 'không video chạy thì không báo'); m.stop();
}

// 14) tối đa 12 lớp theo dõi; tuỳ chọn lạ bị bỏ (dùng mặc định)
{
  T = 0; const m = mk({ holdMs: -5, windowMs: 'x', warnRatio: NaN }), cfg = m.config(); assert.equal(cfg.holdMs, DEFAULTS.holdMs); assert.equal(cfg.windowMs, DEFAULTS.windowMs); assert.equal(cfg.warnRatio, DEFAULTS.warnRatio);
  m.start(); const list = []; for (let i = 0; i < 20; i++) list.push({ id: 'l' + i, el: fakeVideo(), playing: true }); m.sync(list); assert.equal(m.tracked().length, 12); m.stop();
}
// 15) tuỳ chọn hợp lệ được nhận
{ const m = mk({ holdMs: 1000, clearMs: 500 }); assert.equal(m.config().holdMs, 1000); assert.equal(m.config().clearMs, 500); }

console.log('kmix-fps-test: OK');
