'use strict';
// GĐ17.6 — Cửa sổ Map LED (cửa sổ riêng, mở từ menu Bàn LED ở 17.7 hoặc từ main).
// Soạn các "vùng" (giữa, cánh trái, cánh phải...) trong canvas LED: kéo/nhập số, snap 1 điểm ảnh, mũi tên dời 1 điểm ảnh.
// Lưu nhiều cấu hình có tên ("Sân khấu A"), chọn cấu hình đang dùng cho màn LED.
// Mọi sửa chỉ nằm trong BẢN NHÁP cho tới khi bấm Lưu. Bộ não ở main (getLedOutput / ledMapSave / ledMapRemove / setLedMapActive).
// Cửa sổ này KHÔNG đụng nhạc, hàng đợi, Bàn LED (R11).
const bridge = window.ytp;
const C = window.ytpMapLed;
const CB = window.sledCabin;
const XP = window.sledMapExport;   // U7.7: bộ vẽ PNG sơ đồ (renderer/mapexport.js)
const TP = window.ytpTestPat;   // U7.6: danh sách lớp hiệu chuẩn (renderer/testpat.js)   // U7.5: cabin LED & raster (renderer/cabin.js)
const $ = id => document.getElementById(id);
const COLORS = ['#29b6f6', '#ffb74d', '#81c784', '#ba68c8', '#f06292', '#4db6ac', '#fff176', '#90a4ae'];

const S = { info: null, pf: null, draft: null, base: '', isNew: false, sel: null, drag: null, k: 1, ask: null, delArm: 0, delTimer: 0, busy: false, splitArm: '', splitTimer: 0, zoom: 'fit', ruler: false, grid: 0,
  group: new Set(), lock: new Set(), hist: C.histNew(), keyT: 0, marq: null };   // U7.3.b: nhóm chọn nhiều · vùng khoá (chỉ phiên này) · lịch sử Hoàn tác · chọn khung
const zoneColor = z => COLORS[Math.max(0, S.draft.zones.findIndex(q => q.id === z.id)) % COLORS.length];
const curZone = () => (S.draft && S.draft.zones.find(z => z.id === S.sel)) || null;
// ---- U7.3.b: chọn nhiều · khoá · lịch sử
/** id các vùng đang chọn: cả nhóm (≥ 2) hoặc một vùng. */
const selIds = () => (S.group.size >= 2 ? [...S.group] : (S.sel ? [S.sel] : []));
const isLocked = id => S.lock.has(id);
const snap = () => C.snapOf(S.draft);
const pushHist = b => { C.histPush(S.hist, b); S.keyT = 0; };
/** Sau một thao tác: nếu canvas/vùng đã đổi so với ảnh chụp `b` (chụp trước khi sửa) thì ghi vào lịch sử Hoàn tác. */
function commitHist(b) { if (S.draft && snap() !== b) { pushHist(b); renderBar(); } }
/** Bọc một thao tác sửa: tự chụp trước và ghi lịch sử sau. */
const hist = fn => (...a) => { if (!S.draft) return undefined; const b = snap(); const r = fn(...a); commitHist(b); return r; };
/** Bỏ id không còn tồn tại khỏi nhóm/khoá/vùng chọn. */
function prune() {
  const ids = new Set(S.draft.zones.map(z => z.id));
  for (const id of [...S.group]) if (!ids.has(id)) S.group.delete(id);
  for (const id of [...S.lock]) if (!ids.has(id)) S.lock.delete(id);
  if (S.group.size < 2) S.group.clear();
  if (!ids.has(S.sel)) S.sel = S.draft.zones.length ? S.draft.zones[0].id : null;
  if (S.group.size && !S.group.has(S.sel)) S.sel = [...S.group][0];
}
const refresh = () => { prune(); renderList(); renderForm(); layout(true); touch(); };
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
  S.sel = d.zones.length ? d.zones[0].id : null; S.drag = null; S.marq = null; S.group = new Set(); S.lock = new Set(); S.hist = C.histNew(); S.keyT = 0; disarm(); S.splitArm = '';
  renderAll(); cabRender(false);   // U7.5: nút «Đặt làm cỡ canvas» cần có bản nháp
}
const touch = () => { renderBar(); warn(); calSync(); pfSchedule(); };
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
function renderAll() { renderBar(); renderSize(); renderList(); renderForm(); layout(); warn(); cmRender(); outRender(); }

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
  $('bUse').textContent = isAct ? (needSave() ? 'Lưu và dùng bộ này' : 'Đang dùng ✓ (bấm để bỏ)') : (needSave() ? 'Lưu và dùng bộ này' : 'Dùng cấu hình này');   // U7.8: một cú bấm = Lưu rồi dùng cho màn LED
  $('bNew').disabled = S.busy;
  $('bUndo').disabled = !d || !S.hist.undo.length; $('bRedo').disabled = !d || !S.hist.redo.length;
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
    const on = z.id === S.sel || S.group.has(z.id);
    b.setAttribute('aria-pressed', on ? 'true' : 'false'); b.classList.toggle('sel', on);
    b.appendChild(el('i')); b.appendChild(el('span', '', (isLocked(z.id) ? '🔒 ' : '') + z.name)); b.appendChild(el('small', '', z.w + '×' + z.h));
    b.addEventListener('click', ev => (ev.shiftKey ? toggleGroup(z.id) : select(z.id, false)));
    const row = el('div', 'zrow'), i = d.zones.indexOf(z); row.appendChild(b);
    for (const [act, text, tip, off] of [['lock', isLocked(z.id) ? '🔒' : '🔓', 'Khoá / mở khoá vùng', false], ['eye', '👁', 'Ẩn / hiện vùng khi soạn (không lưu)', false], ['up', '▲', 'Đưa vùng lên trên', i === 0], ['down', '▼', 'Đưa vùng xuống dưới', i === d.zones.length - 1]]) {
      const x = el('button', 'zmini nav', text); x.type = 'button'; x.dataset.act = act; x.title = tip; x.setAttribute('aria-label', tip + ': ' + z.name); x.disabled = off;
      x.addEventListener('click', () => { if (act === 'lock') { select(z.id, false); toggleLock(); } else if (act === 'up') moveZone(z.id, -1); else if (act === 'down') moveZone(z.id, 1); else box.dispatchEvent(new CustomEvent('zeye', { detail: z.id })); });
      row.appendChild(x);
    }
    box.appendChild(row);
  }
  $('zAdd').disabled = d.zones.length >= C.MAX_ZONES;
}
function renderForm() {
  const z = curZone(), ids = ['zName', 'zX', 'zY', 'zW', 'zH'], multi = S.group.size >= 2, lk = !!z && isLocked(z.id);
  for (const i of ids) { $(i).disabled = !z || multi || (lk && i !== 'zName'); $(i).classList.remove('bad'); }
  const sel = selIds(), free = sel.filter(id => !isLocked(id)).length, all = sel.length > 0 && sel.every(isLocked);
  $('zShape').disabled = !z || !free;
  $('zFull').disabled = !z || multi || lk; $('zDel').disabled = !z || !S.draft || !free || free >= S.draft.zones.length;
  $('zHead').textContent = multi ? 'ĐANG CHỌN ' + S.group.size + ' VÙNG' : 'VÙNG ĐANG CHỌN';
  $('zLock').disabled = !z; $('zLock').setAttribute('aria-pressed', all ? 'true' : 'false');
  $('zLock').textContent = all ? '🔓 Mở khoá' : multi ? '🔒 Khoá ' + sel.length + ' vùng' : '🔒 Khoá vùng';
  for (const id of ['aLeft', 'aHC', 'aRight', 'aTop', 'aVM', 'aBottom']) $(id).disabled = free < 2;
  for (const id of ['dH', 'dV']) $(id).disabled = free < 3;
  fillForm(); calSync();
}
function fillForm() {
  const z = curZone(), ae = document.activeElement;
  const put = (id, v) => { if (ae !== $(id)) $(id).value = v; };
  put('zName', z ? z.name : ''); put('zX', z ? z.x : ''); put('zY', z ? z.y : ''); put('zW', z ? z.w : ''); put('zH', z ? z.h : '');
  if (ae !== $('zShape')) $('zShape').value = z ? C.shapeOf(z) : 'rect';
}
/** Đặt lại vị trí/cỡ mọi vùng theo thu phóng hiện tại; dựng lại các phần tử khi cấu trúc đổi. */
function layout(rebuild = true) {
  const d = S.draft, cvs = $('cvs'), wrap = $('wrap'); if (!d) return;
  const fit = C.fitScale(wrap.clientWidth - 44, wrap.clientHeight - 44, d.canvas);
  S.k = S.zoom === 'fit' ? fit : C.clampZoom(S.zoom, d.canvas) / 100;
  const cw = Math.round(d.canvas.w * S.k), chh = Math.round(d.canvas.h * S.k);
  cvs.style.width = cw + 'px'; cvs.style.height = chh + 'px'; $('box').style.width = cw + 'px'; $('box').style.height = chh + 'px';
  const pct = Math.round(S.k * 100);
  $('dim').textContent = d.canvas.w + ' × ' + d.canvas.h + ' điểm ảnh  ·  ' + (pct < 100 ? 'thu nhỏ ' : pct > 100 ? 'phóng to ' : 'đúng cỡ ') + pct + '%';
  if (rebuild || cvs.children.length !== d.zones.length) buildZones();
  for (const z of d.zones) placeZone(z);
  renderView();
}
// ---------------------------------------------------------------- U7.3.a công cụ xem: zoom · thước · lưới
function renderView() {
  const d = S.draft; if (!d) return;
  const k = S.k, fit = S.zoom === 'fit';
  $('vPct').textContent = fit ? 'Vừa ' + Math.round(k * 100) + '%' : Math.round(k * 100) + '%';
  $('vFit').setAttribute('aria-pressed', fit ? 'true' : 'false'); $('v11').setAttribute('aria-pressed', !fit && Math.round(k * 100) === 100 ? 'true' : 'false');
  $('vOut').disabled = Math.round(k * 100) <= C.ZOOM_LEVELS[0]; $('vIn').disabled = Math.round(k * 100) >= C.zoomMax(d.canvas);
  $('vRuler').setAttribute('aria-pressed', S.ruler ? 'true' : 'false'); $('vGrid').value = String(S.grid);
  const g = $('grid'), s = S.grid;
  if (!s || s * k < 4) g.style.display = 'none';
  else {
    g.style.display = 'block'; g.style.width = $('cvs').style.width; g.style.height = $('cvs').style.height; g.style.backgroundSize = (s * k) + 'px ' + (s * k) + 'px';
    g.style.backgroundImage = 'linear-gradient(to right,rgba(255,255,255,.16) 1px,transparent 1px),linear-gradient(to bottom,rgba(255,255,255,.16) 1px,transparent 1px)';
  }
  const rx = $('rulX'), ry = $('rulY'); rx.hidden = ry.hidden = !S.ruler;
  if (S.ruler) {
    const step = C.rulerStep(k);
    const fill = (box, len, horiz) => { box.textContent = ''; for (const v of C.rulerTicks(len, step)) { const e = el('span', 'tk', String(v)); e.style[horiz ? 'left' : 'top'] = (v * k) + 'px'; box.appendChild(e); } };
    fill(rx, d.canvas.w, true); fill(ry, d.canvas.h, false);
  }
  cabGridView();
}
/** Đổi zoom ('fit' hoặc số %), giữ nguyên điểm đang ở giữa khung nhìn. */
function setZoom(z) {
  if (!S.draft) return;
  const pan = $('pan'), fx = (pan.scrollLeft + pan.clientWidth / 2) / Math.max(1, pan.scrollWidth), fy = (pan.scrollTop + pan.clientHeight / 2) / Math.max(1, pan.scrollHeight);
  S.zoom = z === 'fit' ? 'fit' : C.clampZoom(z, S.draft.canvas);
  layout(false);
  pan.scrollLeft = fx * pan.scrollWidth - pan.clientWidth / 2; pan.scrollTop = fy * pan.scrollHeight - pan.clientHeight / 2;
}
const zoomBy = dir => { if (S.draft) setZoom(C.zoomStep(S.k * 100, dir, S.draft.canvas)); };
function buildZones() {
  const cvs = $('cvs'); cvs.textContent = '';
  for (const z of S.draft.zones) {
    const e = el('div', 'zn nav'); e.dataset.id = z.id; e.tabIndex = 0; e.setAttribute('role', 'button');
    e.style.setProperty('--zc', zoneColor(z)); e.classList.toggle('sel', z.id === S.sel); e.classList.toggle('ms', S.group.has(z.id)); e.classList.toggle('lk', isLocked(z.id));
    e.appendChild(el('div', 'lb')); e.appendChild(el('div', 'shp'));   // U7.4: lớp tô hình (cắt theo clip-path), khung chữ nhật vẫn là thứ để kéo/đổi cỡ
    if (z.id === S.sel && S.group.size < 2 && !isLocked(z.id)) for (const h of ['nw', 'n', 'ne', 'w', 'e', 'sw', 's', 'se']) { const hd = el('div', 'hd'); hd.dataset.h = h; e.appendChild(hd); }
    e.addEventListener('pointerdown', ev => startDrag(ev, z.id));
    e.addEventListener('focus', () => { if (S.sel !== z.id && !S.group.has(z.id)) select(z.id, true); });
    cvs.appendChild(e);
  }
}
function placeZone(z) {
  const e = $('cvs').querySelector('.zn[data-id="' + z.id + '"]'); if (!e) return;
  const k = S.k; e.style.left = z.x * k + 'px'; e.style.top = z.y * k + 'px'; e.style.width = z.w * k + 'px'; e.style.height = z.h * k + 'px';
  const sh = C.shapeOf(z), shp = e.querySelector('.shp'); e.classList.toggle('shaped', sh !== 'rect'); if (shp) shp.style.clipPath = window.sledZoneShape.clipPath(sh);
  const lb = e.firstChild; lb.textContent = (isLocked(z.id) ? '🔒 ' : '') + z.name; const sm = el('small', '', z.x + ',' + z.y + ' · ' + z.w + '×' + z.h); lb.appendChild(sm);
  e.setAttribute('aria-label', (isLocked(z.id) ? 'khoá, ' : '') + z.name + ': x ' + z.x + ', y ' + z.y + ', ' + z.w + ' × ' + z.h);
  stackLabels();
}
/** Nhãn hai vùng đụng nhau (vd «Toàn màn» và «Vùng 2» cùng góc trên-trái): nhãn của vùng đứng sau lùi xuống dưới nhãn trước. */
function stackLabels() {
  const used = [], range = document.createRange();
  for (const z of S.draft.zones) {
    const e = $('cvs').querySelector('.zn[data-id="' + z.id + '"]'); if (!e || e.style.visibility === 'hidden') continue;
    const lb = e.firstChild; lb.style.top = '';
    const box = lb.getBoundingClientRect(); range.selectNodeContents(lb);
    const right = Math.min(range.getBoundingClientRect().right, box.right);
    let y = box.top, hit;
    const dots = [...$('cvs').querySelectorAll('.hd')].filter(h => h.parentNode !== e).map(h => h.getBoundingClientRect());   // chấm đổi cỡ của vùng khác cũng không được che chữ
    const busy = used.concat(dots);
    while ((hit = busy.find(u => box.left < u.right && right > u.left && y < u.bottom && y + box.height > u.top))) y = hit.bottom + 1;
    if (y > box.top) lb.style.top = (2 + y - box.top) + 'px';
    used.push({ left: box.left, right, top: y, bottom: y + box.height });
  }
}
/** Chọn vùng. focusNode: đưa phím vào đúng vùng (mũi tên dời vùng ngay); dựng lại các phần tử nên phải đặt focus lại sau khi dựng. */
function select(id, focusNode) {
  if (S.sel === id && S.group.size < 2) return;
  S.sel = id; S.group.clear(); renderList(); renderForm(); layout(true);
  if (focusNode) { const e = $('cvs').querySelector('.zn[data-id="' + id + '"]'); if (e) e.focus({ preventScroll: true }); }
}

