'use strict';
// S6.3 — hộp cũ dùng kiểu chuẩn ở FULL, KARAOKE giữ nguyên (main giả).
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
  const style = () => p.evaluate(() => {
    const m = document.getElementById('modal'); m.hidden = false;
    m.innerHTML = '<div class="dlg"><h2>Ghi hình</h2><p>Thử hộp</p><div class="dbtns"><button class="dbtn">Đóng</button><button class="dbtn primary">Bắt đầu</button></div></div>';
    return getComputedStyle(m.querySelector('h2')).fontSize;
  });
  assert.strictEqual(await style(), '16px');
  await p.screenshot({ path: '/tmp/dlg.png' });
  await p.evaluate(() => { document.body.classList.remove('m-full'); document.body.classList.add('m-karaoke'); });
  assert.notStrictEqual(await style(), '16px');
  assert.deepStrictEqual(errors, []);
  await b.close(); console.log('dlg-std-ui-test OK');
})().catch(e => { console.error(e); process.exit(1); });
