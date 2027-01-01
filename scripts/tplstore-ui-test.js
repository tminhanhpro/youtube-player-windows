'use strict';
const assert = require('assert'), path = require('path');
const { chromium } = require('playwright');
(async () => {
  const b = await chromium.launch(), p = await b.newPage();
  await p.setContent('<body></body>');
  await p.evaluate(() => { window.ytp = { call: async m => m === 'tplUrl' ? 'https://a.example/t.json' : m === 'tplStoreList' ? { state: 'OK', items: [{ id: 'a', name: '<img src=x>', category: 'Cưới', have: false }, { id: 'b', name: 'B', category: 'Lễ', have: true }] } : { ok: true } }; });
  await p.addScriptTag({ path: path.join(__dirname, '..', 'renderer', 'tplstore-ui.js') });
  await p.click('#tplStoreOpen'); await p.click('#tplRefresh');
  assert.strictEqual(await p.locator('.tplcard').count(), 2);
  assert.strictEqual(await p.locator('#tplList img').count(), 0, 'tên mẫu không thành HTML');
  await p.selectOption('#tplCat', 'Cưới'); assert.strictEqual(await p.locator('.tplcard').count(), 1);
  await p.click('.tplcard button'); assert.ok((await p.textContent('#tplState')).includes('Đã tải'));
  assert.ok(await p.locator('.tplcard button').isDisabled());
  // ảnh xem trước: thẻ có ảnh thì tải, tối đa 4 cùng lúc, chỉ thẻ nhìn thấy; lỗi / không phải ảnh thì giữ biểu tượng
  await p.setContent('<body></body>');
  await p.addStyleTag({ content: '#tplList{height:300px;overflow:auto}.tplcard{height:150px}' });
  await p.evaluate(() => {
    const png = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';
    window.asked = []; window.max = 0; let now = 0;
    window.ytp = { call: async (m, a) => {
      if (m === 'tplUrl') return 'https://a.example/t.json';
      if (m === 'tplStoreList') return { state: 'OK', items: Array.from({ length: 40 }, (_, i) => ({ id: 'm' + i, name: 'M' + i, category: 'Cưới', ext: 'mp4', thumb: i !== 1 })) };
      if (m !== 'tplStoreThumb') return { ok: true };
      asked.push(a[0]); window.max = Math.max(window.max, ++now);
      await new Promise(r => setTimeout(r, 30)); now--;
      if (a[0] === 'm2') throw new Error('x');
      return { ok: true, data: a[0] === 'm3' ? 'https://a.example/x.png' : png };
    } };
  });
  await p.addScriptTag({ path: path.join(__dirname, '..', 'renderer', 'tplstore-ui.js') });
  await p.click('#tplStoreOpen'); await p.click('#tplRefresh');
  await p.waitForSelector('.tplpic[data-id="m0"] img'); await p.waitForTimeout(400);
  const n = await p.evaluate(() => asked.length);
  assert.ok(n > 2 && n < 39, 'chỉ tải thẻ gần khung nhìn, đã tải ' + n);
  assert.ok(await p.evaluate(() => max <= 4));
  for (const id of ['m1', 'm2', 'm3']) assert.strictEqual(await p.locator(`.tplpic[data-id="${id}"] img`).count(), 0, id);
  await p.selectOption('#tplCat', 'Cưới'); await p.waitForTimeout(300);
  assert.strictEqual(await p.evaluate(() => asked.filter(x => x === 'm0').length), 1, 'vẽ lại dùng ảnh đã có');
  assert.strictEqual(await p.locator('.tplpic[data-id="m0"] img').count(), 1);
  await p.evaluate(() => { document.getElementById('tplList').scrollTop = 1e6; });
  await p.waitForSelector('.tplpic[data-id="m39"] img');
  await p.evaluate(() => { document.getElementById('tplList').scrollTop = 1e6; });
  const top = await p.evaluate(() => document.getElementById('tplList').scrollTop);
  await p.locator('.tplcard').last().locator('button').click();
  assert.strictEqual(await p.evaluate(() => document.getElementById('tplList').scrollTop), top, 'tải về không nhảy chỗ cuộn');
  await b.close(); console.log('tplstore-ui-test: OK');
})().catch(e => { console.error(e.message); process.exit(1); });
