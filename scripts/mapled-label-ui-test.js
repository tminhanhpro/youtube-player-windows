'use strict';
// M2 — nhãn tên các vùng trên canvas Map LED không đè lên nhau.
const path = require('path'), assert = require('assert');
const { chromium } = require('playwright');
(async () => {
  const b = await chromium.launch(), p = await b.newPage({ viewport: { width: 1366, height: 768 } });
  await p.addInitScript(() => { window.ytp = { on: () => () => {}, send: () => {}, call: () => Promise.resolve(null) }; });
  await p.goto('file://' + path.join(__dirname, '..', 'renderer', 'mapled.html')); await p.waitForTimeout(400);
  const overlaps = () => p.evaluate(() => {
    const r = [...document.querySelectorAll('#cvs .zn .lb')].map(e => e.getBoundingClientRect());
    return r.flatMap((a, i) => r.slice(i + 1).filter(c => a.left < c.right && a.right > c.left && a.top < c.bottom && a.bottom > c.top)).length;
  });
  await p.click('#zAdd'); assert.equal(await overlaps(), 0, '2 vùng');
  assert.equal(await p.evaluate(() => { const a = document.querySelector('#cvs .zn .lb').getBoundingClientRect(); return [...document.querySelectorAll('#cvs .hd')].filter(h => { const c = h.getBoundingClientRect(); return a.left < c.right && a.right > c.left && a.top < c.bottom && a.bottom > c.top; }).length; }), 0, 'chấm kéo không che nhãn');
  await p.screenshot({ path: '/tmp/label.png' });
  await p.click('#zAdd'); await p.click('#zAdd'); assert.equal(await overlaps(), 0, '4 vùng');
  await p.click('#vIn'); assert.equal(await overlaps(), 0, 'sau khi phóng to');
  await b.close(); console.log('mapled-label-ui-test: OK');
})().catch(e => { console.error(e); process.exit(1); });
