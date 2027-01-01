'use strict';
// S9.1 (FULL/SMIX và KARAOKE bố cục mới): menu có mô tả đầy đủ. KARAOKE «Cổ điển» giữ chữ cũ (R15).
(function () {
  const menu = document.getElementById('modeMenu'); if (!menu) return;
  const DESC = {
    FULL: 'Đầy đủ: Preview, chuyển cảnh, màn chờ, file trên máy',
    KARAOKE: 'Chỉ tìm và chọn bài YouTube để hát',
    SMIX: 'Bàn 8 lớp chồng hình, mỗi lớp 1 danh sách file ra 1 vùng LED'
  };
  const rows = [...menu.querySelectorAll('.mitem[data-mode]')].map(b => ({ mode: b.dataset.mode, span: b.querySelector('span') })).filter(r => r.span);
  for (const r of rows) r.old = r.span.textContent;
  const draw = () => {
    const c = document.body.classList, k = c.contains('m-karaoke') && !c.contains('kn');   // bố cục KARAOKE mới dùng mô tả đầy đủ
    for (const r of rows) { const t = k ? r.old : DESC[r.mode] || r.old; if (r.span.textContent !== t) r.span.textContent = t; }
  };
  new MutationObserver(draw).observe(document.body, { attributes: true, attributeFilter: ['class'] });
  draw();
})();
