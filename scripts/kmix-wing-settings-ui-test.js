'use strict';
// U5.3 (giao diện) — cánh gà: (A) menu chuột phải lớp «Là cánh gà / Bỏ cánh gà», dòng «Cánh gà · …» và thẻ GỘP (một thanh phát cho cả nhóm dùng chung video);
// (B) Cài đặt → «Chế độ cánh gà» (3 nút Độc lập / Nhân đôi / Chia video). Chromium thật + "main" giả dùng ĐÚNG main/kmix.js và main/kmixclock.js.
const { chromium } = require('playwright');
const path = require('path'), assert = require('assert');
const { Kmix } = require('../main/kmix');
const { createKmixClock } = require('../main/kmixclock');
const R = f => 'file://' + path.join(__dirname, '..', 'renderer', f);

(async () => {
  const browser = await chromium.launch(), errors = [];
  const mem = {}; const store = { get: (k, d) => (mem[k] === undefined ? d : mem[k]), set: (k, v) => { mem[k] = JSON.parse(JSON.stringify(v)); } };
  const slot = (id, name) => ({ id, name, type: 'local', missing: false });
  const grid = { tabs: [{ id: 'tA', name: 'Nền', color: '#e53935', count: 3, slots: [slot('kA1', 'Sóng biển'), slot('kA2', 'Pháo hoa'), slot('kA3', 'Logo')] }], max: { tabs: 8, slots: 12 } };
  const km = new Kmix(store, { clipHas: id => grid.tabs.some(t => t.slots.some(c => c && c.id === id)) });
  const pages = new Set(), push = () => Promise.all([...pages].map(p => p.evaluate(v => window.__emit('kmix', v), km.view()).catch(() => {})));
  const clk = createKmixClock({ kmix: km, active: () => true, onKmix: () => { push(); }, onBeat: () => {} });
  const calls = [];
  const expose = async page => {
    pages.add(page); page.on('pageerror', e => errors.push(String(e))); page.on('dialog', d => d.dismiss());
    await page.exposeFunction('__call', async (m, a) => {
      calls.push(m);
      switch (m) {
        case 'getMode': return 'SMIX';
        case 'clipsList': return grid;
        case 'kmixGet': return km.view();
        case 'getLedOutput': return { effective: { canvas: { mode: 'auto' }, zones: [] } };
        case 'kmixBeatGet': return clk.info();
        case 'kmixFpsGet': case 'kmixRender': return null;
        case 'kmixLayerSet': { const r = km.layerSet(a[0], a[1]); if (!r.reason) await push(); return r; }
        case 'kmixCellSet': { const r = km.cellSet(a[0], a[1], a[2], a[3]); if (!r.reason) await push(); return r; }
        case 'kmixRunCell': { const r = clk.runCell(a[0], a[1]); await push(); return r; }
        case 'kmixWingModeSet': { const r = km.setWingMode(a[0]); if (!r.reason) await push(); return r; }
      }
      throw new Error('lệnh không được gọi trong test này: ' + m);
    });
    await page.addInitScript(() => {
      const h = {}; window.close = () => {};
      window.__emit = (c, d) => (h[c] || []).forEach(f => f(d));
      window.ytp = { on: (c, f) => { (h[c] = h[c] || []).push(f); return () => {}; }, send: () => {}, call: (m, a) => window.__call(m, a || []) };
    });
  };
  const idle = p => p.waitForTimeout(80);

  // ================= A) cửa sổ SMIX
  {
    const page = await browser.newPage({ viewport: { width: 1180, height: 1100 } }); await expose(page);
    await page.goto(R('kmix.html')); await page.waitForFunction(() => window.__kmixReady === true);
    const hdr = i => page.locator('#mx .lh').nth(i);                       // i = 0 là lớp TRÊN CÙNG (Lớp 4)
    const rclick = async i => { await hdr(i).locator('.nm').click({ button: 'right' }); await page.waitForSelector('#lmenu:not([hidden])'); };
    const shown = async (i, sel) => hdr(i).locator(sel).evaluate(e => !e.hidden && e.getClientRects().length > 0 && getComputedStyle(e).display !== 'none');
    const lw = async i => ((await hdr(i).locator('.lw').textContent()) || '').trim();
    const ids = km.get().layers.map(l => l.id);   // ids[0] = Lớp 1 (dưới cùng)

    assert.equal(await page.locator('#mx .lw:not([hidden])').count(), 0, 'chưa có cánh gà: không dòng «Cánh gà» nào, giao diện như cũ');
    // menu: bật «Là cánh gà» cho Lớp 3 (hàng 1) rồi Lớp 2 (hàng 2)
    await rclick(1);
    assert.equal(await page.$eval('#lmWing', b => b.disabled), false, 'Là cánh gà dùng được'); assert.ok((await page.$eval('#lmWing', b => b.textContent)).includes('Là cánh gà'));
    await page.click('#lmWing'); await idle(page);
    assert.equal(km.get().layers[2].role, 'wing', 'Lớp 3 đã là cánh gà'); assert.ok((await page.$eval('#stMain', e => e.textContent)).includes('Lớp 3'));
    assert.equal(await lw(1), 'Cánh gà · Độc lập (mỗi cánh một clip)', 'một cánh, độc lập');
    await rclick(1); assert.ok((await page.$eval('#lmWing', b => b.textContent)).includes('Bỏ cánh gà'), 'đã là cánh gà -> «Bỏ cánh gà»'); await page.keyboard.press('Escape');
    await rclick(2); await page.click('#lmWing'); await idle(page);
    assert.equal(km.get().layers[1].role, 'wing'); assert.equal(await shown(1, '.lw'), true); assert.equal(await shown(0, '.lw'), false, 'lớp thường không có dòng cánh gà');

    // độc lập: hai cánh vẫn là hai thẻ đầy đủ (mỗi cánh một thanh phát)
    assert.equal(await shown(1, '.l3'), true); assert.equal(await shown(2, '.l3'), true); assert.equal(await page.locator('#mx .lh.wing-fol').count(), 0);

    // gán clip + chạy trên hai cánh; chọn Nhân đôi -> GỘP MỘT THẺ
    await page.evaluate(() => 0);
    km.cellSet(null, 1, 0, 'kA1'); km.cellSet(null, 2, 0, 'kA2'); await push();
    await page.evaluate(() => window.__call('kmixRunCell', [1, 0])); await page.evaluate(() => window.__call('kmixRunCell', [2, 0])); await idle(page);
    await page.evaluate(() => window.__call('kmixWingModeSet', ['duplicate'])); await idle(page);
    // dẫn đầu = cánh đầu tiên (thứ tự lớp) có clip = Lớp 2 (hàng 2); Lớp 3 (hàng 1) theo sau
    assert.equal(await lw(2), 'Cánh gà · Nhân đôi (dùng chung video) · 2 cánh', 'thẻ dẫn đầu ghi rõ dùng chung video');
    assert.ok((await lw(1)).startsWith('Cánh gà · Nhân đôi — theo thanh phát của Lớp 2'), 'cánh theo sau trỏ về thẻ dẫn đầu: ' + (await lw(1)));
    assert.equal(await shown(2, '.l3'), true, 'thẻ dẫn đầu giữ thanh phát'); assert.equal(await shown(2, '.l4'), true, '… và thanh tua + giờ');
    assert.equal(await shown(1, '.l3'), false, 'cánh theo sau ẩn hàng phát'); assert.equal(await shown(1, '.l4'), false, '… và ẩn thanh tua/giờ');
    assert.equal(await page.locator('#mx .lh.wing-fol').count(), 1);
    assert.equal(await shown(1, '.l1'), true, 'cánh theo sau vẫn có hàng tên/Ẩn/Riêng/⚙ (Mapping từng cánh không mất)'); assert.equal(await shown(1, '.l2'), true, '… và độ mờ');
    // Chia video: cũng gộp
    await page.evaluate(() => window.__call('kmixWingModeSet', ['split'])); await idle(page);
    assert.ok((await lw(2)).startsWith('Cánh gà · Chia video (dùng chung video)')); assert.equal(await shown(1, '.l3'), false);
    // quay về Độc lập: hai thẻ đầy đủ trở lại; ô/clip/phần đang chạy không đổi
    const before = JSON.stringify({ d: km.get().decks, r: km.runningList() });
    await page.evaluate(() => window.__call('kmixWingModeSet', ['independent'])); await idle(page);
    assert.equal(await shown(1, '.l3'), true); assert.equal(await page.locator('#mx .lh.wing-fol').count(), 0); assert.equal(JSON.stringify({ d: km.get().decks, r: km.runningList() }), before, 'đổi chế độ không đụng ô/phần đang chạy');
    // bỏ cánh gà
    await rclick(1); assert.ok((await page.$eval('#lmWing', b => b.textContent)).includes('Bỏ cánh gà')); await page.click('#lmWing'); await idle(page);
    assert.ok(!('role' in km.get().layers[2]), 'bỏ cánh gà: không còn khoá role (R2)'); assert.equal(await shown(1, '.lw'), false);
    // lớp khoá: menu «Là cánh gà» mờ
    await rclick(0); await page.click('#lmLock'); await idle(page); await rclick(0); assert.equal(await page.$eval('#lmWing', b => b.disabled), true, 'lớp khoá không đổi vai trò được'); await page.keyboard.press('Escape');
    await page.click('#lmenu', { trial: true }).catch(() => {});
    await page.close(); pages.delete(page);
  }

  // ================= B) Cài đặt → Chế độ cánh gà
  {
    const page = await browser.newPage({ viewport: { width: 980, height: 700 } }); await expose(page);
    await page.goto(R('settings.html') + '#wings');
    await page.waitForSelector('#wingPane');
    assert.equal(await page.textContent('#pane h1'), 'Chế độ cánh gà'); assert.equal(await page.locator('#soonBadge').count(), 0, 'không còn «Sắp có»'); assert.equal(await page.locator('#tab-wings .soon').count(), 0);
    assert.equal(await page.locator('#wingOpts [role=radio]').count(), 3);
    assert.deepEqual(await page.$$eval('#wingOpts .otitle', ns => ns.map(n => n.textContent)), ['Độc lập', 'Nhân đôi', 'Chia video (trải dài)']);
    const checked = () => page.$$eval('#wingOpts [role=radio]', bs => bs.filter(b => b.getAttribute('aria-checked') === 'true').map(b => b.dataset.mode));
    await page.waitForFunction(() => document.querySelector('#wingInfo').textContent.length > 0);
    assert.deepEqual(await checked(), ['independent'], 'mặc định Độc lập'); { const n0 = km.get().layers.filter(l => l.role === 'wing').length; assert.equal(await page.textContent('#wingInfo'), n0 ? 'Đang có ' + n0 + ' lớp cánh gà.' : 'Chưa có lớp nào là cánh gà.', 'đếm cánh gà khớp dữ liệu'); }
    km.layerSet(km.get().layers[1].id, { role: 'wing' }); km.layerSet(km.get().layers[2].id, { role: 'wing' });
    await page.click('#wingOpt-split'); await idle(page);
    assert.equal(km.get().wingMode, 'split', 'bấm Chia video ghi vào dữ liệu'); assert.deepEqual(await checked(), ['split']); assert.equal(await page.textContent('#wingInfo'), 'Đang có 2 lớp cánh gà.');
    await page.click('#wingOpt-duplicate'); await idle(page); assert.equal(km.get().wingMode, 'duplicate'); assert.deepEqual(await checked(), ['duplicate']);
    await page.click('#wingOpt-independent'); await idle(page); assert.ok(!('wingMode' in km.get()), 'Độc lập = không ghi khoá (R2)'); assert.deepEqual(await checked(), ['independent']);
    assert.ok((await page.textContent('#wingMsg')).includes('Độc lập'), 'có thông báo trạng thái');
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true, 'không tràn ngang');
    assert.deepEqual([...new Set(calls.filter(c => /^kmix/.test(c) && !['kmixGet', 'kmixWingModeSet', 'kmixLayerSet', 'kmixCellSet', 'kmixRunCell', 'kmixBeatGet', 'kmixFpsGet', 'kmixRender'].includes(c)))], [], 'không gọi lệnh lạ');
    await page.close();
  }

  await browser.close();
  assert.deepEqual(errors, [], 'không lỗi trang: ' + errors.join(' | '));
  console.log('kmix-wing-settings-ui-test: OK');
})().catch(e => { console.error(e); process.exit(1); });