/** Chọn nhiều: đặt cả nhóm `ids` (≥ 2 thì thành nhóm), `primary` là vùng chính (hiện số trong ô X/Y/Rộng/Cao khi chọn một). */
function setGroup(ids, primary) {
  const valid = ids.filter(i => S.draft.zones.some(z => z.id === i)); if (!valid.length) return;
  S.group = valid.length >= 2 ? new Set(valid) : new Set(); S.sel = primary && valid.includes(primary) ? primary : valid[valid.length - 1];
  renderList(); renderForm(); layout(true);
  if (valid.length >= 2) say('Đã chọn ' + valid.length + ' vùng: dời cùng lúc, căn chỉnh bằng khối CĂN CHỈNH. Esc để chọn lại một vùng.');
}
/** Shift + bấm: thêm/bớt một vùng khỏi vùng đang chọn (luôn giữ ít nhất một vùng). */
function toggleGroup(id) {
  if (!S.draft) return;
  const cur = new Set(selIds());
  if (cur.has(id)) { if (cur.size > 1) cur.delete(id); } else cur.add(id);
  setGroup([...cur], cur.has(id) ? id : null);
}
function toggleLock() {
  const ids = selIds(); if (!ids.length) return;
  const all = ids.every(isLocked);
  for (const id of ids) { if (all) S.lock.delete(id); else S.lock.add(id); }
  renderList(); renderForm(); layout(true);
  say(all ? 'Đã mở khoá ' + ids.length + ' vùng.' : 'Đã khoá ' + ids.length + ' vùng: không dời/đổi cỡ/xoá được. Khoá chỉ để khỏi lỡ tay, không lưu vào cấu hình (mở lại là mở khoá).');
}

