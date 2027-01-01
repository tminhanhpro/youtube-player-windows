'use strict';
// S10.1: điều khiển Map LED nằm theo tab; test gọi file này để tự mở đúng tab trước khi thao tác.
const pw = require('playwright');
function wrap(page) {
  const prep = s => typeof s !== 'string' ? null : page.evaluate(q => { let t; try { t = document.querySelector(q); } catch (e) { return; } const p = t && t.closest('#side [role=tabpanel]'); if (p && p.hidden) document.getElementById('tab-' + p.id.slice(5)).click(); }, s).catch(() => {});
  for (const m of ['click', 'fill', 'focus', 'check', 'selectOption', 'hover', 'press', 'isVisible']) { const f = page[m]; page[m] = async (s, ...a) => { await prep(s); return f.call(page, s, ...a); }; }
  const l = page.locator; page.locator = (s, o) => { const loc = l.call(page, s, o); for (const m of ['click', 'fill', 'selectOption', 'press', 'focus', 'hover']) { const f = loc[m]; loc[m] = async (...a) => { await prep(s); return f.apply(loc, a); }; } return loc; };
  return page;
}
const launch = pw.chromium.launch.bind(pw.chromium);
pw.chromium.launch = async (...a) => { const b = await launch(...a), np = b.newPage.bind(b); b.newPage = async (...x) => wrap(await np(...x)); return b; };
