'use strict';
// S9.8b — chỉ ở bản nhúng: nhãn tiếng Việt (R19b). Đổi chữ hiển thị và chú thích, không đụng tên lớp/clip của người dùng.
(() => {
  if (!document.documentElement.classList.contains('embed')) return;
  const MAP = [[/Pause/g, 'Tạm dừng'], [/Resync:?/g, 'Đồng bộ lại'], [/\bBrowser\b/g, 'Kho'], [/\bMapping\b/g, 'Gán vùng'], [/\bLayer\b/g, 'Lớp'], [/Video FX/g, 'Hiệu ứng hình'],
    [/FX tổng/g, 'Hiệu ứng tổng'], [/Master opacity/g, 'Độ mờ tổng'], [/\bMaster\b/g, 'Tổng'], [/\bEffects\b/g, 'Hiệu ứng'], [/\bGenerators\b/g, 'Nền động'], [/\bSources\b/g, 'Nguồn'], [/\bColors\b/g, 'Màu'], [/\bFiles\b/g, 'Từ máy'],
    [/ \(Color\)/g, ''], [/ \(Distortion\)/g, ''], [/Distortion/g, 'Biến dạng'], [/Autopilot/g, 'Tự chạy'], [/Gõ nhịp/g, 'GÕ NHỊP'], [/Về nhịp 1/g, 'VỀ NHỊP 1']];
  const vi = s => MAP.reduce((x, [a, b]) => x.replace(a, b), s);
  const USER = '.cellbtn, option, .nm, .dtab, .dclip, #brwSrcList .bi, script, style';
  const text = n => { if (n.parentElement && !n.parentElement.closest(USER)) { const t = vi(n.nodeValue); if (t !== n.nodeValue) n.nodeValue = t; } };
  const attrs = e => { if (e.matches(USER)) return; for (const a of ['title', 'placeholder', 'aria-label']) { const v = e.getAttribute(a); if (v && vi(v) !== v) e.setAttribute(a, vi(v)); } };
  const walk = n => {
    if (n.nodeType === 3) return text(n);
    if (n.nodeType !== 1) return;
    attrs(n); for (const c of n.childNodes) walk(c);
  };
  walk(document.body);
  new MutationObserver(list => { for (const m of list) { if (m.type === 'childList') m.addedNodes.forEach(walk); else if (m.type === 'characterData') text(m.target); else attrs(m.target); } })
    .observe(document.body, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ['title', 'placeholder', 'aria-label'] });
})();
