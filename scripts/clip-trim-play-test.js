'use strict';
// U10.3b (node) — bộ phát theo điểm vào/ra: renderer/cliptrim-play.js với phần tử <video> GIẢ + hẹn giờ giả (không cần Electron/Chromium).
//  1) bản sao normTrim/step khớp main/cliptrim.js (nhiều giá trị lạ)  2) bắt đầu tại điểm vào  3) clip lặp: tới điểm ra → về điểm vào, không bắn `ended`, el.loop luôn false
//  4) clip KHÔNG lặp: tạm dừng ở điểm ra + `ended` đúng 1 lần + cờ trimEnded; bấm play lại → chạy lại từ điểm vào
//  5) chỉ có điểm vào: `ended` thật của trình duyệt → lặp về điểm vào / hoặc báo hết  6) update/setLoop/sync tại chỗ  7) hẹn giờ: chỉ chạy khi có cắt, detach dọn sạch
const assert = require('assert');
const T = require('../main/cliptrim'), P = require('../renderer/cliptrim-play');

class FakeVideo extends EventTarget {
  constructor(d) { super(); this.duration = d; this.currentTime = 0; this.paused = true; this.seeking = false; this.ended = false; this.readyState = 0; this.loop = false; this.dataset = {}; this.plays = 0; this.pauses = 0; }
  play() { this.plays++; this.paused = false; this.ended = false; this.dispatchEvent(new Event('play')); return Promise.resolve(); }
  pause() { this.pauses++; this.paused = true; this.dispatchEvent(new Event('pause')); }
  meta() { this.readyState = 1; this.dispatchEvent(new Event('loadedmetadata')); }
  run(t) { this.currentTime = t; }   // trình duyệt chạy tới giây t
  realEnd() { this.currentTime = this.duration; this.ended = true; this.paused = true; this.dispatchEvent(new Event('ended')); }
}
function timers() { let n = 0; const live = new Set(); return { setTimer: f => { const h = ++n; live.add(h); return h; }, clearTimer: h => live.delete(h), live }; }
const count = (el, ev) => { let n = 0; el.addEventListener(ev, () => n++); return () => n; };

// 1) bản sao khớp main/cliptrim.js
{
  const vals = [undefined, null, '', 'x', -3, 0, 0.05, 1, 2.5, '3', 7, 99, 36001, NaN, Infinity, {}, []];
  let n = 0;
  for (const a of vals) for (const b of vals) for (const d of [0, 5, 10, undefined]) {
    assert.deepEqual(P.normTrim({ in: a, out: b }, d), T.normTrim({ in: a, out: b }, d), 'normTrim ' + JSON.stringify([a, b, d]));
    for (const t of [-1, 0, 1.99, 2, 4.98, 5, 6, NaN]) { assert.equal(P.step(t, { in: a, out: b }, d), T.step(t, { in: a, out: b }, d), 'step'); n++; }
  }
  assert.ok(n > 1000); assert.equal(P.MIN_LEN, T.MIN_LEN); assert.equal(P.MAX_SEC, T.MAX_SEC);
  assert.equal(P.same({ in: 1 }, { in: 1, out: 0 }), true); assert.equal(P.same({ in: 1 }, { in: 2 }), false); assert.equal(P.same(null, {}), true);
}

