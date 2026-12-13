'use strict';
/**
 * GĐ17.3 — #stage của cửa sổ TV: khung chứa toàn bộ hình (karaoke, hộp clip, FTB, stinger, hiệu ứng).
 *  - Tự động ({auto:true}): lấp đầy cửa sổ như trước GĐ17.
 *  - Tuỳ chỉnh: đúng W×H điểm ảnh LED, SÁT GÓC TRÊN-TRÁI (hoặc lệch x,y — U2.5), không canh giữa, không kéo giãn; phần cửa sổ còn lại đen.
 *    Kích thước CSS = canvas / devicePixelRatio để 1 điểm ảnh = 1 điểm LED dù Windows đang Scale 125%.
 *  - Lấp đầy (U7.9, canvas.fit === 'fill'): khung đúng cỡ canvas rồi co giãn X/Y (transform scale) cho vừa cửa sổ; không giữ tỉ lệ, không lệch.
 * Chỉ đổi style của #stage (R11: không đụng trình phát, hàng đợi, hộp clip).
 *   const stage = createStage(el, () => window.devicePixelRatio, () => ({ w: innerWidth, h: innerHeight })); stage.apply(effective);  // effective = { canvas:{mode,w,h} }
 *   stage.info()
 */
(function (root) {
  function cssFor(canvas, dpr, view) {
    if (!canvas || canvas.mode !== 'custom' || !(canvas.w > 0) || !(canvas.h > 0)) return { auto: true };
    if (canvas.fit === 'fill') {   // U7.9: Lấp đầy — khung đúng cỡ canvas, co giãn X/Y cho vừa cửa sổ (view = {w,h} px CSS của cửa sổ); lệch không có nghĩa
      const r = { auto: false, fill: true, w: canvas.w, h: canvas.h };
      if (view && view.w > 0 && view.h > 0) { r.sx = view.w / canvas.w; r.sy = view.h / canvas.h; }
      return r;
    }
    const k = typeof dpr === 'number' && isFinite(dpr) && dpr > 0 ? dpr : 1;
    const r = { auto: false, w: canvas.w / k, h: canvas.h / k };
    if (canvas.x > 0) r.x = canvas.x / k;   // U2.5: lệch so với góc trên-trái của màn (chỉ có khi khác 0)
    if (canvas.y > 0) r.y = canvas.y / k;
    return r;
  }
  function createStage(el, getDpr, getView) {
    let last = { auto: true }, lastEff = null;
    function apply(eff) {
      lastEff = eff;
      const css = cssFor(eff && eff.canvas, getDpr ? getDpr() : 1, getView ? getView() : null);
      last = css;
      const s = el.style;
      if (css.auto) { s.left = s.top = s.right = s.bottom = '0'; s.width = s.height = ''; s.transform = ''; s.transformOrigin = ''; el.classList.remove('custom', 'fill'); }
      else if (css.fill) { s.left = s.top = '0px'; s.right = s.bottom = 'auto'; s.width = css.w + 'px'; s.height = css.h + 'px'; s.transformOrigin = '0 0'; s.transform = css.sx ? 'scale(' + css.sx + ',' + css.sy + ')' : ''; el.classList.add('custom', 'fill'); }
      else { s.left = (css.x || 0) + 'px'; s.top = (css.y || 0) + 'px'; s.right = s.bottom = 'auto'; s.width = css.w + 'px'; s.height = css.h + 'px'; s.transform = ''; s.transformOrigin = ''; el.classList.add('custom'); el.classList.remove('fill'); }
      return css;
    }
    if (getView && typeof window !== 'undefined' && window.addEventListener) window.addEventListener('resize', () => { if (last.fill) apply(lastEff); });   // Lấp đầy: đổi cỡ cửa sổ thì tính lại hệ số co giãn
    return { apply, info: () => ({ ...last }), cssFor };
  }
  const api = { createStage, cssFor };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.createStage = createStage;
})(typeof window !== 'undefined' ? window : globalThis);
