'use strict';
// U9.5b — cửa sổ SMIX: nút «V» trên mỗi lớp + hộp «Video FX · <lớp>» (danh sách hiệu ứng của lớp: bật/tắt, đổi thứ tự, xoá, tham số, ↺, thêm).
// Nạp SAU kmix.js (dùng chung S, call, say, reasonText, $, el của kmix.js — cùng phạm vi script). Logic thuần ở vfxpanel-core.js; sổ hiệu ứng ở vfx.js + 3 file nhóm.
// Mọi thay đổi gửi đúng MỘT lệnh có sẵn: kmixLayerSet(id, { fx }) (main kiểm lại, lớp khoá -> LOCKED). Không thêm IPC, không có đường từ điện thoại (R3).
// Kéo thanh tham số: giữ bản nháp trong hộp, gửi tối đa ~8 lần/giây, thả tay gửi giá trị cuối; đóng hộp vẫn gửi nốt.
(function () {
  const V = window.sledVfx, FP = window.sledVfxPanel;
  const F = { L: -1, id: '', opener: null, list: null, sig: '', t: 0, want: null, armT: 0 };
  const ok = () => !!(V && FP);
  const layer = () => (S.v && F.id ? S.v.layers.find(l => l.id === F.id) || null : null);
  const isOpen = () => F.id !== '';
  const structSig = list => list.map(e => e.id + (e.on === false ? '-' : '+')).join(',');

  // ------------------------------------------------------------ gửi
  async function send(list) {
    const l = layer(); if (!l) return null;
    F.list = list;
    const r = await call('kmixLayerSet', [l.id, { fx: list }]);
    if (r && r.reason) { say(reasonText(r.reason), true); F.list = null; draw(); }
    return r;
  }
  function flush() { clearTimeout(F.t); F.t = 0; const w = F.want; F.want = null; if (w) send(w); }
  function sendSoon(list, final) { F.list = list; F.want = list; if (final) { flush(); return; } if (!F.t) F.t = setTimeout(flush, 120); }
  const cur = () => FP.toggle(F.list || ((layer() || {}).fx) || [], -1, V);   // bản chuẩn hoá của danh sách đang thấy

  // ------------------------------------------------------------ nút V trên tiêu đề lớp (gọi từ update() của kmix.js)
  function drawHead(L, l, hd) {
    if (!hd || !hd.bv) return;
    if (!ok()) { hd.bv.hidden = true; return; }
    const st = FP.vState(l.fx || [], V);
    hd.bv.textContent = st.text; hd.bv.title = st.title; hd.bv.classList.toggle('on', st.on); hd.bv.classList.toggle('has', st.count > 0);
    hd.bv.setAttribute('aria-label', 'Video FX của ' + l.name + (st.count ? ': ' + st.count + ' hiệu ứng' : ': chưa có hiệu ứng'));
    hd.bv.disabled = false;   // lớp khoá vẫn MỞ xem được, chỉ không sửa
  }

  // ------------------------------------------------------------ hộp
  function open(L, opener) {
    if (!ok() || !S.v || !S.v.layers[L]) return;
    if (S.lp) closeLp();
    F.L = L; F.id = S.v.layers[L].id; F.opener = opener || document.activeElement; F.list = null; F.sig = '';
    $('fxWrap').hidden = false; draw();
    const first = $('fx').querySelector('input:not(:disabled), select:not(:disabled), button:not(:disabled)');
    if (first) first.focus({ preventScroll: true });
  }
  function close() {
    if (!isOpen()) return;
    flush(); disarm();
    const o = F.opener; F.L = -1; F.id = ''; F.list = null; F.sig = ''; $('fxWrap').hidden = true; $('fxList').textContent = '';
    if (o && o.isConnected) o.focus({ preventScroll: true });
  }
  function disarm() { clearTimeout(F.armT); F.armT = 0; const b = $('fxClear'); b.classList.remove('arm'); b.textContent = 'Xoá hết'; }

  function paramRow(list, i, q, locked) {
    const row = el('div', 'fxp'), lab = el('label', '', q.label), rg = document.createElement('input'), val = el('span', 'fxv', FP.fmt(q, q.value)), rs = el('button', 'sm nav', '↺');
    const rid = 'fxp-' + i + '-' + q.key; lab.htmlFor = rid; rg.id = rid;
    rg.type = 'range'; rg.className = 'nav'; rg.min = String(q.min); rg.max = String(q.max); rg.step = String(q.step); rg.value = String(q.value); rg.disabled = locked;
    rg.dataset.i = String(i); rg.dataset.key = q.key;
    rs.type = 'button'; rs.disabled = locked || q.isDef; rs.title = 'Về mặc định (' + FP.fmt(q, q.def) + ')'; rs.setAttribute('aria-label', 'Đặt lại ' + q.label);
    rg.oninput = () => { const nl = FP.setParam(cur(), i, q.key, +rg.value, V); val.textContent = FP.fmt(q, +rg.value); rs.disabled = locked || Math.abs(+rg.value - q.def) < 1e-9; sendSoon(nl, false); };
    rg.onchange = () => sendSoon(FP.setParam(cur(), i, q.key, +rg.value, V), true);
    rs.onclick = () => { flush(); send(FP.resetParam(cur(), i, q.key, V)); };
    row.append(lab, rg, val, rs);
    return row;
  }
  function entryBox(list, i, locked) {
    const e = list[i], def = V.get(e.id), box = el('div', 'fxe' + (e.on === false ? ' off' : '') + (def ? '' : ' unk'));
    const hd = el('div', 'fxh'), cb = document.createElement('input'), nm = el('span', 'fxn', (i + 1) + '. ' + (def ? def.name : e.id + ' (không có trong bản này)'));
    cb.type = 'checkbox'; cb.className = 'nav'; cb.checked = e.on !== false; cb.disabled = locked || !def; cb.setAttribute('aria-label', 'Bật ' + (def ? def.name : e.id));
    cb.title = e.on === false ? 'Đang tắt: bấm để bật lại (tham số giữ nguyên)' : 'Đang bật: bấm để tắt tạm';
    cb.onchange = () => { flush(); send(FP.toggle(cur(), i, V)); };
    const mk = (t, title, fn, dis) => { const b = el('button', 'sm nav', t); b.type = 'button'; b.title = title; b.setAttribute('aria-label', title); b.disabled = locked || !!dis; b.onclick = () => { flush(); fn(); }; return b; };
    const up = mk('▲', 'Lên trước (vẽ trước)', () => send(FP.move(cur(), i, -1, V)), i === 0);
    const dn = mk('▼', 'Xuống sau (vẽ sau)', () => send(FP.move(cur(), i, 1, V)), i === list.length - 1);
    const ra = mk('↺', 'Đặt lại mọi tham số của ' + (def ? def.name : e.id), () => send(FP.resetAll(cur(), i, V)), !e.p);
    const rm = mk('✕', 'Xoá ' + (def ? def.name : e.id) + ' khỏi lớp', () => { send(FP.remove(cur(), i, V)); say('Đã xoá ' + (def ? def.name : e.id) + '.'); });
    rm.classList.add('danger');
    if (def && def.animated) nm.appendChild(el('small', 'fxa', ' · động'));
    hd.append(cb, nm, up, dn, ra, rm); box.appendChild(hd);
    if (def) { const ps = FP.paramsOf(e, V); const pw = el('div', 'fxps'); for (const q of ps) pw.appendChild(paramRow(list, i, q, locked)); if (ps.length) box.appendChild(pw); }
    return box;
  }
  function fillAdd(list, locked) {
    const sel = $('fxAddSel');
    if (!sel.options.length) {
      for (const g of FP.catalog(V, '')) { const og = document.createElement('optgroup'); og.label = g.label; for (const it of g.items) { const o = el('option', '', it.name + (it.animated ? ' (động)' : '')); o.value = it.id; og.appendChild(o); } sel.appendChild(og); }
    }
    const full = list.length >= (V.MAX_FX || 4);
    sel.disabled = locked || full; $('fxAdd').disabled = locked || full;
    $('fxAdd').title = full ? 'Đã đủ ' + (V.MAX_FX || 4) + ' hiệu ứng: xoá bớt rồi thêm' : 'Thêm hiệu ứng đã chọn vào cuối chuỗi của lớp';
  }
  function draw() {
    if (!isOpen()) return;
    const l = layer(); if (!l) { close(); return; }
    F.L = S.v.layers.indexOf(l);
    const list = F.list && F.want ? F.list : FP.toggle(l.fx || [], -1, V);   // đang kéo dở: vẽ theo bản nháp
    if (!F.want) F.list = null;
    const locked = !!l.locked, max = V.MAX_FX || 4;
    $('fxTitle').textContent = 'Video FX · ' + l.name; $('fxCount').textContent = list.length + '/' + max;
    const notes = [];
    if (locked) notes.push('Lớp đang khoá: chỉ xem được. Chuột phải tên lớp → Mở khoá lớp rồi mới sửa.');
    if (l.role === 'wing') notes.push('Lớp cánh gà chưa áp Video FX trên màn LED (hiệu ứng vẫn được lưu).');
    if (!list.length) notes.push('Chưa có hiệu ứng. Chọn ở ô «Thêm hiệu ứng» bên dưới (tối đa ' + max + '). Hiệu ứng chạy theo thứ tự từ trên xuống.');
    $('fxNote').textContent = notes.join(' ');
    const sig = structSig(list) + '|' + locked + '|' + list.map(e => JSON.stringify(e.p || {})).join(';');
    const box = $('fxList'), act = document.activeElement, dragging = act && act.type === 'range' && box.contains(act) && F.want;
    if (sig !== F.sig && !dragging) {
      const focusKey = act && box.contains(act) ? (act.id || act.getAttribute('aria-label')) : null;
      F.sig = sig; box.textContent = '';
      list.forEach((_, i) => box.appendChild(entryBox(list, i, locked)));
      if (focusKey) { const f = [...box.querySelectorAll('input,button')].find(x => (x.id || x.getAttribute('aria-label')) === focusKey && !x.disabled); if (f) f.focus({ preventScroll: true }); }
    }
    fillAdd(list, locked);
    $('fxClear').disabled = locked || !list.length; if ($('fxClear').disabled) disarm();
  }

  $('fxAdd').onclick = () => {
    flush(); const id = $('fxAddSel').value, r = FP.add(cur(), id, V);
    if (r.reason) { say(r.reason === 'MAX' ? 'Mỗi lớp tối đa ' + (V.MAX_FX || 4) + ' hiệu ứng.' : 'Hiệu ứng không có trong bản này.', true); return; }
    send(r.list); const d = V.get(id); say('Đã thêm ' + (d ? d.name : id) + ' vào ' + ((layer() || {}).name || 'lớp') + '.');
  };
  $('fxClear').onclick = () => {   // bấm 2 lần trong 3 giây mới xoá hết
    const b = $('fxClear');
    if (!b.classList.contains('arm')) { b.classList.add('arm'); b.textContent = 'Bấm lần nữa để xoá hết'; F.armT = setTimeout(disarm, 3000); return; }
    disarm(); flush(); send([]); say('Đã xoá hết Video FX của ' + ((layer() || {}).name || 'lớp') + '.');
  };
  $('fxClose').onclick = close;
  $('fxWrap').addEventListener('mousedown', e => { if (e.target === $('fxWrap')) close(); });
  function key(e) {
    if (e.key === 'Escape') { e.preventDefault(); close(); return; }
    if (e.key === 'Tab') {
      const f = [...$('fx').querySelectorAll('button:not(:disabled), select:not(:disabled), input:not(:disabled)')], i = f.indexOf(document.activeElement);
      if (!f.length) return;
      if (e.shiftKey && i <= 0) { e.preventDefault(); f[f.length - 1].focus(); } else if (!e.shiftKey && i === f.length - 1) { e.preventDefault(); f[0].focus(); }
    }
  }
  window.addEventListener('beforeunload', flush);
  window.kmixFx = { open, close, isOpen, draw, drawHead, key };
})();
