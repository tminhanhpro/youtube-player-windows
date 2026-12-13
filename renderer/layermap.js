'use strict';
// U6.3 — Hộp thoại Mapping từng lớp, tab «Vị trí · Kích thước» (cửa sổ riêng, mở từ ⚙ của lớp trong SMIX; các lối mở khác nối ở U6.7).
// U6.4 — thêm tab «Cắt mép · Bo góc»: 4 thanh cắt (% cạnh hộp), bo góc (px), nút «Dính mép» cắt đúng phần hộp tràn ra ngoài khung LED, xem trước trong cửa sổ.
// Hộp x,y,w,h của layer.map tính bằng điểm ảnh khung LED. Mọi phép tính nằm ở LayerMap (renderer/layermap-core.js, đã có test); file này chỉ nối giao diện.
// Ghi bằng kmixLayerSet({ map }) — main kiểm tra lại; cửa sổ KHÔNG đụng nhạc/hàng đợi/Bàn LED (R11). Lớp khoá thì không sửa được.
// U6.5 — thêm tab «Viền màu» (độ dày 0–50 px + màu, xem trước) và «Input Mapping» (kéo khung chọn vùng của video nguồn trên một khung hình tĩnh lấy từ clip đang chạy của lớp).
// U6.6 — tab «Vị trí · Kích thước» có khung Xem trước kéo trực tiếp (kéo trong hộp = dời, 4 chấm xanh = kéo góc/corner pin, phím mũi tên = dời 1 px) và nút Hoàn tác / Làm lại (50 bước trong phiên, Ctrl+Z / Ctrl+Y).
const bridge = window.ytp, LM = window.LayerMap;
const $ = id => document.getElementById(id);
const S = { v: null, id: new URLSearchParams(location.search).get('layer') || '', canvas: { w: 1920, h: 1080, auto: true }, armed: false, tab: 'pos', drag: 0, dirty: new Set(), sendBusy: false, want: undefined, h: LM.histNew(), g: null, vb: null };
const REASON = { NOTFOUND: 'Không tìm thấy lớp này (có thể đã bị xoá).', INVALID: 'Giá trị không hợp lệ.', LOCKED: 'Lớp đang khoá. Mở khoá lớp ở SMIX (chuột phải tên lớp) rồi mới sửa được.', SHOW_LOCK: 'Đang KHÓA SHOW (ĐANG DIỄN): hộp Mapping không sửa được. Tắt ĐANG DIỄN ở cửa sổ chính, hoặc giữ nút «Khóa show» 2 giây ở cửa sổ Map LED.' };
/** U7.8: lớp bị khoá riêng HOẶC đang KHÓA SHOW (cùng cờ ĐANG DIỄN, S.live do main báo). Main vẫn kiểm lại (main/maplock.js) nên đây chỉ là phần giao diện. */
const lk = l => !!(l && l.locked) || (typeof S !== 'undefined' && S.live === true);
const lockText = () => (typeof S !== 'undefined' && S.live === true ? REASON.SHOW_LOCK : REASON.LOCKED);

function say(t, bad) { const m = $('msg'); m.textContent = t || ''; m.classList.toggle('bad', !!bad); }
async function call(m, args) { try { return await bridge.call(m, args || []); } catch (e) { say('Lỗi: ' + (e && e.message || e), true); return null; } }
const fmt = n => String(Math.round(n * 100) / 100);
const layers = () => (S.v && Array.isArray(S.v.layers) ? S.v.layers : []);
const cur = () => layers().find(l => l.id === S.id) || null;
const curMap = () => { const l = cur(); return l && l.map ? LM.normMap(l.map) : null; };

// ---------------------------------------------------------------- cỡ khung LED
function setCanvas(info) {
  const eff = info && info.effective, c = eff && eff.canvas;
  if (c && c.mode === 'custom' && c.w > 0 && c.h > 0) S.canvas = { w: c.w, h: c.h, auto: false };
  else if (info && info.display && info.display.w > 0 && info.display.h > 0) S.canvas = { w: info.display.w, h: info.display.h, auto: true };
  else S.canvas = { w: 1920, h: 1080, auto: true };
  $('canvasInfo').textContent = 'Khung LED ' + S.canvas.w + '×' + S.canvas.h + (S.canvas.auto ? ' (Tự động: theo màn hình Output)' : '');
}

