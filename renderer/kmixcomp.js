'use strict';
// U9.6c — cửa sổ SMIX: nút «✦ FX tổng n/8» trên thanh trên + hộp «Composition effects» (hiệu ứng áp lên HÌNH ĐÃ TRỘN của mọi lớp: bật/tắt, đổi thứ tự, xoá, tham số, ↺, thêm).
// Nạp SAU kmix.js và kmixfx.js (dùng chung S, call, say, reasonText, $, el, closeLp của kmix.js — cùng phạm vi script). Luật thêm/xoá/đổi chỗ/kẹp tham số dùng lại lõi
// vfxpanel-core.js qua `compAdapter` (chỉ 11 hiệu ứng nhóm Màu, tối đa 8); phần vẽ bộ lọc lên màn LED đã xong ở U9.6b.
// Mọi thay đổi gửi đúng MỘT lệnh có sẵn từ U9.6a: kmixCompFxSet(list) (chỉ cửa sổ chủ; không có đường từ điện thoại — R3). Không thêm IPC.
// Kéo thanh tham số: giữ bản nháp trong hộp, gửi tối đa ~8 lần/giây, thả tay gửi giá trị cuối; đóng hộp vẫn gửi nốt (giống hộp Video FX của lớp).
(function () {
  const V0 = window.sledVfx, FP = window.sledVfxPanel, CO = window.sledVfxComp;
  const ok = () => !!(V0 && FP && CO && FP.compAdapter);
  const VC = ok() ? FP.compAdapter(V0, CO) : null;
  const MAX = CO ? CO.MAX : 8;
  const C = { open: false, opener: null, list: null, sig: '', t: 0, want: null, armT: 0 };
  const saved = () => (S.v && Array.isArray(S.v.compFx) ? S.v.compFx : []);
  const cur = () => FP.toggle(C.list || saved(), -1, VC);   // bản chuẩn hoá của danh sách đang thấy
  const structSig = list => list.map(e => e.id + (e.on === false ? '-' : '+')).join(',');

  // ------------------------------------------------------------ gửi
  async function send(list) {
    C.list = list;
    const r = await call('kmixCompFxSet', [list]);
    if (r && r.reason) { say(reasonText(r.reason), true); C.list = null; draw(); }
    return r;
  }
  function flush() { clearTimeout(C.t); C.t = 0; const w = C.want; C.want = null; if (w) send(w); }
  function sendSoon(list, final) { C.list = list; C.want = list; if (final) { flush(); return; } if (!C.t) C.t = setTimeout(flush, 120); }

  // ------------------------------------------------------------ nút trên thanh SMIX (gọi từ update() của kmix.js)
  function sync() {
    const b = $('bComp'); if (!b) return;
    if (!ok()) { b.hidden = true; return; }
    const st = FP.cState(saved(), VC);
    $('bCompT').textContent = st.text; b.title = st.title; b.classList.toggle('has', st.count > 0); b.classList.toggle('on', st.on);
    b.setAttribute('aria-label', st.count ? 'Composition effects: ' + st.count + ' trên ' + MAX + ' hiệu ứng' : 'Composition effects: chưa có hiệu ứng');
    if (C.open) draw();
  }

  // ------------------------------------------------------------ hộp
  function open(opener) {
    if (!ok() || !S.v) return;
    if (S.lp) closeLp();
    C.open = true; C.opener = opener || document.activeElement; C.list = null; C.sig = '';
    $('cpWrap').hidden = false; draw();
    const first = $('cp').querySelector('input:not(:disabled), select:not(:disabled), button:not(:disabled)');
    if (first) first.focus({ preventScroll: true });
  }
  function close() {
    if (!C.open) return;
    flush(); disarm();
    const o = C.opener; C.open = false; C.list = null; C.sig = ''; $('cpWrap').hidden = true; $('cpList').textContent = '';
    if (o && o.isConnected) o.focus({ preventScroll: true });
  }
  function disarm() { clearTimeout(C.armT); C.armT = 0; const b = $('cpClear'); b.classList.remove('arm'); b.textContent = 'Xoá hết'; }

  function paramRow(list, i, q) {
    const row = el('div', 'fxp'), lab = el('label', '', q.label), rg = document.createElement('input'), val = el('span', 'fxv', FP.fmt(q, q.value)), rs = el('button', 'sm nav', '↺');
    const rid = 'cp-' + i + '-' + q.key; lab.htmlFor = rid; rg.id = rid;
    rg.type = 'range'; rg.className = 'nav'; rg.min = String(q.min); rg.max = String(q.max); rg.step = String(q.step); rg.value = String(q.value);
    rs.type = 'button'; rs.disabled = q.isDef; rs.title = 'Về mặc định (' + FP.fmt(q, q.def) + ')'; rs.setAttribute('aria-label', 'Đặt lại ' + q.label);
    rg.oninput = () => { val.textContent = FP.fmt(q, +rg.value); rs.disabled = Math.abs(+rg.value - q.def) < 1e-9; sendSoon(FP.setParam(cur(), i, q.key, +rg.value, VC), false); };
    rg.onchange = () => sendSoon(FP.setParam(cur(), i, q.key, +rg.value, VC), true);
    rs.onclick = () => { flush(); send(FP.resetParam(cur(), i, q.key, VC)); };
    row.append(lab, rg, val, rs);
    return row;
  }
  function entryBox(list, i) {
    const e = list[i], def = VC.get(e.id), box = el('div', 'fxe' + (e.on === false ? ' off' : ''));
    const hd = el('div', 'fxh'), cb = document.createElement('input'), nm = el('span', 'fxn', (i + 1) + '. ' + (def ? def.name : e.id));
    cb.type = 'checkbox'; cb.className = 'nav'; cb.checked = e.on !== false; cb.setAttribute('aria-label', 'Bật ' + (def ? def.name : e.id));
    cb.title = e.on === false ? 'Đang tắt: bấm để bật lại (tham số giữ nguyên)' : 'Đang bật: bấm để tắt tạm';
    cb.onchange = () => { flush(); send(FP.toggle(cur(), i, VC)); };
    const mk = (t, title, fn, dis) => { const b = el('button', 'sm nav', t); b.type = 'button'; b.title = title; b.setAttribute('aria-label', title); b.disabled = !!dis; b.onclick = () => { flush(); fn(); }; return b; };
    const up = mk('▲', 'Lên trước (chạy trước)', () => send(FP.move(cur(), i, -1, VC)), i === 0);
    const dn = mk('▼', 'Xuống sau (chạy sau)', () => send(FP.move(cur(), i, 1, VC)), i === list.length - 1);
    const ra = mk('↺', 'Đặt lại mọi tham số của ' + (def ? def.name : e.id), () => send(FP.resetAll(cur(), i, VC)), !e.p);
    const rm = mk('✕', 'Xoá ' + (def ? def.name : e.id) + ' khỏi composition', () => { send(FP.remove(cur(), i, VC)); say('Đã xoá ' + (def ? def.name : e.id) + '.'); });
    rm.classList.add('danger');
    hd.append(cb, nm, up, dn, ra, rm); box.appendChild(hd);
    const ps = FP.paramsOf(e, VC); if (ps.length) { const pw = el('div', 'fxps'); for (const q of ps) pw.appendChild(paramRow(list, i, q)); box.appendChild(pw); }
    return box;
  }
  function fillAdd(list) {
    const sel = $('cpAddSel');
    if (!sel.options.length) {
      for (const g of FP.catalog(VC, '')) {
        if (!g.items.length) continue;   // nhóm Biến dạng không có ở đây
        const og = document.createElement('optgroup'); og.label = g.label;
        for (const it of g.items) { const o = el('option', '', it.name); o.value = it.id; og.appendChild(o); }
        sel.appendChild(og);
      }
    }
    const full = list.length >= MAX;
    sel.disabled = full; $('cpAdd').disabled = full;
    $('cpAdd').title = full ? 'Đã đủ ' + MAX + ' hiệu ứng: xoá bớt rồi thêm' : 'Thêm hiệu ứng đã chọn vào cuối chuỗi';
  }
  function draw() {
    if (!C.open) return;
    const list = C.list && C.want ? C.list : FP.toggle(saved(), -1, VC);   // đang kéo dở: vẽ theo bản nháp
    if (!C.want) C.list = null;
    $('cpCount').textContent = list.length + '/' + MAX;
    const notes = [];
    if (!list.length) notes.push('Chưa có hiệu ứng. Chọn ở ô «Thêm hiệu ứng» bên dưới (tối đa ' + MAX + '). Hiệu ứng chạy theo thứ tự từ trên xuống, áp lên hình đã trộn của mọi lớp.');
    if (list.length && !list.some(e => e.on !== false)) notes.push('Tất cả đang tắt: màn LED hiện hình chưa lọc.');
    $('cpNote').textContent = notes.join(' ');
    const bi = typeof budgetInfo === 'function' ? budgetInfo(null) : null, bb = $('cpBudget');   // U9.6d: ngân sách chung (lớp + toàn composition)
    if (bb) { bb.textContent = bi && bi.items.length ? bi.label + ' (' + Math.round(bi.ratio * 100) + '%)' + (bi.level === 'over' ? ' — vượt trần, màn LED có thể giật.' : bi.level === 'near' ? ' — gần trần.' : '.') : ''; bb.title = bi ? bi.title : ''; bb.className = bi ? bi.level : ''; }
    const sig = structSig(list) + '|' + list.map(e => JSON.stringify(e.p || {})).join(';');
    const box = $('cpList'), act = document.activeElement, dragging = act && act.type === 'range' && box.contains(act) && C.want;
    if (sig !== C.sig && !dragging) {
      const focusKey = act && box.contains(act) ? (act.id || act.getAttribute('aria-label')) : null;
      C.sig = sig; box.textContent = '';
      list.forEach((_, i) => box.appendChild(entryBox(list, i)));
      if (focusKey) { const f = [...box.querySelectorAll('input,button')].find(x => (x.id || x.getAttribute('aria-label')) === focusKey && !x.disabled); if (f) f.focus({ preventScroll: true }); }
    }
    fillAdd(list);
    $('cpClear').disabled = !list.length; if ($('cpClear').disabled) disarm();
  }

  $('bComp').onclick = () => open($('bComp'));
  $('cpAdd').onclick = () => {
    flush(); const id = $('cpAddSel').value, r = FP.add(cur(), id, VC);
    if (r.reason) { say(r.reason === 'MAX' ? 'Composition tối đa ' + MAX + ' hiệu ứng.' : 'Hiệu ứng không dùng được cho toàn composition (chỉ nhóm Màu).', true); return; }
    send(r.list); const d = VC.get(id); say('Đã thêm ' + (d ? d.name : id) + ' vào composition.');
  };
  $('cpClear').onclick = () => {   // bấm 2 lần trong 3 giây mới xoá hết
    const b = $('cpClear');
    if (!b.classList.contains('arm')) { b.classList.add('arm'); b.textContent = 'Bấm lần nữa để xoá hết'; C.armT = setTimeout(disarm, 3000); return; }
    disarm(); flush(); send([]); say('Đã xoá hết hiệu ứng toàn composition.');
  };
  $('cpClose').onclick = close;
  $('cpWrap').addEventListener('mousedown', e => { if (e.target === $('cpWrap')) close(); });
  function key(e) {
    if (e.key === 'Escape') { e.preventDefault(); close(); return; }
    if (e.key === 'Tab') {
      const f = [...$('cp').querySelectorAll('button:not(:disabled), select:not(:disabled), input:not(:disabled)')], i = f.indexOf(document.activeElement);
      if (!f.length) return;
      if (e.shiftKey && i <= 0) { e.preventDefault(); f[f.length - 1].focus(); } else if (!e.shiftKey && i === f.length - 1) { e.preventDefault(); f[0].focus(); }
    }
  }
  window.addEventListener('beforeunload', flush);
  window.kmixComp = { open, close, isOpen: () => C.open, draw, sync, key };
})();
