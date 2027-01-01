// SA.2b: ô mẫu đang nhìn thấy phải chuyển động; ô ngoài màn hình không chạy.
const path = require('path'), assert = require('assert');
const { chromium } = require('playwright');
const { Templates } = require('../main/templates');
(async () => {
  const T = new Templates({ get: (k, d) => d, set: () => {} });
  const b = await chromium.launch(), p = await b.newPage({ viewport: { width: 1280, height: 780 } }), errors = [];
  p.on('pageerror', e => errors.push(String(e)));
  await p.exposeFunction('__main', async (c, a) => c === 'tplList' ? T.list() : c === 'tplGet' ? T.get(a[0]) : c === 'tplResolve' ? T.resolveDraft(a[0]) : []);
  await p.addInitScript(() => { window.ytp = { on: () => () => {}, send: () => {}, call: (c, a) => window.__main(c, a || []) }; });
  await p.goto('file://' + path.join(__dirname, '..', 'renderer', 'tpl-editor.html'));
  await p.waitForSelector('#litems .thumb > *'); await p.waitForTimeout(1500);
  const vis = await p.$$eval('#litems .thumb', els => els.map((e, i) => { const r = e.getBoundingClientRect(), L = e.closest('#litems').getBoundingClientRect(); return r.top >= Math.max(0, L.top) && r.bottom <= Math.min(innerHeight, L.bottom) ? i : -1; }).filter(i => i >= 0));
  const still = [];
  for (const i of vis) {
    const t = p.locator('#litems .thumb').nth(i), s = [];
    for (let k = 0; k < 3; k++) { s.push((await t.screenshot()).toString('base64')); await p.waitForTimeout(400); }
    if (new Set(s).size < 2) still.push(await t.locator('..').textContent());
  }
  const total = await p.locator('#litems .thumb').count(), running = await p.$$eval('#litems .thumb', e => e.filter(x => x.children.length).length);
  console.log('nhìn thấy', vis.length, '· đang chạy', running, '/', total, '· đứng yên:', still.join(', ') || 'không');
  assert.ok(vis.length > 0 && running < total); assert.deepStrictEqual(still, []); assert.deepStrictEqual(errors, []);
  await p.screenshot({ path: '/tmp/ed.png' }); await b.close(); console.log('tpl-thumbs-ui-test: đạt');
})().catch(e => { console.error(e.message || e); process.exit(1); });
