'use strict';
// GĐ16.7 — Cửa sổ soạn mẫu Template (cửa sổ riêng, mở từ menu ⚙ của Bàn LED).
// 16.7a: danh sách mẫu · khung xem · tab cảnh · chọn lớp bằng chuột hoặc danh sách lớp.
// 16.7b: kéo dời lớp (dính đường giữa, giữ Alt = tắt dính, Esc = huỷ), kéo 8 chấm đổi cỡ, nhấp đúp / Enter / F2 sửa chữ.
// 16.7c: phím mũi tên dời 1 px (Shift = 10 px), nút + phím Lên/Xuống/Nhân bản/Xoá lớp (] [ Ctrl+D Delete).
// 16.7d (bước này): Hoàn tác / Làm lại 50 bước (Ctrl+Z, Ctrl+Y / Ctrl+Shift+Z) cho mọi thao tác trên; hoàn tác hết về đúng bản đầu thì hết nhãn "đã sửa".
// 16.8b: chuỗi cảnh — thêm / nhân bản / xoá / dời cảnh, ô nhập thời gian mỗi cảnh; mọi thao tác đều hoàn tác được.
// 16.8c: nút "Phát thử" chạy cả chuỗi cảnh đúng thời gian từng cảnh, hết cảnh cuối quay về cảnh đầu; lúc phát thì khoá sửa, Esc / bấm khung / nút Dừng để dừng.
// 16.9a: Lưu mẫu (Ctrl+S) / Lưu bản mới / Xoá mẫu / ô Tên mẫu — ghi vào "Mẫu của tôi" ở main (tối đa 30); mẫu có sẵn không bao giờ bị đổi.
// 16.9b: nút "Xuất PNG" — ảnh 1920×1080 của cảnh đang xem, chữ đã điền theo Thông tin lễ cưới (main mở cửa sổ ẩn rồi chụp).
// Mọi thứ sửa chỉ nằm trong bản nháp chưa lưu (lưu là 16.9).
// Bộ não ở main: chỉ gọi tplList / tplGet / tplResolve (xem main/main.js). Cửa sổ này KHÔNG đụng nhạc, hàng đợi, Bàn LED.
const bridge = window.ytp;
const $ = id => document.getElementById(id);
const E = window.TplEdit;

const S = { list: null, grp: 'all', id: null, draft: null, scene: 0, sel: null, filled: false, tok: 0, dirty: false, drag: null, edit: null, pending: null, base: '', baseAmb: 'null', baseBg: '', hist: window.TplEdit.createHistory(50), play: null, timeScale: 1, baseName: '', delPending: null, saving: false, exporting: false, staging: false, ledArm: null, standby: false };
const tp = window.createTpl($('stage'), { loop: false, animate: false });   // loop:false: soạn thì đứng yên ở cảnh đang chọn

const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
function say(t, bad) { const s = $('status'); s.textContent = t; s.classList.toggle('bad', !!bad); }

const curScene = () => (S.draft && S.draft.scenes[S.scene]) || null;
const curLayers = () => (curScene() ? curScene().layers : []);

// ---------------------------------------------------------------- khung xem vừa cửa sổ (luôn 16:9)
function fit() {
  const wrap = $('stageWrap'), cw = wrap.clientWidth - 24, ch = wrap.clientHeight - 24;
  if (cw < 50 || ch < 50) return;
  const w = Math.floor(Math.min(cw, ch * E.ASPECT)), st = $('stage');
  st.style.width = w + 'px'; st.style.height = Math.floor(w / E.ASPECT) + 'px';
  syncSel();
}
if (typeof ResizeObserver === 'function') new ResizeObserver(fit).observe($('stageWrap')); else window.addEventListener('resize', fit);

// ---------------------------------------------------------------- đo lớp trên khung xem
/** Hộp (% khung) của từng lớp trong cảnh đang xem, theo thứ tự vẽ. Đo thẳng từ DOM nên chữ nhiều dòng, xoay… đều đúng. */
function measureAll() {
  const sc = tp.stage.children[S.scene], f = $('stage').getBoundingClientRect();
  if (!sc || !f.width || !S.draft) return [];
  const byId = new Map(curLayers().map(l => [l.id, l])), out = [];
  for (const node of sc.children) {
    const l = byId.get(node.dataset.id); if (!l) continue;
    const r = node.getBoundingClientRect();
    out.push({ id: l.id, type: l.type, shape: l.shape, strokeW: l.strokeW, rect: { l: (r.left - f.left) / f.width * 100, t: (r.top - f.top) / f.height * 100, w: r.width / f.width * 100, h: r.height / f.height * 100 } });
  }
  return out;
}

function syncSel() {
  const box = $('sel'), it = S.sel ? measureAll().find(i => i.id === S.sel) : null;
  if (!it) { box.hidden = true; return; }
  box.hidden = false;
  box.style.left = it.rect.l + '%'; box.style.top = it.rect.t + '%'; box.style.width = it.rect.w + '%'; box.style.height = it.rect.h + '%';
  const lay = curLayers().find(l => l.id === S.sel), f = $('stage').getBoundingClientRect(), hs = E.handlesShown(lay, it.rect.w / 100 * f.width, it.rect.h / 100 * f.height);
  for (const b of box.querySelectorAll('b')) b.hidden = !hs.includes(b.dataset.h);
}
const nodeOf = id => { const sc = tp.stage.children[S.scene]; return sc ? [...sc.children].find(n => n.dataset.id === id) || null : null; };
function markDirty() { S.dirty = true; drawStatus(); }
/** Có khác bản đã mở/đã lưu không (cảnh hoặc tên). Hoàn tác hết về bản gốc thì hết nhãn "đã sửa". */
function recomputeDirty() { S.dirty = JSON.stringify(S.draft.scenes) !== S.base || S.draft.name !== S.baseName || JSON.stringify(S.draft.ambient || null) !== S.baseAmb || JSON.stringify(S.draft.bg) !== S.baseBg; }   // U12.4b.c: + nền động

