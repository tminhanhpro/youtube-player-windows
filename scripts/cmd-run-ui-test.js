'use strict';
// S11.7m (Chromium thật, main giả) — khung Console ẩn đèn GHI/LIVE và công tắc Tự chạy: nút trên thanh phải báo đang chạy. Chạy: node scripts/cmd-run-ui-test.js
const assert = require('assert');
const { chromium, open } = require('./_layout-ui-helper');
const shot = process.env.SHOT;
(async () => {
  const browser = await chromium.launch(), errors = [];
  for (const [width, height] of [[1920, 1080], [1366, 768]]) {
    const page = await open(browser, 'FULL', null, { width, height }, errors);
    const get = id => page.evaluate(id => { const b = document.getElementById(id), r = b.getBoundingClientRect(), bar = document.querySelector('header.top');
      return { run: b.classList.contains('run'), wait: b.classList.contains('run-wait'), text: b.lastChild.textContent, title: b.title, shown: r.width > 0 && r.right <= innerWidth + 1, over: bar.scrollWidth > bar.clientWidth + 1 }; }, id);
    const base = {};
    for (const id of ['cmdRec', 'cmdLive', 'cmdReplay', 'cmdAuto']) { base[id] = await get(id); assert.equal(base[id].run, false, id + ' lúc đầu'); }
    const rec = ms => page.evaluate(ms => { window.__rs = ms === null ? { running: false } : { running: true, ms }; recInst = { state: () => window.__rs, stop: async () => {} }; recTick(); }, ms);
    const live = (on, st) => page.evaluate(([on, st]) => { window.__ls = on ? { running: true, ms: 1000 } : { running: false }; lvSt = st; lvInst = { state: () => window.__ls, stop: async () => {} }; lvMenuSub(); }, [on, st]);

    await rec(65000); await page.waitForTimeout(100);
    let s = await get('cmdRec'); assert.ok(s.run && s.shown && !s.over, width + ' ghi: ' + JSON.stringify(s)); assert.equal(s.text, 'Đang ghi'); assert.ok(s.title.includes('01:05'), s.title);
    await rec(66000); await page.waitForTimeout(100); assert.ok((await get('cmdRec')).title.includes('01:06'), 'giờ ghi chạy');
    await live(true, { status: 'live', liveMs: 5000 }); await page.waitForTimeout(100); s = await get('cmdLive'); assert.ok(s.run && !s.wait && !s.over, JSON.stringify(s)); assert.equal(s.text, 'Đang LIVE');
    await live(true, { status: 'retrying' }); await page.waitForTimeout(100); s = await get('cmdLive'); assert.ok(s.wait && !s.over, JSON.stringify(s)); assert.equal(s.text, 'Đang nối lại');
    await rec(null); await live(false, null); await page.waitForTimeout(100);
    for (const id of ['cmdRec', 'cmdLive']) { s = await get(id); assert.deepEqual([s.run, s.text, s.title], [false, base[id].text, base[id].title], id + ' trở lại'); }

    await page.evaluate(() => (window.__on.autorun || []).forEach(f => f({ running: true, total: 3, index: 0, source: 'list' }))); await page.waitForTimeout(100);
    s = await get('cmdAuto'); assert.ok(s.run && !s.over, 'Tự chạy: ' + JSON.stringify(s));
    await page.evaluate(() => (window.__on.autorun || []).forEach(f => f({ running: false, total: 0, index: -1 }))); await page.waitForTimeout(100); assert.equal((await get('cmdAuto')).run, false);
    await page.evaluate(() => { rpInst = { state: () => ({ running: true }), stop: async () => {} }; rpMenuSub(); }); await page.waitForTimeout(100);
    assert.ok((await get('cmdReplay')).run, 'Replay');
    if (shot && width === 1366) { await rec(65000); await live(true, { status: 'live', liveMs: 5000 }); await page.waitForTimeout(150); await page.screenshot({ path: shot, clip: { x: 0, y: 0, width, height: 130 } }); }
    await page.close();
  }
  await browser.close();
  assert.deepEqual(errors, [], errors.join(' | '));
  console.log('cmd-run-ui-test: OK');
})().catch(e => { console.error(e.message || e); process.exit(1); });
