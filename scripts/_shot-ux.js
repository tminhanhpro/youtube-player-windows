'use strict';
// (công cụ nghiệm thu, không nằm trong check) chụp dashboard ở 3 chế độ × 2 cỡ vào thư mục: node scripts/_shot-ux.js <thư-mục-ra> [tiền-tố]
const path = require('path'), fs = require('fs');
const { chromium } = require('playwright');
(async () => {
  const out = process.argv[2] || '/tmp/ux', pre = process.argv[3] || 'ux'; fs.mkdirSync(out, { recursive: true });
  const browser = await chromium.launch();
  for (const mode of ['KARAOKE', 'FULL', 'SMIX']) for (const [w, h] of [[1920, 1080], [1366, 768]]) {
    const page = await browser.newPage({ viewport: { width: w, height: h } }), errs = [];
    page.on('pageerror', e => errs.push(String(e)));
    await page.exposeFunction('__mode', () => mode);
    await page.addInitScript(() => {
      const hd = {}; window.__emit = (c, d) => (hd[c] || []).forEach(f => f(d));
      window.ytp = { on: (c, cb) => { (hd[c] = hd[c] || []).push(cb); return () => {}; }, send: () => {}, call: async m => (m === 'initial' ? { cats: [{ name: 'Bolero', q: 'bolero', custom: false }, { name: 'Nhạc Trịnh', q: 'trinh', custom: false }], favs: [], search: { version: 1, query: '', source: 'tv', results: [], hasMore: false, page: 0, loading: false, error: null } } : m === 'getMode' ? window.__M : m === 'getStatusBar' ? { KARAOKE: false, FULL: true, SMIX: true } : null) };
    });
    await page.addInitScript(m => { window.__M = m; }, mode);
    await page.goto('file://' + path.join(__dirname, '..', 'renderer', 'dashboard.html')); await page.waitForTimeout(700);
    await page.evaluate(() => window.__emit('state', { snap: { state: 'IDLE', nowPlaying: null, positionMs: 0, durationMs: 0, karaoke: true, netWait: false, dlVer: 0, queue: [], searchFilters: [] }, info: { ip: '192.168.1.5', port: 8080, qr: null, host: '', remoteConnected: false, who: null, net: { text: 'Wi-Fi', icon: 'wifi' }, cfg: { gridCols: 3, fullscreenSec: 0, qrHidden: false, maxHeight: 720, backend: 'AUTO' } }, ui: {} }));
    await page.waitForTimeout(300);
    const cls = await page.evaluate(() => document.body.className);
    await page.screenshot({ path: path.join(out, `${pre}-${mode.toLowerCase()}-${w}x${h}.png`) });
    console.log(mode, w + 'x' + h, 'body.class=' + cls, errs.length ? 'LỖI: ' + errs.join(' | ') : '');
    await page.close();
  }
  await browser.close();
})();
