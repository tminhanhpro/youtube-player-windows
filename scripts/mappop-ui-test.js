'use strict';
// S6.2 — bảng Map LED: trạng thái Program / Output A và 5 nút gọi đúng lệnh (main giả).
const fs = require('fs'), path = require('path'), assert = require('assert');
const { chromium } = require('playwright');
(async () => {
  const s = fs.readFileSync(path.join(__dirname, 'master-pop-ui-test.js'), 'utf8');
  const fake = "if (m === 'getLedOutput') return { active: 'Sân khấu', effective: { zones: [{ id: 'a', x: 0, y: 0, w: 10, h: 10 }], canvas: { mode: 'auto' } }, display: { w: 1920, h: 1080 } };"
    + " if (m === 'getLedTest') return { on: false, pattern: 'bars', cab: { w: 128, h: 128 }, cabMin: 32, cabMax: 512, patterns: [{ id: 'checker1px', name: 'Ô cờ' }, { id: 'cabin', name: 'Lưới' }] };"
    + " if (m === 'setScreen') return a[0];\n        if (m === 'initial')";
  const init = s.slice(s.indexOf('addInitScript(') + 14, s.indexOf('\n  });\n  await page.goto') + 4).replace("return 'KARAOKE'", "return 'FULL'").replace("if (m === 'initial')", () => fake);
  const b = await chromium.launch(), p = await b.newPage({ viewport: { width: 1366, height: 768 } }), errors = [];
  p.on('pageerror', e => errors.push(String(e)));
  await p.addInitScript(eval('(' + init + ')'));
  await p.goto('file://' + path.join(__dirname, '..', 'renderer', 'dashboard.html'));
  await p.waitForTimeout(700); await p.evaluate(() => window.__push()); await p.waitForTimeout(400);
  const calls = n => p.evaluate(x => window.__calls.filter(c => c[0] === x), n);
  const open = async () => { if (!(await p.isVisible('#s-pop-map'))) { await p.click('#mapTopBtn'); await p.waitForTimeout(150); } };
  await open();
  assert.match(await p.textContent('.mp-prog'), /đang dùng map \(1 vùng\)/);
  assert.match(await p.textContent('.mp-out'), /1920 × 1080/);
  await p.screenshot({ path: '/tmp/map.png' });
  await p.click('#mpChecker'); await p.waitForTimeout(200);
  await open(); await p.click('#mpCabin'); await p.waitForTimeout(200);
  const sc = JSON.stringify(await calls('setScreen'));
  assert.ok(sc.includes('checker1px') && sc.includes('cabin'), sc);
  await open(); await p.click('#mpBlack'); await p.waitForTimeout(200);
  assert.ok(JSON.stringify(await calls('setScreen')).includes('BLACK'), 'Blackout');
  await open(); await p.click('#mpOpen'); await p.waitForTimeout(150);
  await open(); await p.click('#mpAlign'); await p.waitForTimeout(150);
  assert.strictEqual((await calls('ledMapOpen')).length, 4);   // S10.8: Checker 1px và Số cabin cũng mở cửa sổ ở tab Hiệu chuẩn
  assert.ok(JSON.stringify(await calls('ledMapTab')).includes('cal'), 'nhảy tab');
  assert.deepStrictEqual(errors, []);
  await b.close();
  console.log('mappop-ui-test OK');
})().catch(e => { console.error(e); process.exit(1); });
