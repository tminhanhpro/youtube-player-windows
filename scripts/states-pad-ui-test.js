'use strict';
// S11.1c — câu hướng dẫn khi Preview / lưới ô trống; hết trống thì ẩn (main giả).
const fs = require('fs'), path = require('path'), assert = require('assert');
const { chromium } = require('playwright');
(async () => {
  const s = fs.readFileSync(path.join(__dirname, 'master-pop-ui-test.js'), 'utf8');
  const clips = "if (m === 'clipsList') return { tabs: [{ id: 't1', name: 'Tab 1', color: '#e53935', slots: new Array(16).fill(null), count: 0, missingCount: 0 }], max: { tabs: 8, slots: 16 } };\n        if (m === 'initial')";
  const init = s.slice(s.indexOf('addInitScript(') + 14, s.indexOf('\n  });\n  await page.goto') + 4).replace("return 'KARAOKE'", "return 'FULL'").replace("if (m === 'initial')", () => clips);
  const b = await chromium.launch(), p = await b.newPage({ viewport: { width: 1920, height: 1080 } }), errors = [];
  p.on('pageerror', e => errors.push(String(e)));
  await p.addInitScript(eval('(' + init + ')'));
  await p.goto('file://' + path.join(__dirname, '..', 'renderer', 'dashboard.html'));
  await p.waitForTimeout(700); await p.evaluate(() => window.__push()); await p.waitForTimeout(400);
  const after = sel => p.evaluate(x => getComputedStyle(document.querySelector(x), '::after').content, sel);
  assert.ok((await after('#ledPrev')).includes('Chưa có clip ở Preview'));
  assert.ok((await after('#clipBox')).includes('Các ô còn trống'));
  await p.screenshot({ path: '/tmp/empty.png' });
  await p.evaluate(() => window.onMixerCmd({ type: 'preview', clip: { id: 'x', name: 'Thử', kind: 'video', url: '' } })); await p.waitForTimeout(200);
  assert.ok(!(await after('#ledPrev')).includes('Chưa có clip'));
  assert.deepStrictEqual(errors, []);
  await b.close();
  console.log('states-pad-ui-test OK');
})().catch(e => { console.error(e); process.exit(1); });
