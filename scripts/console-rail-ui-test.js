'use strict';
// S3.4 — thu gọn cột trái thành rail rồi mở lại: Preview/Program giãn ra, trạng thái còn nguyên sau khi nạp lại.
const fs = require('fs'), path = require('path'), assert = require('assert');
const { chromium } = require('playwright');
(async () => {
  const s = fs.readFileSync(path.join(__dirname, 'master-pop-ui-test.js'), 'utf8');
  const init = s.slice(s.indexOf('addInitScript(') + 14, s.indexOf('\n  });\n  await page.goto') + 4).replace("return 'KARAOKE'", "return 'FULL'");
  const b = await chromium.launch(), p = await b.newPage({ viewport: { width: 1920, height: 1080 } }), errors = [];
  p.on('pageerror', e => errors.push(String(e)));
  await p.addInitScript(eval('(' + init + ')'));
  const load = async () => { await p.waitForTimeout(700); await p.evaluate(() => window.__push()); await p.waitForTimeout(400); };
  const rail = () => p.evaluate(() => document.body.classList.contains('rail'));
  const width = async () => (await p.locator('#ledPrev').boundingBox()).width;
  await p.goto('file://' + path.join(__dirname, '..', 'renderer', 'dashboard.html')); await load();
  assert.strictEqual(await rail(), false);
  const w0 = await width();
  await p.click('#cardFold'); await p.waitForTimeout(300);
  assert.strictEqual(await rail(), true);
  assert.ok(await width() > w0 + 100, 'khung Preview/Program phải rộng thêm');
  await p.reload(); await load();
  assert.strictEqual(await rail(), true, 'nhớ trạng thái thu gọn');
  await p.click('#cardRail'); await p.waitForTimeout(300);
  assert.strictEqual(await rail(), false);
  assert.ok(Math.abs(await width() - w0) < 2);
  assert.deepStrictEqual(errors, []);
  await b.close(); console.log('console-rail-ui-test OK');
})().catch(e => { console.error(e); process.exit(1); });
