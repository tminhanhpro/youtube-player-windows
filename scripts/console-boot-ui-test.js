'use strict';
// S3.1b — mở app ở FULL với trạng thái Bàn LED đã lưu là «đóng» (kể cả trả lời chậm) vẫn phải ra khung Console.
const path = require('path'), assert = require('assert');
const { chromium } = require('playwright');
(async () => {
  const b = await chromium.launch();
  for (const delay of [0, 50, 400]) {
    const p = await b.newPage({ viewport: { width: 1920, height: 1080 } }), errors = [];
    p.on('pageerror', e => errors.push(String(e)));
    await p.addInitScript(delay => { window.ytp = { on: () => () => {}, send: () => {}, call: async m => {
      if (m === 'initial') return { cats: [], favs: [], search: { results: [] } };
      if (m === 'getMode') return 'FULL';
      if (m === 'getLedDrawer') { await new Promise(r => setTimeout(r, delay)); return false; }
      return null;
    } }; }, delay);
    await p.goto('file://' + path.join(__dirname, '..', 'renderer', 'dashboard.html'));
    await p.waitForTimeout(1200);
    assert.ok(await p.evaluate(() => document.body.classList.contains('console') && !document.getElementById('ledPanel').hidden), 'trễ ' + delay + ' ms: không ra Console');
    assert.deepStrictEqual(errors, []);
    await p.close();
  }
  await b.close(); console.log('console-boot-ui-test OK');
})().catch(e => { console.error(e.message); process.exit(1); });
