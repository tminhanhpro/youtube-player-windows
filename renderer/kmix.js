'use strict';
// GĐ18.3 — Cửa sổ SMIX (cửa sổ riêng, mở bằng nút "Mở SMIX" ở chế độ SMIX).
// Ma trận lớp × cột (mặc định 4 × 6): bấm ô = chạy clip của ô đó trên lớp, bấm tên cột = chạy cả cột. Mỗi lớp chỉ có: tên, nút Ẩn, nút Riêng, nút ■ dừng, một thanh độ mờ.
// Blend, bus A/B, vùng LED sẽ nằm trong ⚙ của lớp (18.4–18.6). Trạng thái thật nằm ở main (main/kmix.js); cửa sổ chỉ gửi lệnh và vẽ lại theo kênh 'kmix'.
// Cửa sổ này KHÔNG đụng nhạc, hàng đợi, Bàn LED (R11). Rời chế độ SMIX thì tự đóng (trạng thái vẫn ở main).
const bridge = window.ytp;
const $ = id => document.getElementById(id);
const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };

const S = { v: null, tabs: [], byId: new Map(), sig: '', pick: null, cells: [], cols: [], heads: [], drag: 0, skipped: [], maxVideos: 6, lp: null, abDrag: 0, zones: [], zoneInfo: null, beat: null, wait: [], fps: null, fpsAt: 0, tp: {}, tpAt: 0, seek: {} };
const REASON = {
  LICENSE: 'Đây là tính năng Pro. Hãy dùng thử hoặc nhập Key.', RANGE: 'Ô không hợp lệ.', EMPTY: 'Ô này chưa có clip.', NOCLIP: 'Clip đó đã bị xoá khỏi lưới clip.', NOTFOUND: 'Không tìm thấy.',
  INVALID: 'Giá trị không hợp lệ.', LOCKED: 'Lớp đang khoá. Chuột phải vào tên lớp → Mở khoá lớp rồi mới sửa được.', NOZONE: 'Vùng đó không còn trong Map LED đang dùng.', MAX: 'Đã đủ số lượng tối đa.', MIN: 'Phải còn ít nhất một.', NOTRUNNING: 'Lớp này chưa chạy clip nào.'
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
  mx.style.gridTemplateColumns = 'minmax(236px,280px) repeat(' + nc + ', minmax(96px,1fr))';
  mx.appendChild(el('div', 'corner', 'Lớp trên cùng ở hàng đầu'));
  for (let c = 0; c < nc; c++) {
    const b = el('button', 'colbtn nav'); b.type = 'button'; b.dataset.c = String(c); b.dataset.r = '-1';
    b.onclick = () => runCol(c);
    mx.appendChild(b); S.cols.push(b);
  }
  for (let L = n - 1; L >= 0; L--) {   // lớp cao nằm trên (như bàn trộn hình)
    const h = el('div', 'lh'), l1 = el('div', 'l1'), nm = el('span', 'nm');
    const bh = el('button', 'sm nav', 'Ẩn'), bs = el('button', 'sm nav', 'Riêng'), ba = el('button', 'sm nav', 'A'), bx = el('button', 'sm nav', '■'), bg = el('button', 'sm gear nav', '⚙'), bv = el('button', 'sm vfx nav', 'V'), bus = el('span', 'bus', ''), zn = el('span', 'zn', '');
    for (const b of [bh, bs, ba, bx, bg, bv]) b.type = 'button';
    bus.hidden = true; zn.hidden = true;
    bh.onclick = () => layerSet(L, { hidden: !S.v.layers[L].hidden });
    bs.onclick = () => layerSet(L, { solo: !S.v.layers[L].solo });
    ba.onclick = () => toggleAudio(L);   // U4.6
    bx.onclick = () => stopLayer(L);
    bg.onclick = () => openLp(L);
    bv.onclick = () => { if (window.kmixFx) window.kmixFx.open(L, bv); };   // U9.5b: Video FX của lớp
    l1.append(nm, bh, bs, ba, bx, bv, bg);
    const l2 = el('div', 'l2'), rg = document.createElement('input'), pc = el('span', 'pc');
    rg.type = 'range'; rg.min = '0'; rg.max = '100'; rg.step = '1'; rg.className = 'nav';
    rg.oninput = () => { S.drag++; pc.textContent = rg.value + '%'; sendAlpha(L, +rg.value / 100, false); };
    rg.onchange = () => { sendAlpha(L, +rg.value / 100, true); S.drag = 0; };
    l2.append(bus, zn, rg, pc);
    // U4.5: điều khiển phát riêng từng lớp — hàng l3: ⏮ ⏯ ↻ ⏭ + ô lặp + trạng thái; hàng l4: thanh tua + giờ. (■ dừng lớp đã có ở hàng tên lớp.)
    const l3 = el('div', 'l3'), l4 = el('div', 'l4');
    const pv = el('button', 'sm tp nav', '⏮'), pp = el('button', 'sm tp nav', '⏸'), rs = el('button', 'sm tp nav', '↻'), nx = el('button', 'sm tp nav', '⏭');
    const lo = el('select', 'lo nav'), st = el('span', 'tst', 'Dừng'), sk = document.createElement('input'), tm = el('span', 'tm', '--:-- / --:--');
    for (const b of [pv, pp, rs, nx]) b.type = 'button';
    for (const [v, t] of [['', 'Theo clip'], ['on', 'Lặp'], ['off', 'Một lần']]) { const o = el('option', '', t); o.value = v; lo.appendChild(o); }
    sk.type = 'range'; sk.min = '0'; sk.max = '1000'; sk.step = '1'; sk.value = '0'; sk.className = 'sk nav';
    pv.onclick = () => stepLayer(L, 'prev'); nx.onclick = () => stepLayer(L, 'next');
    pp.onclick = () => togglePlay(L); rs.onclick = () => restartLayer(L);
    lo.onchange = () => setLoop(L, lo.value);
    sk.oninput = () => { S.seek[L] = true; const r = tpRow(L); tm.textContent = fmtTime(+sk.value / 1000 * (r ? r.d : 0)) + ' / ' + fmtTime(r ? r.d : 0); };
    sk.onchange = () => { const r = tpRow(L); S.seek[L] = false; if (r && r.d > 0) seekLayer(L, +sk.value / 1000 * r.d); };
    l3.append(pv, pp, rs, nx, lo, st); l4.append(sk, tm);
    // U4.7: Autopilot riêng từng lớp — hàng l5: chế độ (Tắt / ◀◀ / ▶▶ / 🎲) + khi nào chuyển (khi clip hết / mỗi N nhịp).
    const l5 = el('div', 'l5'), apl = el('span', 'apl', 'Tự chạy'), ap = el('select', 'ap nav'), ae = el('select', 'ae nav');
    for (const [v, tx] of [['off', 'Tắt'], ['prev', '◀◀ Trước'], ['next', '▶▶ Kế'], ['random', '🎲 Ngẫu nhiên']]) { const o = el('option', '', tx); o.value = v; ap.appendChild(o); }
    for (const [v, tx] of [['0', 'Khi clip hết'], ['1', 'Mỗi 1 nhịp'], ['2', 'Mỗi 2 nhịp'], ['4', 'Mỗi 4 nhịp'], ['8', 'Mỗi 8 nhịp'], ['16', 'Mỗi 16 nhịp']]) { const o = el('option', '', tx); o.value = v; ae.appendChild(o); }
    ap.onchange = () => setAuto(L, ap.value, ae.value); ae.onchange = () => setAuto(L, ap.value, ae.value);
    l5.append(apl, ap, ae);
    const lw = el('div', 'lw'); lw.hidden = true;   // U5.3: dòng «Cánh gà · …» (chỉ hiện ở lớp cánh gà)
    h.append(l1, lw, l2, l3, l4, l5); mx.appendChild(h);
    h.oncontextmenu = e => { e.preventDefault(); lmOpen(L, e.clientX, e.clientY, h); };   // U4.2: menu lớp
    S.heads[L] = { h, nm, lw, bh, bs, ba, bx, bg, bv, bus, zn, rg, pc, pv, pp, rs, nx, lo, st, sk, tm, ap, ae };
    S.cells[L] = [];
    for (let c = 0; c < nc; c++) {
      const b = el('button', 'cellbtn nav'); b.type = 'button'; b.dataset.l = String(L); b.dataset.c = String(c); b.dataset.r = String(n - 1 - L);
      b.onclick = e => (e.shiftKey ? openPick(L, c) : runCell(L, c));
      b.oncontextmenu = e => { e.preventDefault(); openPick(L, c); };
      libDropOn(b, L, c);   // U10.2c-3b: thả mục thư viện vào ô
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
  $('bLayerAdd').disabled = v.layers.length >= 8;
  $('bColAdd').disabled = d.cols.length >= 16;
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
    hd.nm.textContent = (l.locked ? '🔒 ' : '') + l.name; hd.nm.title = l.name + (l.locked ? ' (đang khoá)' : '') + ' — chuột phải: menu lớp';
    hd.h.classList.toggle('locked', !!l.locked);
    { const au = l.auto || null;   // U4.7: Autopilot
      if (document.activeElement !== hd.ap) hd.ap.value = au ? au.dir : 'off';
      if (document.activeElement !== hd.ae) hd.ae.value = String(au ? au.every : 0);
      hd.ae.disabled = !!l.locked || !au; hd.h.classList.toggle('ap-on', !!au);
      hd.ap.title = 'Autopilot: tự chạy clip trước/kế/ngẫu nhiên trong hàng của lớp này. Chỉ khi lớp đang chạy clip và không tạm dừng; không đụng \"Tự chuyển cột\"';
      hd.ae.title = au ? (au.every === 0 ? 'Chuyển khi clip chạy hết (clip phải chạy một lần, không lặp; chỉ hoạt động khi cửa sổ SMIX đang mở)' : 'Chuyển mỗi ' + au.every + ' nhịp (cần bật đồng hồ nhịp ở hàng BPM)') : 'Bật Autopilot để chọn khi nào chuyển';
      hd.ap.setAttribute('aria-label', 'Autopilot ' + l.name); hd.ae.setAttribute('aria-label', 'Khi nào chuyển clip của ' + l.name); }
    for (const b of [hd.bh, hd.bs, hd.ba, hd.bg, hd.rg, hd.ap, hd.ae]) b.disabled = !!l.locked;   // U4.2: lớp khoá không sửa được (main cũng từ chối: LOCKED)
    hd.bh.setAttribute('aria-pressed', String(!!l.hidden)); hd.bh.title = l.hidden ? 'Lớp đang ẩn (Bypass): bấm để hiện lại' : 'Ẩn tạm lớp này (Bypass): clip vẫn giữ, không hiện trên LED';
    { const au = audioOn(L); hd.ba.setAttribute('aria-pressed', String(au)); hd.ba.title = (au ? 'Lớp đang CÓ tiếng: bấm để tắt tiếng lớp này' : 'Lớp đang TẮT tiếng: bấm để bật tiếng lớp này') + (typeof l.audio === 'boolean' ? ' (đặt riêng cho lớp)' : ' (theo clip; bấm là đặt riêng cho lớp)') + ' — âm lượng theo Master âm thanh và Loa ra'; hd.ba.setAttribute('aria-label', 'Tiếng của ' + l.name); }
    hd.bs.setAttribute('aria-pressed', String(!!l.solo)); hd.bs.title = l.solo ? 'Đang chỉ hiện lớp này: bấm để bỏ' : 'Chỉ hiện lớp này (Riêng), các lớp khác tạm ẩn';
    hd.bx.disabled = !run; hd.bx.title = run ? 'Dừng lớp này (bỏ clip đang chạy)' : 'Lớp này chưa chạy clip nào';
    hd.bus.hidden = l.bus === 'T'; hd.bus.textContent = l.bus; hd.bus.classList.toggle('b', l.bus === 'B'); hd.bus.title = 'Lớp đang ở bus ' + l.bus + ' (theo thanh A/B)';
    const zi = l.zoneId ? zoneInfo(l.zoneId) : null;
    hd.zn.hidden = !zi; if (zi) { hd.zn.textContent = '▭ ' + zi.name; hd.zn.title = zi.ok ? 'Lớp chiếu trong vùng "' + zi.name + '" của Map LED' : 'Vùng không còn trong Map LED đang dùng: lớp tạm chiếu toàn khung'; hd.zn.classList.toggle('lostz', !zi.ok); }
    if (window.kmixFx) window.kmixFx.drawHead(L, l, hd);   // U9.5b: nút V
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
  if (window.kmixFx && window.kmixFx.isOpen()) window.kmixFx.draw();   // U9.5b
  if (window.kmixBrowser) window.kmixBrowser.sync();   // U9.5c: ô «thêm vào» của Browser theo danh sách lớp
  if (window.kmixComp) window.kmixComp.sync();   // U9.6c: nút «✦ FX tổng n/8» + hộp Composition effects theo dữ liệu mới
  if (LM.id) lmDraw();   // U4.2: menu lớp đang mở thì vẽ lại theo dữ liệu mới (lớp mất thì tự đóng)
  const sk = new Set(S.skipped.map(x => x.layerId));
  v.layers.forEach((l, L) => { const hd = S.heads[L]; if (hd) hd.h.classList.toggle('skip', sk.has(l.id)); });
  const em = $('emptySel'); if (document.activeElement !== em) em.value = v.emptyMode === 'clear' ? 'clear' : 'keep';   // U4.5
  drawWing();   // U5.3
  drawTp();
  drawComp();   // U4.6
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
/** U9.6d: đánh giá ngân sách hiệu ứng video (lớp + Composition effects) từ dữ liệu SMIX hiện tại; `f` = bản tin FPS đã lọc hoặc null. Lỗi → null (không làm hỏng thanh cảnh báo). */
function budgetInfo(f) {
  const B = window.sledVfxBudget, V = window.sledVfx;
  if (!B || !S.v) return null;
  try { return B.assess({ layers: S.v.layers, compFx: S.v.compFx }, { fps: f || null, nameOf: id => { const d = V && V.get(id); return d ? d.name : id; } }); } catch (e) { return null; }
}
/** Câu cảnh báo ở thanh dưới: vượt trần video (18.4), quá tải (18.8) và/hoặc ngân sách hiệu ứng (U9.6d), cách nhau một dấu cách. */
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
  const bi = budgetInfo(f); if (bi) parts.push(...bi.warn);   // U9.6d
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
  say(S.v.layers[L].name + ' ← ' + ((clipOf(id) || {}).name || 'clip') + compText(r.companions));
}
/** U10.4b: đuôi thông báo khi có clip chạy kèm (hoặc bị bỏ qua). Chữ thuần, không HTML. */
function compText(c) {
  if (!c) return '';
  const ran = Array.isArray(c.ran) ? c.ran.length : 0, sk = Array.isArray(c.skipped) ? c.skipped.length : 0;
  return (ran ? ' · chạy kèm ' + ran + ' clip' : '') + (sk ? (ran ? ', ' : ' · ') + 'bỏ ' + sk + ' clip kèm (lớp trùng/mất/vòng)' : '');
}
async function runCol(c) {
  const r = await call('kmixRunCol', [c]); if (!r) return;
  if (r.reason === 'EMPTY') { say('Cột này chưa có clip nào. Bấm một ô trống để gán clip.', true); return; }
  if (r.reason) { say(reasonText(r.reason), true); return; }
  if (r.queued) { markWait({ kind: 'col', c }); say('Chờ ' + waitName(r.queued) + ' kế: chạy cột ' + (c + 1) + '.'); return; }
  say('Đã chạy cột ' + (c + 1) + ' (' + r.cells.length + ' clip)' + compText(r.companions) + '.');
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
$('lpMapWin').onclick = async () => { const p = S.lp, l = p && S.v && S.v.layers[p.L]; closeLp(); if (l) await call('layerMapOpen', [l.id]); };   // U6.3: hộp Mapping từng lớp (các lối mở khác nối ở U6.7)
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

// ---------------------------------------------------------------- U10.2c-3b: thả mục «Thư viện Video & Nhóm» vào ô (chỉ mang id; main đổi thành nguồn, dùng lại clip đã có trong lưới hoặc tạo clip mới rồi gán vào ô)
const hasLibItems = e => !!e.dataTransfer && [...(e.dataTransfer.types || [])].some(t => t === 'text/x-medialib' || t === 'application/x-sled-src');   // U10.6c-1: thêm mục kéo từ bảng Browser (Generators · Colors)
function libDropOn(b, L, c) {
  b.addEventListener('dragover', e => {
    if (!hasLibItems(e)) return;
    const locked = !!(S.v && S.v.layers[L] && S.v.layers[L].locked);
    if (locked) { e.dataTransfer.dropEffect = 'none'; return; }   // lớp khoá: không nhận (không preventDefault = không cho thả)
    e.preventDefault(); e.dataTransfer.dropEffect = 'copy'; b.classList.add('drop');
  });
  b.addEventListener('dragleave', () => b.classList.remove('drop'));
  b.addEventListener('drop', e => {
    b.classList.remove('drop'); if (!hasLibItems(e)) return;
    e.preventDefault(); e.stopPropagation();
    const types = [...(e.dataTransfer.types || [])];
    if (types.includes('application/x-sled-src') && window.kmixBrowser) window.kmixBrowser.dropOn(L, c, e.dataTransfer.getData('application/x-sled-src'));   // U10.6c-1
    else libDrop(L, c, e.dataTransfer.getData('text/x-medialib'));
  });
}
async function libDrop(L, c, raw) {
  const d = deckOf(); if (!d) return;
  let ids = []; try { const a = JSON.parse(raw); if (Array.isArray(a)) ids = a.filter(x => typeof x === 'string').slice(0, 12); } catch (x) { /* bỏ qua */ }
  if (!ids.length) { say('Không đọc được mục vừa kéo.', true); return; }
  if (S.v.layers[L] && S.v.layers[L].locked) { say(reasonText('LOCKED'), true); return; }
  const r = await call('mlToCell', [d.id, L, c, ids]); if (!r) return;
  if (r.reason === 'NOMODE') { say('Chỉ kéo vào ô được ở chế độ SMIX.', true); return; }
  if (r.reason) { say(reasonText(r.reason), true); return; }
  const n = r.placed.length, bad = [r.missing ? r.missing + ' mục mất file' : '', r.unsupported ? r.unsupported + ' mục chưa dùng được trong ô' : '', r.unknown ? r.unknown + ' mục không còn trong thư viện' : '', r.full ? r.full + ' mục không còn ô trống trong lớp' : '', r.skipped ? r.skipped + ' mục sai nguồn' : ''].filter(Boolean);
  const how = r.created ? ' (' + r.created + ' clip mới thêm vào lưới clip' + (r.reused ? ', ' + r.reused + ' dùng lại' : '') + ')' : r.reused ? ' (dùng lại clip đã có trong lưới)' : '';
  say((n ? 'Đã gán ' + n + ' clip từ thư viện vào ô' + how + '. Bấm ô để chạy.' : 'Chưa gán được clip nào') + (bad.length ? ' · bỏ ' + bad.join(', ') : ''), !n);
}

// ---------------------------------------------------------------- hộp chọn clip cho ô
function openPick(L, c) {
  const d = deckOf(); if (!d || !S.v.layers[L]) return;
  if (S.v.layers[L].locked) { say(reasonText('LOCKED'), true); return; }   // U4.2: không đổi ô của lớp khoá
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
    b.appendChild(el('small', '', (c.type === 'image' ? 'Hình' : c.type === 'tpl' ? 'Template' : c.type === 'fx' ? 'Hiệu ứng' : c.type === 'color' ? 'Màu' : 'Video') + (c.missing ? (c.type === 'tpl' ? ' · mẫu đã xoá' : c.type === 'fx' ? ' · hiệu ứng không còn' : ' · mất file') : '')));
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
$('bSettings').onclick = async () => { const r = await call('settingsOpen'); if (r == null) say('Không mở được cửa sổ Cài đặt.'); };   // U1.1: cửa sổ riêng (R3)
$('bStopAll').onclick = async () => { const r = await call('kmixStopAll'); if (r && !r.reason) say(r.stopped ? 'Đã dừng ' + r.stopped + ' lớp.' : 'Không có lớp nào đang chạy.'); };


// ---------------------------------------------------------------- U4.2: menu chuột phải của lớp + nút ＋ Thêm Layer + hộp đổi tên / xác nhận
// Logic lớp nằm ở main (main/kmix.js); đây chỉ hiện menu và gửi lệnh. Lớp được nhớ theo id (không theo số thứ tự) vì thứ tự đổi khi đưa ra trước/sau.
const LM = { id: '', arm: false, opener: null }, DLG = { go: null, opener: null };
const lmLayer = () => { const v = S.v; if (!v || !LM.id) return null; const L = v.layers.findIndex(l => l.id === LM.id); return L < 0 ? null : { L, l: v.layers[L] }; };
const lmItems = () => [...$('lmenu').querySelectorAll('.mi:not(:disabled)')];
function lmOpen(L, x, y, opener) {
  const l = S.v && S.v.layers[L]; if (!l) return;
  LM.id = l.id; LM.arm = false; LM.opener = opener || document.activeElement;
  const m = $('lmenu'); m.hidden = false; lmDraw();
  const r = m.getBoundingClientRect();   // kẹp trong cửa sổ
  m.style.left = Math.max(4, Math.min(x, innerWidth - r.width - 4)) + 'px'; m.style.top = Math.max(4, Math.min(y, innerHeight - r.height - 4)) + 'px';
  const f = lmItems(); if (f[0]) f[0].focus({ preventScroll: true });
}
function lmClose(refocus) {
  if (!LM.id && $('lmenu').hidden) return;
  $('lmenu').hidden = true; LM.id = ''; LM.arm = false;
  const o = LM.opener; LM.opener = null; if (refocus && o && o.isConnected) o.focus({ preventScroll: true });
}
function lmDraw() {
  const f = lmLayer(); if (!f) { lmClose(false); return; }
  const { L, l } = f, n = S.v.layers.length, lock = !!l.locked;
  $('lmTitle').textContent = 'Lớp: ' + l.name + (lock ? ' (đang khoá)' : '');
  const set = (id, text, dis) => { const b = $(id); if (text != null) b.textContent = text; b.disabled = !!dis; };
  set('lmMap', null, lock); set('lmHide', l.hidden ? '◉ Hiện lại trên Output' : '◌ Ẩn trên Output', lock);
  set('lmWing', l.role === 'wing' ? '▤ Bỏ cánh gà (về lớp thường)' : '▤ Là cánh gà', lock); $('lmWing').setAttribute('aria-pressed', String(l.role === 'wing'));
  set('lmRename', null, lock); set('lmDup', null, n >= 8);
  set('lmFront', null, lock || L === n - 1); set('lmBack', null, lock || L === 0);
  set('lmLock', lock ? '🔓 Mở khoá lớp' : '🔒 Khoá lớp', false);
  set('lmDel', LM.arm ? '✕ Bấm lần nữa để xoá lớp' : '✕ Xoá lớp', lock || n <= 1);
  $('lmDel').classList.toggle('arm', LM.arm);
  $('lmDup').title = n >= 8 ? 'Đã đủ 8 lớp, không nhân bản thêm được' : 'Tạo lớp mới ngay trên lớp này, sao cả clip ở các ô (mọi bộ)';
  $('lmDel').title = n <= 1 ? 'Phải còn ít nhất một lớp' : lock ? 'Mở khoá lớp trước khi xoá' : 'Xoá lớp: bấm hai lần để xác nhận';
}
async function lmAct(act) {
  const f = lmLayer(); if (!f) { lmClose(false); return; }
  const { L, l } = f;
  if (act === 'del' && !LM.arm) { LM.arm = true; lmDraw(); return; }   // bấm lần 1 = chờ xác nhận (như xoá tab)
  const opener = LM.opener; lmClose(false);
  if (act === 'map') { const r = await call('layerMapOpen', [l.id]); if (r === false) say('Hộp Mapping chỉ mở được ở chế độ SMIX.', true); return; }   // U6.7: menu chuột phải tên lớp → hộp Mapping từng lớp
  if (act === 'hide') { await layerSet(L, { hidden: !l.hidden }); say(l.hidden ? l.name + ' hiện lại.' : l.name + ' đã ẩn trên Output.'); return; }
  if (act === 'rename') { askName(l, opener); return; }
  if (act === 'wing') {   // U5.3: bật/tắt vai trò cánh gà (chỉ ghi vai trò; không đụng clip/Mapping, không tự phát)
    const to = l.role === 'wing' ? 'normal' : 'wing', r = await call('kmixLayerSet', [l.id, { role: to }]);
    if (r && r.reason) say(reasonText(r.reason), true);
    else if (r) say(to === 'wing' ? l.name + ' là cánh gà. Chọn cách các cánh dùng hình ở Cài đặt → Chế độ cánh gà.' : l.name + ' đã về lớp thường.');
    return;
  }
  if (act === 'lock') { const r = await call('kmixLayerSet', [l.id, { locked: !l.locked }]); if (r && r.reason) say(reasonText(r.reason), true); else if (r) say(l.locked ? l.name + ' đã mở khoá.' : l.name + ' đã khoá (không sửa, đổi chỗ, xoá được; vẫn phát được).'); return; }
  if (act === 'dup') { const r = await call('kmixLayerDuplicate', [l.id]); if (r && r.reason) say(reasonText(r.reason), true); else if (r) say('Đã nhân bản thành "' + r.layer.name + '" (nằm ngay trên ' + l.name + ').'); return; }
  if (act === 'front' || act === 'back') { const r = await call('kmixLayerMove', [l.id, act]); if (r && r.reason) say(reasonText(r.reason), true); else if (r) say(l.name + (act === 'front' ? ' đã ra trước (vẽ đè lên các lớp khác).' : ' đã ra sau.')); return; }
  if (act === 'del') {
    const run = runOf(l.id);
    if (run) { askBox('Xoá lớp đang chạy?', l.name + ' đang chạy "' + ((clipOf(run.clipId) || {}).name || 'clip') + '". Xoá lớp sẽ dừng clip này trên màn LED.', null, async () => doRemove(l), opener, 'Dừng và xoá'); return; }
    await doRemove(l);
  }
}
async function doRemove(l) { const r = await call('kmixLayerRemove', [l.id]); if (r && r.reason) say(reasonText(r.reason), true); else if (r) say('Đã xoá ' + l.name + '.'); }
function askName(l, opener) {
  askBox('Đổi tên lớp', 'Tên mới cho ' + l.name + ' (tối đa 16 ký tự):', l.name, async name => {
    const r = await call('kmixLayerSet', [l.id, { name }]); if (r && r.reason) say(r.reason === 'INVALID' ? 'Tên không được để trống.' : reasonText(r.reason), true); else if (r) say('Đã đổi tên thành "' + r.layer.name + '".');
  }, opener, 'Đổi tên');
}
/** Hộp nhỏ dùng chung: có `value` (chuỗi) thì có ô nhập, không thì chỉ hỏi Có/Không. go(value) chạy khi bấm đồng ý. */
function askBox(title, text, value, go, opener, okText) {
  DLG.go = go; DLG.opener = opener || document.activeElement;
  $('dlgTitle').textContent = title; $('dlgTxt').textContent = text; $('dlgOk').textContent = okText || 'OK';
  const inp = $('dlgIn'); inp.hidden = value == null; if (value != null) inp.value = value;
  $('dlgWrap').hidden = false; (value != null ? inp : $('dlgOk')).focus({ preventScroll: true }); if (value != null) inp.select();
}
function closeBox() {
  if ($('dlgWrap').hidden) return; $('dlgWrap').hidden = true; DLG.go = null;
  const o = DLG.opener; DLG.opener = null; if (o && o.isConnected) o.focus({ preventScroll: true });
}
async function okBox() { const go = DLG.go, v = $('dlgIn').hidden ? undefined : $('dlgIn').value; closeBox(); if (go) await go(v); }
$('dlgOk').onclick = okBox; $('dlgNo').onclick = closeBox;
$('dlgWrap').addEventListener('mousedown', e => { if (e.target === $('dlgWrap')) closeBox(); });
$('dlgIn').addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); okBox(); } });
for (const b of $('lmenu').querySelectorAll('.mi')) b.onclick = () => lmAct(b.dataset.act);
document.addEventListener('mousedown', e => { if (!$('lmenu').hidden && !$('lmenu').contains(e.target)) lmClose(false); });
window.addEventListener('blur', () => lmClose(false));
$('scroll').addEventListener('scroll', () => lmClose(false));
$('bColAdd').onclick = async () => { const d = deckOf(); const r = await call('kmixColAdd', [d ? d.id : undefined]); if (r && r.reason) say(r.reason === 'MAX' ? 'Bộ này đã đủ 16 cột.' : reasonText(r.reason), true); else if (r) say('Đã thêm cột ' + r.count + ' (tối đa 16).'); };
// U6.7: nút «▭ Mapping» trên thanh SMIX → hộp Mapping, mở sẵn lớp đang có Mapping (từ trên xuống), không có thì lớp trên cùng chưa ẩn/khoá, không có nữa thì lớp trên cùng
$('bLibOpen').onclick = async () => { const r = await call('mlOpen'); if (r === false) say('Thư viện chỉ mở được ở chế độ FULL hoặc SMIX.', true); };   // U10.2b
$('bMapOpen').onclick = async () => { const ls = (S.v && S.v.layers) || [], pick = [...ls].reverse(); const l = pick.find(x => x.map) || pick.find(x => !x.hidden && !x.locked) || pick[0]; const r = await call('layerMapOpen', [l ? l.id : '']); if (r === false) say('Hộp Mapping chỉ mở được ở chế độ SMIX.', true); };
$('bLayerAdd').onclick = async () => { const r = await call('kmixLayerAdd'); if (r && r.reason) say(reasonText(r.reason), true); else if (r) say('Đã thêm "' + r.layer.name + '" lên trên cùng.'); };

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
    if (d && d.cells[L + ':' + c]) call('kmixCellSet', [d.id, L, c, null]).then(x => { if (x && !x.reason) say('Đã xoá ô.'); else if (x && x.reason) say(reasonText(x.reason), true); });
  }
}
document.addEventListener('keydown', e => {
  if (window.kmixFx && window.kmixFx.isOpen() && $('dlgWrap').hidden) { window.kmixFx.key(e); return; }   // U9.5b: hộp Video FX
  if (window.kmixComp && window.kmixComp.isOpen() && $('dlgWrap').hidden) { window.kmixComp.key(e); return; }   // U9.6c: hộp Composition effects
  if (!$('dlgWrap').hidden) {   // hộp đổi tên / xác nhận: Escape đóng, Tab quay vòng
    if (e.key === 'Escape') { e.preventDefault(); closeBox(); }
    else if (e.key === 'Tab') {
      const f = [...$('dlg').querySelectorAll('button:not(:disabled), input:not([hidden])')], i = f.indexOf(document.activeElement);
      if (e.shiftKey && i <= 0) { e.preventDefault(); f[f.length - 1].focus(); } else if (!e.shiftKey && i === f.length - 1) { e.preventDefault(); f[0].focus(); }
    }
    return;
  }
  if (!$('lmenu').hidden) {   // menu lớp: Escape đóng, mũi tên di chuyển, Tab đóng menu
    const f = lmItems(), i = f.indexOf(document.activeElement);
    if (e.key === 'Escape') { e.preventDefault(); lmClose(true); }
    else if (e.key === 'ArrowDown') { e.preventDefault(); (f[(i + 1) % f.length] || f[0]).focus(); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); (f[(i <= 0 ? f.length : i) - 1] || f[0]).focus(); }
    else if (e.key === 'Home') { e.preventDefault(); if (f[0]) f[0].focus(); }
    else if (e.key === 'End') { e.preventDefault(); if (f.length) f[f.length - 1].focus(); }
    else if (e.key === 'Tab') { e.preventDefault(); lmClose(true); }
    return;
  }
  if (!S.lp && !S.pick && (e.key === 'ContextMenu' || (e.key === 'F10' && e.shiftKey)) && e.target && e.target.closest && e.target.closest('.lh')) {   // bàn phím: mở menu lớp từ nút trong tiêu đề lớp
    const hd = e.target.closest('.lh'), L = S.heads.findIndex(x => x && x.h === hd);
    if (L >= 0) { e.preventDefault(); const r = e.target.getBoundingClientRect(); lmOpen(L, r.left, r.bottom, e.target); return; }
  }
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

// ---------------------------------------------------------------- giờ phát từng lớp (U4.4 số liệu · U4.5 giao diện): cửa sổ TV báo ~500 ms một lần, main lọc rồi đẩy kênh 'kmix-tp'.
// Nút/thanh tua/giờ vẽ theo số liệu này (thật từ <video> của cửa sổ Output); trạng thái tạm dừng/lặp lấy từ main (v.transport) nên luôn khớp với kế hoạch vẽ.
const TP_STALE_MS = 3500;
const tpFresh = () => S.tpAt > 0 && Date.now() - S.tpAt <= TP_STALE_MS;
const tpRow = L => { const l = S.v && S.v.layers[L]; return l && tpFresh() ? S.tp[l.id] || null : null; };
function fmtTime(sec) {
  const t = Math.max(0, Math.floor(+sec || 0)), h = Math.floor(t / 3600), m = Math.floor(t % 3600 / 60), s = t % 60, p = n => (n < 10 ? '0' : '') + n;
  return (h ? h + ':' + p(m) : p(m)) + ':' + p(s);
}
function setTp(rows) {
  S.tp = {}; S.tpAt = Date.now();
  if (Array.isArray(rows)) for (const r of rows) if (r && typeof r.id === 'string') S.tp[r.id] = { t: +r.t || 0, d: +r.d || 0, state: String(r.state || 'static') };
  drawTp();
}
setInterval(() => { if (S.tpAt && !tpFresh() && Object.keys(S.tp).length) { S.tp = {}; drawTp(); } }, 1000);   // quá 3,5 giây không có số liệu mới thì bỏ (không giữ giờ cũ)
/** Một dòng chữ trạng thái: ưu tiên số liệu thật từ Output; chưa có thì suy từ dữ liệu main. */
function tpStatus(L) {
  const l = S.v.layers[L], run = runOf(l.id), tp = (S.v.transport || {})[l.id] || {}, r = tpRow(L);
  if (!run) return 'Dừng';
  if (tp.paused) return 'Tạm dừng';
  if (!r) return 'Đang chạy';
  return r.state === 'ended' ? 'Đã hết' : r.state === 'pause' ? 'Tạm dừng' : r.state === 'loading' ? 'Đang tải' : r.state === 'static' ? 'Đang chiếu (không có giờ)' : 'Đang chạy';
}
function drawTp() {
  const v = S.v, d = deckOf(); if (!v || !d) return;
  v.layers.forEach((l, L) => {
    const hd = S.heads[L]; if (!hd || !hd.pp) return;
    const run = runOf(l.id), tp = (v.transport || {})[l.id] || {}, r = tpRow(L), isStatic = !!r && r.state === 'static';
    const hasRow = d.cols.some((_, c) => d.cells[L + ':' + c]);
    const paused = !!tp.paused, ended = !!r && r.state === 'ended' && !paused;
    hd.pv.disabled = !hasRow; hd.nx.disabled = !hasRow;
    hd.pv.title = hasRow ? 'Clip trước trong hàng này (chạy ngay, không chờ nhịp)' : 'Hàng này chưa có clip nào'; hd.nx.title = hasRow ? 'Clip kế trong hàng này (chạy ngay, không chờ nhịp)' : 'Hàng này chưa có clip nào';
    hd.pp.disabled = !run || isStatic; hd.rs.disabled = !run || isStatic; hd.lo.disabled = !run || isStatic;
    hd.pp.textContent = paused || ended ? '▶' : '⏸';
    hd.pp.title = !run ? 'Lớp này chưa chạy clip nào' : isStatic ? 'Hình tĩnh/Template: không có video để tạm dừng' : ended ? 'Clip đã hết: bấm để chạy lại từ đầu' : paused ? 'Chạy tiếp' : 'Tạm dừng lớp này (clip vẫn giữ, lớp khác vẫn chạy)';
    hd.pp.setAttribute('aria-label', (paused || ended ? 'Chạy tiếp ' : 'Tạm dừng ') + l.name); hd.pp.setAttribute('aria-pressed', String(paused));
    hd.rs.title = run && !isStatic ? 'Chạy lại clip từ đầu' : 'Lớp này chưa chạy video nào'; hd.rs.setAttribute('aria-label', 'Chạy lại ' + l.name);
    hd.pv.setAttribute('aria-label', 'Clip trước của ' + l.name); hd.nx.setAttribute('aria-label', 'Clip kế của ' + l.name);
    if (document.activeElement !== hd.lo) hd.lo.value = tp.loop === true ? 'on' : tp.loop === false ? 'off' : '';
    hd.lo.title = 'Khi chạy hết clip: Theo clip (cờ của clip) · Lặp · Một lần'; hd.lo.setAttribute('aria-label', 'Lặp ' + l.name);
    hd.st.textContent = tpStatus(L); hd.st.classList.toggle('on', !!run && !paused && !ended); hd.st.classList.toggle('pa', paused);
    const dur = r && r.d > 0 ? r.d : 0, can = !!run && dur > 0;
    hd.sk.disabled = !can; hd.sk.setAttribute('aria-label', 'Tua ' + l.name); hd.sk.title = can ? 'Kéo để tua clip' : 'Chưa có thời lượng để tua';
    if (!S.seek[L]) {
      hd.sk.value = can ? String(Math.min(1000, Math.round(r.t / dur * 1000))) : '0';
      hd.tm.textContent = can ? fmtTime(r.t) + ' / ' + fmtTime(dur) : '--:-- / --:--';
    }
  });
  const em = $('emptySel'); if (em) em.disabled = false;
}
/** U5.3: lớp cánh gà — dòng «Cánh gà · …»; nhóm dùng chung video (nhân đôi/chia, ≥ 2 cánh) GỘP MỘT thẻ: chỉ lớp dẫn đầu giữ thanh phát + giờ, các cánh còn lại ẩn hàng phát. */
const WING_NAME = { independent: 'Độc lập', duplicate: 'Nhân đôi', split: 'Chia video' };
function drawWing() {
  const v = S.v; if (!v) return;
  const w = v.wing || null, ids = w ? w.ids : [];
  const first = ids.length ? ids[0] : '', lead = w && w.grouped ? (w.sourceLayerId || first) : '';
  v.layers.forEach((l, L) => {
    const hd = S.heads[L]; if (!hd || !hd.lw) return;
    const isW = l.role === 'wing' && !!w, grouped = isW && w.grouped, fol = grouped && l.id !== lead;
    hd.h.classList.toggle('wing-fol', fol); hd.h.classList.toggle('wing', isW);
    hd.lw.hidden = !isW; hd.lw.classList.toggle('fol', fol);
    if (!isW) { hd.lw.textContent = ''; return; }
    const nm = WING_NAME[w.mode] || WING_NAME.independent, leadL = grouped ? v.layers.find(x => x.id === lead) : null;
    hd.lw.textContent = !grouped ? 'Cánh gà · ' + nm + (w.mode === 'independent' ? ' (mỗi cánh một clip)' : ' (cần ≥ 2 cánh để dùng chung)')
      : fol ? 'Cánh gà · ' + nm + ' — theo thanh phát của ' + (leadL ? leadL.name : 'lớp dẫn đầu')
      : 'Cánh gà · ' + nm + ' (dùng chung video) · ' + w.count + ' cánh';
    hd.lw.title = grouped ? (fol ? 'Cánh này dùng chung video với ' + (leadL ? leadL.name : 'lớp dẫn đầu') + ': tạm dừng/tua/lặp điều khiển ở thẻ đó.' : 'Thanh phát và giờ của cả ' + w.count + ' cánh. Đổi cách dùng hình ở Cài đặt → Chế độ cánh gà.') : 'Đổi cách các cánh dùng hình ở Cài đặt → Chế độ cánh gà.';
  });
}
async function tpDone(r) { if (r && r.reason) say(reasonText(r.reason), true); return r; }
async function togglePlay(L) {
  const l = S.v.layers[L], tp = (S.v.transport || {})[l.id] || {}, r = tpRow(L);
  if (r && r.state === 'ended' && !tp.paused) { await tpDone(await call('kmixTransportCmd', [l.id, 'restart'])); return; }   // hết clip: ▶ = chạy lại
  await tpDone(await call('kmixTransportSet', [l.id, { paused: !tp.paused }]));
}
async function restartLayer(L) {
  const l = S.v.layers[L], tp = (S.v.transport || {})[l.id] || {};
  if (tp.paused) await call('kmixTransportSet', [l.id, { paused: false }]);   // chạy lại thì chạy luôn (nút ↻ không để lớp nằm im)
  await tpDone(await call('kmixTransportCmd', [l.id, 'restart']));
}
async function seekLayer(L, t) { await tpDone(await call('kmixTransportCmd', [S.v.layers[L].id, 'seek', Math.round(t * 100) / 100])); }
async function setLoop(L, val) { await tpDone(await call('kmixTransportSet', [S.v.layers[L].id, { loop: val === 'on' ? true : val === 'off' ? false : null }])); }
async function setAuto(L, dir, every) {   // U4.7
  const l = S.v.layers[L]; if (!l) return;
  const r = await call('kmixLayerSet', [l.id, { auto: dir === 'off' ? null : { dir, every: +every } }]);
  if (r && r.reason) { say(reasonText(r.reason), true); update(); return; }
  if (!r) return;
  say(dir === 'off' ? l.name + ': Autopilot đã TẮT.' : l.name + ': Autopilot ' + ({ prev: 'chạy clip trước', next: 'chạy clip kế', random: 'chạy clip ngẫu nhiên' })[dir] + (+every === 0 ? ' khi clip hết.' : ' mỗi ' + every + ' nhịp.'));
}
async function stepLayer(L, dir) {
  const r = await call('kmixStepClip', [S.v.layers[L].id, dir]); if (!r) return;
  if (r.reason) { say(r.reason === 'EMPTY' ? 'Hàng này chưa có clip nào. Bấm một ô trống để gán clip.' : reasonText(r.reason), true); return; }
  say(S.v.layers[L].name + ' ← ' + ((clipOf(r.clipId) || {}).name || 'clip'));
}
// ---------------------------------------------------------------- U4.6: nút A (tiếng từng lớp) · Pause tất cả · Resync · Master opacity
/** Lớp đang CÓ tiếng? Đặt riêng (l.audio) thì theo đó; chưa đặt thì theo cờ `audio` của clip đang chạy (như cũ: clip mặc định tắt tiếng). */
function audioOn(L) {
  const l = S.v && S.v.layers[L]; if (!l) return false;
  if (typeof l.audio === 'boolean') return l.audio;
  const run = runOf(l.id), clip = run ? clipOf(run.clipId) : null;
  return !!(clip && clip.audio === true);
}
async function toggleAudio(L) {
  const l = S.v.layers[L], next = !audioOn(L);
  await layerSet(L, { audio: next });
  say(l.name + (next ? ': đã BẬT tiếng.' : ': đã TẮT tiếng.'));
}
const runningRows = () => (S.v ? S.v.running : []);
const allPaused = () => { const run = runningRows(), tp = (S.v && S.v.transport) || {}; return run.length > 0 && run.every(r => tp[r.layerId] && tp[r.layerId].paused === true); };
function drawComp() {
  const v = S.v; if (!v) return;
  const run = runningRows(), ap = allPaused();
  const bp = $('bPauseAll'); bp.disabled = !run.length; bp.setAttribute('aria-pressed', String(ap)); bp.textContent = ap ? '▶ Chạy tiếp tất cả' : '⏸ Pause tất cả';
  $('bResync').disabled = !run.length;
  const m = $('masterSl'), pct = Math.round((typeof v.master === 'number' ? v.master : 1) * 100);
  if (!S.mDrag && document.activeElement !== m) m.value = String(pct);
  if (!S.mDrag) $('masterPc').textContent = pct + '%';
}
$('bPauseAll').onclick = async () => {
  const want = !allPaused(), r = await call('kmixPauseAll', [want]); if (!r) return;
  if (r.reason) { say(r.reason === 'NOTRUNNING' ? 'Chưa lớp nào chạy clip.' : reasonText(r.reason), true); return; }
  say(want ? 'Đã tạm dừng ' + r.count + ' lớp.' : 'Đã chạy tiếp ' + r.count + ' lớp.');
};
$('bResync').onclick = async () => {
  const r = await call('kmixResync'); if (!r) return;
  if (r.reason) { say(r.reason === 'NOTRUNNING' ? 'Chưa lớp nào chạy clip.' : reasonText(r.reason), true); return; }
  say('Resync: ' + r.count + ' lớp về giây 0.');
};
let masterT = 0, masterWant = null;
async function flushMaster() { const m = masterWant; masterWant = null; if (m == null) return; const r = await call('kmixMasterSet', [m]); if (r && r.reason) say(reasonText(r.reason), true); }
function sendMaster(m, final) { masterWant = m; if (final) { clearTimeout(masterT); masterT = 0; flushMaster(); return; } if (!masterT) masterT = setTimeout(() => { masterT = 0; flushMaster(); }, 40); }
$('masterSl').oninput = () => { S.mDrag = (S.mDrag || 0) + 1; $('masterPc').textContent = $('masterSl').value + '%'; sendMaster(+$('masterSl').value / 100, false); };
$('masterSl').onchange = () => { sendMaster(+$('masterSl').value / 100, true); S.mDrag = 0; };
$('emptySel').onchange = async () => { const r = await call('kmixEmptyModeSet', [$('emptySel').value]); if (r && r.reason) { say(reasonText(r.reason), true); update(); } else if (r) say(r.emptyMode === 'clear' ? 'Clip chạy hết thì lớp tự dừng (Xoá lớp). Chỉ hoạt động khi cửa sổ SMIX đang mở.' : 'Clip chạy hết thì lớp giữ khung cuối (Giữ lớp).'); };

// ---------------------------------------------------------------- khởi động
bridge.on('kmix', setView);
bridge.on('kmix-tp', setTp);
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
