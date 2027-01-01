// S1.1: FULL/SMIX lấy màu từ ui-tokens.css; KARAOKE không đổi (Chromium, bridge giả).
const assert = require('assert'), path = require('path'), { chromium } = require('playwright');
(async () => {
  const b = await chromium.launch(), p = await b.newPage();
  await p.addInitScript(() => { window.ytp = { on: () => () => {}, send() {}, call: async () => null }; });
  await p.goto('file://' + path.join(__dirname, '../renderer/dashboard.html')); await p.waitForTimeout(600);
  const read = (mode, theme) => p.evaluate(([m, t]) => {
    document.body.classList.remove('m-full', 'm-kmix', 'm-karaoke'); document.body.classList.add(m); document.documentElement.dataset.theme = t;
    const s = getComputedStyle(document.body); return ['--bg', '--panel', '--s-orange'].map(v => s.getPropertyValue(v).trim()).join(' ').trim();
  }, [mode, theme]);
  const got = {};
  for (const t of ['dark', 'light']) for (const m of ['m-full', 'm-kmix', 'm-karaoke']) got[m + ' ' + t] = await read(m, t);
  await b.close(); console.log(got);
  assert.strictEqual(got['m-full dark'], '#0a0f12 #11181d #ff8a1f'); assert.strictEqual(got['m-kmix dark'], got['m-full dark']);
  assert.strictEqual(got['m-full light'], '#eef2f4 #fff #b45700');
  assert.strictEqual(got['m-karaoke dark'], '#08080c #111119'.trim()); assert.strictEqual(got['m-karaoke light'], '#eef1f6 #fff');
  console.log('ui-tokens-test: đạt');
})().catch(e => { console.error(e.message.split('\n').slice(0, 8).join('\n')); process.exit(1); });