/** U7.4: đặt hình cho mọi vùng đang chọn (trừ vùng khoá). Chữ nhật = bỏ khoá `shape` (dữ liệu y như cũ). Có Hoàn tác. */
function setShape(v) {
  const d = S.draft; if (!d) return;
  const sh = window.sledZoneShape.normShape(v), ids = selIds().filter(id => !isLocked(id));
  if (!ids.length) { say('Vùng đang khoá: bấm L để mở khoá rồi mới đổi hình được.', true); fillForm(); return; }
  const b = snap(); let n = 0;
  for (const id of ids) {
    const z = d.zones.find(q => q.id === id); if (!z || C.shapeOf(z) === sh) continue;
    const o = { ...z }; if (sh === 'rect') delete o.shape; else o.shape = sh;
    setZone(id, o); n++;
  }
  commitHist(b);
  const nm = (C.ZONE_SHAPES.find(s => s.id === sh) || {}).name || sh;
  say(n ? 'Đã đặt hình "' + nm + '" cho ' + n + ' vùng. Hình nằm gọn trong khung chữ nhật của vùng.' : 'Vùng đã có hình "' + nm + '".');
}
// ---------------------------------------------------------------- sửa vùng
function setZone(id, z) {
  const i = S.draft.zones.findIndex(q => q.id === id); if (i < 0) return;
  S.draft.zones[i] = z; placeZone(z); fillForm(); touch();
  const it = $('zlist').querySelector('.item[data-id="' + id + '"] small'); if (it) it.textContent = z.w + '×' + z.h;
}
function startDrag(ev, id) {
  if (ev.button !== 0 || !S.draft) return;
  if (ev.shiftKey) { ev.preventDefault(); toggleGroup(id); return; }   // Shift + bấm: thêm/bớt khỏi vùng chọn
  const grp = S.group.size >= 2 && S.group.has(id);
  const hd = !grp && ev.target.closest && ev.target.closest('.hd');
  if (!grp && (S.sel !== id || S.group.size)) select(id, false);
  const z = S.draft.zones.find(q => q.id === id), node = $('cvs').querySelector('.zn[data-id="' + id + '"]');
  if (!z || !node) return;
  ev.preventDefault();
  const ids = grp ? [...S.group] : [id];
  if (ids.some(isLocked)) { say((grp ? 'Có vùng đang khoá' : 'Vùng đang khoá') + ': bấm L để mở khoá rồi mới dời/đổi cỡ được.', true); node.focus({ preventScroll: true }); return; }
  S.drag = { id, ids, mode: grp ? 'group' : hd ? hd.dataset.h : 'move', sx: ev.clientX, sy: ev.clientY, z0: { ...z }, zs0: grp ? S.draft.zones.map(q => ({ ...q })) : null, b: snap(), pid: ev.pointerId, node, moved: false };
  try { node.setPointerCapture(ev.pointerId); } catch (e) { /* ignore */ }
  node.focus({ preventScroll: true });
}
function onMove(ev) {
  const d = S.drag; if (!d || ev.pointerId !== d.pid) return;
  const size = S.draft.canvas, dx = Math.round((ev.clientX - d.sx) / S.k), dy = Math.round((ev.clientY - d.sy) / S.k);
  const thr = 6 / S.k;
  if (d.mode === 'group') {   // dời cả nhóm: khung bao hít lưới/mép, cả nhóm đi cùng một độ dời
    const bb = C.bbox(d.zs0, d.ids); let r = C.moveZone(bb, dx, dy, size);
    if (!ev.altKey && !S.noSnap) { if (S.grid && !S.cabOn) r = C.gridSnapMove(r, S.grid, size); r = C.clampZone(C.snapMove(r, C.snapTargets(d.zs0.filter(q => !d.ids.includes(q.id)), '', size), thr), size); if (S.cabOn) r = CB.snapMove(r, S.cab.cabin, size); }
    d.moved = r.x !== bb.x || r.y !== bb.y;
    S.draft.zones = C.moveGroup(d.zs0, d.ids, r.x - bb.x, r.y - bb.y, size);
    for (const q of S.draft.zones) if (d.ids.includes(q.id)) placeZone(q);
    fillForm(); touch(); return;
  }
  const tg = C.snapTargets(S.draft.zones, d.id, size);
  let r;
  if (d.mode === 'move') { r = C.moveZone(d.z0, dx, dy, size); if (!ev.altKey && !S.noSnap) { if (S.grid && !S.cabOn) r = C.gridSnapMove(r, S.grid, size); r = C.clampZone(C.snapMove(r, tg, thr), size); if (S.cabOn) r = CB.snapMove(r, S.cab.cabin, size); } }
  else { r = C.resizeZone(d.z0, d.mode, dx, dy, size); if (!ev.altKey && !S.noSnap) { if (S.grid && !S.cabOn) r = C.gridSnapResize(r, d.mode, S.grid, size); r = C.snapResize(r, d.mode, tg, thr, size); if (S.cabOn) r = CB.snapResize(r, d.mode, S.cab.cabin, size, C.MIN_ZONE); } }
  if (r.x !== d.z0.x || r.y !== d.z0.y || r.w !== d.z0.w || r.h !== d.z0.h) d.moved = true;
  setZone(d.id, r);
}
function endDrag(ev, cancel) {
  const d = S.drag; if (!d || (ev && ev.pointerId !== d.pid)) return;
  S.drag = null; try { d.node.releasePointerCapture(d.pid); } catch (e) { /* ignore */ }
  if (cancel) {
    if (d.zs0) { S.draft.zones = d.zs0; for (const q of S.draft.zones) placeZone(q); fillForm(); touch(); } else setZone(d.id, d.z0);
    say('Đã huỷ thao tác kéo.'); return;
  }
  if (d.moved) commitHist(d.b);
}
function commitField0(id, key) {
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
function addZone0() {
  const z = C.newZone(S.draft.zones, S.draft.canvas);
  if (!z) { say('Tối đa ' + C.MAX_ZONES + ' vùng.', true); return; }
  S.draft.zones.push(z); S.sel = z.id; S.group.clear(); renderList(); renderForm(); layout(true); touch(); say('Đã thêm "' + z.name + '".');
}
function delZone() {
  const d = S.draft; if (!d) return;
  const ids = selIds().filter(id => !isLocked(id));
  if (!ids.length) { say('Vùng đang khoá: bấm L để mở khoá rồi mới xoá được.', true); return; }
  if (ids.length >= d.zones.length) { say('Phải còn ít nhất một vùng.', true); return; }
  const b = snap(), first = d.zones.findIndex(q => ids.includes(q.id)), name = (d.zones[first] || {}).name;
  d.zones = d.zones.filter(q => !ids.includes(q.id));
  S.group.clear(); S.sel = d.zones[Math.min(first, d.zones.length - 1)].id; refresh(); commitHist(b);
  say(ids.length > 1 ? 'Đã xoá ' + ids.length + ' vùng.' : 'Đã xoá "' + name + '".');
}
function fullZone0() { const z = curZone(); if (z && !isLocked(z.id)) setZone(z.id, { ...z, x: 0, y: 0, w: S.draft.canvas.w, h: S.draft.canvas.h }); }
// ---------------------------------------------------------------- U7.2 chia nhanh
/** Chia nhanh thay TOÀN BỘ vùng của bản nháp. Bản nháp còn vùng tự vẽ thì bấm lần hai (trong 3 giây) mới thay; mới chỉ có một vùng phủ kín thì thay ngay.
 *  Chỉ sửa bản nháp: chưa Lưu thì cấu hình đã lưu không đổi (Mở lại cấu hình hoặc «Bỏ thay đổi» để quay về). */
const SPLIT_NAMES = { wings: 'Cánh–Giữa–Cánh', lr: 'Trái–Phải', bottom: 'Dải chữ dưới', grid: 'Lưới' };
function quickSplit0(kind, opts) {
  if (!S.draft) return;
  if (S.lock.size) { say('Có vùng đang khoá: mở khoá hết (chọn vùng rồi bấm L) trước khi chia nhanh.', true); return; }
  const r = C.applySplit(S.draft, kind, opts);
  if (!r.ok) { say(C.splitError(r.error), true); return; }
  const key = kind + JSON.stringify(opts || {});
  if (!C.isPristine(S.draft) && S.splitArm !== key) {
    S.splitArm = key; clearTimeout(S.splitTimer); S.splitTimer = setTimeout(() => { S.splitArm = ''; }, 3000);
    say('Chia nhanh sẽ thay ' + S.draft.zones.length + ' vùng hiện có bằng ' + r.draft.zones.length + ' vùng mới. Bấm lần nữa để chia (chưa lưu thì mở lại cấu hình là về như cũ).');
    return;
  }
  S.splitArm = ''; clearTimeout(S.splitTimer);
  S.draft = r.draft; S.sel = S.draft.zones[0].id; S.group.clear(); S.drag = null;
  renderList(); renderForm(); layout(true); touch();
  say('Đã chia «' + SPLIT_NAMES[kind] + '» thành ' + S.draft.zones.length + ' vùng (chưa lưu).');
}
function gridChange() {
  const c = Number($('gCols').value), r = Number($('gRows').value);
  quickSplit('grid', { cols: c, rows: r });
}

function canvasChange0(w, h) {
  const r = C.resizeCanvas(S.draft, w, h);
  if (r === S.draft) { say('Nhập số điểm ảnh hợp lệ cho cỡ canvas.', true); renderSize(true); return; }
  const old = new Map(S.draft.zones.map(z => [z.id, z]));
  if (r.zones.some(q => isLocked(q.id) && ['x', 'y', 'w', 'h'].some(k => q[k] !== old.get(q.id)[k]))) { say('Đổi cỡ canvas sẽ làm đổi vùng đang khoá: mở khoá (bấm L) trước.', true); renderSize(true); return; }
  S.draft = r; renderSize(true); renderList(); renderForm(); layout(true); touch();
  if (r.canvas.w !== Math.round(Number(w)) || r.canvas.h !== Math.round(Number(h))) say('Cỡ đã được giới hạn về ' + r.canvas.w + ' × ' + r.canvas.h + '.');
}

function moveZone0(id, dir) {
  const a = S.draft && S.draft.zones; if (!a) return;
  const i = a.findIndex(z => z.id === id), j = i + dir; if (i < 0 || j < 0 || j >= a.length) return;
  [a[i], a[j]] = [a[j], a[i]]; renderList(); layout(true); touch();
}
const moveZone = hist(moveZone0);
const commitField = hist(commitField0), addZone = hist(addZone0), fullZone = hist(fullZone0), quickSplit = hist(quickSplit0), canvasChange = hist(canvasChange0);
// ---------------------------------------------------------------- U7.5 Cabin LED & raster
// Cabin + số cột × hàng nhớ theo MÁY (localStorage), không vào cấu hình/dự án; «Áp dụng cabin» chỉ là công cụ soạn (như lưới), không lưu.
const CAB_KEY = 'sledCabin';
function cabLoad() { try { return CB.normState(JSON.parse(localStorage.getItem(CAB_KEY))); } catch (e) { return CB.normState(null); } }
function cabSave() { try { localStorage.setItem(CAB_KEY, JSON.stringify(S.cab)); } catch (e) { /* bỏ qua: không lưu được thì chỉ mất nhớ */ } }
S.cab = cabLoad(); S.cabOn = false;
/** Vẽ lưới cabin (ranh giới mỗi cabin, gốc ở góc trên-trái canvas) khi đang «Áp dụng cabin»; quá dày so với zoom thì không vẽ nhưng vẫn hít. */
function cabGridView() {
  const g = $('cabGrid'), d = S.draft; if (!g || !d) return;
  const c = S.cab.cabin, k = S.k;
  if (!S.cabOn || c.pw * k < 4 || c.ph * k < 4) { g.style.display = 'none'; return; }
  g.style.display = 'block'; g.style.width = $('cvs').style.width; g.style.height = $('cvs').style.height;
  g.style.backgroundSize = (c.pw * k) + 'px ' + (c.ph * k) + 'px';
  g.style.backgroundImage = 'linear-gradient(to right,rgba(255,193,7,.5) 1px,transparent 1px),linear-gradient(to bottom,rgba(255,193,7,.5) 1px,transparent 1px)';
}
function cabRender(force) {
  const s = S.cab, c = s.cabin, r = CB.raster(s), ae = document.activeElement;
  const put = (id, v) => { if (force || ae !== $(id)) $(id).value = v; };
  $('cabPreset').value = CB.matchPreset(c);
  put('cabPw', c.pw); put('cabPh', c.ph); put('cabMmw', c.mmw); put('cabMmh', c.mmh); put('cabCols', s.cols); put('cabRows', s.rows); put('cabWm', r.widthM); put('cabHm', r.heightM);
  const info = $('cabInfo');
  info.textContent = 'Raster ' + r.w + ' × ' + r.h + ' điểm ảnh · ' + CB.summary(r) + ' · ' + CB.sizeText(r) + (r.ok ? '' : ' — ' + r.error);
  info.classList.toggle('bad', !r.ok);
  $('cabSetCanvas').disabled = !r.ok || !S.draft;
  $('cabApply').setAttribute('aria-pressed', S.cabOn ? 'true' : 'false'); $('cabApply').textContent = S.cabOn ? 'Đang áp dụng cabin (bấm để tắt)' : 'Áp dụng cabin';
  cabGridView();
  if (window.sledStage3d && window.sledStage3d.update) window.sledStage3d.update(S.cab);   // U7.10: hình minh hoạ 3D (chỉ xem)
}
function cabRead() {
  S.cab = CB.normState({ cabin: { pw: $('cabPw').value, ph: $('cabPh').value, mmw: $('cabMmw').value, mmh: $('cabMmh').value }, cols: $('cabCols').value, rows: $('cabRows').value });
  cabSave(); cabRender(true);
}
function cabPick() {
  const p = CB.presetById($('cabPreset').value);
  if (!p) { cabRender(true); return; }   // «Tuỳ chỉnh»: giữ số đang có
  S.cab = CB.normState({ cabin: p, cols: S.cab.cols, rows: S.cab.rows }); cabSave(); cabRender(true);
}
function cabFromMeters() {
  const m = CB.fromMeters(S.cab, $('cabWm').value, $('cabHm').value);
  if (!m) { say('Nhập bề ngang và bề cao màn (mét) lớn hơn 0.', true); return; }
  S.cab = m; cabSave(); cabRender(true); const r = CB.raster(m);
  say('Tính được ' + m.cols + ' cột × ' + m.rows + ' hàng = ' + CB.sizeText(r) + ' (làm tròn theo cabin).', !r.ok);
}
function cabSetCanvas() {
  const r = CB.raster(S.cab); if (!S.draft) return;
  if (!r.ok) { say(r.error, true); return; }
  canvasChange(r.w, r.h);
  if (S.draft.canvas.w === r.w && S.draft.canvas.h === r.h) say('Canvas = ' + r.w + ' × ' + r.h + ' điểm ảnh (' + CB.summary(r) + ').');
}
function cabToggle() {
  S.cabOn = !S.cabOn; cabRender(false);
  const c = S.cab.cabin; say(S.cabOn ? 'Hít theo cabin ' + c.pw + ' × ' + c.ph + ' điểm (giữ Alt để tắt hít; thay cho lưới thường).' : 'Đã tắt hít theo cabin.');
}
// ---------------------------------------------------------------- U7.6 Hiệu chuẩn nhiều lớp + Soi vùng
// Chỉ gửi lớp/vùng soi cho màn TEST (không lưu vào cấu hình/dự án). Bật «Chiếu» mới thấy trên màn LED; ĐANG DIỄN thì main không cho bật.
S.cal = { layers: new Set(), num: 'seq', spot: false, on: false, live: false, sent: '', t: 0 };
/** Vùng soi: một vùng (kèm hình) hoặc khung bao của nhóm chọn; không có vùng -> null. Toạ độ theo canvas của bản nháp. */
function calSpotRect() {
  if (!S.draft) return null;
  const ids = selIds(), zs = S.draft.zones.filter(z => ids.includes(z.id));
  if (zs.length === 1) return { x: zs[0].x, y: zs[0].y, w: zs[0].w, h: zs[0].h, shape: C.shapeOf(zs[0]) };
  const b = zs.length ? C.bbox(S.draft.zones, ids) : null;
  return b ? { ...b, shape: 'rect' } : null;
}
const calPayload = () => ({ layers: TP.CALIB_IDS.filter(id => S.cal.layers.has(id)), num: S.cal.num, spot: S.cal.spot ? calSpotRect() : null, ...(S.cal.frames && S.draft ? { zones: S.draft.zones.map(z => ({ x: z.x, y: z.y, w: z.w, h: z.h, shape: C.shapeOf(z), name: z.name })) } : {}) });   // luôn theo thứ tự vẽ cố định
/** Cảnh báo khi toạ độ vùng soi có thể lệch hình đang chiếu (canvas bản nháp ≠ canvas đang dùng, hoặc canvas Tự động). */
function calWarnText() {
  if (!S.cal.spot || !S.draft || !S.info) return '';
  const e = S.info.effective && S.info.effective.canvas;
  if (!e || e.mode !== 'custom') return 'Canvas đang chiếu là «Tự động» (theo cửa sổ LED): vùng soi tính theo canvas ' + S.draft.canvas.w + ' × ' + S.draft.canvas.h + ' nên có thể lệch.';
  if (e.w !== S.draft.canvas.w || e.h !== S.draft.canvas.h) return 'Canvas đang chiếu ' + e.w + ' × ' + e.h + ' khác canvas đang soạn ' + S.draft.canvas.w + ' × ' + S.draft.canvas.h + ': Lưu rồi «Dùng cấu hình này» để vùng soi khớp.';
  return '';
}
function calRender() {
  const c = S.cal, n = c.layers.size;
  for (const b of $('calLayers').querySelectorAll('[data-cal]')) b.setAttribute('aria-pressed', String(c.layers.has(b.dataset.cal)));
  $('calNum').value = c.num; $('calNum').disabled = !c.layers.has('cabnum');
  $('calSpot').setAttribute('aria-pressed', String(c.spot)); $('calSpot').disabled = !S.draft;
  $('calShow').setAttribute('aria-pressed', String(c.on)); $('calShow').textContent = c.on ? 'Đang chiếu (bấm để dừng)' : 'Chiếu lên màn LED';
  $('calClear').disabled = !n && !c.spot && !c.frames;
  const fr = document.getElementById('zFrames'); if (fr) fr.checked = !!c.frames;
  const w = calWarnText(), info = $('calInfo');
  info.textContent = (n ? n + ' lớp đang bật' : 'Chưa bật lớp nào') + (c.spot ? ' · Soi vùng' : '') + (c.on ? ' · đang chiếu lên màn LED' : '') + (c.live ? ' · ĐANG DIỄN: không chiếu mẫu được' : '') + (w ? ' — ' + w : '');
  info.classList.toggle('bad', !!w || c.live);
}
/** Gửi lớp/vùng soi mới lên main (gộp các lần đổi dồn dập khi kéo vùng; không gửi lại nếu không đổi). */
function calSync(force) {
  const c = S.cal; if (!c) return;
  if (S.draft) calRender();
  const key = JSON.stringify(calPayload());
  if (!force && key === c.sent) return;
  clearTimeout(c.t);
  c.t = setTimeout(async () => { c.sent = key; try { await bridge.call('setLedCalib', [JSON.parse(key)]); } catch (e) { c.sent = ''; } }, 60);
}
async function calShowToggle() {
  const want = !S.cal.on; let r = null;
  if (want) { clearTimeout(S.cal.t); try { await bridge.call('setLedCalib', [calPayload()]); S.cal.sent = JSON.stringify(calPayload()); } catch (e) { /* bỏ qua */ } }
  try { r = await bridge.call('ledCalibShow', [want]); } catch (e) { r = null; }
  if (!r || typeof r !== 'object') { say('Không bật được mẫu hiệu chuẩn.', true); return; }
  S.cal.on = r.on === true; S.cal.live = r.reason === 'LIVE'; calRender();
  say(r.reason === 'LIVE' ? 'Đang ở chế độ ĐANG DIỄN: không chiếu mẫu hiệu chuẩn lên màn LED.' : S.cal.on ? 'Đang chiếu mẫu hiệu chuẩn lên màn LED.' : 'Đã dừng chiếu: màn LED về hình đang phát.', r.reason === 'LIVE');
}
/** Hỏi main trạng thái hiệu chuẩn. `first`: lần đầu (nhận cả lớp đang bật); các lần sau chỉ cập nhật «đang chiếu» và «ĐANG DIỄN». */
async function calPull(first) {
  let g = null; try { g = await bridge.call('getLedCalib'); } catch (e) { /* bỏ qua */ }
  if (g && typeof g === 'object') {
    if (first) { const k = TP.normCalib(g.calib); if (k) { S.cal.layers = new Set(k.layers); S.cal.num = k.num; S.cal.frames = !!k.zones; } S.cal.sent = JSON.stringify(calPayload()); }
    S.cal.on = g.on === true; S.cal.live = g.live === true;
  }
  calRender();
}
function calInit() {
  const box = $('calLayers');
  for (const l of TP.CALIB_LAYERS) {
    const b = el('button', 'tbtn nav', l.name); b.type = 'button'; b.dataset.cal = l.id; b.setAttribute('aria-pressed', 'false'); b.title = 'Bật/tắt lớp «' + l.name + '» (chồng lên các lớp khác)';
    b.addEventListener('click', () => { if (S.cal.layers.has(l.id)) S.cal.layers.delete(l.id); else S.cal.layers.add(l.id); calSync(); });
    box.appendChild(b);
  }
  for (const n of TP.NUM_STYLES) { const o = el('option', '', n.name); o.value = n.id; $('calNum').appendChild(o); }
  $('calNum').addEventListener('change', () => { S.cal.num = TP.NUM_IDS.includes($('calNum').value) ? $('calNum').value : 'seq'; calSync(); });
  $('calSpot').addEventListener('click', () => { S.cal.spot = !S.cal.spot; calSync(); say(S.cal.spot ? 'Soi vùng: chỉ vùng đang chọn sáng trên màn LED (bấm «Chiếu lên màn LED» để xem).' : 'Đã tắt Soi vùng.'); });
  $('calClear').addEventListener('click', () => { S.cal.layers.clear(); S.cal.spot = false; S.cal.frames = false; calSync(); say('Đã tắt hết lớp hiệu chuẩn.'); });
  $('calShow').addEventListener('click', calShowToggle);
  calPull(true);   // theo trạng thái đang có ở main (mở lại cửa sổ Map LED khi lớp vẫn đang bật)
  window.addEventListener('focus', () => calPull(false));   // quay lại cửa sổ: cập nhật «đang chiếu» / «ĐANG DIỄN» (có thể đã đổi ở cửa sổ chính)
  bridge.on('screen', m => { S.cal.on = m === 'TEST'; calRender(); });
  window.addEventListener('beforeunload', () => { if (S.cal.on) { try { bridge.call('ledCalibShow', [false]); } catch (e) { /* bỏ qua */ } } });   // đóng Map LED thì dừng mẫu hiệu chuẩn (không để màn LED kẹt ở mẫu test)
}
// ---------------------------------------------------------------- U7.3.b căn chỉnh · phân bố đều · Hoàn tác / Làm lại
const ALIGN_NAMES = { left: 'Căn trái', hcenter: 'Giữa ngang', right: 'Căn phải', top: 'Căn trên', vmiddle: 'Giữa dọc', bottom: 'Căn dưới' };
function afterGeom(b, msg) {
  for (const q of S.draft.zones) placeZone(q);
  fillForm(); touch();
  if (snap() === b) { say('Các vùng đã đúng vị trí sẵn, không có gì đổi.'); return; }
  commitHist(b); say(msg);
}
function doAlign(kind) {
  if (!S.draft) return;
  const all = selIds(), ids = all.filter(id => !isLocked(id));
  if (ids.length < 2) { say('Chọn từ 2 vùng trở lên (Shift + bấm, kéo khung bằng Shift hoặc Ctrl+A) rồi căn.', true); return; }
  const b = snap(); S.draft.zones = C.alignZones(S.draft.zones, ids, kind, S.draft.canvas);
  afterGeom(b, ALIGN_NAMES[kind] + ' ' + ids.length + ' vùng (chưa lưu).' + (all.length > ids.length ? ' Bỏ qua ' + (all.length - ids.length) + ' vùng đang khoá.' : ''));
}
function doDistribute(axis) {
  if (!S.draft) return;
  const all = selIds(), ids = all.filter(id => !isLocked(id));
  if (ids.length < 3) { say('Chia đều cần chọn từ 3 vùng trở lên.', true); return; }
  const b = snap(); S.draft.zones = C.distributeZones(S.draft.zones, ids, axis, S.draft.canvas);
  afterGeom(b, 'Chia đều ' + (axis === 'h' ? 'theo chiều ngang' : 'theo chiều dọc') + ' ' + ids.length + ' vùng (chưa lưu).' + (all.length > ids.length ? ' Bỏ qua ' + (all.length - ids.length) + ' vùng đang khoá.' : ''));
}
function applySnap(str) {
  const o = C.snapParse(str); if (!o) return false;
  S.draft = { ...S.draft, canvas: o.canvas, zones: o.zones }; S.drag = null; S.keyT = 0;
  prune(); renderSize(true); renderList(); renderForm(); layout(true); touch(); return true;
}
function undo() {
  if (!S.draft || S.drag || S.marq || S.ask) return;
  const s = C.histUndo(S.hist, snap());
  if (s == null) { say('Không còn gì để hoàn tác.'); return; }
  say(applySnap(s) ? 'Đã hoàn tác (' + S.hist.undo.length + ' bước còn lại, Ctrl+Y để làm lại).' : 'Không hoàn tác được bước này.', !S.hist);
}
function redo() {
  if (!S.draft || S.drag || S.marq || S.ask) return;
  const s = C.histRedo(S.hist, snap());
  if (s == null) { say('Không còn gì để làm lại.'); return; }
  say(applySnap(s) ? 'Đã làm lại.' : 'Không làm lại được bước này.');
}
// chọn khung: Shift + kéo trên nền canvas (chỗ không có vùng); thả ra thì thêm các vùng chạm khung vào vùng đang chọn
function marqPoint(ev) { const r = $('cvs').getBoundingClientRect(), c = S.draft.canvas; return [Math.max(0, Math.min(c.w, (ev.clientX - r.left) / S.k)), Math.max(0, Math.min(c.h, (ev.clientY - r.top) / S.k))]; }
function marqMove(ev) {
  const m = S.marq; if (!m || ev.pointerId !== m.pid) return;
  [m.x1, m.y1] = marqPoint(ev);
  if (!m.node.isConnected) $('box').appendChild(m.node);
  const k = S.k, x = Math.min(m.x0, m.x1), y = Math.min(m.y0, m.y1);
  Object.assign(m.node.style, { left: x * k + 'px', top: y * k + 'px', width: Math.abs(m.x1 - m.x0) * k + 'px', height: Math.abs(m.y1 - m.y0) * k + 'px' });
}
function endMarq(ev, cancel) {
  const m = S.marq; if (!m || (ev && ev.pointerId !== m.pid)) return;
  S.marq = null; m.node.remove(); try { $('cvs').releasePointerCapture(m.pid); } catch (e) { /* ignore */ }
  if (cancel || !S.draft) return;
  const hit = C.pickRect(S.draft.zones, { x1: m.x0, y1: m.y0, x2: m.x1, y2: m.y1 });
  if (!hit.length) { say('Khung không chạm vùng nào.'); return; }
  setGroup([...new Set([...m.base, ...hit])], hit[hit.length - 1]);
}
$('cvs').addEventListener('pointerdown', ev => {
  if (ev.target !== $('cvs') || ev.button !== 0 || !S.draft) return;
  if (!ev.shiftKey && !S.lasso) { if (S.group.size) select(S.sel, false); return; }   // bấm nền: về chọn một vùng
  ev.preventDefault();
  const [x, y] = marqPoint(ev), node = el('div'); node.id = 'mq'; $('box').appendChild(node);
  S.marq = { x0: x, y0: y, x1: x, y1: y, base: selIds(), pid: ev.pointerId, node };
  try { $('cvs').setPointerCapture(ev.pointerId); } catch (e) { /* ignore */ }
});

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
    say(r && r.error === 'LICENSE' ? PRO_MSG : r && r.error === 'SHOW_LOCK' ? LOCK_MSG : r && r.error === 'FULL' ? 'Đã đủ ' + C.MAX_MAPS + ' cấu hình. Hãy xoá bớt một cấu hình rồi lưu lại.' : 'Không lưu được cấu hình (dữ liệu không hợp lệ).', true);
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
  if (!r || r.error) { say(r && r.error === 'SHOW_LOCK' ? LOCK_MSG : 'Không xoá được cấu hình.', true); if (r) absorb(r); renderBar(); return; }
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
    S.busy = false; if (r && !r.error) { absorb(r); say('Đã bỏ cấu hình: màn LED theo cỡ trong Cài đặt.'); } else say(r && r.error === 'SHOW_LOCK' ? LOCK_MSG : 'Không đổi được cấu hình đang dùng.', true);
    renderBar(); return;
  }
  if (wasDirty) { const m = await save(false); if (!m) return; id = m.id; }
  S.busy = true; renderBar();
  let r = null; try { r = await bridge.call('setLedMapActive', [id]); } catch (e) { r = null; }
  S.busy = false;
  if (!r || r.error) { say(r && r.error === 'LICENSE' ? PRO_MSG : r && r.error === 'SHOW_LOCK' ? LOCK_MSG : 'Không đổi được cấu hình đang dùng.', true); if (r) absorb(r); renderBar(); return; }
  absorb(r); renderBar(); say('Màn LED đang dùng "' + S.draft.name + '".');
}

