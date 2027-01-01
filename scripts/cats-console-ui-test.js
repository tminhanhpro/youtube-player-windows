'use strict';
// S3.2b — menu «Danh Mục» ở FULL phải nằm trọn trong cửa sổ (main giả).
const path = require('path'), assert = require('assert');
const { chromium } = require('playwright');
(async () => {
  const b = await chromium.launch();
  for (const [width, height] of [[1920, 1080], [1600, 900], [1366, 768]]) {
    const p = await b.newPage({ viewport: { width, height } }), errors = [];
    p.on('pageerror', e => errors.push(String(e)));
    await p.addInitScript(() => { window.ytp = { on: () => () => {}, send: () => {}, call: async m => m === 'initial' ? { cats: Array.from({ length: 8 }, (_, i) => ({ id: 'c' + i, name: 'Thể loại ' + i, q: 'x' })), favs: [], search: { results: [] } } : m === 'getMode' ? 'FULL' : null }; });
    await p.goto('file://' + path.join(__dirname, '..', 'renderer', 'dashboard.html'));
    await p.waitForTimeout(800);
    await p.click('.catbtn'); await p.waitForTimeout(300);
    const r = await p.evaluate(() => { const q = document.querySelector('.catmenu').getBoundingClientRect(); return [q.left, q.top, q.right, q.bottom]; });
    assert.ok(r[0] >= 0 && r[1] >= 0 && r[2] <= width && r[3] <= height, width + 'x' + height + ': menu ngoài cửa sổ ' + r.map(Math.round));
    assert.deepStrictEqual(errors, []);
    await p.close();
  }
  await b.close(); console.log('cats-console-ui-test OK');
})().catch(e => { console.error(e.message); process.exit(1); });
