'use strict';
// UX.9c-2 (Chromium thật) — Cài đặt → Giao diện → «Ghim nút ra ngoài & mức dùng»: công tắc gợi ý (setUiUsageOn), danh sách đang ghim + «Bỏ ghim» (setUiUsage),
// «Dùng nhiều nhất» (tên lệnh tiếng Việt, số lần), «Xoá thống kê» bấm 2 lần (clearUiUsage, GIỮ ghim), đồng bộ khi cửa sổ chính đổi ('ui-usage'), chống bấm đúp,
// không cầu nối thì khoá nút, không tràn ngang ở 720×460. Chạy: node scripts/settings-pin-ui-test.js
const path = require('path'), assert = require('assert');
const { chromium } = require('playwright');
const R = f => 'file://' + path.join(__dirname, '..', 'renderer', f);
(async () => {
  const browser = await chromium.launch(), errors = [], wait = (p, ms) => p.waitForTimeout(ms);
  const rows = (page, sel) => page.$$eval(sel, es => es.map(e => e.textContent.trim().replace(/\s+/g, ' ')));
  {
    const page = await browser.newPage({ viewport: { width: 980, height: 700 } });
    page.on('pageerror', e => errors.push(String(e)));
    let st = { on: true, pins: ['download', 'tpl-edit'], counts: { download: 12, 'tpl-edit': 9, qr: 3 }, hinted: ['download'], since: '2026-12-01T00:00:00.000Z' }; const calls = []; let delay = 0, fail = false;
    await page.exposeFunction('__m', async (m, a) => {
      calls.push([m, ...(a || [])]); if (delay) await new Promise(r => setTimeout(r, delay)); if (fail && m !== 'getUiUsage') throw new Error('x');
      if (m === 'getUiUsage') return st;
      if (m === 'setUiUsageOn') { st = Object.assign({}, st, { on: a[0] === true }); return st; }
      if (m === 'setUiUsage') { st = a[0]; return st; }
      if (m === 'clearUiUsage') { st = Object.assign({}, st, { counts: {}, hinted: [], since: null }); return st; }
      if (m === 'getStatusBar') return { KARAOKE: false, FULL: true, SMIX: true };
      if (m === 'getSections') return null;
      return null;
    });
    await page.addInitScript(() => { window.__h = {}; window.ytp = { on: (n, f) => { window.__h[n] = f; return () => {}; }, send() {}, call: async (m, a) => window.__m(m, a || []) }; });
    await page.goto(R('settings.html') + '#ui'); await wait(page, 300);
    assert.equal(await page.locator('#pinPane').count(), 1, 'có khối ghim & mức dùng');
    assert.equal(await page.getAttribute('#pin-on', 'aria-checked'), 'true'); assert.ok((await page.textContent('#pin-on')).startsWith('✓'));
    assert.deepEqual(await rows(page, '#pinSet .pinrow'), ['Tải Sẵn Về MáyBỏ ghim', 'Soạn mẫu TemplateBỏ ghim'], 'đang ghim: tên lệnh tiếng Việt, đúng thứ tự');
    const top = await rows(page, '#pinTop .toprow'); assert.equal(top.length, 3); assert.ok(/^Tải Sẵn Về Máy ?12 lần · đã ghim$/.test(top[0]), top[0]); assert.ok(/9 lần · đã ghim/.test(top[1])); assert.ok(/3 lần$/.test(top[2]) && !/đã ghim/.test(top[2]));
    assert.deepEqual(calls.filter(c => c[0] !== 'getUiUsage' && c[0] !== 'getStatusBar' && c[0] !== 'getSections' && c[0] !== 'uiLayoutInfo' && c[0] !== 'getUiTopbar' && c[0] !== 'getKarLayout'), [], 'mở mục không ghi gì (chỉ đọc; UX.10c thêm đọc uiLayoutInfo, UX.11e thêm đọc getUiTopbar)');
    // công tắc gợi ý
    calls.length = 0; await page.click('#pin-on'); await wait(page, 120);
    assert.deepEqual(calls, [['setUiUsageOn', false]]); assert.equal(await page.getAttribute('#pin-on', 'aria-checked'), 'false'); assert.ok(!(await page.textContent('#pin-on')).startsWith('✓'));
    await page.click('#pin-on'); await wait(page, 120); assert.equal(st.on, true, 'bật lại');
    // Bỏ ghim một nút (chỉ đổi pins, giữ nguyên đếm)
    calls.length = 0; await page.click('#pinSet .pinrow[data-id="download"] .pinun'); await wait(page, 150);
    assert.equal(calls[0][0], 'setUiUsage'); assert.deepEqual(calls[0][1].pins, ['tpl-edit']); assert.equal(calls[0][1].counts.download, 12, 'bỏ ghim không đụng số đếm');
    assert.deepEqual(await rows(page, '#pinSet .pinrow'), ['Soạn mẫu TemplateBỏ ghim']);
    // Xoá thống kê: bấm 2 lần, giữ ghim
    calls.length = 0; await page.click('#pinClear'); await wait(page, 80);
    assert.deepEqual(calls, [], 'bấm lần 1 chưa xoá'); assert.ok((await page.textContent('#pinClear')).includes('Bấm lần nữa'));
    await page.click('#pinClear'); await wait(page, 150);
    assert.deepEqual(calls, [['clearUiUsage']]); assert.deepEqual(st.pins, ['tpl-edit'], 'GIỮ ghim'); assert.deepEqual(st.counts, {});
    assert.equal(await page.locator('#pinTop .toprow').count(), 0); assert.equal(await page.isDisabled('#pinClear'), true, 'hết thống kê: nút mờ');
    // tự rút lại sau 3 giây nếu không bấm lần 2
    await page.evaluate(() => window.__h['ui-usage']({ on: true, pins: [], counts: { qr: 2 }, hinted: [], since: null })); await wait(page, 100);
    assert.equal(await page.locator('#pinTop .toprow').count(), 1, 'cửa sổ chính đổi → Cài đặt cập nhật'); assert.equal(await page.locator('#pinSet .pinrow').count(), 0); assert.ok((await page.textContent('#pinSet')).includes('Chưa ghim'));
    await page.click('#pinClear'); await wait(page, 3300); assert.ok(!(await page.textContent('#pinClear')).includes('Bấm lần nữa'), 'tự rút lại sau 3 giây');
    // lỗi lưu → báo, không lỗi JS
    fail = true; await page.click('#pin-on'); await wait(page, 120); assert.equal(await page.locator('#pinMsg.bad').count(), 1, 'lỗi → báo'); fail = false;
    // chống bấm đúp
    delay = 150; calls.length = 0; await page.evaluate(() => { const b = document.getElementById('pin-on'); b.click(); b.click(); }); await wait(page, 350);
    assert.equal(calls.filter(c => c[0] === 'setUiUsageOn').length, 1, 'bấm đúp chỉ gọi một lần');
    await page.setViewportSize({ width: 720, height: 460 }); await wait(page, 80);
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true, 'không tràn ngang');
    assert.deepEqual(errors, [], 'không lỗi JS: ' + errors.join(' / '));
    await page.close();
  }
  {   // không có cầu nối
    const page = await browser.newPage({ viewport: { width: 980, height: 700 } });
    page.on('pageerror', e => errors.push(String(e)));
    await page.goto(R('settings.html') + '#ui'); await wait(page, 200);
    assert.equal(await page.locator('#pinPane button:not(:disabled)').count(), 0, 'không cầu nối: nút khoá hết'); assert.deepEqual(errors, [], errors.join(' / '));
    await page.close();
  }
  await browser.close(); console.log('settings-pin-ui-test: OK');
})().catch(e => { console.error(e); process.exit(1); });
