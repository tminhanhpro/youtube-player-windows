// S1.4: tooltip hiện sau ~400 ms, thay title, giữ tên đọc cho màn hình đọc; bấm/Esc tắt; KARAOKE không đổi.
const assert = require('assert'), path = require('path'), { chromium } = require('playwright');
(async () => {
  const b = await chromium.launch(), p = await b.newPage(), errors = [];
  p.on('pageerror', e => errors.push(String(e)));
  await p.goto('file://' + path.join(__dirname, '../renderer/ui-kit.html'));
  await p.evaluate(() => document.body.insertAdjacentHTML('afterbegin', '<button id="t" title="Mở màn hình LED">⚙</button> <button id="o">khác</button>'));
  const attr = n => p.getAttribute('#t', n), tips = () => p.locator('.s-tip').count(), leave = () => p.hover('#o');
  await p.hover('#t'); assert.strictEqual(await tips(), 0); assert.strictEqual(await attr('title'), null);
  await p.waitForTimeout(550); assert.strictEqual(await p.textContent('.s-tip'), 'Mở màn hình LED');
  assert.strictEqual(await attr('aria-label'), 'Mở màn hình LED');
  await p.keyboard.press('Escape'); assert.strictEqual(await tips(), 0);
  await leave(); assert.strictEqual(await attr('title'), 'Mở màn hình LED'); assert.strictEqual(await attr('aria-label'), null);
  await p.hover('#t'); await p.waitForTimeout(550); await p.mouse.down(); assert.strictEqual(await tips(), 0); await p.mouse.up();
  await leave();
  await p.evaluate(() => { document.body.className = 'm-karaoke'; });
  await p.hover('#t'); await p.waitForTimeout(550); assert.strictEqual(await tips(), 0); assert.strictEqual(await attr('title'), 'Mở màn hình LED');
  assert.deepStrictEqual(errors, []); await b.close(); console.log('tooltip-ui-test: đạt');
})().catch(e => { console.error(e.message.split('\n').slice(0, 8).join('\n')); process.exit(1); });
