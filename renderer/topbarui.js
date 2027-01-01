'use strict';
/**
 * UX.11b — THANH TRÊN FULL/SMIX: hiện chữ cạnh biểu tượng khi đủ chỗ, thu dần khi hẹp, gom nút công cụ vào «… Thêm».
 * Phần tính toán nằm ở topbar.js (thuần, đã test); file này chỉ ĐO và ÁP.
 *   - KARAOKE: không làm gì cả (R15) — xoá mọi class tb-*, nút «… Thêm» luôn ẩn. Mọi class tb-* nằm trên thanh trên / .tools / nút, KHÔNG trên <body> (đổi class body làm nhiều bộ quan sát khác chạy lại).
 *   - Thang co dần (topbar.plan): giữ chữ → thu gọn khoảng cách (class tb-tight trên thanh) → ẩn chữ phụ ([data-tbsave] theo thứ tự: tên app, chữ mạng) → bỏ chữ cạnh biểu tượng → gom nút xếp cuối vào «… Thêm».
 *   - Thứ tự giữ lại: Tầng nhỏ trước, rồi dùng nhiều (đếm của UX.9), rồi thứ tự gốc (topbar.rank).
 *   - Dòng trong «… Thêm» bấm hộ đúng nút gốc (đúng một đường chạy, không viết lại việc của nút).
 */
