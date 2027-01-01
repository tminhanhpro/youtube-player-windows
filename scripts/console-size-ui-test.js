'use strict';
// S3.11 — 5 cỡ màn hình: không cuộn trang, hình Program 16:9, tới hàng âm lượng thấy đủ không cần cuộn.
const fs = require('fs'), path = require('path'), assert = require('assert');
const { chromium } = require('playwright');
(async () => {
  const s = fs.readFileSync(path.join(__dirname, 'master-pop-ui-test.js'), 'utf8');
  const init = s.slice(s.indexOf('addInitScript(') + 14, s.indexOf('\n  });\n  await page.goto') + 4).replace("return 'KARAOKE'", "return 'FULL'");
  const b = await chromium.launch(), bad = [];
  for (const [w, h] of [[1920, 1080], [1600, 900], [1366, 768], [1280, 720], [2560, 1440]]) {
    const p = await b.newPage({ viewport: { width: w, height: h } });
    await p.addInitScript(eval('(' + init + ')'));
    await p.goto('file://' + path.join(__dirname, '..', 'renderer', 'dashboard.html'));
    await p.waitForTimeout(700); await p.evaluate(() => window.__push()); await p.waitForTimeout(400);
    const m = await p.evaluate(() => {
      const q = s => document.querySelector(s).getBoundingClientRect();
      const slot = q('#slot');
      return { page: document.getElementById('dash').scrollHeight, ratio: slot.width / slot.height, over: q('.right .volrow').bottom - q('.right').bottom };
    });
    if (m.page > h || Math.abs(m.ratio - 16 / 9) > 0.05 || m.over > 1) bad.push([w, h, m]);
    if (w === 1366) await p.screenshot({ path: '/tmp/s.png' });
    await p.close();
  }
  await b.close();
  assert.deepStrictEqual(bad, []);
  console.log('console-size-ui-test OK');
})().catch(e => { console.error(e); process.exit(1); });
