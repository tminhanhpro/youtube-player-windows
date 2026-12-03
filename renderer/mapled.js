'use strict';
// GĐ17.6 — Cửa sổ Map LED (cửa sổ riêng, mở từ menu Bàn LED ở 17.7 hoặc từ main).
// Soạn các "vùng" (giữa, cánh trái, cánh phải...) trong canvas LED: kéo/nhập số, snap 1 điểm ảnh, mũi tên dời 1 điểm ảnh.
// Lưu nhiều cấu hình có tên ("Sân khấu A"), chọn cấu hình đang dùng cho màn LED.
// Mọi sửa chỉ nằm trong BẢN NHÁP cho tới khi bấm Lưu. Bộ não ở main (getLedOutput / ledMapSave / ledMapRemove / setLedMapActive).
// Cửa sổ này KHÔNG đụng nhạc, hàng đợi, Bàn LED (R11).
const bridge = window.ytp;
const C = window.ytpMapLed;
const $ = id => document.getElementById(id);
const COLORS = ['#29b6f6', '#ffb74d', '#81c784', '#ba68c8', '#f06292', '#4db6ac', '#fff176', '#90a4ae'];

const S = { info: null, draft: null, base: '', isNew: false, sel: null, drag: null, k: 1, ask: null, delArm: 0, delTimer: 0, busy: false };
const zoneColor = z => COLORS[Math.max(0, S.draft.zones.findIndex(q => q.id === z.id)) % COLORS.length];
const curZone = () => (S.draft && S.draft.zones.find(z => z.id === S.sel)) || null;
const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
/** Có thay đổi so với lúc mở (bản mới chưa động vào thì chưa tính là đã sửa). Bản mới luôn cần Lưu dù chưa sửa: xem needSave(). */
const dirty = () => !!S.draft && C.canon(S.draft) !== S.base;
const needSave = () => !!S.draft && (S.isNew || dirty());
const savedMaps = () => (S.info && Array.isArray(S.info.maps) ? S.info.maps : []);
const activeId = () => (S.info && typeof S.info.active === 'string' ? S.info.active : '');

function say(t, bad) { const s = $('stMain'); s.textContent = t || ''; s.classList.toggle('bad', !!bad); }
function warn() {
  const w = [];
  const sc = S.info && S.info.scale && S.info.scale.warn;   // cảnh báo Scale chỉ hiện ở thanh cỡ canvas (một chỗ, R5)
  if (S.draft) { const p = C.overlapPairs(S.draft.zones); if (p.length) { const nm = id => (S.draft.zones.find(z => z.id === id) || {}).name || id; w.push('Chồng nhau: ' + p.slice(0, 3).map(q => nm(q[0]) + ' & ' + nm(q[1])).join(', ') + (p.length > 3 ? '…' : '') + ' (vẫn dùng được).'); } }
  $('stWarn').textContent = w.join('  ·  ');
  const crop = S.draft ? C.cropText(S.draft.canvas, S.info && S.info.scale && S.info.scale.display) : null;   // 17.10: theo canvas đang soạn
  $('scaleWarn').textContent = [sc, crop].filter(Boolean).join('  ·  ');
}

// ---------------------------------------------------------------- bản nháp
function setDraft(d, isNew) {
  S.draft = d; S.isNew = !!isNew; S.base = C.canon(d);
  S.sel = d.zones.length ? d.zones[0].id : null; S.drag = null; disarm();
  renderAll();
}
const touch = () => { renderBar(); warn(); };
/** Chạy fn ngay, hoặc hỏi trước nếu bản nháp đang có thay đổi chưa lưu (bỏ thay đổi thì mới chạy). */
function guard(fn, onCancel) {
  if (!dirty()) { fn(); return; }
  S.ask = { fn, onCancel };
  $('askText').textContent = 'Cấu hình "' + (S.draft.name || '') + '" có thay đổi chưa lưu.';
  $('ask').hidden = false; $('askYes').focus();
}
function askClose(run) { const a = S.ask; S.ask = null; $('ask').hidden = true; if (a) { if (run) a.fn(); else if (a.onCancel) a.onCancel(); } }

