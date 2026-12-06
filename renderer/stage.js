'use strict';
/**
 * GĐ17.3 — #stage của cửa sổ TV: khung chứa toàn bộ hình (karaoke, hộp clip, FTB, stinger, hiệu ứng).
 *  - Tự động ({auto:true}): lấp đầy cửa sổ như trước GĐ17.
 *  - Tuỳ chỉnh: đúng W×H điểm ảnh LED, SÁT GÓC TRÊN-TRÁI (hoặc lệch x,y — U2.5), không canh giữa, không kéo giãn; phần cửa sổ còn lại đen.
 *    Kích thước CSS = canvas / devicePixelRatio để 1 điểm ảnh = 1 điểm LED dù Windows đang Scale 125%.
 * Chỉ đổi style của #stage (R11: không đụng trình phát, hàng đợi, hộp clip).
 *   const stage = createStage(el, () => window.devicePixelRatio); stage.apply(effective);  // effective = { canvas:{mode,w,h} }
 *   stage.info()
 */
(function (root) {
  function cssFor(canvas, dpr) {
    if (!canvas || canvas.mode !== 'custom' || !(canvas.w > 0) || !(canvas.h > 0)) return { auto: true };
    const k = typeof dpr === 'number' && isFinite(dpr) && dpr > 0 ? dpr : 1;
    const r = { auto: false, w: canvas.w / k, h: canvas.h / k };
    if (canvas.x > 0) r.x = canvas.x / k;   // U2.5: lệch so với góc trên-trái của màn (chỉ có khi khác 0)
    if (canvas.y > 0) r.y = canvas.y / k;
    return r;
  }
  function createStage(el, getDpr) {
    let last = { auto: true };
    function apply(eff) {
      const css = cssFor(eff && eff.canvas, getDpr ? getDpr() : 1);
      last = css;
      const s = el.style;
      if (css.auto) { s.left = s.top = s.right = s.bottom = '0'; s.width = s.height = ''; el.classList.remove('custom'); }
      else { s.left = (css.x || 0) + 'px'; s.top = (css.y || 0) + 'px'; s.right = s.bottom = 'auto'; s.width = css.w + 'px'; s.height = css.h + 'px'; el.classList.add('custom'); }
      return css;
    }
    return { apply, info: () => ({ ...last }), cssFor };
  }
  const api = { createStage, cssFor };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.createStage = createStage;
})(typeof window !== 'undefined' ? window : globalThis);
