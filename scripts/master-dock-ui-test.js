'use strict';
// S3.9 — Master thường trực: dock ở khung Console, không đóng được bằng Esc/bấm ngoài, rời Console thì ẩn lại.
const fs = require('fs'), path = require('path'), assert = require('assert');
const { chromium } = require('playwright');
(async () => {
  const stub = fs.readFileSync(path.join(__dirname, 'master-pop-ui-test.js'), 'utf8');
  const init = stub.slice(stub.indexOf('addInitScript(') + 14, stub.indexOf('\n  });\n  await page.goto') + 4);
  const browser = await chromium.launch(), page = await browser.newPage({ viewport: { width: 1920, height: 1080 } }), errors = [];
  page.on('pageerror', e => errors.push(String(e)));
  await page.addInitScript(eval('(' + init + ')'));
  await page.goto('file://' + path.join(__dirname, '..', 'renderer', 'dashboard.html'));
  await page.waitForTimeout(600);
  await page.evaluate(() => { window.__push(); dockMaster(true); });
  await page.keyboard.press('Escape'); await page.mouse.click(5, 500); await page.keyboard.press('v');
  const st = () => page.evaluate(() => { const p = document.getElementById('masterPop'); return [p.hidden, p.parentElement.id]; });
  assert.deepStrictEqual(await st(), [false, 'dash']);
  await page.click('#mpQuick [data-v="50"]');
  assert.strictEqual(await page.evaluate(() => window.__vol), 50);
  await page.evaluate(() => dockMaster(false));
  assert.strictEqual((await st())[0], true);
  assert.deepStrictEqual(errors, []);
  await browser.close();
  console.log('master-dock-ui-test OK');
})().catch(e => { console.error(e); process.exit(1); });