// ---------------------------------------------------------------- vẽ lại
function drawSelect() {
  const sel = $('laySel'), ls = layers();
  if (!ls.some(l => l.id === S.id)) S.id = ls.length ? ls[ls.length - 1].id : '';   // chưa chọn / lớp đã xoá: lấy lớp trên cùng
  const sig = ls.map(l => l.id + '|' + l.name + '|' + (l.map ? 1 : 0)).join('~') + '#' + S.id;
  if (sel.dataset.sig === sig) return; sel.dataset.sig = sig;
  sel.replaceChildren();
  ls.forEach((l, i) => { const o = document.createElement('option'); o.value = l.id; o.textContent = (i + 1) + ' · ' + l.name + (l.map ? '  ▭' : ''); sel.appendChild(o); });
  sel.value = S.id;
}
function setIfIdle(id, text) { const e = $(id); if (document.activeElement !== e && !S.dirty.has(id)) e.value = text; }
function draw() {
  drawSelect(); drawHist();
  const l = cur(), m = curMap(), has = !!m, lock = lk(l);
  $('empty').hidden = !l || has; $('form').hidden = !has || S.tab !== 'pos'; $('formCrop').hidden = !has || S.tab !== 'crop'; $('formBorder').hidden = !has || S.tab !== 'border'; $('formInput').hidden = !has || S.tab !== 'input';
  for (const [id, k] of [['tabPos', 'pos'], ['tabCrop', 'crop'], ['tabBorder', 'border'], ['tabInput', 'input']]) $(id).setAttribute('aria-selected', String(S.tab === k));
  $('emptyText').textContent = !l ? 'Chưa có lớp nào để chỉnh.' : lock ? 'Lớp đang khoá: mở khoá ở SMIX trước khi bật Mapping riêng.' : 'Lớp này chưa có Mapping riêng: nó đang chiếu theo vùng LED (hoặc cả khung).';
  $('bEnable').disabled = !l || lock; $('bEnable').hidden = !l;
  $('bResetAll').disabled = !has || lock;
  $('bResetAll').textContent = S.armed ? 'Bấm lần nữa để reset' : 'Reset tất cả'; $('bResetAll').classList.toggle('armed', S.armed);
  if (!has) return;
  for (const e of $('form').querySelectorAll('input,button')) e.disabled = lock && e.id !== 'grid';
  for (const e of $('formCrop').querySelectorAll('input,button')) e.disabled = lock;
  for (const e of $('formBorder').querySelectorAll('input,button')) e.disabled = lock;
  for (const e of $('formInput').querySelectorAll('input,button')) e.disabled = lock && e.id !== 'bStill';
  drawCrop(m, lock); drawBorder(m, lock); drawInput(m, lock); drawDrag(m, lock);
  setIfIdle('nX', fmt(m.x)); setIfIdle('nY', fmt(m.y)); setIfIdle('nW', fmt(m.w)); setIfIdle('nH', fmt(m.h));
  const p = LM.percentView(m, S.canvas); if (!p) return;
  const sl = (id, vid, val, txt) => { if (!S.drag || S.dragId !== id) $(id).value = String(val); $(vid).textContent = txt; };
  sl('sX', 'vX', p.x, fmt(p.x) + ' %'); sl('sY', 'vY', p.y, fmt(p.y) + ' %'); sl('sW', 'vW', p.w, fmt(p.w) + ' %'); sl('sH', 'vH', p.h, fmt(p.h) + ' %'); sl('sR', 'vR', p.rot, fmt(p.rot) + '°');
  if (lock) say(lockText(), true); else if ([REASON.LOCKED, REASON.SHOW_LOCK].includes($('msg').textContent)) say('');
}

