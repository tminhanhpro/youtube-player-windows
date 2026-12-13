'use strict';
// U10.3b (node) — Tự chạy tính «chạy hết» theo ĐIỂM RA của clip cắt (TRIM): holdMs vẫn chờ `ended` với video không lặp, và `ended` do bộ phát cắt
// (renderer/cliptrim-play.js) bắn đúng ở điểm ra → bộ chạy sang mục kế. Video lặp vẫn giữ 10 giây (không bao giờ `ended`). Đồng hồ + <video> giả.
const assert = require('assert');
const A = require('../main/autorun'), P = require('../renderer/cliptrim-play');

function clock() {
  let t = 1000, id = 0; const q = new Map();
  return { now: () => t, setTimer: (fn, ms) => { q.set(++id, { at: t + ms, fn }); return id; }, clearTimer: i => q.delete(i), pending: () => q.size,
    advance(ms) { const end = t + ms; for (;;) { let best = null; for (const [i, x] of q) if (x.at <= end && (!best || x.at < best[1].at)) best = [i, x]; if (!best) break; q.delete(best[0]); t = Math.max(t, best[1].at); best[1].fn(); } t = end; } };
}
class FakeVideo extends EventTarget {
  constructor(d) { super(); this.duration = d; this.currentTime = 0; this.paused = true; this.seeking = false; this.ended = false; this.readyState = 1; this.loop = false; this.dataset = {}; }
  play() { this.paused = false; this.dispatchEvent(new Event('play')); return Promise.resolve(); }
  pause() { this.paused = true; this.dispatchEvent(new Event('pause')); }
}
const clips = {
  kclip1: { type: 'local', trim: { in: 2, out: 5 } },               // video cắt 2–5 s, chạy một lần
  kclip2: { type: 'local', trim: { in: 1 } },                       // chỉ cắt đầu
  kclip3: { type: 'local', loop: true, trim: { in: 2, out: 5 } },   // video lặp có cắt
  kclip4: { type: 'image' }
};

// 1) holdMs: cắt không đổi luật chờ (video không lặp chờ ended; lặp/ảnh 10 s; sec>0 đúng giây)
assert.equal(A.holdMs({ sec: 0 }, clips.kclip1), null); assert.equal(A.holdMs({ sec: 0 }, clips.kclip2), null);
assert.equal(A.holdMs({ sec: 0 }, clips.kclip3), 10000, 'video lặp dù có cắt vẫn 10 s'); assert.equal(A.holdMs({ sec: 6 }, clips.kclip1), 6000);

// 2) mô phỏng Program: lên sóng clip → dựng <video> giả có bộ phát cắt; `ended` đi qua đúng cổng của mixer (swallowEnded) rồi tới runner.ended
function rig(cfg) {
  const c = clock(), taken = []; let air = null, runner;
  const onEndedFromMixer = (el, clipId) => { if (el.__sledTrim && el.__sledTrim.swallowEnded()) return; runner.ended(clipId); };   // y hệt dòng nghe `ended` ở renderer/mixer.js
  runner = A.createRunner({ config: cfg, getClip: id => clips[id] || null, now: c.now, setTimer: c.setTimer, clearTimer: c.clearTimer, onState: () => {}, onSkip: () => {},
    take: id => {
      taken.push(id); const k = clips[id], el = new FakeVideo(10);
      if (k.type === 'local') { if (k.trim) P.attach(el, k.trim, { loop: k.loop !== false && k.loop === true, setTimer: () => 1, clearTimer: () => {} }); el.addEventListener('ended', () => onEndedFromMixer(el, id)); el.play(); }
      air = el; return true;
    } });
  return { c, runner, taken, air: () => air };
}
{
  const r = rig({ items: [{ clipId: 'kclip1', sec: 0 }, { clipId: 'kclip4', sec: 3 }], fx: 'cut' });
  r.runner.start(); assert.deepEqual(r.taken, ['kclip1']); const v = r.air(); assert.equal(v.currentTime, 2, 'bắt đầu ở điểm vào');
  r.c.advance(30000); assert.deepEqual(r.taken, ['kclip1'], 'chưa tới điểm ra: Tự chạy không bỏ mục (không hẹn giờ cho video chờ ended)');
  v.currentTime = 4.9; v.__sledTrim.tick(); assert.deepEqual(r.taken, ['kclip1'], 'chưa tới điểm ra'); 
  v.currentTime = 5.01; v.__sledTrim.tick(); assert.deepEqual(r.taken, ['kclip1', 'kclip4'], 'tới điểm ra → sang mục kế'); assert.equal(v.paused, true);
  r.c.advance(3000); assert.equal(r.runner.state().running, false);
}
{
  // chỉ cắt đầu, không lặp: chạy tới hết clip thật mới sang mục kế
  const r = rig({ items: [{ clipId: 'kclip2', sec: 0 }, { clipId: 'kclip4', sec: 2 }], fx: 'cut' });
  r.runner.start(); const v = r.air(); assert.equal(v.currentTime, 1);
  v.currentTime = v.duration; v.ended = true; v.paused = true; v.dispatchEvent(new Event('ended')); assert.deepEqual(r.taken, ['kclip2', 'kclip4']);
}
{
  // video LẶP có cắt: tới điểm ra chỉ lặp, KHÔNG sang mục kế bằng `ended`; hết 10 s mặc định thì sang
  const r = rig({ items: [{ clipId: 'kclip3', sec: 0 }, { clipId: 'kclip4', sec: 2 }], fx: 'cut' });
  r.runner.start(); const v = r.air(); v.currentTime = 5.01; v.__sledTrim.tick(); assert.equal(v.currentTime, 2, 'lặp về điểm vào'); assert.deepEqual(r.taken, ['kclip3']);
  r.c.advance(9999); assert.deepEqual(r.taken, ['kclip3']); r.c.advance(1); assert.deepEqual(r.taken, ['kclip3', 'kclip4']);
}
console.log('autorun-trim-test OK');
