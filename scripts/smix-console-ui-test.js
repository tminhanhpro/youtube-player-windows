'use strict';
// S9.3 — SMIX: hàng trên thấp, Preview | chuyển cảnh | Program, rail trái thu gọn mặc định và nhớ riêng.
const fs = require('fs'), path = require('path'), assert = require('assert');
const { chromium } = require('playwright');
(async () => {
  const s = fs.readFileSync(path.join(__dirname, 'master-pop-ui-test.js'), 'utf8');
  const init = s.slice(s.indexOf('addInitScript(') + 14, s.indexOf('\n  });\n  await page.goto') + 4).replace("return 'KARAOKE'", "return 'SMIX'");
  const b = await chromium.launch();
  for (const [w, h] of [[1919, 981], [1366, 768]]) {
    const p = await b.newPage({ viewport: { width: w, height: h } });
    await p.addInitScript(eval('(' + init + ')'));
    await p.goto('file://' + path.join(__dirname, '..', 'renderer', 'dashboard.html'));
    await p.waitForTimeout(700); await p.evaluate(() => window.__push()); await p.waitForTimeout(400);
    const look = () => p.evaluate(() => {
      const q = s => document.querySelector(s).getBoundingClientRect();
      return { cls: document.body.className, rail: q('#cardSearch'), prev: q('#ledPrev'), trans: q('#transCol'), right: q('.right'), page: document.getElementById('dash').scrollHeight };
    });
    const m = await look();
    console.log(w, h, JSON.stringify(m));
    assert(/m-kmix/.test(m.cls) && /console/.test(m.cls) && /rail/.test(m.cls));
    assert(m.rail.width <= 50 && m.prev.width > 0 && m.prev.right <= m.trans.left && m.trans.right <= m.right.left);
    assert(m.right.height <= 375 && m.page <= h);
    await p.screenshot({ path: '/tmp/smix' + w + '.png' });
    await p.click('#cardRail');
    assert((await look()).rail.width > 200);
    await p.close();
  }
  await b.close();
  console.log('smix-console-ui-test OK');
})().catch(e => { console.error(e); process.exit(1); });
