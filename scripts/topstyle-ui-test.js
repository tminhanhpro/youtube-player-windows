// S2.3: nhãn nằm dưới icon, thanh trên không tràn ở 1920 và 1366; KARAOKE không đổi kiểu.
const assert = require('assert'), path = require('path'), os = require('os'), { chromium } = require('playwright');
(async () => {
  const b = await chromium.launch(), errors = [];
  for (const [mode, w, h] of [['FULL', 1920, 1080], ['FULL', 1366, 768], ['SMIX', 1920, 1080], ['SMIX', 1366, 768], ['KARAOKE', 1920, 1080]]) {
    const p = await b.newPage({ viewport: { width: w, height: h } }); p.on('pageerror', e => errors.push(String(e)));
    await p.addInitScript(m => { window.ytp = { on: () => () => {}, send() {}, call: async n => n === 'getMode' ? m : n === 'initial' ? { cats: [], favs: [], search: { query: '', results: [] } } : null }; }, mode);
    await p.goto('file://' + path.join(__dirname, '../renderer/dashboard.html')); await p.waitForTimeout(800);
    const r = await p.evaluate(() => {
      const g = document.getElementById(document.body.classList.contains('m-karaoke') ? 'gear' : 'cmdMore'), i = g.querySelector('.ic').getBoundingClientRect(), e = g.querySelector('em,span+span').getBoundingClientRect();
      const out = [...document.querySelectorAll('header.top>*,header.top .tools>*,header.top .mcgrp>*')].filter(x => getComputedStyle(x).position !== 'fixed' && getComputedStyle(x).position !== 'absolute' && x.getBoundingClientRect().right > innerWidth + 1).map(x => x.id || x.className);
      return { compact: document.querySelector("header.top").classList.contains("tb-compact"), below: e.height > 0 && e.top >= i.bottom - 2, label: getComputedStyle(g.querySelector('em,span+span')).display, out };
    });
    await p.screenshot({ path: path.join(os.tmpdir(), `top-${mode}-${w}.png`), clip: { x: 0, y: 0, width: w, height: 80 } });
    if (mode === 'KARAOKE') { assert.strictEqual(r.label, 'none'); continue; }
    if (w > 1700 && !r.compact) assert.ok(r.below, mode + w + ': nhãn dưới icon'); assert.deepStrictEqual(r.out, [], mode + w + ' tràn');
  }
  assert.deepStrictEqual(errors, []); await b.close(); console.log('topstyle-ui-test: đạt');
})().catch(e => { console.error(e.message.split('\n').slice(0, 10).join('\n')); process.exit(1); });
