'use strict';
// T3.2: công tắc «Hết bài»: ẩn ở KARAOKE; ở FULL bấm thì gọi setStopAtEnd, chữ đổi theo trạng thái.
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
        return null;
      } };
    });
    await page.goto('file://' + path.join(__dirname, '..', 'renderer', 'dashboard.html')); await page.waitForTimeout(700);
    const emit = stop => page.evaluate(s => window.__emit('state', { snap: { state: 'IDLE', nowPlaying: null, positionMs: 0, durationMs: 0, karaoke: true, netWait: false, dlVer: 0, queue: [], searchFilters: [], stopAtEnd: s }, info: { ip: '1.2.3.4', port: 8080, qr: null, host: '', remoteConnected: false, who: null, net: { text: 'Wi-Fi', icon: 'wifi' }, cfg: { gridCols: 3, fullscreenSec: 0, qrHidden: false, maxHeight: 720, backend: 'AUTO' } }, ui: {} }), stop);
    await emit(false);
    assert.equal(await page.isVisible('#b-stopend'), false, 'KARAOKE không có công tắc');
    await page.click('#modeBtn'); await page.click('#modeMenu .mitem[data-mode="FULL"]'); await page.waitForTimeout(400);
    await emit(false);
    const box = await page.locator('#b-stopend').boundingBox();
    assert.ok(box && box.x >= 0 && box.x + box.width <= vp.width && box.y + box.height <= vp.height, 'trong màn hình: ' + JSON.stringify(box));
    const last = () => page.evaluate(() => window.__calls.filter(c => c[0] === 'setStopAtEnd').pop());
    await page.click('#b-stopend'); assert.deepEqual(await last(), ['setStopAtEnd', true]);
    await emit(true);
    assert.equal(await page.textContent('#b-stopend'), 'Hết bài: Dừng');
    assert.equal(await page.getAttribute('#b-stopend', 'aria-pressed'), 'true');
    if (process.env.SHOT) await page.screenshot({ path: process.env.SHOT + '-' + vp.width + '.png' });
    await page.click('#b-stopend'); assert.deepEqual(await last(), ['setStopAtEnd', false]);
    await page.close();
  }
  assert.deepEqual(errors, []);
  console.log('stopend-ui-test: đạt');
  await browser.close();
})().catch(e => { console.error(e); process.exit(1); });