// ---------------------------------------------------------------- hoàn tác / làm lại (16.7d)
// Mỗi bước = ảnh chụp các cảnh + cảnh đang xem + lớp đang chọn, chụp NGAY TRƯỚC khi sửa. Mẫu ≤ 40 lớp nên 50 ảnh chụp chỉ vài trăm KB.
const snap = () => JSON.stringify({ scenes: S.draft.scenes, scene: S.scene, sel: S.sel, amb: S.draft.ambient || null, bg: S.draft.bg });   // U12.4b.c: nền động cũng hoàn tác được
function rec(label, key) { if (!S.draft) return; S.hist.record(snap(), label, key, Date.now()); drawHist(); }
function drawHist() {
  $('hUndo').disabled = !S.hist.canUndo(); $('hRedo').disabled = !S.hist.canRedo();
  $('hUndo').title = 'Hoàn tác' + (S.hist.canUndo() ? ': ' + S.hist.nextUndoLabel() : '') + ' (Ctrl+Z)';
  $('hRedo').title = 'Làm lại' + (S.hist.canRedo() ? ': ' + S.hist.nextRedoLabel() : '') + ' (Ctrl+Y hoặc Ctrl+Shift+Z)';
}
async function travel(dir) {
  if (S.play || !S.draft || S.drag) return;
  endEdit(false);
  const e = dir < 0 ? S.hist.undo(snap()) : S.hist.redo(snap());
  if (!e) { say(dir < 0 ? 'Không còn gì để hoàn tác.' : 'Không còn gì để làm lại.'); drawHist(); return; }
  const o = JSON.parse(e.state);
  S.draft.scenes = o.scenes; S.scene = Math.max(0, Math.min(o.scene, o.scenes.length - 1));
  if (o.amb) S.draft.ambient = o.amb; else delete S.draft.ambient;
  if (o.bg) S.draft.bg = o.bg;
  S.sel = curLayers().some(l => l.id === o.sel) ? o.sel : null;
  recomputeDirty();
  drawHist(); drawScenes(); drawLayers();
  await redraw();
  say((dir < 0 ? 'Đã hoàn tác: ' : 'Đã làm lại: ') + e.label + (S.dirty ? '' : ' · về đúng bản gốc, không còn thay đổi'));
}
$('hUndo').onclick = () => { travel(-1); $('hit').focus({ preventScroll: true }); };
$('hRedo').onclick = () => { travel(1); $('hit').focus({ preventScroll: true }); };

// ---------------------------------------------------------------- vẽ khung xem
async function redraw() {
  const my = ++S.tok;
  if (!S.draft) { tp.clear(); syncSel(); return; }
  let t = S.draft;
  if (S.filled) { try { t = (await bridge.call('tplResolve', [S.draft])) || S.draft; } catch (e) { t = S.draft; } if (my !== S.tok) return; }
  await tp.apply(t);
  if (my !== S.tok) return;
  tp.go(S.scene);
  syncSel(); drawStatus();
}

// ---------------------------------------------------------------- chọn lớp
function select(id) {
  S.sel = id && curLayers().some(l => l.id === id) ? id : null;
  syncSel(); drawLayers(); drawStatus();
  if (S.sel) { const b = $('lbox').querySelector('[data-id="' + S.sel + '"]'); if (b && b.scrollIntoView) b.scrollIntoView({ block: 'nearest' }); }
}
const hitAt = e => { const f = $('stage').getBoundingClientRect(); return E.hitTest(measureAll(), (e.clientX - f.left) / f.width * 100, (e.clientY - f.top) / f.height * 100); };
$('hit').addEventListener('pointerdown', e => {
  if (e.button !== 0) return;
  e.preventDefault(); $('hit').focus({ preventScroll: true });
  if (S.play) { stopPlay(); return; }
  const id = hitAt(e); select(id);
  if (id) startDrag('move', e);
});
$('hit').addEventListener('pointermove', e => { if (!S.drag) $('hit').classList.toggle('over', !!hitAt(e)); });
$('hit').addEventListener('dblclick', e => { e.preventDefault(); const id = hitAt(e); if (id) { select(id); startEdit(id); } });
$('hit').addEventListener('keydown', e => { if ((e.key === 'Enter' || e.key === 'F2') && S.sel) { e.preventDefault(); startEdit(S.sel); } });
for (const b of $('sel').querySelectorAll('b')) b.addEventListener('pointerdown', e => { if (e.button !== 0) return; e.preventDefault(); e.stopPropagation(); startDrag('resize', e, b.dataset.h); });
document.addEventListener('keydown', e => {
  if (e.key !== 'Escape') return;
  if (S.play) { stopPlay(); e.preventDefault(); return; }
  if (S.drag) { cancelDrag(); e.preventDefault(); return; }
  if (S.sel) { select(null); e.preventDefault(); }
});

// ---------------------------------------------------------------- kéo dời / đổi cỡ
// Kéo dời: chỉ đổi vị trí ngay trên khung xem (không vẽ lại cả mẫu), thả chuột mới ghi vào bản nháp.
// Đổi cỡ: chỉ vẽ lại khung chọn lúc kéo; thả chuột mới ghi và vẽ lại mẫu (chữ, hiệu ứng nền chạy lại một lần).
function showGuides(x, y) { $('gv').hidden = !x; $('gh').hidden = !y; }
function startDrag(kind, e, handle) {
  const lay = curLayers().find(l => l.id === S.sel), f = $('stage').getBoundingClientRect(), it = lay && measureAll().find(i => i.id === lay.id);
  if (!lay || !it || !f.width) return;
  S.drag = { kind, id: lay.id, handle, x0: e.clientX, y0: e.clientY, fw: f.width, fh: f.height, rect0: it.rect, moved: false, patch: null };
  window.addEventListener('pointermove', onDragMove); window.addEventListener('pointerup', onDragUp); window.addEventListener('pointercancel', cancelDrag);
}
function endDrag() {
  S.drag = null; showGuides(false, false);
  window.removeEventListener('pointermove', onDragMove); window.removeEventListener('pointerup', onDragUp); window.removeEventListener('pointercancel', cancelDrag);
}
function onDragMove(e) {
  const d = S.drag; if (!d) return;
  if (!d.moved && Math.hypot(e.clientX - d.x0, e.clientY - d.y0) < 3) return;        // chưa kéo đủ xa: coi như bấm
  d.moved = true;
  const lay = curLayers().find(l => l.id === d.id); if (!lay) { cancelDrag(); return; }
  const dx = (e.clientX - d.x0) / d.fw * 100, dy = (e.clientY - d.y0) / d.fh * 100;
  if (d.kind === 'move') {
    const r = E.moveTo(lay, dx, dy, !e.altKey), node = nodeOf(d.id);
    d.patch = { x: r.x, y: r.y };
    if (node) { node.style.left = (r.x / 100 * window.createTpl.W) + 'px'; node.style.top = (r.y / 100 * window.createTpl.H) + 'px'; }
    showGuides(r.snapX, r.snapY); syncSel();
  } else {
    const r = E.resizePatch(lay, d.handle, d.rect0, dx, dy); if (!r) return;
    d.patch = r.patch;
    const box = $('sel'); box.style.left = r.rect.l + '%'; box.style.top = r.rect.t + '%'; box.style.width = r.rect.w + '%'; box.style.height = r.rect.h + '%';
  }
}
function onDragUp() {
  const d = S.drag; if (!d) return;
  const lay = curLayers().find(l => l.id === d.id), patch = d.patch, kind = d.kind, moved = d.moved;
  endDrag();
  if (!lay || !moved || !patch) return;
  if (Object.keys(patch).every(k => lay[k] === patch[k])) return;                  // kéo xong về đúng chỗ cũ: không phải một sửa đổi
  rec(kind === 'resize' ? 'đổi cỡ lớp' : 'dời lớp');
  Object.assign(lay, patch); markDirty();
  if (kind === 'resize') redraw(); else syncSel();
}
function cancelDrag() {
  if (!S.drag) return;
  const moved = S.drag.moved; endDrag();
  if (moved) redraw();                                   // vẽ lại từ bản nháp (chưa bị đổi) để trả lớp về chỗ cũ
}

