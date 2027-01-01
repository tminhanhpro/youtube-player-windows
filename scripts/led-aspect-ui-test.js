'use strict';
// GĐ17.9 (giao diện) — ô Program ("ĐANG PHÁT") và Preview (Bàn LED) theo tỉ lệ canvas LED (Chromium thật, outputs.js THẬT):
// 1280×384 -> cả hai đúng 10:3; vuông/dọc -> ô Program giữ 16:9 và khung canh giữa; Tự động -> về 16:9 như cũ; KARAOKE không đổi (R1); phóng to toàn màn không bị đụng; đổi cỡ cửa sổ vẫn đúng tỉ lệ.
const path = require('path'), fs = require('fs'), assert = require('assert');
require('./lib-old-layout');
const { chromium } = require('playwright');
const outputs = require('../main/outputs');

(async () => {
  const browser = await chromium.launch(), errors = [];
  const shots = process.env.LED_SHOT ? path.join(__dirname, '..', 'docs', 'nghiem-thu') : null; if (shots) fs.mkdirSync(shots, { recursive: true });

  async function open(mode, canvas, vp) {
    const page = await browser.newPage({ viewport: vp || { width: 1920, height: 1080 } });
    page.on('pageerror', e => errors.push(String(e)));
    const info = c => ({ canvas: c, maps: [], active: '', effective: outputs.effective(c, [], ''), presets: outputs.PRESETS, minZone: outputs.MIN_ZONE, scale: { scaleFactor: 1, warn: null }, size: outputs.sizeSource(c, [], ''), presetId: null });
    await page.exposeFunction('__info', c => info(c));
    await page.addInitScript(([mode, canvas]) => {
      const handlers = {}; window.__cv = canvas; window.__sends = [];
      window.__emit = (ch, d) => (handlers[ch] || []).forEach(h => h(d));
      window.ytp = {
        on: (ch, cb) => { (handlers[ch] = handlers[ch] || []).push(cb); return () => {}; }, send: (ch, d) => { window.__sends.push([ch, d]); },
        call: async m => {
          if (m === 'initial') return { cats: [], favs: [], search: { version: 1, query: '', source: 'tv', results: [], hasMore: false, page: 0, loading: false, error: null } };
          if (m === 'getMode') return mode;
          if (m === 'bannerInit') return { list: [], cur: null, colors: ['#ffffff'] };
          if (m === 'sfxList' || m === 'dlIds') return [];
          if (m === 'getLedOutput') return window.__info(window.__cv);
          if (m === 'getLedDrawer') return true;
          return null;
        }
      };
    }, [mode, canvas]);
    await page.goto('file://' + path.join(__dirname, '..', 'renderer', 'dashboard.html')); await page.waitForTimeout(500);
    return page;
  }
  const rect = (page, sel) => page.evaluate(s => { const r = document.querySelector(s).getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height }; }, sel);
  const ratio = r => r.w / r.h;
  const near = (a, b, tol, m) => assert.ok(Math.abs(a - b) <= tol, (m || '') + ' ' + a.toFixed(4) + ' ≠ ' + b.toFixed(4));
  const push = async (page, canvas) => { const i = await page.evaluate(async c => await window.__info(c), canvas); await page.evaluate(i => window.__emit('led-output', i), i); await page.waitForTimeout(120); };
  const open_ = async page => { if (!(await page.evaluate(() => !document.getElementById('ledPanel').hidden))) { await page.click('#ledToggle'); await page.waitForTimeout(150); } };

  // 1) FULL, Tự động: 16:9 như cũ, không có lớp .ar
  const page = await open('FULL', { mode: 'auto' }); await open_(page);
  assert.equal(await page.evaluate(() => document.getElementById('slot').classList.contains('ar')), false); assert.equal(await page.evaluate(() => document.getElementById('ledPrev').classList.contains('ar')), false);
  const base = await rect(page, '#slot'); near(ratio(base), 16 / 9, 0.02, 'Program mặc định 16:9'); const prev0 = await rect(page, '#ledPrev'); near(ratio(prev0), 16 / 9, 0.02, 'Preview mặc định 16:9');

  // 2) 1280×384 (10:3): Program + Preview đúng tỉ lệ canvas, khung hình đầy ô Program
  await push(page, { mode: 'custom', w: 1280, h: 384 });
  let slot = await rect(page, '#slot'), vb = await rect(page, '#vbox'), pv = await rect(page, '#ledPrev');
  near(ratio(slot), 1280 / 384, 0.03, 'ô Program 10:3'); near(ratio(vb), 1280 / 384, 0.03, 'khung hình 10:3'); near(ratio(pv), 1280 / 384, 0.03, 'Preview 10:3');
  near(vb.w, slot.w, 1.5, 'khung hình đầy ô'); near(slot.w, base.w, 1.5, 'chiều rộng cột phải không đổi'); assert.ok(slot.h < base.h * 0.7, 'ô Program dẹt hơn, không chiếm thêm chỗ');
  assert.ok(pv.h <= prev0.h + 1, 'Preview không cao hơn cũ');
  if (shots) await page.screenshot({ path: path.join(shots, 'gd17-9-canvas-10x3.png') });

  // 3) vuông 1000×1000: ô Program giữ 16:9, khung 1:1 canh giữa; Preview 1:1
  await push(page, { mode: 'custom', w: 1000, h: 1000 });
  slot = await rect(page, '#slot'); vb = await rect(page, '#vbox'); pv = await rect(page, '#ledPrev');
  near(ratio(slot), 16 / 9, 0.03, 'ô Program vẫn 16:9'); near(ratio(vb), 1, 0.02, 'khung hình vuông'); near(vb.x + vb.w / 2, slot.x + slot.w / 2, 1.5, 'canh giữa'); near(vb.h, slot.h, 1.5, 'khung cao đầy ô'); near(ratio(pv), 1, 0.02, 'Preview vuông');
  // dọc 1080×1920
  await push(page, { mode: 'custom', w: 1080, h: 1920 }); vb = await rect(page, '#vbox'); pv = await rect(page, '#ledPrev'); near(ratio(vb), 1080 / 1920, 0.02, 'khung dọc 9:16'); near(ratio(pv), 1080 / 1920, 0.02, 'Preview dọc');
  assert.ok(pv.w >= 40, 'Preview dọc không bị hẹp quá');
  // cực dẹt 16000×400 = 40:1: ô Program 8:1, khung 40:1 chừa viền trên/dưới
  await push(page, { mode: 'custom', w: 16000, h: 400 });
  slot = await rect(page, '#slot'); vb = await rect(page, '#vbox'); near(ratio(slot), 8, 0.1, 'ô Program kẹp 8:1'); near(ratio(vb), 40, 0.5, 'khung hình vẫn đúng 40:1'); near(vb.y + vb.h / 2, slot.y + slot.h / 2, 1.5, 'canh giữa dọc');

  // 4) phóng to toàn màn (F): khung không bị đụng (.full phủ cả cửa sổ)
  await push(page, { mode: 'custom', w: 1280, h: 384 });
  await page.evaluate(() => document.getElementById('vbox').classList.add('full')); vb = await rect(page, '#vbox');
  near(vb.w, 1920, 1, 'toàn màn rộng'); near(vb.h, 1080, 1, 'toàn màn cao'); await page.evaluate(() => document.getElementById('vbox').classList.remove('full'));

  // 5) đổi cỡ cửa sổ: vẫn đúng tỉ lệ
  await page.setViewportSize({ width: 1280, height: 720 }); await page.waitForTimeout(200);
  slot = await rect(page, '#slot'); pv = await rect(page, '#ledPrev'); near(ratio(slot), 1280 / 384, 0.05, 'cửa sổ nhỏ: Program 10:3'); near(ratio(pv), 1280 / 384, 0.05, 'cửa sổ nhỏ: Preview 10:3');
  await page.setViewportSize({ width: 1920, height: 1080 }); await page.waitForTimeout(150);

  // 6) về Tự động: trả lại 16:9, gỡ sạch biến CSS
  await push(page, { mode: 'auto' });
  slot = await rect(page, '#slot'); near(ratio(slot), 16 / 9, 0.02, 'về 16:9'); near(slot.h, base.h, 1.5, 'cao như ban đầu'); pv = await rect(page, '#ledPrev'); near(pv.w, prev0.w, 1.5, 'Preview về 160×90'); near(pv.h, prev0.h, 1.5);
  assert.equal(await page.evaluate(() => ['slot', 'ledPrev'].map(i => document.getElementById(i).getAttribute('style') || '').join('|').includes('--')), false, 'không còn biến CSS thừa');
  await page.close();

  // 7) KARAOKE + canvas có cỡ: không đổi gì (R1)
  { const p = await open('KARAOKE', { mode: 'custom', w: 1280, h: 384 }); await push(p, { mode: 'custom', w: 1280, h: 384 });
    const s = await rect(p, '#slot'), v = await rect(p, '#vbox'); near(ratio(s), 16 / 9, 0.02, 'KARAOKE: ô Program vẫn 16:9'); near(v.w, s.w, 1.5); near(v.h, s.h, 1.5, 'KARAOKE: khung đầy ô');
    await p.close(); }
  // 8) mở app khi đã có canvas cỡ cụ thể: đúng tỉ lệ ngay từ đầu
  { const p = await open('FULL', { mode: 'custom', w: 1280, h: 384 }); await open_(p); near(ratio(await rect(p, '#slot')), 1280 / 384, 0.03, 'mở app: Program 10:3'); near(ratio(await rect(p, '#ledPrev')), 1280 / 384, 0.03, 'mở app: Preview 10:3'); await p.close(); }

  assert.deepEqual(errors, [], 'không lỗi JS: ' + errors.join(' | '));
  await browser.close();
  console.log('17.9 giao diện khung theo tỉ lệ canvas (10:3, vuông, dọc, cực dẹt, toàn màn, đổi cỡ cửa sổ, về Tự động, KARAOKE không đổi): đạt');
})().catch(e => { console.error(e); process.exit(1); });
