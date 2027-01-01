'use strict';
// T4.2: ở FULL chuột phải xoá bài thì hiện «Hoàn tác», bấm thì gọi undoRemove; KARAOKE giữ thông báo cũ.
require('./_them-menu');
const path = require('path'), assert = require('assert');
const { chromium } = require('playwright');
(async () => {
  const browser = await chromium.launch(), errors = [];
  for (const vp of [{ width: 1920, height: 1080 }, { width: 1366, height: 768 }]) {
    const page = await browser.newPage({ viewport: vp });
    page.on('pageerror', e => errors.push(String(e)));
    await page.addInitScript(() => {
      const hd = {}; window.__emit = (c, d) => (hd[c] || []).forEach(f => f(d));
      window.__calls = []; window.__mode = 'KARAOKE';
      window.ytp = { on: (c, cb) => { (hd[c] = hd[c] || []).push(cb); return () => {}; }, send() {}, call: async (m, a) => {
        window.__calls.push([m, a && a[0]]);
        if (m === 'initial') return { cats: [], favs: [], search: { version: 1, query: '', source: 'tv', results: [], hasMore: false, page: 0, loading: false, error: null } };
        if (m === 'getMode') return window.__mode;
        if (m === 'setMode') { window.__mode = a[0]; return a[0]; }
        if (m === 'bannerInit') return { list: [], cur: null, colors: ['#ffffff'] };
        if (m === 'sfxList' || m === 'dlIds') return [];
        if (m === 'undoRemove') return 'ok';
        return null;
      } };
    });
    await page.goto('file://' + path.join(__dirname, '..', 'renderer', 'dashboard.html')); await page.waitForTimeout(700);
    const emit = () => page.evaluate(() => window.__emit('state', { snap: { state: 'IDLE', nowPlaying: null, positionMs: 0, durationMs: 0, karaoke: true, netWait: false, dlVer: 0, queue: [{ itemId: 'i1', videoId: 'aaaaaaaaaaa', title: 'Bài một', durationSec: 60 }], searchFilters: [] }, info: { ip: '1.2.3.4', port: 8080, qr: null, host: '', remoteConnected: false, who: null, net: { text: 'Wi-Fi', icon: 'wifi' }, cfg: { gridCols: 3, fullscreenSec: 0, qrHidden: false, maxHeight: 720, backend: 'AUTO' } }, ui: {} }));
    const row = '#qlist >> text=Bài một';
    await emit(); await page.click(row, { button: 'right' });
    await page.waitForTimeout(100);
    assert.equal(await page.textContent('#toast'), 'Đã xoá khỏi hàng đợi'); assert.equal(await page.$('#undoRemove'), null, 'KARAOKE không có nút');
    await page.click('#modeBtn'); await page.click('#modeMenu .mitem[data-mode="FULL"]'); await page.waitForTimeout(400);
    await emit(); await page.click(row, { button: 'right' }); await page.waitForTimeout(150);
    const box = await page.locator('#undoRemove').boundingBox();
    assert.ok(box && box.x + box.width <= vp.width && box.y + box.height <= vp.height, JSON.stringify(box));
    await page.waitForTimeout(3000); assert.equal(await page.isVisible('#undoRemove'), true, 'còn hiện sau 3 giây');
    await page.click('#undoRemove'); await page.waitForTimeout(100);
    assert.deepEqual(await page.evaluate(() => window.__calls.filter(c => c[0] === 'undoRemove')), [['undoRemove', 'i1']]);
    assert.equal(await page.textContent('#toast'), 'Đã đưa bài về chỗ cũ');
    await page.close();
  }
  assert.deepEqual(errors, []);
  console.log('undoremove-ui-test: đạt');
  await browser.close();
})().catch(e => { console.error(e); process.exit(1); });