function openMap(id) {
  const m = savedMaps().find(x => x.id === id);
  if (!m) return false;
  setDraft(C.draftOf(m), false); say('Đã mở "' + m.name + '".');
  return true;
}
function newMap() {
  if (savedMaps().length >= C.MAX_MAPS) { say('Đã đủ ' + C.MAX_MAPS + ' cấu hình. Hãy xoá bớt một cấu hình trước.', true); return; }
  setDraft(C.newDraft(savedMaps()), true); say('Cấu hình mới (chưa lưu). Nhập tên rồi bấm Lưu.');
}

// ---------------------------------------------------------------- vẽ
function renderAll() { renderBar(); renderSize(); renderList(); renderForm(); layout(); warn(); }

function renderBar() {
  const d = S.draft, sel = $('mapSel'), act = activeId();
  sel.textContent = '';
  if (S.isNew) { const o = el('option', '', '(Mới, chưa lưu) ' + (d ? d.name : '')); o.value = d.id; sel.appendChild(o); }
  for (const m of savedMaps()) { const o = el('option', '', (m.id === act ? '● ' : '') + m.name + (d && !S.isNew && m.id === d.id && dirty() ? ' *' : '')); o.value = m.id; sel.appendChild(o); }
  if (d) sel.value = d.id;
  const ni = $('nameIn'); if (d && document.activeElement !== ni) ni.value = d.name;
  const saved = !!d && !S.isNew;
  $('bSave').disabled = !d || S.busy || !needSave();
  $('bSaveAs').disabled = !d || S.busy || savedMaps().length >= C.MAX_MAPS;
  $('bDel').disabled = !saved || S.busy;
  $('bDel').classList.toggle('armed', S.delArm > 0); $('bDel').textContent = S.delArm > 0 ? 'Bấm lần nữa để xoá' : 'Xoá';
  const isAct = saved && act === d.id;
  $('bUse').disabled = !d || S.busy; $('bUse').setAttribute('aria-pressed', isAct && !needSave() ? 'true' : 'false');
  $('bUse').textContent = isAct ? (needSave() ? 'Lưu và dùng' : 'Đang dùng ✓ (bấm để bỏ)') : (needSave() ? 'Lưu và dùng' : 'Dùng cấu hình này');
  $('bNew').disabled = S.busy;
}
function renderSize(force) {
  const d = S.draft; if (!d) return;
  const pr = $('preset'); pr.textContent = '';
  const cur = (S.info && S.info.presets || []).find(p => p.w === d.canvas.w && p.h === d.canvas.h);
  if (!cur) { const o = el('option', '', 'Tuỳ chọn'); o.value = ''; pr.appendChild(o); }
  for (const p of (S.info && S.info.presets) || []) { const o = el('option', '', p.name); o.value = p.id; pr.appendChild(o); }
  pr.value = cur ? cur.id : '';
  if (force || document.activeElement !== $('cw')) $('cw').value = d.canvas.w;
  if (force || document.activeElement !== $('ch')) $('ch').value = d.canvas.h;
}
function renderList() {
  const box = $('zlist'); box.textContent = '';
  const d = S.draft; if (!d) return;
  for (const z of d.zones) {
    const b = el('button', 'item nav'); b.type = 'button'; b.dataset.id = z.id; b.style.setProperty('--zc', zoneColor(z));
    b.setAttribute('aria-pressed', z.id === S.sel ? 'true' : 'false'); b.classList.toggle('sel', z.id === S.sel);
    b.appendChild(el('i')); b.appendChild(el('span', '', z.name)); b.appendChild(el('small', '', z.w + '×' + z.h));
    b.addEventListener('click', () => select(z.id, false));
    box.appendChild(b);
  }
  $('zAdd').disabled = d.zones.length >= C.MAX_ZONES;
}
function renderForm() {
  const z = curZone(), ids = ['zName', 'zX', 'zY', 'zW', 'zH'];
  for (const i of ids) { $(i).disabled = !z; $(i).classList.remove('bad'); }
  $('zFull').disabled = !z; $('zDel').disabled = !z || !S.draft || S.draft.zones.length <= 1;
  fillForm();
}
function fillForm() {
  const z = curZone(), ae = document.activeElement;
  const put = (id, v) => { if (ae !== $(id)) $(id).value = v; };
  put('zName', z ? z.name : ''); put('zX', z ? z.x : ''); put('zY', z ? z.y : ''); put('zW', z ? z.w : ''); put('zH', z ? z.h : '');
}
/** Đặt lại vị trí/cỡ mọi vùng theo thu phóng hiện tại; dựng lại các phần tử khi cấu trúc đổi. */
function layout(rebuild = true) {
  const d = S.draft, cvs = $('cvs'), wrap = $('wrap'); if (!d) return;
  S.k = C.fitScale(wrap.clientWidth - 44, wrap.clientHeight - 44, d.canvas);
  cvs.style.width = Math.round(d.canvas.w * S.k) + 'px'; cvs.style.height = Math.round(d.canvas.h * S.k) + 'px';
  $('dim').textContent = d.canvas.w + ' × ' + d.canvas.h + ' điểm ảnh  ·  thu nhỏ ' + Math.round(S.k * 100) + '%';
  if (rebuild || cvs.children.length !== d.zones.length) buildZones();
  for (const z of d.zones) placeZone(z);
}
function buildZones() {
  const cvs = $('cvs'); cvs.textContent = '';
  for (const z of S.draft.zones) {
    const e = el('div', 'zn nav'); e.dataset.id = z.id; e.tabIndex = 0; e.setAttribute('role', 'button');
    e.style.setProperty('--zc', zoneColor(z)); e.classList.toggle('sel', z.id === S.sel);
    e.appendChild(el('div', 'lb'));
    if (z.id === S.sel) for (const h of ['nw', 'n', 'ne', 'w', 'e', 'sw', 's', 'se']) { const hd = el('div', 'hd'); hd.dataset.h = h; e.appendChild(hd); }
    e.addEventListener('pointerdown', ev => startDrag(ev, z.id));
    e.addEventListener('focus', () => { if (S.sel !== z.id) select(z.id, true); });
    cvs.appendChild(e);
  }
}
function placeZone(z) {
  const e = $('cvs').querySelector('.zn[data-id="' + z.id + '"]'); if (!e) return;
  const k = S.k; e.style.left = z.x * k + 'px'; e.style.top = z.y * k + 'px'; e.style.width = z.w * k + 'px'; e.style.height = z.h * k + 'px';
  const lb = e.firstChild; lb.textContent = z.name; const sm = el('small', '', z.x + ',' + z.y + ' · ' + z.w + '×' + z.h); lb.appendChild(sm);
  e.setAttribute('aria-label', z.name + ': x ' + z.x + ', y ' + z.y + ', ' + z.w + ' × ' + z.h);
}
/** Chọn vùng. focusNode: đưa phím vào đúng vùng (mũi tên dời vùng ngay); dựng lại các phần tử nên phải đặt focus lại sau khi dựng. */
function select(id, focusNode) {
  if (S.sel === id) return;
  S.sel = id; renderList(); renderForm(); layout(true);
  if (focusNode) { const e = $('cvs').querySelector('.zn[data-id="' + id + '"]'); if (e) e.focus({ preventScroll: true }); }
}

