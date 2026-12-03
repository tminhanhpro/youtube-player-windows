'use strict';
// GĐ21L — Long View: đồng hồ đếm ngược cho bài đang phát. LOGIC THUẦN (không DOM), test được bằng node.
// Không cần dữ liệu mới: chỉ tính từ `snap` (state, positionMs, durationMs, nowPlaying.title) mà main đã gửi mỗi giây.
//   fmt(ms)        -> 'mm:ss' hoặc 'h:mm:ss' (từ 1 giờ); ms âm/lạ -> '00:00'
//   level(remainingMs, hasDuration) -> 'ok' | 'warn' (còn <= WARN_MS) | 'crit' (còn <= CRIT_MS); bài live luôn 'ok'
//   calc(snap, { warn }) -> { active, title, hasDuration, paused, totalMs, elapsedMs, remainingMs, pct,
//                       totalText, elapsedText, remainingText }
//     active=false khi không có bài (IDLE/lỗi/thiếu snap): giao diện ghi "Chưa phát bài nào".
//     Bài chưa biết thời lượng (live: durationMs <= 0): hasDuration=false, chỉ có ELAPSED; TOTAL/REMAINING để trống.
(function (root) {
  const WARN_MS = 30000, CRIT_MS = 10000;   // 30 giây cuối cam, 10 giây cuối đỏ (đề xuất của kế hoạch, ảnh KLED không có)
  const num = v => (typeof v === 'number' && isFinite(v) ? v : 0);
  function fmt(ms) {
    const s = Math.max(0, Math.floor(num(ms) / 1000)), h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), r = s % 60;
    const p = n => String(n).padStart(2, '0');
    return h > 0 ? h + ':' + p(m) + ':' + p(r) : p(m) + ':' + p(r);
  }
  function level(remainingMs, hasDuration) {
    if (!hasDuration) return 'ok';
    const r = Math.max(0, num(remainingMs));
    return r <= CRIT_MS ? 'crit' : r <= WARN_MS ? 'warn' : 'ok';
  }
  function calc(snap, opts) {
    const s = snap && typeof snap === 'object' ? snap : {};
    const np = s.nowPlaying && typeof s.nowPlaying === 'object' ? s.nowPlaying : null;
    const playing = s.state === 'PLAYING' || s.state === 'PAUSED';
    const title = np && typeof np.title === 'string' ? np.title : '';
    const dur = Math.max(0, num(s.durationMs)), pos = Math.max(0, num(s.positionMs));
    const hasDuration = dur > 0, warnOn = !(opts && opts.warn === false);
    const elapsed = hasDuration ? Math.min(pos, dur) : pos, remaining = hasDuration ? dur - elapsed : 0;
    return {
      active: !!np && playing, title, hasDuration, paused: s.state === 'PAUSED',
      totalMs: hasDuration ? dur : 0, elapsedMs: elapsed, remainingMs: remaining,
      level: warnOn && !!np && playing ? level(remaining, hasDuration) : 'ok',
      pct: hasDuration ? Math.max(0, Math.min(100, elapsed * 100 / dur)) : 0,
      totalText: hasDuration ? fmt(dur) : '', elapsedText: fmt(elapsed), remainingText: hasDuration ? '-' + fmt(remaining) : ''
    };
  }
  const api = { WARN_MS, CRIT_MS, fmt, level, calc };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.LongView = api;
})(typeof window !== 'undefined' ? window : this);
