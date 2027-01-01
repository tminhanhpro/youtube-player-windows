'use strict';
/**
 * T6.1 — CÂN ĐỘ TO (hàm thuần; dùng chung: tiến trình chính, cửa sổ đo, test bằng node).
 * Bộ phát chỉnh âm lượng tối đa 100% nên chỉ HẠ bài to, không nâng bài nhỏ.
 *   sledLoudness.level(channels, sampleRate) -> dBFS (RMS theo khối 400 ms, bỏ khối lặng và khối nhỏ hơn trung bình 10 dB) | null nếu im lặng
 *   sledLoudness.gainFor(db)                 -> hệ số 0–1
 *   sledLoudness.measure(channels, sampleRate) -> hệ số 0–1
 * channels = mảng các Float32Array (mỗi kênh một mảng, mẫu trong −1..1).
 */
(function (root) {
  const TARGET_DB = -16, FLOOR = 0.25, SILENCE_DB = -50, REL_DB = 10, BLOCK_SEC = 0.4;
  const db = p => 10 * Math.log10(p);
  const mean = a => a.reduce((s, x) => s + x, 0) / a.length;
  function level(channels, sampleRate) {
    const chs = (channels || []).filter(c => c && c.length);
    if (!chs.length || !(sampleRate > 0)) return null;
    const total = Math.min(...chs.map(c => c.length)), size = Math.max(1, Math.round(sampleRate * BLOCK_SEC)), blocks = [];
    for (let from = 0; from < total; from += size) {
      const to = Math.min(total, from + size);
      if (to - from < size / 2 && blocks.length) break;   // mẩu đuôi ngắn: bỏ
      let sum = 0;
      for (const c of chs) for (let i = from; i < to; i++) { const v = c[i]; if (v === v) sum += v * v; }
      const p = sum / ((to - from) * chs.length);
      if (p > 0 && db(p) > SILENCE_DB) blocks.push(p);
    }
    if (!blocks.length) return null;
    const gate = db(mean(blocks)) - REL_DB;
    const kept = blocks.filter(p => db(p) >= gate);
    return db(mean(kept.length ? kept : blocks));
  }
  function gainFor(loud) {
    if (typeof loud !== 'number' || !Number.isFinite(loud)) return 1;
    return Math.round(Math.min(1, Math.max(FLOOR, Math.pow(10, (TARGET_DB - loud) / 20))) * 1000) / 1000;
  }
  const measure = (channels, sampleRate) => gainFor(level(channels, sampleRate));
  const api = { level, gainFor, measure, TARGET_DB, FLOOR };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.sledLoudness = api;
})(typeof window !== 'undefined' ? window : globalThis);
