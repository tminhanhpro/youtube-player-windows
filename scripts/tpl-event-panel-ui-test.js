'use strict';
// S7.3 — khối «Thông tin lễ cưới» trong trình soạn: nạp, sửa thì lưu (main giả).
const path = require('path'), assert = require('assert');
const { chromium } = require('playwright');
(async () => {
  const b = await chromium.launch(), p = await b.newPage({ viewport: { width: 1366, height: 768 } });
  await p.addInitScript(() => {
    window.__saved = null;
    window.ytp = { on() {}, call: async (m, a) => {
      if (m === 'tplEventGet') return { event: { chuRe: 'Minh' } };
      if (m === 'tplEventSet') { window.__saved = a[0]; return { ok: true }; }
      return null;
    } };
  });
  await p.goto('file://' + path.join(__dirname, '..', 'renderer', 'tpl-editor.html'));
  await p.waitForTimeout(700);
  await p.click('#evbox summary');
  assert.strictEqual(await p.inputValue('#ev-chuRe'), 'Minh');
  await p.fill('#ev-coDau', 'Hà'); await p.locator('#ev-coDau').blur();
  await p.waitForTimeout(200);
  const saved = await p.evaluate(() => window.__saved);
  assert.strictEqual(saved.coDau, 'Hà'); assert.strictEqual(saved.chuRe, 'Minh');
  await p.screenshot({ path: '/tmp/ev.png' });
  await b.close(); console.log('tpl-event-panel-ui-test OK');
})().catch(e => { console.error(e); process.exit(1); });
