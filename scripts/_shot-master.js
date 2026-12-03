'use strict';
// (công cụ nghiệm thu GĐ15, không nằm trong check) chụp popup Master: node scripts/_shot-master.js <rộng> <cao> <file.png>
const path = require('path'), fs = require('fs'), assert = require('assert');
const { chromium } = require('playwright');
const [SW, SH, OUT] = [Number(process.argv[2]) || 1920, Number(process.argv[3]) || 1080, process.argv[4] || '/tmp/master.png'];

(async () => {
  const html = fs.readFileSync(path.join(__dirname, '..', 'renderer', 'dashboard.html'), 'utf8');
  const head = html.slice(html.indexOf('<header class="top">'), html.indexOf('</header>'));

  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: SW, height: SH } }), errors = [];
  page.on('pageerror', e => errors.push(String(e)));
  await page.addInitScript(() => {
    const handlers = {}; window.__calls = []; window.__vol = 80; window.__lock = false; window.__duck = false;
    window.__emit = (ch, d) => (handlers[ch] || []).forEach(h => h(d));
    window.__push = () => window.__emit('state', { snap: { state: 'PLAYING', nowPlaying: { itemId: 'i0', videoId: 'aaaaaaaaaaa', title: 'T', channel: 'C', thumbnailUrl: '', local: false, durationSec: 200, addedBy: 'u', status: 'PLAYING', source: 'USER' }, positionMs: 1000, durationMs: 200000, karaoke: false, netWait: false, dlVer: 0, queue: [], volume: window.__vol, masterLock: window.__lock, duck: window.__duck, fading: false },
      info: { ip: '1.1.1.1', port: 8080, qr: null, host: '', remoteConnected: false, who: null, net: { text: 'Wi-Fi', icon: 'wifi' }, cfg: { gridCols: 3, fullscreenSec: 0, qrHidden: false, maxHeight: 720, backend: 'AUTO' } }, ui: {} });
    window.ytp = {
      on: (ch, cb) => { (handlers[ch] = handlers[ch] || []).push(cb); return () => {}; }, send: () => {},
      call: async (m, a) => {
        window.__calls.push([m, a]);
        if (m === 'initial') return { cats: [], favs: [], search: { version: 1, query: '', source: 'tv', results: [], hasMore: false, page: 0, loading: false, error: null } };
        if (m === 'getMode') return 'KARAOKE';
        if (m === 'bannerInit') return { list: [], cur: null, colors: ['#ffffff'] };
        if (m === 'sfxList' || m === 'dlIds') return [];
        if (m === 'setVolume') { if (!window.__lock) window.__vol = Math.max(0, Math.min(100, a[0])); window.__push(); return window.__vol; }
        if (m === 'setDuck') { window.__duck = !!a[0]; window.__push(); return window.__duck; }
        if (m === 'setMasterLock') { window.__lock = !!a[0]; window.__push(); return window.__lock; }
        if (m === 'fadeOut') return 'start';
        return null;
      }
    };
  });
  await page.goto('file://' + path.join(__dirname, '..', 'renderer', 'dashboard.html')); await page.waitForTimeout(600);
  await page.evaluate(() => window.__push()); await page.waitForTimeout(100);
  const calls = m => page.evaluate(n => window.__calls.filter(c => c[0] === n).map(c => c[1]), m);
  await page.evaluate(() => { window.__emit('level', { peak: 0.35, rms: 0.18, ok: true }); });
  await page.click('#volRange', { button: 'right' }); await page.waitForTimeout(250);
  for (let i = 0; i < 6; i++) { await page.evaluate(() => window.__emit('level', { peak: 0.4, rms: 0.2, ok: true })); await page.waitForTimeout(60); }
  await page.screenshot({ path: OUT }); await browser.close();
})();
