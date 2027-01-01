'use strict';
// S4.4 — ô có clip ở Console: đủ nút, ảnh ít nút hơn, Lặp gọi clipUpdate, ✕ phải bấm 2 lần (main giả).
const fs = require('fs'), path = require('path'), assert = require('assert');
const { chromium } = require('playwright');
(async () => {
  const s = fs.readFileSync(path.join(__dirname, 'master-pop-ui-test.js'), 'utf8');
  const clips = "if (m === 'clipsList') { const sl = new Array(16).fill(null); sl[0] = { id: 'k1', type: 'local', name: 'Video cưới', loop: false, audio: true }; sl[1] = { id: 'k2', type: 'image', name: 'Ảnh' }; return { tabs: [{ id: 't1', name: 'Tab 1', color: '#e53935', slots: sl, count: 2, missingCount: 0 }], max: { tabs: 8, slots: 16 } }; }\n        if (m === 'initial')";
  const init = s.slice(s.indexOf('addInitScript(') + 14, s.indexOf('\n  });\n  await page.goto') + 4).replace("return 'KARAOKE'", "return 'FULL'").replace("if (m === 'initial')", () => clips);
  const b = await chromium.launch(), p = await b.newPage({ viewport: { width: 1920, height: 1080 } }), errors = [];
  p.on('pageerror', e => errors.push(String(e)));
  await p.addInitScript(eval('(' + init + ')'));
  await p.goto('file://' + path.join(__dirname, '..', 'renderer', 'dashboard.html'));
  await p.waitForTimeout(700); await p.evaluate(() => window.__push()); await p.waitForTimeout(400);
  const c0 = '#clipGrid [data-slot="0"] ', c1 = '#clipGrid [data-slot="1"] ';
  for (const sel of ['.cx-t1', '.cx-t4', '.cgo', '.cx-cut', '.cx-loop', '.cx-pause', '.cx-audio', '.cx-pv', '.csrc', '.cx-del']) assert.ok(await p.isVisible(c0 + sel), sel);
  assert.strictEqual(await p.locator(c1 + '.cx-loop').count(), 0);
  const count = n => p.evaluate(x => window.__calls.filter(c => c[0] === x).length, n);
  // S4.7: rê chuột vào từng nút nhỏ thì hiện chú thích
  for (const sel of ['.cx-t1', '.cx-t2', '.cx-t3', '.cx-t4', '.cgo', '.cx-cut', '.cmore', '.cx-loop', '.cx-audio', '.cx-pv', '.csrc', '.cx-del']) {
    await p.mouse.move(2, 2); await p.hover(c0 + sel); await p.waitForTimeout(550);
    assert.ok(((await p.locator('#sTip').textContent()) || '').trim(), 'chú thích ' + sel);
  }
  await p.mouse.move(2, 2);
  // S5.1: hộp Cài đặt nguồn không che Preview, ô tự lên Preview, ✕ đóng hộp
  const before = await count('clipTake');
  await p.click(c0 + '.csrc'); await p.waitForTimeout(300);
  assert.strictEqual(await count('clipTake'), before + 1, 'mở hộp thì lên Preview');
  const [d, pv] = [await p.locator('.dlg.clipsrc').boundingBox(), await p.locator('#ledPrev').boundingBox()];
  assert.ok(d.x >= pv.x + pv.width || d.y >= pv.y + pv.height, 'hộp che Preview ' + JSON.stringify([d, pv]));
  assert.ok(d.x + d.width <= 1920 && d.y >= 0 && d.y + d.height <= 1080, 'hộp nằm trong cửa sổ');
  await p.screenshot({ path: '/tmp/s51.png' });
  await p.click('#csClose'); assert.strictEqual(await p.locator('.dlg.clipsrc').count(), 0);
  await p.mouse.move(2, 2);
  // S4.4b: nút Dừng khoá khi clip chưa ở Preview/LED; vào Preview thì bấm được, lệnh 'hold' đổi nhãn
  assert.ok(await p.isDisabled(c0 + '.cx-pause'));
  await p.evaluate(() => window.onMixerCmd({ type: 'preview', clip: { id: 'k1', kind: 'video', url: '' } })); await p.waitForTimeout(100);
  await p.click(c0 + '.cx-pause'); assert.strictEqual(await count('clipHold'), 1);
  await p.evaluate(() => window.onMixerCmd({ type: 'hold', id: 'k1', on: true, target: 'preview' })); await p.waitForTimeout(100);
  assert.strictEqual((await p.textContent(c0 + '.cx-pause')).trim(), 'Tiếp');
  await p.click(c0 + '.cx-loop'); assert.strictEqual(await count('clipUpdate'), 1);
  // S4.4c: mỗi nút gọi đúng hành vi
  for (const [sel, how] of [['.cgo', 'take'], ['.cx-cut', 'cut'], ['.cx-pv', 'preview'], ['.cx-t2', 'preview']]) {
    const n = await count('clipTake'); await p.click(c0 + sel); await p.waitForTimeout(150);
    assert.strictEqual(await count('clipTake'), n + 1, sel);
    assert.deepStrictEqual(await p.evaluate(() => window.__calls.filter(c => c[0] === 'clipTake').pop()[1]), ['k1', how], sel);
  }
  assert.ok(await p.evaluate(() => window.__calls.some(c => JSON.stringify(c).includes('setTbarActive'))), 'T-bar 2');
  await p.click(c0 + '.cx-audio'); await p.waitForTimeout(100); assert.strictEqual(await count('clipUpdate'), 2, 'Tiếng');
  await p.click(c0 + '.cx-del'); assert.strictEqual(await count('clipClear'), 0);
  await p.screenshot({ path: '/tmp/s.png' });
  await p.click(c0 + '.cx-del'); assert.strictEqual(await count('clipClear'), 1);
  assert.deepStrictEqual(errors, []);
  await b.close();
  console.log('clip-card-ui-test OK');
})().catch(e => { console.error(e); process.exit(1); });