// ---------------------------------------------------------------- 16.7c: phím mũi tên · thứ tự lớp · nhân bản · xoá
// Mũi tên chỉ đổi vị trí ngay trên khung xem (như kéo dời, không vẽ lại cả mẫu). Đổi thứ tự / nhân bản / xoá làm đổi cấu trúc nên vẽ lại mẫu một lần.
const maxLayers = () => (S.list && S.list.max && S.list.max.layers) || 40;
const layerName = l => E.labelOf(l, 24);
function nudgeSel(key, big) {
  if (S.play) return;
  const lay = curLayers().find(l => l.id === S.sel); if (!lay) return false;
  const r = E.nudge(lay, key, big); if (!r) return false;
  const x0 = Number.isFinite(lay.x) ? lay.x : 50, y0 = Number.isFinite(lay.y) ? lay.y : 50;
  if (r.x === x0 && r.y === y0) { say('Lớp đang ở sát mép khung, không dời thêm được theo hướng này.'); return true; }
  rec('dời lớp bằng phím', 'nudge:' + lay.id);
  lay.x = r.x; lay.y = r.y;
  const node = nodeOf(lay.id);
  if (node) { node.style.left = (r.x / 100 * window.createTpl.W) + 'px'; node.style.top = (r.y / 100 * window.createTpl.H) + 'px'; }
  syncSel(); markDirty();
  return true;
}
/** S7.2c: ẩn/hiện lớp đang chọn (có Hoàn tác). */
function toggleHidden() {
  if (S.play) return;
  const lay = curLayers().find(l => l.id === S.sel); if (!lay) return;
  const hide = lay.hidden !== true;
  rec(hide ? 'ẩn lớp' : 'hiện lớp');
  if (hide) lay.hidden = true; else delete lay.hidden;
  markDirty(); drawLayers();
  redraw().then(() => say((hide ? 'Đã ẩn lớp: ' : 'Đã hiện lớp: ') + layerName(lay)));
}
function reorderSel(how) {
  if (S.play) return;
  const lay = curLayers().find(l => l.id === S.sel); if (!lay) return;
  const r = E.reorder(curLayers(), lay.id, how);
  if (!r.moved) { say(how === 'up' || how === 'top' ? 'Lớp này đã nằm trên cùng.' : 'Lớp này đã nằm dưới cùng.'); return; }
  rec('đổi thứ tự lớp');
  curScene().layers = r.layers; markDirty(); drawLayers();
  const msg = (how === 'up' || how === 'top' ? 'Đã đưa lên ' : 'Đã đưa xuống ') + (how === 'up' || how === 'down' ? 'một nấc: ' : (how === 'top' ? 'trên cùng: ' : 'dưới cùng: ')) + layerName(lay);
  redraw().then(() => say(msg));
}
function duplicateSel() {
  if (S.play) return;
  const L = curLayers(), i = L.findIndex(l => l.id === S.sel); if (i < 0) return;
  if (E.countLayers(S.draft) >= maxLayers()) { say('Mẫu đã đủ ' + maxLayers() + ' lớp (tính cả các cảnh) nên không nhân bản thêm được. Xoá bớt một lớp rồi thử lại.', true); return; }
  const c = E.duplicateLayer(L[i], new Set(L.map(l => l.id))); if (!c) return;
  endEdit(true);
  rec('nhân bản lớp');
  L.splice(i + 1, 0, c); S.sel = c.id; markDirty(); drawLayers();
  redraw().then(() => say('Đã nhân bản: ' + layerName(c) + ' (bản sao nằm ngay trên lớp gốc, dời xuống-phải một chút).'));
}
function addText(nested) {
  if (S.play || !S.draft) return;
  const L = curLayers(), add = E.textLayers(nested, L.map(l => l.id));
  if (E.countLayers(S.draft) + add.length > maxLayers()) { say('Mẫu chỉ chứa tối đa ' + maxLayers() + ' lớp (tính cả các cảnh). Xoá bớt rồi thử lại.', true); return; }
  endEdit(true);
  rec(nested ? 'thêm chữ lồng' : 'thêm chữ');
  L.push(...add); S.sel = add[add.length - 1].id; markDirty(); drawLayers();
  redraw().then(() => say(nested ? 'Đã thêm chữ lồng (2 lớp). Sửa chữ ở từng lớp bằng nhấp đúp.' : 'Đã thêm chữ. Nhấp đúp để sửa.'));
}
function removeSel() {
  if (S.play) return;
  const lay = curLayers().find(l => l.id === S.sel); if (!lay) return;
  const name = layerName(lay), r = E.removeLayer(curLayers(), lay.id); if (!r.removed) return;
  endEdit(false); rec('xoá lớp');
  curScene().layers = r.layers; S.sel = r.nextSel; markDirty(); drawLayers();
  redraw().then(() => say('Đã xoá lớp: ' + name + (r.nextSel ? '' : ' · cảnh này hết lớp')));
}
const keepFocus = () => $('hit').focus({ preventScroll: true });
$('lUp').onclick = () => { reorderSel('up'); keepFocus(); };
$('lDown').onclick = () => { reorderSel('down'); keepFocus(); };
$('lDup').onclick = () => { duplicateSel(); keepFocus(); };
$('lAdd').onclick = () => { addText(false); keepFocus(); };
$('lNest').onclick = () => { addText(true); keepFocus(); };
$('lDel').onclick = () => { removeSel(); keepFocus(); };
document.addEventListener('keydown', e => {
  if (e.defaultPrevented || S.drag || S.edit || S.play || e.altKey) return;
  const t = e.target; if (t && (t.tagName === 'TEXTAREA' || t.tagName === 'INPUT' || t.tagName === 'SELECT' || t.isContentEditable)) return;
  const mod = e.ctrlKey || e.metaKey;
  if (mod && !e.altKey && (e.key === 'z' || e.key === 'Z')) { e.preventDefault(); travel(e.shiftKey ? 1 : -1); return; }
  if (mod && !e.shiftKey && (e.key === 'y' || e.key === 'Y')) { e.preventDefault(); travel(1); return; }
  if (!S.sel) return;
  let done = false;
  if (!mod && E.nudge({}, e.key, false)) done = nudgeSel(e.key, e.shiftKey);
  else if (!mod && !e.shiftKey && (e.key === 'Delete' || e.key === 'Backspace')) { removeSel(); done = true; }
  else if (mod && !e.shiftKey && (e.key === 'd' || e.key === 'D')) { duplicateSel(); done = true; }
  else if (!e.shiftKey && (e.key === ']' || e.key === '[')) { reorderSel(e.key === ']' ? (mod ? 'top' : 'up') : (mod ? 'bottom' : 'down')); done = true; }
  if (done) e.preventDefault();
});

