'use strict';
// S9.4 — kmix.html chạy trong iframe của dashboard: iframe không có preload nên mượn cầu nối của trang cha (cùng nguồn).
(() => {
  if (window === window.parent || window.ytp) return;
  const p = window.parent.ytp;
  if (!p) return;
  document.documentElement.classList.add('embed');
  const offs = [];
  window.ytp = { call: (m, a) => p.call(m, a), send: (c, d) => p.send(c, d), pathFor: f => p.pathFor(f), on: (c, cb) => { const off = p.on(c, cb); offs.push(off); return off; } };
  addEventListener('pagehide', () => offs.splice(0).forEach(off => typeof off === 'function' && off()));
})();