// ---------------------------------------------------------------- tab Cắt mép · Bo góc (U6.4)
const CROP = { cL: 'l', cT: 't', cR: 'r', cB: 'b' };
function drawCrop(m, lock) {
  if (S.tab !== 'crop' || !m) return;
  const c = m.crop || { l: 0, t: 0, r: 0, b: 0 };
  for (const [id, k] of Object.entries(CROP)) { const pc = Math.round(c[k] * 1000) / 10; if (!S.drag || S.dragId !== id) $(id).value = String(pc); $('v' + id).textContent = fmt(pc) + ' %'; }
  const mr = LM.maxRadius(m), rad = $('rad'); rad.max = String(Math.max(1, Math.floor(mr)));
  if (!S.drag || S.dragId !== 'rad') rad.value = String(Math.round(m.radius || 0)); $('vrad').textContent = fmt(m.radius || 0) + ' px' + (mr ? ' (tối đa ' + fmt(mr) + ')' : '');
  const ov = canvasOk() ? LM.overflow(m, S.canvas) : null;
  for (const b of document.querySelectorAll('[data-cut]')) {
    const k = b.dataset.cut, any = ov && (k === 'all' ? ov.l + ov.t + ov.r + ov.b > 0 : ov[k] > 0);
    b.disabled = lock || !any; b.title = !ov ? 'Hộp đang xoay hoặc có 4 góc kéo: không có cạnh thẳng để dính' : any ? 'Cắt phần hộp tràn ra ngoài khung ở cạnh này' : 'Cạnh này không tràn ra ngoài khung';
  }
  $('bCropClear').disabled = lock || !(m.crop || m.radius);
  drawPreview(m);
}
/** Xem trước: khung LED thu nhỏ; hộp theo x,y,w,h (+ xoay), phần hiện = sau cắt mép + bo góc. Không có 4 góc kéo (ghi chú ở HTML). */
function drawPreview(m) {
  const pv = $('pv'); if (!canvasOk()) return;
  const cw = S.canvas.w, ch = S.canvas.h; pv.style.aspectRatio = cw + ' / ' + ch;
  const k = pv.clientWidth > 0 ? pv.clientWidth / cw : 0.2;
  const pos = (el, o) => { el.style.left = (m.x / cw * 100) + '%'; el.style.top = (m.y / ch * 100) + '%'; el.style.width = (m.w / cw * 100) + '%'; el.style.height = (m.h / ch * 100) + '%'; el.style.transform = m.rot ? 'rotate(' + m.rot + 'deg)' : ''; };
  const g = $('pvGhost'), f = $('pvFill'); pos(g); pos(f);
  const c = m.crop; f.style.clipPath = c || m.radius ? 'inset(' + (c ? [c.t, c.r, c.b, c.l].map(v => (v * 100) + '%').join(' ') : '0') + (m.radius ? ' round ' + (m.radius * k) + 'px' : '') + ')' : 'none';
}
function sendCrop(r) { if (r) { say(''); send(r); } }
for (const [id, which] of Object.entries(CROP)) {
  const e = $(id);
  e.addEventListener('pointerdown', () => { S.drag++; S.dragId = id; });
  const end = () => { if (S.drag) S.drag--; S.dragId = ''; draw(); };
  e.addEventListener('pointerup', end); e.addEventListener('pointercancel', end);
  e.addEventListener('input', () => { const m = curMap(); if (m) sendCrop(LM.setCrop(m, { [which]: Number(e.value) / 100 })); });
}
{
  const e = $('rad');
  e.addEventListener('pointerdown', () => { S.drag++; S.dragId = 'rad'; });
  const end = () => { if (S.drag) S.drag--; S.dragId = ''; draw(); };
  e.addEventListener('pointerup', end); e.addEventListener('pointercancel', end);
  e.addEventListener('input', () => { const m = curMap(); if (m) sendCrop(LM.setRadius(m, Number(e.value))); });
}
for (const b of document.querySelectorAll('[data-crst]')) b.onclick = () => { const m = curMap(); if (m) sendCrop(LM.resetCropField(m, b.dataset.crst)); };
for (const b of document.querySelectorAll('[data-cut]')) b.onclick = () => { const m = curMap(); if (!m || !canvasOk()) return; const r = LM.cropToCanvas(m, S.canvas, b.dataset.cut); if (r) { say('Đã cắt phần tràn ra ngoài khung: mép hình dính sát mép khung.'); send(r); } };
$('bCropClear').onclick = () => { const m = curMap(); if (m) sendCrop(LM.resetCropField(m, 'all')); };
function setTab(t) { S.tab = t; S.dirty.clear(); if (t === 'input') loadStill(); draw(); }
$('tabPos').onclick = () => setTab('pos'); $('tabCrop').onclick = () => setTab('crop'); $('tabBorder').onclick = () => setTab('border'); $('tabInput').onclick = () => setTab('input');

