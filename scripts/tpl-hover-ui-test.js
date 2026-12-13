'use strict';
// U12.4b.d — rê chuột vào mẫu trong thư viện: một ô xem trước chạy thật (3 khung khác nhau); rời chuột thì gỡ.
const path = require('path'), assert = require('assert');
const { chromium } = require('playwright');
const { Templates } = require('../main/templates');
(async () => {
  const m = {}, T = new Templates({ get: (k, d) => (m[k] === undefined ? d : m[k]), set: (k, v) => { m[k] = v; } });
  const browser = await chromium.launch(), page = await browser.newPage({ viewport: { width: 1280, height: 780 } }), errors = [];
  page.on('pageerror', e => errors.push(String(e)));
  await page.exposeFunction('__main', async (c, a) => {
    if (c === 'tplList') return T.list(); if (c === 'tplGet') return T.get(a[0]); if (c === 'fontList') return [];
    if (c === 'tplResolve') { const t = T.resolveDraft(a[0]); t.bg = Object.assign({}, t.bg, { overlay: 'petals' }); return t; }
    throw new Error('lệnh không được phép: ' + c);
  });
  await page.addInitScript(() => { window.ytp = { on: () => () => {}, send: () => {}, call: (c, a) => window.__main(c, a || []) }; });
  await page.goto('file://' + path.join(__dirname, '..', 'renderer', 'tpl-editor.html')); await page.waitForSelector('#list .item');
  const items = page.locator('#list .item');
  await items.nth(1).hover(); await page.waitForSelector('#tplHover .tp-scene');
  const shots = []; await page.waitForTimeout(800);
  for (let i = 0; i < 3; i++) { await page.waitForTimeout(700); shots.push((await page.locator('#tplHover').screenshot()).toString('base64')); }
  assert.equal(new Set(shots).size, 3, '3 khung phải khác nhau');
  await items.nth(2).hover(); await page.waitForTimeout(500);
  assert.equal(await page.locator('#tplHover').count(), 1, 'chỉ một ô một lúc');
  await page.mouse.move(900, 400); await page.waitForTimeout(100);
  assert.equal(await page.locator('#tplHover').count(), 0, 'rời chuột thì gỡ');
  assert.deepStrictEqual(errors, []);
  await browser.close(); console.log('tpl-hover-ui-test: đạt');
})().catch(e => { console.error(e); process.exit(1); });
