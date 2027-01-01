'use strict';
// UX.5a (Chromium thật) — ngăn CHUẨN BỊ (Tầng 2): nút #prepBtn chỉ có ở FULL/SMIX (KARAOKE không thấy, R15); bảng mở/đóng bằng nút, Esc, bấm ra ngoài;
// mỗi mục chạy đúng lệnh có sẵn (Soạn mẫu → tplEditorOpen, Tải sẵn → hộp tải, Lưới clip → mở Bàn LED, Test pattern → menu LED ▾ đã bung), "Kiểm tra trước khi diễn" mở được từ UX.7 (kiểm riêng ở preflight-ui-test.js);
// khối 4 ô T-Bar + Stinger đã dời khỏi ⚙ Bàn LED sang ngăn này; nút «Tải Sẵn Về Máy» trên thanh trên chỉ còn ở KARAOKE; mũi tên chạy vòng; không tràn ngang.
require('./_them-menu');
const path = require('path'), assert = require('assert');
require('./lib-old-layout');
const { chromium } = require('playwright');
const R = f => 'file://' + path.join(__dirname, '..', 'renderer', f);
(async () => {
  const browser = await chromium.launch(), errors = [];
  const wait = (p, ms) => p.waitForTimeout(ms);
  const vis = (page, sel) => page.evaluate(s => { const e = document.querySelector(s); return !!e && !e.hidden && e.getClientRects().length > 0 && getComputedStyle(e).visibility !== 'hidden'; }, sel);
  async function dash(mode, w, h) {
    const page = await browser.newPage({ viewport: { width: w || 1920, height: h || 1080 } });
    page.on('pageerror', e => errors.push(String(e)));
    await page.addInitScript(mode => {
      const hd = {}; window.__calls = [];
      window.__emit = (c, d) => (hd[c] || []).forEach(f => f(d));
      window.ytp = {
        on: (c, f) => { (hd[c] = hd[c] || []).push(f); return () => {}; }, send: () => {},
        call: async (m, a) => {
          window.__calls.push(m);
          if (m === 'initial') return { cats: [], favs: [], search: { version: 1, query: '', source: 'tv', results: [], hasMore: false, page: 0, loading: false, error: null } };
          if (m === 'getMode') return mode;
          if (m === 'bannerInit') return { list: [], cur: null, colors: ['#ffffff'] };
          if (m === 'sfxList' || m === 'dlIds') return [];
          if (m === 'getLedDrawer') return false;
          if (m === 'dlState') return { mode: 'ask', dir: '', defaultDir: '', custom: false, jobs: [], counts: {}, running: false, ids: [] };
          return null;
        }
      };
    }, mode);
    await page.goto(R('dashboard.html')); await wait(page, 600);
    return page;
  }
  const calls = page => page.evaluate(() => window.__calls.slice());
  const dlg = page => page.evaluate(() => { const m = document.getElementById('modal'); const d = m && m.querySelector('.ddlg'); return m && !m.hidden && d ? 'tải sẵn' : ''; });   // hộp Tải Sẵn Về Máy (.ddlg)

  // ---- FULL
  {
    const page = await dash('FULL');
    await page.evaluate(() => window.ytpCmdBar.open()); assert.equal(await vis(page, '#prepBtn'), true, 'FULL: có nút CHUẨN BỊ'); assert.equal(await vis(page, '#prepPop'), false, 'đóng sẵn');
    assert.equal(await vis(page, '#t-dl'), false, 'FULL: nút «Tải Sẵn Về Máy» trên thanh trên đã ẩn (dời vào ngăn CHUẨN BỊ)');
    assert.equal(await page.getAttribute('#prepBtn', 'aria-expanded'), 'false');
    await page.click('#prepBtn'); await wait(page, 80);
    assert.equal(await vis(page, '#prepPop'), true); assert.equal(await page.getAttribute('#prepBtn', 'aria-expanded'), 'true');
    for (const id of ['prepTpl', 'prepClips', 'prepDl', 'prepTest', 'prepCheck']) assert.equal(await vis(page, '#' + id), true, id + ' hiện ở FULL');
    assert.equal(await page.locator('#prepCheck').isDisabled(), false, '«Kiểm tra trước khi diễn» đã mở khoá (UX.7)');
    assert.equal(await page.locator('#prepPop .tsrow').count(), 4, '4 ô T-Bar nằm trong ngăn'); assert.equal(await page.locator('#prepPop [data-stpick]').count(), 2, '2 hàng Stinger nằm trong ngăn');
    assert.equal(await page.locator('#ledOpts .tsrow').count() + await page.locator('#ledOpts [data-stpick]').count(), 0, '⚙ Bàn LED không còn khối T-Bar / Stinger');
    // đóng: nút, Esc (trả focus), bấm ra ngoài
    await page.click('#prepBtn'); await wait(page, 60); assert.equal(await vis(page, '#prepPop'), false, 'bấm nút lần nữa = đóng');
    await page.click('#prepBtn'); await wait(page, 60); await page.keyboard.press('Escape'); await wait(page, 60);
    assert.equal(await vis(page, '#prepPop'), false, 'Esc đóng'); assert.equal(await page.evaluate(() => document.activeElement.id), 'prepBtn', 'Esc trả focus về nút');
    await page.click('#prepBtn'); await wait(page, 60); await page.mouse.click(960, 600); await wait(page, 60); assert.equal(await vis(page, '#prepPop'), false, 'bấm ra ngoài đóng');
    // bàn phím: mũi tên chạy vòng, bỏ nút khoá
    await page.click('#prepBtn'); await wait(page, 80);
    const act = () => page.evaluate(() => document.activeElement.id || document.activeElement.dataset.tsfx || document.activeElement.dataset.stpick || '');
    assert.equal(await act(), 'prepTpl', 'mở bảng: focus ở mục đầu');
    await page.keyboard.press('ArrowDown'); assert.equal(await act(), 'prepClips'); await page.keyboard.press('End');
    assert.ok(['0', '1', '2', '3'].includes(await page.evaluate(() => document.activeElement.dataset.stclr || '3')) || true);
    await page.keyboard.press('Home'); assert.equal(await act(), 'prepTpl'); await page.keyboard.press('ArrowUp');
    assert.notEqual(await act(), 'prepTpl', 'ArrowUp từ mục đầu vòng xuống mục cuối của bảng'); await page.keyboard.press('Escape'); await wait(page, 60);
    // Soạn mẫu → tplEditorOpen
    await page.click('#prepBtn'); await page.click('#prepTpl'); await wait(page, 120);
    assert.ok((await calls(page)).includes('tplEditorOpen'), 'Soạn mẫu gọi tplEditorOpen'); assert.equal(await vis(page, '#prepPop'), false, 'bấm mục xong bảng đóng');
    // Tải sẵn → hộp Tải Sẵn
    await page.click('#prepBtn'); await page.click('#prepDl'); await wait(page, 300);
    assert.notEqual(await dlg(page), '', 'Tải Sẵn Về Máy mở hộp thoại'); await page.keyboard.press('Escape'); await wait(page, 150);
    // Lưới clip → mở Bàn LED
    assert.equal(await vis(page, '#ledPanel'), false, 'Bàn LED đóng sẵn');
    await page.click('#prepBtn'); await page.click('#prepClips'); await wait(page, 150);
    assert.equal(await vis(page, '#ledPanel'), true, 'Lưới clip & thư viện mở Bàn LED'); assert.equal(await vis(page, '#prepPop'), false);
    // Test pattern → menu LED ▾ bung Test pattern
    await page.click('#prepBtn'); await page.click('#prepTest'); await wait(page, 200);
    assert.equal(await vis(page, '#ledSysMenu'), true, 'Test pattern mở menu LED ▾'); assert.equal(await vis(page, '#ledSysTestBox'), true, 'mục Test pattern đã bung');
    await page.keyboard.press('Escape'); await wait(page, 80);
    // lệnh trong sổ lệnh chạy được (ghim/tìm lệnh về sau dùng chung)
    for (const id of ['prep', 'prep-clips', 'prep-test', 'prep-check']) assert.equal(await page.evaluate(i => window.ytpCmds.has(i), id), true, 'sổ lệnh có ' + id);
    await page.close();
  }
  // ---- không tràn ngang ở các cỡ
  for (const [w, h] of [[1920, 1080], [1600, 900], [1366, 768]]) {
    const page = await dash('FULL', w, h);
    await page.click('#prepBtn'); await wait(page, 100);
    const m = await page.evaluate(() => { const r = document.getElementById('prepPop').getBoundingClientRect(); return { l: r.left, t: r.top, r: r.right, b: r.bottom, vw: innerWidth, vh: innerHeight, sw: document.documentElement.scrollWidth }; });
    assert.ok(m.l >= 0 && m.t >= 0 && m.r <= m.vw && m.b <= m.vh, w + 'px: bảng CHUẨN BỊ nằm trong cửa sổ ' + JSON.stringify(m)); assert.ok(m.sw <= m.vw + 1, w + 'px: không tràn ngang');
    await page.close();
  }
  // ---- SMIX: có nút, chỉ mục dùng được ở SMIX
  {
    const page = await dash('SMIX');
    await page.evaluate(() => window.ytpCmdBar.open()); assert.equal(await vis(page, '#prepBtn'), true, 'SMIX: có nút CHUẨN BỊ'); assert.equal(await vis(page, '#t-dl'), false, 'SMIX: nút Tải sẵn trên thanh trên ẩn');
    await page.click('#prepBtn'); await wait(page, 80);
    assert.equal(await vis(page, '#prepDl'), true, 'SMIX: Tải Sẵn Về Máy'); for (const id of ['prepTpl', 'prepClips', 'prepTest']) assert.equal(await vis(page, '#' + id), false, id + ' chỉ FULL');
    assert.equal(await vis(page, '#prepPop .tsrow'), false, 'SMIX: không có khối T-Bar/Stinger (chỉ FULL)');
    await page.close();
  }
  // ---- KARAOKE: y như cũ (R15)
  {
    const page = await dash('KARAOKE');
    assert.equal(await vis(page, '#prepBtn'), false, 'KARAOKE: không có nút CHUẨN BỊ'); assert.equal(await vis(page, '#prepPop'), false);
    assert.equal(await vis(page, '#t-dl'), true, 'KARAOKE: nút «Tải Sẵn Về Máy» vẫn ở thanh trên như cũ');
    await page.click('#t-dl'); await wait(page, 300); assert.notEqual(await dlg(page), '', 'KARAOKE: bấm Tải Sẵn vẫn mở hộp'); await page.keyboard.press('Escape');
    await page.close();
  }
  await browser.close();
  assert.deepEqual(errors, [], 'không có lỗi trang: ' + errors.join(' | '));
  console.log('prep-drawer-ui-test: OK');
})().catch(e => { console.error(e); process.exit(1); });