// ---------------------------------------------------------------- 16.8b: chuỗi cảnh
// Thêm / nhân bản / xoá / dời cảnh làm đổi cấu trúc mẫu nên vẽ lại một lần; đổi thời gian chỉ ghi số, không cần vẽ lại.
const maxScenes = () => (S.list && S.list.max && S.list.max.scenes) || E.MAX_SCENES;
const sceneNo = i => 'cảnh ' + (i + 1);
function afterSceneChange(msg) {
  S.sel = null; markDirty(); drawScenes(); drawLayers();
  redraw().then(() => say(msg));
}
function addSceneCmd() {
  if (S.play || !S.draft) return;
  endEdit(true);
  const r = E.addScene(S.draft.scenes, S.scene);
  if (!r.ok) { say('Mẫu đã đủ ' + maxScenes() + ' cảnh nên không thêm được nữa. Xoá bớt một cảnh rồi thử lại.', true); return; }
  rec('thêm cảnh'); S.draft.scenes = r.scenes; S.scene = r.index;
  afterSceneChange('Đã thêm ' + sceneNo(r.index) + ' (có sẵn một dòng chữ để sửa; thời gian lấy theo cảnh trước). Nhấp đúp vào chữ để sửa.');
}
function dupSceneCmd() {
  if (S.play || !S.draft) return;
  endEdit(true);
  const r = E.duplicateScene(S.draft.scenes, S.scene);
  if (!r.ok) {
    say(r.reason === 'MAX' ? 'Mẫu đã đủ ' + maxScenes() + ' cảnh nên không nhân bản thêm được. Xoá bớt một cảnh rồi thử lại.'
      : r.reason === 'LAYERS' ? 'Nhân bản cảnh này cần thêm ' + r.need + ' lớp nhưng mẫu đang có ' + r.have + '/' + maxLayers() + ' lớp (tính cả các cảnh), nên không đủ chỗ. Xoá bớt lớp rồi thử lại.' : 'Không có cảnh để nhân bản.', true);
    return;
  }
  rec('nhân bản cảnh'); S.draft.scenes = r.scenes; S.scene = r.index;
  afterSceneChange('Đã nhân bản thành ' + sceneNo(r.index) + ' (nằm ngay sau cảnh gốc).');
}
function delSceneCmd() {
  if (S.play || !S.draft) return;
  endEdit(false);
  const r = E.removeScene(S.draft.scenes, S.scene);
  if (!r.ok) { say(r.reason === 'LAST' ? 'Mẫu phải có ít nhất 1 cảnh nên không xoá cảnh cuối cùng được.' : 'Không có cảnh để xoá.', true); return; }
  const gone = S.scene; rec('xoá cảnh'); S.draft.scenes = r.scenes; S.scene = r.index;
  afterSceneChange('Đã xoá ' + sceneNo(gone) + '. Đang xem ' + sceneNo(r.index) + '.');
}
function moveSceneCmd(dir) {
  if (S.play || !S.draft) return;
  endEdit(true);
  const r = E.moveScene(S.draft.scenes, S.scene, dir);
  if (!r.moved) { say(dir < 0 ? 'Đây đã là cảnh đầu tiên.' : 'Đây đã là cảnh cuối cùng.'); return; }
  rec('dời cảnh'); S.draft.scenes = r.scenes; S.scene = r.index;
  afterSceneChange('Đã dời sang ' + sceneNo(r.index) + ' (phát ' + (dir < 0 ? 'sớm' : 'muộn') + ' hơn).');
}
function commitSeconds() {
  if (S.play) return;
  const inp = $('sSec'), sc = curScene(); if (!sc) return;
  const keep = () => { inp.value = E.fmtSec(E.sceneMs(sc)); inp.classList.remove('bad'); };
  const r = E.parseSeconds(inp.value);
  if (!r) { keep(); inp.classList.add('bad'); say('Thời gian phải là số giây, ví dụ 8 hoặc 6,5 (từ 1,5 đến 60). Giữ nguyên ' + E.fmtSec(E.sceneMs(sc)) + ' giây.', true); setTimeout(() => inp.classList.remove('bad'), 1500); return; }
  inp.classList.remove('bad');
  if (r.ms === sc.ms) { keep(); if (r.clamped) say('Thời gian chỉ nhận từ 1,5 đến 60 giây, đã lấy ' + E.fmtSec(r.ms) + ' giây.'); return; }
  rec('đổi thời gian cảnh', 'sec:' + S.scene); sc.ms = r.ms; inp.value = E.fmtSec(r.ms); markDirty(); relabelScenes();
  say(sceneNo(S.scene)[0].toUpperCase() + sceneNo(S.scene).slice(1) + ' hiện ' + E.fmtSec(r.ms) + ' giây' + (r.clamped ? ' (ngoài 1,5–60 giây nên đã kẹp lại)' : '') + '. Cả vòng ' + E.fmtSec(E.chainMs(S.draft.scenes)) + ' giây.');
}
/** Nút chuỗi cảnh + ô thời gian + dòng tổng. Gọi mỗi khi cảnh đổi (drawScenes). Không ghi đè ô thời gian khi người dùng đang gõ dở. */
function drawStools() {
  const n = S.draft ? S.draft.scenes.length : 0, sc = curScene();
  $('sAdd').disabled = !n || n >= maxScenes(); $('sDup').disabled = !n || n >= maxScenes(); $('sDel').disabled = n <= 1;
  $('sPlay').disabled = n < 2 && !S.play; $('sPlay').title = n < 2 ? 'Cần từ 2 cảnh để phát thử' : 'Phát thử cả chuỗi cảnh từ cảnh đang xem, đúng thời gian từng cảnh, tự lặp (Esc hoặc bấm vào khung để dừng)';
  $('sLeft').disabled = !n || S.scene <= 0; $('sRight').disabled = !n || S.scene >= n - 1; $('sSec').disabled = !sc;
  if (document.activeElement !== $('sSec')) $('sSec').value = sc ? E.fmtSec(E.sceneMs(sc)) : '';
  $('sInfo').textContent = n ? n + '/' + maxScenes() + ' cảnh · cả vòng ' + E.fmtSec(E.chainMs(S.draft.scenes)) + ' giây, hết cảnh cuối tự quay về cảnh đầu' : '';
}
$('sAdd').onclick = () => { addSceneCmd(); keepFocus(); };
$('sDup').onclick = () => { dupSceneCmd(); keepFocus(); };
$('sDel').onclick = () => { delSceneCmd(); keepFocus(); };
$('sLeft').onclick = () => { moveSceneCmd(-1); keepFocus(); };
$('sRight').onclick = () => { moveSceneCmd(1); keepFocus(); };
$('sSec').addEventListener('keydown', e => {
  e.stopPropagation();
  if (e.key === 'Enter') { e.preventDefault(); commitSeconds(); keepFocus(); }
  else if (e.key === 'Escape') { e.preventDefault(); const sc = curScene(); $('sSec').value = sc ? E.fmtSec(E.sceneMs(sc)) : ''; keepFocus(); }
});
$('sSec').addEventListener('blur', commitSeconds);

