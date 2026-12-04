'use strict';
// GĐ18.3 — Cửa sổ SMIX (cửa sổ riêng, mở bằng nút "Mở SMIX" ở chế độ SMIX).
// Ma trận lớp × cột (mặc định 4 × 6): bấm ô = chạy clip của ô đó trên lớp, bấm tên cột = chạy cả cột. Mỗi lớp chỉ có: tên, nút Ẩn, nút Riêng, nút ■ dừng, một thanh độ mờ.
// Blend, bus A/B, vùng LED sẽ nằm trong ⚙ của lớp (18.4–18.6). Trạng thái thật nằm ở main (main/kmix.js); cửa sổ chỉ gửi lệnh và vẽ lại theo kênh 'kmix'.
// Cửa sổ này KHÔNG đụng nhạc, hàng đợi, Bàn LED (R11). Rời chế độ SMIX thì tự đóng (trạng thái vẫn ở main).
const bridge = window.ytp;
const $ = id => document.getElementById(id);
const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };

const S = { v: null, tabs: [], byId: new Map(), sig: '', pick: null, cells: [], cols: [], heads: [], drag: 0, skipped: [], maxVideos: 6, lp: null, abDrag: 0, zones: [], zoneInfo: null, beat: null, wait: [], fps: null, fpsAt: 0 };
const REASON = {
  RANGE: 'Ô không hợp lệ.', EMPTY: 'Ô này chưa có clip.', NOCLIP: 'Clip đó đã bị xoá khỏi lưới clip.', NOTFOUND: 'Không tìm thấy.',
  INVALID: 'Giá trị không hợp lệ.', NOZONE: 'Vùng đó không còn trong Map LED đang dùng.', MAX: 'Đã đủ số lượng tối đa.', MIN: 'Phải còn ít nhất một.'
};

const deckOf = () => (S.v ? S.v.decks.find(d => d.id === S.v.deck) || S.v.decks[0] : null);
const clipOf = id => (id ? S.byId.get(id) || null : null);
const runOf = layerId => (S.v ? S.v.running.find(r => r.layerId === layerId) || null : null);
function say(t, bad) { const s = $('stMain'); s.textContent = t || ''; s.classList.toggle('bad', !!bad); }
async function call(m, args) { try { return await bridge.call(m, args || []); } catch (e) { say('Lỗi: ' + (e && e.message || e), true); return null; } }
const reasonText = r => REASON[r] || 'Không thực hiện được.';

// ---------------------------------------------------------------- dữ liệu từ main
function setClips(list) {
  S.tabs = list && Array.isArray(list.tabs) ? list.tabs : [];
  S.byId = new Map();
  for (const t of S.tabs) for (const c of t.slots || []) if (c && c.id) S.byId.set(c.id, c);
  if (S.v) update();
  if (S.pick) drawPick();
}
// GĐ18.4: main báo kế hoạch vẽ; cửa sổ này chỉ lấy danh sách lớp bị bỏ vì vượt trần video để cảnh báo
function setRender(p) {
  S.skipped = p && Array.isArray(p.skipped) ? p.skipped : []; S.maxVideos = p && p.maxVideos || S.maxVideos;
  if (S.v) update();
}
function setView(v) {
  if (!v || typeof v !== 'object' || !Array.isArray(v.layers) || !Array.isArray(v.decks)) return;
  S.v = v; sync();
}

