'use strict';
// S10.1 — khung 3 cột + thanh 4 tab. Chỉ DI CHUYỂN phần tử cũ (giữ id và sự kiện, R18).
(() => {
  const $ = id => document.getElementById(id), side = $('side'), main = $('main');
  if (!side || !main) return;
  const mk = (tag, id, text) => { const e = document.createElement(tag); if (id) e.id = id; if (text) e.textContent = text; return e; };
  const left = mk('aside', 'zside'), top = mk('div', 'stdbar'), tabs = mk('div', 'stdTabs');
  const TABS = [['map', 'Map LED'], ['cal', 'Hiệu chuẩn'], ['3d', '3D sân khấu'], ['out', 'Output']];
  const pages = {};
  tabs.setAttribute('role', 'tablist');
  const show = k => { for (const [n] of TABS) { pages[n].hidden = n !== k; $('tab-' + n).setAttribute('aria-selected', String(n === k)); } side.scrollTop = 0; if (k === '3d' && window.sledStage3d && window.sledStage3d.redraw) window.sledStage3d.redraw(); };
  for (const [k, label] of TABS) {
    const b = mk('button', 'tab-' + k, label); b.type = 'button'; b.className = 'tbtn nav'; b.setAttribute('role', 'tab'); b.onclick = () => show(k); tabs.append(b);
    pages[k] = mk('div', 'page-' + k); pages[k].setAttribute('role', 'tabpanel');
  }
  // gom từng mục (tiêu đề h2 + phần đi sau) theo tiêu đề
  const where = t => /^(CÁC VÙNG|CHIA NHANH)/.test(t) ? left : /^HIỆU CHUẨN/.test(t) ? pages.cal : /^MINH HOẠ 3D/.test(t) ? pages['3d'] : /^(OUTPUT|KIỂM TRA)/.test(t) ? pages.out : pages.map;
  let to = pages.map; const moves = [];
  for (const el of [...side.children]) { if (el.tagName === 'H2') to = where(el.textContent.trim()); moves.push([to, el]); }
  left.append(mk('h2', '', 'BỘ CHIA VÙNG'), $('bar'));
  for (const [p, el] of moves) p.append(el);
  // «Vùng đang chọn» lên đầu tab Map LED
  side.append(...TABS.map(([k]) => pages[k]));
  pages.map.prepend(...['zHead', 'zform', 'zBtns'].map($));
  main.prepend(left);
  const use = $('bUse');   // U7.8 đã gồm «Lưu rồi dùng» nên chỉ dời lên thanh trên
  const x = mk('button', 'bClose', '✕'); x.type = 'button'; x.className = 'tbtn nav'; x.title = 'Đóng cửa sổ Map LED'; x.onclick = () => window.close();
  const grow = mk('span'); grow.style.flex = '1';
  top.append(mk('strong', '', 'SLED'), tabs, grow, $('bLock'), $('bBlack'), use, x);
  $('app').prepend(top);
  // S10.2 — mắt (ẩn khi soạn), chọn tất cả / bỏ chọn, thêm vùng theo hình
  const hid = new Set(), list = $('zlist'), cvs = $('cvs');
  const paint = () => {
    for (const z of cvs.querySelectorAll('.zn')) z.style.visibility = hid.has(z.dataset.id) ? 'hidden' : '';
    for (const r of list.querySelectorAll('.zrow')) r.classList.toggle('off', hid.has(r.firstChild.dataset.id));
  };
  list.addEventListener('zeye', e => { hid.has(e.detail) ? hid.delete(e.detail) : hid.add(e.detail); paint(); stackLabels(); });
  new MutationObserver(paint).observe(cvs, { childList: true });
  new MutationObserver(paint).observe(list, { childList: true });
  const btn = (id, text, fn) => { const b = mk('button', id, text); b.type = 'button'; b.className = 'tbtn nav'; b.onclick = fn; return b; };
  const sel = mk('div'); sel.className = 'btns';
  sel.append(btn('zAll', 'Chọn tất cả', () => setGroup(S.draft.zones.map(z => z.id), S.sel)), btn('zNone', 'Bỏ chọn', () => { const id = S.sel; S.group.clear(); S.sel = null; select(id, false); }));
  const shapes = mk('div', 'shapeBtns'); shapes.className = 'btns';
  for (const s of window.sledZoneShape.SHAPES) {
    const b = btn('add-' + s.id, s.name, () => { const n = S.draft.zones.length; addZone(); if (S.draft.zones.length > n) setShape(s.id); });
    b.title = 'Thêm vùng hình ' + s.name; shapes.append(b);
  }
  $('zAdd').parentElement.after(sel, mk('h2', '', 'THÊM VÙNG THEO HÌNH'), shapes);
  // S10.3 — thanh công cụ trên canvas, bàn tay kéo khung, Snap, thanh trạng thái
  const mid = mk('div', 'stdMid'), tool = mk('div', 'stdTool'), wrap = $('wrap'), pan = $('pan');
  $('alignBtns').previousElementSibling.classList.add('gone');
  wrap.before(mid); mid.append(tool, wrap);
  let hand = false, from = null;
  const setHand = v => { hand = v; $('tHand').setAttribute('aria-pressed', String(v)); $('tSel').setAttribute('aria-pressed', String(!v)); wrap.classList.toggle('hand', v); };
  const snapL = mk('label'), snapC = mk('input', 'tSnap'); snapC.type = 'checkbox'; snapC.checked = true; snapC.onchange = () => { S.noSnap = !snapC.checked; }; snapL.append(snapC, ' Snap');
  const help = btn('tHelp', '?', () => { $('hint').classList.toggle('pop'); });
  help.title = 'Phím tắt và cách kéo vùng';
  tool.append(btn('tSel', 'Chọn', () => setHand(false)), btn('tHand', '✋ Kéo khung', () => setHand(true)), snapL, $('vGrid'), $('vRuler'), $('alignBtns'), $('bUndo'), $('bRedo'), $('vOut'), $('vPct'), $('vIn'), $('vFit'), $('v11'), help);
  document.body.append($('hint'));
  wrap.addEventListener('pointerdown', e => { if (!hand) return; e.stopPropagation(); e.preventDefault(); from = [e.clientX + pan.scrollLeft, e.clientY + pan.scrollTop]; wrap.setPointerCapture(e.pointerId); }, true);
  wrap.addEventListener('pointermove', e => { if (from) { pan.scrollLeft = from[0] - e.clientX; pan.scrollTop = from[1] - e.clientY; } });
  wrap.addEventListener('pointerup', () => { from = null; });
  setHand(false);
  const pos = mk('span', 'stPos'); $('status').prepend(pos);
  let at = '';
  const info = () => { const d = S.draft; if (d) pos.textContent = (at ? at + ' · ' : '') + 'Canvas ' + d.canvas.w + '×' + d.canvas.h + ' · ' + $('vPct').textContent + ' · ' + d.zones.length + ' vùng · Shift = chọn nhiều'; };
  cvs.addEventListener('pointermove', e => { const r = cvs.getBoundingClientRect(), d = S.draft; if (d) { at = 'X ' + Math.round((e.clientX - r.left) * d.canvas.w / r.width) + ' · Y ' + Math.round((e.clientY - r.top) * d.canvas.h / r.height); info(); } });
  for (const t of [cvs, list, $('vPct')]) new MutationObserver(info).observe(t, { childList: true, subtree: true });
  S.ruler = true; renderView(); info();
  // S10.4 — tab Map LED: thuộc tính vùng → nội dung chiếu → cabin; dòng bố cục + ô hiện lưới cabin
  const cm = $('cmBtns'); $('zBtns').after(cm.previousElementSibling, cm, $('cmInfo'));
  const lay = mk('div', 'cabLayout'); $('cabForm').after(lay);
  const layout10 = () => { const c = Number($('cabCols').value), r = Number($('cabRows').value); lay.textContent = c > 0 && r > 0 ? 'Bố cục: ' + c + ' cột × ' + r + ' hàng = ' + c * r + ' cabin' : ''; };
  $('cabForm').addEventListener('input', layout10);
  new MutationObserver(layout10).observe($('cabInfo'), { childList: true, characterData: true, subtree: true });
  const gl = mk('label'), gc = mk('input', 'cabShowGrid'); gc.type = 'checkbox'; gc.checked = true;
  gc.onchange = () => { $('cabGrid').style.visibility = gc.checked ? '' : 'hidden'; };
  gl.append(gc, ' Hiện lưới cabin (khi đã bật «Áp dụng cabin»)'); $('cabBtns2').after(gl);
  layout10();
  // S10.5 — tab Hiệu chuẩn: nút bật nhanh + «Xuất sơ đồ bàn giao»
  const quick = mk('div', 'calQuick'); quick.className = 'btns';
  const use1 = ids => { S.cal.layers.clear(); for (const i of ids) S.cal.layers.add(i); calSync(); if (!S.cal.on) calShowToggle(); };
  const off = btn('qOff', 'Tắt chẩn đoán', () => { const on = S.cal.on; $('calClear').click(); if (on) calShowToggle(); });
  quick.append(off, btn('qEdge', 'Đường biên', () => use1(['frame', 'edge1', 'corners'])), btn('qNum', 'Số cabin', () => use1(['cabgrid', 'cabnum'])), btn('qAll', 'Nhiều lớp', () => use1(['cabgrid', 'diag', 'axes', 'circle', 'rgbw', 'frame'])));
  $('calLayers').before(quick);
  const xp = $('xpBtns'), head = xp.previousElementSibling; head.textContent = 'XUẤT SƠ ĐỒ BÀN GIAO'; pages.cal.append(head, xp);
  // S10.6 — tab 3D: góc nhìn nhanh, số liệu, giới hạn, hình «Nhìn từ trên» (chỉ hình học lắp đặt)
  const S3 = window.sledStage3d, box = $('st3dBox');
  if (S3 && S3.orbit) {
    const views = mk('div', 'st3dViews'); views.className = 'btns';
    for (const [id, text, yaw, pit] of [['v3Front', 'Chính diện', 0, 0], ['v3Left', 'Từ trái', 45, -14], ['v3Right', 'Từ phải', -45, -14], ['v3Top', 'Từ trên', 0, -90]]) views.append(btn(id, text, () => S3.orbit(yaw, pit)));
    const stats = mk('dl', 'st3dStats'), lim = mk('div', 'st3dLimit'), cap = mk('h2', '', 'NHÌN TỪ TRÊN');
    const NS = 'http://www.w3.org/2000/svg', svg = document.createElementNS(NS, 'svg');
    svg.id = 'st3dTop'; svg.setAttribute('role', 'img'); svg.setAttribute('aria-label', 'Màn LED nhìn từ trên, khán giả ở phía dưới');
    box.title = 'Kéo chuột để xoay hình';
    $('st3dInfo').after(views, stats, lim, cap, svg);
    const n = v => String(Math.round(v * 100) / 100).replace('.', ',');
    const draw = p => {
      stats.textContent = '';
      for (const [k, v] of [['Chiều dài màn', n(p.widthM) + ' m'], ['Chiếm mặt sàn (ngang × sâu)', n(p.chordM) + ' × ' + n(p.depthM) + ' m'], ['Chiều cao', n(p.heightM) + ' m'], ['Tổng cabin', p.cols + ' × ' + p.rows + ' = ' + p.cols * p.rows]]) stats.append(mk('dt', '', k), mk('dd', '', v));
      lim.textContent = p.clamped ? 'Giới hạn: tổng góc đã bị ép còn tối đa 360°.' : 'Giới hạn: góc khớp 0–30° mỗi cột, tổng góc tối đa 360°. Kiểm tra góc khớp thật của cabin trước khi lắp.';
      // đường gấp khúc theo mép các nhóm cột; khán giả ở phía dưới
      const pts = [];
      for (const g of p.groups) { const a = g.headingDeg * Math.PI / 180, hx = Math.cos(a) * g.widthM / 2, hz = Math.sin(a) * g.widthM / 2; pts.push([g.x - hx, g.z - hz], [g.x + hx, g.z + hz]); }
      const xs = pts.map(q => q[0]), zs = pts.map(q => q[1]), pad = Math.max(p.chordM, p.depthM, 0.5) * 0.06;
      const x0 = Math.min(...xs) - pad, z0 = Math.min(...zs) - pad, w = Math.max(...xs) + pad - x0, h = Math.max(...zs) + pad - z0;
      svg.setAttribute('viewBox', [x0, z0, w, h].join(' '));
      const line = document.createElementNS(NS, 'polyline'); line.setAttribute('points', pts.map(q => q.join(',')).join(' '));
      svg.replaceChildren(line);
    };
    box.addEventListener('st3d', e => draw(e.detail));
    S3.redraw();
  }
  // S10.7 — tab Output: thẻ Output A · LED (cỡ, X/Y, cách chiếu), Canvas LED, điều khiển output. Mọi ghi đi qua lệnh có sẵn ở main.
  const out = pages.out;
  const field = (id, text) => { const l = mk('label', '', text), i = mk('input', id); i.type = 'number'; i.step = '1'; i.className = 'inp nav'; l.append(i); return l; };
  const card = mk('div', 'outCard'); card.className = 'ocard';
  const off2 = mk('div'); off2.className = 'form'; off2.append(field('outX', 'Lệch X'), field('outY', 'Lệch Y'));
  card.append($('outInfo'), $('fitBtns'), $('fitInfo'), off2);
  const size = mk('div', 'outSizeForm'); size.className = 'form'; size.append(field('outW', 'Rộng'), field('outH', 'Cao'));
  const acts = mk('div', 'outActs'); acts.className = 'btns';
  LOCK_SEL.push('#outCard', '#outSizeForm', '#outActs');
  const ERR = { AUTO: 'Canvas đang Tự động: đặt cỡ canvas trước.', NOSCREEN: 'Chưa thấy màn hình LED (màn thứ hai).', BAD: 'Số không hợp lệ.', SHOW_LOCK: 'Đang KHÓA SHOW: không đổi được Output.' };
  const send = async (m, args, ok) => {
    if (S.live) { say(ERR.SHOW_LOCK, true); return; }
    let r = null; try { r = await bridge.call(m, args); } catch (e) { r = null; }
    if (r && r.canvas) { absorb(r); outRender(); sync(true); }
    say(!r || r.error ? ERR[r && r.error] || 'Không đổi được Output.' : r.clamped ? ok + ' (đã ép về giới hạn)' : ok, !r || !!r.error);
  };
  const size1 = () => send('setLedSize', [$('outW').value + ' × ' + $('outH').value], 'Đã đặt cỡ canvas LED.');
  acts.append(btn('outSize', 'Đặt cỡ canvas', size1), btn('outByScreen', 'Theo màn hình LED', () => send('ledFitDisplay', [], 'Canvas = đúng cỡ màn LED.')));
  const note = mk('div', 'outNote');
  const ctl2 = mk('div'); ctl2.className = 'btns';
  ctl2.append(btn('outBlack', '⬛ Blackout tất cả', () => $('bBlack').click()), btn('outPattern', 'Pattern hiệu chuẩn', () => show('cal')));
  const sync = force => {
    const i = S.info || {}, c = i.canvas || {}, custom = c.mode === 'custom';
    const set = (id, v) => { if (force || document.activeElement !== $(id)) $(id).value = v == null ? '' : v; };
    set('outW', custom ? c.w : ''); set('outH', custom ? c.h : '');
    set('outX', custom ? (i.offset && i.offset.x) || 0 : ''); set('outY', custom ? (i.offset && i.offset.y) || 0 : '');
    $('outX').disabled = $('outY').disabled = !custom || i.fit === 'fill';
    note.textContent = i.size && i.size.source === 'MAP' ? 'Đang dùng cấu hình Map: cỡ xuất theo Map, cỡ canvas ở đây chỉ dùng khi bỏ Map.' : '';
  };
  const headP = [...out.querySelectorAll('h2')];
  headP[0].textContent = 'OUTPUT A · LED';
  headP[0].after(card, mk('h2', '', 'CANVAS LED'), size, acts, note, mk('h2', '', 'ĐIỀU KHIỂN OUTPUT'), ctl2);
  for (const id of ['outX', 'outY']) off2.querySelector('#' + id).addEventListener('change', () => send('setLedOffset', [$('outX').value, $('outY').value], 'Đã đặt lệch X/Y.'));
  new MutationObserver(() => sync(false)).observe($('outInfo'), { childList: true, characterData: true, subtree: true });
  sync(false);
  // S10.8 — popover trên thanh trên yêu cầu nhảy tới tab
  bridge.on('map-tab', k => { if (pages[k]) show(k); });
  // S10.2 — ☐ hiện khung vùng lên LED (dùng cơ chế chiếu hiệu chuẩn; ĐANG DIỄN thì main không cho chiếu)
  const frL = mk('label'), frC = mk('input', 'zFrames'); frC.type = 'checkbox'; frL.append(frC, ' Hiện khung vùng lên LED'); shapes.after(frL);
  frC.onchange = () => { S.cal.frames = frC.checked; calSync(); if (frC.checked && !S.cal.on) calShowToggle(); else if (!frC.checked && S.cal.on && !S.cal.layers.size && !S.cal.spot) calShowToggle(); };
  for (const ev of ['pointerup', 'change', 'keyup']) main.addEventListener(ev, () => { if (S.cal.frames) calSync(); });
  // S10.3 — khoanh vùng (không cần Shift) + khoá vùng ngay trên thanh công cụ
  const lasso = btn('tLasso', '⬚ Khoanh', () => { S.lasso = !S.lasso; lasso.setAttribute('aria-pressed', String(S.lasso)); if (S.lasso) setHand(false); });
  lasso.setAttribute('aria-pressed', 'false'); $('tHand').after(lasso, btn('tLock', '🔒 Khoá', () => $('zLock').click()));
  // S10.5 — mẫu chuẩn 1 px / thanh RGB / thang xám, và PNG của cấu hình đang dùng (Program)
  const pat = mk('div', 'calPat'); pat.className = 'btns';
  const showPat = async (id, name) => {
    if (S.live || S.cal.live) { say('ĐANG DIỄN: không chiếu mẫu lên màn LED.', true); return; }
    S.cal.layers.clear(); S.cal.spot = false; S.cal.frames = false; calRender();
    let r = null;
    try { S.cal.sent = JSON.stringify(calPayload()); await bridge.call('setLedCalib', [null]); r = await bridge.call('setScreen', ['TEST', id]); } catch (e) { r = null; }
    S.cal.on = r === 'TEST'; calRender(); say(r === 'TEST' ? 'Đang chiếu «' + name + '». Bấm «Tắt chẩn đoán» để dừng.' : 'Không chiếu được mẫu.', r !== 'TEST');
  };
  for (const [id, pid, name] of [['qChecker', 'checker1px', 'Ô cờ 1 px'], ['qBars', 'bars', 'Thanh RGB'], ['qGray', 'gradient', 'Thang xám']]) pat.append(btn(id, name, () => showPat(pid, name)));
  quick.after(pat);
  off.onclick = () => { $('calClear').click(); if (S.cal.on) calShowToggle(); };
  const prg = btn('xpPrg', 'PNG Program (đang dùng)', () => { const m = savedMaps().find(x => x.id === activeId()); if (m) xpExport('png', m); else say('Chưa có cấu hình nào đang dùng cho màn LED.', true); });
  xp.append(prg); $('xpPng').textContent = 'PNG Bản nháp';
  document.body.classList.add('std');
  show('map');
})();
