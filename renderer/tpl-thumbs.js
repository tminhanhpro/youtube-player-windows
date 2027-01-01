'use strict';
// SA.2b: mỗi mẫu đang nhìn thấy trong thư viện có ô xem trước CHUYỂN ĐỘNG; cuộn khỏi màn hình thì huỷ cho nhẹ máy.
(function () {
  const list = $('litems'); if (!list || !window.IntersectionObserver) return;
  const live = new Map(), seen = new Set(), cache = new Map();
  const load = id => {
    if (!cache.has(id)) cache.set(id, (async () => { const t = await bridge.call('tplGet', [id]); return t && ((await bridge.call('tplResolve', [t])) || t); })().catch(() => null));
    return cache.get(id);
  };
  function stop(item) {
    const c = live.get(item); if (!c) return; live.delete(item);
    if (c.tp) { try { c.tp.destroy(); } catch (e) { /* bỏ qua */ } }
    c.box.textContent = '';
  }
  async function start(item) {
    if (live.has(item)) return;
    const c = { box: item.querySelector('.thumb'), tp: null }; live.set(item, c);
    const t = await load(item.dataset.id);
    if (live.get(item) !== c || !t || !item.isConnected) return;
    c.tp = window.createTpl(c.box, { loop: true, animate: true, seed: 1 }); c.tp.apply(t);
  }
  const io = new IntersectionObserver(es => { for (const e of es) { if (e.isIntersecting) { seen.add(e.target); start(e.target); } else { seen.delete(e.target); stop(e.target); } } });
  function scan() {
    for (const i of [...live.keys(), ...seen]) if (!i.isConnected) { stop(i); seen.delete(i); io.unobserve(i); }
    for (const i of list.querySelectorAll('.item[data-id]')) {
      if (i.querySelector('.thumb')) continue;
      if (!i.dataset.builtin) cache.delete(i.dataset.id);   // mẫu của tôi có thể vừa lưu lại
      const b = document.createElement('span'); b.className = 'thumb'; b.setAttribute('aria-hidden', 'true'); i.prepend(b); io.observe(i);
    }
  }
  const st = document.createElement('style');
  st.textContent = '#litems{display:grid;grid-template-columns:1fr 1fr;gap:6px;align-content:start}#litems>h2,#litems>.empty{grid-column:1/-1}'
    + '#litems .item{display:flex;flex-direction:column;align-items:stretch;gap:3px;min-width:0;padding:3px}#litems .thumb{display:block;position:relative;aspect-ratio:16/9;overflow:hidden;background:#000;pointer-events:none}';
  document.head.appendChild(st);
  new MutationObserver(scan).observe(list, { childList: true }); scan();
})();