// ---------------------------------------------------------------- 16.8c: phát thử chuỗi cảnh
// Chạy bằng bộ hẹn giờ riêng của cửa sổ soạn (bộ vẽ đứng yên, loop:false): mỗi cảnh hiện đúng `ms`, hết cảnh cuối quay về cảnh đầu.
// Lúc phát thì khoá mọi sửa đổi (nút, phím, danh sách mẫu) để bản nháp không đổi dưới chân; bấm tab cảnh = dừng và nhảy tới cảnh đó.
// `S.timeScale` chỉ để test chạy nhanh (mặc định 1 = đúng thời gian thật).
function playTick() {
  const p = S.play; if (!p) return;
  const left = Math.max(0, p.t0 + p.dur - performance.now()) / Math.max(0.001, S.timeScale);
  say('Đang phát thử · cảnh ' + (p.i + 1) + '/' + S.draft.scenes.length + ' · còn ' + Math.ceil(left / 1000) + ' giây · Esc hoặc bấm vào khung để dừng');
}
function playStep() {
  const p = S.play; if (!p || !S.draft) return;
  p.dur = Math.max(20, E.sceneMs(S.draft.scenes[p.i]) * S.timeScale); p.t0 = performance.now();
  p.timer = setTimeout(() => {
    if (!S.play) return;
    p.i = E.nextScene(p.i, S.draft.scenes.length); S.scene = p.i; p.rounds += p.i === p.first ? 1 : 0;
    tp.go(p.i); drawScenes(); playTick(); playStep();
  }, p.dur);
}
function playChain() {
  if (!S.draft || S.play || S.drag) return;
  if (S.draft.scenes.length < 2) { say('Mẫu chỉ có 1 cảnh nên không có gì để phát thử. Thêm cảnh rồi thử lại.', true); return; }
  endEdit(true);
  S.sel = null; syncSel();
  disarmLed();
  S.play = { i: S.scene, first: S.scene, rounds: 0, timer: null, tick: setInterval(playTick, 250), t0: 0, dur: 0 };
  document.body.classList.add('playing'); $('sPlay').setAttribute('aria-pressed', 'true'); $('sPlay').textContent = '■ Dừng';
  drawLayers(); playTick(); playStep(); keepFocus();
}
/** Dừng phát, ở nguyên cảnh đang hiện. `quiet` = không báo (khi đang chuyển sang việc khác). */
function stopPlay(quiet) {
  const p = S.play; if (!p) return;
  clearTimeout(p.timer); clearInterval(p.tick); S.play = null;
  document.body.classList.remove('playing'); $('sPlay').setAttribute('aria-pressed', 'false'); $('sPlay').textContent = '▶ Phát thử';
  drawScenes(); drawLayers(); syncSel();
  if (!quiet) say('Đã dừng phát thử ở cảnh ' + (S.scene + 1) + '/' + S.draft.scenes.length + '. Muốn sửa cảnh nào thì bấm tab cảnh đó.');
}
$('sPlay').onclick = () => { if (S.play) stopPlay(); else playChain(); keepFocus(); };

// ---------------------------------------------------------------- 16.9a: Lưu mẫu / Lưu bản mới / Xoá mẫu / Tên mẫu
const NAME_MAX = 40, cleanName = v => String(v == null ? '' : v).replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, NAME_MAX);
function drawSaveBar() {
  const d = S.draft, nm = $('nameIn');
  if (document.activeElement !== nm) nm.value = d ? d.name : '';
  nm.disabled = !d; $('hSave').disabled = !d || S.saving; $('hSaveAs').disabled = !d || S.saving;
  const can = !!d && !d.builtin; $('hDel').disabled = !can || S.saving; $('hDel').classList.toggle('armed', can && S.delPending === d.id); $('hDel').textContent = can && S.delPending === d.id ? 'Bấm lại để xoá' : 'Xoá mẫu';
}
$('nameIn').addEventListener('input', () => { if (!S.draft) return; const n = cleanName($('nameIn').value); S.draft.name = n || S.baseName; recomputeDirty(); $('nameIn').classList.toggle('bad', !n); drawStatus(); });
$('nameIn').addEventListener('keydown', e => { e.stopPropagation(); if (e.key === 'Enter') { e.preventDefault(); saveCmd(false); } else if (e.key === 'Escape') { e.preventDefault(); $('nameIn').value = S.baseName; if (S.draft) S.draft.name = S.baseName; recomputeDirty(); $('nameIn').classList.remove('bad'); drawStatus(); keepFocus(); } });
$('nameIn').addEventListener('blur', () => { if (!S.draft) return; $('nameIn').classList.remove('bad'); $('nameIn').value = S.draft.name; });
/** Tên khi lưu thành BẢN MỚI: giữ tên người dùng gõ; nếu còn y tên cũ thì thêm hậu tố để phân biệt trong danh sách. */
function nameForCopy(d) {
  const n = cleanName($('nameIn').value) || d.name, tail = d.builtin ? ' (của tôi)' : ' (bản sao)';
  return n === S.baseName ? (n.slice(0, NAME_MAX - tail.length).trim() + tail) : n;
}
async function saveCmd(asNew) {
  if (!S.draft || S.play || S.saving) return;
  endEdit(true); if (S.drag) return;
  const d = S.draft, copy = asNew || d.builtin, name = copy ? nameForCopy(d) : (cleanName($('nameIn').value) || d.name);
  if (!name) { say('Tên mẫu không được để trống.', true); return; }
  S.saving = true; drawSaveBar();
  let r = null;
  try { r = await bridge.call('tplUserSave', [{ id: copy ? 'moi' : d.id, name, group: d.builtin || asNew ? 'Của tôi' : d.group, bg: d.bg, ...(d.ambient ? { ambient: d.ambient } : {}), scenes: d.scenes }]); } catch (e) { r = null; }
  S.saving = false;
  if (!r || !r.template) {
    drawSaveBar();
    say(r && r.reason === 'LICENSE' ? 'Soạn mẫu là tính năng Pro nên chưa lưu được. Bản đang sửa vẫn còn trong cửa sổ này; nhập Key rồi bấm Lưu lại.' : r && r.reason === 'FULL' ? 'Mẫu của tôi đã đủ ' + ((S.list && S.list.max && S.list.max.user) || 30) + ' mẫu nên không lưu thêm được. Xoá bớt một mẫu của bạn rồi lưu lại.' : r && r.reason === 'INVALID' ? 'Mẫu này không hợp lệ nên chưa lưu được.' : 'Không lưu được mẫu. Thử lại sau.', true);
    return;
  }
  const t = r.template;
  try { S.list = await bridge.call('tplList'); } catch (e) { /* giữ danh sách cũ */ }
  S.id = t.id; S.draft = t; S.base = JSON.stringify(t.scenes); S.baseAmb = JSON.stringify(t.ambient || null); S.baseBg = JSON.stringify(t.bg); S.baseName = t.name; S.dirty = false; S.delPending = null; disarmLed();
  S.scene = Math.max(0, Math.min(S.scene, t.scenes.length - 1)); if (!curLayers().some(l => l.id === S.sel)) S.sel = null;
  drawList(); drawScenes(); drawLayers(); drawSaveBar(); await redraw();
  say('Đã lưu "' + t.name + '" vào Mẫu của tôi' + (copy ? ' (bản mới' + (d.builtin ? '; mẫu có sẵn vẫn nguyên' : '') + ')' : '') + '. Mẫu này đã có trong danh sách bên trái.');
}
async function deleteCmd() {
  const d = S.draft; if (!d || d.builtin || S.play || S.saving) return;
  if (S.delPending !== d.id) { S.delPending = d.id; drawSaveBar(); setTimeout(() => { if (S.delPending === d.id) { S.delPending = null; disarmLed(); drawSaveBar(); } }, 5000); say('Xoá "' + d.name + '" khỏi Mẫu của tôi? Bấm "Bấm lại để xoá" trong 5 giây để xác nhận, mẫu bị xoá không lấy lại được.', true); return; }
  S.delPending = null; disarmLed(); S.saving = true; drawSaveBar();
  let r = null; try { r = await bridge.call('tplUserRemove', [d.id]); } catch (e) { r = null; }
  S.saving = false;
  if (!r || !r.ok) { drawSaveBar(); say('Không xoá được mẫu này (có thể đã bị xoá trước đó).', true); try { S.list = await bridge.call('tplList'); drawList(); } catch (e) { /* bỏ */ } return; }
  try { S.list = await bridge.call('tplList'); } catch (e) { /* bỏ */ }
  const first = S.list && (S.list.builtin[0] || S.list.user[0]); S.dirty = false;
  if (first) await loadTemplate(first.id); else { S.draft = null; S.id = null; drawList(); drawScenes(); drawLayers(); drawSaveBar(); await redraw(); }
  say('Đã xoá "' + d.name + '" khỏi Mẫu của tôi.');
}
$('hSave').onclick = () => { saveCmd(false); keepFocus(); };
$('hSaveAs').onclick = () => { saveCmd(true); keepFocus(); };
$('hDel').onclick = () => { deleteCmd(); keepFocus(); };
document.addEventListener('keydown', e => { if ((e.ctrlKey || e.metaKey) && !e.shiftKey && !e.altKey && (e.key === 's' || e.key === 'S')) { e.preventDefault(); if (!S.edit) saveCmd(false); } });

