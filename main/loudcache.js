'use strict';
/**
 * T6.2 — nhớ kết quả đo độ to theo đường dẫn + dung lượng + ngày sửa (file đổi thì đo lại). Chạy được bằng node.
 *   cache.gain(file)        hệ số đã đo, hoặc null nếu chưa đo
 *   cache.next(files)       { key, file } đầu tiên cần đo, hoặc null (file mất thì bỏ qua; file quá lớn ghi luôn hệ số 1)
 *   cache.done(key, gain)   ghi kết quả; gain = null (đọc lỗi tạm thời) -> không ghi, chỉ thôi thử lại trong lần mở này
 */
const fs = require('fs');
const KEY = 'loudCache', MAX_ENTRIES = 600, MAX_BYTES = 120 * 1024 * 1024;

class LoudCache {
  constructor(store, stat) { this.store = store; this.stat = stat || fs.statSync; this.skip = new Set(); this.asked = new Set(); }
  _all() { const o = this.store.get(KEY, {}); return o && typeof o === 'object' && !Array.isArray(o) ? o : {}; }
  keyOf(file) {
    try { const s = this.stat(file); return s.isFile() ? { key: file + '|' + s.size + '|' + Math.round(s.mtimeMs), size: s.size } : null; } catch (e) { return null; }
  }
  gain(file) {
    const k = this.keyOf(file); if (!k) return null;
    const g = this._all()[k.key];
    return typeof g === 'number' && g > 0 && g <= 1 ? g : null;
  }
  _put(key, gain) {
    const all = this._all(); delete all[key]; all[key] = gain;
    const keys = Object.keys(all);
    for (const old of keys.slice(0, Math.max(0, keys.length - MAX_ENTRIES))) delete all[old];
    this.store.set(KEY, all);
  }
  next(files) {
    const all = this._all();
    for (const file of files || []) {
      const k = file && this.keyOf(file);
      if (!k || this.skip.has(k.key) || typeof all[k.key] === 'number') continue;
      if (k.size > MAX_BYTES) { this._put(k.key, 1); all[k.key] = 1; continue; }
      this.asked.add(k.key);
      return { key: k.key, file };
    }
    return null;
  }
  done(key, gain) {
    if (!this.asked.delete(key)) return false;   // chỉ nhận kết quả của việc đã giao
    if (typeof gain !== 'number' || !(gain > 0 && gain <= 1)) { this.skip.add(key); return false; }
    this._put(key, gain);
    return true;
  }
}
module.exports = { LoudCache, MAX_BYTES, MAX_ENTRIES };