// ---------------------------------------------------------------- sửa vùng
function setZone(id, z) {
  const i = S.draft.zones.findIndex(q => q.id === id); if (i < 0) return;
  S.draft.zones[i] = z; placeZone(z); fillForm(); touch();
  const it = $('zlist').querySelector('.item[data-id="' + id + '"] small'); if (it) it.textContent = z.w + '×' + z.h;
}
function startDrag(ev, id) {
  if (ev.button !== 0 || !S.draft) return;
  const hd = ev.target.closest && ev.target.closest('.hd');
  if (S.sel !== id) select(id, false);
  const z = S.draft.zones.find(q => q.id === id), node = $('cvs').querySelector('.zn[data-id="' + id + '"]');
  if (!z || !node) return;
  ev.preventDefault();
  S.drag = { id, mode: hd ? hd.dataset.h : 'move', sx: ev.clientX, sy: ev.clientY, z0: { ...z }, pid: ev.pointerId, node, moved: false };
  try { node.setPointerCapture(ev.pointerId); } catch (e) { /* ignore */ }
  node.focus({ preventScroll: true });
}
function onMove(ev) {
  const d = S.drag; if (!d || ev.pointerId !== d.pid) return;
  const size = S.draft.canvas, dx = Math.round((ev.clientX - d.sx) / S.k), dy = Math.round((ev.clientY - d.sy) / S.k);
  const thr = 6 / S.k, tg = C.snapTargets(S.draft.zones, d.id, size);
  let r;
  if (d.mode === 'move') { r = C.moveZone(d.z0, dx, dy, size); if (!ev.altKey) r = C.clampZone(C.snapMove(r, tg, thr), size); }
  else { r = C.resizeZone(d.z0, d.mode, dx, dy, size); if (!ev.altKey) r = C.snapResize(r, d.mode, tg, thr, size); }
  if (r.x !== d.z0.x || r.y !== d.z0.y || r.w !== d.z0.w || r.h !== d.z0.h) d.moved = true;
  setZone(d.id, r);
}
function endDrag(ev, cancel) {
  const d = S.drag; if (!d || (ev && ev.pointerId !== d.pid)) return;
  S.drag = null; try { d.node.releasePointerCapture(d.pid); } catch (e) { /* ignore */ }
  if (cancel) { setZone(d.id, d.z0); say('Đã huỷ thao tác kéo.'); }
}
function commitField(id, key) {
  const z = curZone(); if (!z) return;
  const inp = $(id);
  if (key === 'name') {
    const n = C.cleanName(inp.value, z.name); setZone(z.id, { ...z, name: n }); inp.value = n; renderList(); return;
  }
  const v = Number(inp.value);
  if (!Number.isFinite(v) || inp.value.trim() === '') { inp.classList.add('bad'); fillForm(); inp.value = z[key]; say('Nhập một số nguyên (điểm ảnh).', true); return; }
  inp.classList.remove('bad');
  const size = S.draft.canvas, n = { ...z, [key]: Math.round(v) };
  const r = (key === 'x' || key === 'y') ? C.clampZone(n, size) : C.resizeZone(z, 'se', n.w - z.w, n.h - z.h, size);
  setZone(z.id, r); inp.value = r[key];
  if (r[key] !== Math.round(v)) say('Đã kẹp vào trong canvas (' + key.toUpperCase() + ' = ' + r[key] + ').');
}
function addZone() {
  const z = C.newZone(S.draft.zones, S.draft.canvas);
  if (!z) { say('Tối đa ' + C.MAX_ZONES + ' vùng.', true); return; }
  S.draft.zones.push(z); S.sel = z.id; renderList(); renderForm(); layout(true); touch(); say('Đã thêm "' + z.name + '".');
}
function delZone() {
  const d = S.draft, z = curZone(); if (!z || d.zones.length <= 1) return;
  const i = d.zones.findIndex(q => q.id === z.id); d.zones.splice(i, 1);
  S.sel = d.zones[Math.min(i, d.zones.length - 1)].id; renderList(); renderForm(); layout(true); touch(); say('Đã xoá "' + z.name + '".');
}
function fullZone() { const z = curZone(); if (z) setZone(z.id, { ...z, x: 0, y: 0, w: S.draft.canvas.w, h: S.draft.canvas.h }); }
function canvasChange(w, h) {
  const r = C.resizeCanvas(S.draft, w, h);
  if (r === S.draft) { say('Nhập số điểm ảnh hợp lệ cho cỡ canvas.', true); renderSize(true); return; }
  S.draft = r; renderSize(true); renderList(); renderForm(); layout(true); touch();
  if (r.canvas.w !== Math.round(Number(w)) || r.canvas.h !== Math.round(Number(h))) say('Cỡ đã được giới hạn về ' + r.canvas.w + ' × ' + r.canvas.h + '.');
}