// ---------------------------------------------------------------- U7.7: xuất / nhập sơ đồ
const PRO_MSG = 'Đây là tính năng Pro. Hãy dùng thử hoặc nhập Key.';
const XP_ERR = { LICENSE: PRO_MSG, BAD_MAP: 'Cấu hình không hợp lệ.', BAD_PNG: 'Không tạo được ảnh PNG.', SIZE: 'Ảnh PNG không đúng cỡ canvas.', TOO_BIG: 'File quá lớn.', WRITE: 'Không ghi được file (kiểm tra ổ đĩa/quyền ghi).', READ: 'Không đọc được file.',
  BAD_JSON: 'File không phải JSON hợp lệ.', NOT_MAP: 'File này không phải sơ đồ Map LED.', IS_PROJECT: 'Đây là file dự án (.ytp.json): dùng nút «Mở» dự án, không nhập ở đây.', VERSION: 'File sơ đồ từ phiên bản khác, chưa đọc được.' };
const xpMap = () => { const d = C.draftOf(S.draft); d.name = C.cleanName(d.name, 'Cấu hình'); return d; };
function xpBusy(on) { S.busy = on; renderBar(); for (const id of ['xpPng', 'xpJson', 'xpImp']) $(id).disabled = on || (id !== 'xpImp' && !S.draft); }
async function xpRun(fn) {
  if (S.busy) return;
  xpBusy(true); let r = null;
  try { r = await fn(); } catch (e) { r = { ok: false, reason: 'WRITE' }; }
  xpBusy(false); return r;
}
async function xpExport(kind, src) {
  if (!src && !S.draft) return;
  const m = src || xpMap();
  const r = await xpRun(async () => {
    if (kind === 'json') return bridge.call('ledMapExportJson', [m]);
    const plan = { name: m.name, w: m.canvas.w, h: m.canvas.h, rows: m.zones.map((z, i) => ({ n: i + 1, name: z.name, x: z.x, y: z.y, w: z.w, h: z.h, shape: z.shape || 'rect' })) };
    const cv = document.createElement('canvas'); cv.width = plan.w; cv.height = plan.h;
    const ctx = cv.getContext('2d'); if (!ctx) return { ok: false, reason: 'BAD_PNG' };
    XP.draw(ctx, plan);
    const url = cv.toDataURL('image/png');
    if (typeof url !== 'string' || url.length < 40) return { ok: false, reason: 'BAD_PNG' };
    return bridge.call('ledMapExportPng', [m, url]);
  });
  if (!r) return;
  if (r.ok) say('Đã xuất ' + (kind === 'json' ? 'JSON' : 'PNG ' + m.canvas.w + ' × ' + m.canvas.h) + ': ' + r.path);
  else if (r.reason !== 'CANCEL') say('Không xuất được: ' + (XP_ERR[r.reason] || 'lỗi không rõ.'), true);
}
function xpImport() {
  if (S.busy) return;
  guard(async () => {
    const r = await xpRun(() => bridge.call('ledMapImportJson', []));
    if (!r || (!r.ok && r.reason === 'CANCEL')) return;
    if (!r.ok || !r.map) { say('Không nhập được: ' + (XP_ERR[r && r.reason] || 'lỗi không rõ.'), true); return; }
    setDraft(C.draftOf(r.map), true);
    const full = savedMaps().length >= C.MAX_MAPS;
    say('Đã nhập «' + r.map.name + '» (' + r.map.zones.length + ' vùng' + (r.dropped ? ', bỏ ' + r.dropped + ' vùng hỏng/thừa' : '') + (r.clamped ? ', cỡ canvas bị ép về giới hạn' : '') + '). Chưa lưu: bấm Lưu để giữ lại.' + (full ? ' Đã đủ ' + C.MAX_MAPS + ' cấu hình: xoá bớt một cấu hình trước khi lưu.' : ''), r.dropped > 0 || r.clamped || full);
  });
}
$('xpPng').addEventListener('click', () => xpExport('png'));
$('xpJson').addEventListener('click', () => xpExport('json'));
$('xpImp').addEventListener('click', xpImport);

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
$('vRuler').addEventListener('click', () => { S.ruler = !S.ruler; renderView(); });
$('vGrid').addEventListener('change', () => { S.grid = C.normGrid($('vGrid').value); renderView(); });
$('vOut').addEventListener('click', () => zoomBy(-1));
$('vIn').addEventListener('click', () => zoomBy(1));
$('vFit').addEventListener('click', () => setZoom('fit'));
$('v11').addEventListener('click', () => setZoom(100));
$('pan').addEventListener('wheel', e => { if (!e.ctrlKey) return; e.preventDefault(); zoomBy(e.deltaY < 0 ? 1 : -1); }, { passive: false });
$('bUndo').addEventListener('click', undo);
$('bRedo').addEventListener('click', redo);
for (const p of CB.PRESETS) { const o = el('option', '', p.name); o.value = p.id; $('cabPreset').appendChild(o); }
{ const o = el('option', '', 'Tuỳ chỉnh'); o.value = 'custom'; $('cabPreset').appendChild(o); }
$('cabPreset').addEventListener('change', cabPick);
for (const id of ['cabPw', 'cabPh', 'cabMmw', 'cabMmh', 'cabCols', 'cabRows']) {
  $(id).addEventListener('change', cabRead);
  $(id).addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); cabRead(); } });
}
for (const id of ['cabWm', 'cabHm']) $(id).addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); cabFromMeters(); } });
$('cabFromM').addEventListener('click', cabFromMeters);
$('cabSetCanvas').addEventListener('click', cabSetCanvas);
$('cabApply').addEventListener('click', cabToggle);
cabRender(true);
for (const s of C.ZONE_SHAPES) { const o = el('option', '', s.name); o.value = s.id; $('zShape').appendChild(o); }
$('zShape').addEventListener('change', () => setShape($('zShape').value));
$('zLock').addEventListener('click', toggleLock);
for (const [id, k] of [['aLeft', 'left'], ['aHC', 'hcenter'], ['aRight', 'right'], ['aTop', 'top'], ['aVM', 'vmiddle'], ['aBottom', 'bottom']]) $(id).addEventListener('click', () => doAlign(k));
$('dH').addEventListener('click', () => doDistribute('h'));
$('dV').addEventListener('click', () => doDistribute('v'));
$('sWings').addEventListener('click', () => quickSplit('wings'));
$('sLR').addEventListener('click', () => quickSplit('lr'));
$('sBottom').addEventListener('click', () => quickSplit('bottom'));
$('sGrid').addEventListener('click', gridChange);
$('zAdd').addEventListener('click', addZone);
$('zDel').addEventListener('click', delZone);
$('zFull').addEventListener('click', fullZone);
window.addEventListener('pointermove', e => { onMove(e); marqMove(e); });
window.addEventListener('pointerup', e => { endDrag(e, false); endMarq(e, false); });
window.addEventListener('pointercancel', e => { endDrag(e, true); endMarq(e, true); });
window.addEventListener('resize', () => layout(false));
if (typeof ResizeObserver === 'function') new ResizeObserver(() => layout(false)).observe($('wrap'));

