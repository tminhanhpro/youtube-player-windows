'use strict';
/* global S, $, el, curLayers, rec, markDirty, redraw, endEdit, travel, drawTools:writable */
// U12.2b.b — bảng thuộc tính lớp chữ đang chọn: Cỡ chữ · Căn lề (trái/giữa/phải) · Đậm · Nghiêng. Màu chữ + kiểu tô + bóng/viền đã ở ô «Kiểu tô chữ» (tpl-paint.js), font ở ô font (tpl-font.js).
// Chung phạm vi với tpl-editor.js (như tpl-paint.js). Mỗi lần đổi đều ghi Hoàn tác (kéo thanh cỡ liên tục gộp thành 1 bước). Phần thuần (setSize/setAlign/setFlag) test bằng node.
(function (root) {
  const SIZE_MIN = 0.5, SIZE_MAX = 40, ALIGNS = [['left', 'Trái'], ['center', 'Giữa'], ['right', 'Phải']];   // trùng main/templates.js (size 0,5–40 % chiều cao khung)
  const r2 = n => Math.round(n * 100) / 100;
  /** Cỡ chữ (% chiều cao khung) kẹp 0,5–40, làm tròn 0,01. Không phải số -> sửa không đổi gì (trả false). Sửa tại chỗ. */
  function setSize(l, v) {
    if (!l || l.type !== 'text') return false;
    const n = typeof v === 'number' ? v : (typeof v === 'string' && v.trim() !== '' ? Number(v.replace(',', '.')) : NaN);
    if (!Number.isFinite(n)) return false;
    const s = r2(Math.min(SIZE_MAX, Math.max(SIZE_MIN, n)));
    if (l.size === s) return false;
    l.size = s; return true;
  }
  function setAlign(l, a) {
    if (!l || l.type !== 'text' || !ALIGNS.some(x => x[0] === a) || (l.align || 'center') === a) return false;
    l.align = a; return true;
  }
  /** Bật/tắt đậm, nghiêng hoặc CHỮ HOA (chỉ ghi true/false, như dữ liệu mẫu). */
  function setFlag(l, key, on) {
    if (!l || l.type !== 'text' || (key !== 'bold' && key !== 'italic' && key !== 'upper')) return false;
    if ((l[key] === true) === !!on) return false;
    l[key] = !!on; return true;
  }
  if (typeof module !== 'undefined' && module.exports) { module.exports = { SIZE_MIN, SIZE_MAX, ALIGNS, setSize, setAlign, setFlag }; return; }

  const box = el('div', ''); box.id = 'propBox'; box.hidden = true;
  box.style.cssText = 'display:flex;flex-direction:column;gap:6px;margin:8px 0';
  const r1 = el('div', ''); r1.style.cssText = 'display:flex;gap:6px;align-items:center';
  const rng = el('input', ''); rng.type = 'range'; rng.id = 'propSizeRange'; rng.min = SIZE_MIN; rng.max = 20; rng.step = 0.1; rng.style.flex = '1'; rng.setAttribute('aria-label', 'Cỡ chữ (kéo)');
  const num = el('input', ''); num.type = 'text'; num.id = 'propSize'; num.inputMode = 'decimal'; num.maxLength = 5; num.style.cssText = 'width:54px;text-align:center'; num.setAttribute('aria-label', 'Cỡ chữ (% chiều cao khung, 0,5–40)'); num.title = 'Cỡ chữ theo % chiều cao khung (0,5–40). Gõ xong bấm Enter.';
  r1.append(el('span', 'empty', 'Cỡ'), rng, num);
  const r2row = el('div', ''); r2row.style.cssText = 'display:flex;gap:6px;align-items:center;flex-wrap:wrap';
  const aBtns = ALIGNS.map(([v, t]) => { const b = el('button', 'lbtn', t); b.type = 'button'; b.dataset.align = v; b.id = 'propAlign-' + v; b.setAttribute('aria-pressed', 'false'); b.title = 'Căn lề ' + t.toLowerCase() + ' trong khung chữ'; return b; });
  const mk = (id, t) => { const lb = el('label', ''); const cb = el('input', ''); cb.type = 'checkbox'; cb.id = id; lb.append(cb, document.createTextNode(' ' + t)); return [lb, cb]; };
  const [bL, bold] = mk('propBold', 'Đậm'), [iL, ital] = mk('propItalic', 'Nghiêng'), [uL, upper] = mk('propUpper', 'CHỮ HOA');
  r2row.append(...aBtns, bL, iL, uL);
  box.append(el('div', 'empty', 'Thuộc tính chữ'), r1, r2row);
  // Phím trong bảng không lọt xuống trình soạn (mũi tên đang chỉnh thanh cỡ không được dời lớp). RIÊNG Ctrl+Z / Ctrl+Y (khi không gõ ô cỡ): gọi thẳng Hoàn tác/Làm lại của trình soạn,
  // vì bộ phím chung của trình soạn bỏ qua mọi ô nhập — vừa bấm Đậm xong mà không hoàn tác được thì khó chịu.
  box.addEventListener('keydown', e => {
    e.stopPropagation();
    if ((e.ctrlKey || e.metaKey) && !e.altKey && e.target !== num && /^[zy]$/i.test(e.key) && !S.drag && !S.edit && !S.play) { e.preventDefault(); travel(e.key.toLowerCase() === 'y' || e.shiftKey ? 1 : -1); }
  });
  ($('paintBox') || $('fontBox') || $('ltools')).after(box);

  const sel = () => (S.draft ? curLayers().find(l => l.id === S.sel && l.type === 'text') : null);
  const sizeText = v => String(v).replace('.', ',');
  function paint() {
    const l = sel(); box.hidden = !l; if (!l) return;
    const s = Number(l.size) > 0 ? Number(l.size) : 4;
    rng.value = Math.min(20, s); num.value = sizeText(s);
    for (const b of aBtns) b.setAttribute('aria-pressed', String((l.align || 'center') === b.dataset.align));
    bold.checked = l.bold === true; ital.checked = l.italic === true; upper.checked = l.upper === true;
    const off = !!S.play; for (const x of [rng, num, bold, ital, upper, ...aBtns]) x.disabled = off;
  }
  /** Chạy thử trên bản sao trước: không đổi gì thì không ghi Hoàn tác, không đánh dấu «đã sửa». Trả true nếu có đổi. */
  const change = (label, fn, key) => { const l = sel(); if (!l || S.play) return false; endEdit(true); if (fn(JSON.parse(JSON.stringify(l))) === false) { paint(); return false; } rec(label, key); fn(l); markDirty(); paint(); redraw(); return true; };
  rng.oninput = () => change('đổi cỡ chữ', l => setSize(l, rng.value), 'prop-size');
  const commitNum = () => { if (!sel()) return; change('đổi cỡ chữ', x => setSize(x, num.value)); paint(); };   // gõ bậy -> trả ô về cỡ hiện tại
  num.onchange = commitNum;
  num.onkeydown = e => { e.stopPropagation(); if (e.key === 'Enter') { e.preventDefault(); commitNum(); } else if (e.key === 'Escape') { e.preventDefault(); paint(); } };
  for (const b of aBtns) b.onclick = () => change('căn lề chữ', l => setAlign(l, b.dataset.align));
  bold.onchange = () => change('chữ đậm', l => setFlag(l, 'bold', bold.checked));
  ital.onchange = () => change('chữ nghiêng', l => setFlag(l, 'italic', ital.checked));
  upper.onchange = () => change('chữ hoa', l => setFlag(l, 'upper', upper.checked));
  const base = drawTools;
  drawTools = function () { base(); paint(); };
  root.tplPropsUi = { paint };
})(typeof window !== 'undefined' ? window : globalThis);
