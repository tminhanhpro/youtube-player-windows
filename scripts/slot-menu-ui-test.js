'use strict';
// S4.3 — ô trống ở Console mở menu 4 nguồn; chọn camera gọi clipSetCam (main giả, camera giả).
const fs = require('fs'), path = require('path'), assert = require('assert');
const { chromium } = require('playwright');
(async () => {
  const s = fs.readFileSync(path.join(__dirname, 'master-pop-ui-test.js'), 'utf8');
  const init = s.slice(s.indexOf('addInitScript(') + 14, s.indexOf('\n  });\n  await page.goto') + 4).replace("return 'KARAOKE'", "return 'FULL'")
    .replace("if (m === 'initial')", "if (m === 'clipsList') return { tabs: [{ id: 't1', name: 'Tab 1', color: '#e53935', slots: new Array(16).fill(null), count: 0, missingCount: 0 }], max: { tabs: 8, slots: 16 } };\n        if (m === 'initial')");
  const b = await chromium.launch(), p = await b.newPage({ viewport: { width: 1920, height: 1080 } }), errors = [];
  p.on('pageerror', e => errors.push(String(e)));
  await p.addInitScript(eval('(' + init + ')'));
  await p.addInitScript(() => Object.defineProperty(navigator, 'mediaDevices', { value: { enumerateDevices: async () => [{ kind: 'videoinput', deviceId: 'cam1', label: 'Webcam' }], addEventListener() {} } }));
  await p.goto('file://' + path.join(__dirname, '..', 'renderer', 'dashboard.html'));
  await p.waitForTimeout(700); await p.evaluate(() => window.__push()); await p.waitForTimeout(400);
  const cell = '#clipGrid [data-slot="2"]';
  await p.click(cell);
  assert.strictEqual(await p.locator('#slotMenu button').count(), 4);
  await p.keyboard.press('Escape');
  assert.strictEqual(await p.locator('#slotMenu').count(), 0);
  await p.click(cell); await p.click('#slotMenu button:nth-child(2)'); await p.click('#slotMenu button');
  assert.deepStrictEqual(await p.evaluate(() => window.__calls.find(c => c[0] === 'clipSetCam')[1]), ['t1', 2, 'cam1', 'Webcam']);
  // S4.3b: file, Template, LED FX gọi đúng đường thêm cũ cho đúng tab + ô
  for (const [n, fn] of [[1, 'clipPickInto'], [3, 'tplPickInto'], [4, 'fxPickInto']]) {
    await p.evaluate(f => { window.__pick = null; window[f] = (...a) => { window.__pick = a; }; }, fn);
    await p.click(cell); await p.click('#slotMenu button:nth-child(' + n + ')');
    assert.deepStrictEqual(await p.evaluate(() => window.__pick), ['t1', 2], fn);
  }
  assert.deepStrictEqual(errors, []);
  await b.close();
  console.log('slot-menu-ui-test OK');
})().catch(e => { console.error(e); process.exit(1); });