// 2) bắt đầu tại điểm vào (đã có / chưa có metadata)
{
  const tm = timers(), v = new FakeVideo(10); const c = P.attach(v, { in: 2, out: 5 }, { loop: true, ...tm });
  assert.ok(c && P.of(v) === c && v.__sledTrim === c); assert.equal(v.currentTime, 0, 'chưa có metadata: chưa nhảy được'); v.meta(); assert.equal(v.currentTime, 2, 'có metadata → nhảy tới điểm vào');
  assert.equal(v.loop, false, 'có cắt: el.loop luôn false (bộ phát tự lặp)');
  const v2 = new FakeVideo(10); v2.readyState = 1; P.attach(v2, { in: 3 }, { ...tm }); assert.equal(v2.currentTime, 3, 'metadata có sẵn → nhảy ngay');
  const v3 = new FakeVideo(10); v3.readyState = 1; v3.currentTime = 4; P.attach(v3, { in: 3 }, { ...tm }); assert.equal(v3.currentTime, 4, 'đang ở sau điểm vào thì giữ nguyên');
  const v4 = new FakeVideo(10); v4.readyState = 1; assert.equal(P.attach(null, {}, {}), null); const c4 = P.attach(v4, null, { loop: false, ...tm }); assert.equal(c4.active(), false); assert.equal(v4.loop, false);
  const v5 = new FakeVideo(10); v5.readyState = 1; P.attach(v5, { in: 0, out: 0 }, { loop: true, ...tm }); assert.equal(v5.loop, true, 'không cắt thật = như cũ: el.loop theo cờ lặp'); assert.equal(v5.currentTime, 0);
  const v6 = new FakeVideo(2); v6.readyState = 1; P.attach(v6, { in: 50 }, { ...tm }); assert.ok(v6.currentTime <= 2 - T.MIN_LEN + 1e-9, 'điểm vào quá cuối clip bị ép: ' + v6.currentTime);
}

// 3) clip lặp: tới điểm ra → về điểm vào, không `ended`
{
  const tm = timers(), v = new FakeVideo(10), ended = count(v, 'ended'); const c = P.attach(v, { in: 2, out: 5 }, { loop: true, ...tm }); v.meta(); v.play();
  v.run(4.9); c.tick(); assert.equal(v.currentTime, 4.9, 'chưa tới điểm ra');
  v.run(4.99); c.tick(); assert.equal(v.currentTime, 2, 'tới điểm ra → về điểm vào'); assert.equal(c.isEnded(), false); assert.equal(ended(), 0); assert.equal(v.paused, false, 'vẫn đang phát');
  v.paused = true; v.run(5.5); c.tick(); assert.equal(v.currentTime, 5.5, 'đang tạm dừng thì không tự nhảy'); v.paused = false; v.seeking = true; c.tick(); assert.equal(v.currentTime, 5.5, 'đang tua thì chờ'); v.seeking = false; c.tick(); assert.equal(v.currentTime, 2);
  assert.equal(c.swallowEnded(), true, 'đang lặp: mixer bỏ qua `ended`'); assert.equal(c.start(), 2); assert.equal(c.end(), 5); assert.equal(c.length(), 3);
}

// 4) clip KHÔNG lặp: dừng ở điểm ra + `ended` 1 lần
{
  const tm = timers(), v = new FakeVideo(10), ended = count(v, 'ended'); const c = P.attach(v, { in: 2, out: 5 }, { loop: false, ...tm }); v.meta(); v.play();
  assert.equal(c.swallowEnded(), false);
  v.run(5.01); c.tick(); assert.equal(ended(), 1, 'bắn `ended`'); assert.equal(v.paused, true, 'tạm dừng'); assert.equal(v.currentTime, 5, 'đứng ở điểm ra'); assert.equal(c.isEnded(), true); assert.equal(v.dataset.trimEnded, '1');
  c.tick(); c.tick(); assert.equal(ended(), 1, 'không bắn lại');
  v.play(); assert.equal(c.isEnded(), false, 'bấm chạy lại: xoá cờ'); assert.equal(v.dataset.trimEnded, undefined); assert.equal(v.currentTime, 2, 'chạy lại từ điểm vào');
  v.run(5.5); c.tick(); assert.equal(ended(), 2, 'lần chạy sau lại báo hết');
  c.restart(); assert.equal(c.isEnded(), false); assert.equal(v.currentTime, 2);
}

