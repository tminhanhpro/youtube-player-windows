'use strict';
// S1.6: popover chuẩn (SUI.popover) thả xuống dưới nút. Mỗi lúc chỉ mở một cái.
// «Mở menu»: 'hover' = di chuột vào, 'context' = chuột phải; lưu riêng theo id. Bấm chuột trái / bàn phím luôn mở
// được (màn cảm ứng), trừ khi clickOpens:false vì nút đã có lệnh riêng.
(function () {
  const OPEN_DELAY = 150, CLOSE_DELAY = 350, KEY = 'sled.pop.';
  const el = (tag, cls, props) => Object.assign(document.createElement(tag), { className: cls }, props);
  const load = id => { try { return localStorage.getItem(KEY + id) === 'context' ? 'context' : 'hover'; } catch (_) { return 'hover'; } };
  const save = (id, v) => { try { localStorage.setItem(KEY + id, v); } catch (_) { /* không lưu được thì chỉ giữ trong phiên */ } };
  let cur = null; // popover đang mở

  function popover(button, { id, title, content, clickOpens = true, onOpen } = {}) {
    const box = el('div', 's-pop', { id: 's-pop-' + id });
    box.setAttribute('role', 'dialog'); box.setAttribute('aria-label', title);
    const foot = el('div', 's-pop-foot'); foot.setAttribute('role', 'radiogroup'); foot.append(el('span', '', { textContent: 'Mở menu:' }));
    let mode = load(id), pinned = false, openT = 0, closeT = 0;
    for (const [value, text] of [['hover', 'Di chuột vào'], ['context', 'Chuột phải']]) {
      const l = el('label', 's-check'), r = el('input', '', { type: 'radio', name: 's-pop-' + id, value, checked: mode === value });
      r.addEventListener('change', () => { mode = value; pinned = true; save(id, value); });
      l.append(r, text); foot.append(l);
    }
    box.append(el('div', 's-pop-title', { textContent: title }), content || '', foot);
    button.setAttribute('aria-haspopup', 'dialog'); button.setAttribute('aria-expanded', 'false');
    const stop = () => { clearTimeout(openT); clearTimeout(closeT); };
    const api = { el: box, open, close, get isOpen() { return cur === api; }, button };
    function place() {
      const r = button.getBoundingClientRect();
      box.style.top = (r.bottom + 6) + 'px';
      box.style.left = Math.max(8, Math.min(r.left, innerWidth - box.offsetWidth - 8)) + 'px';
      box.style.maxHeight = Math.max(160, innerHeight - r.bottom - 14) + 'px';
    }
    function open(pin) {
      stop();
      if (cur === api) { pinned = pinned || pin; return; }
      if (cur) cur.close();
      cur = api; pinned = !!pin;
      document.body.appendChild(box); button.setAttribute('aria-expanded', 'true'); place();
      if (onOpen) onOpen();
    }
    function close() {
      stop();
      if (cur !== api) return;
      cur = null; pinned = false;
      if (box.contains(document.activeElement)) button.focus();
      box.remove(); button.setAttribute('aria-expanded', 'false');
    }
    // Mở bằng rê chuột thì rời ra tự đóng; đã bấm vào (ghim) hoặc đang gõ trong hộp thì giữ.
    const leave = () => { stop(); if (cur === api && !pinned) closeT = setTimeout(() => { if (!box.contains(document.activeElement)) close(); }, CLOSE_DELAY); };
    button.addEventListener('pointerenter', e => {
      stop(); if (mode !== 'hover' || e.pointerType === 'touch') return;
      if (cur) open(false); else openT = setTimeout(() => open(false), OPEN_DELAY);
    });
    button.addEventListener('pointerleave', leave);
    box.addEventListener('pointerenter', stop); box.addEventListener('pointerleave', leave);
    box.addEventListener('pointerdown', () => { pinned = true; });
    button.addEventListener('contextmenu', e => { if (mode !== 'context') return; e.preventDefault(); if (cur === api) close(); else open(true); });
    // Đang mở do rê chuột thì bấm = ghim lại; đã ghim thì bấm = đóng.
    if (clickOpens) button.addEventListener('click', () => { if (cur === api && pinned) close(); else open(true); });
    return api;
  }
  document.addEventListener('pointerdown', e => { if (cur && !cur.el.contains(e.target) && !cur.button.contains(e.target)) cur.close(); }, true);
  document.addEventListener('keydown', e => { if (e.key === 'Escape' && cur) { e.preventDefault(); e.stopPropagation(); cur.close(); } }, true);
  window.addEventListener('resize', () => { if (cur) cur.close(); });
  window.SUI = Object.assign(window.SUI || {}, { popover });
})();
