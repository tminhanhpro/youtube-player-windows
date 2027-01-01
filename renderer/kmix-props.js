'use strict';
// S9.5 — chỉ ở bản nhúng: khung thuộc tính 4 tab. Di chuyển phần tử cũ (giữ id, sự kiện — R18), không viết lại logic.
(() => {
  if (!document.documentElement.classList.contains('embed')) return;
  const bridge = window.ytp, id = x => document.getElementById(x);
  const make = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text) e.textContent = text; if (tag === 'button') e.type = 'button'; return e; };
  const box = make('aside', 'dprops'), bar = make('div', 'dpbar'), pages = {};
  let v = null, L = null, owner = null, moved = [], clips = new Map(), tab = 'comp';
  box.append(bar);
  const show = k => { tab = k; for (const b of bar.children) b.setAttribute('aria-pressed', String(b.dataset.tab === k)); for (const p in pages) pages[p].hidden = p !== k; };
  for (const [k, name] of [['comp', 'Tổng'], ['layer', 'Lớp'], ['clip', 'Clip'], ['browser', 'Kho']]) {
    const b = make('button', 'sm nav', name); b.dataset.tab = k; b.onclick = () => show(k); bar.append(b);
    pages[k] = make('div', 'dpage'); pages[k].dataset.page = k; box.append(pages[k]);
  }
  const proxy = (text, target) => { const b = make('button', 'tbtn nav', text); b.onclick = () => { const t = target(); if (t) t.click(); }; return b; };
  const head = () => v && [...document.querySelectorAll('.lh')][v.layers.length - 1 - L];
  // Tổng: chuyển nguyên các điều khiển chung vào đây
  const master = make('label', 'dmaster', 'Master'); const ml = document.querySelector('label[for=masterSl]'); if (ml) ml.hidden = true;
  master.append(id('masterSl'), id('masterPc'));
  const byp = make('button', 'tbtn nav dbypass', 'Tắt hình ra');
  byp.title = 'Bypass: ẩn hình và tắt tiếng của cả SMIX; clip vẫn chạy bên dưới, bấm lại để hiện';
  const bypDraw = () => { const on = !!(v && v.bypass); byp.setAttribute('aria-pressed', String(on)); byp.textContent = on ? 'Đang tắt hình · bấm để hiện' : 'Tắt hình ra'; };
  byp.onclick = () => bridge.call('kmixBypassSet', [!(v && v.bypass)]).catch(() => {});
  pages.comp.append(byp, id('bStopAll'), master, id('abBox'), proxy('✦ Hiệu ứng tổng', () => id('bComp')));
  // Lớp
  const pick = make('select', 'nav'); pick.title = 'Chọn lớp';
  const slot = make('div', 'dslot');
  pick.onchange = () => select(+pick.value);
  pages.layer.append(pick, proxy('⚙ Cài đặt lớp · vùng ra', () => head() && head().querySelector('.gear')), slot);
  // Clip
  const info = make('p', 'dclip');
  pages.clip.append(info, proxy('V · Video FX của lớp', () => head() && head().querySelector('.vfx')), proxy('▤ Thư viện', () => id('bLibOpen')));
  // S9.6 — Kho: chuyển nguyên bảng Browser (5 tab con + kéo thả) vào đây
  const brw = id('brw'), bb = id('bBrowser');
  if (brw && bb) {
    pages.browser.append(brw);
    bar.querySelector('[data-tab=browser]').addEventListener('click', () => { if (brw.hidden) bb.click(); });
    bb.addEventListener('click', () => show(brw.hidden ? 'comp' : 'browser'));   // chạy sau kmixbrowser.js
  }
  function attach() {
    const h = head(); if (!h || h === owner) return;
    if (owner && owner.isConnected) { const before = owner.querySelector('.l6'); for (const r of moved) owner.insertBefore(r, before); }
    owner = h; moved = [...h.querySelectorAll('.l3, .l4, .l5')];
    slot.replaceChildren(...moved);
  }
  function draw() {
    if (!v) return;
    const n = v.layers.length;
    if (L == null || L >= n) L = n - 1;
    pick.replaceChildren(...v.layers.map((l, i) => { const o = make('option', '', l.name || 'Lớp ' + (i + 1)); o.value = String(i); return o; }).reverse());
    pick.value = String(L);
    attach();
    bypDraw();
    [...document.querySelectorAll('.lh')].forEach((h, i) => h.classList.toggle('sel', n - 1 - i === L));
    const run = (v.running || []).find(r => r.layerId === v.layers[L].id), c = run && clips.get(run.clipId);
    info.textContent = run ? 'Đang chạy: ' + (c ? c.name : run.clipId) : 'Lớp này chưa chạy clip nào.';
  }
  function select(i) { L = i; draw(); }
  const set = x => { if (x && x.layers) { v = x; draw(); } };
  const setClips = x => { clips = new Map(); for (const t of (x && x.tabs) || []) for (const c of t.slots || []) if (c) clips.set(c.id, c); draw(); };
  // S9.7 — hàng nhịp xuống đáy ma trận; thêm −/+, MAP LIVE, GHI HÌNH
  const row = id('beatRow'), tabs = document.querySelector('.dtabs'), bpm = id('bpmIn');
  if (row && tabs && bpm) {
    const nudge = (text, d) => { const b = make('button', 'tbtn nav dnudge', text); b.title = (d < 0 ? 'Giảm' : 'Tăng') + ' 1 BPM'; b.onclick = () => { const n = Number(bpm.value); if (bpm.value !== '' && Number.isFinite(n)) { bpm.value = String(n + d); bpm.dispatchEvent(new Event('change')); } }; return b; };
    bpm.before(nudge('−', -1)); bpm.after(nudge('+', 1));
    const rec = make('button', 'tbtn nav drec', '● GHI HÌNH'); rec.title = 'Ghi hình màn LED kèm tiếng: mở hộp Ghi hình để bắt đầu / dừng';
    rec.onclick = () => window.parent.openRecDialog && window.parent.openRecDialog();
    setInterval(() => { const on = !!(window.parent.recRunning && window.parent.recRunning()); rec.classList.toggle('on', on); rec.textContent = on ? '● ĐANG GHI' : '● GHI HÌNH'; }, 500);
    const map = proxy('MAP LIVE', () => id('bMapOpen')); map.classList.add('dmap');
    row.append(map, rec);
    tabs.after(row);
  }
  // S9.8 — dải Help: rê chuột / focus là giải thích 1 dòng; ✕ tắt, «?» bật lại, nhớ theo máy
  const help = make('div', 'dhelp'), htext = make('span'), hx = make('button', 'sm nav', '✕'), hq = make('button', 'sm nav', '?');
  hx.title = 'Tắt dải trợ giúp'; hq.title = 'Bật / tắt dải trợ giúp';
  help.append(htext, hx); box.append(help); bar.append(hq);
  const helpSet = on => { help.hidden = !on; hq.setAttribute('aria-pressed', String(on)); try { localStorage.setItem('smix.help', on ? '1' : '0'); } catch {} };
  hx.onclick = () => helpSet(false); hq.onclick = () => helpSet(help.hidden);
  let seen = true; try { seen = localStorage.getItem('smix.help') !== '0'; } catch {}
  helpSet(seen);
  const IDLE = 'Rê chuột vào nút hoặc ô để xem giải thích.';
  // chỉ dùng khi phần tử chưa có title riêng
  const HINTS = [['.lh .sm', { 'Ẩn': 'Ẩn lớp khỏi hình ra (bấm lại để hiện)', 'Riêng': 'Chỉ chiếu riêng lớp này', 'A': 'Bật / tắt tiếng của lớp', '■': 'Dừng clip đang chạy trên lớp', 'V': 'Hiệu ứng hình của lớp', '⚙': 'Cài đặt lớp: hoà trộn, bus, vùng ra' }], ['#abSl', 'Thanh A—B (Crossfader): chuyển dần giữa các lớp ở bus A và bus B'], ['.dtab', 'Deck: mỗi bộ clip có bảng ô riêng'], ['.cellbtn', 'Ô clip: bấm để chạy trên lớp; chuột phải để đổi clip']];
  const explain = t => {
    const el = t.closest && t.closest('button, select, input, .cellbtn');
    if (!el) return;
    if (!el.title) for (const [sel, h] of HINTS) if (el.matches(sel)) { const s = typeof h === 'string' ? h : h[el.textContent]; if (s) el.title = s; break; }
    htext.textContent = el.title || IDLE;
  };
  htext.textContent = IDLE;
  document.addEventListener('mouseover', e => explain(e.target)); document.addEventListener('focusin', e => explain(e.target));
  document.body.append(box); show(tab);
  document.addEventListener('click', e => { const h = e.target.closest('.lh'); if (h && v) select(v.layers.length - 1 - [...document.querySelectorAll('.lh')].indexOf(h)); }, true);
  bridge.on('kmix', set); bridge.on('clips-list', setClips);
  new MutationObserver(() => { if (v && (!owner || !owner.isConnected)) draw(); }).observe(document.body, { childList: true, subtree: true });
  Promise.resolve(bridge.call('clipsList', [])).then(setClips).catch(() => {});
  Promise.resolve(bridge.call('kmixGet', [])).then(set).catch(() => {});
})();
