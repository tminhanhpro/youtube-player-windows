'use strict';
// S4.2 — hàng tab: số clip cạnh tên, chuột phải mở menu tab (main giả).
const fs = require('fs'), path = require('path'), assert = require('assert');
const { chromium } = require('playwright');
(async () => {
  const s = fs.readFileSync(path.join(__dirname, 'master-pop-ui-test.js'), 'utf8');
  const init = s.slice(s.indexOf('addInitScript(') + 14, s.indexOf('\n  });\n  await page.goto') + 4).replace("return 'KARAOKE'", "return 'FULL'")
    .replace("if (m === 'initial')", "if (m === 'clipsList') return { tabs: [{ id: 't1', name: 'Tab 1', color: '#e53935', slots: new Array(16).fill(null), count: 3, missingCount: 0 }], max: { tabs: 8, slots: 16 } };\n        if (m === 'initial')");
  const b = await chromium.launch(), p = await b.newPage({ viewport: { width: 1920, height: 1080 } });
  await p.addInitScript(eval('(' + init + ')'));
  await p.goto('file://' + path.join(__dirname, '..', 'renderer', 'dashboard.html'));
  await p.waitForTimeout(700); await p.evaluate(() => window.__push()); await p.waitForTimeout(400);
  assert.strictEqual(await p.textContent('#clipTabs .tnum'), '3');
  assert.ok(await p.isVisible('#clipTabs .tnum'));
  await p.click('#clipTabs .cliptab', { button: 'right' });
  assert.ok(await p.isVisible('#clipTabMenu'));
  await p.screenshot({ path: '/tmp/s.png' });
  await b.close();
  console.log('clip-tabs-ui-test OK');
})().catch(e => { console.error(e); process.exit(1); });
