// S2.1: thanh cao 40 px, 3 nút gọi đúng lệnh, nội dung không tràn; không có winState thì không dựng.
const assert = require('assert'), path = require('path'), os = require('os'), { chromium } = require('playwright');
(async () => {
  const b = await chromium.launch(), errors = [];
  for (const frameless of [true, false]) {
    const p = await b.newPage({ viewport: { width: 1366, height: 768 } }); p.on('pageerror', e => errors.push(String(e)));
    await p.addInitScript(f => { window.__log = []; window.ytp = { on: () => () => {}, send() {}, call: async n => { window.__log.push(n); return n === 'winState' ? (f ? { frameless: true } : null) : n === 'getMode' ? 'FULL' : n === 'initial' ? { cats: [], favs: [], search: { query: '', results: [] } } : null; } }; }, frameless);
    await p.goto('file://' + path.join(__dirname, '../renderer/dashboard.html')); await p.waitForTimeout(500);
    assert.strictEqual(await p.locator('#titleBar').count(), frameless ? 1 : 0);
    if (!frameless) continue;
    const r = await p.evaluate(() => [titleBar.getBoundingClientRect().height, dash.getBoundingClientRect().top, dash.getBoundingClientRect().bottom, innerHeight]);
    assert.strictEqual(r[0], 40); assert.strictEqual(r[1], 40); assert.ok(r[2] <= r[3] + 0.5);
    for (const id of ['#tbMin', '#tbMax', '#tbClose']) await p.click(id);
    assert.deepStrictEqual(await p.evaluate(() => window.__log.filter(n => /^win(Min|Max|Close)$/.test(n))), ['winMin', 'winMax', 'winClose']);
    await p.screenshot({ path: path.join(os.tmpdir(), 'titlebar.png') });
  }
  assert.deepStrictEqual(errors, []); await b.close(); console.log('titlebar-ui-test: đạt');
})().catch(e => { console.error(e.message.split('\n').slice(0, 8).join('\n')); process.exit(1); });
