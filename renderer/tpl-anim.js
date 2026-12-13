'use strict';
/* global S, $, el, curLayers, rec, markDirty, redraw:writable, endEdit, drawTools:writable, say, bridge, playChain:writable, loadTemplate:writable, keepFocus */
// U12.4b.c — trong trình soạn mẫu: ô «Hiệu ứng xuất hiện» cho lớp đang chọn (kiểu · trễ · thời lượng · lặp), ô «Nền động» cho cả mẫu
// (một LED FX phủ + mật độ + tốc độ) và nút «✦ Xem hiệu ứng» phát lại cảnh đang xem có chuyển động. Mọi thay đổi đều ghi Hoàn tác.
// Chung phạm vi với tpl-editor.js (như tpl-font.js / tpl-paint.js). Khung soạn vẫn đứng yên (animate:false); chỉ ô xem hiệu ứng chạy động.
(function (root) {
  const CHOICES = [['none', 'Không'], ['fade', 'Mờ dần'], ['slide-left', 'Trượt vào từ trái'], ['slide-right', 'Trượt vào từ phải'], ['slide-up', 'Trượt lên (từ dưới)'],
    ['slide-down', 'Trượt xuống (từ trên)'], ['zoom', 'Phóng to'], ['type', 'Gõ chữ'], ['glow', 'Sáng rực'], ['shimmer', 'Vệt sáng quét qua']];
  const TEXT_ONLY = ['type', 'shimmer'];
  const DENSITY = [[0.5, 'Thưa'], [1, 'Vừa'], [1.5, 'Dày']], SPEED = [[0.6, 'Chậm'], [1, 'Vừa'], [1.6, 'Nhanh']];
  const ID_OK = /^[A-Za-z0-9_-]{1,40}$/;
  const clamp = (v, lo, hi, d) => { const n = Number(v); return Number.isFinite(n) ? Math.round(Math.min(hi, Math.max(lo, n))) : d; };
  const choicesFor = type => CHOICES.filter(c => type === 'text' || !TEXT_ONLY.includes(c[0]));
  /** Đổi hiệu ứng của lớp (thuần, sửa tại chỗ). patch = {in?, delay?, dur?, loop?} (ms). 'none' / kiểu chỉ cho chữ trên lớp hình -> bỏ trường. Trả true nếu có đổi. */
  function setAnim(l, patch) {
    if (!l || (l.type !== 'text' && l.type !== 'shape' && l.type !== 'image') || !patch) return false;
    const was = JSON.stringify(l.anim || null), cur = l.anim || { in: 'none', delay: 0, dur: 1000, loop: false };
    const kind = patch.in !== undefined ? patch.in : cur.in;
    if (!CHOICES.some(c => c[0] === kind) || kind === 'none' || (l.type !== 'text' && TEXT_ONLY.includes(kind))) delete l.anim;
    else l.anim = { in: kind, delay: clamp(patch.delay !== undefined ? patch.delay : cur.delay, 0, 20000, clamp(cur.delay, 0, 20000, 0)), dur: clamp(patch.dur !== undefined ? patch.dur : cur.dur, 100, 10000, clamp(cur.dur, 100, 10000, 1000)), loop: patch.loop !== undefined ? patch.loop === true : cur.loop === true };
    return JSON.stringify(l.anim || null) !== was;
  }
  /** Đổi nền động của mẫu (thuần). patch = {fxId?, density?, speed?}; fxId '' = bỏ nền động. Giá trị 1 (mặc định) không ghi. Giữ màu nếu mẫu đã có. */
  function setAmbient(t, patch) {
    if (!t || !patch) return false;
    const was = JSON.stringify(t.ambient || null), cur = t.ambient || { fxId: '', params: {} };
    const fxId = patch.fxId !== undefined ? String(patch.fxId) : cur.fxId;
    if (!ID_OK.test(fxId)) delete t.ambient;
    else {
      const params = Object.assign({}, cur.params || {});
      for (const [k, lo, hi] of [['density', 0.25, 2], ['speed', 0.2, 3]]) {
        if (patch[k] === undefined) continue;
        const n = Number(patch[k]); if (!Number.isFinite(n) || n === 1) delete params[k]; else params[k] = Math.min(hi, Math.max(lo, n));
      }
      t.ambient = { fxId, params };
    }
    return JSON.stringify(t.ambient || null) !== was;
  }
  if (typeof module !== 'undefined' && module.exports) { module.exports = { CHOICES, TEXT_ONLY, DENSITY, SPEED, choicesFor, setAnim, setAmbient }; return; }

  const css = document.createElement('style');
  css.textContent = '.abox{display:flex;flex-direction:column;gap:6px;margin:8px 0}.abox[hidden]{display:none}.abox .row{display:flex;gap:6px;align-items:center;flex-wrap:wrap}.abox input.num{width:52px;text-align:center}' +
    '.abox select,.abox input.num{background:var(--panel2);color:var(--fg);border:1px solid var(--border);border-radius:6px;padding:3px 5px;font:inherit;font-size:13px}.abox label{font-size:13px;color:var(--txt2)}' +
    'body.playing #sFx,body.playing .abox{pointer-events:none;opacity:.45}#sFx[aria-pressed=true]{border-color:var(--gold);color:var(--gold)}';
  document.head.appendChild(css);
  const mkSel = (id, label, opts) => { const s = el('select', ''); s.id = id; s.setAttribute('aria-label', label); for (const [v, t] of opts) { const o = el('option', '', t); o.value = String(v); s.appendChild(o); } return s; };
  const mkNum = (id, title) => { const i = el('input', 'num'); i.type = 'text'; i.inputMode = 'decimal'; i.maxLength = 5; i.autocomplete = 'off'; i.spellcheck = false; i.id = id; i.title = title + '. Gõ xong bấm Enter.'; i.setAttribute('aria-label', title); i.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); i.blur(); } }); return i; };
  const lab = (t, x) => { const l = el('label', ''); l.append(document.createTextNode(t + ' '), x); return l; };

  // ---- ô hiệu ứng của lớp đang chọn
  const box = el('div', 'abox'); box.id = 'animBox'; box.hidden = true;
  const kind = mkSel('animKind', 'Hiệu ứng xuất hiện của lớp', CHOICES);
  const dly = mkNum('animDelay', 'Trễ (giây) so với lúc cảnh hiện, 0–20'), dur = mkNum('animDur', 'Thời lượng hiệu ứng (giây), 0,1–10');
  const loop = el('input', ''); loop.type = 'checkbox'; loop.id = 'animLoop';
  const r1 = el('div', 'row'); r1.append(lab('Trễ', dly), lab('Dài', dur));
  const loopL = el('label', ''); loopL.append(loop, document.createTextNode(' Lặp lại'));
  box.append(el('div', 'empty', 'Hiệu ứng xuất hiện'), kind, r1, loopL);
  // ---- ô nền động của cả mẫu
  const amb = el('div', 'abox'); amb.id = 'ambBox'; amb.hidden = true;
  const ambKind = mkSel('ambKind', 'Nền động của mẫu', [['', 'Không có nền động']]);
  const FX = root.ytpFx, list = FX && typeof FX.overlayList === 'function' ? FX.overlayList().filter(d => !d.tab) : [];
  const groups = new Map(); for (const d of list) { if (!groups.has(d.group)) groups.set(d.group, []); groups.get(d.group).push(d); }
  for (const [g, items] of groups) { const og = el('optgroup', ''); og.label = g; for (const d of items) { const o = el('option', '', d.name); o.value = d.id; og.appendChild(o); } ambKind.appendChild(og); }
  const lost = el('option', '', ''); lost.hidden = true;
  const ambDen = mkSel('ambDensity', 'Mật độ nền động', DENSITY), ambSpd = mkSel('ambSpeed', 'Tốc độ nền động', SPEED);
  const r2 = el('div', 'row'); r2.append(lab('Mật độ', ambDen), lab('Tốc độ', ambSpd));
  amb.append(el('div', 'empty', 'Nền động của mẫu (chỉ chạy khi phát thật và khi Xem hiệu ứng)'), ambKind, r2);
  for (const b of [box, amb]) b.addEventListener('keydown', e => e.stopPropagation());
  ($('paintBox') || $('fontBox') || $('ltools')).after(box);
  $('layers').appendChild(amb);

  const selLayer = () => (S.draft ? curLayers().find(l => l.id === S.sel && (l.type === 'text' || l.type === 'shape' || l.type === 'image')) : null);
  const sec = ms => String(Math.round(ms / 100) / 10).replace('.', ',');
  const near = (arr, v) => arr.reduce((b, x) => (Math.abs(x[0] - v) < Math.abs(b[0] - v) ? x : b))[0];
  function paintAnim() {
    const l = selLayer(); box.hidden = !l; if (!l) return;
    const allowed = choicesFor(l.type).map(c => c[0]);
    for (const o of kind.options) { o.hidden = !allowed.includes(o.value); o.disabled = o.hidden; }
    const a = l.anim || { in: 'none', delay: 0, dur: 1000, loop: false };
    kind.value = allowed.includes(a.in) ? a.in : 'none'; dly.value = sec(a.delay || 0); dur.value = sec(a.dur || 1000); loop.checked = a.loop === true;
    const off = !!S.play; kind.disabled = off; for (const x of [dly, dur, loop]) x.disabled = off || kind.value === 'none';
  }
  function paintAmb() {
    amb.hidden = !S.draft; if (!S.draft) return;
    const a = S.draft.ambient, id = a && a.fxId ? a.fxId : '';
    if (id && !list.some(d => d.id === id)) { lost.value = id; lost.textContent = 'Không còn trong app: ' + id; lost.hidden = false; if (!lost.parentNode) ambKind.appendChild(lost); } else if (lost.parentNode) lost.remove();
    ambKind.value = id;
    const p = (a && a.params) || {};
    ambDen.value = String(near(DENSITY, p.density == null ? 1 : p.density)); ambSpd.value = String(near(SPEED, p.speed == null ? 1 : p.speed));
    const off = !!S.play; ambKind.disabled = off; ambDen.disabled = ambSpd.disabled = off || !id;
  }
  /** Thử trên bản sao trước: không đổi gì thì không ghi Hoàn tác. */
  function change(label, target, fn) {
    if (!target || S.play) return;
    const probe = JSON.parse(JSON.stringify(target)); if (!fn(probe)) { paintAnim(); paintAmb(); return; }
    endEdit(true); rec(label); fn(target); markDirty(); paintAnim(); paintAmb(); redraw();
  }
  const secIn = (inp, lo, hi) => { const n = Number(String(inp.value).replace(',', '.')); return Number.isFinite(n) && n >= lo && n <= hi ? Math.round(n * 1000) : null; };
  kind.onchange = () => change('đổi hiệu ứng lớp', selLayer(), l => setAnim(l, { in: kind.value }));
  dly.onchange = () => { const v = secIn(dly, 0, 20); if (v == null) { say('Trễ phải từ 0 đến 20 giây.', true); paintAnim(); return; } change('đổi trễ hiệu ứng', selLayer(), l => setAnim(l, { delay: v })); };
  dur.onchange = () => { const v = secIn(dur, 0.1, 10); if (v == null) { say('Thời lượng phải từ 0,1 đến 10 giây.', true); paintAnim(); return; } change('đổi thời lượng hiệu ứng', selLayer(), l => setAnim(l, { dur: v })); };
  loop.onchange = () => change('lặp hiệu ứng', selLayer(), l => setAnim(l, { loop: loop.checked }));
  ambKind.onchange = () => change('đổi nền động', S.draft, t => setAmbient(t, { fxId: ambKind.value }));
  ambDen.onchange = () => change('mật độ nền động', S.draft, t => setAmbient(t, { density: Number(ambDen.value) }));
  ambSpd.onchange = () => change('tốc độ nền động', S.draft, t => setAmbient(t, { speed: Number(ambSpd.value) }));

  // ---- «✦ Xem hiệu ứng»: một khung phụ có chuyển động phủ lên khung soạn, chạy cảnh đang xem đúng thời gian của cảnh rồi tự tắt
  const btn = el('button', 'lbtn', '✦ Xem hiệu ứng'); btn.id = 'sFx'; btn.type = 'button'; btn.setAttribute('aria-pressed', 'false');
  btn.title = 'Phát lại cảnh đang xem có hiệu ứng chữ và nền động, hết thời gian cảnh thì tự tắt (Esc hoặc bấm vào khung để dừng)';
  $('sPlay').after(btn);
  let fxv = null;
  function stopFx(msg) {
    if (!fxv) return; const v = fxv; fxv = null; clearTimeout(v.timer);
    try { v.tp.destroy(); } catch (e) { /* bỏ qua */ } v.box.remove();
    btn.setAttribute('aria-pressed', 'false'); btn.textContent = '✦ Xem hiệu ứng';
    if (msg) say(msg);
  }
  async function startFx() {
    if (!S.draft || S.play || S.drag || fxv) return;
    endEdit(true);
    const vb = el('div', ''); vb.id = 'fxView'; vb.style.cssText = 'position:absolute;inset:0;z-index:4;cursor:pointer;background:#000';
    vb.addEventListener('pointerdown', e => { e.preventDefault(); e.stopPropagation(); stopFx('Đã dừng xem hiệu ứng.'); });
    $('stage').appendChild(vb);
    const v = { box: vb, tp: root.createTpl(vb, { loop: false, animate: true }), timer: null }; fxv = v;
    btn.setAttribute('aria-pressed', 'true'); btn.textContent = '■ Dừng xem';
    let t = S.draft;
    if (S.filled) { try { t = (await bridge.call('tplResolve', [S.draft])) || S.draft; } catch (e) { t = S.draft; } }
    if (fxv !== v) return;
    await v.tp.apply(t); if (fxv !== v) return;
    v.tp.go(S.scene);
    const ms = Math.max(20, ((S.draft.scenes[S.scene] && S.draft.scenes[S.scene].ms) || 8000) * (S.timeScale || 1));
    v.timer = setTimeout(() => stopFx('Đã xem xong hiệu ứng cảnh ' + (S.scene + 1) + '.'), ms);
    say('Đang xem hiệu ứng cảnh ' + (S.scene + 1) + (S.draft.ambient ? ' (có nền động)' : '') + ' · Esc hoặc bấm vào khung để dừng');
  }
  btn.onclick = () => { if (fxv) stopFx('Đã dừng xem hiệu ứng.'); else startFx(); if (typeof keepFocus === 'function') keepFocus(); };
  window.addEventListener('keydown', e => { if (fxv && e.key === 'Escape') { e.preventDefault(); e.stopImmediatePropagation(); stopFx('Đã dừng xem hiệu ứng.'); } }, true);
  // mọi việc vẽ lại / phát thử / mở mẫu khác đều tắt ô xem trước
  const baseRedraw = redraw; redraw = function () { stopFx(); return baseRedraw.apply(this, arguments); };
  const basePlay = playChain; playChain = function () { stopFx(); return basePlay.apply(this, arguments); };
  const baseLoad = loadTemplate; loadTemplate = function () { stopFx(); return baseLoad.apply(this, arguments); };
  const base = drawTools;
  drawTools = function () { base(); paintAnim(); paintAmb(); btn.disabled = !S.draft; };
  root.tplAnimUi = { paintAnim, paintAmb, startFx, stopFx, viewing: () => !!fxv, view: () => (fxv ? fxv.tp : null) };
})(typeof window !== 'undefined' ? window : globalThis);
