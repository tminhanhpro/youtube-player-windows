'use strict';
// SA.2d — hộp «Chọn mẫu đặt vào lưới clip»: ô xem trước CHUYỂN ĐỘNG cho mẫu đang nhìn thấy; cuộn khỏi hay đóng hộp thì huỷ.
window.ytpTplPickThumbs = function (box, order) {
  if (!box || !window.IntersectionObserver || !window.createTpl) return;
  const live = new Map(), btns = [...box.querySelectorAll('button')];
  const stop = b => { const c = live.get(b); if (!c) return; live.delete(b); if (c.tp) { try { c.tp.destroy(); } catch (e) { /* bỏ qua */ } } c.th.textContent = ''; };
  async function start(b) {
    if (live.has(b)) return;
    const c = { th: b.querySelector('.tplth'), tp: null }; live.set(b, c);
    let t = null;
    try { t = await bridge.call('tplGet', [b.dataset.tpl]); if (t) t = (await bridge.call('tplResolve', [t])) || t; } catch (e) { t = null; }
    if (live.get(b) !== c || !t || !b.isConnected) return;
    try { c.tp = window.createTpl(c.th, { loop: true, animate: true, seed: 1 }); c.tp.apply(t); } catch (e) { /* mẫu lỗi: để ô trống */ }
  }
  const io = new IntersectionObserver(es => { for (const e of es) { if (e.isIntersecting) start(e.target); else stop(e.target); } }, { root: box });
  btns.forEach((b, i) => {
    const t = order[i]; if (!t) return;
    const th = document.createElement('span'); th.className = 'tplth'; th.setAttribute('aria-hidden', 'true');
    const nm = document.createElement('span'); nm.textContent = b.textContent;
    b.textContent = ''; b.dataset.tpl = t.id; b.append(th, nm); io.observe(b);
  });
  // U21.3: bản Free — gắn nhãn PRO (kiểu của licbadge.js) lên mẫu ngoài danh sách dùng được, trước khi người dùng bấm.
  Promise.resolve().then(() => bridge.call('licenseBadge', [])).then(r => {
    if (!r || !r.locked || !Array.isArray(r.freeTemplates)) return;
    for (const b of btns) if (b.dataset.tpl && !r.freeTemplates.includes(b.dataset.tpl)) b.setAttribute('data-pro', '');
  }).catch(() => {});
  const mo = new MutationObserver(() => { if (box.isConnected) return; io.disconnect(); mo.disconnect(); [...live.keys()].forEach(stop); });
  mo.observe(document.getElementById('modal'), { childList: true });
};
(function () {
  const st = document.createElement('style');
  st.textContent = '.dlist.tplpick{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:6px;align-content:start}.dlist.tplpick>.tg{grid-column:1/-1}'
    + '.dlist.tplpick>button{display:flex;flex-direction:column;align-items:stretch;gap:3px;min-width:0}.dlist.tplpick .tplth{display:block;position:relative;aspect-ratio:16/9;overflow:hidden;background:#000;pointer-events:none}';
  document.head.appendChild(st);
})();
