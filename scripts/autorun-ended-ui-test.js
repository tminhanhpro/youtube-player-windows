'use strict';
// GĐ21A.2 — renderer/mixer.js báo `onEnded` trong Chromium thật: chỉ video KHÔNG lặp đang lên sóng, đúng một lần; video lặp / ảnh / lớp đã bị thay / role preview thì không báo.
const path = require('path'), assert = require('assert');
const { chromium } = require('playwright');

(async () => {
  const browser = await chromium.launch(), errors = [];
  const page = await browser.newPage({ viewport: { width: 640, height: 360 } });
  page.on('pageerror', e => errors.push(String(e)));
  await page.setContent('<!doctype html><html><body style="margin:0;background:#222"><div id="prog" style="position:fixed;inset:0"></div><div id="prev" style="position:fixed;left:0;top:0;width:160px;height:90px"></div></body></html>');
  await page.addScriptTag({ path: path.join(__dirname, '..', 'renderer', 'mixer.js') });
  await page.evaluate(async () => {
    window.__ended = []; window.__pvEnded = [];
    window.__mkWebm = () => new Promise(res => {
      const cv = document.createElement('canvas'); cv.width = 64; cv.height = 36; const x = cv.getContext('2d');
      const rec = new MediaRecorder(cv.captureStream(15), { mimeType: 'video/webm' }), parts = [];
      rec.ondataavailable = e => parts.push(e.data); rec.onstop = () => res(URL.createObjectURL(new Blob(parts, { type: 'video/webm' })));
      rec.start(); let n = 0; const t = setInterval(() => { x.fillStyle = 'hsl(' + (n * 30) + ',90%,50%)'; x.fillRect(0, 0, 64, 36); if (++n > 8) { clearInterval(t); rec.stop(); } }, 60);
    });
    window.__v = await window.__mkWebm();
    window.mx = createMixer(document.getElementById('prog'), { role: 'program', muted: true, onEnded: c => window.__ended.push(c.id) });
    window.pv = createMixer(document.getElementById('prev'), { role: 'preview', onEnded: c => window.__pvEnded.push(c.id) });
  });
  const take = (id, loop) => page.evaluate(([i, l]) => window.mx.apply({ type: 'take', clip: Object.assign({ id: i, name: i, kind: 'video', path: 'x', loop: l, audio: false }, { url: window.__v }), trans: { type: 'cut', ms: 0 } }), [id, loop]);
  const ended = () => page.evaluate(() => window.__ended.slice());

  // 1) video không lặp: chạy hết thì báo đúng một lần, đúng id
  await take('v1', false); await page.waitForTimeout(2500);
  assert.deepEqual(await ended(), ['v1'], 'video không lặp chạy hết -> onEnded đúng một lần');
  await page.waitForTimeout(800); assert.deepEqual(await ended(), ['v1'], 'không báo lặp lại');
  // 2) video lặp: không bao giờ hết
  await take('v2', true); await page.waitForTimeout(2500);
  assert.deepEqual(await ended(), ['v1'], 'video lặp vòng không báo ended');
  // 3) clip đã bị thay trước khi hết: không báo (chỉ lớp đang lên sóng được báo)
  await page.evaluate(() => { window.__ended.length = 0; });
  await take('v3', false); await page.waitForTimeout(150);
  await page.evaluate(() => window.mx.apply({ type: 'cut', clip: { id: 'img', name: 'img', kind: 'image', path: 'x', loop: true, audio: false, url: 'data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7' } })); await page.waitForTimeout(2500);
  assert.deepEqual(await ended(), [], 'lớp video đã bị thay bằng ảnh thì không báo ended');
  // 4) về Karaoke giữa chừng: không báo
  await take('v4', false); await page.waitForTimeout(150); await page.evaluate(() => window.mx.apply({ type: 'toK', trans: { type: 'cut', ms: 0 } })); await page.waitForTimeout(2500);
  assert.deepEqual(await ended(), [], 'về Karaoke trước khi hết thì không báo');
  // 5) role preview không báo (chỉ program được nhận onEnded)
  await page.evaluate(() => window.pv.apply({ type: 'preview', clip: { id: 'pv1', name: 'pv1', kind: 'video', path: 'x', loop: false, audio: false, url: window.__v } })); await page.waitForTimeout(2500);
  assert.deepEqual(await page.evaluate(() => window.__pvEnded.slice()), [], 'khung Preview không báo ended');
  // 6) không đưa onEnded thì như cũ, không lỗi
  await page.evaluate(() => { const d = document.createElement('div'); d.style.cssText = 'position:fixed;inset:0'; document.body.appendChild(d); window.m2 = createMixer(d, { role: 'program', muted: true }); window.m2.apply({ type: 'take', clip: { id: 'x1', name: 'x1', kind: 'video', path: 'x', loop: false, audio: false, url: window.__v }, trans: { type: 'cut', ms: 0 } }); });
  await page.waitForTimeout(2500);
  assert.deepEqual(errors, [], 'không có lỗi trang: ' + errors.join('; '));
  await browser.close();
  console.log('21A.2 renderer báo ended (Chromium thật): video không lặp chạy hết -> đúng một lần; video lặp / lớp đã bị thay / về Karaoke / Preview / không có onEnded thì không báo: đạt');
})().catch(e => { console.error(e); process.exit(1); });
