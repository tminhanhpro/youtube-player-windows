'use strict';
// U22.2 — chụp 3 chế độ × 2 cỡ (Chromium, main giả, dữ liệu trống) vào docs/nghiem-thu/u22/.
const fs = require('fs'), path = require('path'), assert = require('assert');
const { chromium } = require('playwright');
const DIR = path.join(__dirname, '..', 'docs', 'nghiem-thu', 'u22');
(async () => {
  fs.mkdirSync(DIR, { recursive: true });
  const browser = await chromium.launch(), errors = [];
  for (const mode of ['KARAOKE', 'FULL', 'SMIX']) for (const [w, h] of [[1920, 1080], [1366, 768]]) {
    const page = await browser.newPage({ viewport: { width: w, height: h } });
    page.on('pageerror', e => errors.push(mode + ': ' + e));
    await page.addInitScript(mode => {
      const hd = {}; window.__emit = (c, d) => (hd[c] || []).forEach(f => f(d));
      window.ytp = { on: (c, cb) => { (hd[c] = hd[c] || []).push(cb); return () => {}; }, send() {}, call: async (n, a) => n === 'initial' ? { cats: [], favs: [], search: { version: 1, query: '', source: 'tv', results: [], hasMore: false, page: 0, loading: false, error: null } } : n === 'getMode' ? mode : n === 'setScreen' ? a[0] : n === 'getScreen' ? 'LIVE' : n === 'getSettings' ? { tvOutput: 'AUTO' } : null };
    }, mode);
    await page.goto('file://' + path.join(__dirname, '..', 'renderer', 'dashboard.html')); await page.waitForTimeout(600);
    await page.evaluate(() => window.__emit('state', { snap: { state: 'IDLE', nowPlaying: null, positionMs: 0, durationMs: 0, karaoke: true, netWait: false, dlVer: 0, queue: [], searchFilters: [] }, info: { ip: '1.2.3.4', port: 8080, qr: null, host: '', remoteConnected: false, who: null, net: { text: 'Wi-Fi', icon: 'wifi' }, cfg: { gridCols: 3, fullscreenSec: 0, qrHidden: false, maxHeight: 720, backend: 'AUTO' } }, ui: {} }));
    await page.waitForTimeout(800);
    await page.screenshot({ path: path.join(DIR, mode.toLowerCase() + '-' + w + 'x' + h + '.jpg'), type: 'jpeg', quality: 70 });
    await page.close();
  }
  await browser.close(); console.log('lỗi trang:', errors.length, errors.slice(0, 5));
})().catch(e => { console.error(e); process.exit(1); });
