'use strict';
// S9.2h — nút Hot ở KARAOKE bố cục mới; Cổ điển vẫn ẩn (main giả).
const path = require('path'), assert = require('assert');
const { chromium } = require('playwright');
(async () => {
  const b = await chromium.launch(), p = await b.newPage({ viewport: { width: 1920, height: 1080 } }), errors = [];
  p.on('pageerror', e => errors.push(String(e)));
  await p.addInitScript(() => { window.ytp = { on: () => () => {}, send: () => {}, call: async m => m === 'initial' ? { cats: [{ id: 'c1', name: 'Nhạc trẻ', q: 'nhac tre' }, { id: 'c2', name: 'Bolero', q: 'bolero' }], favs: [], search: { results: [] } } : null }; });
  await p.goto('file://' + path.join(__dirname, '..', 'renderer', 'dashboard.html'));
  await p.waitForTimeout(600);
  await p.evaluate(() => { document.body.classList.remove('m-full', 'm-kmix'); document.body.classList.add('m-karaoke'); });
  await p.waitForTimeout(200);
  assert.ok(await p.isHidden('#hotBtn'), 'Cổ điển không có Hot');
  await p.click('#modeBtn'); await p.click('#karNewBtn'); await p.click('#modeBtn'); await p.waitForTimeout(200);
  assert.ok(await p.isVisible('#hotBtn'), 'bố cục mới có Hot');
  await p.click('#hotBtn'); await p.waitForTimeout(200);
  assert.ok(await p.isVisible('#s-pop-hot'), 'bảng Thể loại mở');
  assert.strictEqual(await p.locator('#s-pop-hot .hot-cat').count(), 2);
  assert.notStrictEqual(await p.evaluate(() => getComputedStyle(document.getElementById('s-pop-hot')).borderTopLeftRadius), '0px', 'bảng có kiểu');
  await p.screenshot({ path: '/tmp/hot.png' });
  await p.keyboard.press('Escape');
  await p.click('#modeBtn'); await p.click('#karNewBtn'); await p.click('#modeBtn'); await p.waitForTimeout(200);
  assert.ok(await p.isHidden('#hotBtn'), 'tắt bố cục mới thì ẩn Hot');
  assert.deepStrictEqual(errors, []);
  await b.close(); console.log('karnew-hot-ui-test OK');
})().catch(e => { console.error(e.message); process.exit(1); });
