'use strict';
// GĐ17.5 (giao diện) — tv.html: lệnh player `screen` mode TEST vẽ test pattern đúng điểm ảnh thật trong Chromium thật (main giả).
// Kiểm: đúng cỡ canvas tuỳ chỉnh, 1 điểm ảnh = 1 điểm LED khi Scale 125%, Tự động đo theo cửa sổ và vẽ lại khi đổi cỡ, che hộp clip + hiệu ứng cổ vũ,
// trả về LIVE thì gỡ sạch, không dựng lại #vbox/<video> và không gửi lệnh nào lên main (R11).
const { chromium } = require('playwright');
const path = require('path'), fs = require('fs'), assert = require('assert');

(async () => {
  const browser = await chromium.launch(), errors = [];
  async function open(dpr, vw, vh) {
    const ctx = await browser.newContext({ viewport: { width: vw || 1920, height: vh || 1080 }, deviceScaleFactor: dpr });
    const page = await ctx.newPage(); page.on('pageerror', e => errors.push(String(e)));
    await page.addInitScript(() => {
      const h = {}; window.__sent = [];
      window.__emit = (c, d) => (h[c] || []).forEach(f => f(d));
      window.ytp = { on: (c, f) => { (h[c] = h[c] || []).push(f); }, send: (c, d) => window.__sent.push([c, d]), call: async () => null };
    });
    await page.goto('file://' + path.join(__dirname, '..', 'renderer', 'tv.html')); await page.waitForTimeout(200);
    const emit = (ch, d) => page.evaluate(([c, x]) => window.__emit(c, x), [ch, d]);
    return { ctx, page, emit };
  }
  const T = (pattern, size, cab) => ({ type: 'screen', mode: 'TEST', test: { pattern, cab: cab || { w: 128, h: 128 }, size: size || null } });
  const eff = canvas => ({ effective: { canvas, zones: [] } });
  const px = (page, x, y) => page.evaluate(([a, b]) => Array.from(document.querySelector('canvas.testpat').getContext('2d').getImageData(a, b, 1, 1).data), [x, y]);
  const cnt = page => page.evaluate(() => document.querySelectorAll('canvas.testpat').length);

  // 1) mặc định không có test pattern; vào TEST (canvas tuỳ chỉnh 1280×384, Scale 100%) vẽ đúng cỡ, sát góc trên-trái
  {
    const { ctx, page, emit } = await open(1);
    assert.equal(await cnt(page), 0, 'mặc định không có canvas test pattern');
    const keep = await page.evaluate(() => { window.__v = document.getElementById('vbox'); window.__s0 = window.__sent.length; return document.querySelectorAll('#vbox video').length; });
    await emit('led-output', eff({ mode: 'custom', w: 1280, h: 384 }));
    await emit('player', T('bars', { w: 1280, h: 384 })); await page.waitForTimeout(100);
    assert.equal(await cnt(page), 1);
    const cv = await page.evaluate(() => { const c = document.querySelector('canvas.testpat'); return { w: c.width, h: c.height }; });
    assert.deepEqual(cv, { w: 1280, h: 384 }, 'canvas đúng W×H điểm ảnh');
    let b = await page.locator('canvas.testpat').boundingBox(); assert.deepEqual([b.x, b.y, b.width, b.height], [0, 0, 1280, 384], 'sát góc trên-trái, đúng cỡ');
    assert.deepEqual(await px(page, 10, 10), [255, 255, 255, 255], 'thanh 1 trắng');
    assert.deepEqual(await px(page, 1270, 10), [0, 0, 0, 255], 'thanh 8 đen');
    assert.deepEqual(await px(page, 5 * 160 + 80, 200), [255, 0, 0, 255], 'thanh 6 đỏ');
    // che hộp clip + hiệu ứng cổ vũ trong lúc TEST
    assert.equal(await page.evaluate(() => document.getElementById('mixbox').hidden), true, 'TEST: hộp clip bị che');
    assert.equal(await page.evaluate(() => getComputedStyle(document.getElementById('fx')).visibility), 'hidden', 'TEST: hiệu ứng cổ vũ/chữ chạy ẩn');
    // đổi mẫu: vẫn chỉ MỘT canvas
    await emit('player', T('red', { w: 1280, h: 384 })); await page.waitForTimeout(60);
    assert.equal(await cnt(page), 1, 'đổi mẫu không chồng canvas'); assert.deepEqual(await px(page, 600, 100), [255, 0, 0, 255]);
    // về LIVE: gỡ sạch, hộp clip + hiệu ứng trở lại
    await emit('player', { type: 'screen', mode: 'LIVE' }); await page.waitForTimeout(60);
    assert.equal(await cnt(page), 0, 'LIVE: gỡ canvas');
    assert.equal(await page.evaluate(() => document.getElementById('mixbox').hidden), false, 'LIVE: hộp clip hiện lại');
    assert.equal(await page.evaluate(() => getComputedStyle(document.getElementById('fx')).visibility), 'visible', 'LIVE: hiệu ứng hiện lại');
    // R11
    assert.equal(await page.evaluate(() => window.__v === document.getElementById('vbox')), true, 'không dựng lại #vbox');
    assert.equal(await page.evaluate(() => document.querySelectorAll('#vbox video').length), keep, 'không thêm/bớt <video>');
    assert.equal(await page.evaluate(n => window.__sent.length - n, await page.evaluate(() => window.__s0)), 0, 'không gửi lệnh nào lên main');
    await ctx.close();
  }

  // 2) Windows Scale 125%: #stage chia dpr, canvas vẫn đúng 1280×384 điểm ảnh -> 1 điểm ảnh ảnh = 1 điểm LED; ô cờ 1 điểm ảnh xen kẽ đúng
  {
    const { ctx, page, emit } = await open(1.25);
    await emit('led-output', eff({ mode: 'custom', w: 1280, h: 384 }));
    await emit('player', T('checker1px', { w: 1280, h: 384 })); await page.waitForTimeout(100);
    const cv = await page.evaluate(() => { const c = document.querySelector('canvas.testpat'), r = c.getBoundingClientRect(); return { w: c.width, h: c.height, cssW: r.width, cssH: r.height, dpr: devicePixelRatio }; });
    assert.deepEqual([cv.w, cv.h], [1280, 384], 'Scale 125%: vẫn 1280×384 điểm ảnh');
    assert.ok(Math.abs(cv.cssW * cv.dpr - 1280) < 0.05 && Math.abs(cv.cssH * cv.dpr - 384) < 0.05, 'kích thước CSS × dpr = đúng điểm ảnh thật (Chromium làm tròn layout theo 1/64 px CSS nên cho sai số < 0,05 điểm ảnh)');
    assert.deepEqual(await px(page, 0, 0), [0, 0, 0, 255]); assert.deepEqual(await px(page, 1, 0), [255, 255, 255, 255]);
    assert.deepEqual(await px(page, 0, 1), [255, 255, 255, 255]); assert.deepEqual(await px(page, 1, 1), [0, 0, 0, 255]);
    assert.deepEqual(await px(page, 1279, 383), [0, 0, 0, 255], 'điểm cuối (1279+383 chẵn) = đen');
    await ctx.close();
  }

  // 3) Tự động: không có size -> đo cửa sổ × dpr, đổi cỡ cửa sổ thì vẽ lại
  {
    const { ctx, page, emit } = await open(1);
    await emit('player', T('cabin', null, { w: 192, h: 192 })); await page.waitForTimeout(120);
    let cv = await page.evaluate(() => { const c = document.querySelector('canvas.testpat'); return { w: c.width, h: c.height }; });
    assert.deepEqual(cv, { w: 1920, h: 1080 }, 'Tự động: đúng cỡ cửa sổ');
    assert.deepEqual(await px(page, 0, 0), [255, 59, 48, 255], 'cabin: viền ngoài đỏ ở điểm đầu');
    await page.setViewportSize({ width: 1600, height: 900 }); await page.waitForTimeout(250);
    cv = await page.evaluate(() => { const c = document.querySelector('canvas.testpat'); return { w: c.width, h: c.height }; });
    assert.deepEqual(cv, { w: 1600, h: 900 }, 'đổi cỡ cửa sổ: vẽ lại đúng cỡ mới'); assert.equal(await cnt(page), 1);
    await ctx.close();
  }

  // 4) mẫu lạ -> cabin; thiếu `test` -> màn đen, không lỗi; TEST -> BLACK/STANDBY gỡ canvas; TEST không phải LIVE nên hộp clip ẩn
  {
    const { ctx, page, emit } = await open(1);
    await emit('player', T('khong-co', { w: 640, h: 360 })); await page.waitForTimeout(80);
    assert.equal(await cnt(page), 1); assert.deepEqual(await px(page, 0, 0), [255, 59, 48, 255], 'mẫu lạ vẽ cabin');
    await emit('player', { type: 'screen', mode: 'BLACK' }); await page.waitForTimeout(60);
    assert.equal(await cnt(page), 0, 'BLACK gỡ canvas test');
    await emit('player', T('white', { w: 640, h: 360 })); await page.waitForTimeout(60);
    await emit('player', { type: 'screen', mode: 'STANDBY', bg: null }); await page.waitForTimeout(60);
    assert.equal(await cnt(page), 0, 'STANDBY gỡ canvas test');
    assert.equal(await page.evaluate(() => getComputedStyle(document.getElementById('fx')).visibility), 'visible', 'rời TEST: hiệu ứng hiện lại');
    await emit('player', { type: 'screen', mode: 'TEST' }); await page.waitForTimeout(60);   // thiếu test
    assert.equal(await cnt(page), 0, 'TEST thiếu `test`: không canvas, không lỗi');
    await ctx.close();
  }

  // 5) 9 mẫu đều vẽ được trong Chromium thật (không ném lỗi, có điểm sáng/tối đúng chỗ)
  {
    const { ctx, page, emit } = await open(1);
    for (const p of ['checker1px', 'cabin', 'bars', 'gradient', 'border', 'white', 'red', 'green', 'blue']) {
      await emit('player', T(p, { w: 640, h: 360 })); await page.waitForTimeout(40);
      assert.equal(await cnt(page), 1, p);
    }
    await emit('player', T('border', { w: 640, h: 360 })); await page.waitForTimeout(40);
    assert.deepEqual(await px(page, 0, 0), [255, 0, 0, 255], 'border: góc trên-trái đỏ'); assert.deepEqual(await px(page, 639, 0), [0, 255, 0, 255], 'góc trên-phải lục');
    assert.deepEqual(await px(page, 0, 359), [0, 0, 255, 255], 'góc dưới-trái lam'); assert.deepEqual(await px(page, 639, 359), [255, 255, 0, 255], 'góc dưới-phải vàng');
    assert.deepEqual(await px(page, 320, 1), [0, 0, 0, 255], 'border: giữa cạnh trên là điểm đen sát viền'); assert.deepEqual(await px(page, 320, 0), [255, 255, 255, 255], 'viền 1 điểm ảnh trắng');
    await emit('player', T('gradient', { w: 640, h: 360 })); await page.waitForTimeout(40);
    const g = await px(page, 0, 10), g2 = await px(page, 639, 10); assert.ok(g[0] < 10 && g2[0] > 245, 'gradient: đen -> trắng theo chiều ngang');
    await ctx.close();
  }

  // 6) dashboard cũng nạp testpat.js (khung phát nhỏ dùng chung player.js)
  assert.ok(/<script src="testpat\.js"><\/script>/.test(fs.readFileSync(path.join(__dirname, '..', 'renderer', 'dashboard.html'), 'utf8')), 'dashboard.html nạp testpat.js');
  assert.ok(/<script src="testpat\.js"><\/script>/.test(fs.readFileSync(path.join(__dirname, '..', 'renderer', 'tv.html'), 'utf8')), 'tv.html nạp testpat.js');

  assert.deepEqual(errors, [], errors.join('|'));
  await browser.close();
  console.log('17.5 tv.html test pattern (đúng cỡ điểm ảnh, Scale 125%, Tự động đo + vẽ lại, che hộp clip/hiệu ứng, gỡ sạch khi về LIVE, 9 mẫu, R11): đạt'); process.exit(0);
})().catch(e => { console.error(e); process.exit(1); });
