'use strict';
// S2.6: nhiều nút cũ nay nằm trong menu «Thêm». Test gọi file này để menu tự mở trước khi thao tác nút bên trong (và tự đóng khi thao tác chỗ khác).
const pw = require('playwright');
const ACTS = ['click', 'dblclick', 'hover', 'fill', 'focus', 'check', 'selectOption', 'isVisible', 'boundingBox', 'waitFor', 'press'];
async function prep(page, sel) {
  if (typeof sel !== 'string') return;
  await page.evaluate(s => {
    if (!window.ytpCmdBar) return;
    let t = null; try { t = document.querySelector(s); } catch (e) { return; }
    const box = document.getElementById('moreBox'), modal = document.getElementById('modal');
    if (!t || !box || (modal && !modal.hidden)) return;
    if (box.contains(t)) window.ytpCmdBar.open(); else if (!t.closest('#qrPop,.s-pop')) window.ytpCmdBar.close();
  }, sel).catch(() => {});
}
function wrapLocator(page, loc, sel) {
  for (const m of ACTS) { const f = loc[m]; if (typeof f === 'function') loc[m] = async (...a) => { await prep(page, sel); return f.apply(loc, a); }; }
  for (const m of ['first', 'last', 'nth']) { const f = loc[m]; loc[m] = (...a) => wrapLocator(page, f.apply(loc, a), sel); }
  return loc;
}
function wrapPage(page) {
  for (const m of ACTS) { const f = page[m]; if (typeof f === 'function') page[m] = async (s, ...a) => { await prep(page, s); return f.call(page, s, ...a); }; }
  const l = page.locator; page.locator = (s, o) => wrapLocator(page, l.call(page, s, o), s);
  return page;
}
const launch = pw.chromium.launch.bind(pw.chromium);
pw.chromium.launch = async (...a) => {
  const b = await launch(...a), np = b.newPage.bind(b), nc = b.newContext.bind(b);
  b.newPage = async (...x) => wrapPage(await np(...x));
  b.newContext = async (...x) => { const c = await nc(...x), p = c.newPage.bind(c); c.newPage = async () => wrapPage(await p()); return c; };
  return b;
};
