'use strict';
// S1.4: tooltip chuẩn cho FULL/SMIX, thay hộp title của hệ điều hành. KARAOKE giữ nguyên (R15).
// Trong lúc rê chuột/focus: cất title sang biến tạm để hộp mặc định không hiện, rời ra thì trả lại.
(function () {
  const DELAY = 400, ID = 'sTip';
  let tip = null, host = null, text = '', addedLabel = false, timer = 0;
  const on = () => document.body.matches('.m-full, .m-kmix');
  function close() { // tắt hộp, chưa trả title (con trỏ vẫn còn trên nút)
    clearTimeout(timer);
    if (tip) { tip.remove(); tip = null; if (host) host.removeAttribute('aria-describedby'); }
  }
  function release() {
    close();
    if (!host) return;
    if (!host.hasAttribute('title')) host.setAttribute('title', text); // code khác đã đặt title mới thì giữ cái mới
    if (addedLabel) host.removeAttribute('aria-label');
    host = null;
  }
  function show() {
    if (!host || !host.isConnected || !on() || host.getAttribute('aria-expanded') === 'true') return;
    if (host.hasAttribute('title')) { text = host.getAttribute('title'); host.removeAttribute('title'); }
    if (!text) return;
    tip = document.createElement('div'); tip.id = ID; tip.className = 's-tip'; tip.setAttribute('role', 'tooltip'); tip.textContent = text;
    (host.closest('dialog[open]') || document.body).appendChild(tip);
    if (!host.hasAttribute('aria-describedby')) host.setAttribute('aria-describedby', ID);
    const r = host.getBoundingClientRect(), t = tip.getBoundingClientRect();
    tip.style.left = Math.max(8, Math.min(r.left + (r.width - t.width) / 2, innerWidth - t.width - 8)) + 'px';
    tip.style.top = (r.bottom + 8 + t.height <= innerHeight ? r.bottom + 8 : Math.max(8, r.top - t.height - 8)) + 'px';
  }
  function enter(el) {
    if (el === host) return;
    release();
    if (!el || !on() || !el.getAttribute('title')) return;
    host = el; text = el.getAttribute('title'); el.removeAttribute('title');
    addedLabel = !el.hasAttribute('aria-label') && !/[\p{L}\p{N}]/u.test(el.textContent);
    if (addedLabel) el.setAttribute('aria-label', text);
    timer = setTimeout(show, DELAY);
  }
  const find = node => {
    if (!(node instanceof Element)) return null;
    if (host && host.contains(node) && !node.closest('[title]:not(body):not(html)')) return host;
    return node.closest('[title]:not(body):not(html)');
  };
  document.addEventListener('pointerover', e => enter(find(e.target)));
  document.addEventListener('pointerout', e => { if (!e.relatedTarget) release(); });
  document.addEventListener('focusin', e => { if (e.target.matches(':focus-visible')) enter(find(e.target)); });
  document.addEventListener('focusout', release);
  document.addEventListener('pointerdown', close, true);
  document.addEventListener('keydown', e => { if (e.key === 'Escape') close(); }, true);
  document.addEventListener('scroll', close, true);
  window.addEventListener('blur', release);
})();
