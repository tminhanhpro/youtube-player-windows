'use strict';
// U2.5 (Chromium thật) — Lệch X/Y của canvas.
//  A) tv.html: #stage đặt đúng (x, y), chia devicePixelRatio, 0,0 = sát góc như cũ, đổi lệch không dựng lại #vbox/<video>, không gửi lệnh nào lên main (R11)
//  B) Cài đặt → Kích thước đầu ra: ô Lệch X/Y (khoá khi Tự động), Áp dụng/Enter gọi setLedOffset đúng chữ, báo ép số/cắt hình, lỗi giữ chữ;
//     «Lấy theo màn hình Output» gọi ledFitDisplay, ô Rộng/Cao + lệch cập nhật, không có màn thì báo Win+P; main giả dùng outputs.js THẬT.
const { chromium } = require('playwright');
const path = require('path'), assert = require('assert');
const outputs = require('../main/outputs');
const R = f => 'file://' + path.join(__dirname, '..', 'renderer', f);

(async () => {
  const browser = await chromium.launch(), errors = [];

  // ---------- A) cửa sổ TV ----------
  async function openTv(dpr) {
    const ctx = await browser.newContext({ viewport: { width: 1920, height: 1080 }, deviceScaleFactor: dpr });
    const page = await ctx.newPage(); page.on('pageerror', e => errors.push(String(e)));
    await page.addInitScript(() => {
      const h = {}; window.__sent = [];
      window.__emit = (c, d) => (h[c] || []).forEach(f => f(d));
      window.ytp = { on: (c, f) => { (h[c] = h[c] || []).push(f); }, send: (c, d) => window.__sent.push([c, d]), call: async () => null };
    });
    await page.goto(R('tv.html')); await page.waitForTimeout(200);
    return { ctx, page, emit: (ch, d) => page.evaluate(([c, x]) => window.__emit(c, x), [ch, d]) };
  }
  const box = (page, sel) => page.locator(sel).boundingBox();
  const eff = canvas => ({ effective: { canvas, zones: [], mapId: null } });
  {
    const { ctx, page, emit } = await openTv(1);
    await page.evaluate(() => { window.__v = document.getElementById('vbox'); window.__m = document.getElementById('mixbox'); window.__s0 = window.__sent.length; });
    await emit('led-output', eff({ mode: 'custom', w: 1280, h: 384 }));
    let b = await box(page, '#stage'); assert.deepEqual([b.x, b.y, b.width, b.height], [0, 0, 1280, 384], 'không lệch: sát góc như cũ');
    await emit('led-output', eff({ mode: 'custom', w: 1280, h: 384, x: 300, y: 120 }));
    b = await box(page, '#stage'); assert.deepEqual([b.x, b.y, b.width, b.height], [300, 120, 1280, 384], 'lệch 300,120');
    b = await box(page, '#vbox'); assert.deepEqual([b.x, b.y, b.width, b.height], [300, 120, 1280, 384], '#vbox theo #stage');
    b = await box(page, '#mixbox'); assert.deepEqual([b.x, b.y, b.width, b.height], [300, 120, 1280, 384], 'hộp clip theo #stage');
    assert.equal(await page.evaluate(() => getComputedStyle(document.body).backgroundColor), 'rgb(0, 0, 0)', 'phần còn lại của màn đen');
    await emit('led-output', eff({ mode: 'custom', w: 1280, h: 384, x: 640 }));
    b = await box(page, '#stage'); assert.deepEqual([b.x, b.y], [640, 0], 'chỉ lệch X');
    await emit('led-output', eff({ mode: 'custom', w: 1280, h: 384 })); b = await box(page, '#stage'); assert.deepEqual([b.x, b.y], [0, 0], 'về 0,0');
    await emit('led-output', eff({ mode: 'custom', w: 640, h: 360, x: 50, y: 50 })); await emit('led-output', eff({ mode: 'auto' }));
    b = await box(page, '#stage'); assert.deepEqual([b.x, b.y, b.width, b.height], [0, 0, 1920, 1080], 'Tự động: cả cửa sổ, lệch bị bỏ');
    assert.equal(await page.evaluate(() => window.__v === document.getElementById('vbox') && window.__m === document.getElementById('mixbox')), true, 'đổi lệch không dựng lại #vbox/#mixbox');
    assert.equal(await page.evaluate(() => window.__sent.length - window.__s0), 0, 'không gửi lệnh nào lên main (R11)');
    await ctx.close();
  }
  {   // Windows Scale 125%: lệch chia dpr để 1 điểm ảnh = 1 điểm LED
    const { ctx, page, emit } = await openTv(1.25);
    await emit('led-output', eff({ mode: 'custom', w: 1500, h: 600, x: 250, y: 125 }));
    const b = await box(page, '#stage'); assert.deepEqual([b.x, b.y, b.width, b.height], [200, 100, 1200, 480], 'dpr 1.25: 250/1.25 = 200, 125/1.25 = 100');
    await ctx.close();
  }

  // ---------- B) Cài đặt ----------
  async function open(init) {
    const page = await browser.newPage({ viewport: { width: 980, height: 640 } });
    page.on('pageerror', e => errors.push(String(e)));
    const st = { calls: [], canvas: { mode: 'auto' }, maps: [], active: '', display: { w: 1920, h: 1080 }, ...(init || {}) };
    const info = () => {
      const eff = outputs.effective(st.canvas, st.maps, st.active);
      return { canvas: st.canvas, offset: { x: eff.canvas.x || 0, y: eff.canvas.y || 0 }, display: st.display, maps: st.maps, active: st.active, effective: eff, presets: outputs.PRESETS, minZone: outputs.MIN_ZONE,
        scale: { scaleFactor: 1, warn: null, display: st.display },
        crop: eff.canvas.mode === 'custom' ? outputs.cropWarning({ w: eff.canvas.w, h: eff.canvas.h, x: eff.canvas.x || 0, y: eff.canvas.y || 0 }, st.display) : null,
        size: outputs.sizeSource(st.canvas, st.maps, st.active), presetId: outputs.presetIdOf(st.canvas) };
    };
    await page.exposeFunction('__main', async (m, a) => {
      st.calls.push([m, a]);
      switch (m) {
        case 'getLedOutput': return info();
        case 'setLedSize': { const r = outputs.parseSizeText(a[0]); if (!r.ok) return { ...info(), error: r.error }; st.canvas = outputs.withOffset(r.canvas, st.canvas.x || 0, st.canvas.y || 0); return { ...info(), error: null, clamped: r.clamped }; }
        case 'setLedOffset': { if (st.canvas.mode !== 'custom') return { ...info(), error: 'AUTO' }; const o = outputs.normOffset(a[0], a[1]); if (!o) return { ...info(), error: 'BAD' }; st.canvas = outputs.withOffset(st.canvas, o.x, o.y); return { ...info(), error: null, clamped: o.x !== Math.round(Number(a[0])) || o.y !== Math.round(Number(a[1])) }; }
        case 'ledFitDisplay': { if (!st.display) return { ...info(), error: 'NOSCREEN' }; st.canvas = { mode: 'custom', w: st.display.w, h: st.display.h }; return { ...info(), error: null, clamped: false }; }
        default: throw new Error('lệnh không được gọi từ mục Kích thước đầu ra: ' + m);
      }
    });
    await page.addInitScript(() => {
      const h = {}; window.__emit = (c, d) => (h[c] || []).forEach(f => f(d));
      window.ytp = { on: (c, f) => { (h[c] = h[c] || []).push(f); return () => {}; }, send: () => {}, call: (m, a) => window.__main(m, a || []) };
    });
    await page.goto(R('settings.html')); await page.waitForSelector('#sizeOpts .opt');
    return { page, st };
  }
  const calls = (st, n) => st.calls.filter(c => c[0] === n);
  const val = (page, id) => page.inputValue('#' + id);
  const msg = page => page.textContent('#sizeMsg');
  const dis = (page, id) => page.locator('#' + id).isDisabled();
  const wait = (p, ms) => p.waitForTimeout(ms);

  {   // Tự động: ô lệch bị khoá
    const { page } = await open();
    for (const id of ['sizeX', 'sizeY', 'offApply']) assert.equal(await dis(page, id), true, id + ' khoá khi Tự động');
    assert.equal(await dis(page, 'sizeFit'), false, 'nút lấy theo màn Output dùng được cả khi Tự động');
    // lấy theo màn Output
    await page.click('#sizeFit'); await wait(page, 150);
    assert.equal(await val(page, 'sizeW'), '1920'); assert.equal(await val(page, 'sizeH'), '1080'); assert.equal(await val(page, 'sizeX'), '0');
    assert.equal(await dis(page, 'sizeX'), false, 'có cỡ cụ thể: mở khoá ô lệch');
    assert.ok((await msg(page)).startsWith('Đã đặt theo màn hình Output: 1920 × 1080, lệch 0, 0'), await msg(page));
    assert.equal(await page.textContent('#sizeNowLabel'), '1920 × 1080');
    await page.close();
  }
  {   // đặt lệch
    const { page, st } = await open({ canvas: { mode: 'custom', w: 1280, h: 384 } });
    assert.equal(await dis(page, 'sizeX'), false); assert.equal(await val(page, 'sizeX'), '0'); assert.equal(await val(page, 'sizeY'), '0');
    await page.fill('#sizeX', '300'); await page.fill('#sizeY', '120'); await page.click('#offApply'); await wait(page, 150);
    assert.deepEqual(calls(st, 'setLedOffset'), [['setLedOffset', ['300', '120']]]);
    assert.deepEqual(st.canvas, { mode: 'custom', w: 1280, h: 384, x: 300, y: 120 });
    assert.ok((await msg(page)).startsWith('Lệch: 300, 120'), await msg(page)); assert.ok(!(await msg(page)).includes('cắt'), 'vừa màn: không cảnh báo cắt');
    assert.equal(await page.textContent('#sizeNowLabel'), '1280 × 384 · lệch 300, 120');
    // Enter trong ô cũng áp dụng; lệch vượt màn -> báo cắt + khung cảnh báo
    await page.fill('#sizeX', '900'); await page.press('#sizeX', 'Enter'); await wait(page, 150);
    assert.ok((await msg(page)).includes('vượt ra ngoài màn LED, hình bị cắt'), await msg(page));
    assert.ok((await page.textContent('#sizeCropNote')).includes('lệch 900, 120'), 'khung cảnh báo cắt nêu lệch');
    // số quá lớn bị ép + báo
    await page.fill('#sizeX', '99999'); await page.click('#offApply'); await wait(page, 150);
    assert.equal(await val(page, 'sizeX'), '16383'); assert.ok((await msg(page)).includes('đã chỉnh về khoảng cho phép'));
    // chữ lạ: báo lỗi, giữ chữ đã gõ
    await page.fill('#sizeX', 'abc'); await page.click('#offApply'); await wait(page, 150);
    assert.ok((await msg(page)).startsWith('Không đặt được lệch này'), await msg(page)); assert.equal(await val(page, 'sizeX'), 'abc', 'giữ chữ để sửa');
    assert.equal(await page.locator('#sizeMsg').evaluate(n => n.classList.contains('bad')), true);
    // đổi cỡ (preset) giữ lệch
    await page.fill('#sizeX', '10'); await page.click('#offApply'); await wait(page, 150);
    await page.click('#sizeOpts .opt[data-size="hd"]'); await wait(page, 150);
    assert.deepEqual(st.canvas, { mode: 'custom', w: 1280, h: 720, x: 10, y: 120 }, 'đổi cỡ giữ lệch (mô phỏng main)');
    // về Tự động: khoá lại
    await page.click('#sizeOpts .opt[data-size="auto"]'); await wait(page, 150);
    assert.equal(await dis(page, 'sizeX'), true);
    // sự kiện led-output từ nơi khác (Map LED) cập nhật ô lệch
    st.canvas = { mode: 'custom', w: 640, h: 360, x: 77, y: 88 };
    await page.evaluate(i => window.__emit('led-output', i), JSON.parse(JSON.stringify({ canvas: st.canvas, offset: { x: 77, y: 88 }, effective: { canvas: st.canvas, zones: [] }, presets: outputs.PRESETS, size: { label: '640 × 360', source: 'SETTING' } })));
    await wait(page, 80); assert.equal(await val(page, 'sizeX'), '77'); assert.equal(await val(page, 'sizeY'), '88');
    await page.close();
  }
  {   // không có màn Output
    const { page } = await open({ display: null });
    await page.click('#sizeFit'); await wait(page, 150);
    assert.ok((await msg(page)).includes('Win+P'), await msg(page)); assert.equal(await page.locator('#sizeMsg').evaluate(n => n.classList.contains('bad')), true);
    assert.equal(await dis(page, 'sizeX'), true, 'chưa đặt gì: vẫn Tự động');
    await page.close();
  }
  {   // không tràn ngang ở cửa sổ nhỏ
    const { page } = await open({ canvas: { mode: 'custom', w: 1280, h: 384, x: 5, y: 5 } });
    await page.setViewportSize({ width: 720, height: 460 });
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= 720), 'không tràn ngang ở 720×460');
    await page.close();
  }

  assert.deepEqual(errors, [], 'không lỗi JS: ' + errors.join(' | '));
  await browser.close();
  console.log('led-offset-ui-test: OK');
})().catch(e => { console.error('THẤT BẠI:', e); process.exit(1); });
