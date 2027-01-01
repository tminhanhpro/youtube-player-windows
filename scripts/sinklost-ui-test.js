'use strict';
// T1.2: dải «Mất loa ra» + nút «Phát tạm ra loa máy»; cài đặt «Khi mất loa» chỉ ở FULL/SMIX.
require('./_them-menu');
const path = require('path'), assert = require('assert');
const { chromium } = require('playwright');
(async () => {
  const browser = await chromium.launch(), errors = [];
  const page = await browser.newPage({ viewport: { width: 1920, height: 1080 } });
  page.on('pageerror', e => errors.push(String(e)));
  await page.addInitScript(() => {
    const h = {}; window.__calls = []; window.__mode = 'KARAOKE'; window.__mode2 = 'pause';
    window.__emit = (c, d) => (h[c] || []).forEach(f => f(d));
    window.ytp = {
      on: (c, f) => { (h[c] = h[c] || []).push(f); return () => {}; }, send: () => {},
      call: async (m, a) => {
        window.__calls.push([m, a]);
        if (m === 'initial') return { cats: [], favs: [], search: { version: 1, query: '', source: 'tv', results: [], hasMore: false, page: 0, loading: false, error: null } };
        if (m === 'getMode') return window.__mode;
        if (m === 'setMode') { window.__mode = a[0]; return a[0]; }
        if (m === 'bannerInit') return { list: [], cur: null, colors: ['#ffffff'] };
        if (m === 'sfxList' || m === 'dlIds') return [];
        if (m === 'getAudioSink') return 'default';
        if (m === 'setSetting' && a[0] === 'sinkLostMode') window.__mode2 = a[1];
        if (m === 'getSettings') return { backend: 'AUTO', maxHeight: 720, gridCols: 3, fullscreenSec: 5, tvOutput: 'AUTO', duckLevel: 20, fadeInSec: 2, fadeOutSec: 4, audioSink: 'default', sinkLostMode: window.__mode2 };
        return null;
      }
    };
  });
  await page.goto('file://' + path.join(__dirname, '..', 'renderer', 'dashboard.html')); await page.waitForTimeout(700);
  assert.equal(await page.isVisible('#sinkBar'), false);
  await page.evaluate(() => window.__emit('speaker-state', 'lost'));
  assert.equal(await page.isVisible('#sinkBar'), true);
  await page.click('#sinkBarTemp');
  assert.ok(await page.evaluate(() => window.__calls.some(c => c[0] === 'speakerFallback')));
  await page.evaluate(() => window.__emit('speaker-state', 'temp'));
  assert.equal(await page.isVisible('#sinkBar'), false);
  await page.evaluate(() => window.__emit('speaker-state', 'back'));
  assert.equal(await page.textContent('#sinkBarTemp'), 'Phát');
  await page.click('#sinkBarTemp');
  assert.ok(await page.evaluate(() => window.__calls.some(c => c[0] === 'speakerResume')));
  await page.evaluate(() => window.__emit('speaker-state', null));
  const labels = () => page.evaluate(() => [...document.querySelectorAll('#modal .dlist button')].map(b => b.textContent));
  await page.click('#gear'); await page.waitForTimeout(200);
  assert.ok(!(await labels()).some(x => x.startsWith('Khi mất loa')));
  await page.keyboard.press('Escape');
  await page.click('#modeBtn'); await page.click('#modeMenu .mitem[data-mode="FULL"]'); await page.waitForTimeout(200);
  await page.click('#gear'); await page.waitForTimeout(200);
  await page.click('#modal .dlist button:has-text("Khi mất loa: Tạm dừng")'); await page.waitForTimeout(300);
  assert.ok((await labels()).includes('Khi mất loa: Về Tự động'));
  assert.deepEqual(errors, []);
  console.log('sinklost-ui-test: đạt');
  await browser.close();
})().catch(e => { console.error(e); process.exit(1); });
