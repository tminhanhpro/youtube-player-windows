'use strict';
// S8.1 — cửa sổ Cài đặt dùng kiểu chuẩn ở FULL/SMIX, KARAOKE giữ nguyên (main giả).
const path = require('path'), assert = require('assert');
const { chromium } = require('playwright');
const skin = require('../main/settingsskin').script;
const url = 'file://' + path.join(__dirname, '..', 'renderer', 'settings.html');
(async () => {
  const b = await chromium.launch(), errors = [];
  async function open(mode, theme, hash) {
    const p = await b.newPage({ viewport: { width: 980, height: 640 } });
    p.on('pageerror', e => errors.push(String(e)));
    await p.addInitScript(() => { window.__calls = []; window.ytp = { on: () => () => {}, send: () => {}, call: async m => { window.__calls.push(m); return null; } }; });
    await p.goto(url + (hash || ''));
    await p.evaluate(skin(mode, theme)); await p.waitForTimeout(250);
    return p;
  }
  const css = (p, sel, prop) => p.evaluate(([s, k]) => getComputedStyle(document.querySelector(s))[k], [sel, prop]);
  const kar = await open('KARAOKE', 'dark'), full = await open('FULL', 'dark'), smix = await open('SMIX', 'light');
  // S8.1a
  assert.equal(await css(kar, '#menu', 'backgroundColor'), 'rgb(17, 17, 25)', 'KARAOKE giữ màu cũ');
  assert.equal(await css(full, '#menu', 'backgroundColor'), 'rgb(17, 24, 29)');
  assert.equal(await css(smix, '#menu', 'backgroundColor'), 'rgb(255, 255, 255)', 'SMIX sáng');
  await kar.evaluate(skin('FULL', 'dark')); assert.equal(await css(kar, '#menu', 'backgroundColor'), 'rgb(17, 24, 29)', 'đổi chế độ khi đang mở');
  await kar.evaluate(skin('KARAOKE', 'dark')); assert.equal(await css(kar, '#menu', 'backgroundColor'), 'rgb(17, 17, 25)');
  assert.deepStrictEqual(await full.evaluate(() => window.__calls.filter(m => m === 'getMode' || m === 'getSettings')), [], 'trang không tự gọi thêm lệnh');
  // S8.1b
  await full.evaluate(() => { const d = document.createElement('div'); d.innerHTML = '<button class="tbtn primary" id="t1">A</button><button class="tbtn warn" id="t2">B</button><button class="opt on" id="t3">C</button>'; document.getElementById('pane').appendChild(d); });
  assert.equal(await css(full, '#t1', 'backgroundColor'), 'rgb(255, 138, 31)');
  assert.equal(await css(full, '#t2', 'backgroundColor'), 'rgb(214, 32, 58)');
  assert.equal(await css(full, '#t3', 'borderTopColor'), 'rgb(255, 138, 31)');
  assert.equal(await css(full, '#menu [aria-selected=true]', 'color'), 'rgb(255, 138, 31)');
  assert.equal(await css(kar, '#menu [aria-selected=true]', 'color'), 'rgb(41, 182, 246)');
  // S8.1c
  assert.equal(await css(full, '#pane input', 'borderTopLeftRadius'), '10px');
  assert.equal(await css(full, '#pane .custom', 'backgroundColor'), 'rgb(17, 24, 29)');
  assert.equal(await css(kar, '#pane input', 'borderTopLeftRadius'), '8px');
  // S8.1d: mọi mục không tràn ngang ở cỡ nhỏ nhất, hai chế độ sáng/tối
  for (const p of [full, smix]) {
    await p.setViewportSize({ width: 720, height: 460 });
    for (const id of await p.$$eval('#menu .mi', ns => ns.map(n => n.dataset.sec))) {
      await p.click('#tab-' + id); await p.waitForTimeout(60);
      assert.equal(await p.evaluate(() => { const e = document.getElementById('pane'); return document.documentElement.scrollWidth <= innerWidth && e.scrollWidth <= e.clientWidth; }), true, 'tràn ngang ở mục ' + id);
    }
  }
  assert.deepStrictEqual(errors, []);
  await b.close(); console.log('settings-std-ui-test OK');
})().catch(e => { console.error(e); process.exit(1); });
