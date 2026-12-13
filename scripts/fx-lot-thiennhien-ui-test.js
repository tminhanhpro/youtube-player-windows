'use strict';
// U11.7b (Chromium thật) — 30 mẫu lô «Thiên nhiên» chạy làm LỚP PHỦ trên cửa sổ TV: mỗi mẫu đo FPS ≥ 25 (trần 30), có chuyển động (3 khung cách 400 ms khác nhau),
// nền trong suốt; bảng LED FX của cửa sổ điều khiển hiện đủ 30 ô nhóm «Thiên nhiên» mà hộp nền động của clip vẫn 8 mục.
const path = require('path'), assert = require('assert');
const { chromium } = require('playwright');
(async () => {
  const browser = await chromium.launch(), errors = [];
  const page = await browser.newPage({ viewport: { width: 960, height: 540 } });
  page.on('pageerror', e => errors.push(String(e)));
  await page.addInitScript(() => { const h = {}; window.__emit = (c, d) => (h[c] || []).forEach(f => f(d)); window.ytp = { on: (c, f) => { (h[c] = h[c] || []).push(f); }, send: () => {}, call: async m => (m === 'fxovGet' ? { on: false } : null) }; });
  await page.goto('file://' + path.join(__dirname, '..', 'renderer', 'tv.html'));
  await page.waitForTimeout(300);
  const info = await page.evaluate(() => ({ lot: window.ytpFxLotThienNhien.LOT.map(d => d.id), clip: window.ytpFx.list().length, ov: window.ytpFx.overlayList().filter(x => x.group === 'Thiên nhiên' && !x.tab).length }));
  assert.equal(info.lot.length, 30); assert.equal(info.clip, 8, 'hộp nền động của clip vẫn 8 mục'); assert.equal(info.ov, 30);
  const sig = () => page.evaluate(() => { const c = document.querySelector('#fxovbox canvas'); const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; let op = 0, cl = 0, h = 0; for (let i = 3; i < d.length; i += 4) { if (d[i] > 20) { op++; h = (h * 31 + (i >> 2)) >>> 0; } else cl++; } return { op, cl, h }; });
  const fps = {};
  for (const id of info.lot) {
    await page.evaluate(i => window.__emit('fxov', { on: true, fx: i, density: 1, speed: 1, color: window.ytpFx.get(i).color, n: 1 }), id);
    await page.waitForTimeout(1100);
    const a = await sig(); await page.waitForTimeout(400); const b = await sig(); await page.waitForTimeout(400); const c = await sig();
    const inf = await page.evaluate(() => fxov.info());
    fps[id] = inf.fps;
    assert.equal(inf.fx, id); assert.ok(inf.running, id + ': đang chạy');
    assert.ok(inf.fps >= 25 && inf.fps <= 31, id + ': FPS ' + inf.fps);
    assert.ok(a.op > 60, id + ': có vẽ (' + a.op + ')'); assert.ok(a.cl > a.op, id + ': nền trong suốt');
    assert.ok(a.h !== b.h && b.h !== c.h, id + ': CHUYỂN ĐỘNG (3 khung khác nhau)');
  }
  await page.evaluate(() => window.__emit('fxov', { on: false }));
  assert.deepEqual(errors, [], errors.join(' | '));
  await browser.close();
  const v = Object.values(fps); console.log('fx-lot-thiennhien-ui-test (U11.7b): OK · 30 mẫu · FPS min ' + Math.min(...v) + ' max ' + Math.max(...v));
})().catch(e => { console.error(e); process.exit(1); });