// ---------------------------------------------------------------- tab Viền màu (U6.5)
function drawBorder(m, lock) {
  if (S.tab !== 'border' || !m) return;
  const b = m.border, w = b ? b.w : 0, color = b ? b.color : '#ffffff';
  if (!S.drag || S.dragId !== 'bdW') $('bdW').value = String(w);
  $('vbdW').textContent = w > 0 ? fmt(w) + ' px' : 'Không viền';
  if (document.activeElement !== $('bdColor')) $('bdColor').value = color;
  $('vbdC').textContent = b ? color : '';
  for (const c of document.querySelectorAll('[data-bc]')) c.setAttribute('aria-pressed', String(!!b && c.dataset.bc === color));
  $('bBdClear').disabled = lock || !b;
  if (!canvasOk()) return;
  const cw = S.canvas.w, ch = S.canvas.h, pv = $('pvB'); pv.style.aspectRatio = cw + ' / ' + ch;
  const k = pv.clientWidth > 0 ? pv.clientWidth / cw : 0.2, c = m.crop;
  const pos = el => { el.style.left = (m.x / cw * 100) + '%'; el.style.top = (m.y / ch * 100) + '%'; el.style.width = (m.w / cw * 100) + '%'; el.style.height = (m.h / ch * 100) + '%'; el.style.transform = m.rot ? 'rotate(' + m.rot + 'deg)' : ''; };
  const g = $('pvBGhost'), f = $('pvBFill'), d = $('pvBBd'); pos(g); pos(f); pos(d);
  f.style.clipPath = c || m.radius ? 'inset(' + (c ? [c.t, c.r, c.b, c.l].map(v => (v * 100) + '%').join(' ') : '0') + (m.radius ? ' round ' + (m.radius * k) + 'px' : '') + ')' : 'none';
  d.style.inset = ''; d.style.left = (m.x / cw * 100) + '%'; d.style.top = (m.y / ch * 100) + '%'; d.style.width = (m.w / cw * 100) + '%'; d.style.height = (m.h / ch * 100) + '%';
  d.style.clipPath = 'none'; d.style.border = ''; d.style.background = 'none';
  // viền = một khung con nằm đúng phần hình còn lại sau khi cắt mép (giống bộ vẽ Output)
  d.replaceChildren(); const inner = document.createElement('div');
  inner.style.cssText = 'position:absolute;box-sizing:border-box;inset:' + (c ? [c.t, c.r, c.b, c.l].map(v => (v * 100) + '%').join(' ') : '0') + ';' + (b ? 'border:' + Math.max(1, b.w * k) + 'px solid ' + b.color + ';' : '') + (m.radius ? 'border-radius:' + (m.radius * k) + 'px;' : '');
  d.appendChild(inner);
}
function sendBorder(r) { if (r) { say(''); send(r); } }
{
  const e = $('bdW');
  e.addEventListener('pointerdown', () => { S.drag++; S.dragId = 'bdW'; });
  const end = () => { if (S.drag) S.drag--; S.dragId = ''; draw(); };
  e.addEventListener('pointerup', end); e.addEventListener('pointercancel', end);
  e.addEventListener('input', () => { const m = curMap(); if (m) sendBorder(LM.setBorder(m, { w: Number(e.value) })); });
  const c = $('bdColor');
  c.addEventListener('input', () => { if (!S.g) gestureStart(); const m = curMap(); if (m) sendBorder(LM.setBorder(m, { color: c.value })); });
  c.addEventListener('change', gestureEnd);   // hộp chọn màu bắn input liên tục: cả lần chọn = một bước Hoàn tác
}
for (const b of document.querySelectorAll('[data-bc]')) b.onclick = () => { const m = curMap(); if (m) sendBorder(LM.setBorder(m, { color: b.dataset.bc })); };
for (const b of document.querySelectorAll('[data-brst]')) b.onclick = () => { const m = curMap(); if (m) sendBorder(LM.resetBorderField(m, b.dataset.brst)); };
$('bBdClear').onclick = () => { const m = curMap(); if (m) sendBorder(LM.resetBorderField(m, 'all')); };

