'use strict';
// U12.4b.d — rê chuột (hoặc đưa tiêu điểm) vào một mẫu trong thư viện: ô xem trước CHẠY THẬT. Chỉ một ô một lúc (trần plan là 6).
// Chung phạm vi với tpl-editor.js. Chỉ đọc (tplGet / tplResolve), không đụng mẫu đang soạn.
(function () {
  const list = $('list'); if (!list) return;
  let cur = null;
  function stop() {
    if (!cur) return; const c = cur; cur = null; clearTimeout(c.timer);
    if (c.tp) { try { c.tp.destroy(); } catch (e) { /* bỏ qua */ } }
    if (c.box) c.box.remove();
  }
  async function show(c) {
    let t = null;
    try { t = await bridge.call('tplGet', [c.id]); if (t) t = (await bridge.call('tplResolve', [t])) || t; } catch (e) { /* giữ bản đã có */ }
    if (cur !== c || !t || !c.item.isConnected) return;
    const r = c.item.getBoundingClientRect(), w = 320, h = 180;
    const box = document.createElement('div'); box.id = 'tplHover'; box.setAttribute('aria-hidden', 'true');
    box.style.cssText = 'position:fixed;z-index:20;pointer-events:none;overflow:hidden;background:#000;border:1px solid #888;border-radius:6px;box-shadow:0 8px 24px rgba(0,0,0,.6);'
      + 'width:' + w + 'px;height:' + h + 'px;left:' + Math.max(0, Math.min(r.right + 8, innerWidth - w - 8)) + 'px;top:' + Math.max(8, Math.min(r.top, innerHeight - h - 8)) + 'px';
    document.body.appendChild(box); c.box = box;
    c.tp = window.createTpl(box, { loop: true, animate: true, seed: 1 });
    c.tp.apply(t);
  }
  function start(e) {
    const item = e.target.closest && e.target.closest('.item[data-id]');
    if (!item || (cur && cur.item === item)) return;
    stop();
    const c = cur = { item, id: item.dataset.id, timer: null, tp: null, box: null };
    c.timer = setTimeout(() => show(c), 250);   // lướt chuột qua nhanh thì không vẽ
  }
  function leave(e) { if (cur && !cur.item.contains(e.relatedTarget)) stop(); }
  list.addEventListener('mouseover', start); list.addEventListener('focusin', start);
  list.addEventListener('mouseout', leave); list.addEventListener('focusout', leave);
  list.addEventListener('pointerdown', stop); document.addEventListener('scroll', stop, true);
  window.addEventListener('keydown', e => { if (e.key === 'Escape') stop(); }); window.addEventListener('blur', stop);
  new MutationObserver(() => { if (cur && !cur.item.isConnected) stop(); }).observe(list, { childList: true });
})();
