'use strict';
// GĐ18.2 — đồng hồ nhịp SMIX (main/beat.js) với ĐỒNG HỒ GIẢ: bù trôi (hẹn giờ trễ không cộng dồn), nhảy qua nhịp lỡ, đổi BPM giữ pha, /2 ×2,
// gõ nhịp (trung vị 4 lần, bỏ quãng nghỉ > 2 giây), Về nhịp 1, quantize theo nhịp / ô nhịp, tự chuyển cột mỗi N nhịp (crossed).
const assert = require('assert');
const B = require('../main/beat');

/** Đồng hồ giả: thời gian chỉ trôi khi test gọi advance(); hẹn giờ có thể bị "trễ" jitter() ms để mô phỏng setTimeout thật. */
function fake(jitter) {
  let t = 1000, id = 0; const timers = new Map();
  const c = {
    now: () => t, timers,
    setTimer: (f, ms) => { const h = ++id; timers.set(h, { f, at: t + ms + (jitter ? jitter() : 0) }); return h; },
    clearTimer: h => timers.delete(h),
    /** Chạy tới thời điểm `to`, bắn từng hẹn giờ đúng thứ tự thời gian. */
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
const mk = (clock, extra) => { const ev = []; const b = B.createBeat({ ...clock, onBeat: e => ev.push(e), ...extra }); return { b, ev }; };

// ---- hằng số
assert.deepEqual([B.BPM_MIN, B.BPM_MAX, B.BPM_DEF, B.TAP_KEEP], [30, 300, 120, 4]);

// ---- bắt đầu: nhịp 1 phát ngay, rồi cứ 500 ms một nhịp ở 120 BPM; n, bar, beat đúng
let c = fake(), { b, ev } = mk(c);
assert.deepEqual(b.state(), { running: false, bpm: 120, n: 0, bar: 0, beat: 0, quant: 'none', pending: 0, beatsPerBar: 4 });
assert.equal(b.start(), true); assert.equal(b.start(), false, 'đang chạy thì start lần nữa không làm gì');
assert.equal(ev.length, 1); assert.deepEqual([ev[0].n, ev[0].bar, ev[0].beat], [1, 1, 1], 'nhịp 1 ngay lúc bấm');
c.advance(500 * 8);
assert.deepEqual(ev.map(e => e.n), [1, 2, 3, 4, 5, 6, 7, 8, 9]);
assert.deepEqual(ev.map(e => e.beat), [1, 2, 3, 4, 1, 2, 3, 4, 1], 'nhịp trong ô: 1..4'); assert.deepEqual(ev.map(e => e.bar), [1, 1, 1, 1, 2, 2, 2, 2, 3]);
assert.deepEqual(ev.map(e => e.at), [0, 1, 2, 3, 4, 5, 6, 7, 8].map(k => 1000 + 500 * k), 'đúng 500 ms một nhịp');
assert.ok(ev.every(e => e.late === 0 && e.skipped === 0), 'đồng hồ chuẩn: không trễ, không lỡ');
assert.equal(b.stop(), true); const n0 = ev.length; c.advance(5000); assert.equal(ev.length, n0, 'stop rồi thì hết nhịp'); assert.equal(b.state().running, false); assert.equal(c.timers.size, 0, 'stop dọn hẹn giờ (không rò)');
assert.equal(b.stop(), false);
b.start(); assert.equal(ev[ev.length - 1].n, 1, 'start lại: đếm lại từ nhịp 1');

// ---- BÙ TRÔI: setTimeout luôn trễ 3–15 ms; sau 2000 nhịp nhịp thứ k vẫn đúng neo + k×500 (không lệch cộng dồn)
let seed = 7; const rnd = () => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed / 0x7fffffff; };
c = fake(() => 3 + Math.floor(rnd() * 13)); ({ b, ev } = mk(c));
b.start(); const t0 = c.now(); c.advance(500 * 2000 + 20);
assert.equal(ev.length, 2001, 'đủ 2001 nhịp (không mất, không dư)');
assert.ok(ev.every((e, i) => e.n === i + 1 && e.at === t0 + 500 * i), 'thời điểm LÝ THUYẾT của từng nhịp không lệch dù hẹn giờ trễ: ' + ev.find((e, i) => e.at !== t0 + 500 * i));
assert.ok(ev.every(e => e.late >= 0 && e.late <= 16), 'trễ mỗi nhịp chỉ là jitter (≤ 15 ms), KHÔNG cộng dồn; trễ lớn nhất = ' + Math.max(...ev.map(e => e.late)));
assert.ok(ev.every(e => e.skipped === 0));
// so sánh: cách KHÔNG bù trôi (hẹn 500 ms sau mỗi lần bắn) sẽ lệch tới hàng giây -> chứng minh test có ý nghĩa
{ const c2 = fake(() => 3 + Math.floor(rnd() * 13)); let k = 0, lastAt = 0; const loop = () => { k++; lastAt = c2.now(); if (k < 2000) c2.setTimer(loop, 500); }; c2.setTimer(loop, 500); c2.advance(500 * 2000 + 40000);
  assert.ok(lastAt - 1000 > 500 * 2000 + 2000, 'tham chiếu: cách hẹn 500 ms sau mỗi lần bắn thì lệch cộng dồn hàng giây (' + (lastAt - 1000 - 500 * 2000) + ' ms) — bù trôi ở trên không bị'); }

// ---- máy đứng quá một nhịp: nhảy tới nhịp đúng giờ, KHÔNG bắn dồn
c = fake(); ({ b, ev } = mk(c));
b.start(); c.advance(500);   // đang ở nhịp 2
// giả lập máy đứng 2,3 giây: chỉ gọi lại hẹn giờ sau khi thời gian đã trôi
const only = [...c.timers.values()][0]; c.timers.clear(); c.advanceTo(c.now() + 2300); only.f();
const last = ev[ev.length - 1];
assert.ok(last.skipped >= 3 && last.n === last.prev + 1 + last.skipped, 'báo số nhịp lỡ: ' + JSON.stringify(last)); assert.equal(ev.filter(e => e.n === last.n).length, 1, 'mỗi nhịp phát một lần');
assert.equal(last.at, 1000 + 500 * (last.n - 1), 'nhịp sau khi nhảy vẫn đúng lưới thời gian ban đầu');
c.advance(500); assert.equal(ev[ev.length - 1].n, last.n + 1, 'rồi chạy tiếp bình thường, đúng lưới');

// ---- đổi BPM giữa chừng giữ pha
c = fake(); ({ b, ev } = mk(c)); b.start(); c.advance(1250);   // đang giữa nhịp 3 (nhịp 3 tại +1000)
assert.equal(ev[ev.length - 1].n, 3);
assert.equal(b.setBpm(60), 60); c.advance(250); assert.equal(ev[ev.length - 1].n, 3, '60 BPM: nhịp kế (4) tới sau 1000 ms kể từ nhịp 3, chưa tới'); c.advance(750);
assert.equal(ev[ev.length - 1].n, 4); assert.equal(ev[ev.length - 1].at, 1000 + 1000 + 1000, 'nhịp 4 tại nhịp 3 + 1000 ms (pha giữ nguyên)');
assert.equal(b.setBpm('x'), 60, 'giá trị lạ: giữ nguyên'); assert.equal(b.setBpm(5), 30, 'kẹp 30'); assert.equal(b.setBpm(999), 300, 'kẹp 300'); assert.equal(b.setBpm(128.46), 128.5);
b.setBpm(120); assert.equal(b.half(), 60); assert.equal(b.double(), 120); assert.equal(b.double(), 240); assert.equal(b.double(), 300, '×2 kẹp 300'); b.setBpm(40); assert.equal(b.half(), 30, '/2 kẹp 30');
b.stop();

// ---- gõ nhịp
assert.equal(B.bpmFromTaps([0]), null); assert.equal(B.bpmFromTaps([]), null);
assert.equal(B.bpmFromTaps([0, 500]), 120); assert.equal(B.bpmFromTaps([0, 500, 1000, 1500]), 120);
assert.equal(B.bpmFromTaps([0, 500, 1010, 1490]), 120, 'khoảng 500/510/480 -> trung vị 500');
assert.equal(B.bpmFromTaps([0, 500, 1000, 2500]), 120, 'một lần gõ lố 1500 ms không làm hỏng (trung vị)');
assert.equal(B.bpmFromTaps([9999, 0, 500, 1000, 1500]), 120, 'chỉ tính 4 lần gõ gần nhất'); assert.equal(B.bpmFromTaps([0, 100]), 300, 'quá nhanh: kẹp 300'); assert.equal(B.bpmFromTaps([0, 1900]), 31.6, 'chậm: ~31,6'); assert.equal(B.bpmFromTaps([5, 5]), null, 'hai lần gõ cùng lúc: bỏ');
c = fake(); ({ b, ev } = mk(c, { bpm: 90 }));
assert.equal(b.tap(), null, 'mới gõ một lần: chưa đổi gì'); assert.equal(b.state().bpm, 90); assert.equal(b.state().running, false);
c.advance(480); assert.equal(b.tap(), 125, 'gõ lần 2 cách 480 ms = 125 BPM'); assert.equal(b.state().running, true, 'gõ lần 2: đồng hồ chạy'); assert.equal(ev.length, 1);
c.advance(500); b.tap(); c.advance(500); b.tap(); assert.ok(Math.abs(b.state().bpm - 120) < 3, 'sau vài lần gõ ~120: ' + b.state().bpm);
c.advance(5000); assert.equal(b.tap(), null, 'cách > 2 giây: bắt đầu lượt gõ mới, chưa có BPM mới'); const keep = b.state().bpm; c.advance(600); assert.equal(b.tap(), 100, 'lượt mới: 600 ms = 100 BPM'); assert.notEqual(keep, 100);
assert.equal(b.tap(1e12), null, 'mốc thời gian rất xa tính là lượt mới');
b.stop();

// ---- Về nhịp 1
c = fake(); ({ b, ev } = mk(c)); b.start(); c.advance(1700);   // nhịp 4 tại +1500
assert.equal(ev[ev.length - 1].n, 4); const cnt = ev.length;
b.resetTo1(); assert.equal(ev.length, cnt + 1); assert.deepEqual([ev[ev.length - 1].n, ev[ev.length - 1].beat], [1, 1], 'Về nhịp 1 phát nhịp 1 ngay'); assert.equal(ev[ev.length - 1].at, c.now());
c.advance(500); assert.equal(ev[ev.length - 1].n, 2); assert.equal(ev[ev.length - 1].at, ev[ev.length - 2].at + 500, 'nhịp 2 cách nhịp 1 mới đúng 500 ms (không dính lưới cũ)');
b.stop(); c = fake(); ({ b, ev } = mk(c)); assert.equal(b.resetTo1(), true); assert.equal(b.state().running, true, 'đồng hồ tắt: Về nhịp 1 = bắt đầu chạy'); b.stop();

// ---- quantize
c = fake(); ({ b, ev } = mk(c)); const ran = [];
assert.deepEqual(b.queue(() => ran.push('x')), { queued: false, ran: true }, 'đồng hồ tắt: chạy ngay'); b.start(); c.advance(0);
assert.deepEqual(b.queue(() => ran.push('none')), { queued: false, ran: true }, 'quant none: chạy ngay'); assert.deepEqual(ran, ['x', 'none']);
b.setQuant('beat'); c.advance(120);   // đang giữa nhịp 1 -> 2
assert.deepEqual(b.queue(() => ran.push('beat@' + ev[ev.length - 1].n)), { queued: true, ran: false }); assert.equal(b.state().pending, 1); assert.equal(ran.length, 2, 'chưa chạy trước nhịp');
c.advance(400); assert.deepEqual(ran.slice(2), ['beat@1'], 'chạy đúng lúc nhịp 2; lệnh chạy TRƯỚC khi báo nhịp nên onBeat chưa ghi nhịp 2 (thấy nhịp cũ là 1)'); assert.equal(ev[ev.length - 1].n, 2, 'rồi nhịp 2 được báo'); assert.equal(b.state().pending, 0);
b.setQuant('bar'); const bars = [];   // đang ở nhịp 2 (beat 2/4)
b.queue(() => bars.push('A@' + b.state().n)); b.queue(() => bars.push('B'));
c.advance(500); assert.equal(bars.length, 0, 'nhịp 3: chưa phải nhịp 1 của ô'); c.advance(500); assert.equal(bars.length, 0, 'nhịp 4: chưa');
c.advance(500); assert.deepEqual(bars.map(x => x[0]), ['A', 'B'], 'nhịp 5 (nhịp 1 ô kế): cả hai lệnh chạy, đúng thứ tự xếp hàng'); assert.equal(ev[ev.length - 1].n, 5);
b.queue(() => bars.push('C')); assert.equal(b.cancelPending(), 1, 'huỷ hàng đợi'); c.advance(4000); assert.ok(!bars.includes('C'), 'lệnh đã huỷ không chạy');
b.queue(() => bars.push('D')); b.stop(); assert.ok(bars.includes('D'), 'tắt đồng hồ: lệnh đang chờ chạy luôn, không treo');
assert.equal(b.setQuant('lạ'), 'bar', 'quant lạ: giữ nguyên'); assert.deepEqual(b.queue(5), { queued: false, ran: false }, 'không phải hàm: bỏ qua');
{ c = fake(); ({ b, ev } = mk(c)); b.start(); b.setQuant('beat'); b.queue(() => { throw new Error('hỏng'); }); b.queue(() => ran.push('sau-lỗi')); c.advance(500); assert.ok(ran.includes('sau-lỗi'), 'một lệnh ném lỗi không làm đứng đồng hồ/lệnh sau'); c.advance(500); assert.equal(ev[ev.length - 1].n, 3); b.stop(); }
// onBeat ném lỗi cũng không làm đứng đồng hồ
{ c = fake(); const got = []; const bb = B.createBeat({ ...c, onBeat: e => { got.push(e.n); throw new Error('x'); } }); bb.start(); c.advance(1500); assert.deepEqual(got, [1, 2, 3, 4]); bb.stop(); }

// ---- tự chuyển cột mỗi N nhịp
assert.equal(B.crossed(0, 4, 4), true); assert.equal(B.crossed(3, 4, 4), true); assert.equal(B.crossed(4, 5, 4), false); assert.equal(B.crossed(0, 3, 4), false);
assert.equal(B.crossed(6, 9, 4), true, 'lỡ nhịp 8 (bị nhảy từ 6 sang 9) vẫn tính là qua mốc 8'); assert.equal(B.crossed(9, 11, 4), false);
assert.equal(B.crossed(0, 100, 0), false, 'tắt (0) thì không bao giờ'); assert.equal(B.crossed(5, 5, 4), false); assert.equal(B.crossed(0, 8, 8), true); assert.equal(B.crossed(0, 7, 8), false);
{ // chạy thật: autoEvery 4 trong 20 nhịp -> qua mốc 4, 8, 12, 16, 20 = 5 lần
  c = fake(); const fires = []; let prev = 0; const bb = B.createBeat({ ...c, onBeat: e => { if (B.crossed(e.prev, e.n, 4)) fires.push(e.n); prev = e.n; } });
  bb.start(); c.advance(500 * 19); assert.deepEqual(fires, [4, 8, 12, 16, 20]); bb.stop();
}

// ---- median
assert.equal(B.median([3, 1, 2]), 2); assert.equal(B.median([1, 2, 3, 4]), 2.5); assert.equal(B.median([7]), 7);

// ---- R11: chỉ là đồng hồ
const src = require('fs').readFileSync(require('path').join(__dirname, '..', 'main', 'beat.js'), 'utf8');
assert.ok(!/require\('(electron|\.\/(controller|mixer|player|tv|main|kmix))'\)/.test(src), 'beat.js không đụng nhạc/hàng đợi/Bàn LED/Electron (R11)');
console.log('18.2 đồng hồ nhịp (bù trôi qua 2000 nhịp, nhảy qua nhịp lỡ, đổi BPM giữ pha, /2 ×2, gõ nhịp trung vị 4 lần, Về nhịp 1, quantize theo nhịp/ô nhịp, tự chuyển cột): đạt');
