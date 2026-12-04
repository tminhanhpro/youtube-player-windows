'use strict';
// GĐ19.6 (giao diện) — LED FX trong Chromium thật, từng hiệu ứng CHẠY 2 GIÂY ở cỡ màn LED 1920×1080:
//  1) mỗi hiệu ứng × 3 bộ tuỳ chọn (mặc định · chậm 0,2× · nhanh 3× + Theo nhịp có nhịp thật): có hình, hình đổi theo thời gian, FPS ≥ 25 (≤ 30,5), không lỗi, destroy gỡ sạch;
//  2) cảnh SMIX: 4 lớp nền động chồng nhau cùng lúc (mỗi lớp một host, lớp 2–4 trộn `screen`): KHÔNG chặn theo số FPS — Chromium của môi trường test vẽ bằng CPU (không GPU), ghép 4 lớp 1080p có trộn màu chỉ ~13 FPS,
//     số đó không nói gì về máy thật có card đồ hoạ; test chỉ kiểm: không lỗi, mọi lớp đều vẽ (số khung tăng), FPS ≤ 30,5, gỡ hết thì không còn canvas/hẹn khung, và IN số FPS đo được;
//  3) cửa sổ ẩn thì dừng vẽ, hiện lại thì vẽ tiếp, không lỗi JS.
const { chromium } = require('playwright');
const path = require('path'), assert = require('assert');

