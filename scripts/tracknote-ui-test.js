'use strict';
// T7.2: hai ô âm lượng / ghi chú trong hộp Cắt đoạn; ghi chú hiện ở dòng hàng đợi và khi đang phát (FULL/SMIX).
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
    const item = { itemId: 'i1', videoId: 'localaaaaaa', title: 'Bài một', durationSec: 60, local: true, vol: 60, note: 'chờ cô dâu' };
    const emit = () => page.evaluate(it => window.__emit('state', { snap: { state: 'PLAYING', nowPlaying: Object.assign({}, it, { itemId: 'i0', channel: 'Trong máy' }), positionMs: 0, durationMs: 60000, karaoke: true, netWait: false, dlVer: 0, queue: [it], searchFilters: [] }, info: { ip: '1.2.3.4', port: 8080, qr: null, host: '', remoteConnected: false, who: null, net: { text: 'Wi-Fi', icon: 'wifi' }, cfg: { gridCols: 3, fullscreenSec: 0, qrHidden: false, maxHeight: 720, backend: 'AUTO' } }, ui: {} }), item);
    await emit();
    assert.equal(await page.isVisible('.qnote'), false, 'KARAOKE không hiện'); assert.equal(await page.isVisible('#npNote'), false);
    await page.click('#modeBtn'); await page.click('#modeMenu .mitem[data-mode="FULL"]'); await page.waitForTimeout(400);
    await page.evaluate(() => { window.__args = []; const call = window.ytp.call; window.ytp.call = (m, a) => { if (m === 'setTrack' || m === 'setTrim') window.__args.push([m, ...a]); return call(m, a); }; });
    await emit();
    assert.equal(await page.textContent('.qnote'), 'Âm lượng 60% · Ghi chú: chờ cô dâu');
    assert.equal(await page.textContent('#npNote'), 'Ghi chú: chờ cô dâu'); assert.equal(await page.isVisible('#npNote'), true);
    if (process.env.SHOT) await page.screenshot({ path: process.env.SHOT + '-main-' + vp.width + '.png' });
    await page.click('#qlist .qc'); await page.waitForTimeout(200);
    assert.equal(await page.inputValue('#qtVol'), '60'); assert.equal(await page.inputValue('#qtNote'), 'chờ cô dâu');
    await page.fill('#qtVol', '80'); await page.fill('#qtNote', 'mời ông bà M O');
    if (process.env.SHOT) await page.screenshot({ path: process.env.SHOT + '-' + vp.width + '.png' });
    const box = await page.locator('#modal .dbtns').boundingBox();
    assert.ok(box && box.y + box.height <= vp.height, 'nút hộp thoại trong màn hình: ' + JSON.stringify(box));
    await page.click('#modal button:has-text("Xong")'); await page.waitForTimeout(200);
    const sent = await page.evaluate(() => window.__args);
    assert.deepEqual(sent[0], ['setTrack', 'i1', { vol: '80', note: 'mời ông bà M O' }]); assert.equal(sent[1][0], 'setTrim');
    await page.close();
  }
  assert.deepEqual(errors, []);
  console.log('tracknote-ui-test: đạt');
  await browser.close();
})().catch(e => { console.error(e); process.exit(1); });
