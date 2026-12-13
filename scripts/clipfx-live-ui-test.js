'use strict';
// U8.6 (Chromium thật, tv.html) — sửa cài đặt nguồn của clip ĐANG CHẠY thì cửa sổ Output đổi TẠI CHỖ:
//  1) Program: lệnh 'restyle' (và 'cut' cùng clip) đổi filter/transform/âm lượng trên CHÍNH phần tử video đang chạy — không dựng lại, không về giây 0, vẫn 1 lớp;
//     clip khác / file khác = bỏ qua; đặt lại hết = trở về kiểu mặc định;
//  2) SMIX: kế hoạch vẽ cùng clip nhưng cfx mới -> lớp đổi tại chỗ (cùng phần tử, không phát lại); đổi clip thì vẫn dựng mới như cũ;
//  3) tách phông bật/tắt tại chỗ (chỉ khi máy kiểm có WebGL2; không có thì ghi chú và bỏ qua phần này).
const { chromium } = require('playwright');
const path = require('path'), assert = require('assert');

(async () => {
  const browser = await chromium.launch(), errors = [];
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  page.on('pageerror', e => errors.push(String(e)));
  await page.addInitScript(() => {
    const h = {}; window.__plan = null;
    window.__emit = (c, d) => (h[c] || []).forEach(f => f(d));
    window.ytp = { on: (c, f) => { (h[c] = h[c] || []).push(f); }, send: () => {}, call: async m => (m === 'kmixRender' ? window.__plan : null) };
    window.__mkWebm = () => new Promise(res => {
      const cv = document.createElement('canvas'); cv.width = 64; cv.height = 36; const x = cv.getContext('2d');
      const rec = new MediaRecorder(cv.captureStream(15), { mimeType: 'video/webm' }), parts = [];
      rec.ondataavailable = e => parts.push(e.data); rec.onstop = () => res(URL.createObjectURL(new Blob(parts, { type: 'video/webm' })));
      rec.start(); let n = 0; const t = setInterval(() => { x.fillStyle = n % 2 ? '#0f0' : '#f0f'; x.fillRect(0, 0, 64, 36); if (++n > 40) { clearInterval(t); rec.stop(); } }, 60);
    });
  });
  await page.goto('file://' + path.join(__dirname, '..', 'renderer', 'tv.html'));
  await page.waitForTimeout(250);
  const emit = (ch, d) => page.evaluate(([c, x]) => window.__emit(c, x), [ch, d]);
  const vurl = await page.evaluate(() => window.__mkWebm()), vurl2 = await page.evaluate(() => window.__mkWebm());
  const cfxA = { filter: 'brightness(1.5)' }, cfxB = { filter: 'brightness(0.5) hue-rotate(90deg)', transform: 'scale(2)', vol: 40 };
  const base = { id: 'c1', name: 'Nền', kind: 'video', url: vurl, loop: true, audio: true };

  // ---- 1) Program
  await emit('mixer', { type: 'cut', clip: { ...base, cfx: cfxA } });
  await page.waitForFunction(() => { const v = document.querySelector('.mx-layer>video'); return v && v.readyState >= 2 && v.currentTime > 0.3; }, null, { timeout: 8000 });
  const prog = () => page.evaluate(() => {
    const vs = [...document.querySelectorAll('.mx-layer>video')].filter(v => !v.closest('#kmixbox')), v = vs[vs.length - 1];
    if (!v) return null; if (!v.__mark) v.__mark = Math.random();
    const cs = getComputedStyle(v);
    return { n: vs.length, mark: v.__mark, t: v.currentTime, filter: cs.filter, transform: cs.transform, vol: v.volume };
  });
  const p0 = await prog(); assert.ok(p0 && /brightness\(1\.5\)/.test(p0.filter), JSON.stringify(p0));
  await emit('mixer', { type: 'restyle', clip: { ...base, cfx: cfxB } }); await page.waitForTimeout(80);
  const p1 = await prog();
  assert.equal(p1.mark, p0.mark, 'cùng phần tử video (không dựng lại)'); assert.equal(p1.n, 1, 'vẫn một lớp');
  assert.ok(p1.t >= p0.t, 'không phát lại từ đầu: ' + p0.t + ' -> ' + p1.t);
  assert.ok(/brightness\(0\.5\)/.test(p1.filter) && /hue-rotate\(90deg\)/.test(p1.filter), p1.filter); assert.ok(/^matrix\(2/.test(p1.transform), p1.transform);
  assert.ok(Math.abs(p1.vol - 0.4) < 0.02 || p1.vol < p0.vol, 'âm lượng riêng áp ngay: ' + p1.vol);
  await emit('mixer', { type: 'restyle', clip: { ...base, id: 'c9', cfx: cfxA } });
  await emit('mixer', { type: 'restyle', clip: { ...base, url: vurl2, cfx: cfxA } }); await page.waitForTimeout(60);
  assert.ok(/brightness\(0\.5\)/.test((await prog()).filter), 'clip khác / file khác: bỏ qua');
  await emit('mixer', { type: 'cut', clip: { ...base, cfx: cfxA } }); await page.waitForTimeout(80);
  const p2 = await prog(); assert.equal(p2.mark, p0.mark, 'cut cùng clip: không dựng lại'); assert.ok(/brightness\(1\.5\)/.test(p2.filter), 'cut cùng clip cũng áp cfx mới');
  await emit('mixer', { type: 'restyle', clip: { ...base } }); await page.waitForTimeout(60);
  const p3 = await prog(); assert.equal(p3.filter, 'none'); assert.equal(p3.transform, 'none'); assert.equal(p3.mark, p0.mark);
  await emit('mixer', { type: 'toK', trans: { type: 'cut', ms: 0 } }); await page.waitForTimeout(100);

  // ---- 2) SMIX
  await emit('mode', 'SMIX').catch(() => {});
  const plan = cfx => ({ active: true, layers: [{ id: 'L1', index: 0, state: 'play', opacity: 1, blend: 'normal', clip: { ...base, id: 'k1', cfx } }] });
  await emit('kmix-render', plan(cfxA));
  await page.waitForFunction(() => { const v = document.querySelector('#kmixbox video'); return v && v.readyState >= 2 && v.currentTime > 0.3; }, null, { timeout: 8000 });
  const kx = () => page.evaluate(() => { const v = document.querySelector('#kmixbox video'); if (!v) return null; if (!v.__mark) v.__mark = Math.random(); const cs = getComputedStyle(v); return { mark: v.__mark, t: v.currentTime, filter: cs.filter, n: document.querySelectorAll('#kmixbox video').length }; });
  const k0 = await kx(); assert.ok(/brightness\(1\.5\)/.test(k0.filter), k0.filter);
  await emit('kmix-render', plan(cfxB)); await page.waitForTimeout(80);
  const k1 = await kx(); assert.equal(k1.mark, k0.mark, 'SMIX: cùng phần tử video'); assert.ok(k1.t >= k0.t, 'SMIX: không phát lại'); assert.ok(/brightness\(0\.5\)/.test(k1.filter), k1.filter); assert.equal(k1.n, 1);
  await emit('kmix-render', plan(cfxB)); await page.waitForTimeout(60);
  assert.equal((await kx()).mark, k0.mark, 'vẽ lại cùng kế hoạch: không đổi gì');
  await emit('kmix-render', plan(null)); await page.waitForTimeout(60);
  assert.equal((await kx()).filter, 'none', 'SMIX: đặt lại hết');

  // ---- 3) tách phông bật/tắt tại chỗ
  const gl2 = await page.evaluate(() => !!document.createElement('canvas').getContext('webgl2'));
  if (!gl2) console.log('  (bỏ qua phần tách phông: máy kiểm không có WebGL2)');
  else {
    const key = { on: true, type: 'color', color: '#00ff00', thresh: 0.18, soft: 0.12, spill: 0.5 };
    await emit('kmix-render', plan({ key })); await page.waitForTimeout(150);
    let s = await page.evaluate(() => ({ c: document.querySelectorAll('#kmixbox canvas.mx-key').length, vis: getComputedStyle(document.querySelector('#kmixbox video')).visibility }));
    assert.equal(s.c, 1, 'bật tách phông tại chỗ: có canvas'); assert.equal(s.vis, 'hidden');
    assert.equal((await kx()).mark, k0.mark, 'bật tách phông: không dựng lại video');
    await emit('kmix-render', plan(null)); await page.waitForTimeout(100);
    s = await page.evaluate(() => ({ c: document.querySelectorAll('#kmixbox canvas.mx-key').length, vis: getComputedStyle(document.querySelector('#kmixbox video')).visibility }));
    assert.equal(s.c, 0, 'tắt tách phông: gỡ canvas'); assert.notEqual(s.vis, 'hidden', 'video hiện lại');
  }

  assert.deepEqual(errors, [], 'không lỗi trang');
  await browser.close();
  console.log('clipfx-live-ui-test: OK');
})().catch(e => { console.error(e); process.exit(1); });