// ---------------------------------------------------------------- dựng khung (chỉ khi cấu trúc đổi) + cập nhật tại chỗ
function sync() {
  const d = deckOf(); if (!d) return;
  const sig = S.v.layers.map(l => l.id).join(',') + '|' + d.id + '|' + d.cols.length;
  if (sig !== S.sig) { S.sig = sig; build(); }
  update();
}
function build() {
  const d = deckOf(), n = S.v.layers.length, nc = d.cols.length, mx = $('mx');
  mx.textContent = ''; S.cells = []; S.cols = []; S.heads = [];
  mx.style.gridTemplateColumns = 'minmax(190px,230px) repeat(' + nc + ', minmax(96px,1fr))';
  mx.appendChild(el('div', 'corner', 'Lớp trên cùng ở hàng đầu'));
  for (let c = 0; c < nc; c++) {
    const b = el('button', 'colbtn nav'); b.type = 'button'; b.dataset.c = String(c); b.dataset.r = '-1';
    b.onclick = () => runCol(c);
    mx.appendChild(b); S.cols.push(b);
  }
  for (let L = n - 1; L >= 0; L--) {   // lớp cao nằm trên (như bàn trộn hình)
    const h = el('div', 'lh'), l1 = el('div', 'l1'), nm = el('span', 'nm');
    const bh = el('button', 'sm nav', 'Ẩn'), bs = el('button', 'sm nav', 'Riêng'), bx = el('button', 'sm nav', '■'), bg = el('button', 'sm gear nav', '⚙'), bus = el('span', 'bus', ''), zn = el('span', 'zn', '');
    for (const b of [bh, bs, bx, bg]) b.type = 'button';
    bus.hidden = true; zn.hidden = true;
    bh.onclick = () => layerSet(L, { hidden: !S.v.layers[L].hidden });
    bs.onclick = () => layerSet(L, { solo: !S.v.layers[L].solo });
    bx.onclick = () => stopLayer(L);
    bg.onclick = () => openLp(L);
    l1.append(nm, bh, bs, bx, bg);
    const l2 = el('div', 'l2'), rg = document.createElement('input'), pc = el('span', 'pc');
    rg.type = 'range'; rg.min = '0'; rg.max = '100'; rg.step = '1'; rg.className = 'nav';
    rg.oninput = () => { S.drag++; pc.textContent = rg.value + '%'; sendAlpha(L, +rg.value / 100, false); };
    rg.onchange = () => { sendAlpha(L, +rg.value / 100, true); S.drag = 0; };
    l2.append(bus, zn, rg, pc); h.append(l1, l2); mx.appendChild(h);
    S.heads[L] = { h, nm, bh, bs, bx, bg, bus, zn, rg, pc };
    S.cells[L] = [];
    for (let c = 0; c < nc; c++) {
      const b = el('button', 'cellbtn nav'); b.type = 'button'; b.dataset.l = String(L); b.dataset.c = String(c); b.dataset.r = String(n - 1 - L);
      b.onclick = e => (e.shiftKey ? openPick(L, c) : runCell(L, c));
      b.oncontextmenu = e => { e.preventDefault(); openPick(L, c); };
      b.appendChild(el('span', 't'));
      mx.appendChild(b); S.cells[L][c] = b;
    }
  }
}
function update() {
  const v = S.v, d = deckOf(); if (!v || !d) return;
  // ô chọn bộ
  const sel = $('deckSel');
  if (sel.options.length !== v.decks.length || [...sel.options].some((o, i) => o.value !== v.decks[i].id || o.textContent !== v.decks[i].name)) {
    sel.textContent = '';
    for (const k of v.decks) { const o = el('option', '', k.name); o.value = k.id; sel.appendChild(o); }
  }
  sel.value = d.id;
  $('bDeckAdd').disabled = v.decks.length >= 6;
  // tiêu đề cột
  S.cols.forEach((b, c) => {
    const name = d.cols[c] ? d.cols[c].name : 'Cột ' + (c + 1), n = v.layers.filter((_, L) => d.cells[L + ':' + c]).length;
    b.textContent = '▶ ' + name; b.classList.toggle('cur', v.curCol === c); b.classList.toggle('wait', S.wait.some(w => w.kind === 'col' && w.c === c));
    b.title = n ? 'Chạy cả cột "' + name + '" (' + n + ' clip)' : 'Cột "' + name + '" chưa có clip nào';
    b.setAttribute('aria-label', 'Chạy cả cột ' + name);
  });
  // lớp + ô
  v.layers.forEach((l, L) => {
    const hd = S.heads[L], eff = v.eff && v.eff[L], run = runOf(l.id);
    if (!hd) return;
    hd.nm.textContent = l.name; hd.nm.title = l.name;
    hd.bh.setAttribute('aria-pressed', String(!!l.hidden)); hd.bh.title = l.hidden ? 'Lớp đang ẩn: bấm để hiện lại' : 'Ẩn lớp này (clip vẫn giữ, không hiện trên LED)';
    hd.bs.setAttribute('aria-pressed', String(!!l.solo)); hd.bs.title = l.solo ? 'Đang chỉ hiện lớp này: bấm để bỏ' : 'Chỉ hiện lớp này (Riêng), các lớp khác tạm ẩn';
    hd.bx.disabled = !run; hd.bx.title = run ? 'Dừng lớp này (bỏ clip đang chạy)' : 'Lớp này chưa chạy clip nào';
    hd.bus.hidden = l.bus === 'T'; hd.bus.textContent = l.bus; hd.bus.classList.toggle('b', l.bus === 'B'); hd.bus.title = 'Lớp đang ở bus ' + l.bus + ' (theo thanh A/B)';
    const zi = l.zoneId ? zoneInfo(l.zoneId) : null;
    hd.zn.hidden = !zi; if (zi) { hd.zn.textContent = '▭ ' + zi.name; hd.zn.title = zi.ok ? 'Lớp chiếu trong vùng "' + zi.name + '" của Map LED' : 'Vùng không còn trong Map LED đang dùng: lớp tạm chiếu toàn khung'; hd.zn.classList.toggle('lostz', !zi.ok); }
    hd.bg.title = 'Cài đặt lớp ' + l.name + ': chế độ trộn, bus A/B'; hd.bg.setAttribute('aria-label', 'Cài đặt ' + l.name);
    hd.rg.setAttribute('aria-label', 'Độ mờ ' + l.name); hd.rg.title = 'Độ mờ của ' + l.name;
    if (!S.drag && document.activeElement !== hd.rg) hd.rg.value = String(Math.round(l.alpha * 100));
    if (!S.drag) hd.pc.textContent = Math.round(l.alpha * 100) + '%';
    const vis = !eff || eff.visible;
    hd.h.classList.toggle('dim', !vis);
    for (let c = 0; c < d.cols.length; c++) {
      const b = S.cells[L] && S.cells[L][c]; if (!b) continue;
      const id = d.cells[L + ':' + c] || null, clip = clipOf(id), t = b.firstChild;
      const on = !!(run && id && run.clipId === id && run.col === c);
      b.classList.toggle('empty', !id); b.classList.toggle('on', on); b.classList.toggle('lost', !!(id && (!clip || clip.missing))); b.classList.toggle('dimrow', !vis); b.classList.toggle('wait', S.wait.some(w => w.kind === 'cell' && w.L === L && w.c === c));
      t.textContent = !id ? '＋' : !clip ? 'Clip không còn' : clip.name || 'clip';
      b.title = !id ? 'Ô trống: bấm để chọn clip cho ' + l.name + ' · ' + (d.cols[c] ? d.cols[c].name : 'Cột ' + (c + 1))
        : (on ? 'Đang chạy · ' : '') + (clip ? clip.name : 'Clip không còn') + (clip && clip.missing ? (clip.type === 'fx' ? ' (hiệu ứng không còn)' : clip.type === 'tpl' ? ' (mẫu đã xoá)' : ' (mất file)') : '') + ' — bấm để chạy · chuột phải/F2 đổi clip · Delete xoá ô';
      b.setAttribute('aria-label', l.name + ', ' + (d.cols[c] ? d.cols[c].name : 'Cột ' + (c + 1)) + ': ' + (!id ? 'trống' : clip ? clip.name : 'clip không còn') + (on ? ', đang chạy' : ''));
    }
  });
  const n = v.running.length;
  $('stRun').textContent = n ? 'Đang chạy ' + n + ' lớp: ' + v.running.map(r => (v.layers[r.index] ? v.layers[r.index].name : '?') + ' ← ' + ((clipOf(r.clipId) || {}).name || 'clip')).join(' · ') : 'Chưa lớp nào chạy clip.';
  $('bStopAll').disabled = !n && !(S.beat && S.beat.pending);   // 18.7: còn lệnh đang chờ nhịp thì vẫn bấm được để huỷ
  // thanh A/B (18.5): không kéo thì theo dữ liệu; mờ đi khi chưa lớp nào ở bus A/B
  const ab = $('abSl'); if (!S.abDrag && document.activeElement !== ab) ab.value = String(Math.round(v.ab * 100));
  if (!S.abDrag) $('abPc').textContent = 'A ' + Math.round((1 - v.ab) * 100) + '% · B ' + Math.round(v.ab * 100) + '%';
  $('abBox').classList.toggle('idle', !v.layers.some(l => l.bus !== 'T'));
  if (S.lp) drawLp();
  const sk = new Set(S.skipped.map(x => x.layerId));
  v.layers.forEach((l, L) => { const hd = S.heads[L]; if (hd) hd.h.classList.toggle('skip', sk.has(l.id)); });
  drawFps();
}

