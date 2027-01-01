'use strict';
/**
 * T5.1 — «Giờ hết nhạc» (hàm thuần, chạy được trong node để test).
 *   sledEndTime.text(snap, nowMs) -> 'Hết nhạc lúc 22:08' | 'Hết nhạc sau 22:08' | ''
 * = phần còn lại của bài đang phát + hàng đợi (bài đã cắt đoạn thì tính đoạn cắt). Có bài chưa rõ thời lượng -> «sau».
 * Lặp bài / lặp danh sách -> ẩn. «Hết bài: Dừng» -> chỉ tính bài đang phát. (Lặp bài > Dừng > Lặp danh sách.)
 */
(function (root) {
  const cut = (it, k) => (it && it.local && it.trim && it.trim[k] > 0 ? Number(it.trim[k]) : 0);
  /** Số giây một bài chờ sẽ phát; null = chưa biết. */
  function length(it) {
    const end = cut(it, 'out') || Number(it && it.durationSec) || 0;
    return end > 0 ? Math.max(0, end - cut(it, 'in')) : null;
  }
  function text(snap, nowMs) {
    if (!snap || snap.repeat || (snap.repeatList && !snap.stopAtEnd)) return '';
    const cur = snap.nowPlaying, queue = snap.stopAtEnd ? [] : (snap.queue || []);
    if (!cur && !queue.length) return '';
    let sec = 0, unknown = false;
    if (cur) {
      const end = cut(cur, 'out') || (Number(snap.durationMs) > 0 ? snap.durationMs / 1000 : Number(cur.durationSec) || 0);
      if (end > 0) sec += Math.max(0, end - (Number(snap.positionMs) || 0) / 1000); else unknown = true;
    }
    for (const it of queue) { const n = length(it); if (n == null) unknown = true; else sec += n; }
    const d = new Date(nowMs + Math.round(sec) * 1000), two = n => String(n).padStart(2, '0');
    return 'Hết nhạc ' + (unknown ? 'sau ' : 'lúc ') + two(d.getHours()) + ':' + two(d.getMinutes());
  }
  const api = { text, length };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.sledEndTime = api;
})(typeof window !== 'undefined' ? window : globalThis);