// ---------------------------------------------------------------- lưu / xoá / dùng
function disarm() { S.delArm = 0; clearTimeout(S.delTimer); }
/** Dữ liệu từ main đã đúng dạng chưa: bản Map hỏng bị bỏ để không làm hỏng giao diện. */
function cleanInfo(i) {
  const ok = m => m && typeof m === 'object' && typeof m.id === 'string' && typeof m.name === 'string' && m.canvas && Number.isFinite(m.canvas.w) && Number.isFinite(m.canvas.h)
    && Array.isArray(m.zones) && m.zones.every(z => z && typeof z.id === 'string' && typeof z.name === 'string' && [z.x, z.y, z.w, z.h].every(Number.isFinite));
  return { ...i, maps: Array.isArray(i.maps) ? i.maps.filter(ok) : [], active: typeof i.active === 'string' ? i.active : '', presets: Array.isArray(i.presets) ? i.presets.filter(p => p && typeof p.id === 'string' && typeof p.name === 'string' && Number.isFinite(p.w) && Number.isFinite(p.h)) : [] };
}
function absorb(info) { if (info && typeof info === 'object') S.info = cleanInfo(info); return info; }
async function save(asNew) {
  if (!S.draft || S.busy) return null;
  S.busy = true; renderBar();
  const draft = C.draftOf(S.draft); draft.name = C.cleanName(draft.name, 'Cấu hình');
  if (asNew) { draft.id = C.newMapId(savedMaps()); }
  let r = null;
  try { r = await bridge.call('ledMapSave', [draft]); } catch (e) { r = null; }
  S.busy = false;
  if (!r || r.error) {
    say(r && r.error === 'FULL' ? 'Đã đủ ' + C.MAX_MAPS + ' cấu hình. Hãy xoá bớt một cấu hình rồi lưu lại.' : 'Không lưu được cấu hình (dữ liệu không hợp lệ).', true);
    if (r) absorb(r); renderBar(); return null;
  }
  absorb(r);
  const m = savedMaps().find(x => x.id === r.saved);
  if (m) { S.draft = C.draftOf(m); S.isNew = false; S.base = C.canon(S.draft); if (!S.draft.zones.some(z => z.id === S.sel)) S.sel = S.draft.zones[0].id; }
  renderAll(); say('Đã lưu "' + (m ? m.name : draft.name) + '".');
  return m || null;
}
async function removeMap() {
  if (!S.draft || S.isNew || S.busy) return;
  if (S.delArm === 0) { S.delArm = 1; clearTimeout(S.delTimer); S.delTimer = setTimeout(() => { disarm(); renderBar(); }, 4000); renderBar(); return; }
  disarm(); S.busy = true; renderBar();
  const name = S.draft.name; let r = null;
  try { r = await bridge.call('ledMapRemove', [S.draft.id]); } catch (e) { r = null; }
  S.busy = false;
  if (!r || r.error) { say('Không xoá được cấu hình.', true); if (r) absorb(r); renderBar(); return; }
  absorb(r);
  const next = activeId() && savedMaps().find(m => m.id === activeId()) || savedMaps()[0];
  if (next) setDraft(C.draftOf(next), false); else setDraft(C.newDraft([]), true);
  say('Đã xoá "' + name + '".');
}
async function useMap() {
  if (!S.draft || S.busy) return;
  const wasDirty = needSave(); let id = S.draft.id;
  if (!wasDirty && activeId() === id) {   // đang dùng -> bỏ
    S.busy = true; renderBar(); let r = null; try { r = await bridge.call('setLedMapActive', ['']); } catch (e) { r = null; }
    S.busy = false; if (r && !r.error) { absorb(r); say('Đã bỏ cấu hình: màn LED theo cỡ trong Cài đặt.'); } else say('Không đổi được cấu hình đang dùng.', true);
    renderBar(); return;
  }
  if (wasDirty) { const m = await save(false); if (!m) return; id = m.id; }
  S.busy = true; renderBar();
  let r = null; try { r = await bridge.call('setLedMapActive', [id]); } catch (e) { r = null; }
  S.busy = false;
  if (!r || r.error) { say('Không đổi được cấu hình đang dùng.', true); if (r) absorb(r); renderBar(); return; }
  absorb(r); renderBar(); say('Màn LED đang dùng "' + S.draft.name + '".');
}

