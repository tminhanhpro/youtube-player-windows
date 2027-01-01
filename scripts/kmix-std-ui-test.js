'use strict';
// S8.3 — cửa sổ SMIX rời dùng token S1 ở SMIX (main giả), không đổi cỡ/bố cục.
const path = require('path'), assert = require('assert');
const { chromium } = require('playwright');
const skin = require('../main/settingsskin').script;
const url = 'file://' + path.join(__dirname, '..', 'renderer', 'kmix.html');
(async () => {
  const b = await chromium.launch(), errors = [];
  async function open(mode, theme) {
    const p = await b.newPage({ viewport: { width: 1280, height: 760 } });
    p.on('pageerror', e => errors.push(String(e)));
    await p.addInitScript(() => { window.ytp = { on: () => () => {}, send: () => {}, call: async () => null }; });
    await p.goto(url); await p.evaluate(skin(mode, theme)); await p.waitForTimeout(250);
    return p;
  }
  const css = (p, sel, prop) => p.evaluate(([s, k]) => getComputedStyle(document.querySelector(s))[k], [sel, prop]);
  const old = await open('KARAOKE', 'dark'), dark = await open('SMIX', 'dark'), light = await open('SMIX', 'light');
  // S8.3a
  assert.equal(await css(old, '.row', 'backgroundColor'), 'rgb(17, 17, 25)');
  assert.equal(await css(dark, '.row', 'backgroundColor'), 'rgb(17, 24, 29)');
  assert.equal(await css(light, '.row', 'backgroundColor'), 'rgb(255, 255, 255)');
  // S8.3b
  const main = require('fs').readFileSync(path.join(__dirname, '..', 'main', 'main.js'), 'utf8');
  for (const page of ['medialib.html', 'kmix.html']) assert.ok(main.includes("w.webContents.on('did-finish-load', settingsSkinPush);\n  w.loadURL('http://127.0.0.1:' + server.port + '/ui/" + page), 'thiếu đẩy giao diện khi mở ' + page);
  assert.ok(main.includes("w.webContents.on('did-finish-load', settingsSkinPush);\n    w.loadURL(settingsWin.pageUrl"), 'thiếu đẩy giao diện khi mở Cài đặt');
  for (const p of [old, dark, light]) await p.evaluate(() => { const d = document.createElement('div'); d.innerHTML = '<button class="tbtn" aria-pressed="true" id="k1">A</button><button class="cellbtn on" id="k2"><span class="t">B</span></button>'; document.getElementById('app').prepend(d); });
  assert.equal(await css(dark, '#k1', 'borderTopColor'), 'rgb(255, 138, 31)');
  assert.equal(await css(dark, '#k2', 'backgroundColor'), 'rgb(34, 197, 94)');
  assert.equal(await css(light, '#k2', 'color'), 'rgb(255, 255, 255)');
  assert.equal(await css(old, '#k2', 'backgroundColor'), 'rgb(46, 125, 50)');
  // cỡ/bố cục không đổi so với bản cũ
  const box = p => p.evaluate(() => ['.row', '#k1', '#k2', '#status'].map(s => { const r = document.querySelector(s).getBoundingClientRect(); return [r.x, r.y, r.width, r.height].map(Math.round).join(','); }));
  assert.deepStrictEqual(await box(dark), await box(old));
  await dark.screenshot({ path: '/tmp/k-dark.png' }); await light.screenshot({ path: '/tmp/k-light.png' });
  //@@MORE
  assert.deepStrictEqual(errors, []);
  await b.close(); console.log('kmix-std-ui-test OK');
})().catch(e => { console.error(e); process.exit(1); });
