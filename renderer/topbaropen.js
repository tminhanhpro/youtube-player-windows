'use strict';
/**
 * UX.11e — MỞ MENU Ở THANH TRÊN BẰNG DI CHUỘT / CHUỘT PHẢI (chỉ FULL/SMIX).
 * Quyết định nằm ở topbar.js (thuần, đã test: `action`); file này chỉ nghe sự kiện rồi BẤM HỘ nút gốc (`btn.click()`), nên đúng một đường mở/đóng — không viết lại menu nào.
 *   - 5 menu: CHUẨN BỊ ▾ · LED ▾ · Chế độ · Danh Mục · «… Thêm» (topbar.MENUS). Bấm trái LUÔN dùng được như cũ; «di chuột»/«chuột phải» chỉ là THÊM một cách mở.
 *   - di chuột: vào nút ~250 ms thì mở, rời cả nút lẫn khung menu ~400 ms thì đóng (lướt qua nhanh không nháy). Mở menu này thì đóng menu kia đang mở (không chồng nhau).
 *     Bấm trái ngay sau khi menu vừa tự mở (dưới ~0,8 giây) không đóng menu lại — người dùng định «mở». Không mở khi đang gõ chữ (ô nhập có focus) hay đang giữ nút chuột; không tự đóng khi ô nhập BÊN TRONG menu đang có focus (ô số của T-Bar, ô tên thể loại mới…).
 *   - chuột phải: mở/đóng menu; Shift+chuột phải vẫn ra menu «Ghim ra ngoài» của UX.9 (chuột phải thường trên 5 nút này thuộc về việc mở menu).
 *   - KARAOKE: không gắn gì, không chặn gì (R15) — kể cả chuột phải.
 */
(function () {
  const T = window.ytpTopbar, C = window.ytpCommands;
  if (!T || !Array.isArray(T.MENUS)) return;
  const bridge = window.ytp, byId = id => document.getElementById(id);
  const SWALLOW_MS = 800;                       // bấm trái ngay sau khi menu vừa tự mở vì di chuột = người dùng định «mở», không phải «đóng»
  let state = T.defaults(), timers = new Map(), hoverOpened = new Map();
  const mode = () => (C && typeof C.curMode === 'function' ? C.curMode(document) : 'KARAOKE');
  const isOpen = m => { const b = byId(m.btn); return !!b && b.getAttribute('aria-expanded') === 'true'; };
  const shown = e => !!e && e.getClientRects().length > 0 && !e.disabled;
  const typing = () => { const a = document.activeElement; return !!a && (a.tagName === 'TEXTAREA' || a.tagName === 'SELECT' || (a.tagName === 'INPUT' && !['button', 'checkbox', 'radio', 'range'].includes(a.type)) || a.isContentEditable === true); };
  const clear = id => { const t = timers.get(id); if (t) { clearTimeout(t); timers.delete(id); } };
  const hovering = m => { const b = byId(m.btn), p = byId(m.pop); return !!((b && b.matches(':hover')) || (p && !p.hidden && p.matches(':hover'))); };

  function closeOthers(except) { for (const o of T.MENUS) if (o.id !== except.id && isOpen(o)) { const b = byId(o.btn); if (b) b.click(); } }
  function doOpen(m) {
    const b = byId(m.btn); if (!b || !shown(b) || isOpen(m)) return;
    closeOthers(m); b.click();
    if (T.triggers(state, mode()).hover) hoverOpened.set(m.id, Date.now());
  }
  function doClose(m) { const b = byId(m.btn); if (b && isOpen(m)) b.click(); }

  function onEnter(m) {
    clear(m.id + ':c');
    if (T.action(state, mode(), 'enter', isOpen(m)) !== 'open') return;
    clear(m.id + ':o');
    timers.set(m.id + ':o', setTimeout(() => {
      timers.delete(m.id + ':o');
      if (T.action(state, mode(), 'enter', isOpen(m)) !== 'open' || !hovering(m) || typing()) return;
      doOpen(m);
    }, T.HOVER_OPEN_MS));
  }
  function onLeave(m) {
    clear(m.id + ':o');
    if (T.action(state, mode(), 'leave', isOpen(m)) !== 'close') return;
    clear(m.id + ':c');
    timers.set(m.id + ':c', setTimeout(() => {
      timers.delete(m.id + ':c');
      if (T.action(state, mode(), 'leave', isOpen(m)) !== 'close' || hovering(m)) return;
      const p = byId(m.pop), a = document.activeElement;
      if (p && a && p.contains(a) && (a.tagName === 'INPUT' || a.tagName === 'TEXTAREA' || a.tagName === 'SELECT')) return;   // đang nhập trong menu: để yên
      doClose(m);
    }, T.HOVER_CLOSE_MS));
  }

  for (const m of T.MENUS) {
    const b = byId(m.btn), p = byId(m.pop); if (!b) continue;
    b.addEventListener('click', e => {        // chỉ chặn cú bấm THẬT của người dùng (isTrusted); bấm hộ của chính file này là cú bấm giả nên đi qua
      const t = hoverOpened.get(m.id); hoverOpened.delete(m.id);
      if (e.isTrusted && t && Date.now() - t < SWALLOW_MS && isOpen(m) && T.triggers(state, mode()).hover) { e.stopImmediatePropagation(); e.preventDefault(); }
    }, true);
    b.addEventListener('mouseenter', e => { if (e.buttons) return; onEnter(m); });
    b.addEventListener('mouseleave', () => onLeave(m));
    if (p) { p.addEventListener('mouseenter', () => clear(m.id + ':c')); p.addEventListener('mouseleave', () => onLeave(m)); }
    b.addEventListener('contextmenu', e => {
      if (e.shiftKey) return;                                                      // Shift+chuột phải: menu «Ghim ra ngoài» như cũ
      const a = T.action(state, mode(), 'context', isOpen(m)); if (a === 'none') return;
      e.preventDefault();                                                          // chạy TRƯỚC bộ nghe ở document (UX.9) nên menu ghim không hiện
      if (a === 'open') doOpen(m); else doClose(m);
    });
  }

  // đổi chế độ / đổi kiểu mở: huỷ mọi hẹn giờ đang chờ
  const reset = () => { for (const t of timers.values()) clearTimeout(t); timers.clear(); hoverOpened.clear(); };
  new MutationObserver(reset).observe(document.body, { attributes: true, attributeFilter: ['class'] });
  if (bridge && typeof bridge.call === 'function') {
    bridge.call('getUiTopbar').then(v => { state = T.normalize(v); }).catch(() => {});
    if (typeof bridge.on === 'function') bridge.on('ui-topbar', v => { state = T.normalize(v); reset(); });
  }
  window.ytpTopbarOpen = { state: () => T.normalize(state), pending: () => timers.size };
})();
