'use strict';
// U19.1 (Chromium thật) — nút kính lúp phóng to khung Program (#vbox) và Preview (#ledPrev) ở FULL/SMIX:
// bấm → khung nổi giữa màn hình đúng tỉ lệ + nền tối; Esc / bấm nền / bấm lại nút → thu nhỏ; chỉ một khung phóng một lúc; KARAOKE không có nút (R15);
// không đổi chỗ node (video không dừng), Preview để lại chỗ trống đúng cỡ; phím tắt khác (F) vẫn chạy; đổi cỡ cửa sổ vẫn vừa màn; không gửi lệnh nào; không lỗi JS.
const path = require('path'), assert = require('assert');
const { chromium } = require('playwright');
(async () => {
  const browser = await chromium.launch(), errors = [];
  async function open(mode, vp) {
    const page = await browser.newPage({ viewport: vp || { width: 1920, height: 1080 } });
    page.on('pageerror', e => errors.push(String(e)));
    await page.addInitScript(mode => {
      const handlers = {}; window.__sends = []; window.__calls = [];
      window.__emit = (ch, d) => (handlers[ch] || []).forEach(h => h(d));
      window.ytp = {
        on: (ch, cb) => { (handlers[ch] = handlers[ch] || []).push(cb); return () => {}; }, send: (ch, d) => { window.__sends.push([ch, d]); },
        call: async m => {
          window.__calls.push(m);
          if (m === 'initial') return { cats: [], favs: [], search: { version: 1, query: '', source: 'tv', results: [], hasMore: false, page: 0, loading: false, error: null } };
          if (m === 'getMode') return mode;
          if (m === 'bannerInit') return { list: [], cur: null, colors: ['#ffffff'] };
          if (m === 'sfxList' || m === 'dlIds') return [];
          if (m === 'getLedDrawer') return true;
          return null;
        }
      };
    }, mode);
    await page.goto('file://' + path.join(__dirname, '..', 'renderer', 'dashboard.html')); await page.waitForTimeout(500);
    return page;
  }
  const rect = (page, sel) => page.evaluate(s => { const r = document.querySelector(s).getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height }; }, sel);
  const near = (a, b, t, m) => assert.ok(Math.abs(a - b) <= t, (m || '') + ' ' + a.toFixed(2) + ' ≠ ' + b.toFixed(2));
  const shadeOn = page => page.evaluate(() => !document.getElementById('zoomShade').hidden);
  const zoomed = page => page.evaluate(() => [...document.querySelectorAll('.zoomed')].map(e => e.id));
  const openDrawer = async page => { if (await page.evaluate(() => document.getElementById('ledPanel').hidden)) { await page.click('#ledToggle'); await page.waitForTimeout(150); } };

  // ---- FULL ----
  const page = await open('FULL'); await openDrawer(page);
  assert.equal(await page.isVisible('#zoomProg'), true, 'FULL: có nút phóng Program'); assert.equal(await page.isVisible('#zoomPrev'), true, 'FULL: có nút phóng Preview');
  assert.equal(await shadeOn(page), false); assert.deepEqual(await zoomed(page), []);
  const prog0 = await rect(page, '#vbox'), prev0 = await rect(page, '#ledPrev'), kids0 = await page.evaluate(() => document.getElementById('ledPrev').parentNode.children.length);
  const vbNode = await page.evaluate(() => { const v = document.getElementById('vbox'); window.__vb = v; return v.parentNode.id; });

  // Program: bấm → khung phóng giữa màn, đúng tỉ lệ, nền tối
  await page.click('#zoomProg'); await page.waitForTimeout(120);
  assert.deepEqual(await zoomed(page), ['vbox']); assert.equal(await shadeOn(page), true);
  let r = await rect(page, '#vbox'); near(r.x + r.w / 2, 960, 2, 'canh giữa ngang'); near(r.y + r.h / 2, 540, 2, 'canh giữa dọc'); near(r.w / r.h, prog0.w / prog0.h, 0.02, 'giữ tỉ lệ Program'); assert.ok(r.w > prog0.w * 2 && r.h > prog0.h * 2, 'to hơn hẳn khung nhỏ');
  assert.ok(r.w <= 1920 && r.h <= 1080, 'vừa màn');
  assert.equal(await page.getAttribute('#zoomProg', 'aria-pressed'), 'true'); assert.ok((await page.getAttribute('#zoomProg', 'title')).includes('Thu nhỏ'));
  assert.equal(await page.evaluate(() => window.__vb === document.getElementById('vbox') && document.getElementById('vbox').parentNode.id), vbNode, 'không đổi chỗ node (video không dừng)');
  assert.equal(await page.evaluate(() => getComputedStyle(document.getElementById('zoomShade'),'::after').content.includes('Esc')), true, 'nền ghi hướng dẫn Esc');
  // Esc thu nhỏ, trả đúng cỡ + focus về nút
  await page.keyboard.press('Escape'); await page.waitForTimeout(100);
  assert.deepEqual(await zoomed(page), []); assert.equal(await shadeOn(page), false); r = await rect(page, '#vbox'); near(r.w, prog0.w, 1.5, 'về cỡ cũ'); near(r.h, prog0.h, 1.5);
  assert.equal(await page.evaluate(() => document.activeElement.id), 'zoomProg', 'focus về nút kính lúp'); assert.equal(await page.getAttribute('#zoomProg', 'aria-pressed'), 'false');

  // Preview: bấm → phóng; để lại chỗ trống; Bàn LED không nhảy
  await page.click('#zoomPrev'); await page.waitForTimeout(120);
  assert.deepEqual(await zoomed(page), ['ledPrev']); r = await rect(page, '#ledPrev'); near(r.x + r.w / 2, 960, 2); near(r.y + r.h / 2, 540, 2); near(r.w / r.h, prev0.w / prev0.h, 0.02, 'giữ tỉ lệ Preview'); assert.ok(r.w > prev0.w * 1.5, 'to hơn khung Preview (khung Console vốn đã lớn)');
  assert.equal(await page.locator('.zoomph').count(), 1, 'có chỗ giữ chỗ'); const ph = await rect(page, '.zoomph'); near(ph.w, prev0.w, 1.5); near(ph.h, prev0.h, 1.5);
  // bấm nền → thu nhỏ, chỗ giữ chỗ biến mất, số con của ngăn như cũ
  await page.mouse.click(30, 30); await page.waitForTimeout(100);
  assert.deepEqual(await zoomed(page), []); assert.equal(await page.locator('.zoomph').count(), 0); assert.equal(await page.evaluate(() => document.getElementById('ledPrev').parentNode.children.length), kids0); r = await rect(page, '#ledPrev'); near(r.w, prev0.w, 1.5); near(r.x, prev0.x, 1.5); near(r.y, prev0.y, 1.5, 'Preview về đúng chỗ cũ');

  // bấm lại chính nút → thu nhỏ; chỉ một khung phóng một lúc
  await page.click('#zoomProg'); await page.waitForTimeout(80); assert.deepEqual(await zoomed(page), ['vbox']);
  await page.click('#zoomProg'); await page.waitForTimeout(80); assert.deepEqual(await zoomed(page), [], 'bấm lại nút = thu nhỏ');
  await page.click('#zoomProg'); await page.waitForTimeout(80);
  await page.evaluate(() => document.getElementById('zoomPrev').click()); await page.waitForTimeout(100);   // nút Preview bị nền che → gọi bằng mã; dù sao chỉ còn MỘT khung phóng
  assert.deepEqual(await zoomed(page), ['ledPrev'], 'chỉ một khung phóng một lúc'); assert.equal(await page.locator('.zoomph').count(), 1);
  await page.keyboard.press('Escape'); await page.waitForTimeout(80); assert.deepEqual(await zoomed(page), []);

  // đổi cỡ cửa sổ khi đang phóng: vẫn vừa màn, vẫn giữa
  await page.click('#zoomProg'); await page.waitForTimeout(80);
  await page.setViewportSize({ width: 1280, height: 720 }); await page.waitForTimeout(150);
  r = await rect(page, '#vbox'); assert.ok(r.w <= 1280 && r.h <= 720 && r.x >= 0 && r.y >= 0, 'vừa cửa sổ nhỏ ' + JSON.stringify(r)); near(r.x + r.w / 2, 640, 2); near(r.y + r.h / 2, 360, 2);
  await page.keyboard.press('Escape'); await page.setViewportSize({ width: 1920, height: 1080 }); await page.waitForTimeout(100);

  // phím khác vẫn chạy khi đang phóng (không nuốt hết phím): phím L mở Long View
  await page.click('#zoomProg'); await page.waitForTimeout(60);
  await page.keyboard.press('l'); await page.waitForTimeout(100); assert.equal(await page.evaluate(() => !document.getElementById('lvPop').hidden), true, 'phím L vẫn mở Long View khi đang phóng');
  await page.keyboard.press('l'); await page.keyboard.press('Escape'); await page.waitForTimeout(80); assert.deepEqual(await zoomed(page), []);

  // tỉ lệ LED dẹt 10:3 (outputs.js thật): khung phóng giữ đúng tỉ lệ dẹt, không bị méo về 16:9
  const outputs = require('../main/outputs'), cv = { mode: 'custom', w: 1280, h: 384 };
  await page.evaluate(i => window.__emit('led-output', i), { canvas: cv, maps: [], active: '', effective: outputs.effective(cv, [], ''), presets: outputs.PRESETS, minZone: outputs.MIN_ZONE, scale: { scaleFactor: 1, warn: null }, size: outputs.sizeSource(cv, [], ''), presetId: null }); await page.waitForTimeout(150);
  const wide = await rect(page, '#vbox'); near(wide.w / wide.h, 1280 / 384, 0.05, 'khung nhỏ đã dẹt'); await page.click('#zoomProg'); await page.waitForTimeout(100); r = await rect(page, '#vbox');
  near(r.w / r.h, wide.w / wide.h, 0.05, 'tỉ lệ dẹt giữ nguyên khi phóng'); near(r.x + r.w / 2, 960, 2); near(r.y + r.h / 2, 540, 2); assert.ok(r.w > wide.w * 2); await page.keyboard.press('Escape'); await page.waitForTimeout(80);
  await page.evaluate(i => window.__emit('led-output', i), { canvas: { mode: 'auto' }, maps: [], active: '', effective: outputs.effective({ mode: 'auto' }, [], ''), presets: outputs.PRESETS, minZone: outputs.MIN_ZONE, scale: { scaleFactor: 1, warn: null }, size: outputs.sizeSource({ mode: 'auto' }, [], ''), presetId: null });

  // không gửi lệnh nào
  assert.equal(await page.evaluate(() => (window.__sends.concat(window.__calls)).filter(x => /zoom/i.test(String(x))).length), 0, 'kính lúp không gửi lệnh nào về main');
  await page.close();

  // ---- SMIX: Program có nút, Preview (Bàn LED, chỉ FULL) không thấy ----
  const sm = await open('SMIX'); assert.equal(await sm.isVisible('#zoomProg'), true, 'SMIX: có nút phóng Program'); assert.equal(await sm.isVisible('#zoomPrev'), true, 'SMIX: khung Console (S9.3) có Preview và nút phóng');
  await sm.click('#zoomProg'); await sm.waitForTimeout(100); assert.deepEqual(await zoomed(sm), ['vbox']); await sm.keyboard.press('Escape'); await sm.close();

  // ---- KARAOKE (R15): không nút, không nền ----
  const ka = await open('KARAOKE');
  assert.equal(await ka.isVisible('#zoomProg'), false, 'KARAOKE: không có nút'); assert.equal(await ka.isVisible('#zoomPrev'), false); assert.equal(await ka.isVisible('#zoomShade'), false);
  assert.equal(await ka.evaluate(() => window.ytpZoom.create && true), true);
  await ka.close();
  await browser.close();
  assert.deepEqual(errors, [], errors.join(' | ')); console.log('zoom-panel-ui-test: OK');
})().catch(e => { console.error(e); process.exit(1); });