// ---------------------------------------------------------------- đồng hồ FPS + cảnh báo quá tải (18.8): cửa sổ TV đo, main lọc rồi đẩy kênh 'kmix-fps'; ở đây chỉ vẽ lại
const FPS_FRESH_MS = 3500;
const fpsFresh = () => !!S.fps && Date.now() - S.fpsAt <= FPS_FRESH_MS;
const fmtFps = v => (v == null ? '…' : String(Math.round(v)));
function setFps(info) {
  if (info && typeof info === 'object' && Array.isArray(info.layers)) { S.fps = info; S.fpsAt = Date.now(); } else S.fps = null;
  drawFps();
}
/** Câu cảnh báo ở thanh dưới: vượt trần video (18.4) và/hoặc quá tải (18.8), cách nhau một dấu cách. */
function warnText() {
  if (!S.v) return '';
  const parts = [], sk = new Set(S.skipped.map(x => x.layerId));
  if (sk.size) parts.push('Vượt ' + S.maxVideos + ' video cùng lúc: ' + S.v.layers.filter(l => sk.has(l.id)).map(l => l.name).join(', ') + ' chưa chạy. Ẩn bớt một lớp video hoặc dùng hình tĩnh.');
  const f = fpsFresh() && !S.fps.hidden ? S.fps : null;
  if (f) {
    const slow = new Set(f.slow || []);
    const names = S.v.layers.filter(l => slow.has(l.id)).map(l => { const x = f.layers.find(y => y.id === l.id); return l.name + (x && x.fps != null ? ' (' + fmtFps(x.fps) + ' hình/giây)' : ''); });
    if (names.length) parts.push('Máy đang quá tải: ' + names.join(', ') + ' chạy chậm. Giảm số lớp video, dùng clip H.264 từ 1080p trở xuống hoặc Ẩn bớt lớp.');
    else if (f.rafBad) parts.push('Máy đang quá tải: màn LED chỉ vẽ được ' + fmtFps(f.raf) + ' hình/giây. Giảm số lớp video hoặc dùng clip nhẹ hơn.');
  }
  return parts.join(' ');
}
function drawFps() {
  const f = fpsFresh() ? S.fps : null, box = $('fpsBox'), val = $('fpsVal'), line = $('stFps');
  const slow = new Set(f && !f.hidden ? f.slow || [] : []);
  if (S.v) S.v.layers.forEach((l, L) => { const hd = S.heads[L]; if (hd) hd.h.classList.toggle('slow', slow.has(l.id)); });
  let why = '';
  if (!f) why = 'Chưa đo (chưa có số liệu từ màn LED).';
  else if (f.hidden) why = 'Cửa sổ LED đang bị ẩn hoặc thu nhỏ nên chưa đo được.';
  else if (!f.playing) why = 'Chưa có video nào đang chạy.';
  const live = !why;
  val.textContent = live ? fmtFps(f.raf) : '—';
  box.classList.toggle('ok', live && !f.overloaded); box.classList.toggle('bad', live && !!f.overloaded);
  const per = live && S.v ? S.v.layers.map(l => ({ l, x: f.layers.find(y => y.id === l.id) })).filter(o => o.x && o.x.playing) : [];
  line.textContent = per.length ? 'Hình/giây từng lớp: ' + per.map(o => o.l.name + ' ' + fmtFps(o.x.fps)).join(' · ') : '';
  box.title = why ? why + ' Số này là số hình mỗi giây màn LED vẽ thật, chỉ đo khi có video đang chạy.'
    : 'Màn LED đang vẽ ' + fmtFps(f.raf) + ' hình/giây' + (f.overloaded ? ' — máy đang quá tải, xem cảnh báo ở thanh dưới.' : '.');
  $('stWarn').textContent = warnText();
}
setInterval(() => { if (S.fps && !fpsFresh()) { S.fps = null; drawFps(); } }, 1000);   // quá 3,5 giây không có số liệu mới thì bỏ (không giữ cảnh báo cũ)