// ---------------------------------------------------------------- tab Input Mapping (U6.5)
// Khung hình tĩnh: lấy từ clip ĐANG CHẠY của lớp (kế hoạch vẽ `kmixRender`, chỉ đọc). Hình -> <img>; video -> tua tới ~10 % rồi chụp vào canvas; Template/nền động/chưa chạy -> khung mẫu 16:9.
// Vùng nguồn tính theo TỈ LỆ khung hình (0..1) nên không phụ thuộc cỡ video.
S.still = { key: '', ratio: 16 / 9, ok: false, busy: 0 };
function stillRow(plan) { return plan && Array.isArray(plan.layers) ? plan.layers.find(r => r && r.id === S.id) || null : null; }
function stillMsg(t) { const ph = $('stPh'); ph.textContent = t || ''; ph.hidden = !t; }
function stillRatio(w, h) { if (w > 0 && h > 0) { S.still.ratio = w / h; $('st').style.aspectRatio = w + ' / ' + h; } }
async function loadStill() {
  const my = ++S.still.busy; S.still.ok = false; $('stImg').hidden = true; $('stCv').style.display = 'none'; stillRatio(16, 9); stillMsg('Đang lấy khung hình…');
  const plan = await call('kmixRender'); if (my !== S.still.busy) return;
  const row = stillRow(plan), clip = row && row.clip, url = clip && typeof clip.url === 'string' ? clip.url : '';
  if (!clip || !url || (clip.kind !== 'video' && clip.kind !== 'image')) { stillMsg(!clip ? 'Lớp này chưa chạy clip nào: đây là khung mẫu 16:9. Chạy một clip trên lớp rồi bấm «Lấy lại khung hình» để xem hình thật.' : 'Clip này (Template/nền động) không có khung hình tĩnh: đây là khung mẫu 16:9, vùng vẫn áp dụng đúng tỉ lệ.'); drawInput(curMap(), false); return; }
  if (clip.kind === 'image') {
    const im = $('stImg'); im.onload = () => { if (my !== S.still.busy) return; stillRatio(im.naturalWidth, im.naturalHeight); im.hidden = false; S.still.ok = true; stillMsg(''); drawInput(curMap(), false); };
    im.onerror = () => { if (my === S.still.busy) stillMsg('Không đọc được hình của lớp: khung mẫu 16:9.'); }; im.src = url; return;
  }
  const v = document.createElement('video'); v.muted = true; v.preload = 'auto'; v.playsInline = true;
  const fail = () => { if (my === S.still.busy) stillMsg('Không lấy được khung hình của video: khung mẫu 16:9.'); };
  v.onerror = fail;
  v.onloadedmetadata = () => { try { v.currentTime = Number.isFinite(v.duration) && v.duration > 0 ? Math.min(v.duration * 0.1, 5) : 0; } catch (e) { fail(); } };
  v.onseeked = () => {
    if (my !== S.still.busy || !v.videoWidth) return fail();
    const cv = $('stCv'), W = Math.min(960, v.videoWidth), H = Math.round(W * v.videoHeight / v.videoWidth); cv.width = W; cv.height = H;
    try { cv.getContext('2d').drawImage(v, 0, 0, W, H); } catch (e) { return fail(); }
    stillRatio(v.videoWidth, v.videoHeight); cv.style.display = 'block'; S.still.ok = true; stillMsg(''); v.removeAttribute('src'); v.load(); drawInput(curMap(), false);
  };
  v.src = url;
}
function drawInput(m, lock) {
  if (S.tab !== 'input' || !m) return;
  const i = LM.inputOf(m), sel = $('stSel');
  sel.style.left = (i.x * 100) + '%'; sel.style.top = (i.y * 100) + '%'; sel.style.width = (i.w * 100) + '%'; sel.style.height = (i.h * 100) + '%';
  sel.style.pointerEvents = lock ? 'none' : '';
  const v = LM.inputView(m);
  for (const [id, k] of [['iX', 'x'], ['iY', 'y'], ['iW', 'w'], ['iH', 'h']]) setIfIdle(id, fmt(v[k]));
  $('bInAll').setAttribute('aria-pressed', String(!m.input));
}
function sendInput(r) { if (r) { say(''); send(r); } }
function commitInput() {
  const m = curMap(); if (!m) return;
  const val = id => { const t = $(id).value.trim().replace(',', '.'); return t !== '' && Number.isFinite(Number(t)) ? Number(t) : null; };
  const o = { x: val('iX'), y: val('iY'), w: val('iW'), h: val('iH') }, bad = Object.keys(o).filter(k => o[k] === null || (k === 'w' || k === 'h') && o[k] < 1);
  for (const [k, id] of [['x', 'iX'], ['y', 'iY'], ['w', 'iW'], ['h', 'iH']]) $(id).classList.toggle('bad', bad.includes(k));
  S.dirty.clear();
  if (bad.length) { say('Số không hợp lệ (Rộng và Cao từ 1 % trở lên).', true); return; }
  say('');
  const r = LM.setInput(m, { x: o.x / 100, y: o.y / 100, w: o.w / 100, h: o.h / 100 });
  if (r) { const v = LM.inputView(r); $('iX').value = fmt(v.x); $('iY').value = fmt(v.y); $('iW').value = fmt(v.w); $('iH').value = fmt(v.h); send(r); }
}
for (const id of ['iX', 'iY', 'iW', 'iH']) {
  const e = $(id);
  e.addEventListener('input', () => S.dirty.add(id));
  e.addEventListener('keydown', ev => { if (ev.key === 'Enter') { ev.preventDefault(); commitInput(); ev.stopPropagation(); } });
  e.addEventListener('blur', () => { if (S.dirty.size) commitInput(); });
}
for (const b of document.querySelectorAll('[data-ip]')) b.onclick = () => { const m = curMap(); if (m) sendInput(LM.inputPreset(m, b.dataset.ip)); };
$('bStill').onclick = () => loadStill();
{
  // kéo khung: trong khung = dời · chấm góc = đổi cỡ · ngoài khung = vẽ khung mới. Gộp ghi nhờ send() (tối đa một lệnh đang bay).
  const st = $('st'); let g = null;
  const pt = ev => { const r = st.getBoundingClientRect(); return { x: r.width > 0 ? (ev.clientX - r.left) / r.width : 0, y: r.height > 0 ? (ev.clientY - r.top) / r.height : 0 }; };
  st.addEventListener('pointerdown', ev => {
    const m = curMap(), l = cur(); if (!m || lk(l) || ev.button > 0) return;
    const p = pt(ev), i = LM.inputOf(m), h = ev.target && ev.target.dataset && ev.target.dataset.h;
    const inside = p.x >= i.x && p.x <= i.x + i.w && p.y >= i.y && p.y <= i.y + i.h;
    g = { mode: h || (inside ? 'move' : 'new'), start: i, p0: p, map: m };
    try { st.setPointerCapture(ev.pointerId); } catch (e) { /* bỏ qua */ }
    ev.preventDefault();
  });
  st.addEventListener('pointermove', ev => {
    if (!g) return; const r = LM.dragInput(g.start, g.mode, g.p0, pt(ev)); if (!r) return;
    const cm = curMap() || g.map; const n = LM.setInput(cm, r); if (n) send(n);
  });
  const end = () => { g = null; };
  st.addEventListener('pointerup', end); st.addEventListener('pointercancel', end);
}