(async () => {
  const browser = await chromium.launch(), errors = [];
  const page = await browser.newPage({ viewport: { width: 1920, height: 1080 } }); page.on('pageerror', e => errors.push(String(e))); page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
  await page.setContent('<html><body style="margin:0;background:#000"><div id="c" style="position:relative;width:1920px;height:1080px"></div></body></html>');
  await page.addScriptTag({ path: path.join(__dirname, '..', 'renderer', 'fx-gen.js') });
  const sample = (sel) => page.evaluate(s => { const c = document.querySelector(s || 'canvas.fxgen'), d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; let h = 0; const seen = new Set(); for (let i = 0; i < d.length; i += 4 * 97) { h = (h * 31 + d[i] + d[i + 1] * 3 + d[i + 2] * 7) | 0; seen.add((d[i] >> 4) + ',' + (d[i + 1] >> 4) + ',' + (d[i + 2] >> 4)); } return { h, colors: seen.size }; }, sel);
  const ids = await page.evaluate(() => window.ytpFx.list().map(x => x.id)); assert.equal(ids.length, 8);

  // ---- 1) từng hiệu ứng × 3 bộ tuỳ chọn, 2 giây
  const sets = [['mặc định', {}], ['chậm 0,2×', { color: '#ff8800', speed: 0.2 }], ['nhanh 3× + theo nhịp', { color: '#00ff88', speed: 3, beat: true }]], fps = {};
  for (const id of ids) for (const [label, o] of sets) {
    await page.evaluate(([i, op]) => { window.__m = window.ytpFx.mount(document.getElementById('c'), i, op); }, [id, o]);
    const a = await sample(); assert.ok(a.colors >= 3, id + ' (' + label + '): có hình (' + a.colors + ' sắc độ)');
    if (o.beat) for (let k = 1; k <= 4; k++) { await page.evaluate(n => window.__m.beat({ running: true, beat: n }), k); await page.waitForTimeout(450); } else await page.waitForTimeout(2000);
    const b = await sample(); const inf = await page.evaluate(() => window.__m.info());
    if (label !== 'chậm 0,2×') assert.notEqual(a.h, b.h, id + ' (' + label + '): hình đổi theo thời gian');
    assert.equal(inf.error, '', id + ' (' + label + '): không lỗi vẽ'); assert.ok(inf.fps >= 25 && inf.fps <= 30.5, id + ' (' + label + '): FPS ' + inf.fps + ' trong 25–30,5');
    if (o.beat) assert.ok(inf.flashes >= 1, id + ': theo nhịp có chớp sáng (' + inf.flashes + ')');
    fps[id + (o.beat ? '+b' : o.speed === 0.2 ? '-s' : '')] = inf.fps;
    await page.evaluate(() => window.__m.destroy());
    assert.equal(await page.evaluate(() => document.querySelectorAll('canvas.fxgen').length), 0, id + ': destroy gỡ sạch');
  }

  // ---- 2) cảnh SMIX: 4 lớp nền động chồng nhau, mỗi lớp một host
  await page.evaluate(() => { const c = document.getElementById('c'); for (let i = 0; i < 4; i++) { const h = document.createElement('div'); h.className = 'lay'; h.style.cssText = 'position:absolute;inset:0;mix-blend-mode:' + (i ? 'screen' : 'normal'); c.appendChild(h); } });
  await page.evaluate(([a]) => { window.__ms = [...document.querySelectorAll('.lay')].map((h, i) => window.ytpFx.mount(h, a[i], { speed: 1 })); }, [['wave', 'plasma', 'sakura', 'stars']]);
  await page.waitForTimeout(2200);
  const infos = await page.evaluate(() => window.__ms.map(m => m.info()));
  assert.equal(await page.evaluate(() => document.querySelectorAll('canvas.fxgen').length), 4, '4 lớp = 4 canvas');
  infos.forEach((f, i) => { assert.equal(f.error, '', 'lớp ' + (i + 1) + ': không lỗi'); assert.ok(f.frames >= 10, 'lớp ' + (i + 1) + ': có vẽ (' + f.frames + ' khung)'); assert.ok(f.fps > 0 && f.fps <= 30.5, 'lớp ' + (i + 1) + ': FPS ' + f.fps + ' trong (0; 30,5]'); });
  const layerFps = infos.map(f => f.fps);

  // ---- 3) cửa sổ ẩn thì dừng vẽ, hiện lại thì vẽ tiếp (gỡ bớt 3 lớp trước: một lớp ~30 FPS nên số khung đếm được không phụ thuộc máy test chậm hay nhanh)
  await page.evaluate(() => { window.__ms.slice(1).forEach(m => m.destroy()); }); await page.waitForTimeout(300);
  const f0 = (await page.evaluate(() => window.__ms[0].info())).frames;
  await page.evaluate(() => { Object.defineProperty(document, 'hidden', { configurable: true, get: () => true }); document.dispatchEvent(new Event('visibilitychange')); });
  await page.waitForTimeout(400); const f1 = (await page.evaluate(() => window.__ms[0].info())).frames; await page.waitForTimeout(500); const f2 = (await page.evaluate(() => window.__ms[0].info())).frames;
  assert.ok(f2 - f1 <= 1, 'ẩn: không vẽ thêm khung (' + (f2 - f1) + ')');
  await page.evaluate(() => { Object.defineProperty(document, 'hidden', { configurable: true, get: () => false }); document.dispatchEvent(new Event('visibilitychange')); });
  await page.waitForTimeout(600); const f3 = (await page.evaluate(() => window.__ms[0].info())).frames; assert.ok(f3 - f2 >= 5, 'hiện lại: vẽ tiếp (' + (f3 - f2) + ' khung)');

  // gỡ hết: không còn canvas, không còn vẽ
  const done = await page.evaluate(async () => { const n = window.__ms.map(m => m.info().frames); window.__ms.forEach(m => m.destroy()); await new Promise(r => setTimeout(r, 300)); return { canvases: document.querySelectorAll('canvas.fxgen').length, same: window.__ms.every((m, i) => m.info().frames === n[i]) }; });
  assert.deepEqual(done, { canvases: 0, same: true }, 'gỡ hết: không còn canvas, không còn vẽ');
  assert.deepEqual(errors, [], 'không lỗi JS');
  await browser.close();
  console.log('19.6 giao diện LED FX: 8 hiệu ứng × 3 bộ tuỳ chọn chạy 2 giây (FPS ≥ 25, hình đổi, theo nhịp chớp, gỡ sạch), 4 lớp chồng nhau cùng lúc chạy không lỗi (FPS đo được ' + JSON.stringify(layerFps) + ' — môi trường test không có GPU, không dùng làm ngưỡng), ẩn thì dừng/hiện lại thì chạy: đạt');
})().catch(e => { console.error(e); process.exit(1); });