// ---------------------------------------------------------------- lệnh
async function runCell(L, c) {
  const d = deckOf(), id = d && d.cells[L + ':' + c];
  if (!id) { openPick(L, c); return; }
  const r = await call('kmixRunCell', [L, c]); if (!r) return;
  if (r.reason) { say(reasonText(r.reason), true); return; }
  if (r.queued) { markWait({ kind: 'cell', L, c }); say('Chờ ' + waitName(r.queued) + ' kế: ' + S.v.layers[L].name + ' ← ' + ((clipOf(id) || {}).name || 'clip')); return; }
  say(S.v.layers[L].name + ' ← ' + ((clipOf(id) || {}).name || 'clip'));
}
async function runCol(c) {
  const r = await call('kmixRunCol', [c]); if (!r) return;
  if (r.reason === 'EMPTY') { say('Cột này chưa có clip nào. Bấm một ô trống để gán clip.', true); return; }
  if (r.reason) { say(reasonText(r.reason), true); return; }
  if (r.queued) { markWait({ kind: 'col', c }); say('Chờ ' + waitName(r.queued) + ' kế: chạy cột ' + (c + 1) + '.'); return; }
  say('Đã chạy cột ' + (c + 1) + ' (' + r.cells.length + ' clip).');
}
async function stopLayer(L) {
  const l = S.v.layers[L]; if (!l) return;
  const r = await call('kmixStopLayer', [l.id]); if (r && !r.reason) say('Đã dừng ' + l.name + '.');
}
async function layerSet(L, patch) {
  const l = S.v.layers[L]; if (!l) return;
  const r = await call('kmixLayerSet', [l.id, patch]); if (r && r.reason) say(reasonText(r.reason), true);
}
// thanh độ mờ: kéo thì gửi tối đa ~25 lần/giây, thả thì gửi giá trị cuối (cửa sổ không dựng lại trong lúc kéo)
let alphaT = 0, alphaWant = null;
function sendAlpha(L, a, final) {
  alphaWant = { L, a };
  if (final) { clearTimeout(alphaT); alphaT = 0; flushAlpha(); return; }
  if (!alphaT) alphaT = setTimeout(() => { alphaT = 0; flushAlpha(); }, 40);
}
function flushAlpha() { const w = alphaWant; alphaWant = null; if (w) layerSet(w.L, { alpha: w.a }); }