// ---------------------------------------------------------------- Hoàn tác / Làm lại (U6.6) — lịch sử trong phiên, tối đa 50 bước, hàm thuần ở LayerMap.hist*
function hpush(id, before, after) { S.h = LM.histPush(S.h, id, before, after, LM.HIST_MAX); drawHist(); }
function gestureStart() { if (S.g) gestureEnd(); const l = cur(); S.g = l ? { id: l.id, before: curMap() } : null; }
function gestureEnd() {
  const g = S.g; S.g = null; if (!g) return;
  const l = layers().find(x => x.id === g.id); if (l) hpush(g.id, g.before, l.map ? LM.normMap(l.map) : null);
}
function drawHist() {
  const u = S.h.undo.length, r = S.h.redo.length;
  $('bUndo').disabled = !u; $('bRedo').disabled = !r;
  $('bUndo').title = u ? 'Hoàn tác (Ctrl+Z): còn ' + u + ' bước' : 'Chưa có gì để hoàn tác trong phiên này'; $('bRedo').title = r ? 'Làm lại (Ctrl+Y hoặc Ctrl+Shift+Z): còn ' + r + ' bước' : 'Chưa có gì để làm lại';
}
function doHist(dir) {
  gestureEnd();
  const r = dir < 0 ? LM.histUndo(S.h) : LM.histRedo(S.h); if (!r) return;
  const e = r.entry, l = layers().find(x => x.id === e.id);
  if (lk(l)) { say(lockText(), true); return; }   // lớp đang khoá: không dùng bước này, giữ nguyên lịch sử
  S.h = r.hist; drawHist();
  if (!l) { say('Lớp của thao tác này đã bị xoá: bỏ qua bước.', true); return; }
  S.id = e.id; S.armed = false; S.dirty.clear(); $('laySel').dataset.sig = ''; if (S.tab === 'input') loadStill();
  send(dir < 0 ? e.before : e.after, { noHist: true }); say(dir < 0 ? 'Đã hoàn tác.' : 'Đã làm lại.');
}
$('bUndo').onclick = () => doHist(-1); $('bRedo').onclick = () => doHist(1);
document.addEventListener('pointerdown', ev => { if (ev.target && ev.target.closest && ev.target.closest('input[type=range],#st,#pvd')) gestureStart(); }, true);
document.addEventListener('pointerup', () => gestureEnd()); document.addEventListener('pointercancel', () => gestureEnd()); window.addEventListener('blur', () => gestureEnd());

// ---------------------------------------------------------------- khung Xem trước kéo trực tiếp (U6.6)
const SVGNS = 'http://www.w3.org/2000/svg';
const sv = (tag, attrs, cls) => { const e = document.createElementNS(SVGNS, tag); if (cls) e.setAttribute('class', cls); for (const [k, v] of Object.entries(attrs || {})) e.setAttribute(k, v); return e; };
const PV = { built: false, grid: [], handles: [] };
function buildDrag() {
  if (PV.built) return; PV.built = true; const svg = $('pvdSvg');
  PV.cv = sv('rect', {}, 'cv'); svg.appendChild(PV.cv);
  for (let i = 1; i < 10; i++) { const a = sv('line', {}, 'gl'), b = sv('line', {}, 'gl'); svg.append(a, b); PV.grid.push([a, b, i]); }
  PV.poly = sv('polygon', {}, 'poly'); svg.appendChild(PV.poly);
  PV.lbl = sv('text', {}, 'lbl'); svg.appendChild(PV.lbl);
  for (let i = 0; i < 4; i++) { const h = sv('circle', { 'data-i': String(i) }, 'hnd'); svg.appendChild(h); PV.handles.push(h); }
}
function drawDrag(m, lock) {
  if (S.tab !== 'pos' || !m || !canvasOk()) return;
  buildDrag();
  const cw = S.canvas.w, ch = S.canvas.h, mx = cw * 0.12, my = ch * 0.12, svg = $('pvdSvg');
  S.vb = { x: -mx, y: -my, w: cw + 2 * mx, h: ch + 2 * my };
  svg.setAttribute('viewBox', S.vb.x + ' ' + S.vb.y + ' ' + S.vb.w + ' ' + S.vb.h);
  $('pvd').classList.toggle('lock', !!lock);
  const set = (e, o) => { for (const [k, v] of Object.entries(o)) e.setAttribute(k, String(v)); };
  set(PV.cv, { x: 0, y: 0, width: cw, height: ch });
  for (const [a, b, i] of PV.grid) { set(a, { x1: cw * i / 10, y1: 0, x2: cw * i / 10, y2: ch }); set(b, { x1: 0, y1: ch * i / 10, x2: cw, y2: ch * i / 10 }); }
  const pts = LM.cornerCanvasPoints(m); if (!pts) return;
  set(PV.poly, { points: pts.map(p => p.x + ',' + p.y).join(' ') });
  const k = svg.clientWidth > 0 ? S.vb.w / svg.clientWidth : cw / 500, fs = Math.round(11 * k);
  PV.handles.forEach((h, i) => set(h, { cx: pts[i].x, cy: pts[i].y, r: 7 * k }));
  set(PV.lbl, { x: 4 * k, y: -6 * k, 'font-size': fs }); PV.lbl.textContent = 'Khung LED ' + cw + '×' + ch;
  $('bStraight').disabled = lock || !m.corners;
}
{
  const pvd = $('pvd'); let pg = null;
  const toCanvas = ev => { const r = $('pvdSvg').getBoundingClientRect(), vb = S.vb; return r.width > 0 && vb ? { x: vb.x + (ev.clientX - r.left) / r.width * vb.w, y: vb.y + (ev.clientY - r.top) / r.height * vb.h } : { x: 0, y: 0 }; };
  pvd.addEventListener('pointerdown', ev => {
    const m = curMap(), l = cur(); if (!m || !l || lk(l) || ev.button > 0) return;
    const p = toCanvas(ev), hi = ev.target && ev.target.dataset ? ev.target.dataset.i : undefined, isPoly = ev.target && ev.target.classList && ev.target.classList.contains('poly');
    if (hi !== undefined && hi !== '') { const pts = LM.cornerCanvasPoints(m), i = +hi; pg = { mode: 'pin', i, m0: m, off: { x: pts[i].x - p.x, y: pts[i].y - p.y } }; }
    else if (isPoly) pg = { mode: 'move', m0: m, p0: p };
    else return;
    try { pvd.setPointerCapture(ev.pointerId); } catch (e) { /* bỏ qua */ }
    pvd.focus({ preventScroll: true }); ev.preventDefault();
  });
  pvd.addEventListener('pointermove', ev => {
    if (!pg) return; const p = toCanvas(ev);
    if (pg.mode === 'move') { const n = LM.moveBy(pg.m0, Math.round(p.x - pg.p0.x), Math.round(p.y - pg.p0.y)); if (n) { say(''); send(n); } return; }
    const n = LM.pinCorner(pg.m0, pg.i, p.x + pg.off.x, p.y + pg.off.y);
    PV.poly.classList.toggle('bad', !n);
    if (n) { say(''); send(n); } else say('Kéo thế này hình bị lõm hoặc chéo nên góc giữ vị trí cũ.', true);
  });
  const end = () => { pg = null; PV.poly && PV.poly.classList.remove('bad'); };
  pvd.addEventListener('pointerup', end); pvd.addEventListener('pointercancel', end);
  pvd.addEventListener('keydown', ev => {
    const d = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[ev.key]; if (!d) return;
    const m = curMap(), l = cur(); ev.preventDefault(); ev.stopPropagation(); if (!m || !l || lk(l)) return;
    const st = ev.shiftKey ? 10 : 1, n = LM.moveBy(m, d[0] * st, d[1] * st); if (n) { say(''); send(n); }
  });
  $('bStraight').onclick = () => { const m = curMap(); if (m) { say('Đã thẳng lại 4 góc.'); send(LM.clearCorners(m)); } };
}

