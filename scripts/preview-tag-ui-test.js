'use strict';
// S3.6b — nhãn dưới Preview: «SOI PROGRAM» khi clip ở Preview đang chiếu trên LED, «MUTED» khi clip câm.
const path = require('path'), assert = require('assert');
const { chromium } = require('playwright');

(async () => {
  const browser = await chromium.launch(), errors = [];
  const page = await browser.newPage(); page.on('pageerror', e => errors.push(String(e)));
  await page.setContent('<!doctype html><body class="console"><div id="ledPrev"><video></video></div></body>');
  await page.evaluate(() => {
    Object.defineProperty(document.querySelector('video'), 'duration', { get: () => 10 });
    window.ledOn = 'K'; window.ledProg = null; window.ledPrevClip = { id: 'a' };
    window.bridge = { call: async () => null, on: () => {} };
  });
  await page.addScriptTag({ path: path.join(__dirname, '..', 'renderer', 'console.js') });
  const tag = async (on, prog, muted) => {
    await page.evaluate(([o, p, m]) => { window.ledOn = o; window.ledProg = p && { id: p }; document.querySelector('video').muted = m; }, [on, prog, muted]);
    await page.waitForTimeout(400);
    return page.textContent('#pvTag');
  };
  assert.equal(await tag('K', null, false), '');
  assert.equal(await tag('CLIP', 'a', false), 'SOI PROGRAM');
  assert.equal(await tag('CLIP', 'a', true), 'SOI PROGRAM · MUTED');
  assert.equal(await tag('CLIP', 'b', true), 'MUTED');
  assert.equal(await tag('K', 'a', false), '', 'LED không chiếu clip thì không ghi SOI PROGRAM');
  assert.deepEqual(errors, []);
  await browser.close();
  console.log('S3.6b nhãn Preview: đạt');
})().catch(e => { console.error(e); process.exit(1); });
