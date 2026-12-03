'use strict';
// GĐ17.3 (giao diện) — tv.html: #stage Tự động lấp đầy cửa sổ như cũ; Tuỳ chỉnh = đúng W×H sát góc trên-trái, phần còn lại đen; chia devicePixelRatio;
// đổi canvas KHÔNG tạo lại #vbox/<video>/hộp clip, không phát lệnh nào lên main (R11). Chạy trong Chromium thật với main giả.
const { chromium } = require('playwright');
const path = require('path'), assert = require('assert');

(async () => {
  const browser = await chromium.launch(), errors = [];
  async function open(dpr) {
    const ctx = await browser.newContext({ viewport: { width: 1920, height: 1080 }, deviceScaleFactor: dpr });
    const page = await ctx.newPage(); page.on('pageerror', e => errors.push(String(e)));
    await page.addInitScript(() => {
      const h = {}; window.__sent = [];
      window.__emit = (c, d) => (h[c] || []).forEach(f => f(d));
      window.ytp = { on: (c, f) => { (h[c] = h[c] || []).push(f); }, send: (c, d) => window.__sent.push([c, d]), call: async () => null };
    });
    await page.goto('file://' + path.join(__dirname, '..', 'renderer', 'tv.html')); await page.waitForTimeout(200);
    return { ctx, page, emit: (ch, d) => page.evaluate(([c, x]) => window.__emit(c, x), [ch, d]) };
  }
  const box = (page, sel) => page.locator(sel).boundingBox();
  const eff = canvas => ({ effective: { canvas, zones: [], mapId: null } });

  // 1) mặc định: #stage phủ cả cửa sổ, #vbox/#mixbox phủ #stage (y như trước GĐ17); #vbox nằm trong #stage
  {
    const { ctx, page, emit } = await open(1);
    let b = await box(page, '#stage'); assert.deepEqual([b.x, b.y, b.width, b.height], [0, 0, 1920, 1080], 'mặc định #stage = cả cửa sổ');
    b = await box(page, '#vbox'); assert.deepEqual([b.x, b.y, b.width, b.height], [0, 0, 1920, 1080], '#vbox phủ #stage');
    b = await box(page, '#mixbox'); assert.deepEqual([b.width, b.height], [1920, 1080]);
    assert.equal(await page.evaluate(() => document.getElementById('vbox').parentElement.id), 'stage');
    assert.equal(await page.evaluate(() => document.getElementById('mixbox').parentElement.id), 'vbox');
    assert.equal(await page.evaluate(() => getComputedStyle(document.body).backgroundColor), 'rgb(0, 0, 0)', 'phần ngoài khung đen');

    // 2) canvas tuỳ chỉnh 1280×384: đúng cỡ, sát góc trên-trái, không canh giữa, không kéo giãn
    const vbox0 = await page.evaluate(() => { window.__v = document.getElementById('vbox'); window.__m = document.getElementById('mixbox'); window.__s0 = window.__sent.length; return true; });
    await emit('led-output', eff({ mode: 'custom', w: 1280, h: 384 }));
    b = await box(page, '#stage'); assert.deepEqual([b.x, b.y, b.width, b.height], [0, 0, 1280, 384], 'custom: đúng W×H sát góc trên-trái');
    b = await box(page, '#vbox'); assert.deepEqual([b.x, b.y, b.width, b.height], [0, 0, 1280, 384], '#vbox theo #stage');
    b = await box(page, '#mixbox'); assert.deepEqual([b.width, b.height], [1280, 384], 'hộp clip theo #stage');
    // R11: cùng node cũ, không lệnh nào gửi lên main
    assert.equal(await page.evaluate(() => window.__v === document.getElementById('vbox') && window.__m === document.getElementById('mixbox')), true, 'đổi canvas không dựng lại #vbox/#mixbox');
    assert.equal(await page.evaluate(() => window.__sent.length === window.__s0), true, 'đổi canvas không gửi lệnh nào lên main');
    // 3) cỡ lớn hơn cửa sổ: giữ đúng cỡ (bị cắt, không co lại)
    await emit('led-output', eff({ mode: 'custom', w: 2560, h: 1384 }));
    b = await box(page, '#stage'); assert.deepEqual([b.width, b.height], [2560, 1384], 'canvas lớn hơn cửa sổ vẫn đúng cỡ (cảnh báo ở 17.10)');
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= 1920 && document.body.scrollHeight <= 1080), true, 'cửa sổ không xuất hiện thanh cuộn');
    // 4) về Tự động: phủ lại cả cửa sổ
    await emit('led-output', eff({ mode: 'auto' }));
    b = await box(page, '#stage'); assert.deepEqual([b.x, b.y, b.width, b.height], [0, 0, 1920, 1080], 'về Tự động lấp đầy cửa sổ');
    // 5) dữ liệu lạ -> Tự động, không lỗi
    for (const bad of [null, undefined, {}, { effective: null }, { effective: { canvas: { mode: 'custom' } } }, { effective: { canvas: { mode: 'custom', w: -5, h: 'x' } } }]) { await emit('led-output', bad); b = await box(page, '#stage'); assert.deepEqual([b.width, b.height], [1920, 1080], 'lạ -> Tự động'); }
    await ctx.close();
  }
  // 6) Windows Scale 125%: kích thước CSS = canvas / 1,25 -> 1 điểm ảnh LED = 1 điểm ảnh màn hình
  {
    const { ctx, page, emit } = await open(1.25);
    assert.equal(await page.evaluate(() => window.devicePixelRatio), 1.25);
    await emit('led-output', eff({ mode: 'custom', w: 1280, h: 384 }));
    const b = await box(page, '#stage');
    assert.ok(Math.abs(b.width - 1024) < 0.05 && Math.abs(b.height - 307.2) < 0.05, '125%: CSS = 1280/1,25 × 384/1,25, được ' + b.width + '×' + b.height);
    assert.ok(Math.abs(b.width * 1.25 - 1280) < 0.1 && Math.abs(b.height * 1.25 - 384) < 0.1, 'quy ra điểm ảnh thật = 1280×384');
    await ctx.close();
  }
  // 7) cửa sổ vừa mở chưa có 'led-output': không lỗi, vẫn là Tự động (người dùng cũ thấy y như cũ — R1)
  assert.deepEqual(errors, [], 'không lỗi JS: ' + errors.join('; '));
  await browser.close();
  console.log('17.3 tv.html #stage (Tự động = cả cửa sổ, Tuỳ chỉnh = đúng W×H sát góc trên-trái, chia Scale 125%, không dựng lại #vbox, không gửi lệnh lên main): đạt');
})().catch(e => { console.error(e); process.exit(1); });
