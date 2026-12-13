'use strict';
// U7.4 (giao diện) — tv.html: clip chiếu vào vùng có `shape` thì lớp bị cắt theo hình (clip-path), vùng chữ nhật/không hình = như cũ (không clip-path);
// đổi hình khi đang chiếu đặt lại ngay (cùng node, không dựng lại); chuyển cảnh Wipe xong thì hình được trả lại; điểm ảnh ngoài hình trong suốt với chuột (elementFromPoint).
// Chromium thật + main giả, không phát lệnh lên main (R11).
const { chromium } = require('playwright');
const path = require('path'), assert = require('assert');
const ZS = require('../renderer/zoneshape');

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
  assert.equal(await page.evaluate(() => typeof window.sledZoneShape), 'object', 'tv.html nạp zoneshape.js');
  const emit = (ch, d) => page.evaluate(([c, x]) => window.__emit(c, x), [ch, d]);
  const clip = async (id, color, extra) => ({ id, name: id, kind: 'image', path: 'x', loop: true, audio: false, url: await page.evaluate(k => window.__img[k], color), ...(extra || {}) });
  const eff = (zones) => ({ effective: { canvas: { mode: 'custom', w: 1920, h: 1080 }, zones, mapId: 'm' } });
  const Z = (id, x, y, w, h, shape) => (shape ? { id, name: id, x, y, w, h, shape } : { id, name: id, x, y, w, h });
  const clipOf = id => page.evaluate(i => { const l = document.querySelector('#mixbox .mx-layer[data-clip="' + i + '"]'); return l ? getComputedStyle(l).clipPath : null; }, id);
  const page2 = await browser.newPage();   // chỉ để giải mã ảnh chụp thành điểm ảnh
  const pixel = async (x, y) => { const shot = await page.screenshot({ clip: { x, y, width: 1, height: 1 } }); return page2.evaluate(async b64 => { const img = new Image(); img.src = 'data:image/png;base64,' + b64; await img.decode(); const c = document.createElement('canvas'); c.width = c.height = 1; const g = c.getContext('2d'); g.drawImage(img, 0, 0); return Array.from(g.getImageData(0, 0, 1, 1).data).slice(0, 3); }, shot.toString('base64')); };
  const isRed = async (x, y) => { const p = await pixel(x, y); return p[0] > 200 && p[1] < 60 && p[2] < 60; };
  const isGreen = async (x, y) => { const p = await pixel(x, y); return p[1] > 200 && p[0] < 60 && p[2] < 60; };
  const nPoints = s => (/^polygon\((.+)\)$/.exec(s) || [null, ''])[1].split(',').length;

  // 1) vùng có hình: lớp có clip-path đúng hình; vùng chữ nhật / không hình: không clip-path
  await emit('led-output', eff([Z('tim', 200, 100, 600, 600, 'heart'), Z('hop', 1000, 100, 600, 600), Z('hop2', 1000, 700, 400, 300, 'rect'), Z('sao', 100, 700, 600, 300, 'star')]));
  await emit('mixer', { type: 'cut', clip: await clip('a', 'red', { zoneId: 'tim' }) }); await page.waitForTimeout(150);
  assert.equal(nPoints(await clipOf('a')), 48, 'tim: 48 đỉnh');
  assert.equal(await isRed(500, 400), true, 'giữa trái tim: có nội dung (đỏ)');
  assert.equal(await isRed(205, 105), false, 'góc trên-trái của khung (ngoài hình): không vẽ');
  assert.equal(await isRed(795, 695), false, 'góc dưới-phải của khung (ngoài hình): không vẽ');
  await emit('mixer', { type: 'cut', clip: await clip('b', 'green', { zoneId: 'hop' }) }); await page.waitForTimeout(150);
  assert.equal(await clipOf('b'), 'none', 'vùng không hình: không cắt (như cũ)'); assert.equal(await isGreen(1005, 105), true, 'góc khung vẫn có nội dung (xanh lục)');
  await emit('mixer', { type: 'cut', clip: await clip('b2', 'green', { zoneId: 'hop2' }) }); await page.waitForTimeout(150);
  assert.equal(await clipOf('b2'), 'none', 'shape: rect = không cắt');
  await emit('mixer', { type: 'cut', clip: await clip('c', 'blue') }); await page.waitForTimeout(150);
  assert.equal(await clipOf('c'), 'none', 'clip không gán vùng: toàn khung, không cắt');

  // 2) đổi hình khi đang chiếu: đặt lại ngay, KHÔNG dựng lại lớp; bỏ hình thì hết cắt
  await emit('mixer', { type: 'cut', clip: await clip('d', 'red', { zoneId: 'sao' }) }); await page.waitForTimeout(150);
  assert.equal(nPoints(await clipOf('d')), 10, 'sao: 10 đỉnh');
  await page.evaluate(() => { window.__node = document.querySelector('#mixbox .mx-layer[data-clip="d"]'); window.__n0 = window.__sent.length; });
  await emit('led-output', eff([Z('sao', 100, 700, 600, 300, 'hex')])); await page.waitForTimeout(50);
  assert.equal(nPoints(await clipOf('d')), 6, 'đổi sang lục giác ngay lập tức');
  assert.equal(await page.evaluate(() => window.__node === document.querySelector('#mixbox .mx-layer[data-clip="d"]')), true, 'cùng một phần tử, không dựng lại');
  await emit('led-output', eff([Z('sao', 100, 700, 600, 300)])); await page.waitForTimeout(50);
  assert.equal(await clipOf('d'), 'none', 'bỏ hình -> hết cắt');
  await emit('led-output', eff([Z('sao', 100, 700, 600, 300, 'ellipse')])); await page.waitForTimeout(50);
  assert.ok((await clipOf('d')).startsWith('ellipse('), 'elip');
  assert.equal(await page.evaluate(() => window.__sent.length), await page.evaluate(() => window.__n0), 'không phát lệnh nào lên main (R11)');

  // 3) hình lạ từ dữ liệu hỏng -> không cắt, không lỗi (R4)
  await emit('led-output', eff([Z('sao', 100, 700, 600, 300, 'khong-co-hinh-nay')])); await page.waitForTimeout(50);
  assert.equal(await clipOf('d'), 'none', 'hình lạ = chữ nhật');

  // 4) chuyển cảnh Wipe vào vùng có hình: xong thì hình được trả lại (Wipe dùng clip-path của chính lớp)
  await emit('led-output', eff([Z('tim', 200, 100, 600, 600, 'heart')]));
  await emit('mixer', { type: 'cut', clip: await clip('e', 'blue') }); await page.waitForTimeout(100);
  await emit('mixer', { type: 'take', clip: await clip('f', 'green', { zoneId: 'tim' }), trans: { type: 'wipe', dir: 'left', ms: 250 } });
  await page.waitForTimeout(900);
  assert.equal(nPoints(await clipOf('f')), 48, 'sau Wipe: lớp lại cắt theo hình trái tim');
  assert.equal(await isGreen(500, 400), true, 'sau Wipe: giữa trái tim có nội dung'); assert.equal(await isGreen(205, 105), false, 'sau Wipe: ngoài hình vẫn trong suốt');

  assert.deepEqual(errors, [], 'không lỗi JS: ' + errors.join('; '));
  await browser.close();
  console.log('U7.4 Output — vùng có hình (clip-path đúng 10 hình, chữ nhật/không hình không cắt, đổi hình tức thì không dựng lại, hình lạ an toàn, Wipe trả lại hình, R11): đạt');
})().catch(e => { console.error(e); process.exit(1); });
