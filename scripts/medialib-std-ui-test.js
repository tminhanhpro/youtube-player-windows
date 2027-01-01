'use strict';
// S8.2 — Thư viện Video dùng kiểu chuẩn ở FULL/SMIX (main giả).
const path = require('path'), assert = require('assert');
const { chromium } = require('playwright');
const skin = require('../main/settingsskin').script;
const url = 'file://' + path.join(__dirname, '..', 'renderer', 'medialib.html');
(async () => {
  const b = await chromium.launch(), errors = [];
  async function open(mode, theme) {
    const p = await b.newPage({ viewport: { width: 1020, height: 660 } });
    p.on('pageerror', e => errors.push(String(e)));
    await p.addInitScript(() => { window.ytp = { on: () => () => {}, send: () => {}, call: async () => null }; });
    await p.goto(url); await p.evaluate(skin(mode, theme)); await p.waitForTimeout(250);
    return p;
  }
  const css = (p, sel, prop) => p.evaluate(([s, k]) => getComputedStyle(document.querySelector(s))[k], [sel, prop]);
  const old = await open('KARAOKE', 'dark'), full = await open('FULL', 'dark'), smix = await open('SMIX', 'light');
  // S8.2a
  assert.equal(await css(old, '#side', 'backgroundColor'), 'rgb(17, 17, 25)');
  assert.equal(await css(full, '#side', 'backgroundColor'), 'rgb(17, 24, 29)');
  assert.equal(await css(smix, '#side', 'backgroundColor'), 'rgb(255, 255, 255)');
  // S8.2b
  assert.equal(await css(full, '#bDone', 'backgroundColor'), 'rgb(255, 138, 31)');
  assert.equal(await css(full, '#sort', 'borderTopLeftRadius'), '10px');
  assert.equal(await css(old, '#sort', 'borderTopLeftRadius'), '8px');
  // S8.2c
  await full.evaluate(() => { document.getElementById('items').innerHTML = '<li id="li1" aria-selected="true"><span class="ic"></span><span class="nm">A</span></li>'; });
  assert.equal(await css(full, '#li1', 'borderTopColor'), 'rgb(255, 138, 31)');
  // S8.2d
  for (const p of [full, smix]) {
    await p.setViewportSize({ width: 760, height: 480 });
    assert.equal(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true, 'không tràn ngang');
    assert.equal(await p.evaluate(() => { const r = document.getElementById('tplStoreOpen').getBoundingClientRect(); return r.top >= 0 && r.bottom <= innerHeight && r.right <= innerWidth; }), true, 'nút Thư viện Mẫu nằm trong cửa sổ');
    await p.click('#tplStoreOpen');
    assert.equal(await css(p, '#tplRefresh', 'backgroundColor'), p === full ? 'rgb(255, 138, 31)' : 'rgb(180, 87, 0)');
    assert.equal(await css(p, '#tplStore', 'borderTopLeftRadius'), '10px');
    await p.screenshot({ path: '/tmp/ml-dlg-' + (p === full ? 'dark' : 'light') + '.png' });
    await p.click('#tplClose');
    await p.evaluate(() => { document.getElementById('camDlg').hidden = false; });
    assert.equal(await css(p, '#camOk', 'borderTopLeftRadius'), '10px');
    await p.screenshot({ path: '/tmp/ml-cam-' + (p === full ? 'dark' : 'light') + '.png' });
    await p.evaluate(() => { document.getElementById('camDlg').hidden = true; });
  }
  //@@MORE
  assert.deepStrictEqual(errors, []);
  await b.close(); console.log('medialib-std-ui-test OK');
})().catch(e => { console.error(e); process.exit(1); });