// ---------------------------------------------------------------- sự kiện
$('mapSel').addEventListener('change', () => { const id = $('mapSel').value; if (S.draft && id === S.draft.id) return; renderBar(); guard(() => openMap(id)); });   // trả hộp chọn về bản đang mở ngay; chỉ đổi khi đã trả lời
$('nameIn').addEventListener('input', () => { if (!S.draft) return; S.draft.name = $('nameIn').value; touch(); });
$('nameIn').addEventListener('blur', () => { if (!S.draft) return; const n = C.cleanName($('nameIn').value, S.draft.name || 'Cấu hình'); S.draft.name = n; $('nameIn').value = n; renderBar(); });
$('nameIn').addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); $('nameIn').blur(); } });
$('bNew').addEventListener('click', () => guard(newMap));
$('bSave').addEventListener('click', () => save(false));
$('bSaveAs').addEventListener('click', () => save(true));
$('bDel').addEventListener('click', removeMap);
$('bUse').addEventListener('click', useMap);
$('askYes').addEventListener('click', () => askClose(true));
$('askNo').addEventListener('click', () => askClose(false));
$('preset').addEventListener('change', () => { const p = ((S.info && S.info.presets) || []).find(x => x.id === $('preset').value); if (p) canvasChange(p.w, p.h); });
for (const id of ['cw', 'ch']) {
  $(id).addEventListener('change', () => canvasChange($('cw').value, $('ch').value));
  $(id).addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); canvasChange($('cw').value, $('ch').value); } });
}
for (const [id, key] of [['zName', 'name'], ['zX', 'x'], ['zY', 'y'], ['zW', 'w'], ['zH', 'h']]) {
  $(id).addEventListener('change', () => commitField(id, key));
  $(id).addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); commitField(id, key); } });
}
$('zAdd').addEventListener('click', addZone);
$('zDel').addEventListener('click', delZone);
$('zFull').addEventListener('click', fullZone);
window.addEventListener('pointermove', onMove);
window.addEventListener('pointerup', e => endDrag(e, false));
window.addEventListener('pointercancel', e => endDrag(e, true));
window.addEventListener('resize', () => layout(false));
if (typeof ResizeObserver === 'function') new ResizeObserver(() => layout(false)).observe($('wrap'));

