'use strict';
// (công cụ nghiệm thu, không nằm trong check) chụp dashboard KARAOKE có dải chip: node scripts/_shot-chips.js <rộng> <cao> <file.png>
const path = require('path');
const { chromium } = require('playwright');
(async () => {
  const [w, h, out] = [Number(process.argv[2]) || 1920, Number(process.argv[3]) || 1080, process.argv[4] || '/tmp/chips.png'];
  const browser = await chromium.launch(), page = await browser.newPage({ viewport: { width: w, height: h } });
  await page.addInitScript(() => {
    const handlers = {}; window.__emit = (ch, d) => (handlers[ch] || []).forEach(x => x(d));
    window.ytp = { on: (ch, cb) => { (handlers[ch] = handlers[ch] || []).push(cb); return () => {}; }, send: () => {},
      call: async m => (m === 'initial' ? { cats: [{ name: 'Bolero', q: 'bolero', custom: false }], favs: [], search: { version: 1, query: '', source: 'tv', results: [], hasMore: false, page: 0, loading: false, error: null } } : m === 'getMode' ? 'KARAOKE' : m === 'bannerInit' ? { list: [], cur: null, colors: ['#ffffff'] } : (m === 'sfxList' || m === 'dlIds') ? [] : null) };
  });
  await page.goto('file://' + path.join(__dirname, '..', 'renderer', 'dashboard.html')); await page.waitForTimeout(600);
  await page.evaluate(() => {
    window.__emit('state', { snap: { state: 'IDLE', nowPlaying: null, positionMs: 0, durationMs: 0, karaoke: true, netWait: false, dlVer: 0, queue: [], searchFilters: ['tone_nam', 'song_ca'] }, info: { ip: '192.168.1.5', port: 8080, qr: null, host: '', remoteConnected: false, who: null, net: { text: 'Wi-Fi', icon: 'wifi' }, cfg: { gridCols: 3, fullscreenSec: 0, qrHidden: false, maxHeight: 720, backend: 'AUTO' } }, ui: {} });
    const rs = Array.from({ length: 9 }, (_, i) => ({ videoId: 'v' + String(i).padStart(10, '0'), title: 'Karaoke bài hát số ' + (i + 1) + ' tone nam', channel: 'Kênh karaoke', thumbnailUrl: '', durationSec: 240, alreadyQueued: false }));
    window.__emit('search', { version: 3, query: 'bolero', source: 'tv', results: rs, hasMore: false, page: 0, loading: false, error: null });
  });
  await page.waitForTimeout(400); await page.screenshot({ path: out }); await browser.close();
})();
