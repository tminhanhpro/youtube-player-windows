'use strict';
/**
 * GĐ17.9 — Khung Program (ô "ĐANG PHÁT") và Preview (Bàn LED) theo TỈ LỆ CANVAS LED thay vì 16:9 cố định.
 * Vùng LED trong mixer tính theo phần trăm khung chứa, nên khung sai tỉ lệ thì vùng bị méo: khung phải đúng tỉ lệ canvas.
 *   fit(aspect) -> null (canvas Tự động/không hợp lệ: giữ 16:9 như trước) | { aspect, slotAr, vbW, vbH, prevAr }
 *     slotAr : tỉ lệ ô Program (rộng/cao). Canvas dẹt (≥ 16:9) thì ô ôm đúng canvas; canvas vuông/dọc thì ô giữ 16:9, hình canh giữa hai bên.
 *     vbW/vbH: % chiều rộng/cao của khung hình bên trong ô Program (100 = đầy ô).
 *     prevAr : tỉ lệ ô Preview (CSS: cao cố định, rộng theo tỉ lệ, có chặn min/max).
 * Tỉ lệ cực đoan được kẹp để ô không biến mất: ô Program dẹt nhất 8:1 (dẹt hơn thì chừa viền trên/dưới), Preview trong khoảng 1:8 – 16:1.
 */
(function (root) {
  const BASE = 16 / 9, SLOT_MAX = 8, PREV_MIN = 1 / 8, PREV_MAX = 16;
  const r4 = n => Math.round(n * 10000) / 10000;
  function fit(aspect) {
    if (typeof aspect !== 'number' || !isFinite(aspect) || !(aspect > 0)) return null;
    const slotAr = Math.min(SLOT_MAX, Math.max(BASE, aspect));
    const vbW = aspect < slotAr ? (aspect / slotAr) * 100 : 100;
    const vbH = aspect > slotAr ? (slotAr / aspect) * 100 : 100;
    return { aspect: r4(aspect), slotAr: r4(slotAr), vbW: r4(vbW), vbH: r4(vbH), prevAr: r4(Math.min(PREV_MAX, Math.max(PREV_MIN, aspect))) };
  }
  const api = { fit, BASE, SLOT_MAX, PREV_MIN, PREV_MAX };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.ytpMonitor = api;
})(typeof window !== 'undefined' ? window : globalThis);
