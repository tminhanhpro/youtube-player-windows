// S1.2/S1.3: ui-kit.html hiện đủ thành phần, không lỗi trang; ảnh xem thử ghi vào /tmp.
const assert = require('assert'), path = require('path'), os = require('os'), { chromium } = require('playwright');
(async () => {
  const b = await chromium.launch(), p = await b.newPage({ viewport: { width: 900, height: 700 } }), errors = [];
  p.on('pageerror', e => errors.push(String(e)));
  await p.goto('file://' + path.join(__dirname, '../renderer/ui-kit.html'));
  assert.strictEqual(await p.locator('#buttons .s-btn').count(), 25);
  assert.strictEqual(await p.locator('#buttons .s-btn:disabled').count(), 5);
  if (await p.locator('#inputs').count()) {
    assert.strictEqual(await p.locator('#inputs .s-slider').count(), 1);
    const r = p.locator('.s-slider input[type=range]'), n = p.locator('.s-slider input[type=number]');
    await n.fill('150'); assert.strictEqual(await r.inputValue(), '150');
    await p.click('.s-slider button'); assert.strictEqual(await n.inputValue(), '100'); assert.strictEqual(await r.inputValue(), '100');
    await p.click('.s-tabs [role=tab]:nth-child(2)'); assert.strictEqual(await p.locator('.s-tabs [aria-selected=true]').textContent(), 'Màu sắc');
  }
  await p.screenshot({ path: path.join(os.tmpdir(), 'ui-kit.png'), fullPage: true });
  assert.deepStrictEqual(errors, []); await b.close(); console.log('ui-kit-test: đạt');
})().catch(e => { console.error(e.message.split('\n').slice(0, 8).join('\n')); process.exit(1); });