// ---------------------------------------------------------------- 16.9b: Xuất PNG
async function exportPng() {
  if (!S.draft || S.play || S.exporting || S.drag) return;
  endEdit(true);
  S.exporting = true; $('sPng').disabled = true; const idx = S.scene, d = S.draft;
  say('Đang chọn nơi lưu ảnh cảnh ' + (idx + 1) + '…');
  let r = null;
  try { r = await bridge.call('tplExportPng', [{ id: d.id, name: d.name, group: d.group, bg: d.bg, ...(d.ambient ? { ambient: d.ambient } : {}), scenes: d.scenes }, idx]); } catch (e) { r = { ok: false, reason: 'ERR' }; }
  S.exporting = false; $('sPng').disabled = false;
  if (r && r.ok) { say('Đã xuất ảnh ' + r.w + '×' + r.h + ' (cảnh ' + (idx + 1) + ', chữ đã điền theo Thông tin lễ cưới): ' + r.path); return; }
  const why = r && r.reason;
  if (why === 'LICENSE') say('Xuất ảnh mẫu là tính năng Pro. Hãy dùng thử hoặc nhập Key.', true);
  else if (why === 'CANCEL') say('Đã huỷ, chưa xuất ảnh.');
  else if (why === 'BUSY') say('Đang xuất một ảnh khác, đợi xong rồi thử lại.', true);
  else if (why === 'INVALID') say('Mẫu này không hợp lệ nên chưa xuất được ảnh.', true);
  else if (why === 'WRITE') say('Không ghi được file ảnh' + (r.path ? ' vào ' + r.path : '') + '. Thử chọn thư mục khác.', true);
  else say('Không xuất được ảnh' + (r && r.message ? ': ' + r.message : '') + '. Thử lại sau.', true);
}
$('sPng').onclick = () => { exportPng(); keepFocus(); };

// ---------------------------------------------------------------- 16.9c: Lên Preview
// Gửi bản nháp đang soạn (kể cả chưa lưu) cho main; main điền chữ theo Thông tin lễ cưới rồi đưa lên ô Preview của Bàn LED. Chưa lên sóng LED.
async function toPreview() {
  if (!S.draft || S.play || S.staging || S.drag) return;
  endEdit(true);
  S.staging = true; $('sPrev').disabled = true; const d = S.draft;
  let r = null;
  try { r = await bridge.call('tplToPreview', [{ id: d.id, name: d.name, group: d.group, bg: d.bg, ...(d.ambient ? { ambient: d.ambient } : {}), scenes: d.scenes }]); } catch (e) { r = { ok: false, reason: 'ERR' }; }
  S.staging = false; $('sPrev').disabled = false;
  if (r && r.ok) { say('Đã đưa \"' + (r.name || d.name) + '\" lên Preview của Bàn LED (' + d.scenes.length + ' cảnh, tự lặp). Chưa lên màn hình LED: bấm CUT hoặc FADE ở Bàn LED khi cần.'); return; }
  const why = r && r.reason;
  if (why === 'FREE') say(r.message, true);
  else if (why === 'NOMODE') say('Đang ở chế độ KARAOKE nên không có Bàn LED. Chuyển sang FULL hoặc SMIX rồi bấm lại.', true);
  else if (why === 'INVALID') say('Mẫu này không hợp lệ nên chưa đưa lên Preview được.', true);
  else say('Không đưa lên Preview được. Thử lại sau.', true);
}
$('sPrev').onclick = () => { toPreview(); keepFocus(); };

// ---------------------------------------------------------------- 16.9d: Lên LED (bấm hai lần trong 4 giây: tránh lên màn LED nhầm giữa buổi lễ)
function drawLedBtn() { const a = !!S.ledArm; $('sLed').classList.toggle('armed', a); $('sLed').textContent = a ? 'Bấm lại để lên LED' : 'Lên LED'; }
function disarmLed() { if (S.ledArm) { clearTimeout(S.ledArm); S.ledArm = null; drawLedBtn(); } }
async function toLed() {
  if (!S.draft || S.play || S.staging || S.drag) return;
  if (!S.ledArm) {
    endEdit(true);
    S.ledArm = setTimeout(() => { S.ledArm = null; drawLedBtn(); }, 4000); drawLedBtn();
    say('Lên LED: cả mẫu \"' + S.draft.name + '\" sẽ hiện thẳng trên màn hình LED. Bấm \"Bấm lại để lên LED\" trong 4 giây để xác nhận.', true); return;
  }
  disarmLed(); endEdit(true);
  S.staging = true; $('sLed').disabled = true; $('sPrev').disabled = true; const d = S.draft;
  let r = null;
  try { r = await bridge.call('tplToLed', [{ id: d.id, name: d.name, group: d.group, bg: d.bg, ...(d.ambient ? { ambient: d.ambient } : {}), scenes: d.scenes }]); } catch (e) { r = { ok: false, reason: 'ERR' }; }
  S.staging = false; $('sLed').disabled = false; $('sPrev').disabled = false;
  if (r && r.ok) {
    const warn = r.screen === 'BLACK' ? ' Lưu ý: màn hình đang ở chế độ TỐI ĐEN nên chưa thấy gì.' : r.screen === 'STANDBY' ? ' Lưu ý: màn hình đang ở chế độ MÀN CHỜ nên chưa thấy mẫu.' : r.ftb ? ' Lưu ý: Fade To Black đang bật nên màn LED đang tối.' : '';
    say('Đã đưa \"' + (r.name || d.name) + '\" lên màn hình LED (' + d.scenes.length + ' cảnh, tự lặp). Về Karaoke bằng nút K ở Bàn LED.' + warn, !!warn); return;
  }
  const why = r && r.reason;
  if (why === 'NOMODE') say('Đang ở chế độ KARAOKE nên không có Bàn LED. Chuyển sang FULL hoặc SMIX rồi bấm lại.', true);
  else if (why === 'FREE') say(r.message, true);
  else if (why === 'INVALID') say('Mẫu này không hợp lệ nên chưa đưa lên LED được.', true);
  else say('Không đưa lên LED được. Thử lại sau.', true);
}
$('sLed').onclick = () => { toLed(); keepFocus(); };

