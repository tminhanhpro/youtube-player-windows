'use strict';
// S11.7l (Chromium thật, main giả) — menu của cột chuyển cảnh ở khung Console không bị cột hẹp cắt: mọi mục bấm được. Chạy: node scripts/console-menu-ui-test.js
const assert = require('assert');
const { chromium, open } = require('./_layout-ui-helper');
(async () => {
  const browser = await chromium.launch(), errors = [];
  for (const [width, height] of [[1920, 1080], [1366, 768]]) {
    const page = await open(browser, 'FULL', null, { width, height }, errors);
    for (const [btn, menu] of [['#ledFadeMore', '#ledMenu'], ['#ledTbSlot', '#ledTbMenu'], ['#ledSys', '#ledSysMenu'], ['#ledGear', '#ledOpts']]) {
      await page.click(btn); await page.waitForTimeout(150);
      const r = await page.evaluate(sel => { const m = document.querySelector(sel), all = [...m.querySelectorAll('button,input')].filter(e => e.getClientRects().length);
        const hidden = all.filter(e => { e.scrollIntoView({ block: 'nearest' }); const q = e.getBoundingClientRect(), h = document.elementFromPoint(q.left + q.width / 2, q.top + q.height / 2); return !(h && (h === e || e.contains(h))); });
        return { n: all.length, hidden: hidden.length }; }, menu);
      assert.ok(r.n > 0 && r.hidden === 0, width + ' ' + menu + ': ' + r.hidden + '/' + r.n + ' mục không bấm được');
      assert.ok(await page.evaluate(sel => document.querySelector(sel).getBoundingClientRect().right <= document.querySelector('#transCol').getBoundingClientRect().left + 1, menu), width + ' ' + menu + ': không che cột chuyển cảnh');
      await page.keyboard.press('Escape'); await page.waitForTimeout(100);
    }
    await page.close();
  }
  await browser.close();
  assert.deepEqual(errors, [], errors.join(' | '));
  console.log('console-menu-ui-test: OK');
})().catch(e => { console.error(e.message || e); process.exit(1); });
