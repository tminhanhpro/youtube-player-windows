'use strict';
// S9.4 — ma trận SMIX nhúng ở hàng dưới khung Console. iframe luôn có sẵn trong DOM, chỉ nạp kmix.html khi đang ở SMIX.
(() => {
  const f = document.getElementById('smixDock');
  if (!f || !window.ytp) return;
  let on = false;
  const sync = () => {
    const c = document.body.classList, want = c.contains('console') && c.contains('m-kmix');
    if (want === on) return;
    on = want;
    f.hidden = !on;
    f.src = on ? 'kmix.html' : 'about:blank';
    Promise.resolve(window.ytp.call('kmixDockSet', [on])).catch(() => {});
  };
  new MutationObserver(sync).observe(document.body, { attributes: true, attributeFilter: ['class'] });
  sync();
})();