// ---------------------------------------------------------------- thanh A/B (18.5): kéo thì gửi tối đa ~25 lần/giây, thả thì gửi giá trị cuối
let abT = 0, abWant = null;
function sendAb(a, final) {
  abWant = a;
  if (final) { clearTimeout(abT); abT = 0; flushAb(); return; }
  if (!abT) abT = setTimeout(() => { abT = 0; flushAb(); }, 40);
}
async function flushAb() { const a = abWant; abWant = null; if (a == null) return; const r = await call('kmixSetAb', [a]); if (r && r.reason) say(reasonText(r.reason), true); }
$('abSl').oninput = () => { S.abDrag++; const v = +$('abSl').value; $('abPc').textContent = 'A ' + (100 - v) + '% · B ' + v + '%'; sendAb(v / 100, false); };
$('abSl').onchange = () => { sendAb(+$('abSl').value / 100, true); S.abDrag = 0; };

// ---------------------------------------------------------------- ⚙ của lớp: chế độ trộn + bus A/B (18.6 thêm "vùng LED")
// vùng LED (18.6): danh sách lấy từ cài đặt Output LED / Map LED đang dùng (main báo qua kênh 'led-output')
function setZones(info) {
  const e = info && info.effective, z = e && Array.isArray(e.zones) ? e.zones : [];
  S.zones = z.filter(x => x && typeof x.id === 'string').map(x => ({ id: x.id, name: String(x.name || x.id) }));
  S.zoneInfo = e ? { custom: !!(e.canvas && e.canvas.mode === 'custom'), n: S.zones.length } : null;
  if (S.v) update();
}
function zoneInfo(id) { const z = S.zones.find(x => x.id === id); return z ? { name: z.name, ok: true } : { name: id, ok: false }; }
const BUS_HINT = { T: 'Lớp không theo thanh A/B: độ mờ chỉ do thanh độ mờ của lớp.', A: 'Lớp mờ dần khi kéo thanh A/B sang B (hết hẳn ở B). Độ mờ thực = độ mờ lớp × phần A.', B: 'Lớp hiện dần khi kéo thanh A/B sang B (chưa thấy ở A). Độ mờ thực = độ mờ lớp × phần B.' };
function openLp(L) {
  if (!S.v || !S.v.layers[L]) return;
  S.lp = { L, opener: document.activeElement };
  $('lpWrap').hidden = false; drawLp();
  $('lpBlend').focus({ preventScroll: true });
}
function closeLp() {
  const p = S.lp; if (!p) return;
  S.lp = null; $('lpWrap').hidden = true;
  if (p.opener && p.opener.isConnected) p.opener.focus({ preventScroll: true });
}
function drawLp() {
  const p = S.lp, l = p && S.v && S.v.layers[p.L]; if (!l) { closeLp(); return; }
  $('lpTitle').textContent = 'Cài đặt · ' + l.name;
  if (document.activeElement !== $('lpBlend')) $('lpBlend').value = l.blend;
  for (const b of [$('lpT'), $('lpA'), $('lpB')]) b.setAttribute('aria-pressed', String(b.dataset.bus === l.bus));
  $('lpHint').textContent = BUS_HINT[l.bus] || '';
  const sel = $('lpZone'), sig = S.zones.map(z => z.id + '=' + z.name).join('|') + '#' + (l.zoneId || '');
  if (sel.dataset.sig !== sig) {   // chỉ dựng lại danh sách khi đổi (không làm đóng ô chọn đang mở)
    sel.dataset.sig = sig; sel.textContent = '';
    const o0 = el('option', '', 'Toàn khung (không chia vùng)'); o0.value = ''; sel.appendChild(o0);
    for (const z of S.zones) { const o = el('option', '', z.name); o.value = z.id; sel.appendChild(o); }
    if (l.zoneId && !S.zones.some(z => z.id === l.zoneId)) { const o = el('option', '', 'Vùng không còn (đang chiếu toàn khung)'); o.value = l.zoneId; sel.appendChild(o); }
    sel.value = l.zoneId || '';
  }
  sel.disabled = !S.zones.length && !l.zoneId;
  $('lpZoneHint').textContent = !S.zones.length ? 'Chưa có vùng nào. Đặt cỡ xuất ra LED hoặc tạo vùng trong Map LED (menu Bàn LED ở chế độ FULL) rồi quay lại đây.'
    : 'Lớp chỉ hiện trong vùng này, các vùng khác cho lớp khác chiếu (mỗi lớp một vùng = nhiều cánh).';
}
$('lpBlend').onchange = async () => { const p = S.lp, l = p && S.v.layers[p.L]; if (!l) return; const r = await call('kmixLayerSet', [l.id, { blend: $('lpBlend').value }]); if (r && r.reason) say(reasonText(r.reason), true); };
for (const b of [$('lpT'), $('lpA'), $('lpB')]) b.onclick = async () => { const p = S.lp, l = p && S.v.layers[p.L]; if (!l) return; const r = await call('kmixLayerSet', [l.id, { bus: b.dataset.bus }]); if (r && r.reason) say(reasonText(r.reason), true); };
$('lpZone').onchange = async () => { const p = S.lp, l = p && S.v.layers[p.L]; if (!l) return; const r = await call('kmixLayerSet', [l.id, { zoneId: $('lpZone').value }]); if (r && r.reason) { say(reasonText(r.reason), true); drawLp(); } };
$('lpClose').onclick = closeLp;
$('lpWrap').addEventListener('mousedown', e => { if (e.target === $('lpWrap')) closeLp(); });