// ---------------------------------------------------------------- ghi (gộp: tối đa một lệnh đang bay, giữ giá trị mới nhất khi kéo thanh trượt)
async function send(map, opts) {
  const l = cur(); if (!l) return;
  if (!(opts && opts.noHist) && !S.g) hpush(l.id, curMap(), map);   // thao tác rời: một bước Hoàn tác; kéo liên tục (S.g) thì ghi một bước khi thả chuột
  if (map) l.map = map; else delete l.map;   // hiện ngay (main sẽ đẩy bản chuẩn hoá về)
  S.want = { id: l.id, map }; draw();
  if (S.sendBusy) return; S.sendBusy = true;
  try {
    while (S.want) {
      const w = S.want; S.want = undefined;
      const r = await call('kmixLayerSet', [w.id, { map: w.map }]);
      if (r && r.reason) { say(REASON[r.reason] || 'Không thực hiện được.', true); S.want = undefined; const v = await call('kmixGet'); if (v) { S.v = v; draw(); } }
    }
  } finally { S.sendBusy = false; }
}
const canvasOk = () => S.canvas && S.canvas.w > 0 && S.canvas.h > 0;

// ---------------------------------------------------------------- thao tác
function commitNumbers() {
  const m = curMap(); if (!m) return;
  const val = id => { const t = $(id).value.trim().replace(',', '.'); return t !== '' && Number.isFinite(Number(t)) ? Number(t) : null; };
  const o = { x: val('nX'), y: val('nY'), w: val('nW'), h: val('nH') }, bad = Object.keys(o).filter(k => o[k] === null || (k === 'w' || k === 'h') && o[k] < 1);
  for (const [k, id] of [['x', 'nX'], ['y', 'nY'], ['w', 'nW'], ['h', 'nH']]) $(id).classList.toggle('bad', bad.includes(k));
  S.dirty.clear();
  if (bad.length) { say('Số không hợp lệ (Rộng và Cao phải từ 1 trở lên).', true); return; }
  say('');
  const r = LM.setBox(m, o, { reset: true });
  if (r) { $('nX').value = fmt(r.x); $('nY').value = fmt(r.y); $('nW').value = fmt(r.w); $('nH').value = fmt(r.h); send(r); }   // ô đang focus cũng cập nhật theo số đã chuẩn hoá
}
for (const id of ['nX', 'nY', 'nW', 'nH']) {
  const e = $(id);
  e.addEventListener('input', () => S.dirty.add(id));
  e.addEventListener('keydown', ev => { if (ev.key === 'Enter') { ev.preventDefault(); commitNumbers(); ev.stopPropagation(); } });
  e.addEventListener('blur', () => { if (S.dirty.size) commitNumbers(); });
}
const SLIDERS = { sX: 'x', sY: 'y', sW: 'w', sH: 'h', sR: 'rot' };
for (const [id, which] of Object.entries(SLIDERS)) {
  const e = $(id);
  e.addEventListener('pointerdown', () => { S.drag++; S.dragId = id; });
  const end = () => { if (S.drag) S.drag--; S.dragId = ''; draw(); };
  e.addEventListener('pointerup', end); e.addEventListener('pointercancel', end);
  e.addEventListener('input', () => {
    const m = curMap(); if (!m || !canvasOk()) return;
    const v = Number(e.value); let r;
    if (which === 'rot') r = LM.setRot(m, v);
    else { const px = LM.fromPercent(which, v, S.canvas); if (px === null) return; r = LM.setBox(m, { [which]: px }, { keepRatio: $('keep').checked && (which === 'w' || which === 'h') }); }
    if (r) send(r);
  });
}
for (const b of document.querySelectorAll('.rst[data-rst]')) b.onclick = () => { const m = curMap(); if (!m) return; const r = LM.resetField(m, b.dataset.rst, S.canvas); if (r) { say(''); send(r); } };
for (const b of document.querySelectorAll('[data-al]')) b.onclick = () => { const m = curMap(); if (!m || !canvasOk()) return; const r = LM.alignTo(m, b.dataset.al, S.canvas); if (r) { say(''); send(r); } };
$('bEnable').onclick = () => { const f = canvasOk() ? LM.fullMap(S.canvas) : null; if (f) { say('Đã bật Mapping riêng: hộp phủ kín khung, chỉnh tiếp ở dưới.'); send(f); } };
$('bResetAll').onclick = () => {
  if (!S.armed) { S.armed = true; draw(); S._t = setTimeout(() => { S.armed = false; draw(); }, 4000); return; }
  clearTimeout(S._t); S.armed = false; say('Đã bỏ Mapping riêng: lớp chiếu theo vùng LED như trước.'); send(null);
};
$('laySel').onchange = () => { S.id = $('laySel').value; S.armed = false; S.dirty.clear(); say(''); $('laySel').dataset.sig = ''; if (S.tab === 'input') loadStill(); draw(); };
$('grid').onchange = async () => { const r = await call('layerMapGridSet', [$('grid').checked]); $('grid').checked = !!r; };
$('bDone').onclick = () => window.close();
document.addEventListener('keydown', e => {
  if (e.key === 'Escape') { e.preventDefault(); window.close(); return; }
  if ((e.ctrlKey || e.metaKey) && !e.altKey && (e.key === 'z' || e.key === 'Z' || e.key === 'y' || e.key === 'Y')) {
    const t = e.target, typing = t && t.tagName === 'INPUT' && !['range', 'checkbox', 'color'].includes(t.type);   // đang gõ số: để Ctrl+Z của ô gõ
    if (typing) return;
    e.preventDefault(); doHist(e.key.toLowerCase() === 'y' || e.shiftKey ? 1 : -1);
  }
});