// ---------------------------------------------------------------- 16.9e: Đặt làm màn chờ
// Lưu mẫu (chữ đã điền ở thời điểm bấm) làm nội dung chế độ MÀN CHỜ của màn TV/LED. Không tự bật màn chờ; đổi Thông tin lễ cưới sau đó thì bấm lại để cập nhật.
async function toStandby() {
  if (!S.draft || S.play || S.staging || S.drag) return;
  endEdit(true); disarmLed();
  S.staging = true; $('sStandby').disabled = true; const d = S.draft;
  let r = null;
  try { r = await bridge.call('tplToStandby', [{ id: d.id, name: d.name, group: d.group, bg: d.bg, ...(d.ambient ? { ambient: d.ambient } : {}), scenes: d.scenes }]); } catch (e) { r = { ok: false, reason: 'ERR' }; }
  S.staging = false; $('sStandby').disabled = false;
  if (r && r.ok) {
    say('Đã đặt \"' + (r.name || d.name) + '\" làm màn chờ' + (r.screen === 'STANDBY' ? ': màn hình đang ở chế độ màn chờ nên đã đổi ngay.' : '. Bấm nút Màn chờ ở điều khiển màn hình để hiện; bỏ bằng \"Bỏ video/hình chờ\".')); return;
  }
  if (r && r.reason === 'FREE') say(r.message, true);
  else if (r && r.reason === 'INVALID') say('Mẫu này không hợp lệ nên chưa đặt làm màn chờ được.', true);
  else say('Không đặt được màn chờ. Thử lại sau.', true);
}
$('sStandby').onclick = () => { toStandby(); keepFocus(); };

// ---------------------------------------------------------------- sửa chữ (nhấp đúp / Enter / F2)
function startEdit(id) {
  if (S.play) return;
  const lay = curLayers().find(l => l.id === id);
  if (!lay || lay.type !== 'text') { if (lay) say('Chỉ lớp chữ mới sửa chữ được. Hình thì kéo dời hoặc kéo chấm để đổi cỡ.'); return; }
  if (S.filled) { say('Đang xem chữ đã điền nên chưa sửa được. Tắt \"Xem chữ đã điền\" rồi sửa.', true); return; }
  endEdit(true);
  const it = measureAll().find(i => i.id === id); if (!it) return;
  const ta = $('tedit'); ta.hidden = false; ta.value = String(lay.text == null ? '' : lay.text);
  const tw = Math.max(it.rect.w, 30);
  ta.style.width = tw + '%'; ta.style.left = Math.max(0, Math.min(it.rect.l, 100 - tw)) + '%'; ta.style.top = Math.min(it.rect.t, 88) + '%';
  S.edit = { id, orig: String(lay.text == null ? '' : lay.text) };
  ta.focus(); ta.select(); say('Đang sửa chữ: Ctrl+Enter hoặc bấm ra ngoài để xong, Esc để huỷ. Chỗ trống như {chuRe} sẽ tự điền theo Thông tin lễ.');
}
function endEdit(commit) {
  if (!S.edit) return;
  const ta = $('tedit'), e = S.edit; S.edit = null; ta.hidden = true;
  const lay = curLayers().find(l => l.id === e.id), back = () => $('hit').focus({ preventScroll: true });
  if (!commit || !lay) { back(); drawStatus(); return; }
  const nt = E.cleanText(ta.value);
  if (nt == null) { back(); say('Chữ không được để trống nên giữ nguyên chữ cũ.', true); return; }
  back();
  if (nt !== e.orig) { rec('sửa chữ'); lay.text = nt; markDirty(); drawLayers(); redraw(); } else drawStatus();
}
$('tedit').addEventListener('keydown', e => {
  e.stopPropagation();
  if (e.key === 'Escape') { e.preventDefault(); endEdit(false); }
  else if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); endEdit(true); }
});
$('tedit').addEventListener('blur', () => endEdit(true));

// ---------------------------------------------------------------- các bảng
function drawList() {
  const box = $('litems'), sel = $('grpSel'); box.textContent = '';
  const L = S.list;
  if (!L) { sel.textContent = ''; sel.disabled = true; box.appendChild(el('div', 'empty', 'Đang nạp danh sách mẫu…')); return; }
  // U12.13a: ô chọn nhóm «Tất cả (n)» + từng nhóm + «Mẫu của tôi»; nhóm biến mất (xoá hết mẫu của tôi…) thì về Tất cả
  S.grp = TplFilter.valid(L, S.grp);
  sel.textContent = ''; sel.disabled = false;
  for (const o of TplFilter.options(L)) { const op = el('option', '', o.label); op.value = o.key; sel.appendChild(op); }
  sel.value = S.grp;
  const add = (t, builtin) => {
    const b = el('button', 'item' + (t.id === S.id ? ' sel' : '')); b.type = 'button'; b.dataset.id = t.id; b.dataset.builtin = builtin ? '1' : '';
    b.title = t.name + ' · ' + t.scenes + ' cảnh, ' + t.layers + ' lớp'; b.setAttribute('aria-current', t.id === S.id ? 'true' : 'false');
    b.appendChild(el('span', '', t.name)); b.onclick = () => openGuarded(t.id); return b;
  };
  const v = TplFilter.apply(L, S.grp);
  if (v.showBuiltin) {
    if (S.grp === TplFilter.ALL) box.appendChild(el('h2', '', 'MẪU CÓ SẴN'));
    for (const g of v.groups) { box.appendChild(el('h2', '', g.name.toUpperCase())); for (const t of g.items) box.appendChild(add(t, true)); }
    if (!v.groups.length) box.appendChild(el('div', 'empty', 'Chưa có mẫu có sẵn.'));
  }
  if (v.showUser) {
    box.appendChild(el('h2', '', 'MẪU CỦA TÔI'));
    for (const t of v.user) box.appendChild(add(t, false));
    if (!v.user.length) box.appendChild(el('div', 'empty', 'Chưa có mẫu của bạn.'));
  }
}
$('grpSel').addEventListener('change', () => { S.grp = $('grpSel').value; drawList(); const on = $('litems').querySelector('.item.sel'); if (on && on.scrollIntoView) on.scrollIntoView({ block: 'nearest' }); });