document.addEventListener('keydown', e => {
  if (e.key === 'Escape') {
    if (S.drag) { e.preventDefault(); endDrag(null, true); return; }
    if (S.ask) { e.preventDefault(); askClose(false); return; }
    return;
  }
  if ((e.ctrlKey || e.metaKey) && (e.key === 's' || e.key === 'S')) { e.preventDefault(); if (!$('bSave').disabled) save(false); return; }
  const t = e.target, tag = t && t.tagName;
  if (tag === 'INPUT' || tag === 'SELECT' || tag === 'TEXTAREA' || tag === 'BUTTON') return;
  if (S.ask || S.drag || !S.draft) return;
  const z = curZone(); if (!z) return;
  if (e.key === 'Delete') { e.preventDefault(); delZone(); return; }
  const st = C.keyStep(e.key, e.shiftKey, e.altKey);
  if (!st) return;
  e.preventDefault();
  setZone(z.id, st.resize ? C.resizeByKey(z, st, S.draft.canvas) : C.moveZone(z, st.dx, st.dy, S.draft.canvas));
});

// đóng cửa sổ khi còn thay đổi chưa lưu: main sẽ hỏi (will-prevent-unload)
window.addEventListener('beforeunload', e => { if (dirty()) { e.preventDefault(); e.returnValue = false; } });

// ---------------------------------------------------------------- nhận dữ liệu từ main
bridge.on('led-output', info => {
  if (!info || typeof info !== 'object' || !Array.isArray(info.maps)) return;
  const ci = cleanInfo(info); if (ci.maps.length !== info.maps.length) return;   // dữ liệu hỏng: bỏ cả gói, giữ nguyên màn đang soạn
  S.info = ci;
  const cur = S.draft && !S.isNew ? savedMaps().find(m => m.id === S.draft.id) : null;
  if (S.draft && !S.isNew && !cur) {   // bản đang mở đã bị xoá từ nơi khác
    guard(() => { const n = savedMaps()[0]; if (n) setDraft(C.draftOf(n), false); else setDraft(C.newDraft([]), true); }, () => { S.isNew = true; S.base = ''; renderBar(); });
    return;
  }
  if (cur && !dirty() && C.canon(C.draftOf(cur)) !== S.base) { setDraft(C.draftOf(cur), false); return; }   // nơi khác sửa bản này, mình chưa sửa gì -> theo bản mới
  renderBar(); renderSize(); warn();
});
(async () => {
  let info = null; try { info = await bridge.call('getLedOutput'); } catch (e) { /* ignore */ }
  S.info = info && typeof info === 'object' ? cleanInfo(info) : { maps: [], active: '', presets: [], scale: null };
  const first = savedMaps().find(m => m.id === activeId()) || savedMaps()[0];
  if (first) setDraft(C.draftOf(first), false); else setDraft(C.newDraft([]), true);
  say(first ? 'Đang mở "' + first.name + '".' : 'Chưa có cấu hình nào. Soạn vùng rồi bấm Lưu.');
  window.__mapledReady = true;
})();