document.addEventListener('keydown', e => {
  if (e.key === 'Escape') {
    if (S.drag) { e.preventDefault(); endDrag(null, true); return; }
    if (S.marq) { e.preventDefault(); endMarq(null, true); return; }
    if (S.ask) { e.preventDefault(); askClose(false); return; }
    if (S.group.size && S.draft) { e.preventDefault(); select(S.sel, false); say('Đã chọn lại một vùng.'); }
    return;
  }
  if ((e.ctrlKey || e.metaKey) && (e.key === 's' || e.key === 'S')) { e.preventDefault(); if (S.live) { say(LOCK_MSG, true); return; } if (!$('bSave').disabled) save(false); return; }
  if ((e.ctrlKey || e.metaKey) && !e.altKey && S.draft) {
    if (e.key === '0') { e.preventDefault(); setZoom('fit'); return; }
    if (e.key === '1') { e.preventDefault(); setZoom(100); return; }
    if (e.key === '=' || e.key === '+') { e.preventDefault(); zoomBy(1); return; }
    if (e.key === '-' || e.key === '_') { e.preventDefault(); zoomBy(-1); return; }
  }
  if (S.live) return;   // U7.8 Khóa show: mọi phím sửa (Hoàn tác, Chọn hết, Xoá, L, mũi tên) bị bỏ; chỉ còn Esc, Ctrl+0/1/+/- (xem)
  const t = e.target, tag = t && t.tagName, typing = tag === 'INPUT' || tag === 'SELECT' || tag === 'TEXTAREA';
  if ((e.ctrlKey || e.metaKey) && !e.altKey && S.draft && !typing) {   // U7.3.b: Hoàn tác / Làm lại / Chọn hết (trong ô nhập thì để ô nhập tự xử lý)
    const k = e.key.toLowerCase();
    if (k === 'z') { e.preventDefault(); if (e.shiftKey) redo(); else undo(); return; }
    if (k === 'y') { e.preventDefault(); redo(); return; }
    if (k === 'a' && !S.ask && !S.drag) { e.preventDefault(); setGroup(S.draft.zones.map(q => q.id), S.sel); return; }
  }
  if (typing || tag === 'BUTTON') return;
  if (S.ask || S.drag || S.marq || !S.draft) return;
  const z = curZone(); if (!z) return;
  if (e.key === 'Delete') { e.preventDefault(); delZone(); return; }
  if ((e.key === 'l' || e.key === 'L') && !e.ctrlKey && !e.metaKey && !e.altKey) { e.preventDefault(); toggleLock(); return; }
  const st = C.keyStep(e.key, e.shiftKey, e.altKey);
  if (!st) return;
  e.preventDefault();
  const ids = selIds();
  if (ids.some(isLocked)) { say('Vùng đang khoá: bấm L để mở khoá rồi mới dời/đổi cỡ được.', true); return; }
  const b = snap(), now = Date.now();
  if (S.group.size >= 2) {
    if (st.resize) return;   // Alt + mũi tên chỉ đổi cỡ một vùng
    S.draft.zones = C.moveGroup(S.draft.zones, ids, st.dx, st.dy, S.draft.canvas);
    for (const q of S.draft.zones) if (S.group.has(q.id)) placeZone(q);
    fillForm(); touch();
  } else setZone(z.id, st.resize ? C.resizeByKey(z, st, S.draft.canvas) : C.moveZone(z, st.dx, st.dy, S.draft.canvas));
  if (snap() !== b) { if (now - S.keyT > 700) pushHist(b); S.keyT = now; renderBar(); }   // bấm giữ phím = một bước Hoàn tác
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
  renderBar(); renderSize(); warn(); outRender(); pfSchedule();
});
// ---------------------------------------------------------------- U7.8: chế độ nội dung · Khóa show · Blackout
const LOCK_MSG = 'Đang KHÓA SHOW (ĐANG DIỄN): không sửa, lưu hay đổi cấu hình được. Giữ nút «Khóa show» 2 giây để mở khoá.';
/** Phần tử bị vô hiệu (thuộc tính `inert`: không bấm, không focus) khi khoá. Xem/phóng to/xuất file/Blackout/hiệu chuẩn KHÔNG nằm đây. */
const LOCK_SEL = ['#sizebar', '#alignBtns', '#splitBtns', '#gridRow', '#cabForm', '#cabBtns1', '#cabBtns2', '#cmBtns', '#fitBtns', '#tv2Box', '#zform', '#zBtns', '#zAdd', '#cvs', '#nameIn', '#bNew', '#bSave', '#bSaveAs', '#bDel', '#bUse', '#bUndo', '#bRedo'];
function cmRender() {
  const d = S.draft, span = !!d && C.normContent(d.content) === 'span';
  $('cmZones').setAttribute('aria-pressed', String(!!d && !span)); $('cmSpan').setAttribute('aria-pressed', String(span));
  $('cmInfo').textContent = !d ? '' : span ? 'Trải dài: MỘT hình chạy qua cả canvas, chỉ hiện trong các vùng (khe hở giữa các vùng để đen). Clip đã chọn «vùng» riêng được chiếu theo cách này khi cấu hình đang dùng.' : 'Theo vùng: mỗi clip có thể chọn một vùng riêng (clip không chọn vùng thì chiếu toàn khung).';
}
/** U7.9 — kiểm tra bản NHÁP đang soạn (không phải bản đã lưu): hỏi main (chỉ đọc, không bị Khóa show chặn), gộp lệnh liên tiếp. Trả lời cũ đến muộn thì bỏ. */
let pfTimer = 0, pfSeq = 0;
function pfSchedule() {
  if (pfTimer) clearTimeout(pfTimer);
  pfTimer = setTimeout(async () => {
    pfTimer = 0; const seq = ++pfSeq; const d = S.draft;
    if (!d) { S.pf = null; outRender(); return; }
    let r = null;
    try { r = await bridge.call('ledPreflight', [{ canvas: d.canvas, zones: d.zones }]); } catch (e) { r = null; }
    if (seq !== pfSeq) return;
    S.pf = r && Array.isArray(r.items) ? r : null; outRender();
  }, 120);
}
/** U7.9 — khối OUTPUT + «Kiểm tra trước khi chiếu»: chỉ HIỂN THỊ kết quả do main tính (outputs.preflight); đổi cách chiếu qua setLedFit. */
function outRender() {
  const i = S.info || {}, pf = S.pf || i.preflight, fit = i.fit === 'fill' ? 'fill' : 'pixel', custom = !!(i.effective && i.effective.canvas && i.effective.canvas.mode === 'custom');
  const sz = i.size && i.size.label ? i.size.label : '—', d = i.display, sc = i.scale && i.scale.scaleFactor ? Math.round(i.scale.scaleFactor * 100) : 100;
  $('outInfo').textContent = 'Canvas: ' + sz + (i.size && i.size.source === 'MAP' ? ' (theo cấu hình ' + (i.size.name || '') + ')' : '') + ' · Màn LED: ' + (d ? Math.round(d.w) + ' × ' + Math.round(d.h) + ' điểm ảnh' : 'chưa thấy màn thứ hai') + ' · Windows Scale ' + sc + '%'
    + (custom && i.offset && (i.offset.x || i.offset.y) && fit === 'pixel' ? ' · lệch ' + i.offset.x + ', ' + i.offset.y : '');
  $('fitPixel').setAttribute('aria-pressed', String(fit === 'pixel')); $('fitFill').setAttribute('aria-pressed', String(fit === 'fill'));
  $('fitPixel').disabled = !custom; $('fitFill').disabled = !custom;
  $('fitInfo').textContent = !custom ? 'Canvas đang Tự động (theo cả cửa sổ): chọn một cỡ cụ thể ở thanh «Cỡ canvas» để chọn cách chiếu.' : fit === 'fill' ? 'Lấp đầy: canvas được co giãn X/Y cho đầy màn LED (có thể méo nếu khác tỉ lệ).' : 'Đúng điểm ảnh 1:1: 1 điểm ảnh canvas = 1 điểm LED, sát góc trên-trái.';
  const sum = $('pfSum'), ul = $('pfList'); ul.textContent = '';
  if (!pf || !Array.isArray(pf.items)) { sum.textContent = ''; sum.className = ''; return; }
  sum.textContent = pf.text || ''; sum.className = pf.ok && !pf.items.length ? 'ok' : pf.ok ? '' : 'bad';
  for (const it of pf.items) { const li = el('li', it.level === 'bad' ? 'bad' : '', (it.level === 'bad' ? 'LỖI: ' : 'Lưu ý: ') + it.text); ul.appendChild(li); }
}
async function setFit(v) {
  if (S.live) { say(LOCK_MSG, true); return; }
  let r = null;
  try { r = await bridge.call('setLedFit', [v]); } catch (e) { r = null; }
  if (r && r.canvas) { absorb(r); outRender(); warn(); }
  say(!r || r.error ? (r && r.error === 'AUTO' ? 'Canvas đang Tự động: chọn một cỡ cụ thể trước.' : r && r.error === 'SHOW_LOCK' ? LOCK_MSG : 'Không đổi được cách chiếu.') : v === 'fill' ? 'Lấp đầy: canvas co giãn X/Y cho đầy màn LED' : 'Đúng điểm ảnh 1:1', !r || !!r.error);
}
function setContent(v) {
  if (!S.draft || S.live) return;
  const next = C.normContent(v); if (C.normContent(S.draft.content) === next) return;
  S.draft = C.withContent(S.draft, next);   // không vào Hoàn tác (như tên cấu hình); chỉ đánh dấu chưa lưu
  touch(); cmRender(); say((next === 'span' ? 'Trải dài: một hình chạy qua cả các vùng' : 'Theo vùng: mỗi vùng một nội dung') + ' (chưa lưu — bấm Lưu hoặc «Lưu và dùng bộ này»).');
}
function applyLive(on) {
  const was = S.live === true; S.live = on === true;
  document.body.classList.toggle('live', S.live);
  for (const sel of LOCK_SEL) { const e = document.querySelector(sel); if (e) e.toggleAttribute('inert', S.live); }
  $('liveNote').hidden = !S.live;
  const b = $('bLock'); b.setAttribute('aria-pressed', String(S.live)); b.textContent = S.live ? '🔓 Giữ 2 giây để mở khoá' : '🔒 Khóa show';
  if (S.live && !was) { if (S.drag) endDrag(null, true); if (S.marq) endMarq(null, true); }   // đang kéo dở thì huỷ, không để lại nửa chừng
  if (S.live !== was && S.draft) { renderBar(); }
}
async function liveSet(on) {
  let r = null; try { r = await bridge.call('showModeSet', [on]); } catch (e) { r = null; }
  if (!r || typeof r !== 'object') { say('Không đổi được Khóa show.', true); return; }
  applyLive(r.live === true);
  if (on && r.live !== true) { say('Không bật được Khóa show (chế độ KARAOKE không có ĐANG DIỄN).', true); return; }
  say(S.live ? 'Đã KHÓA SHOW: Map LED và Mapping không sửa được. Giữ nút «Khóa show» 2 giây để mở khoá.' : 'Đã mở khoá: sửa Map LED được lại.');
}
const HOLD = window.ytpShowMode ? window.ytpShowMode.createHold({ ms: 2000 }) : null;   // cùng bộ đếm «giữ nút» của UX.6 (không viết cơ chế thứ hai)
let holdRaf = 0;
function holdEnd() { if (HOLD) HOLD.cancel(); cancelAnimationFrame(holdRaf); holdRaf = 0; const b = $('bLock'); b.classList.remove('hold'); b.style.removeProperty('--p'); }
function holdStep() {
  const t = performance.now(); $('bLock').style.setProperty('--p', Math.round(HOLD.progress(t) * 100) + '%');
  if (HOLD.tick(t)) { holdEnd(); liveSet(false); return; }
  if (HOLD.active()) holdRaf = requestAnimationFrame(holdStep);
}
function lockPress() {
  if (!S.live) { liveSet(true); return; }   // khoá: một cú bấm
  if (!HOLD) { liveSet(false); return; }
  HOLD.begin('unlock', performance.now()); $('bLock').classList.add('hold'); holdRaf = requestAnimationFrame(holdStep);   // mở khoá: giữ đủ 2 giây
}
function blackRender() { const on = S.screen === 'BLACK', b = $('bBlack'); b.setAttribute('aria-pressed', String(on)); b.textContent = on ? '▶ Hết Blackout' : '⬛ Blackout'; }
async function blackoutToggle() {
  const want = S.screen === 'BLACK' ? 'LIVE' : 'BLACK';   // khẩn cấp: không hỏi lại (R13). Bấm lần nữa = về hình đang phát
  let r = null; try { r = await bridge.call('setScreen', [want]); } catch (e) { r = null; }
  if (typeof r !== 'string') { say('Không đổi được màn LED.', true); return; }
  S.screen = r; blackRender(); say(r === 'BLACK' ? 'BLACKOUT: màn LED đã tắt hình (nhạc vẫn phát). Bấm lại để về hình đang phát.' : 'Màn LED về hình đang phát.');
}
function liveInit() {
  $('cmZones').addEventListener('click', () => setContent('zones'));
  $('cmSpan').addEventListener('click', () => setContent('span'));
  $('fitPixel').addEventListener('click', () => setFit('pixel'));
  $('fitFill').addEventListener('click', () => setFit('fill'));
  $('bBlack').addEventListener('click', blackoutToggle);
  const b = $('bLock'); b.addEventListener('click', e => e.preventDefault());   // bấm/giữ xử lý bằng pointer/phím bên dưới, không dùng click (tránh vừa mở khoá đã khoá lại)
  b.addEventListener('pointerdown', e => { if (e.button === 0) lockPress(); });
  for (const ev of ['pointerup', 'pointercancel', 'pointerleave']) b.addEventListener(ev, holdEnd);
  b.addEventListener('keydown', e => { if ((e.key === 'Enter' || e.key === ' ') && !e.repeat) { e.preventDefault(); lockPress(); } });
  b.addEventListener('keyup', e => { if (e.key === 'Enter' || e.key === ' ') holdEnd(); });
  b.addEventListener('blur', holdEnd);
  bridge.on('show-mode', s => { if (s && typeof s === 'object') applyLive(s.live === true); });
  bridge.on('screen', m => { S.screen = typeof m === 'string' ? m : 'LIVE'; blackRender(); });
  const pull = async () => {
    try { const s = await bridge.call('showModeGet'); if (s && typeof s === 'object') applyLive(s.live === true); } catch (e) { /* bỏ qua */ }
    try { const m = await bridge.call('getScreen'); if (typeof m === 'string') { S.screen = m; blackRender(); } } catch (e) { /* bỏ qua */ }
  };
  pull(); window.addEventListener('focus', pull);
}
// U15.4b-b: TV 2 — nguồn + màn hình. Chỉ hỏi main khi người dùng mở khối (không gọi lệnh nào lúc mở cửa sổ).
const TV2_ERR = { LICENSE: 'Đây là tính năng Pro. Hãy dùng thử hoặc nhập Key.', SOURCE: 'Nguồn không hợp lệ (Map có thể vừa bị xoá).', DISPLAY: 'Màn hình này không còn trống.', EMPTY: 'Không có gì để đổi.' };
function tv2Render(i) {
  const src = $('tv2Src'), dsp = $('tv2Disp'); src.textContent = ''; dsp.textContent = '';
  for (const s of i.sources) { const o = el('option', '', s.name); o.value = s.id; src.appendChild(o); }
  src.value = i.source;
  const none = el('option', '', i.usable ? 'Hỏi khi mở TV 2' : 'Chưa có màn hình trống'); none.value = ''; dsp.appendChild(none);
  for (const d of i.displays) { const o = el('option', '', d.label); o.value = String(d.id); dsp.appendChild(o); }
  dsp.value = i.displayId === null || i.displayId === undefined ? '' : String(i.displayId);
  dsp.disabled = !i.usable;
  $('tv2Info').textContent = !i.usable ? 'Chưa có màn hình trống cho TV 2: cắm thêm HDMI rồi mở lại khối này.' : i.open ? 'TV 2 đang mở.' : 'TV 2 đang đóng (bấm nút «TV 2» ở Bàn LED để mở).';
}
async function tv2Load() {
  let i = null; try { i = await bridge.call('tv2Get'); } catch (e) { i = null; }
  if (i && Array.isArray(i.sources) && Array.isArray(i.displays)) tv2Render(i); else $('tv2Info').textContent = 'Không đọc được cấu hình TV 2.';
}
async function tv2Change(patch) {
  if (S.live) { say(LOCK_MSG, true); tv2Load(); return; }
  let r = null; try { r = await bridge.call('tv2Set', [patch]); } catch (e) { r = null; }
  if (r && Array.isArray(r.sources)) tv2Render(r); else tv2Load();
  say(!r || r.error ? (r && TV2_ERR[r.error]) || 'Không đổi được TV 2.' : patch.source !== undefined ? 'TV 2 đổi nguồn.' : 'TV 2 đổi màn hình.', !r || !!r.error);
}
function tv2Init() {
  $('tv2Box').addEventListener('toggle', () => { if ($('tv2Box').open) tv2Load(); });
  $('tv2Src').addEventListener('change', () => tv2Change({ source: $('tv2Src').value }));
  $('tv2Disp').addEventListener('change', () => { const v = $('tv2Disp').value; tv2Change({ displayId: v === '' ? null : Number(v) }); });
  window.addEventListener('focus', () => { if ($('tv2Box').open) tv2Load(); });
}
tv2Init();
calInit();
liveInit();
(async () => {
  let info = null; try { info = await bridge.call('getLedOutput'); } catch (e) { /* ignore */ }
  S.info = info && typeof info === 'object' ? cleanInfo(info) : { maps: [], active: '', presets: [], scale: null };
  const first = savedMaps().find(m => m.id === activeId()) || savedMaps()[0];
  if (first) setDraft(C.draftOf(first), false); else setDraft(C.newDraft([]), true);
  say(first ? 'Đang mở "' + first.name + '".' : 'Chưa có cấu hình nào. Soạn vùng rồi bấm Lưu.');
  window.__mapledReady = true;
})();
