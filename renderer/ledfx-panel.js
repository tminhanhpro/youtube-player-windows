'use strict';
/* U11.3 — Bảng «LED FX»: 4 tab, chip nhóm, ô xem trước chạy thật (tối đa 6), Mật độ/Tốc độ/Màu, kéo thả vào Program.
 * U11.11b — chip «Của tôi» (tab LED Effect): nạp PNG/GIF/WebP/MP4/WebM từ máy (nút hoặc kéo file từ Explorer), bấm/kéo ô để phủ lên Program, video có «Bỏ nền đen», đổi tên, xoá (bấm 2 lần); file mất thì ô báo «Bị mất». */
(function (root) {
  const TABS = ['Visual LED', 'LED Effect', 'LED viền', 'Hiệu ứng màn'];
  const GROUPS = ['Tất cả', 'Cưới', 'Lễ Tết', 'Sân khấu', 'Ánh sáng', 'Thiên nhiên', 'Vui nhộn', 'Công nghệ', 'Của tôi'];
  const MAX_LIVE = 6, MIME = 'application/x-ytp-ledfx';
  // U11.9/U11.10: mỗi tab phủ lên một LỚP riêng (chạy cùng lúc): tiền tố lệnh/gói + nhãn trạng thái + nhãn nút tắt
  const LAYERS = { 'LED Effect': { pre: 'fxov', lbl: 'Đang chạy', off: 'Tắt hiệu ứng' }, 'LED viền': { pre: 'fxbd', lbl: 'Viền', off: 'Tắt viền' }, 'Hiệu ứng màn': { pre: 'fxsc', lbl: 'Màn', off: 'Tắt hiệu ứng màn' } };
  const layerOf = t => LAYERS[t || 'LED Effect'] || LAYERS['LED Effect'];
  const NOMIX = new Set(['LED viền', 'Hiệu ứng màn', 'Visual LED']);   // các tab này không có thanh Mật độ (U11.12: nền Visual LED vẽ kín khung)
  const inTab = (list, tab) => list.filter(f => (f.tab || 'LED Effect') === tab);
  const inGroup = (list, g) => g === 'Tất cả' ? list : list.filter(f => f.group === g);
  const MINE_GROUP = 'Của tôi', MINE_TAB = 'LED Effect';
  const mineHere = (tab, group) => tab === MINE_TAB && group === MINE_GROUP;   // khu «Của tôi» chỉ có ở tab LED Effect
  const SKIP_WHY = { type: 'sai định dạng', read: 'không đọc được', full: 'kho đã đủ 100', big: 'file quá lớn' };
  const addMsg = r => {   // kết quả fxminePick/fxmineAdd -> câu ngắn cho người dùng
    if (!r || r.ok === false) return r && r.why === 'nomode' ? 'LED FX không dùng ở chế độ KARAOKE' : '';
    const a = (r.added || []).length, s = r.skipped || [];
    const bad = s.length ? ' · bỏ qua ' + s.length + ': ' + s.slice(0, 3).map(x => x.name + ' (' + (SKIP_WHY[x.reason] || 'lỗi') + ')').join(', ') + (s.length > 3 ? '…' : '') : '';
    return a ? 'Đã thêm ' + a + ' mẫu' + bad : (s.length ? 'Chưa thêm được' + bad : '');
  };
  if (typeof module !== 'undefined' && module.exports) { module.exports = { TABS, GROUPS, MAX_LIVE, inTab, inGroup, LAYERS, MINE_GROUP, mineHere, addMsg }; return; }

  const doc = root.document, bridge = root.bridge || root.ytp;
  const el = (t, c, x) => { const e = doc.createElement(t); if (c) e.className = c; if (x) e.textContent = x; return e; };
  let all = [], tab = 'LED Effect', group = 'Tất cả', S = { fxov: { on: false }, fxbd: { on: false }, fxsc: { on: false } }, own = true;   // S[pre] = trạng thái từng lớp (ba lớp chạy cùng lúc)
  const live = new Map();
  const btn = el('button', 'ledfx-btn', '✨ LED FX'); btn.id = 'ledFxBtn'; btn.type = 'button';
  const box = el('div', 'ledfx'); box.id = 'ledFxPanel'; box.hidden = true;
  const head = el('div', 'ledfx-row'), tabs = el('div', 'ledfx-row'), chips = el('div', 'ledfx-row'),
    grid = el('div', 'ledfx-grid'), ctl = el('div', 'ledfx-row'), now = el('div', 'ledfx-now'), mineBar = el('div', 'ledfx-row ledfx-minebar');
  const x = el('button', '', '✕'); head.append(el('b', '', 'LED FX'), x);
  const slider = (label, min, max, val) => {
    const w = el('label', '', label + ' '), i = el('input'); i.type = 'range'; i.min = min; i.max = max; i.step = 0.05; i.value = val;
    w.append(i); ctl.append(w); return i;
  };
  const density = slider('Mật độ', 0.25, 2, 1), speed = slider('Tốc độ', 0.25, 3, 1);
  const color = el('input'); color.type = 'color';
  const reset = el('button', '', 'Màu của mẫu'), off = el('button', '', 'Tắt hiệu ứng');
  ctl.append(color, reset, off);
  const mineAdd = el('button', '', '＋ Nạp từ máy'), mineMsg = el('span', 'ledfx-minemsg');
  mineAdd.type = 'button'; mineBar.hidden = true;
  mineBar.append(mineAdd, el('span', 'ledfx-minehint', 'PNG · GIF · WebP (nền trong suốt) · MP4 · WebM — hoặc kéo file vào đây (tối đa 100)'), mineMsg);
  box.append(head, tabs, chips, mineBar, grid, ctl, now);

  const opts = () => ({ density: Number(density.value), speed: Number(speed.value), ...(own ? {} : { color: color.value }) });
  const nameOf = s => { const f = all.find(a => a.id === s.fx); return f ? f.name : s.fx; };
  const paint = () => {
    const parts = [];
    for (const t of Object.keys(LAYERS)) { const L = LAYERS[t], x = S[L.pre]; if (x.on) parts.push(L.lbl + ': ' + nameOf(x)); }
    now.textContent = parts.length ? parts.join(' · ') : 'Chưa phủ hiệu ứng';
    for (const c of grid.children) c.classList.toggle('on', Object.values(S).some(x => x.on && c.dataset.fx === x.fx));
    off.textContent = layerOf(tab).off;
    const mineOn = tab === MINE_TAB && S.fxov.on && !!S.fxov.mine;
    density.disabled = NOMIX.has(tab) || mineOn;   // viền / hiệu ứng màn không có mật độ; ảnh/video «Của tôi» cũng không (chỉ có Tốc độ — video)
    color.disabled = mineOn;
  };
  const showL = pre => s => { S[pre] = s || { on: false }; paint(); };
  const call = async (name, ...a) => {
    const r = await bridge.call(name, a);   // preload: call(method, [đối số...])
    if (r && r.ok) showL(name.slice(0, 5))(r.state); else if (r && r.why === 'nomode') now.textContent = 'LED FX không dùng ở chế độ KARAOKE';
  };
  const run = id => { const f = all.find(a => a.id === id); if (!f) return; if (f.missing) { say('File của mẫu này đã bị mất — xoá ô hoặc nạp lại.'); return; } if (own) color.value = f.color || '#ffffff'; call(layerOf(f.tab).pre + 'On', id, opts()); };
  const say = s => { mineMsg.textContent = s || ''; if (s) now.textContent = s; };
  const setLayer = () => { const pre = layerOf(tab).pre; if (S[pre].on) call(pre + 'Set', opts()); };
  const stop = card => { const h = live.get(card); if (h) { h.destroy(); live.delete(card); } };
  // ô xem trước «Của tôi»: ảnh/video thật (video tắt tiếng, lặp; cùng hạn mức 6 ô chạy cùng lúc với các ô hạt)
  const mineView = (host, f) => {
    const v = el(f.type === 'video' ? 'video' : 'img', 'ledfx-mineview');
    if (f.type === 'video') { v.muted = true; v.loop = true; v.autoplay = true; v.playsInline = true; v.setAttribute('muted', ''); } else v.alt = '';
    v.src = f.url; host.appendChild(v);
    if (f.type === 'video') { try { const p = v.play(); if (p && p.catch) p.catch(() => {}); } catch (e) { /* bỏ qua */ } }
    return { destroy() { if (f.type === 'video') { try { v.pause(); } catch (e) { /* bỏ qua */ } v.removeAttribute('src'); try { v.load(); } catch (e) { /* bỏ qua */ } } v.remove(); } };
  };
  const reload = async () => { all = await bridge.call('fxovList'); render(); };
  const afterAdd = async r => { const m = addMsg(r); await reload(); say(m); };
  const mineCard = f => {   // div (không lồng nút trong nút): bấm/Enter phủ, kéo thả vào Program, các nút nhỏ riêng
    const c = el('div', 'ledfx-card mine' + (f.missing ? ' missing' : '')), v = el('span', 'ledfx-view'), nm = el('span', 'ledfx-name', f.name), bar = el('span', 'ledfx-mineops');
    c.dataset.fx = f.id; c.dataset.mine = '1'; c.tabIndex = 0; c.setAttribute('role', 'button'); c.title = f.name;
    if (f.missing) v.append(el('span', 'ledfx-lost', 'Bị mất'));
    else { c.draggable = true; c.ondragstart = e => e.dataTransfer.setData(MIME, f.id); }
    c.onclick = () => run(f.id);
    c.onkeydown = e => { if (e.target === c && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); run(f.id); } };
    const stopEv = e => e.stopPropagation();
    if (f.type === 'video') {
      const lb = el('label', 'ledfx-minebl'), cb = el('input'); cb.type = 'checkbox'; cb.checked = f.blend === 'screen' || f.blend === 'lighten'; cb.title = 'Bỏ nền đen (video không có nền trong suốt)';
      lb.onclick = stopEv; cb.onchange = async () => { await bridge.call('fxmineUpdate', [f.id, { blend: cb.checked ? 'screen' : '' }]); await reload(); };
      lb.append(cb, doc.createTextNode(' Bỏ nền đen')); bar.append(lb);
    }
    const ren = el('button', '', '✎'), del = el('button', '', '✕'); ren.type = del.type = 'button'; ren.title = 'Đổi tên'; del.title = 'Xoá khỏi «Của tôi» (không xoá file gốc)';
    ren.onclick = e => {
      e.stopPropagation();
      const inp = el('input', 'ledfx-rename'); inp.type = 'text'; inp.maxLength = 60; inp.value = f.name; nm.replaceWith(inp); inp.focus(); inp.select();
      let done = false;
      const fin = async ok => { if (done) return; done = true; if (ok && inp.value.trim() && inp.value.trim() !== f.name) { await bridge.call('fxmineUpdate', [f.id, { name: inp.value }]); await reload(); } else inp.replaceWith(nm); };
      inp.onclick = stopEv; inp.onkeydown = ev => { ev.stopPropagation(); if (ev.key === 'Enter') fin(true); else if (ev.key === 'Escape') fin(false); }; inp.onblur = () => fin(true);
    };
    let armed = null;
    del.onclick = async e => {
      e.stopPropagation();
      if (!armed) { del.textContent = 'Xoá?'; del.classList.add('on'); armed = setTimeout(() => { armed = null; del.textContent = '✕'; del.classList.remove('on'); }, 3000); return; }
      clearTimeout(armed); armed = null; await bridge.call('fxmineRemove', [f.id]); await reload();
    };
    bar.append(ren, del); c.append(v, nm, bar);
    return c;
  };
  const mineFiles = async list => { const r = await bridge.call('fxmineAdd', [list]); group = MINE_GROUP; await afterAdd(r); };
  mineAdd.onclick = async () => { const r = await bridge.call('fxminePick'); if (r && r.why === 'cancel') return; group = MINE_GROUP; await afterAdd(r); };
  const hasFiles = e => !!(e.dataTransfer && [...e.dataTransfer.types].includes('Files'));
  const grabPaths = e => [...e.dataTransfer.files].map(f => (bridge.pathFor ? bridge.pathFor(f) : f.path)).filter(Boolean).slice(0, 20);
  // e.ledfxMine: báo cho bộ thả file toàn cửa sổ của dashboard (thả nhạc vào hàng đợi) bỏ qua lần thả này
  grid.addEventListener('dragover', e => { if (mineHere(tab, group) && hasFiles(e)) { e.preventDefault(); e.ledfxMine = true; } });
  grid.addEventListener('drop', e => { if (!mineHere(tab, group) || !hasFiles(e)) return; e.preventDefault(); e.ledfxMine = true; const p = grabPaths(e); if (p.length) mineFiles(p); else say('Không đọc được đường dẫn file vừa thả'); });
  const seen = new Set();
  const refresh = () => {
    for (const c of [...live.keys()]) if (box.hidden || !seen.has(c)) stop(c);
    if (box.hidden) return;
    for (const c of seen) {
      if (live.size >= MAX_LIVE) break;
      if (live.has(c)) continue;
      const f = c.dataset.mine ? all.find(a => a.id === c.dataset.fx) : null;
      const h = c.dataset.mine ? (f && f.url && !f.missing ? mineView(c.firstChild, f) : null) : root.ytpFx.mount(c.firstChild, c.dataset.fx, {}, { overlay: true, density: 1, fpsCap: 15 });
      if (h) live.set(c, h);
    }
  };
  const io = new root.IntersectionObserver(es => { for (const e of es) e.isIntersecting ? seen.add(e.target) : seen.delete(e.target); refresh(); }, { root: grid, threshold: 0.5 });
  const render = () => {
    io.disconnect(); seen.clear(); refresh();
    tabs.replaceChildren(...TABS.map(t => { const b = el('button', t === tab ? 'on' : '', t); b.onclick = () => { tab = t; group = 'Tất cả'; render(); }; return b; }));
    const list = inTab(all, tab);
    chips.replaceChildren(...GROUPS.map(g => { const b = el('button', g === group ? 'on' : '', g + ' (' + inGroup(list, g).length + ')'); b.onclick = () => { group = g; render(); }; return b; }));
    mineBar.hidden = !mineHere(tab, group);
    grid.replaceChildren(...inGroup(list, group).map(f => {
      if (f.mine) return mineCard(f);
      const c = el('button', 'ledfx-card'), v = el('span', 'ledfx-view'); c.dataset.fx = f.id; c.draggable = true; c.append(v, el('span', '', f.name));
      c.onclick = () => run(f.id);
      c.ondragstart = e => e.dataTransfer.setData(MIME, f.id);
      return c;
    }));
    if (!grid.children.length) grid.append(el('p', '', mineHere(tab, group) ? 'Chưa có mẫu nào của bạn — bấm «Nạp từ máy» hoặc kéo ảnh/video vào đây.' : 'Chưa có mẫu trong mục này.'));
    else for (const c of grid.children) io.observe(c);
    paint();
  };
  const open = async v => {
    box.hidden = !v;
    if (!v) { refresh(); return; }
    all = await bridge.call('fxovList'); render(); for (const t of Object.keys(LAYERS)) showL(LAYERS[t].pre)(await bridge.call(LAYERS[t].pre + 'Get'));
  };
  btn.onclick = () => open(box.hidden); x.onclick = () => open(false);
  density.oninput = speed.oninput = setLayer;
  color.oninput = () => { own = false; setLayer(); };
  reset.onclick = () => { own = true; const x = S[layerOf(tab).pre]; if (x.on) run(x.fx); };
  off.onclick = () => call(layerOf(tab).pre + 'Off');
  for (const t of Object.keys(LAYERS)) bridge.on(LAYERS[t].pre, showL(LAYERS[t].pre));

  doc.querySelector('header.top').append(btn); doc.body.append(box);
  const program = doc.getElementById('fxovl').parentElement;
  program.addEventListener('dragover', e => { if (e.dataTransfer.types.includes(MIME)) e.preventDefault(); });
  program.addEventListener('drop', e => { const id = e.dataTransfer.getData(MIME); if (id) { e.preventDefault(); run(id); } });
  const lbl = doc.getElementById('modeLbl');
  const onMode = () => { btn.hidden = lbl.textContent === 'KARAOKE'; if (btn.hidden) open(false); };
  new root.MutationObserver(onMode).observe(lbl, { childList: true, characterData: true, subtree: true }); onMode();
})(typeof window !== 'undefined' ? window : globalThis);