// ---------------------------------------------------------------- hàng BPM (18.7): đồng hồ nằm ở main (nhịp, gõ nhịp, tự chuyển cột, bám nhịp); cửa sổ chỉ gửi lệnh và vẽ lại theo kênh 'kmix-beat'
const waitName = q => (q === 'bar' ? 'ô nhịp' : 'nhịp');
function markWait(w) { S.wait.push(w); if (S.v) update(); }
function setBeat(info) {
  if (!info || typeof info !== 'object' || typeof info.bpm !== 'number') return;
  const had = S.wait.length; S.beat = info;
  if (!info.pending) S.wait = [];   // hết lệnh chờ nhịp: bỏ dấu "đang chờ" trên ô/cột
  drawBeat(); if (had && !S.wait.length && S.v) update();
}
function drawBeat() {
  const b = S.beat; if (!b) return;
  const inp = $('bpmIn'); if (document.activeElement !== inp) inp.value = String(b.bpm);
  const run = $('bRun'); run.textContent = b.running ? '⏸ Dừng hình' : '▶ Chạy nhịp'; run.classList.toggle('runon', !!b.running);
  run.title = b.running ? 'Dừng hình: đồng hồ nhịp dừng, không tự chuyển cột nữa, hình đang chiếu giữ nguyên' : 'Chạy đồng hồ nhịp (nhịp 1 ngay lúc bấm)';
  const dots = $('beatDots'), nb = b.beatsPerBar || 4;
  if (dots.children.length !== nb) { dots.textContent = ''; for (let i = 0; i < nb; i++) dots.appendChild(document.createElement('i')); }
  [...dots.children].forEach((d, i) => { d.classList.toggle('on', !!b.running && b.beat === i + 1); d.classList.toggle('first', i === 0); });
  const t = $('beatTxt');
  if (!b.running) {
    const idle = b.autoEvery > 0 || b.quant !== 'none';
    t.textContent = idle ? 'Đồng hồ nhịp đang dừng: tự chuyển cột và bám nhịp chưa có tác dụng.' : 'Đồng hồ nhịp đang dừng.'; t.classList.toggle('warn', idle);
  } else {
    t.classList.remove('warn');
    t.textContent = 'Ô nhịp ' + b.bar + ' · nhịp ' + b.beat + (b.pending ? ' · ' + b.pending + ' lệnh chờ ' + waitName(b.quant) + ' kế' : '');
  }
  $('bStopAll').disabled = !(S.v && S.v.running.length) && !b.pending;
  const au = $('autoSel'); if (document.activeElement !== au) au.value = String(b.autoEvery || 0);
  const qs = $('quantSel'); if (document.activeElement !== qs) qs.value = b.quant || 'none';
}
async function tap() {
  const r = await call('kmixTap'); if (!r) return;
  if (r.reason) { say(reasonText(r.reason), true); return; }
  say(r.bpm == null ? 'Gõ thêm một lần nữa để tính BPM.' : 'BPM ' + r.bpm + ' (từ lần gõ gần nhất).');
}
async function bpmTo(go, label) { const r = await go(); if (!r) return; if (r.reason) { say(reasonText(r.reason), true); if (S.beat) $('bpmIn').value = String(S.beat.bpm); return; } if (r.bpm != null) { $('bpmIn').value = String(r.bpm); say(label + r.bpm + ' BPM.'); } }
$('bpmIn').onchange = () => bpmTo(() => call('kmixBpmSet', [$('bpmIn').value]), 'Đã đặt ');
$('bTap').onclick = tap;
$('bHalf').onclick = () => bpmTo(() => call('kmixBpmHalf'), 'Chia đôi: ');
$('bDouble').onclick = () => bpmTo(() => call('kmixBpmDouble'), 'Nhân đôi: ');
$('bRun').onclick = async () => { const on = !(S.beat && S.beat.running), r = await call('kmixBeatRun', [on]); if (r && !r.reason) say(on ? 'Đồng hồ nhịp đang chạy.' : 'Dừng hình: đồng hồ nhịp đã dừng, hình giữ nguyên.'); };
$('bBeat1').onclick = async () => { const r = await call('kmixBeatReset'); if (r && !r.reason) say('Đã về nhịp 1.'); };
$('autoSel').onchange = async () => { const r = await call('kmixAutoSet', [+$('autoSel').value]); if (r && r.reason) { say(reasonText(r.reason), true); drawBeat(); } else if (r) say(r.autoEvery ? 'Tự chuyển cột mỗi ' + r.autoEvery + ' nhịp.' : 'Đã tắt tự chuyển cột.'); };
$('quantSel').onchange = async () => { const r = await call('kmixQuantSet', [$('quantSel').value]); if (r && r.reason) { say(reasonText(r.reason), true); drawBeat(); } else if (r) say(r.quant === 'none' ? 'Bấm ô/cột chạy ngay.' : 'Bấm ô/cột sẽ chạy ở ' + waitName(r.quant) + ' kế tiếp.'); };