(function () {
  const T = window.ytpTopbar, C = window.ytpCommands, top = document.querySelector('header.top'), tl = top && top.querySelector('.tools'),
    more = document.getElementById('tMore'), pop = document.getElementById('tMorePop');
  if (!T || !C || !top || !tl || !more || !pop) return;
  const bridge = window.ytp, mode = () => C.curMode(document), cs = e => getComputedStyle(e), px = v => parseFloat(v) || 0;
  let state = T.defaults(), last = { mode: 'KARAOKE', labels: false, hide: [], overflow: [], fits: true }, busy = false, queued = false, bodyKey = '';

  const tools = () => [...tl.querySelectorAll('.tbtn')].filter(b => b !== more);
  const shown = e => e.getClientRects().length > 0;
  const outer = e => { const c = cs(e); return e.offsetWidth + px(c.marginLeft) + px(c.marginRight); };

  function reset() {
    tl.classList.remove('tb-labels', 'tb-more');
    for (const b of tools()) b.classList.remove('tb-hide');
    for (const s of top.querySelectorAll('[data-tbsave]')) s.classList.remove('tb-hide-saver');
    top.classList.remove('tb-tight'); closePop();
  }

  function commandOf(btn) { const id = btn.id, list = window.ytpCmds ? window.ytpCmds.list({}) : []; const c = list.find(x => x.el === id); return c ? c.id : null; }

  // UX.11c: nhãn phím tắt (từ sổ lệnh) cạnh tên nút — trong chú thích khi rê chuột, và cạnh chữ khi đang hiện chữ. KARAOKE: gỡ sạch, giữ nút như cũ (R15).
  function decorate(active) {
    for (const b of tools()) {
      const em = b.querySelector('em'); if (!em) continue;
      for (const k of em.querySelectorAll('kbd.tkey')) k.remove();
      b.removeAttribute('aria-keyshortcuts');
      if (!active) continue;
      const id = commandOf(b), c = id && window.ytpCmds.get(id), key = c ? T.keyLabel(c.hotkey) : '';
      if (!key) continue;
      const k = document.createElement('kbd'); k.className = 'tkey'; k.textContent = key; em.appendChild(k);
      b.setAttribute('aria-keyshortcuts', key.replace(/\+/g, '+'));
    }
  }

  function fit() {
    if (busy) return; busy = true;
    try {
      const m = mode();
      reset(); decorate(T.MODES.includes(m));
      if (!T.MODES.includes(m) || tl.parentElement !== top) { last = { mode: m, labels: false, hide: [], overflow: [], fits: true }; return; }
      // 1) đo
      const list = tools().filter(shown);
      const wIcon = list.map(b => b.offsetWidth);
      tl.classList.add('tb-labels'); const wLabel = list.map(b => b.offsetWidth); tl.classList.remove('tb-labels');
      tl.classList.add('tb-more'); const moreW = more.offsetWidth; tl.classList.remove('tb-more');
      const domSavers = [...top.querySelectorAll('[data-tbsave]')].filter(shown).sort((a, b) => Number(a.dataset.tbsave) - Number(b.dataset.tbsave)).map(e => {
        const pc = e.parentElement && e.parentElement !== top ? cs(e.parentElement) : null;
        return { id: 'sv' + e.dataset.tbsave, el: e, cls: 'tb-hide-saver', w: outer(e) + (pc && pc.display.includes('flex') ? px(pc.columnGap) : 0) };
      });
      const skip = new Set([tl, ...domSavers.map(s => s.el)]);
      // tổng bề rộng «cố định» của thanh (chưa tính chữ phụ nằm trực tiếp trên thanh, chưa tính nút công cụ)
      const sumFixed = () => {
        let f = px(cs(tl).marginLeft) + px(cs(tl).marginRight);
        for (const k of top.children) {
          if (skip.has(k) || cs(k).display === 'none' || cs(k).position === 'absolute' || cs(k).position === 'fixed') continue;
          if (k.id === 'remote') continue;                                      // chữ «Chờ điện thoại…» tự co về 0 (đã vậy từ trước)
          if (k.classList.contains('grow')) { f += px(cs(k).minWidth); continue; }
          f += outer(k);
        }
        return f;
      };
      const f0 = sumFixed(); top.classList.add('tb-tight'); const f1 = sumFixed(); top.classList.remove('tb-tight');
      // nấc 1: thu gọn khoảng cách (lề giữa các nhóm) — mất ít nhất nên làm trước; nấc sau: chữ phụ
      const savers = [{ id: 'sv0', el: top, cls: 'tb-tight', w: Math.max(0, f0 - f1) }, ...domSavers];
      // chữ phụ nằm TRỰC TIẾP trên thanh (tên app): cộng vào fixed để plan() trừ ra khi ẩn. Chữ phụ nằm trong phần tử khác (chữ mạng trong .chip) đã nằm sẵn trong outer(cha) — không cộng lại.
      let fixed = f0; for (const s of domSavers) if (s.el.parentElement === top) fixed += s.w;
      const topCs = cs(top), avail = top.clientWidth - px(topCs.paddingLeft) - px(topCs.paddingRight);
      // thứ tự giữ lại: rank theo Tầng + mức dùng
      const usage = window.ytpUsageCtl && typeof window.ytpUsageCtl.get === 'function' ? window.ytpUsageCtl.get() : null;
      const items = list.map((b, i) => { const id = commandOf(b), c = id && window.ytpCmds.get(id); return { b, id: id || ('t' + i), tier: c ? c.tier : 3, base: i, wi: wIcon[i], wl: wLabel[i] }; });
      const order = T.rank(items.map(x => ({ id: x.id, tier: x.tier, base: x.base })), usage), by = new Map(items.map(x => [x.id, x]));
      const ranked = order.map(id => by.get(id)).filter(Boolean);
      const gap = px(cs(tl).columnGap);
      const plan = T.plan({ avail, fixed, gap, moreW, labels: state.labels, savers: savers.map(s => ({ id: s.id, w: s.w })), tools: ranked.map(x => ({ id: x.id, wLabel: x.wl, wIcon: x.wi })) });
      // 2) áp
      tl.classList.toggle('tb-labels', plan.labels);   // class trên .tools, KHÔNG trên body: nhiều bộ quan sát class của body (ĐANG DIỄN, ghim, gợi ý…) sẽ chạy lại và làm đứt thao tác giữ nút
      for (const s of savers) s.el.classList.toggle(s.cls, plan.hide.includes(s.id));
      const hideIds = new Set(plan.overflow);
      for (const x of ranked) x.b.classList.toggle('tb-hide', hideIds.has(x.id));
      tl.classList.toggle('tb-more', hideIds.size > 0);
      // 3) kiểm lại bằng đo thật: còn tràn thì gom thêm nút xếp cuối
      const visible = () => ranked.filter(x => !x.b.classList.contains('tb-hide'));
      let guard = ranked.length + 1;
      while (guard-- > 0 && top.scrollWidth > top.clientWidth + 1 && visible().length) {
        const v = visible(); v[v.length - 1].b.classList.add('tb-hide'); tl.classList.add('tb-more');
      }
      const overflow = ranked.filter(x => x.b.classList.contains('tb-hide')).map(x => x.id);
      last = { mode: m, labels: plan.labels, hide: plan.hide.slice(), overflow, fits: top.scrollWidth <= top.clientWidth + 1 };
    } finally { busy = false; }
  }

  // «… Thêm»
  const rowsNow = () => T.rowsFor(last.overflow, window.ytpCmds).map(r => Object.assign({}, r, { el: null }));
  function closePop() { if (pop.hidden) return; pop.hidden = true; more.setAttribute('aria-expanded', 'false'); }
  function openPop() {
    if (!tl.classList.contains('tb-more')) return;
    pop.textContent = '';
    for (const r of rowsNow()) {
      const cmd = window.ytpCmds.get(r.id), src = cmd && cmd.el ? document.getElementById(cmd.el) : null, b = document.createElement('button');
      b.type = 'button'; b.className = 'tmrow nav'; b.setAttribute('role', 'menuitem'); b.dataset.cmd = r.id;
      const ic = src && src.querySelector('.ic'); if (ic) { const i2 = document.createElement('span'); i2.className = 'ic'; i2.dataset.i = ic.dataset.i; if (window.ICONS && window.ICONS[ic.dataset.i]) i2.innerHTML = window.ICONS[ic.dataset.i]; b.appendChild(i2); }
      const l = document.createElement('span'); l.className = 'tml'; l.textContent = r.label; b.appendChild(l);
      if (r.hotkey) { const k = document.createElement('kbd'); k.textContent = r.hotkey; b.appendChild(k); }
      b.addEventListener('click', () => { closePop(); if (src && !src.disabled) src.click(); });
      pop.appendChild(b);
    }
    if (!pop.children.length) return;
    pop.hidden = false; more.setAttribute('aria-expanded', 'true');
    const f = pop.querySelector('.tmrow'); if (f) f.focus({ preventScroll: true });
  }
  more.addEventListener('click', e => { e.stopPropagation(); if (pop.hidden) openPop(); else closePop(); });
  document.addEventListener('mousedown', e => { if (!pop.hidden && !pop.contains(e.target) && !more.contains(e.target)) closePop(); }, true);
  pop.addEventListener('keydown', e => {
    const rows = [...pop.querySelectorAll('.tmrow')], i = rows.indexOf(document.activeElement);
    if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); closePop(); more.focus(); }
    else if (e.key === 'ArrowDown') { e.preventDefault(); e.stopPropagation(); rows[(i + 1) % rows.length].focus(); }   // stopPropagation: bộ di chuyển D-pad toàn trang (.nav) không được kéo focus đi chỗ khác
    else if (e.key === 'ArrowUp') { e.preventDefault(); e.stopPropagation(); rows[(i - 1 + rows.length) % rows.length].focus(); }
  });

  // lên lịch đo (một lần mỗi khung hình, không vòng lặp)
  function schedule() { if (queued) return; queued = true; requestAnimationFrame(() => { queued = false; fit(); }); }
  const key = () => [...document.body.classList].filter(c => !c.startsWith('tb-')).join(' ');
  bodyKey = key();
  new MutationObserver(() => { const k = key(); if (k !== bodyKey) { bodyKey = k; schedule(); } }).observe(document.body, { attributes: true, attributeFilter: ['class'] });
  if (typeof ResizeObserver === 'function') {
    const ro = new ResizeObserver(schedule); ro.observe(top);
    for (const id of ['projBar', 'prepBar', 'outBar', 'liveSw', 'clock', 'netText', 'pinBar']) { const e = document.getElementById(id); if (e) ro.observe(e); }
  }
  window.addEventListener('resize', schedule);
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(schedule).catch(() => {});
  if (window.ytpUsageCtl && typeof window.ytpUsageCtl.onChange === 'function') window.ytpUsageCtl.onChange(schedule);
  if (bridge && typeof bridge.call === 'function') {
    bridge.call('getUiTopbar').then(v => { state = T.normalize(v); schedule(); }).catch(() => schedule());
    if (typeof bridge.on === 'function') bridge.on('ui-topbar', v => { state = T.normalize(v); schedule(); });
  }
  window.ytpTopbarUi = { fit, schedule, plan: () => JSON.parse(JSON.stringify(last)), state: () => T.normalize(state), open: openPop, close: closePop };
  schedule();
})();
