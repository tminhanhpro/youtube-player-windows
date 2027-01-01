'use strict';
// GĐ17.10 (giao diện) — cảnh báo canvas lớn hơn màn LED (Chromium thật, main giả dùng main/outputs.js THẬT):
// (a) Cài đặt → Kích thước xuất ra LED: hiện dòng ⚠ khi canvas > màn, mất khi vừa/Tự động, toast báo "bị cắt";
// (b) cửa sổ Map LED: cảnh báo theo canvas ĐANG SOẠN (đổi số là đổi ngay), chung một chỗ với cảnh báo Scale (R5); không có màn LED thì im.
require('./_them-menu');
const { chromium } = require('playwright');
const path = require('path'), assert = require('assert');
const outputs = require('../main/outputs');

(async () => {
  const browser = await chromium.launch(), errors = [];

  // ---------- (a) Cài đặt trong dashboard
  {
    const page = await browser.newPage({ viewport: { width: 1920, height: 1080 } }); page.on('pageerror', e => errors.push(String(e)));
    const st = { canvas: { mode: 'auto' }, display: { w: 1920, h: 1080 }, calls: [] };
    const info = () => { const eff = outputs.effective(st.canvas, [], ''); return { canvas: st.canvas, maps: [], active: '', effective: eff, presets: outputs.PRESETS, minZone: outputs.MIN_ZONE, scale: { scaleFactor: 1, warn: null, display: st.display },
      crop: eff.canvas.mode === 'custom' ? outputs.cropWarning({ w: eff.canvas.w, h: eff.canvas.h }, st.display) : null, size: outputs.sizeSource(st.canvas, [], ''), presetId: outputs.presetIdOf(st.canvas) }; };
    await page.exposeFunction('__main', async (m, a) => {
      st.calls.push(m);
      switch (m) {
        case 'getSettings': return { backend: 'AUTO', maxHeight: 720, seedAutoplay: true, duckLevel: 30, sfxDuck: true, fadeInSec: 0, fadeOutSec: 3, gridCols: 3, fullscreenSec: 0, tvOutput: 'AUTO', audioSink: 'default' };
        case 'getLedOutput': return info();
        case 'setLedSize': { const r = outputs.parseSizeText(a[0]); if (!r.ok) return { ...info(), error: r.error }; st.canvas = r.canvas; return { ...info(), error: null, clamped: r.clamped }; }
        case 'getAudioSink': return 'default';
        case 'getScreen': return 'LIVE';
        case 'getLedDrawer': return true;
        default: return null;
      }
    });
    await page.addInitScript(() => {
      const h = {}; window.__emit = (c, d) => (h[c] || []).forEach(f => f(d));
      window.ytp = { on: (c, f) => { (h[c] = h[c] || []).push(f); return () => {}; }, send: () => {}, call: async (m, a) => {
        if (m === 'initial') return { cats: [], favs: [], search: { version: 1, query: '', source: 'tv', results: [], hasMore: false, page: 0, loading: false, error: null } };
        if (m === 'getMode') return 'FULL';
        if (m === 'bannerInit') return { list: [], cur: null, colors: ['#ffffff'] };
        if (m === 'sfxList' || m === 'dlIds') return [];
        if (['getSettings', 'getLedOutput', 'setLedSize', 'getAudioSink', 'getScreen', 'getLedDrawer'].includes(m)) return window.__main(m, a || []);
        return null;
      } };
    });
    await page.goto('file://' + path.join(__dirname, '..', 'renderer', 'dashboard.html')); await page.waitForTimeout(500);
    const dlg = () => page.evaluate(() => document.querySelector('#modal .dlg') ? document.querySelector('#modal .dlg').textContent : '');
    const clickItem = s => page.evaluate(x => { const b = [...document.querySelectorAll('#modal .dlg .dlist button')].find(q => q.textContent.includes(x)); if (!b) return false; b.click(); return true; }, s);
    const toast = () => page.evaluate(() => document.getElementById('toast').textContent);
    await page.click('#gear'); await page.waitForTimeout(250);
    assert.ok(await clickItem('Kích thước xuất ra LED'), 'mở hộp cỡ LED');
    await page.waitForTimeout(250);
    assert.ok(!(await dlg()).includes('⚠'), 'Tự động: không cảnh báo cắt');
    assert.ok(await clickItem('3840 × 2160')); await page.waitForTimeout(350);
    let t = await dlg(); assert.ok(t.includes('⚠') && t.includes('3840 × 2160 lớn hơn màn LED 1920 × 1080') && t.includes('bên phải 1920 điểm ảnh') && t.includes('phía dưới 1080 điểm ảnh'), 'hiện cảnh báo cắt: ' + t);
    assert.ok(await clickItem('1920 × 1080')); await page.waitForTimeout(350);
    assert.ok(!(await dlg()).includes('⚠'), 'vừa khít 1920×1080: hết cảnh báo');
    assert.ok(await clickItem('1280 × 384')); await page.waitForTimeout(350);
    assert.ok(!(await dlg()).includes('⚠'), 'canvas nhỏ hơn màn: không cảnh báo');
    st.display = null; assert.ok(await clickItem('3840 × 2160')); await page.waitForTimeout(350);
    assert.ok(!(await dlg()).includes('⚠'), 'chưa cắm màn LED: không có gì để so, không cảnh báo');
    st.display = { w: 1920, h: 1080 };
    assert.ok(await clickItem('Nhập Rộng × Cao')); await page.waitForTimeout(250);
    await page.fill('#ledSizeIn', '2560 x 1080'); await page.click('#modal .dlg button.primary'); await page.waitForTimeout(400);
    t = await dlg(); assert.ok(t.includes('2560 × 1080 lớn hơn màn LED') && t.includes('bên phải 640') && !t.includes('phía dưới'), 'nhập tay cũng cảnh báo, chỉ bên phải: ' + t);
    assert.ok((await toast()).includes('bị cắt'), 'toast báo bị cắt: ' + (await toast()));
    assert.ok(await clickItem('Tự động')); await page.waitForTimeout(350);
    assert.ok(!(await dlg()).includes('⚠'), 'về Tự động: hết cảnh báo');
    const allowed = new Set(['initial', 'getMode', 'bannerInit', 'sfxList', 'dlIds', 'getSettings', 'getLedOutput', 'setLedSize', 'getAudioSink', 'getScreen', 'getLedDrawer', 'getLedQuick', 'getLedTest', 'getPreviewMonitor']);
    for (const c of st.calls) assert.ok(allowed.has(c), 'R11: chỉ lệnh cỡ LED/Cài đặt, thấy: ' + c);
    await page.close();
  }

  // ---------- (b) cửa sổ Map LED
  {
    const page = await browser.newPage({ viewport: { width: 1280, height: 800 } }); page.on('pageerror', e => errors.push(String(e)));
    const st = { maps: [], active: '', scale: 1, display: { w: 1280, h: 720 } };
    const info = () => ({ canvas: { mode: 'auto' }, maps: st.maps, active: st.active, effective: outputs.effective({ mode: 'auto' }, st.maps, st.active), presets: outputs.PRESETS, minZone: outputs.MIN_ZONE, scale: { scaleFactor: st.scale, warn: outputs.scaleWarning(st.scale), display: st.display } });
    await page.exposeFunction('__call', async m => { if (m === 'getLedOutput') return info(); throw new Error('lệnh không được gọi: ' + m); });
    await page.addInitScript(() => { const h = {}; window.__emit = (c, d) => (h[c] || []).forEach(f => f(d)); window.ytp = { on: (c, f) => { (h[c] = h[c] || []).push(f); }, send: () => {}, call: (m, a) => window.__call(m, a || []) }; });
    await page.goto('file://' + path.join(__dirname, '..', 'renderer', 'mapled.html')); await page.waitForFunction(() => window.__mapledReady === true);
    const txt = s => page.$eval(s, e => e.textContent), $ = s => page.locator(s);
    let w = await txt('#scaleWarn');
    assert.ok(w.includes('1920 × 1080 lớn hơn màn LED 1280 × 720') && w.includes('bên phải 640') && w.includes('phía dưới 360'), 'bản nháp 1920×1080 > màn 1280×720: ' + w);
    assert.ok(!(await txt('#stWarn')).includes('lớn hơn màn LED'), 'chỉ một chỗ (R5)');
    await $('#cw').fill('1280'); await $('#ch').fill('720'); await $('#ch').press('Enter');
    assert.equal(await txt('#scaleWarn'), '', 'đổi canvas vừa màn -> hết cảnh báo ngay');
    await $('#cw').fill('1600'); await $('#cw').press('Enter');
    w = await txt('#scaleWarn'); assert.ok(w.includes('1600 × 720') && w.includes('bên phải 320') && !w.includes('phía dưới'), 'cảnh báo theo số đang gõ: ' + w);
    st.scale = 1.25; await page.evaluate(i => window.__emit('led-output', i), info()); await page.waitForTimeout(100);
    w = await txt('#scaleWarn'); assert.ok(w.includes('125%') && w.includes('lớn hơn màn LED'), 'Scale + cắt cùng hiện, một chỗ: ' + w);
    st.scale = 1; st.display = null; await page.evaluate(i => window.__emit('led-output', i), info()); await page.waitForTimeout(100);
    assert.equal(await txt('#scaleWarn'), '', 'chưa cắm màn LED: im');
    st.display = { w: 1280, h: 720 }; await page.evaluate(i => window.__emit('led-output', i), info()); await page.waitForTimeout(100);
    assert.ok((await txt('#scaleWarn')).includes('lớn hơn màn LED'), 'cắm màn LED lại thì báo lại');
    await page.close();
  }

  await browser.close();
  assert.deepEqual(errors, [], 'không có lỗi trang: ' + errors.join('; '));
  console.log('17.10 giao diện cảnh báo canvas lớn hơn màn LED (Cài đặt: ⚠ + toast, vừa/nhỏ/Tự động/chưa có màn thì im; Map LED: theo canvas đang soạn, chung chỗ với cảnh báo Scale, R5/R11): đạt');
})().catch(e => { console.error(e); process.exit(1); });
