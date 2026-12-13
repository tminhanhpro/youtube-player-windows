'use strict';
// U13.1b (node) — bộ canh điểm ra của bài trong máy (renderer/trimout.js) với đồng hồ + hẹn giờ GIẢ, và kiểm nối dây trong player.js / tv.html / dashboard.html.
//  1) giá trị lạ → không canh (null)  2) chưa tới điểm ra: im lặng  3) tới điểm ra (sớm 20 ms): onEnd ĐÚNG 1 lần  4) tạm dừng thì không báo
//  5) reset (tua/lặp) → báo lại được  6) stop dọn hẹn giờ  7) nối dây: player.js dùng trimOutMs, seek/resume reset, stopAll dừng; html nạp trimout.js TRƯỚC player.js
const assert = require('assert'), fs = require('fs'), path = require('path');
const W = require('../renderer/trimout');
const root = path.join(__dirname, '..');
const rd = f => fs.readFileSync(path.join(root, f), 'utf8');

function timers() { let n = 0; const live = new Map(); return { setTimer: (f, ms) => { const h = ++n; live.set(h, { f, ms }); return h; }, clearTimer: h => live.delete(h), live }; }

// 1) giá trị lạ
{
  const tm = timers(), ok = { getMs: () => 0, onEnd() {}, ...tm };
  for (const bad of [undefined, null, 0, -5, NaN, Infinity, '5000', {}, []]) assert.equal(W.watch({ ...ok, outMs: bad }), null, 'outMs lạ: ' + String(bad));
  assert.equal(W.watch(null), null); assert.equal(W.watch({ outMs: 5000, onEnd() {} }), null, 'thiếu getMs'); assert.equal(W.watch({ outMs: 5000, getMs: () => 0 }), null, 'thiếu onEnd');
  assert.equal(tm.live.size, 0, 'không canh thì không hẹn giờ');
}

// 2) + 3) chưa tới / tới điểm ra
{
  const tm = timers(); let now = 0, ends = 0;
  const w = W.watch({ outMs: 5000, getMs: () => now, onEnd: () => ends++, ...tm });
  assert.ok(w && w.active() && w.outMs === 5000); assert.equal(tm.live.size, 1); assert.equal([...tm.live.values()][0].ms, W.EVERY_MS, 'nhịp 50 ms');
  now = 2000; w.tick(); assert.equal(ends, 0); now = 4979; w.tick(); assert.equal(ends, 0, 'còn hơn 20 ms');
  now = 4980; w.tick(); assert.equal(ends, 1, 'tới điểm ra (sớm 20 ms)'); assert.equal(w.fired(), true);
  now = 5200; w.tick(); w.tick(); assert.equal(ends, 1, 'chỉ báo 1 lần');
  const w2 = W.watch({ outMs: 3000, getMs: () => 9000, onEnd: () => ends++, ...tm }); w2.tick(); assert.equal(ends, 2, 'đã quá điểm ra (nhảy vượt) vẫn báo');
  const w3 = W.watch({ outMs: 3000, getMs: () => NaN, onEnd: () => ends++, ...tm }); w3.tick(); assert.equal(ends, 2, 'chưa biết vị trí (NaN): chờ');
}

// 4) tạm dừng
{
  const tm = timers(); let now = 6000, paused = true, ends = 0;
  const w = W.watch({ outMs: 5000, getMs: () => now, isPaused: () => paused, onEnd: () => ends++, ...tm });
  w.tick(); assert.equal(ends, 0, 'đang tạm dừng: không báo'); paused = false; w.tick(); assert.equal(ends, 1);
}

// 5) reset (tua / Lặp)
{
  const tm = timers(); let now = 0, ends = 0;
  const w = W.watch({ outMs: 5000, getMs: () => now, onEnd: () => ends++, ...tm });
  now = 5000; w.tick(); assert.equal(ends, 1);
  now = 1000; w.tick(); assert.equal(ends, 1, 'chưa reset: im');
  w.reset(); assert.equal(w.fired(), false); w.tick(); assert.equal(ends, 1, 'đã reset nhưng chưa tới điểm ra'); now = 5000; w.tick(); assert.equal(ends, 2, 'vòng lặp sau báo lại');
  const w2 = W.watch({ outMs: 5000, getMs: () => now, onEnd() { throw new Error('boom'); }, ...tm });
  assert.throws(() => w2.tick(), /boom/); assert.equal(w2.fired(), true, 'onEnd ném lỗi vẫn không báo lại liên tục');
}

// 6) stop
{
  const tm = timers(); let now = 9000, ends = 0;
  const w = W.watch({ outMs: 5000, getMs: () => now, onEnd: () => ends++, ...tm });
  w.stop(); assert.equal(tm.live.size, 0, 'dọn hẹn giờ'); assert.equal(w.active(), false); w.tick(); assert.equal(ends, 0, 'dừng rồi không báo'); w.stop();
}

// 7) nối dây
{
  const p = rd('renderer/player.js');
  assert.ok(/c\.trimOutMs\s*>\s*0\s*&&\s*window\.sledTrimOut/.test(p), 'load: chỉ canh khi có trimOutMs');
  assert.ok(/sledTrimOut\.watch\(/.test(p) && /fire\('ended'\)/.test(p));
  assert.ok(/outWatch\.stop\(\)/.test(p), 'stopAll dừng bộ canh');
  assert.ok(/case 'seek':\s*\n\s*if \(outWatch\) outWatch\.reset\(\)/.test(p), 'seek reset');
  assert.ok(/case 'resume':[\s\S]{0,200}outWatch\.reset\(\)/.test(p), 'resume reset');
  for (const f of ['renderer/tv.html', 'renderer/dashboard.html']) {
    const h = rd(f), a = h.indexOf('<script src="trimout.js"></script>'), b = h.indexOf('<script src="player.js"></script>');
    assert.ok(a > 0 && b > a, f + ': nạp trimout.js trước player.js');
  }
  // bộ não vẫn gửi trimOutMs trong lệnh load (13.1a)
  assert.ok(/trimOutMs:\s*trimOutMs\(item\)/.test(rd('main/controller.js')));
}
console.log('queue-trim-play-test (13.1b bộ phát): OK');
