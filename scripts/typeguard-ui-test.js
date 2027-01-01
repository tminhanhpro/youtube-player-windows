'use strict';
// T8.1: trên giao diện, ĐANG DIỄN gõ chữ thì M/Space không tới bộ não; CHUẨN BỊ không đổi.
require('./_them-menu');
const path = require('path'), assert = require('assert');
const { chromium } = require('playwright');
(async () => {
  const browser = await chromium.launch(), errors = [];
  const page = await browser.newPage({ viewport: { width: 1920, height: 1080 } });
  page.on('pageerror', e => errors.push(String(e)));
  await page.addInitScript(() => {
    const hd = {}; window.__calls = []; window.__mode = 'KARAOKE';
    window.ytp = { on: (c, cb) => { (hd[c] = hd[c] || []).push(cb); return () => {}; }, send() {}, call: async (m, a) => {
      window.__calls.push(m);
      if (m === 'initial') return { cats: [], favs: [], search: { version: 1, query: '', source: 'tv', results: [], hasMore: false, page: 0, loading: false, error: null } };
      if (m === 'getMode') return window.__mode;
      if (m === 'setMode') { window.__mode = a[0]; return a[0]; }
      if (m === 'showModeGet') return { live: false };
      if (m === 'showModeSet') return { live: a[0] };
      if (m === 'bannerInit') return { list: [], cur: null, colors: ['#ffffff'] };
      if (m === 'sfxList' || m === 'dlIds') return [];
      return null;
    } };
  });
  await page.goto('file://' + path.join(__dirname, '..', 'renderer', 'dashboard.html')); await page.waitForTimeout(700);
  await page.click('#modeBtn'); await page.click('#modeMenu .mitem[data-mode="FULL"]'); await page.waitForTimeout(400);
  const count = () => page.evaluate(() => window.__calls.filter(m => m === 'setDuck' || m === 'pause').length);
  const press = async keys => { await page.evaluate(() => { if (document.activeElement) document.activeElement.blur(); window.__calls = []; }); for (const k of keys) await page.keyboard.press(k); await page.waitForTimeout(100); return count(); };
  assert.ok(await press(['a', 'm', 'Space']) >= 2, 'CHUẨN BỊ: không khoá');
  await page.waitForTimeout(1600); await page.keyboard.press('m');   // tắt lại MC
  await page.click('#liveSw'); await page.waitForTimeout(300);
  assert.equal(await page.evaluate(() => document.body.classList.contains('m-live')), true);
  assert.equal(await press(['a', 'm', 'Space', 'o', 'w', 'l']), 0, 'ĐANG DIỄN: đã khoá');
  // Space trên một nút đang được chọn cũng không bấm nút đó
  await page.evaluate(() => { window.__clicked = 0; const b = document.createElement('button'); b.id = 'tgBtn'; b.textContent = 'x'; b.onclick = () => window.__clicked++; document.body.appendChild(b); b.focus(); });
  await page.keyboard.press('a'); await page.keyboard.press('Space');
  assert.equal(await page.evaluate(() => window.__clicked), 0);
  await page.waitForTimeout(1600);
  assert.ok(await press(['m']) >= 1, 'hết khoá thì M chạy lại');
  assert.deepEqual(errors, []);
  console.log('typeguard-ui-test: đạt');
  await browser.close();
})().catch(e => { console.error(e); process.exit(1); });
