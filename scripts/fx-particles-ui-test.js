'use strict';
// U11.2 (Chromium thật) — động cơ hạt chạy trên cửa sổ TV làm LỚP PHỦ: 48 sprite × 300 hạt, mỗi sprite đo FPS ≥ 25 (trần 30) và CÓ CHUYỂN ĐỘNG (3 khung cách 400 ms khác nhau),
// nền trong suốt (phần lớn điểm ảnh alpha = 0), không lỗi trang.
const path = require('path'), assert = require('assert');
const { chromium } = require('playwright');

(async () => {
  const browser = await chromium.launch(), errors = [];
  const page = await browser.newPage({ viewport: { width: 960, height: 540 } });
  page.on('pageerror', e => errors.push(String(e)));
  await page.addInitScript(() => {
    const h = {}; window.__emit = (c, d) => (h[c] || []).forEach(f => f(d));
    window.ytp = { on: (c, f) => { (h[c] = h[c] || []).push(f); }, send: () => {}, call: async m => (m === 'fxovGet' ? { on: false } : null) };
  });
  await page.goto('file://' + path.join(__dirname, '..', 'renderer', 'tv.html'));
  await page.waitForTimeout(300);
  const sprites = await page.evaluate(() => window.ytpParticles.SPRITES);
  assert.equal(sprites.length, 48);
  const sig = () => page.evaluate(() => { const c = document.querySelector('#fxovbox canvas'); const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; let op = 0, cl = 0, h = 0; for (let i = 3; i < d.length; i += 4 * 5) { if (d[i] > 10) { op++; h = (h * 31 + i + d[i - 1]) >>> 0; } else cl++; } return { op, cl, h }; });
  const res = {};
  for (const sp of sprites) {
    await page.evaluate(s => window.ytpParticles.define(window.ytpFx, { id: 'ui_' + s, name: 'UI ' + s, spec: { sprite: s, count: 300, size: [0.015, 0.03], speed: [0.1, 0.2], dir: s === 'bokeh' ? 'none' : s === 'balloon' || s === 'lantern' || s === 'bubble' ? 'up' : 'down', glow: 0.5, twinkle: 0.4, tumble: s === 'petal', spin: 1.5, blend: s === 'sparkle' || s === 'bokeh' ? 'add' : 'normal' } }), sp);
    await page.evaluate(s => window.__emit('fxov', { on: true, fx: 'ui_' + s, density: 1, speed: 1, color: '#ff66aa', n: 1 }), sp);
    await page.waitForTimeout(1600);
    const a = await sig(); await page.waitForTimeout(400); const b = await sig(); await page.waitForTimeout(400); const c = await sig();
    const info = await page.evaluate(() => fxov.info());
    res[sp] = info.fps;
    assert.equal(info.fx, 'ui_' + sp); assert.ok(info.running, sp + ': đang chạy');
    assert.ok(info.fps >= 25 && info.fps <= 31, sp + ': FPS ' + info.fps + ' (cần ≥ 25, trần 30)');
    assert.ok(a.op > 100, sp + ': có vẽ (' + a.op + ')'); assert.ok(a.cl > a.op, sp + ': nền trong suốt');
    assert.ok(a.h !== b.h && b.h !== c.h, sp + ': CHUYỂN ĐỘNG (3 khung khác nhau)');
  }
  await page.evaluate(() => window.__emit('fxov', { on: false }));
  assert.equal(await page.evaluate(() => document.querySelectorAll('#fxovbox canvas').length), 0);
  assert.deepEqual(errors, [], errors.join(' | '));
  await browser.close();
  console.log('fx-particles-ui-test (U11.2): OK · FPS ' + JSON.stringify(res));
})().catch(e => { console.error(e); process.exit(1); });
