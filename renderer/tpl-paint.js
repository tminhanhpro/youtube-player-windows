'use strict';
/* global S, $, el, curLayers, rec, markDirty, redraw, endEdit, drawTools:writable */
// U12.4 — kiểu tô chữ cho lớp chữ đang chọn: Một màu · Ánh kim vàng · Ánh kim bạc · Vàng hồng · Gradient 2 màu, kèm Bóng nhẹ / Viền nhẹ.
// Chung phạm vi với tpl-editor.js (như tpl-font.js). Mỗi lần đổi đều ghi Hoàn tác. Cách vẽ nằm ở renderer/tpl.js (paintCss) nên LED, Preview, PNG giống nhau.
(function (root) {
  const CHOICES = [['solid', 'Một màu'], ['gold', 'Ánh kim vàng'], ['silver', 'Ánh kim bạc'], ['rose', 'Vàng hồng'], ['grad', 'Gradient 2 màu']];
  /** Đổi kiểu tô của lớp (thuần, sửa tại chỗ). Chọn ánh kim lần đầu thì bật sẵn bóng + viền nhẹ; về Một màu thì bỏ trường thừa. */
  function setPaint(l, paint) {
    if (!l || l.type !== 'text' || !CHOICES.some(c => c[0] === paint)) return false;
    const was = l.paint || 'solid';
    if (was === paint) return false;
    if (paint === 'solid') { delete l.paint; delete l.color2; delete l.gradAngle; return true; }
    l.paint = paint;
    if (paint === 'grad') { if (!l.color2) l.color2 = '#ffd27a'; if (l.gradAngle == null) l.gradAngle = 90; }
    else { delete l.color2; delete l.gradAngle; }
    if (was === 'solid' && paint !== 'grad') { l.shadow = true; l.edge = true; }
    return true;
  }
  if (typeof module !== 'undefined' && module.exports) { module.exports = { CHOICES, setPaint }; return; }

  const box = el('div', ''); box.id = 'paintBox'; box.hidden = true;
  box.style.cssText = 'display:flex;flex-direction:column;gap:6px;margin:8px 0';
  const kind = el('select', ''); kind.id = 'paintKind'; kind.setAttribute('aria-label', 'Kiểu tô chữ');
  for (const [v, t] of CHOICES) { const o = el('option', '', t); o.value = v; kind.appendChild(o); }
  const row = el('div', ''); row.style.cssText = 'display:flex;gap:6px;align-items:center;flex-wrap:wrap';
  const c1 = el('input', ''); c1.type = 'color'; c1.id = 'paintC1'; c1.title = 'Màu chữ (màu đầu của gradient)';
  const c2 = el('input', ''); c2.type = 'color'; c2.id = 'paintC2'; c2.title = 'Màu cuối của gradient';
  const mk = (id, t) => { const lb = el('label', ''); const cb = el('input', ''); cb.type = 'checkbox'; cb.id = id; lb.append(cb, document.createTextNode(' ' + t)); return [lb, cb]; };
  const [shL, sh] = mk('paintShadow', 'Bóng nhẹ'), [edL, ed] = mk('paintEdge', 'Viền nhẹ');
  row.append(c1, c2, shL, edL);
  box.append(el('div', 'empty', 'Kiểu tô chữ'), kind, row);
  box.addEventListener('keydown', e => e.stopPropagation());
  ($('fontBox') || $('ltools')).after(box);

  const sel = () => (S.draft ? curLayers().find(l => l.id === S.sel && l.type === 'text') : null);
  const hex6 = v => (/^#[0-9a-f]{6}$/i.test(v || '') ? v : /^#[0-9a-f]{8}$/i.test(v || '') ? v.slice(0, 7) : '#ffffff');
  function paint() {
    const l = sel(); box.hidden = !l; if (!l) return;
    const p = l.paint || 'solid';
    kind.value = p; c1.value = hex6(l.color); c2.value = hex6(l.color2 || '#ffd27a');
    c1.hidden = !(p === 'solid' || p === 'grad'); c2.hidden = p !== 'grad';
    sh.checked = l.shadow === true; ed.checked = l.edge === true;
    const off = !!S.play; for (const x of [kind, c1, c2, sh, ed]) x.disabled = off;
  }
  const change = (label, fn) => { const l = sel(); if (!l || S.play) return; endEdit(true); rec(label); if (fn(l) === false) return; markDirty(); paint(); redraw(); };
  kind.onchange = () => { const l = sel(); if (!l || (l.paint || 'solid') === kind.value) return; change('đổi kiểu tô chữ', x => setPaint(x, kind.value)); };
  c1.onchange = () => change('đổi màu chữ', l => { l.color = c1.value; });
  c2.onchange = () => change('đổi màu gradient', l => { l.color2 = c2.value; });
  sh.onchange = () => change('bóng chữ', l => { l.shadow = sh.checked; });
  ed.onchange = () => change('viền chữ', l => { if (ed.checked) l.edge = true; else delete l.edge; });
  const base = drawTools;
  drawTools = function () { base(); paint(); };
  root.tplPaintUi = { paint };
})(typeof window !== 'undefined' ? window : globalThis);
