// S1.5: hộp mẫu mở từ ui-kit.html; ✕, «Xong», Esc đều đóng; thân cuộn khi dài; tooltip nổi trên hộp.
const assert = require('assert'), path = require('path'), os = require('os'), { chromium } = require('playwright');
(async () => {
  const b = await chromium.launch(), p = await b.newPage({ viewport: { width: 900, height: 600 } }), errors = [];
  p.on('pageerror', e => errors.push(String(e)));
  await p.goto('file://' + path.join(__dirname, '../renderer/ui-kit.html'));
  const n = () => p.locator('dialog.s-dlg[open]').count();
  for (const close of [() => p.click('.s-dlg [aria-label="Đóng"]'), () => p.click('.s-dlg-ok'), () => p.keyboard.press('Escape')]) {
    await p.click('#openDlg'); assert.strictEqual(await n(), 1); await close(); assert.strictEqual(await n(), 0);
  }
  await p.click('#openDlg'); assert.strictEqual(await p.textContent('.s-dlg .s-pill'), 'Video');
  await p.hover('.s-dlg .s-slider button'); await p.waitForTimeout(550); assert.strictEqual(await p.locator('dialog > .s-tip').count(), 1);
  await p.screenshot({ path: path.join(os.tmpdir(), 'ui-dialog.png') });
  await p.keyboard.press('Escape'); assert.strictEqual(await n(), 0);
  await p.click('#openAlert'); assert.strictEqual(await p.textContent('.s-dlg-title'), 'SLED Control Center'); await p.click('.s-dlg-ok'); assert.strictEqual(await n(), 0);
  await p.evaluate(() => SUI.dialog({ title: 'Dài', body: 'dòng\n'.repeat(100) }));
  assert.ok(await p.evaluate(() => { const m = document.querySelector('.s-dlg-body'), r = document.querySelector('.s-dlg-ok').getBoundingClientRect(); return m.scrollHeight > m.clientHeight && r.bottom <= innerHeight; }));
  assert.deepStrictEqual(errors, []); await b.close(); console.log('ui-dialog-test: đạt');
})().catch(e => { console.error(e.message.split('\n').slice(0, 8).join('\n')); process.exit(1); });