function drawScenes() {
  const box = $('scenes'); box.textContent = '';
  if (!S.draft) return;
  S.draft.scenes.forEach((sc, i) => {
    const b = el('button', 'stab', E.sceneLabel(i, sc)); b.type = 'button'; b.setAttribute('role', 'tab'); b.setAttribute('aria-selected', String(i === S.scene)); b.dataset.scene = String(i);
    b.onclick = () => { endEdit(true); if (S.play) stopPlay(true); S.scene = i; S.sel = null; tp.go(i); drawScenes(); drawLayers(); syncSel(); drawStatus(); };
    box.appendChild(b);
  });
  const on = box.querySelector('[aria-selected=true]'); if (on && on.scrollIntoView) on.scrollIntoView({ block: 'nearest', inline: 'nearest' });   // 6 cảnh không vừa thanh: tab đang xem luôn hiện
  drawStools();
}

/** Chỉ đổi chữ trên các tab (không dựng lại nút): ô thời gian mất tiêu điểm khi bấm tab, dựng lại nút lúc đó sẽ làm mất cú bấm. */
function relabelScenes() {
  const tabs = $('scenes').querySelectorAll('.stab');
  S.draft.scenes.forEach((sc, i) => { if (tabs[i]) tabs[i].textContent = E.sceneLabel(i, sc); });
  drawStools();
}

function drawLayers() {
  const box = $('lbox'); box.textContent = '';
  box.appendChild(el('h2', '', 'CÁC LỚP (TRÊN CÙNG Ở ĐẦU)'));
  const layers = curLayers();
  for (let i = layers.length - 1; i >= 0; i--) {
    const l = layers[i], b = el('button', 'item'); b.type = 'button'; b.dataset.id = l.id; b.setAttribute('aria-pressed', String(l.id === S.sel));
    b.title = l.type === 'text' ? 'Lớp chữ: ' + String(l.text).replace(/\s+/g, ' ') : E.labelOf(l);
    b.append(el('i', '', E.iconOf(l)), el('span', '', E.labelOf(l)));
    b.onclick = () => select(l.id);
    // S7.2b: nút ▲ ▼ nhân đôi ✕ ngay trên dòng; chọn lớp rồi dùng đúng lệnh của thanh công cụ (có Hoàn tác)
    const row = el('div', 'lrow'), acts = el('span', 'lacts');
    const name = E.labelOf(l);
    for (const [act, text, label, off, fn] of [
      ['up', '▲', 'Đưa lên', i >= layers.length - 1, () => reorderSel('up')],
      ['down', '▼', 'Đưa xuống', i <= 0, () => reorderSel('down')],
      ['eye', l.hidden ? '○' : '●', l.hidden ? 'Hiện' : 'Ẩn', false, () => toggleHidden()],
      ['dup', '⧉', 'Nhân đôi', false, () => duplicateSel()],
      ['del', '✕', 'Xoá', false, () => removeSel()]]) {
      const a = el('button', 'lact', text); a.type = 'button'; a.dataset.act = act; a.title = label + ' lớp'; a.setAttribute('aria-label', label + ' lớp ' + name); a.disabled = off || !!S.play;
      a.onclick = () => { if (S.play) return; select(l.id); fn(); keepFocus(); };
      acts.append(a);
    }
    row.append(b, acts);
    box.appendChild(row);
  }
  if (!layers.length) box.appendChild(el('div', 'empty', 'Cảnh này chưa có lớp nào.'));
  drawTools();
}
/** Nút Lên/Xuống/Nhân bản/Xoá: chỉ bấm được khi có lớp đang chọn (Lên tắt ở lớp trên cùng, Xuống tắt ở lớp dưới cùng). */
function drawTools() {
  const L = curLayers(), i = S.sel ? L.findIndex(l => l.id === S.sel) : -1;
  $('lUp').disabled = i < 0 || i >= L.length - 1; $('lDown').disabled = i <= 0; $('lDup').disabled = i < 0; $('lDel').disabled = i < 0; $('lAdd').disabled = $('lNest').disabled = !S.draft || !!S.play;
}

function drawStatus() {
  if (!S.draft) return;
  const lay = S.sel && curLayers().find(l => l.id === S.sel);
  $('tname').textContent = S.draft.name + (S.draft.builtin ? ' · mẫu có sẵn' : ' · mẫu của tôi') + (S.dirty ? ' · ● đã sửa, chưa lưu' : '');
  say('Cảnh ' + (S.scene + 1) + '/' + S.draft.scenes.length + ' · ' + (lay ? 'Đang chọn: ' + E.labelOf(lay, 40) + (lay.type === 'text' ? ' · kéo hoặc phím mũi tên để dời, nhấp đúp để sửa chữ' : E.canResize(lay) ? ' · kéo hoặc phím mũi tên để dời, kéo chấm để đổi cỡ' : ' · kéo hoặc phím mũi tên để dời (lớp đang xoay nên chưa đổi cỡ bằng chấm)') : 'Bấm vào chữ hoặc hình để chọn') + (S.filled ? ' · đang xem chữ đã điền' : ''));
}

// ---------------------------------------------------------------- nạp mẫu
/** Mẫu đang sửa dở mà bấm mở mẫu khác: lần bấm đầu chỉ báo, bấm lại lần nữa (trong 5 giây) mới bỏ thay đổi. */
function openGuarded(id) {
  if (S.play) stopPlay(true);
  if (S.dirty && S.pending !== id) { S.pending = id; setTimeout(() => { if (S.pending === id) S.pending = null; }, 5000); say('Mẫu này đang sửa dở và chưa lưu. Bấm lại để bỏ thay đổi và mở mẫu khác.', true); return; }
  S.pending = null; loadTemplate(id);
}
async function loadTemplate(id) {
  if (S.play) stopPlay(true);
  endEdit(false); if (S.drag) cancelDrag();
  let t = null;
  try { t = await bridge.call('tplGet', [id]); } catch (e) { t = null; }
  if (!t) { say('Không mở được mẫu này.', true); return; }
  S.id = t.id; S.draft = t; S.scene = 0; S.sel = null; S.dirty = false; S.base = JSON.stringify(t.scenes); S.baseAmb = JSON.stringify(t.ambient || null); S.baseBg = JSON.stringify(t.bg); S.baseName = t.name; S.delPending = null; disarmLed(); S.hist.clear(); drawHist(); drawSaveBar();
  drawList(); drawScenes(); drawLayers();
  await redraw();
}

$('viewFilled').onclick = () => {
  S.filled = !S.filled; $('viewFilled').setAttribute('aria-pressed', String(S.filled));
  redraw();
};

(async () => {
  fit();
  try { S.list = await bridge.call('tplList'); } catch (e) { S.list = null; }
  if (!S.list) { say('Không nạp được danh sách mẫu.', true); drawList(); return; }
  drawList();
  const first = S.list.builtin[0] || S.list.user[0];
  if (first) await loadTemplate(first.id); else say('Chưa có mẫu nào để soạn.', true);
})();
