'use strict';
// T2.2: nút «Dừng tiếng»: ẩn ở KARAOKE; bấm nhanh không tác dụng; giữ 0,5 giây (chuột hoặc Enter) thì gọi đúng một lần.
require('./_them-menu');
const path = require('path'), assert = require('assert');
const { chromium } = require('playwright');
(async () => {
  const browser = await chromium.launch(), errors = [];
  for (const vp of [{ width: 1920, height: 1080 }, { width: 1366, height: 768 }]) {
    const page = await browser.newPage({ viewport: vp });
    page.on('pageerror', e => errors.push(String(e)));
    await page.addInitScript(() => {
      window.__calls = []; window.__mode = 'KARAOKE';
      window.ytp = { on: () => () => {}, send() {}, call: async (m, a) => {
        window.__calls.push(m);
        if (m === 'initial') return { cats: [], favs: [], search: { version: 1, query: '', source: 'tv', results: [], hasMore: false, page: 0, loading: false, error: null } };
        if (m === 'getMode') return window.__mode;
        if (m === 'setMode') { window.__mode = a[0]; return a[0]; }
        if (m === 'bannerInit') return { list: [], cur: null, colors: ['#ffffff'] };
        if (m === 'sfxList' || m === 'dlIds') return [];
        return null;
      } };
    });
    await page.goto('file://' + path.join(__dirname, '..', 'renderer', 'dashboard.html')); await page.waitForTimeout(700);
    const n = () => page.evaluate(() => window.__calls.filter(c => c === 'audioStopAll').length);
    assert.equal(await page.isVisible('#b-stopall'), false, 'KARAOKE không có nút');
    await page.click('#modeBtn'); await page.click('#modeMenu .mitem[data-mode="FULL"]'); await page.waitForTimeout(300);
    const box = await page.locator('#b-stopall').boundingBox();
    assert.ok(box && box.x >= 0 && box.x + box.width <= vp.width, 'nút nằm trong màn hình: ' + JSON.stringify(box));
    await page.click('#b-stopall'); await page.waitForTimeout(700);
    assert.equal(await n(), 0, 'bấm nhanh không tác dụng');
    await page.click('#b-stopall', { delay: 700 }); await page.waitForTimeout(100);
    assert.equal(await n(), 1);
    await page.focus('#b-stopall'); await page.keyboard.down('Enter'); await page.waitForTimeout(700); await page.keyboard.up('Enter');
    assert.equal(await n(), 2);
    await page.close();
  }
  assert.deepEqual(errors, []);
  console.log('stopall-ui-test: đạt');
  await browser.close();
})().catch(e => { console.error(e); process.exit(1); });
