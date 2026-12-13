'use strict';
// U19.1 — Phóng to khung Program / Preview: nút kính lúp trên mỗi khung, bấm thì khung nổi lên giữa màn hình (lớp phủ lớn, giữ đúng tỉ lệ), Esc / bấm nền / bấm lại nút để đóng.
// KHÔNG gửi lệnh nào, KHÔNG chuyển khung sang chỗ khác trong DOM (chuyển node làm video dừng) — chỉ đổi class + cỡ của chính khung đó; mixer vẫn là một, nên hình/tiếng không đứt.
// fit(ar, vw, vh) là phần THUẦN (test bằng node). Phần DOM: ZoomPanel.create({ shade, items:[{el, btn, name}] }).
(function (root) {
  const MARGIN = 0.04, DEF_AR = 16 / 9;
  function fit(ar, vw, vh, margin) {
    const m = typeof margin === 'number' && margin >= 0 && margin < 0.4 ? margin : MARGIN;
    let a = Number(ar); if (!isFinite(a) || a < 0.05 || a > 40) a = DEF_AR;
    const W = Math.max(1, Number(vw) || 0), H = Math.max(1, Number(vh) || 0), maxW = W * (1 - 2 * m), maxH = H * (1 - 2 * m);
    const w = Math.max(1, Math.min(maxW, maxH * a));
    return { w: Math.round(w), h: Math.round(w / a), ar: a };
  }
  function create(o) {
    const doc = root.document, shade = o.shade, items = o.items || [];
    let cur = null;   // { it, ph, ar }
    const place = () => {
      if (!cur) return;
      const f = fit(cur.ar, root.innerWidth, root.innerHeight);
      cur.it.el.style.setProperty('--zoom-w', f.w + 'px'); cur.it.el.style.setProperty('--zoom-h', f.h + 'px');
    };
    function close(back) {
      if (!cur) return false;
      const { it, ph } = cur; cur = null;
      it.el.classList.remove('zoomed'); it.el.style.removeProperty('--zoom-w'); it.el.style.removeProperty('--zoom-h');
      if (ph && ph.parentNode) ph.parentNode.removeChild(ph);
      shade.hidden = true; shade.removeAttribute('data-name'); it.btn.setAttribute('aria-pressed', 'false'); it.btn.title = it.title;
      doc.removeEventListener('keydown', onKey, true); root.removeEventListener('resize', place);
      if (back !== false) try { it.btn.focus({ preventScroll: true }); } catch (e) { /* ignore */ }
      return true;
    }
    function open(it) {
      if (cur) { const same = cur.it === it; close(false); if (same) { try { it.btn.focus({ preventScroll: true }); } catch (e) { /* ignore */ } return false; } }
      const r = it.el.getBoundingClientRect(); if (!(r.width > 0 && r.height > 0)) return false;   // khung đang ẩn (vd. KARAOKE, ngăn Bàn LED đóng): không phóng
      let ph = null;
      if (root.getComputedStyle(it.el).position !== 'absolute') {   // khung nằm trong dòng chảy (Preview): để lại chỗ trống đúng cỡ, ngăn Bàn LED không nhảy
        ph = doc.createElement('div'); ph.className = 'zoomph'; ph.setAttribute('aria-hidden', 'true'); ph.style.cssText = 'flex:none;width:' + r.width + 'px;height:' + r.height + 'px';
        it.el.parentNode.insertBefore(ph, it.el);
      }
      cur = { it, ph, ar: r.width / r.height };
      it.el.classList.add('zoomed'); place(); shade.hidden = false; shade.setAttribute('data-name', it.name);
      it.btn.setAttribute('aria-pressed', 'true'); it.btn.title = 'Thu nhỏ khung ' + it.name + ' (Esc)';
      doc.addEventListener('keydown', onKey, true); root.addEventListener('resize', place);
      return true;
    }
    function onKey(e) { if (e.key === 'Escape' && cur) { e.preventDefault(); e.stopPropagation(); close(); } }
    for (const it of items) {
      it.title = it.btn.title;
      it.btn.addEventListener('click', e => { e.preventDefault(); e.stopPropagation(); if (cur && cur.it === it) close(); else open(it); });
    }
    shade.addEventListener('click', () => close());
    return { open, close, isOpen: () => !!cur, current: () => (cur ? cur.it.name : null) };
  }
  const api = { fit, create, MARGIN };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.ytpZoom = api;
})(typeof window !== 'undefined' ? window : globalThis);
