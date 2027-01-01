'use strict';
// T1.4: mất loa -> video clip có tiếng bị tạm dừng + câm (kể cả clip dựng sau); video không tiếng vẫn chạy; nhả ra thì chạy tiếp.
const path = require('path'), assert = require('assert');
const { chromium } = require('playwright');
(async () => {
  const browser = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] });
  const page = await browser.newPage(), errors = [];
  page.on('pageerror', e => errors.push(String(e)));
  await page.setContent('<!doctype html><body><div id="prog" style="position:fixed;inset:0"></div></body>');
  for (const f of ['mixer.js', 'ledout.js']) await page.addScriptTag({ path: path.join(__dirname, '..', 'renderer', f) });
  await page.evaluate(async () => {
    window.__webm = await new Promise(res => {
      const cv = document.createElement('canvas'); cv.width = 64; cv.height = 36; const x = cv.getContext('2d');
      const rec = new MediaRecorder(cv.captureStream(15), { mimeType: 'video/webm' }), parts = [];
      rec.ondataavailable = e => parts.push(e.data); rec.onstop = () => res(URL.createObjectURL(new Blob(parts, { type: 'video/webm' })));
      rec.start(); let n = 0; const t = setInterval(() => { x.fillStyle = 'hsl(' + (n * 30) + ',90%,50%)'; x.fillRect(0, 0, 64, 36); if (++n > 20) { clearInterval(t); rec.stop(); } }, 60);
    });
    window.led = createLedOut({ mixbox: document.getElementById('prog'), role: 'program' });
  });
  const take = (id, audio) => page.evaluate(([i, a]) => window.led.onMixer({ type: 'take', clip: { id: i, name: i, kind: 'video', path: 'x', loop: true, audio: a, url: window.__webm }, trans: { type: 'cut', ms: 0 } }), [id, audio]);
  const v = () => page.evaluate(() => { const e = [...document.querySelectorAll('video')].pop(); return { paused: e.paused, muted: e.muted }; });
  await take('a', true); await page.waitForTimeout(500);
  assert.deepEqual(await v(), { paused: false, muted: false });
  await page.evaluate(() => window.led.setHold(true)); await page.waitForTimeout(100);
  assert.deepEqual(await v(), { paused: true, muted: true });
  await take('b', true); await page.waitForTimeout(500);
  assert.deepEqual(await v(), { paused: true, muted: true }, 'clip dựng sau cũng bị giữ');
  await page.evaluate(() => window.led.setHold(false)); await page.waitForTimeout(400);
  assert.deepEqual(await v(), { paused: false, muted: false });
  await page.evaluate(() => window.led.setHold(true));
  await take('c', false); await page.waitForTimeout(500);
  assert.deepEqual(await v(), { paused: false, muted: true }, 'video không tiếng vẫn chạy hình');
  assert.deepEqual(errors, []);
  // T2.1: dừng mọi âm thanh -> câm nhưng hình vẫn chạy; đưa lại clip đó thì có tiếng
  await page.evaluate(() => window.led.setHold(false)); await take('d', true); await page.waitForTimeout(500);
  await page.evaluate(() => window.led.silence());
  assert.deepEqual(await v(), { paused: false, muted: true });
  await take('d', true); await page.waitForTimeout(200);
  assert.deepEqual(await v(), { paused: false, muted: false });
  console.log('sinklost-clip-ui-test: đạt');
  await browser.close();
})().catch(e => { console.error(e); process.exit(1); });
