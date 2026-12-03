'use strict';
// GĐ19.1 (giao diện) — Sóng màu chạy thật trong Chromium: canvas 960×540 phóng to phủ khung 1920×1080, có hình (không đồng màu), hình ĐỔI theo thời gian,
// FPS đo được ≥ 25 và ≤ 30,5, màu chủ đạo ảnh hưởng màu vẽ, tạm dừng thì đứng hình, destroy gỡ sạch canvas và không còn hẹn khung, không lỗi JS.
const { chromium } = require('playwright');
const path = require('path'), assert = require('assert');

(async () => {
  const browser = await chromium.launch(), errors = [];
  const page = await browser.newPage({ viewport: { width: 1920, height: 1080 } }); page.on('pageerror', e => errors.push(String(e))); page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
  await page.setContent('<html><body style="margin:0;background:#000"><div id="c" style="position:relative;width:1920px;height:1080px"></div></body></html>');
  await page.addScriptTag({ path: path.join(__dirname, '..', 'renderer', 'fx-gen.js') });
  const sample = () => page.evaluate(() => { const c = document.querySelector('canvas.fxgen'), d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; let h = 0, sum = 0; const seen = new Set(); for (let i = 0; i < d.length; i += 4 * 97) { h = (h * 31 + d[i] + d[i + 1] * 3 + d[i + 2] * 7) | 0; seen.add((d[i] >> 4) + ',' + (d[i + 1] >> 4) + ',' + (d[i + 2] >> 4)); sum += d[i] + d[i + 1] + d[i + 2]; } return { h, colors: seen.size, sum }; });

  await page.evaluate(() => { window.__m = window.ytpFx.mount(document.getElementById('c'), 'wave', { color: '#18a0ff', speed: 1 }); });
  const geo = await page.evaluate(() => { const c = document.querySelector('canvas.fxgen'), r = c.getBoundingClientRect(); return { w: c.width, h: c.height, rw: Math.round(r.width), rh: Math.round(r.height), n: document.querySelectorAll('canvas.fxgen').length }; });
  assert.deepEqual(geo, { w: 960, h: 540, rw: 1920, rh: 1080, n: 1 }, 'canvas 960×540 phóng to phủ khung 1920×1080, một canvas');
  const a = await sample(); assert.ok(a.colors >= 6, 'có hình nhiều sắc độ, không đồng màu (được ' + a.colors + ')');
  await page.waitForTimeout(2600);
  const b = await sample(); assert.notEqual(a.h, b.h, 'hình đổi theo thời gian');
  const inf = await page.evaluate(() => window.__m.info());
  assert.ok(inf.fps >= 25 && inf.fps <= 30.5, 'FPS đo được trong khoảng 25–30,5 (được ' + inf.fps + ')'); assert.equal(inf.cap, 30); assert.equal(inf.error, ''); assert.equal(inf.running, true);
  // màu chủ đạo: đỏ thì kênh đỏ nổi hơn xanh dương; xanh dương thì ngược lại
  const dom = async color => { await page.evaluate(c => window.__m.setOpts({ color: c, speed: 1 }), color); await page.waitForTimeout(250); return page.evaluate(() => { const c = document.querySelector('canvas.fxgen'), d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; let r = 0, b = 0; for (let i = 0; i < d.length; i += 4 * 53) { r += d[i]; b += d[i + 2]; } return { r, b }; }); };
  const red = await dom('#ff2020'), blue = await dom('#2040ff'); assert.ok(red.r > red.b, 'màu chủ đạo đỏ -> đỏ nhiều hơn xanh dương'); assert.ok(blue.b > blue.r, 'màu chủ đạo xanh -> xanh dương nhiều hơn đỏ');
  // tạm dừng = đứng hình; tiếp tục = chạy lại
  await page.evaluate(() => window.__m.pause()); await page.waitForTimeout(150); const p1 = await sample(); await page.waitForTimeout(500); const p2 = await sample(); assert.equal(p1.h, p2.h, 'tạm dừng thì đứng hình');
  await page.evaluate(() => window.__m.resume()); await page.waitForTimeout(500); const p3 = await sample(); assert.notEqual(p2.h, p3.h, 'tiếp tục thì chạy lại');
  // id lạ -> null, không thêm canvas
  const bad = await page.evaluate(() => [window.ytpFx.mount(document.getElementById('c'), 'khong-co', {}), document.querySelectorAll('canvas.fxgen').length]); assert.deepEqual(bad, [null, 1], 'id lạ: không dựng gì');
  // destroy gỡ sạch + không còn vẽ
  const gone = await page.evaluate(async () => { const m = window.__m, n = m.info().frames; m.destroy(); await new Promise(r => setTimeout(r, 300)); return { canvases: document.querySelectorAll('canvas.fxgen').length, same: m.info().frames === n, running: m.info().running }; });
  assert.deepEqual(gone, { canvases: 0, same: true, running: false }, 'destroy: gỡ canvas, dừng vẽ');
  // 19.2–19.3: từng hiệu ứng chạy 2 giây trong Chromium thật: có hình, hình đổi theo thời gian, FPS ≥ 25, không lỗi
  const ids = await page.evaluate(() => window.ytpFx.list().map(x => x.id)); assert.deepEqual(ids, ['wave', 'grid', 'plasma', 'aurora', 'stars', 'petals', 'sakura', 'hearts']);
  const fpsOf = {};
  for (const id of ids) {
    await page.evaluate(i => { window.__m = window.ytpFx.mount(document.getElementById('c'), i, { color: '#18a0ff', speed: 1 }); }, id);
    const g = await page.evaluate(() => { const c = document.querySelector('canvas.fxgen'), r = c.getBoundingClientRect(); return [c.width, c.height, Math.round(r.width), Math.round(r.height)]; });
    assert.deepEqual(g, id === 'plasma' ? [160, 90, 1920, 1080] : [960, 540, 1920, 1080], id + ': cỡ canvas + phóng to phủ khung');
    const s1 = await sample(); assert.ok(s1.colors >= 4, id + ': có hình (được ' + s1.colors + ' sắc độ)');
    await page.waitForTimeout(2200); const s2 = await sample(); assert.notEqual(s1.h, s2.h, id + ': hình đổi theo thời gian');
    const f = await page.evaluate(() => window.__m.info()); assert.ok(f.fps >= 25 && f.fps <= 30.5 && f.error === '', id + ': FPS ' + f.fps + ' trong 25–30,5'); fpsOf[id] = f.fps;
    await page.evaluate(() => window.__m.destroy());
    assert.equal(await page.evaluate(() => document.querySelectorAll('canvas.fxgen').length), 0, id + ': destroy gỡ sạch');
  }
  assert.deepEqual(errors, [], 'không lỗi JS');
  await browser.close();
  console.log('19.3 giao diện 8 hiệu ứng LED FX trong Chromium (cỡ canvas, hình đổi theo thời gian, FPS ' + JSON.stringify(fpsOf) + ' trong 25–30; Sóng màu: màu chủ đạo, tạm dừng/tiếp tục, destroy sạch): đạt');
})().catch(e => { console.error(e); process.exit(1); });
