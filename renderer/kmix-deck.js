'use strict';
// S9.4b — chỉ ở bản nhúng: hoà trộn + bus A/B/T ngay trên đầu lớp, và tab Deck. Gọi lại đúng lệnh kmix* có sẵn.
(() => {
  if (!document.documentElement.classList.contains('embed')) return;
  const bridge = window.ytp;
  const NAMES = { normal: 'Thường', add: 'Cộng', multiply: 'Nhân', screen: 'Screen', lighten: 'Sáng hơn', overlay: 'Phủ', difference: 'Khác biệt', 'color-dodge': 'Loé sáng' };
  const make = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text) e.textContent = text; if (tag === 'button') e.type = 'button'; return e; };
  const tabs = make('nav', 'dtabs');
  let v = null;
  const send = async (m, a) => {
    const r = await Promise.resolve(bridge.call(m, a)).catch(() => null);
    if (r && r.reason) { const s = document.getElementById('stMain'); s.textContent = r.reason === 'LOCKED' ? 'Lớp đang khoá.' : 'Không thực hiện được.'; draw(); }
  };
  function draw() {
    if (!v) return;
    const heads = [...document.querySelectorAll('.lh')], n = v.layers.length;
    heads.forEach((h, i) => {
      const l = v.layers[n - 1 - i]; if (!l) return;   // lớp cao ở hàng đầu
      let row = h.querySelector('.l6');
      if (!row) {
        row = make('div', 'l6');
        const sel = make('select', 'bl nav'); sel.title = 'Chế độ hoà trộn';
        for (const k in NAMES) { const o = make('option', '', NAMES[k]); o.value = k; sel.append(o); }
        row.append(sel);
        for (const x of ['A', 'B', 'T']) { const b = make('button', 'sm bs nav', x); b.dataset.bus = x; b.title = x === 'T' ? 'Không qua thanh A/B' : 'Đưa lớp vào bus ' + x; row.append(b); }
        h.append(row);
      }
      const sel = row.querySelector('select');
      sel.onchange = () => send('kmixLayerSet', [l.id, { blend: sel.value }]);
      if (document.activeElement !== sel) sel.value = l.blend;
      for (const b of row.querySelectorAll('.bs')) { b.setAttribute('aria-pressed', String(l.bus === b.dataset.bus)); b.onclick = () => send('kmixLayerSet', [l.id, { bus: b.dataset.bus }]); }
    });
    tabs.replaceChildren(...v.decks.map(d => {
      const b = make('button', 'dtab nav', d.name); b.setAttribute('aria-pressed', String(d.id === v.deck));
      b.onclick = () => send('kmixDeckUse', [d.id]); return b;
    }));
    const add = make('button', 'dtab nav', '＋'); add.title = 'Thêm bộ clip mới (tối đa 6)'; add.disabled = v.decks.length >= 6;
    add.onclick = () => send('kmixDeckAdd', ['']);
    tabs.append(add);
  }
  const set = x => { if (x && x.layers) { v = x; draw(); } };
  document.getElementById('stMain').parentElement.before(tabs);
  bridge.on('kmix', set);
  // kmix.js dựng lại ma trận thì gắn lại hàng điều khiển
  new MutationObserver(() => { if (document.querySelector('.lh:not(:has(.l6))')) draw(); }).observe(document.body, { childList: true, subtree: true });
  Promise.resolve(bridge.call('kmixGet', [])).then(set).catch(() => {});
})();
