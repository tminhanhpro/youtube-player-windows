// S1.6: mở / đóng / chuyển giữa các popover; Esc, bấm ngoài; «Mở menu» lưu riêng từng popover.
const assert = require('assert'), path = require('path'), os = require('os'), { chromium } = require('playwright');
(async () => {
  const b = await chromium.launch(), p = await b.newPage({ viewport: { width: 900, height: 900 } }), errors = [];
  p.on('pageerror', e => errors.push(String(e)));
  const url = 'file://' + path.join(__dirname, '../renderer/ui-kit.html');
  await p.goto(url); await p.evaluate(() => localStorage.clear()); await p.reload();
  const open = () => p.evaluate(() => [...document.querySelectorAll('.s-pop')].map(e => e.id).join()), wait = () => p.waitForTimeout(500);
  const away = () => p.mouse.move(880, 880);
  await p.hover('#popA'); await wait(); assert.strictEqual(await open(), 's-pop-popA');
  await p.hover('#popB'); await wait(); assert.strictEqual(await open(), 's-pop-popB');
  await away(); await wait(); assert.strictEqual(await open(), '');
  await p.click('#popA'); await away(); await wait(); assert.strictEqual(await open(), 's-pop-popA'); // bấm = ghim
  await p.keyboard.press('Escape'); assert.strictEqual(await open(), '');
  await p.click('#popA'); await p.mouse.click(880, 880); assert.strictEqual(await open(), '');
  await p.click('#popA'); await p.check('.s-pop input[value=context]'); await p.screenshot({ path: path.join(os.tmpdir(), 'popover.png') });
  await p.reload(); await p.hover('#popA'); await wait(); assert.strictEqual(await open(), '');
  await p.click('#popA', { button: 'right' }); assert.strictEqual(await open(), 's-pop-popA');
  await p.keyboard.press('Escape'); await away(); await p.hover('#popB'); await wait(); assert.strictEqual(await open(), 's-pop-popB'); // popB vẫn «di chuột»
  assert.deepStrictEqual(errors, []); await b.close(); console.log('popover-ui-test: đạt');
})().catch(e => { console.error(e.message.split('\n').slice(0, 8).join('\n')); process.exit(1); });