// ---------------------------------------------------------------- dữ liệu từ main
bridge.on('kmix', v => { if (!v || S.sendBusy) { if (v) S.pending = v; return; } S.v = v; draw(); });
bridge.on('led-output', i => { setCanvas(i); draw(); });
bridge.on('layermap-select', id => { if (typeof id === 'string') { S.id = id; $('laySel').dataset.sig = ''; if (S.tab === 'input') loadStill(); draw(); } });
bridge.on('layermap-grid', on => { $('grid').checked = !!on; });
bridge.on('show-mode', v => { S.live = !!(v && v.live === true); draw(); });   // U7.8 Khóa show: theo cờ ĐANG DIỄN
bridge.on('mode', m => { if (m !== 'SMIX') window.close(); });   // rời SMIX: đóng hộp, dữ liệu giữ ở main
setInterval(() => { if (S.pending && !S.sendBusy) { S.v = S.pending; S.pending = null; draw(); } }, 120);   // bản mới về lúc đang gửi: vẽ sau khi gửi xong
(async () => {
  const mode = await call('getMode'); if (typeof mode === 'string' && mode !== 'SMIX') { window.close(); return; }
  setCanvas(await call('getLedOutput'));
  S.v = await call('kmixGet');
  $('grid').checked = !!(await call('layerMapGrid'));
  { const sm = await call('showModeGet'); S.live = !!(sm && sm.live === true); }
  draw();
})();
