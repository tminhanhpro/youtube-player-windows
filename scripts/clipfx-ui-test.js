'use strict';
// U8.1 (Chromium thật) — khung kết xuất chung: bộ vẽ Preview/Program (createMixer, cũng là nền của từng lớp SMIX) áp `cfx` của clip lên chính phần tử media.
// Không có cfx = như cũ (lấp đầy, không filter/transform/cắt). Chưa vẽ tách phông (U8.5). Không cần Electron.
const path = require('path'), assert = require('assert');
const { chromium } = require('playwright');
const R = f => path.join(__dirname, '..', 'renderer', f);
const PNG = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';

(async () => {
  const browser = await chromium.launch(), errors = [];
  const page = await browser.newPage({ viewport: { width: 800, height: 450 } });
  page.on('pageerror', e => errors.push(String(e)));
  await page.setContent('<!doctype html><body style="margin:0"><div id="box" style="position:relative;width:640px;height:360px;background:#222"></div></body>');
  for (const f of ['zoneshape.js', 'clipfx-render.js', 'mixer.js']) await page.addScriptTag({ path: R(f) });
  const style = (sel = '#box .mx-layer>img, #box .mx-layer>video') => page.evaluate(sel => {
    const e = [...document.querySelectorAll(sel)].pop(); if (!e) return null;   // lớp dựng sau cùng (lớp chờ tải nằm sau lớp đang hiện)
    const cs = getComputedStyle(e);
    return { tag: e.tagName, fit: cs.objectFit, filter: cs.filter, transform: cs.transform, clipPath: cs.clipPath, volume: e.tagName === 'VIDEO' ? e.volume : null };
  }, sel);
  const show = clip => page.evaluate(c => { window.__mx = window.__mx || window.createMixer(document.getElementById('box'), { role: 'preview' }); window.__mx.apply({ type: 'preview', clip: c }); }, clip);
  const base = { id: 'k1', name: 'a', kind: 'image', loop: true, audio: false, url: PNG };

  // 1) không cfx: như cũ
  await show(base); await page.waitForTimeout(150);
  let s = await style(); assert.ok(s, 'có lớp hình');
  assert.equal(s.fit, 'cover'); assert.equal(s.filter, 'none'); assert.equal(s.transform, 'none'); assert.equal(s.clipPath, 'none');

  // 2) có cfx: fit + màu + vị trí + cắt đều lên phần tử hình
  await show({ ...base, id: 'k2', cfx: { fit: 'contain', filter: 'brightness(1.2) hue-rotate(30deg)', transform: 'translate(10%, 0%) rotate(15deg) scale(1.5)', clipPath: 'inset(5% 0% 0% 10%)' } }); await page.waitForTimeout(150);
  s = await style();
  assert.equal(s.fit, 'contain'); assert.ok(/brightness\(1\.2\)/.test(s.filter) && /hue-rotate\(30deg\)/.test(s.filter), s.filter);
  assert.notEqual(s.transform, 'none'); assert.ok(/^matrix\(/.test(s.transform), s.transform); assert.ok(/inset\(/.test(s.clipPath), s.clipPath);
  await show({ ...base, id: 'k3', cfx: { fit: 'stretch' } }); await page.waitForTimeout(150);
  assert.equal((await style()).fit, 'fill', 'stretch = object-fit: fill');

  // 3) chuỗi CSS lạ bị bỏ (không tin dữ liệu)
  await show({ ...base, id: 'k4', cfx: { filter: 'url(http://x/y.svg#f)', transform: 'blur(9px)', clipPath: 'circle(10px)' } }); await page.waitForTimeout(150);
  s = await style(); assert.equal(s.filter, 'none'); assert.equal(s.transform, 'none'); assert.equal(s.clipPath, 'none');

  // 4) quay lại clip không cfx: không dính kiểu của clip trước (lớp dựng mới)
  await show({ ...base, id: 'k5' }); await page.waitForTimeout(150);
  s = await style(); assert.equal(s.fit, 'cover'); assert.equal(s.filter, 'none'); assert.equal(s.transform, 'none');

  // 5) âm lượng riêng của ô nhân vào âm lượng của bộ vẽ (video; chỉ cần phần tử được dựng, file không có thật cũng được)
  await page.evaluate(() => { window.__mx.setMonitor(true); });
  await show({ id: 'v1', name: 'v', kind: 'video', loop: true, audio: true, url: 'http://127.0.0.1:9/none.mp4', cfx: { vol: 40 } });
  s = await style('#box .mx-layer>video'); assert.ok(s && s.tag === 'VIDEO', 'lớp video'); assert.ok(Math.abs(s.volume - 0.4) < 0.01, 'vol 40 → 0,4 (được ' + s.volume + ')');
  await show({ id: 'v2', name: 'v', kind: 'video', loop: true, audio: true, url: 'http://127.0.0.1:9/none2.mp4' });
  s = await style('#box .mx-layer>video'); assert.ok(Math.abs(s.volume - 1) < 0.01, 'không có vol → 1 (được ' + s.volume + ')');

  assert.deepEqual(errors, [], 'không lỗi trang: ' + errors.join(' | '));
  await browser.close();
  console.log('clipfx-ui-test OK');
})().catch(e => { console.error(e); process.exit(1); });
