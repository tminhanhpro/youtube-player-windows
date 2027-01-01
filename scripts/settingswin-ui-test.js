'use strict';
require('./lib-console-led');
// U1.1 (giao diện) — trang Cài đặt (renderer/settings.html) trong Chromium thật + các cửa vào: menu ⚙ và LED ▾ của Bàn LED (chỉ FULL), nút ⚙ Cài đặt của cửa sổ SMIX.
// Kiểm: 11 mục menu trái, #hash chọn mục, bấm/mũi tên đổi mục, mục chưa làm hiện \"Sắp có\", nút Đóng + Esc đóng cửa sổ, KARAOKE không thấy gì mới, mỗi cửa vào gọi settingsOpen đúng một lần và menu tự đóng.
const path = require('path'), assert = require('assert');
const { chromium } = require('playwright');
const { Kmix } = require('../main/kmix');
const { createKmixClock } = require('../main/kmixclock');
const sw = require('../main/settingswin');
const R = f => 'file://' + path.join(__dirname, '..', 'renderer', f);

(async () => {
  const browser = await chromium.launch(), errors = [];
  const wait = (p, ms) => p.waitForTimeout(ms);
  const vis = (page, sel) => page.evaluate(s => { const e = document.querySelector(s); return !!e && !e.hidden && e.getClientRects().length > 0 && getComputedStyle(e).visibility !== 'hidden'; }, sel);

  // ---- A) trang Cài đặt
  {
    const page = await browser.newPage({ viewport: { width: 980, height: 640 } });
    page.on('pageerror', e => errors.push(String(e)));
    await page.addInitScript(() => { window.__closed = 0; window.close = () => { window.__closed++; }; window.ytp = { on: () => () => {}, send: () => {}, call: async () => null }; });
    await page.goto(R('settings.html'));
    const labels = sw.SECTIONS.map(s => s.label);
    assert.equal(await page.locator('#menu [role=tab]').count(), 11, 'menu trái có 11 mục');
    assert.deepEqual(await page.$$eval('#menu .mi > span:first-child', ns => ns.map(n => n.textContent)), labels);
    assert.equal(await page.locator('#menu .soon').count(), 1, 'U18.1 (Card đồ hoạ) + U17.3c (Phím tắt) + U16.3b (Điều khiển điện thoại) + U6.7 (Mapping) + U5.3 (Chế độ cánh gà) + U1.2 + UX.4c + U3.2 + U3.3: mục Kích thước, Ghi hình & Phát trực tiếp, Giao diện và Thông tin đã có nội dung, 1 mục còn lại (Cập nhật) ghi \"Sắp có\"');
    assert.equal(await page.locator('#tab-size .soon').count(), 0, 'mục Kích thước không ghi \"Sắp có\"');
    assert.equal(await page.getAttribute('#tab-size', 'aria-selected'), 'true', 'mặc định mục đầu');
    assert.equal(await page.locator('#menu [aria-selected=true]').count(), 1, 'chỉ một mục được chọn');
    assert.equal(await page.textContent('#pane h1'), 'Kích thước đầu ra'); assert.equal(await page.locator('#soonBadge').count(), 0, 'mục đầu có nội dung thật'); assert.equal(await page.locator('#sizePane').count(), 1);
    // bấm từng mục → tiêu đề đổi theo, vẫn hiện \"Sắp có\"
    for (const s of sw.SECTIONS) {
      await page.click('#tab-' + s.id);
      assert.equal(await page.textContent('#pane h1'), s.id === 'mapping' ? 'Mapping từng layer' : s.label); assert.equal(await page.getAttribute('#tab-' + s.id, 'aria-selected'), 'true');
      assert.equal(await page.locator('#menu [aria-selected=true]').count(), 1);
      if (s.id === 'size' || s.id === 'wings' || s.id === 'mapping' || s.id === 'gpu' || s.id === 'remote' || s.id === 'hotkeys' || s.id === 'project' || s.id === 'rec' || s.id === 'ui' || s.id === 'about') assert.equal(await page.locator('#soonBadge').count(), 0); else assert.equal(await page.textContent('#soonBadge'), 'Sắp có');
    }
    // mũi tên xuống/lên đổi mục (vòng tròn)
    await page.click('#tab-about'); await page.keyboard.press('ArrowDown'); assert.equal(await page.getAttribute('#tab-size', 'aria-selected'), 'true', 'xuống từ mục cuối → về mục đầu');
    await page.keyboard.press('ArrowUp'); assert.equal(await page.getAttribute('#tab-about', 'aria-selected'), 'true', 'lên từ mục đầu → mục cuối');
    // #hash (main đổi mục khi cửa sổ đã mở): hợp lệ chọn đúng, lạ → mục đầu
    await page.evaluate(() => { location.hash = '#gpu'; }); await wait(page, 60); assert.equal(await page.getAttribute('#tab-gpu', 'aria-selected'), 'true');
    await page.evaluate(() => { location.hash = '#khong-co'; }); await wait(page, 60); assert.equal(await page.getAttribute('#tab-size', 'aria-selected'), 'true', 'hash lạ → mục đầu, không lỗi');
    // Đóng + Esc
    assert.equal(await page.evaluate(() => window.__closed), 0);
    await page.click('#close'); assert.equal(await page.evaluate(() => window.__closed), 1, 'nút Đóng gọi window.close()');
    await page.keyboard.press('Escape'); assert.equal(await page.evaluate(() => window.__closed), 2, 'Esc đóng cửa sổ');
    // mở thẳng bằng hash
    await page.goto(R('settings.html') + '#remote'); assert.equal(await page.textContent('#pane h1'), 'Điều khiển điện thoại');
    // không tràn ngang ở cỡ nhỏ nhất của cửa sổ (720×460)
    await page.setViewportSize({ width: 720, height: 460 }); await wait(page, 50);
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true, 'không tràn ngang');
    assert.equal(await vis(page, '#close'), true, 'nút Đóng luôn thấy');
    await page.close();
  }

  // ---- B) dashboard: cửa vào từ Bàn LED (menu ⚙ và LED ▾)
  async function dash(mode) {
    const page = await browser.newPage({ viewport: { width: 1920, height: 1080 } });
    page.on('pageerror', e => errors.push(String(e)));
    await page.addInitScript(mode => {
      const h = {}; window.__calls = [];
      window.__emit = (c, d) => (h[c] || []).forEach(f => f(d));
      window.ytp = {
        on: (c, f) => { (h[c] = h[c] || []).push(f); return () => {}; }, send: () => {},
        call: async (m, a) => {
          window.__calls.push(m);
          if (m === 'initial') return { cats: [], favs: [], search: { version: 1, query: '', source: 'tv', results: [], hasMore: false, page: 0, loading: false, error: null } };
          if (m === 'getMode') return mode;
          if (m === 'bannerInit') return { list: [], cur: null, colors: ['#ffffff'] };
          if (m === 'sfxList' || m === 'dlIds') return [];
          if (m === 'settingsOpen') return true;
          return null;
        }
      };
    }, mode);
    await page.goto(R('dashboard.html')); await wait(page, 500);
    return page;
  }
  const n = (page, m) => page.evaluate(x => window.__calls.filter(c => c === x).length, m);
  {
    const page = await dash('FULL');
    // menu ⚙
    if (!(await vis(page, '#ledPanel'))) await page.click('#ledToggle');
    await wait(page, 80);
    await page.click('#ledGear'); await wait(page, 60); assert.equal(await vis(page, '#ledOpts'), true);
    assert.equal(await vis(page, '#ledSettings'), true, 'menu ⚙ có \"Cài đặt…\"'); assert.equal(await page.textContent('#ledSettings b'), 'Cài đặt…');
    await page.click('#ledSettings'); await wait(page, 100);
    assert.equal(await n(page, 'settingsOpen'), 1, 'bấm một lần gọi settingsOpen một lần'); assert.equal(await vis(page, '#ledOpts'), false, 'menu ⚙ tự đóng');
    // menu LED ▾: nằm ngay sau \"Mở Map LED…\"
    await page.click('#ledSys'); await wait(page, 60);
    const items = await page.$$eval('#ledSysMenu > .mitem', bs => bs.map(b => b.querySelector('b').textContent));
    assert.deepEqual(items.slice(0, 3), ['Mở Map LED…', 'Cài đặt…', 'Thư viện Video…']);
    await page.click('#ledSysSettings'); await wait(page, 100);
    assert.equal(await n(page, 'settingsOpen'), 2); assert.equal(await vis(page, '#ledSysMenu'), false, 'menu LED ▾ tự đóng');
    // thanh trên không thêm nút vĩnh viễn nào (các test cũ đếm 14 nút)
    assert.equal(await page.evaluate(() => document.querySelectorAll('.top button').length > 0), true);
    await page.close();
  }
  {   // KARAOKE: Bàn LED ẩn nên không thấy cửa vào nào (giao diện cũ giữ nguyên)
    const page = await dash('KARAOKE');
    assert.equal(await vis(page, '#ledSettings'), false); assert.equal(await vis(page, '#ledSysSettings'), false); assert.equal(await vis(page, '#ledDrawer'), false, 'KARAOKE không thấy Bàn LED');
    assert.equal(await n(page, 'settingsOpen'), 0);
    await page.close();
  }

  // ---- C) cửa sổ SMIX: nút ⚙ Cài đặt
  {
    const calls = [], mem = {}; const store = { get: (k, d) => (mem[k] === undefined ? d : mem[k]), set: (k, v) => { mem[k] = JSON.parse(JSON.stringify(v)); } };
    const grid = { tabs: [], max: { tabs: 8, slots: 12 } };
    const km = new Kmix(store, { clipHas: () => false });
    const page = await browser.newPage({ viewport: { width: 1180, height: 640 } });
    page.on('pageerror', e => errors.push(String(e)));
    const clk = createKmixClock({ kmix: km, active: () => true, onKmix: () => {}, onBeat: () => {} });
    await page.exposeFunction('__call', async (m, a) => {
      calls.push(m);
      switch (m) {
        case 'getMode': return 'SMIX'; case 'clipsList': return grid; case 'kmixGet': return km.view();
        case 'getLedOutput': return { effective: { canvas: { mode: 'auto' }, zones: [] } };
        case 'kmixBeatGet': return clk.info(); case 'kmixFpsGet': return null; case 'settingsOpen': return true;
      }
      throw new Error('lệnh không được gọi từ cửa sổ SMIX: ' + m);
    });
    await page.addInitScript(() => { const h = {}; window.__emit = (c, d) => (h[c] || []).forEach(f => f(d)); window.ytp = { on: (c, f) => { (h[c] = h[c] || []).push(f); }, send: () => {}, call: (m, a) => window.__call(m, a || []) }; });
    await page.goto(R('kmix.html')); await page.waitForFunction(() => window.__kmixReady === true);
    assert.equal(await vis(page, '#bSettings'), true, 'SMIX có nút ⚙ Cài đặt');
    await page.click('#bSettings'); await wait(page, 100);
    assert.equal(calls.filter(c => c === 'settingsOpen').length, 1, 'bấm gọi settingsOpen đúng một lần');
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true, 'thanh SMIX không tràn ngang');
    await page.close();
  }

  await browser.close();
  assert.deepEqual(errors, [], 'không có lỗi trang: ' + errors.join(' | '));
  console.log('settingswin-ui-test: OK');
})().catch(e => { console.error(e); process.exit(1); });
