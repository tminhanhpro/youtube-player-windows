'use strict';
/**
 * U13.1b — BỘ CANH ĐIỂM RA của bài trong máy ở hàng đợi (dùng trong renderer/player.js, test bằng node với đồng hồ + hẹn giờ giả).
 * Bộ não (main/controller.js) gửi lệnh `load` kèm `trimOutMs` khi bài có cắt đoạn; bộ phát nhịp 50 ms hỏi vị trí đang phát và,
 * tới điểm ra (sớm 20 ms để khỏi lọt tiếng), gọi `onEnd` ĐÚNG MỘT LẦN (bộ phát tạm dừng + báo «hết»). Báo lại 1 lần/giây ở `pos`
 * của main vẫn còn làm lưới an toàn. Thiếu/hỏng điểm ra (không phải số > 0) = không canh gì cả (R2, R4).
 *
 *   sledTrimOut.watch({ outMs, getMs, onEnd, isPaused?, setTimer?, clearTimer?, every? }) -> w
 *   w.tick()   một nhịp kiểm tra (hẹn giờ gọi mỗi 50 ms; test gọi tay)
 *   w.reset()  xoá cờ «đã báo hết» — gọi khi tua (seek) hoặc chạy tiếp (resume): lặp lại bài thì điểm ra lại có hiệu lực
 *   w.stop()   dọn hẹn giờ · w.active() có đang canh không · w.fired() đã báo hết chưa
 */
(function (root) {
  const EARLY_MS = 20, EVERY_MS = 50, MAX_MS = 36000 * 1000;
  const okOut = v => (typeof v === 'number' && Number.isFinite(v) && v > 0 ? Math.min(MAX_MS, v) : 0);

  function watch(o) {
    o = o && typeof o === 'object' ? o : {};
    const outMs = okOut(o.outMs);
    if (!outMs || typeof o.getMs !== 'function' || typeof o.onEnd !== 'function') return null;
    const setT = typeof o.setTimer === 'function' ? o.setTimer : (f, ms) => setInterval(f, ms);
    const clrT = typeof o.clearTimer === 'function' ? o.clearTimer : h => clearInterval(h);
    let fired = false, timer = null, dead = false;
    function tick() {
      if (dead || fired) return;
      if (typeof o.isPaused === 'function' && o.isPaused()) return;   // đang tạm dừng thì không tự báo hết
      const t = o.getMs();
      if (!Number.isFinite(t) || t < outMs - EARLY_MS) return;
      fired = true;
      try { o.onEnd(); } finally { /* một lần duy nhất; reset() mới báo lại được */ }
    }
    timer = setT(tick, Number(o.every) > 0 ? Number(o.every) : EVERY_MS);
    return {
      tick,
      reset() { fired = false; },
      stop() { if (dead) return; dead = true; if (timer != null) clrT(timer); timer = null; },
      active() { return !dead; },
      fired() { return fired; },
      outMs
    };
  }

  const api = { watch, EARLY_MS, EVERY_MS };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.sledTrimOut = api;
})(typeof window !== 'undefined' ? window : globalThis);