// ---------------------------------------------------------------- hộp chọn clip cho ô
function openPick(L, c) {
  const d = deckOf(); if (!d || !S.v.layers[L]) return;
  S.pick = { L, c, opener: document.activeElement, tab: '' };
  const cur = clipOf(d.cells[L + ':' + c]);
  const f = cur && S.tabs.find(t => (t.slots || []).some(x => x && x.id === cur.id));
  S.pick.tab = f ? f.id : (S.tabs[0] ? S.tabs[0].id : '');
  $('pickWrap').hidden = false; drawPick();
  const first = $('pgrid').querySelector('.pc.cur') || $('pgrid').querySelector('.pc');
  (first || $('pClose')).focus({ preventScroll: true });
}
function closePick() {
  const p = S.pick; if (!p) return;
  S.pick = null; $('pickWrap').hidden = true;
  if (p.opener && p.opener.isConnected) p.opener.focus({ preventScroll: true });
}
function drawPick() {
  const p = S.pick, d = deckOf(); if (!p || !d) return;
  const l = S.v.layers[p.L], id = d.cells[p.L + ':' + p.c] || null;
  $('pTitle').textContent = 'Chọn clip cho ' + (l ? l.name : 'lớp') + ' · ' + ((d.cols[p.c] || {}).name || 'Cột ' + (p.c + 1));
  const sel = $('pTab'); sel.textContent = '';
  for (const t of S.tabs) { const o = el('option', '', t.name + ' (' + (t.count || 0) + ')'); o.value = t.id; sel.appendChild(o); }
  if (!S.tabs.find(t => t.id === p.tab)) p.tab = S.tabs[0] ? S.tabs[0].id : '';
  sel.value = p.tab; sel.hidden = S.tabs.length <= 1;
  const grid = $('pgrid'); grid.textContent = '';
  const tab = S.tabs.find(t => t.id === p.tab), clips = tab ? (tab.slots || []).filter(Boolean) : [];
  for (const c of clips) {
    const b = el('button', 'pc nav' + (c.id === id ? ' cur' : '') + (c.missing ? ' lost' : '')); b.type = 'button';
    b.appendChild(document.createTextNode(c.name || 'clip'));
    b.appendChild(el('small', '', (c.type === 'image' ? 'Hình' : c.type === 'tpl' ? 'Template' : c.type === 'fx' ? 'Hiệu ứng' : 'Video') + (c.missing ? (c.type === 'tpl' ? ' · mẫu đã xoá' : c.type === 'fx' ? ' · hiệu ứng không còn' : ' · mất file') : '')));
    b.onclick = () => assign(c.id);
    grid.appendChild(b);
  }
  const none = !S.tabs.some(t => (t.slots || []).some(Boolean));
  $('pempty').hidden = !none; grid.hidden = none;
  if (!none && !clips.length) grid.appendChild(el('div', '', 'Tab này chưa có clip.'));
  $('pClear').disabled = !id;
}
async function assign(clipId) {
  const p = S.pick, d = deckOf(); if (!p || !d) return;
  const r = await call('kmixCellSet', [d.id, p.L, p.c, clipId]); if (!r) return;
  if (r.reason) { say(reasonText(r.reason), true); return; }
  closePick();
  say(clipId ? 'Đã gán "' + ((clipOf(clipId) || {}).name || 'clip') + '" vào ô. Bấm ô để chạy.' : 'Đã xoá ô.');
}
$('pTab').onchange = () => { if (S.pick) { S.pick.tab = $('pTab').value; drawPick(); } };
$('pClear').onclick = () => assign(null);
$('pClose').onclick = closePick;
$('pickWrap').addEventListener('mousedown', e => { if (e.target === $('pickWrap')) closePick(); });

