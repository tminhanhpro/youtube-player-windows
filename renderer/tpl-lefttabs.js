'use strict';
// S7.2: cột trái = 2 tab mẫu + lưới mẫu + khối «Lớp». Dời phần tử cũ, giữ id và sự kiện (R18).
(function () {
  const $ = id => document.getElementById(id), mk = (t, id) => Object.assign(document.createElement(t), { id });
  const list = $('list'), sel = $('grpSel'), items = $('litems');
  const tabs = mk('div', 'ltabs'), scroll = mk('div', 'lscroll'), sec = mk('section', 'lsec');
  tabs.setAttribute('role', 'tablist');
  let tab = 'builtin', last = null;
  const btn = key => {
    const b = Object.assign(mk('button', 'ltab-' + key), { type: 'button' }); b.setAttribute('role', 'tab');
    b.onclick = () => { tab = key; if (key === 'builtin' && sel.value === 'user') { sel.value = 'all'; sel.dispatchEvent(new Event('change')); } draw(); };
    tabs.append(b); return b;
  };
  const bB = btn('builtin'), bU = btn('user');
  function draw() {
    let mine = false, nB = 0, nU = 0;
    for (const o of sel.options) { const n = +(/\((\d+)\)\s*$/.exec(o.text) || [0, 0])[1]; if (o.value === 'all') nB += n; if (o.value === 'user') { nU = n; nB -= n; } }
    // vừa mở/lưu sang một mẫu khác thì chuyển sang tab chứa mẫu đó
    const on = items.querySelector('.item.sel');
    if (on && on.dataset.id !== last) { last = on.dataset.id; tab = on.dataset.builtin ? 'builtin' : 'user'; }
    bB.textContent = 'Mẫu sẵn (' + nB + ')'; bU.textContent = 'Mẫu của tôi (' + nU + ')';
    bB.setAttribute('aria-selected', tab === 'builtin'); bU.setAttribute('aria-selected', tab === 'user');
    for (const c of items.children) { if (c.tagName === 'H2' && c.textContent === 'MẪU CỦA TÔI') mine = true; c.classList.toggle('off', tab === 'user' ? !mine : mine); }
  }
  sel.addEventListener('change', () => { tab = sel.value === 'user' ? 'user' : 'builtin'; draw(); });
  new MutationObserver(draw).observe(items, { childList: true });
  scroll.append($('lfilter'), items);
  sec.append(Object.assign(document.createElement('h2'), { textContent: 'Lớp' }), $('ltools'), $('lbox'));
  list.append(tabs, scroll, sec);
  draw();
  const css = document.createElement('style');
  css.textContent = '#lbox .lrow{display:flex;gap:2px;align-items:center}#lbox .lrow>.item{flex:1;min-width:0}#lbox .lacts{display:flex;gap:2px;flex:none}#lbox .lact{width:24px;height:24px;padding:0;border:0;border-radius:6px;background:transparent;color:inherit;cursor:pointer;font-size:11px}#lbox .lact:hover:enabled{background:rgba(127,127,127,.25)}#lbox .lact:disabled{opacity:.3;cursor:default}';
  document.head.append(css);
})();
