'use strict';
const assert = require('assert'), path = require('path');
const { chromium } = require('playwright');
(async () => {
  const b = await chromium.launch(), p = await b.newPage();
  await p.setContent('<body></body>');
  await p.evaluate(() => { window.ytp = { call: async m => m === 'tplUrl' ? 'https://a.example/t.json' : m === 'tplList' ? { state: 'OK', items: [{ id: 'a', name: '<img src=x>', category: 'Cưới', have: false }, { id: 'b', name: 'B', category: 'Lễ', have: true }] } : { ok: true } }; });
  await p.addScriptTag({ path: path.join(__dirname, '..', 'renderer', 'tplstore-ui.js') });
  await p.click('#tplStoreOpen'); await p.click('#tplRefresh');
  assert.strictEqual(await p.locator('.tplcard').count(), 2);
  assert.strictEqual(await p.locator('#tplList img').count(), 0, 'tên mẫu không thành HTML');
  await p.selectOption('#tplCat', 'Cưới'); assert.strictEqual(await p.locator('.tplcard').count(), 1);
  await p.click('.tplcard button'); assert.ok((await p.textContent('#tplState')).includes('Đã tải'));
  assert.ok(await p.locator('.tplcard button').isDisabled());
  await b.close(); console.log('tplstore-ui-test: OK');
})().catch(e => { console.error(e.message); process.exit(1); });