// 5) chỉ có điểm vào (ra = 0): `ended` thật của trình duyệt
{
  const tm = timers(), a = new FakeVideo(10), endedA = count(a, 'ended'); const ca = P.attach(a, { in: 1 }, { loop: true, ...tm }); a.meta(); a.play();
  a.realEnd(); assert.equal(a.currentTime, 1, 'lặp: về điểm vào'); assert.equal(a.plays, 2, 'chạy tiếp'); assert.equal(ca.swallowEnded(), true); assert.equal(endedA(), 1, '(sự kiện thật vẫn tới tai nghe khác, mixer sẽ bỏ qua nhờ swallowEnded)');
  const b = new FakeVideo(10); const cb = P.attach(b, { in: 1 }, { loop: false, ...tm }); b.meta(); b.play(); b.realEnd();
  assert.equal(cb.isEnded(), true, 'không lặp: đã hết'); assert.equal(cb.swallowEnded(), false, 'mixer báo Tự chạy'); assert.equal(b.dataset.trimEnded, '1');
  // không cắt gì: bộ phát đứng ngoài
  const z = new FakeVideo(10), cz = P.attach(z, {}, { loop: false, ...tm }); z.meta(); z.play(); z.realEnd(); assert.equal(cz.isEnded(), false); assert.equal(z.dataset.trimEnded, undefined);
}

// 6) update / setLoop / sync tại chỗ
{
  const tm = timers(), v = new FakeVideo(10); const c = P.attach(v, { in: 1, out: 4 }, { loop: true, ...tm }); v.meta(); v.play(); v.run(3);
  c.update({ in: 1, out: 6 }); assert.equal(v.currentTime, 3, 'vẫn nằm trong khoảng mới: không nhảy'); assert.equal(c.end(), 6);
  c.update({ in: 4, out: 6 }); assert.equal(v.currentTime, 4, 'nằm ngoài khoảng mới: về điểm vào mới');
  v.run(7); c.update({ in: 4, out: 6 }); assert.equal(v.currentTime, 4, 'đã quá điểm ra: về điểm vào');
  c.update({}); assert.equal(c.active(), false); assert.equal(v.loop, true, 'bỏ cắt: trả cờ lặp cho el.loop'); assert.equal(c.swallowEnded(), false); assert.equal(tm.live.size, 0, 'bỏ cắt: dọn hẹn giờ');
  c.update({ out: 3 }); assert.equal(v.loop, false); assert.equal(tm.live.size, 1);
  c.setLoop(false); assert.equal(c.swallowEnded(), false); c.setLoop(true); assert.equal(c.swallowEnded(), true);
  // sync
  const w = new FakeVideo(10); w.readyState = 1; assert.equal(P.sync(w, {}, true), null, 'không cắt: không gắn'); assert.equal(P.of(w), null);
  const s = P.sync(w, { in: 2 }, true); assert.ok(s && P.of(w) === s && w.currentTime === 2); assert.equal(P.sync(w, { in: 3, out: 8 }, false), s, 'gắn rồi thì cập nhật tại chỗ'); assert.equal(s.start(), 3); assert.equal(s.swallowEnded(), false, 'setLoop(false)');
  P.sync(w, null, true); assert.equal(s.active(), false); assert.equal(w.loop, true);
}

// 7) hẹn giờ: chỉ khi có cắt và chưa hết; detach dọn sạch
{
  const tm = timers(), v = new FakeVideo(10); const none = P.attach(v, {}, { ...tm }); assert.equal(tm.live.size, 0, 'không cắt: không hẹn giờ');
  const w = new FakeVideo(10), c = P.attach(w, { out: 3 }, { loop: false, ...tm }); assert.equal(tm.live.size, 1); w.meta(); w.play(); w.run(3); c.tick(); assert.equal(tm.live.size, 0, 'đã hết: dừng hẹn giờ');
  w.play(); assert.equal(tm.live.size, 1, 'chạy lại: hẹn giờ lại'); c.detach(); assert.equal(tm.live.size, 0); assert.equal(P.of(w), null);
  w.run(9); c.tick(); w.dispatchEvent(new Event('ended')); assert.equal(w.dataset.trimEnded, undefined, 'detach xong không còn đụng vào phần tử'); assert.ok(none);
}
console.log('clip-trim-play-test OK');
