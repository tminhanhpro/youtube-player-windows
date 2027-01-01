'use strict';
// S9.2d — bố cục KARAOKE lưu ở main: cửa sổ chính theo lựa chọn đã lưu và đổi ngay khi Cài đặt đổi; Cài đặt ghi qua karNewSet.
const path = require('path'), assert = require('assert');
const { chromium } = require('playwright');
const page = f => 'file://' + path.join(__dirname, '..', 'renderer', f);
(async () => {
  const b = await chromium.launch(), errors = [];
  const open = async (file, stored, hash) => {
    const p = await b.newPage({ viewport: { width: 1920, height: 1080 } }); p.on('pageerror', e => errors.push(String(e)));
    await p.addInitScript(v => { window.__calls = []; window.__ev = {}; window.ytp = { on: (c, f) => { window.__ev[c] = f; return () => {}; }, send: () => {}, call: async (m, a) => { window.__calls.push([m, a && a[0]]); return m === 'getKarLayout' ? v : m === 'initial' ? { cats: [], favs: [], search: { results: [] } } : null; } }; }, stored);
    await p.goto(page(file) + (hash || '')); await p.waitForTimeout(600); return p;
  };
  const d = await open('dashboard.html', 'new');
  assert.ok(await d.evaluate(() => document.body.classList.contains('kn')), 'mở app theo lựa chọn đã lưu');
  assert.ok(!(await d.evaluate(() => window.__calls.some(c => c[0] === 'karNewSet'))), 'không ghi đè khi vừa mở');
  await d.evaluate(() => window.__ev['kar-layout']('classic')); await d.waitForTimeout(100);
  assert.ok(!(await d.evaluate(() => document.body.classList.contains('kn'))), 'đổi từ Cài đặt có hiệu lực ngay');
  const s = await open('settings.html', 'classic', '#ui');
  assert.strictEqual(await s.getAttribute('#kar-classic', 'aria-checked'), 'true');
  await s.click('#kar-new');
  assert.strictEqual(await s.getAttribute('#kar-new', 'aria-checked'), 'true');
  assert.deepStrictEqual(await s.evaluate(() => window.__calls.filter(c => c[0] === 'karNewSet')), [['karNewSet', true]]);
  assert.deepStrictEqual(errors, []);
  await b.close(); console.log('kar-layout-ui-test OK');
})().catch(e => { console.error(e.message); process.exit(1); });
