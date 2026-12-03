'use strict';
// GĐ17.4 (giao diện) — tv.html: clip có zoneId nằm đúng hình chữ nhật của vùng (theo % khung), object-fit cover; clip không zoneId / id lạ / canvas Tự động = toàn khung như cũ;
// đổi vùng (led-output) đặt lại ngay lớp đang chiếu, không dựng lại video, không phát lệnh lên main (R11). Chromium thật + main giả.
const { chromium } = require('playwright');
const path = require('path'), assert = require('assert');

(async () => {
  const browser = await chromium.launch(), errors = [];
  const page = await browser.newPage({ viewport: { width: 1920, height: 1080 } });
  page.on('pageerror', e => errors.push(String(e)));
  await page.addInitScript(() => {
    const h = {}; window.__sent = [];
    window.__emit = (c, d) => (h[c] || []).forEach(f => f(d));
    window.ytp = { on: (c, f) => { (h[c] = h[c] || []).push(f); }, send: (c, d) => window.__sent.push([c, d]), call: async () => null };
    const png = c => { const cv = document.createElement('canvas'); cv.width = cv.height = 8; const x = cv.getContext('2d'); x.fillStyle = c; x.fillRect(0, 0, 8, 8); return cv.toDataURL('image/png'); };
    window.__img = { red: png('#f00'), green: png('#0f0'), blue: png('#00f') };
  });
  await page.goto('file://' + path.join(__dirname, '..', 'renderer', 'tv.html')); await page.waitForTimeout(250);
  const emit = (ch, d) => page.evaluate(([c, x]) => window.__emit(c, x), [ch, d]);
  const clip = async (id, color, extra) => ({ id, name: id, kind: 'image', path: 'x', loop: true, audio: false, url: await page.evaluate(k => window.__img[k], color), ...(extra || {}) });
  const rect = id => page.evaluate(i => { const l = document.querySelector('#mixbox .mx-layer[data-clip="' + i + '"]'); if (!l) return null; const r = l.getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height, zone: l.dataset.zone || '', fit: getComputedStyle(l.firstElementChild).objectFit }; }, id);
  const near = (a, b, m) => assert.ok(Math.abs(a - b) < 0.6, m + ': ' + a + ' ≈ ' + b);
  const eff = (w, h, zones) => ({ effective: { canvas: { mode: 'custom', w, h }, zones, mapId: 'm' } });
  const Z = (id, x, y, w, h) => ({ id, name: id, x, y, w, h });

  // 1) canvas 1920×1080 (khung = cửa sổ), 2 vùng cánh trái/phải; clip có zoneId vào đúng vùng
  await emit('led-output', eff(1920, 1080, [Z('trai', 0, 0, 480, 1080), Z('phai', 1440, 0, 480, 1080), Z('giua', 480, 270, 960, 540)]));
  await emit('mixer', { type: 'cut', clip: await clip('a', 'red', { zoneId: 'trai' }) }); await page.waitForTimeout(150);
  let r = await rect('a'); near(r.x, 0, 'trái x'); near(r.y, 0, 'trái y'); near(r.w, 480, 'trái w'); near(r.h, 1080, 'trái h'); assert.equal(r.zone, 'trai'); assert.equal(r.fit, 'cover', 'object-fit cover');
  await emit('mixer', { type: 'cut', clip: await clip('b', 'green', { zoneId: 'phai' }) }); await page.waitForTimeout(150);
  r = await rect('b'); near(r.x, 1440, 'phải x'); near(r.w, 480, 'phải w'); assert.equal(await rect('a'), null, 'cut dọn lớp cũ');
  await emit('mixer', { type: 'cut', clip: await clip('c', 'blue', { zoneId: 'giua' }) }); await page.waitForTimeout(150);
  r = await rect('c'); near(r.x, 480, 'giữa x'); near(r.y, 270, 'giữa y'); near(r.w, 960, 'giữa w'); near(r.h, 540, 'giữa h');

  // 2) không zoneId / zoneId lạ (vùng đã xoá) = toàn khung như cũ
  await emit('mixer', { type: 'cut', clip: await clip('d', 'red') }); await page.waitForTimeout(150);
  r = await rect('d'); near(r.x, 0, 'd x'); near(r.w, 1920, 'd toàn khung w'); near(r.h, 1080, 'd toàn khung h'); assert.equal(r.zone, '');
  await emit('mixer', { type: 'cut', clip: await clip('e', 'red', { zoneId: 'khong-co' }) }); await page.waitForTimeout(150);
  r = await rect('e'); near(r.w, 1920, 'zoneId lạ -> toàn khung'); assert.equal(r.zone, '');

  // 3) đổi vùng khi đang chiếu: đặt lại ngay, KHÔNG dựng lại lớp (cùng node), không lệnh lên main
  await emit('mixer', { type: 'cut', clip: await clip('f', 'green', { zoneId: 'giua' }) }); await page.waitForTimeout(150);
  await page.evaluate(() => { window.__node = document.querySelector('#mixbox .mx-layer[data-clip="f"]'); window.__n0 = window.__sent.length; });
  await emit('led-output', eff(1920, 1080, [Z('giua', 0, 0, 960, 540)])); await page.waitForTimeout(50);
  r = await rect('f'); near(r.x, 0, 'f x mới'); near(r.w, 960, 'f w mới'); near(r.h, 540, 'f h mới');
  assert.equal(await page.evaluate(() => window.__node === document.querySelector('#mixbox .mx-layer[data-clip="f"]')), true, 'không dựng lại lớp');
  assert.equal(await page.evaluate(() => window.__sent.length === window.__n0), true, 'không gửi lệnh lên main');
  // vùng bị xoá khỏi Map đang chiếu -> toàn khung; về Tự động cũng toàn khung
  await emit('led-output', eff(1920, 1080, [Z('khac', 0, 0, 100, 100)])); r = await rect('f'); near(r.w, 1920, 'vùng bị xoá -> toàn khung');
  await emit('led-output', eff(1920, 1080, [Z('giua', 480, 270, 960, 540)])); r = await rect('f'); near(r.w, 960, 'vùng quay lại -> đặt lại');
  await emit('led-output', { effective: { canvas: { mode: 'auto' }, zones: [] } }); r = await rect('f'); near(r.w, 1920, 'canvas Tự động -> toàn khung'); assert.equal(r.zone, '');

  // 4) canvas custom nhỏ hơn cửa sổ (1280×384, #stage sát góc): vùng tính theo % của #stage
  await emit('led-output', eff(1280, 384, [Z('phai', 960, 0, 320, 384)]));
  await emit('mixer', { type: 'cut', clip: await clip('g', 'blue', { zoneId: 'phai' }) }); await page.waitForTimeout(150);
  r = await rect('g'); near(r.x, 960, 'g x'); near(r.w, 320, 'g w'); near(r.h, 384, 'g h');

  // 5) take có chuyển cảnh Fade vào vùng: lớp mới vẫn nằm đúng vùng; dữ liệu vùng lạ không gây lỗi
  await emit('mixer', { type: 'take', clip: await clip('h', 'red', { zoneId: 'phai' }), trans: { type: 'fade', ms: 300 } }); await page.waitForTimeout(120);
  r = await rect('h'); near(r.x, 960, 'h x (đang Fade)'); near(r.w, 320, 'h w (đang Fade)'); await page.waitForTimeout(450);
  for (const bad of [null, undefined, {}, { effective: null }, { effective: { canvas: { mode: 'custom', w: 1280, h: 384 }, zones: 'x' } }, { effective: { canvas: { mode: 'custom', w: 1280, h: 384 }, zones: [null, 5, { id: 1 }, Z('phai', NaN, 0, 1, 1)] } }]) await emit('led-output', bad);
  r = await rect('h'); near(r.w, 1280, 'vùng hỏng hết -> toàn khung #stage');
  assert.deepEqual(errors, [], 'không lỗi JS: ' + errors.join('; '));
  await browser.close();
  console.log('17.4 tv.html clip theo vùng (đúng hình chữ nhật theo %, cover, zoneId lạ/Tự động = toàn khung, đổi vùng đặt lại ngay không dựng lại, qua Fade, dữ liệu hỏng): đạt');
})().catch(e => { console.error(e); process.exit(1); });
