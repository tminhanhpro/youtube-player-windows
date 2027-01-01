'use strict';
// S9.1 — menu chế độ ở FULL/SMIX, KARAOKE giữ nguyên (main giả).
const path = require('path'), assert = require('assert');
const { chromium } = require('playwright');
(async () => {
  const b = await chromium.launch(), p = await b.newPage({ viewport: { width: 1366, height: 768 } }), errors = [];
  p.on('pageerror', e => errors.push(String(e)));
  await p.addInitScript(() => { window.ytp = { on: () => () => {}, send: () => {}, call: async m => m === 'initial' ? { cats: [], favs: [], search: { results: [] } } : null }; });
  await p.goto('file://' + path.join(__dirname, '..', 'renderer', 'dashboard.html'));
  await p.waitForTimeout(600);
  const look = cls => p.evaluate(async c => {
    document.body.classList.remove('m-full', 'm-kmix', 'm-karaoke'); document.body.classList.add(c);
    await new Promise(r => setTimeout(r, 50));
    return { desc: document.querySelector('#modeMenu [data-mode=FULL] span').textContent, border: getComputedStyle(document.getElementById('modeBtn')).borderTopColor };
  }, cls);
  const full = await look('m-full'); assert.ok(full.desc.startsWith('Đầy đủ')); assert.strictEqual(full.border, 'rgb(255, 138, 31)');
  await p.click('#modeBtn');
  await p.screenshot({ path: '/tmp/mode.png' });
  await p.click('#modeBtn');
  assert.strictEqual((await look('m-kmix')).border, 'rgb(34, 197, 94)');
  const k = await look('m-karaoke'); assert.strictEqual(k.desc, 'Karaoke + hình LED'); assert.notStrictEqual(k.border, 'rgb(255, 138, 31)');
  // S9.1b: đang mở menu, tên chế độ vẫn tương phản; KARAOKE bố cục mới có viền cam + mô tả đầy đủ
  for (const cls of ['m-full', 'm-kmix']) {
    await look(cls); await p.evaluate(() => document.getElementById('modeBtn').setAttribute('aria-expanded', 'true'));
    assert.notStrictEqual(await p.evaluate(() => getComputedStyle(document.querySelector('#modeBtn b')).color), 'rgb(26, 26, 26)', cls);
    await p.evaluate(() => document.getElementById('modeBtn').setAttribute('aria-expanded', 'false'));
  }
  await p.evaluate(() => document.getElementById('karNewBtn').click());   // karnew.js giữ class «kn» theo lựa chọn này
  const kn = await look('m-karaoke'); assert.strictEqual(kn.border, 'rgb(255, 138, 31)'); assert.ok(kn.desc.startsWith('Đầy đủ'), kn.desc);
  assert.deepStrictEqual(errors, []);
  await b.close(); console.log('modemenu-ui-test OK');
})().catch(e => { console.error(e.message); process.exit(1); });