// ---------------------------------------------------------------- thanh trên
$('deckSel').onchange = async () => { const r = await call('kmixDeckUse', [$('deckSel').value]); if (r && r.reason) say(reasonText(r.reason), true); };
$('bDeckAdd').onclick = async () => { const r = await call('kmixDeckAdd', ['']); if (r && r.reason) say(reasonText(r.reason), true); else if (r) say('Đã thêm bộ mới.'); };
$('bStopAll').onclick = async () => { const r = await call('kmixStopAll'); if (r && !r.reason) say(r.stopped ? 'Đã dừng ' + r.stopped + ' lớp.' : 'Không có lớp nào đang chạy.'); };

// ---------------------------------------------------------------- bàn phím
// Mũi tên đi giữa các tên cột và ô (theo hàng/cột); Enter/Space bấm như chuột (nút gốc); F2 hoặc Menu = đổi clip; Delete/Backspace = xoá ô; Escape đóng hộp chọn clip.
function gridKey(e) {
  const t = e.target;
  if (!t || !t.dataset || t.dataset.r === undefined || !(t.classList.contains('cellbtn') || t.classList.contains('colbtn'))) return;
  const r = +t.dataset.r, c = +t.dataset.c;
  const at = (rr, cc) => document.querySelector('#mx [data-r="' + rr + '"][data-c="' + cc + '"]');
  const rows = S.v ? S.v.layers.length : 0, cols = S.cols.length;
  let to = null;
  if (e.key === 'ArrowRight') to = at(r, Math.min(cols - 1, c + 1));
  else if (e.key === 'ArrowLeft') to = at(r, Math.max(0, c - 1));
  else if (e.key === 'ArrowDown') to = at(Math.min(rows - 1, r + 1), c);
  else if (e.key === 'ArrowUp') to = at(Math.max(-1, r - 1), c);
  else if (e.key === 'Home') to = at(r, 0);
  else if (e.key === 'End') to = at(r, cols - 1);
  if (to) { e.preventDefault(); to.focus({ preventScroll: false }); return; }
  if (!t.classList.contains('cellbtn')) return;
  const L = +t.dataset.l;
  if (e.key === 'F2' || e.key === 'ContextMenu') { e.preventDefault(); openPick(L, c); }
  else if (e.key === 'Delete' || e.key === 'Backspace') {
    e.preventDefault(); const d = deckOf();
    if (d && d.cells[L + ':' + c]) call('kmixCellSet', [d.id, L, c, null]).then(x => { if (x && !x.reason) say('Đã xoá ô.'); });
  }
}
document.addEventListener('keydown', e => {
  if (S.lp) {   // ⚙ của lớp: Escape đóng, Tab quay vòng trong hộp
    if (e.key === 'Escape') { e.preventDefault(); closeLp(); }
    else if (e.key === 'Tab') {
      const f = [...$('lp').querySelectorAll('button:not(:disabled), select')];
      const i = f.indexOf(document.activeElement);
      if (e.shiftKey && i <= 0) { e.preventDefault(); f[f.length - 1].focus(); } else if (!e.shiftKey && i === f.length - 1) { e.preventDefault(); f[0].focus(); }
    }
    return;
  }
  if (S.pick) {
    if (e.key === 'Escape') { e.preventDefault(); closePick(); }
    else if (e.key === 'Tab') {   // giữ con trỏ trong hộp
      const f = [...$('pick').querySelectorAll('button:not(:disabled), select:not([hidden])')];
      if (!f.length) return;
      const i = f.indexOf(document.activeElement);
      if (e.shiftKey && i <= 0) { e.preventDefault(); f[f.length - 1].focus(); } else if (!e.shiftKey && i === f.length - 1) { e.preventDefault(); f[0].focus(); }
    }
    return;
  }
  if ((e.key === 't' || e.key === 'T') && !e.ctrlKey && !e.altKey && !e.metaKey && !e.repeat && !/^(INPUT|SELECT|TEXTAREA)$/.test((e.target && e.target.tagName) || '')) { e.preventDefault(); tap(); return; }   // T = gõ nhịp
  gridKey(e);
});

// ---------------------------------------------------------------- khởi động
bridge.on('kmix', setView);
bridge.on('kmix-render', setRender);
bridge.on('kmix-beat', setBeat);
bridge.on('kmix-fps', setFps);
bridge.on('led-output', setZones);
bridge.on('clips-list', setClips);
bridge.on('mode', m => { if (m !== 'SMIX') window.close(); });   // rời SMIX: đóng cửa sổ, trạng thái giữ ở main
(async () => {
  const m = await call('getMode'); if (typeof m === 'string' && m !== 'SMIX') { window.close(); return; }
  setClips(await call('clipsList'));
  setZones(await call('getLedOutput'));
  setRender(await call('kmixRender'));
  setBeat(await call('kmixBeatGet'));
  setFps(await call('kmixFpsGet'));
  setView(await call('kmixGet'));
  window.__kmixReady = true;
})();
