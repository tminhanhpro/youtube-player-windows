'use strict';
// S11.7a — khung Console (FULL/SMIX): canvas LED tuỳ chỉnh không làm card Preview co lại; hình bên trong đúng tỉ lệ canvas, canh giữa. outputs.js THẬT, main giả.
const path = require('path'), assert = require('assert');
const { chromium } = require('playwright');
const outputs = require('../main/outputs');

(async () => {
  const browser = await chromium.launch();
  const info = c => ({ canvas: c, maps: [], active: '', effective: outputs.effective(c, [], '') });
  try {
    for (const mode of ['FULL', 'SMIX']) for (const vp of [{ width: 1920, height: 1080 }, { width: 1366, height: 768 }]) {
      const page = await browser.newPage({ viewport: vp }), errors = [];
      page.on('pageerror', e => errors.push(String(e)));
      await page.addInitScript(mode => {
        const h = {}; window.__emit = (c, d) => (h[c] || []).forEach(f => f(d));
        window.ytp = { on: (c, f) => { (h[c] = h[c] || []).push(f); return () => {}; }, send: () => {}, call: async m => {
          if (m === 'initial') return { cats: [], favs: [], search: { version: 1, query: '', source: 'tv', results: [], hasMore: false, page: 0, loading: false, error: null } };
          if (m === 'getMode') return mode;
          if (m === 'bannerInit') return { list: [], cur: null, colors: ['#ffffff'] };
          if (m === 'sfxList' || m === 'dlIds') return [];
          if (m === 'getLedDrawer') return true;
          return null;
        } };
      }, mode);
      await page.goto('file://' + path.join(__dirname, '..', 'renderer', 'dashboard.html')); await page.waitForTimeout(600);
      const rect = s => page.evaluate(s => { const r = document.querySelector(s).getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height }; }, s);
      const tag = mode + ' ' + vp.width, base = await rect('#ledPrev');
      await page.evaluate(() => { const d = document.createElement('div'); d.className = 'mx-layer'; d.id = 't-layer'; document.getElementById('ledPrev').appendChild(d); });
      for (const [w, h] of [[1280, 384], [1000, 1000], [1080, 1920]]) {
        await page.evaluate(i => window.__emit('led-output', i), info({ mode: 'custom', w, h })); await page.waitForTimeout(200);
        const card = await rect('#ledPrev'), l = await rect('#t-layer'), m = tag + ' ' + w + 'x' + h;
        assert.ok(Math.abs(card.w - base.w) < 2 && Math.abs(card.h - base.h) < 2, m + ': card Preview giữ nguyên cỡ, được ' + JSON.stringify(card) + ' so với ' + JSON.stringify(base));
        assert.ok(Math.abs(l.w / l.h - w / h) < 0.03, m + ': hình đúng tỉ lệ, được ' + (l.w / l.h));
        assert.ok(l.w <= card.w && l.h <= card.h, m + ': hình nằm trong card');
        assert.ok(Math.abs(l.x + l.w / 2 - card.x - card.w / 2) < 2 && Math.abs(l.y + l.h / 2 - card.y - card.h / 2) < 2, m + ': canh giữa');
      }
      assert.deepEqual(errors, [], tag + ': không lỗi JS');
      await page.close();
    }
    console.log('led-aspect-console-ui-test: ĐẠT');
  } finally { await browser.close(); }
})().catch(e => { console.error(e); process.exit(1); });
