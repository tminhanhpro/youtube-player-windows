'use strict';
/* global S, $, el, curLayers, rec, markDirty, redraw, endEdit, travel, drawTools:writable */
// U12.2b.d.b.2 — bảng «Thuộc tính hình ảnh» cho lớp ảnh đang chọn: Cách đặt (Vừa khung/Phủ kín/Kéo giãn) · Bo góc · Độ mờ · Xoay.
// Chung phạm vi với tpl-editor.js (như tpl-props.js). Mỗi lần đổi đều ghi Hoàn tác (kéo thanh liên tục gộp thành 1 bước). Phần thuần (setFit/setRadius/setOpacity/setRotate) test bằng node.
(function (root) {
  const FITS = [['contain', 'Vừa khung'], ['cover', 'Phủ kín'], ['fill', 'Kéo giãn']];          // trùng main/templates.js (FITS)
  const RADIUS_MAX = 50, ROT_MIN = -180, ROT_MAX = 180;                                         // trùng main/templates.js (radius 0–50, rotate −180…180)
  const rd = (n, d) => { const k = Math.pow(10, d); return Math.round(n * k) / k; };
  const parse = v => (typeof v === 'number' ? v : (typeof v === 'string' && v.trim() !== '' ? Number(v.replace(',', '.')) : NaN));
  const isImg = l => !!l && l.type === 'image';
  /** Đổi cách đặt ảnh. Giá trị lạ hoặc không đổi -> false. Sửa tại chỗ. */
  function setFit(l, f) {
    if (!isImg(l) || !FITS.some(x => x[0] === f) || (l.fit || 'contain') === f) return false;
    l.fit = f; return true;
  }
  /** Bo góc 0–50 (%), làm tròn 0,01; không phải số -> false. */
  function setRadius(l, v) {
    const n = parse(v); if (!isImg(l) || !Number.isFinite(n)) return false;
    const s = rd(Math.min(RADIUS_MAX, Math.max(0, n)), 2); if ((Number(l.radius) || 0) === s) return false;
    l.radius = s; return true;
  }
  /** Độ mờ NHẬP THEO % (0–100) -> ghi 0–1, làm tròn 0,01. */
  function setOpacity(l, pct) {
    const n = parse(pct); if (!isImg(l) || !Number.isFinite(n)) return false;
    const s = rd(Math.min(100, Math.max(0, n)) / 100, 2), cur = l.opacity == null ? 1 : Number(l.opacity);
    if (cur === s) return false;
    l.opacity = s; return true;
  }
  /** Xoay −180…180 độ, làm tròn 0,1. */
  function setRotate(l, v) {
    const n = parse(v); if (!isImg(l) || !Number.isFinite(n)) return false;
    const s = rd(Math.min(ROT_MAX, Math.max(ROT_MIN, n)), 1); if ((Number(l.rotate) || 0) === s) return false;
    l.rotate = s; return true;
  }
  if (typeof module !== 'undefined' && module.exports) { module.exports = { FITS, RADIUS_MAX, ROT_MIN, ROT_MAX, setFit, setRadius, setOpacity, setRotate }; return; }

  const box = el('div', ''); box.id = 'imgBox'; box.hidden = true;
  box.style.cssText = 'display:flex;flex-direction:column;gap:6px;margin:8px 0';
  const fitRow = el('div', ''); fitRow.style.cssText = 'display:flex;gap:6px;align-items:center;flex-wrap:wrap';
  const fBtns = FITS.map(([v, t]) => { const b = el('button', 'lbtn', t); b.type = 'button'; b.dataset.fit = v; b.id = 'imgFit-' + v; b.setAttribute('aria-pressed', 'false'); b.title = 'Cách đặt ảnh trong khung của lớp: ' + t.toLowerCase(); return b; });
  fitRow.append(el('span', 'empty', 'Cách đặt'), ...fBtns);
  /** Một hàng «nhãn · thanh kéo · ô gõ». */
  const row = (label, key, min, max, step, unit, tip) => {
    const r = el('div', ''); r.style.cssText = 'display:flex;gap:6px;align-items:center';
    const rng = el('input', ''); rng.type = 'range'; rng.id = 'img' + key + 'Range'; rng.min = min; rng.max = max; rng.step = step; rng.style.flex = '1'; rng.setAttribute('aria-label', label + ' (kéo)');
    const num = el('input', ''); num.type = 'text'; num.id = 'img' + key; num.inputMode = 'decimal'; num.maxLength = 6; num.style.cssText = 'width:54px;text-align:center'; num.setAttribute('aria-label', label + ' (' + unit + ')'); num.title = tip;
    const lab = el('span', 'empty', label); lab.style.minWidth = '56px';
    r.append(lab, rng, num); return { r, rng, num };
  };
  const R = row('Bo góc', 'Radius', 0, RADIUS_MAX, 0.5, '% — 0 đến 50', 'Bo góc ảnh: 0 = vuông, 50 = tròn/bầu dục'), O = row('Độ mờ', 'Opacity', 0, 100, 1, '% — 0 đến 100', 'Độ rõ của ảnh: 100 = rõ hoàn toàn'),
    A = row('Xoay', 'Rotate', ROT_MIN, ROT_MAX, 1, 'độ — −180 đến 180', 'Xoay ảnh quanh tâm, đơn vị độ');
  box.append(el('div', 'empty', 'Thuộc tính hình ảnh'), fitRow, R.r, O.r, A.r);
  // Phím trong bảng không lọt xuống trình soạn; Ctrl+Z / Ctrl+Y (khi không gõ ô số) gọi thẳng Hoàn tác/Làm lại — như bảng «Thuộc tính chữ».
  box.addEventListener('keydown', e => {
    e.stopPropagation();
    if ((e.ctrlKey || e.metaKey) && !e.altKey && ![R.num, O.num, A.num].includes(e.target) && /^[zy]$/i.test(e.key) && !S.drag && !S.edit && !S.play) { e.preventDefault(); travel(e.key.toLowerCase() === 'y' || e.shiftKey ? 1 : -1); }
  });
  ($('imgBoxAnchor') || $('propBox') || $('paintBox') || $('fontBox') || $('ltools')).after(box);

  const sel = () => (S.draft ? curLayers().find(l => l.id === S.sel && l.type === 'image') : null);
  const txt = v => String(v).replace('.', ',');
  function paint() {
    const l = sel(); box.hidden = !l; if (!l) return;
    for (const b of fBtns) b.setAttribute('aria-pressed', String((l.fit || 'contain') === b.dataset.fit));
    const rad = Number(l.radius) || 0, op = Math.round((l.opacity == null ? 1 : Number(l.opacity)) * 100), rot = Number(l.rotate) || 0;
    R.rng.value = rad; R.num.value = txt(rad); O.rng.value = op; O.num.value = String(op); A.rng.value = rot; A.num.value = txt(rot);
    const off = !!S.play; for (const x of [R.rng, R.num, O.rng, O.num, A.rng, A.num, ...fBtns]) x.disabled = off;
  }
  /** Chạy thử trên bản sao trước: không đổi gì thì không ghi Hoàn tác, không «đã sửa». Trả true nếu có đổi. */
  const change = (label, fn, key) => { const l = sel(); if (!l || S.play) return false; endEdit(true); if (fn(JSON.parse(JSON.stringify(l))) === false) { paint(); return false; } rec(label, key); fn(l); markDirty(); paint(); redraw(); return true; };
  const wire = (X, label, fn, key) => {
    X.rng.oninput = () => change(label, l => fn(l, X.rng.value), key);
    const commit = () => { if (!sel()) return; change(label, l => fn(l, X.num.value)); paint(); };               // gõ bậy -> trả ô về giá trị hiện tại
    X.num.onchange = commit;
    X.num.onkeydown = e => { e.stopPropagation(); if (e.key === 'Enter') { e.preventDefault(); commit(); } else if (e.key === 'Escape') { e.preventDefault(); paint(); } };
  };
  wire(R, 'đổi bo góc ảnh', setRadius, 'img-radius'); wire(O, 'đổi độ mờ ảnh', setOpacity, 'img-opacity'); wire(A, 'xoay ảnh', setRotate, 'img-rotate');
  for (const b of fBtns) b.onclick = () => change('đổi cách đặt ảnh', l => setFit(l, b.dataset.fit));
  const base = drawTools;
  drawTools = function () { base(); paint(); };
  root.tplImgPropsUi = { paint };
})(typeof window !== 'undefined' ? window : globalThis);
