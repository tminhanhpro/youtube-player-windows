'use strict';
// U15.3b-b — mirror.html vẽ Program lên canvas của Map (Chromium thật): vùng hiện hình, chỗ hở đen, hình vùng (elip) cắt đúng; nguồn Program vẫn dùng <video>.
const path = require('path'), assert = require('assert');
const { chromium } = require('playwright');
const { viewFor } = require('../main/mirrorview');
(async () => {
  const browser = await chromium.launch(), errors = [];
  const page = await browser.newPage({ viewport: { width: 640, height: 192 } });
  page.on('pageerror', e => errors.push(String(e)));
  await page.addInitScript(() => { navigator.mediaDevices.getUserMedia = () => new Promise(() => {}); });
  const maps = [{ id: 'm1', name: 'A', canvas: { w: 640, h: 192 }, zones: [{ id: 'z1', name: 'T', x: 0, y: 0, w: 200, h: 192 }, { id: 'z2', name: 'P', x: 400, y: 0, w: 200, h: 192, shape: 'ellipse' }] }];
  const view = viewFor({ source: 'map:m1' }, maps);
  await page.goto('file://' + path.join(__dirname, '..', 'renderer', 'mirror.html') + '#' + encodeURIComponent(JSON.stringify({ id: 'x', view })));
  await page.waitForTimeout(200);
  assert.strictEqual(await page.evaluate(() => getComputedStyle(document.querySelector('canvas')).display), 'block');
  assert.strictEqual(await page.evaluate(() => document.querySelector('video').classList.contains('src2')), true);
  // luồng giả: canvas đỏ liên tục
  await page.evaluate(() => { const c = document.createElement('canvas'); c.width = 320; c.height = 180; const x = c.getContext('2d'); setInterval(() => { x.fillStyle = '#f00'; x.fillRect(0, 0, 320, 180); }, 30); window.__mirror.setStream(c.captureStream(30)); });
  await page.waitForTimeout(800);
  const px = (x, y) => page.evaluate(([x, y]) => [...document.querySelector('canvas').getContext('2d').getImageData(x, y, 1, 1).data], [x, y]);
  assert.ok((await px(100, 96))[0] > 200, 'vùng trái có hình');
  assert.ok((await px(500, 96))[0] > 200, 'tâm elip có hình');
  assert.deepStrictEqual((await px(300, 96)).slice(0, 3), [0, 0, 0], 'chỗ hở đen');
  assert.deepStrictEqual((await px(402, 2)).slice(0, 3), [0, 0, 0], 'góc ngoài elip đen');
  // quay về Program: hiện video, ẩn canvas
  await page.evaluate(() => { location.hash = '#'; });
  await page.waitForTimeout(300);
  assert.strictEqual(await page.evaluate(() => getComputedStyle(document.querySelector('canvas')).display), 'none');
  assert.strictEqual(await page.evaluate(() => document.querySelector('video').classList.contains('src2')), false);
  assert.deepStrictEqual(errors, []);
  await browser.close(); console.log('mirror-map-ui-test: OK');
})().catch(e => { console.error(e); process.exit(1); });
