'use strict';
// U9.5c — cửa sổ SMIX: bảng «Browser» bên phải, tab Effects (U10.6c-1: Generators · Colors; U10.6c-2: Sources (camera) · Files (video/hình trong Thư viện)): ô tìm không dấu, 2 nhóm Color / Distortion,
// KÉO hiệu ứng THẢ vào tên lớp (tiêu đề lớp) = thêm vào cuối chuỗi của lớp đó; bàn phím: Enter / nhấp đúp = thêm vào lớp chọn ở ô «thêm vào».
// Nạp sau kmix.js + kmixfx.js (dùng chung S, call, say, reasonText, $, el). Chỉ gửi lệnh có sẵn kmixLayerSet(id, { fx }) — không IPC mới, không đường từ điện thoại (R3).
// Trạng thái mở/đóng bảng chỉ nhớ trong phiên (R9).
(function () {
  const V = window.sledVfx, FP = window.sledVfxPanel;
  if (!V || !FP) { const b = $('bBrowser'); if (b) b.hidden = true; return; }
  const B = { open: false, q: '', to: '', drag: '', tab: 'fx', gens: null, gq: '', to2: '', cams: null, camBusy: false, files: null };

  async function addTo(layerId, fxId) {
    const l = S.v && S.v.layers.find(x => x.id === layerId), d = V.get(fxId);
    if (!l || !d) return false;
    if (l.locked) { say(reasonText('LOCKED'), true); return false; }
    const r = FP.add(l.fx || [], fxId, V);
    if (r.reason) { say(r.reason === 'MAX' ? l.name + ' đã đủ ' + (V.MAX_FX || 4) + ' hiệu ứng. Bấm V để xoá bớt.' : 'Hiệu ứng không có trong bản này.', true); return false; }
    const res = await call('kmixLayerSet', [l.id, { fx: r.list }]);
    if (!res || res.reason) { if (res) say(reasonText(res.reason), true); return false; }
    say('Đã thêm ' + d.name + ' vào ' + l.name + ' (' + r.list.length + '/' + (V.MAX_FX || 4) + '). Bấm V của lớp để chỉnh tham số.');
    return true;
  }

  // ------------------------------------------------------------ danh sách
  function drawList() {
    const box = $('brwList'); box.textContent = '';
    let n = 0;
    for (const g of FP.catalog(V, B.q)) {
      if (!g.items.length) continue;
      const h = el('h3', '', g.label + ' · ' + g.items.length); box.appendChild(h);
      for (const it of g.items) {
        const b = el('button', 'bi nav'); b.type = 'button'; b.draggable = true; b.dataset.fx = it.id; b.setAttribute('role', 'listitem');
        b.append(el('span', '', it.name)); if (it.animated) b.append(el('small', '', 'động'));
        b.title = it.name + ' — kéo thả vào tên lớp, hoặc nhấp đúp / Enter để thêm vào lớp đang chọn ở ô «thêm vào»';
        box.appendChild(b); n++;
      }
    }
    if (!n) box.appendChild(el('div', '', 'Không có hiệu ứng nào khớp «' + B.q + '».')).id = 'brwEmpty';
  }
  function syncTo() {
    const sel = $('brwTo'); if (!S.v) return;
    const ls = [...S.v.layers].reverse();   // lớp trên cùng trước (như ma trận)
    const sig = ls.map(l => l.id + '=' + l.name + (l.locked ? '#' : '')).join('|');
    if (sel.dataset.sig !== sig) {
      sel.dataset.sig = sig; sel.textContent = '';
      for (const l of ls) { const o = el('option', '', (l.locked ? '🔒 ' : '') + l.name); o.value = l.id; sel.appendChild(o); }
    }
    if (!ls.some(l => l.id === B.to)) B.to = (ls.find(l => !l.locked) || ls[0] || {}).id || '';
    if (document.activeElement !== sel) sel.value = B.to;
  }
  function setOpen(on) {
    B.open = !!on; $('brw').hidden = !B.open; $('bBrowser').setAttribute('aria-pressed', String(B.open));
    if (B.open) { syncTo(); if (B.tab === 'fx') { drawList(); $('brwQ').focus({ preventScroll: true }); } else showTab(B.tab); }
  }

  // ------------------------------------------------------------ U10.6c-1: tab Generators · Colors (nguồn đưa vào Ô của ma trận)
  // Chỉ gửi mô tả ngắn {kind:'fx',id} | {kind:'color',hex} cho lệnh brwToCell; main tự kiểm và đổi thành clip (dùng lại nếu đã có). Chỉ ở SMIX; không đường từ điện thoại (R3).
  const SRC_DND = 'application/x-sled-src';
  const fold = t => String(t || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd').replace(/Đ/g, 'd').toLowerCase();
  const COLORS = [['Đen', '#000000'], ['Trắng', '#ffffff'], ['Cam', '#ff8800'], ['Đỏ', '#ff0000'], ['Xanh lá', '#00c800'], ['Xanh dương', '#0050ff']];
  const TABS = { fx: 'brwTabFx', gen: 'brwTabGen', src: 'brwTabSrc', col: 'brwTabCol', file: 'brwTabFile' };
  async function loadGens() { if (B.gens) return; let l = null; try { l = await call('fxList'); } catch (e) { l = null; } B.gens = Array.isArray(l) ? l.filter(x => x && typeof x.id === 'string') : []; }
  function srcItem(spec, label, sub) {
    const b = el('button', 'bi nav'); b.type = 'button'; b.draggable = true; b.setAttribute('role', 'listitem'); b.dataset.spec = JSON.stringify(spec);
    if (spec.kind === 'color') { const i = document.createElement('i'); i.style.background = spec.hex; b.append(i); }
    b.append(el('span', '', label)); if (sub) b.append(el('small', '', sub));
    b.title = label + ' — kéo thả vào một ô, hoặc nhấp đúp / Enter để đưa vào ô trống đầu tiên của lớp đang chọn';
    return b;
  }
  function drawSrc() {
    const box = $('brwSrcList'); box.textContent = '';
    if (B.tab === 'col') {
      box.appendChild(el('h3', '', 'Màu đơn sắc · ' + COLORS.length));
      for (const [n, hex] of COLORS) box.appendChild(srcItem({ kind: 'color', hex }, n, hex));
      return;
    }
    if (B.tab === 'src') {
      box.appendChild(el('h3', '', 'Camera · ' + (B.cams ? B.cams.length : 0)));
      for (const d of B.cams || []) box.appendChild(srcItem({ kind: 'cam', deviceId: d.deviceId, label: d.label }, '📷 ' + d.label));
      if (!B.cams || !B.cams.length) box.appendChild(el('div', '', B.camBusy ? 'Đang quét camera…' : (B.cams ? 'Không thấy camera nào. Cắm camera rồi bấm «Quét camera».' : 'Bấm «Quét camera» để liệt kê camera đang cắm.'))).id = 'brwEmpty';
      return;
    }
    if (B.tab === 'file') {
      const q2 = fold(B.gq), all = B.files || [], vis = all.filter(f => !q2 || fold(f.name).includes(q2));
      box.appendChild(el('h3', '', 'Video & hình trong Thư viện · ' + vis.length));
      for (const f of vis) {
        const b = el('button', 'bi nav' + (f.missing ? ' lost' : '')); b.type = 'button'; b.draggable = !f.missing; b.setAttribute('role', 'listitem'); b.dataset.spec = JSON.stringify({ kind: 'lib', id: f.id }); b.dataset.lib = f.id;
        b.append(el('span', '', (f.type === 'image' ? '🖼 ' : '🎞 ') + f.name)); if (f.missing) b.append(el('small', '', 'mất file'));
        b.title = f.missing ? f.name + ' — file không còn; tìm lại trong «Thư viện Video & Nhóm»' : f.name + ' — kéo thả vào một ô, hoặc nhấp đúp / Enter để đưa vào ô trống đầu tiên của lớp đang chọn';
        box.appendChild(b);
      }
      if (!vis.length) box.appendChild(el('div', '', B.files ? (q2 ? 'Không có mục nào khớp «' + B.gq + '».' : 'Thư viện chưa có video/hình. Bấm «＋ Nạp video/ảnh…» hoặc thả file từ Explorer vào đây.') : 'Đang tải…')).id = 'brwEmpty';
      return;
    }
    const q = fold(B.gq); let n = 0; const groups = new Map();
    for (const g of B.gens || []) { if (q && !fold(g.name).includes(q)) continue; const k = g.group || 'Nền'; if (!groups.has(k)) groups.set(k, []); groups.get(k).push(g); }
    for (const [k, arr] of groups) { box.appendChild(el('h3', '', k + ' · ' + arr.length)); for (const g of arr) { box.appendChild(srcItem({ kind: 'fx', id: g.id }, g.name)); n++; } }
    if (!n) box.appendChild(el('div', '', B.gens ? 'Không có nền động nào khớp «' + B.gq + '».' : 'Đang tải danh sách…')).id = 'brwEmpty';
  }
  function syncTo2() {
    const sel = $('brwSrcTo'); if (!S.v) return;
    const ls = [...S.v.layers].reverse();
    const sig = ls.map(l => l.id + '=' + l.name + (l.locked ? '#' : '')).join('|');
    if (sel.dataset.sig !== sig) { sel.dataset.sig = sig; sel.textContent = ''; for (const l of ls) { const o = el('option', '', (l.locked ? '🔒 ' : '') + l.name); o.value = l.id; sel.appendChild(o); } }
    if (!ls.some(l => l.id === B.to2)) B.to2 = (ls.find(l => !l.locked) || ls[0] || {}).id || '';
    if (document.activeElement !== sel) sel.value = B.to2;
  }
  async function showTab(t) {
    B.tab = TABS[t] ? t : 'fx';
    for (const k of Object.keys(TABS)) $(TABS[k]).setAttribute('aria-selected', String(k === B.tab));
    const fx = B.tab === 'fx'; $('brwFx').style.display = fx ? 'flex' : 'none'; $('brwSrc').style.display = fx ? 'none' : 'flex';
    if (fx) { syncTo(); drawList(); return; }
    $('brwSrc').setAttribute('aria-labelledby', TABS[B.tab]);
    $('brwSrcQ').hidden = !(B.tab === 'gen' || B.tab === 'file'); $('brwColRow').hidden = B.tab !== 'col'; $('brwCamRow').hidden = B.tab !== 'src'; $('brwFileRow').hidden = B.tab !== 'file';
    $('brwSrcQ').placeholder = B.tab === 'file' ? 'Tìm video/hình theo tên (gõ không dấu cũng được)' : 'Tìm nền động (gõ không dấu cũng được)';
    $('brwSrcQ').value = B.gq = '';
    syncTo2(); drawSrc();
    if (B.tab === 'gen') { await loadGens(); if (B.tab === 'gen') drawSrc(); }
    if (B.tab === 'file') { await loadFiles(); if (B.tab === 'file') drawSrc(); }
  }
  // U10.6c-2 — Files: video/hình trong «Thư viện Video & Nhóm» (đọc bằng mlView, thêm bằng mlPick / mlAddPaths); Sources: camera quét bằng enumerateDevices
  async function loadFiles() {
    const out = [];
    for (const type of ['video', 'image']) { let r = null; try { r = await call('mlView', [{ type, limit: 400, sort: 'name' }]); } catch (e) { r = null; } if (r && !r.reason && Array.isArray(r.items)) out.push(...r.items.filter(x => x && typeof x.id === 'string')); }
    B.files = out.sort((a, b) => fold(a.name).localeCompare(fold(b.name)));
  }
  async function addFilesReport(r) {
    if (!r || r.reason === 'CANCEL') return;
    if (r.reason === 'NOMODE') { say('Không dùng được ở chế độ này.', true); return; }
    if (r.reason) { say('Chưa nạp được.', true); return; }
    say(r.added ? 'Đã thêm ' + r.added + ' mục vào Thư viện' + (r.dup ? ' (' + r.dup + ' đã có)' : '') + '. Kéo thả vào ô để dùng.' : (r.dup ? 'Các mục này đã có trong Thư viện.' : 'Không có video/hình nào hợp lệ để thêm.'), !r.added && !r.dup);
    await loadFiles(); if (B.tab === 'file') drawSrc();
  }
  async function camScan() {
    if (B.camBusy) return; B.camBusy = true; drawSrc();
    const md = navigator.mediaDevices; let devs = [];
    try {
      if (md && md.enumerateDevices) {
        try { const st = await md.getUserMedia({ video: true }); st.getTracks().forEach(t => t.stop()); } catch (e) { /* chưa cấp quyền / không có camera: vẫn liệt kê */ }
        devs = (await md.enumerateDevices()).filter(d => d.kind === 'videoinput' && d.deviceId);
      }
    } catch (e) { devs = []; }
    B.cams = devs.slice(0, 8).map((d, i) => ({ deviceId: d.deviceId, label: (d.label || '').trim() || 'Camera ' + (i + 1) }));
    B.camBusy = false; if (B.tab === 'src') drawSrc();
    say(B.cams.length ? 'Thấy ' + B.cams.length + ' camera. Kéo thả vào một ô để dùng.' : 'Không thấy camera nào.', !B.cams.length);
  }
  // đưa một nguồn vào ô (L, c) — báo kết quả ở thanh trạng thái
  async function putSpec(spec, L, c) {
    const d = deckOf(); if (!d || !S.v.layers[L]) return false;
    if (S.v.layers[L].locked) { say(reasonText('LOCKED'), true); return false; }
    if (spec.kind === 'lib' && typeof spec.id === 'string') {   // mục Thư viện: đi đường mlToCell có sẵn (main đổi id -> nguồn, kiểm mất file)
      const r = await call('mlToCell', [d.id, L, c, [spec.id]]); if (!r) return false;
      if (r.reason === 'NOMODE') { say('Chỉ đưa vào ô được ở chế độ SMIX.', true); return false; }
      if (r.reason) { say(reasonText(r.reason), true); return false; }
      if (!r.placed.length) { say(r.missing ? 'File này đã mất — tìm lại trong «Thư viện Video & Nhóm».' : r.full ? 'Chưa đưa được vào ô: lưới clip đã đầy.' : 'Mục này không dùng được.', true); return false; }
      say('Đã đưa vào ' + S.v.layers[L].name + ' · ' + ((d.cols[r.placed[0].c] || {}).name || 'Cột ' + (r.placed[0].c + 1)) + (r.created ? ' (clip mới trong lưới clip)' : ' (dùng lại clip đã có)') + '. Bấm ô để chạy.');
      return true;
    }
    const r = await call('brwToCell', [d.id, L, c, [spec]]); if (!r) return false;
    if (r.reason === 'NOMODE') { say('Chỉ đưa vào ô được ở chế độ SMIX.', true); return false; }
    if (r.reason) { say(reasonText(r.reason), true); return false; }
    if (!r.placed.length) { say(r.unknown || r.skipped ? 'Mục này không dùng được (không còn trong danh sách của app).' : 'Chưa đưa được vào ô: ' + (r.full ? 'lưới clip đã đầy.' : 'ô không nhận.'), true); return false; }
    say('Đã đưa vào ' + S.v.layers[L].name + ' · ' + ((d.cols[r.placed[0].c] || {}).name || 'Cột ' + (r.placed[0].c + 1)) + (r.created ? ' (clip mới trong lưới clip)' : ' (dùng lại clip đã có)') + '. Bấm ô để chạy.');
    return true;
  }
  // nhấp đúp / Enter: ô TRỐNG đầu tiên của lớp chọn (không có ô trống thì báo, không ghi đè)
  async function putFirstEmpty(spec) {
    const d = deckOf(), L = S.v ? S.v.layers.findIndex(l => l.id === B.to2) : -1; if (!d || L < 0) return false;
    let c = -1; for (let i = 0; i < d.cols.length; i++) if (!d.cells[L + ':' + i]) { c = i; break; }
    if (c < 0) { say(S.v.layers[L].name + ' không còn ô trống. Kéo mục thả vào một ô để thay clip cũ.', true); return false; }
    return putSpec(spec, L, c);
  }
  const specOf = b => { try { const s = JSON.parse(b.dataset.spec); return s && typeof s === 'object' ? s : null; } catch (e) { return null; } };

  // ------------------------------------------------------------ sự kiện
  $('bBrowser').onclick = () => setOpen(!B.open);
  $('brwQ').addEventListener('input', () => { B.q = $('brwQ').value; drawList(); });
  $('brwQ').addEventListener('keydown', e => {
    if (e.key === 'ArrowDown') { const f = $('brwList').querySelector('.bi'); if (f) { e.preventDefault(); f.focus(); } }
    else if (e.key === 'Escape' && $('brwQ').value) { e.preventDefault(); e.stopPropagation(); $('brwQ').value = ''; B.q = ''; drawList(); }
  });
  $('brwTo').onchange = () => { B.to = $('brwTo').value; };
  const list = $('brwList');
  list.addEventListener('click', e => { const b = e.target.closest('.bi'); if (b) say('Kéo «' + (V.get(b.dataset.fx) || {}).name + '» thả vào tên lớp, hoặc nhấp đúp để thêm vào lớp đang chọn.'); });
  list.addEventListener('dblclick', e => { const b = e.target.closest('.bi'); if (b && B.to) addTo(B.to, b.dataset.fx); });
  list.addEventListener('keydown', e => {
    const b = e.target.closest && e.target.closest('.bi'); if (!b) return;
    const items = [...list.querySelectorAll('.bi')], i = items.indexOf(b);
    if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); if (B.to) addTo(B.to, b.dataset.fx); }
    else if (e.key === 'ArrowDown') { e.preventDefault(); (items[i + 1] || b).focus(); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); (i > 0 ? items[i - 1] : $('brwQ')).focus(); }
  });
  list.addEventListener('dragstart', e => {
    const b = e.target.closest && e.target.closest('.bi'); if (!b) return;
    B.drag = b.dataset.fx; e.dataTransfer.effectAllowed = 'copy';
    e.dataTransfer.setData(FP.DND, b.dataset.fx); e.dataTransfer.setData('text/plain', (V.get(b.dataset.fx) || {}).name || b.dataset.fx);
  });
  list.addEventListener('dragend', () => { B.drag = ''; clearDrop(); });

  // thả vào tiêu đề lớp (.lh) trong ma trận
  const mx = $('mx');
  const headOf = e => { const h = e.target.closest && e.target.closest('.lh'); if (!h) return null; const L = S.heads.findIndex(x => x && x.h === h); return L >= 0 && S.v && S.v.layers[L] ? { h, l: S.v.layers[L] } : null; };
  const isFx = e => !!B.drag || [...(e.dataTransfer && e.dataTransfer.types || [])].includes(FP.DND);
  function clearDrop() { for (const h of mx.querySelectorAll('.lh.dropok, .lh.dropno')) h.classList.remove('dropok', 'dropno'); }
  mx.addEventListener('dragover', e => {
    if (!isFx(e)) return;
    const t = headOf(e); clearDrop(); if (!t) return;
    const okDrop = !t.l.locked && (t.l.fx || []).length < (V.MAX_FX || 4);
    t.h.classList.add(okDrop ? 'dropok' : 'dropno');
    e.preventDefault(); e.dataTransfer.dropEffect = 'copy';   // lớp khoá/đủ 4 vẫn cho thả (viền đỏ) để báo lý do ở thanh trạng thái
  });
  mx.addEventListener('dragleave', e => { const t = headOf(e); if (t && !t.h.contains(e.relatedTarget)) t.h.classList.remove('dropok', 'dropno'); });
  mx.addEventListener('drop', e => {
    if (!isFx(e)) return;
    const t = headOf(e); clearDrop(); if (!t) return;
    e.preventDefault();
    const id = (e.dataTransfer && e.dataTransfer.getData(FP.DND)) || B.drag; B.drag = '';
    if (id) addTo(t.l.id, id);
  });

  // ---- sự kiện của hai tab mới
  for (const k of Object.keys(TABS)) $(TABS[k]).onclick = () => showTab(k);
  $('brwSrcQ').addEventListener('input', () => { B.gq = $('brwSrcQ').value; drawSrc(); });
  $('brwSrcQ').addEventListener('keydown', e => {
    if (e.key === 'ArrowDown') { const f = $('brwSrcList').querySelector('.bi'); if (f) { e.preventDefault(); f.focus(); } }
    else if (e.key === 'Escape' && $('brwSrcQ').value) { e.preventDefault(); e.stopPropagation(); $('brwSrcQ').value = ''; B.gq = ''; drawSrc(); }
  });
  $('brwSrcTo').onchange = () => { B.to2 = $('brwSrcTo').value; };
  $('brwCamScan').onclick = camScan;
  $('brwFileAdd').onclick = async () => addFilesReport(await call('mlPick', ['files', undefined]));
  $('brwFolderAdd').onclick = async () => addFilesReport(await call('mlPick', ['folder', undefined]));
  window.addEventListener('focus', async () => { if (B.open && B.tab === 'file') { await loadFiles(); if (B.tab === 'file') drawSrc(); } });
  // thả file từ Explorer vào tab Files: đường dẫn qua pathFor rồi mlAddPaths (main lọc đuôi, bỏ trùng)
  const hasFiles = e => !!e.dataTransfer && [...(e.dataTransfer.types || [])].includes('Files');
  const sp = $('brwSrc');
  sp.addEventListener('dragover', e => { if (B.tab !== 'file' || !hasFiles(e)) return; e.preventDefault(); e.dataTransfer.dropEffect = 'copy'; sp.classList.add('dropfile'); });
  sp.addEventListener('dragleave', e => { if (!sp.contains(e.relatedTarget)) sp.classList.remove('dropfile'); });
  sp.addEventListener('drop', async e => {
    sp.classList.remove('dropfile'); if (B.tab !== 'file' || !hasFiles(e)) return;
    e.preventDefault(); const paths = [...e.dataTransfer.files].map(f => (bridge.pathFor ? bridge.pathFor(f) : '')).filter(Boolean).slice(0, 200);
    if (!paths.length) { say('Không đọc được đường dẫn file vừa thả.', true); return; }
    addFilesReport(await call('mlAddPaths', [paths, undefined]));
  });
  $('brwColAdd').onclick = () => putFirstEmpty({ kind: 'color', hex: $('brwColPick').value });
  const sl = $('brwSrcList');
  sl.addEventListener('click', e => { const b = e.target.closest('.bi'); if (b) say('Kéo thả vào một ô, hoặc nhấp đúp để đưa vào ô trống đầu tiên của lớp đang chọn.'); });
  sl.addEventListener('dblclick', e => { const b = e.target.closest('.bi'), s = b && specOf(b); if (s) putFirstEmpty(s); });
  sl.addEventListener('keydown', e => {
    const b = e.target.closest && e.target.closest('.bi'); if (!b) return;
    const items = [...sl.querySelectorAll('.bi')], i = items.indexOf(b);
    if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); const s = specOf(b); if (s) putFirstEmpty(s); }
    else if (e.key === 'ArrowDown') { e.preventDefault(); (items[i + 1] || b).focus(); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); (i > 0 ? items[i - 1] : $(B.tab === 'col' ? 'brwColPick' : B.tab === 'src' ? 'brwCamScan' : 'brwSrcQ')).focus(); }
  });
  sl.addEventListener('dragstart', e => {
    const b = e.target.closest && e.target.closest('.bi'); if (!b) return;
    e.dataTransfer.effectAllowed = 'copy'; e.dataTransfer.setData('text/plain', b.textContent);
    if (b.dataset.lib) e.dataTransfer.setData('text/x-medialib', JSON.stringify([b.dataset.lib]));   // mục Thư viện: ô nhận như kéo từ cửa sổ Thư viện (mlToCell)
    else e.dataTransfer.setData(SRC_DND, b.dataset.spec);
  });

  window.kmixBrowser = {
    sync() { if (B.open) { if (B.tab === 'fx') syncTo(); else syncTo2(); } }, setOpen, isOpen: () => B.open, addTo,
    dropOn(L, c, raw) { let s = null; try { s = JSON.parse(raw); } catch (e) { s = null; } if (s && typeof s === 'object') return putSpec(s, L, c); say('Không đọc được mục vừa kéo.', true); },
  };
})();
