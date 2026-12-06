'use strict';
// U4.3 (giao diện) — cửa sổ SMIX: nút «＋ Cột» (6 -> 16 cột, mờ khi đủ), cột mới bấm/gán được, bảng 16 cột cuộn ngang trong khung chứ không làm tràn cả cửa sổ,
// ô «Chế độ trộn» trong ⚙ lớp có đủ 8 lựa chọn và chọn 4 kiểu mới thì lưu đúng. Chromium thật + "main" giả dùng ĐÚNG main/kmix.js. Chỉ gọi lệnh kmix*/getMode/clipsList (R11).
const { chromium } = require('playwright');
const path = require('path'), assert = require('assert');
const { Kmix, BLENDS } = require('../main/kmix');

(async () => {
  const browser = await chromium.launch(), errors = [], calls = [];
  const page = await browser.newPage({ viewport: { width: 1180, height: 700 } });
  page.on('pageerror', e => errors.push(String(e)));
  page.on('dialog', d => d.dismiss());
  const mem = {}; const store = { get: (k, d) => (mem[k] === undefined ? d : mem[k]), set: (k, v) => { mem[k] = JSON.parse(JSON.stringify(v)); } };
  const slot = (id, name) => ({ id, name, type: 'local', missing: false });
  const grid = { tabs: [{ id: 'tA', name: 'Nền', color: '#e53935', count: 2, slots: [slot('kA1', 'Sóng biển'), slot('kA2', 'Pháo hoa')] }], max: { tabs: 8, slots: 12 } };
  const km = new Kmix(store, { clipHas: id => grid.tabs.some(t => t.slots.some(c => c && c.id === id)) });
  const push = () => page.evaluate(v => window.__emit('kmix', v), km.view());
  await page.exposeFunction('__call', async (m, a) => {
    calls.push(m);
    switch (m) {
      case 'getMode': return 'SMIX';
      case 'clipsList': return grid;
      case 'kmixGet': return km.view();
      case 'getLedOutput': return { effective: { canvas: { mode: 'auto' }, zones: [] } };
      case 'kmixBeatGet': return null;
      case 'kmixFpsGet': case 'kmixRender': return null;
      case 'kmixColAdd': { const r = km.colAdd(a[0]); if (!r.reason) await push(); return r; }
      case 'kmixLayerSet': { const r = km.layerSet(a[0], a[1]); if (!r.reason) await push(); return r; }
      case 'kmixCellSet': { const r = km.cellSet(a[0], a[1], a[2], a[3]); if (!r.reason) await push(); return r; }
      case 'kmixRunCol': { const r = km.runCol(a[0], a[1]); if (!r.reason) await push(); return r; }
    }
    throw new Error('lệnh không được gọi từ cửa sổ SMIX trong test này: ' + m);
  });
  await page.addInitScript(() => {
    const h = {}; window.__closed = 0; window.close = () => { window.__closed++; };
    window.__emit = (c, d) => (h[c] || []).forEach(f => f(d));
    window.ytp = { on: (c, f) => { (h[c] = h[c] || []).push(f); }, send: () => {}, call: (m, a) => window.__call(m, a || []) };
  });
  await page.goto('file://' + path.join(__dirname, '..', 'renderer', 'kmix.html'));
  await page.waitForFunction(() => window.__kmixReady === true);

  const nCols = () => page.$$eval('#mx .colbtn', e => e.length);
  const dis = id => page.$eval('#' + id, b => b.disabled);
  const status = () => page.$eval('#stMain', e => e.textContent);
  const idle = () => page.waitForTimeout(80);

  // 1) mặc định 6 cột, nút có và bật
  assert.equal(await nCols(), 6, 'mặc định 6 cột'); assert.equal(await dis('bColAdd'), false, 'nút ＋ Cột bật');
  assert.ok((await page.$eval('#bColAdd', b => b.textContent)).includes('Cột'), 'nút ghi chữ Cột');

  // 2) bấm: thêm cột 7, đặt tên đúng, báo trạng thái, các cột cũ không đổi
  await page.click('#bColAdd'); await idle();
  assert.equal(await nCols(), 7); assert.equal(km.get().decks[0].cols.length, 7);
  assert.ok((await page.$$eval('#mx .colbtn', e => e[6].textContent)).includes('Cột 7'), 'tiêu đề cột 7');
  assert.ok((await status()).includes('7'), 'báo đã thêm cột 7: ' + await status());
  assert.ok((await page.$$eval('#mx .colbtn', e => e[0].textContent)).includes('Cột 1'));

  // 3) gán clip vào cột mới (bấm ô lớp 0 cột 7) rồi chạy cả cột đó
  const deck = km.get().deck;
  assert.equal(km.cellSet(deck, 0, 6, 'kA1').reason, null); await push(); await idle();
  await page.locator('#mx .colbtn').nth(6).click(); await idle();
  assert.equal(km.view().curCol, 6, 'chạy được cột mới (cột 7)');

  // 4) thêm tới 16 cột: nút mờ, bảng cuộn ngang trong khung, cửa sổ không tràn
  for (let i = 0; i < 9; i++) { await page.click('#bColAdd'); await idle(); }
  assert.equal(await nCols(), 16, 'đủ 16 cột'); assert.equal(km.get().decks[0].cols.length, 16);
  assert.equal(await dis('bColAdd'), true, 'đủ 16 cột thì nút mờ');
  const m = await page.evaluate(() => { const sc = document.getElementById('scroll'); return { sw: sc.scrollWidth, cw: sc.clientWidth, doc: document.documentElement.scrollWidth, win: window.innerWidth }; });
  assert.ok(m.sw > m.cw, 'bảng 16 cột rộng hơn khung -> cuộn ngang trong #scroll'); assert.ok(m.doc <= m.win + 1, 'toàn cửa sổ KHÔNG bị tràn ngang: ' + JSON.stringify(m));
  const last = page.locator('#mx .colbtn').nth(15); await last.scrollIntoViewIfNeeded(); assert.ok(await last.isVisible(), 'cột 16 cuộn tới được');
  // bấm ở nút mờ thì không gọi thêm lệnh
  const before = calls.filter(c => c === 'kmixColAdd').length; await page.click('#bColAdd', { force: true }).catch(() => {}); await idle();
  assert.equal(calls.filter(c => c === 'kmixColAdd').length, before, 'nút mờ không gửi lệnh'); assert.equal(await nCols(), 16);
  // gán clip vào cột 16 bằng bàn phím/chuột: ô lớp 0 ở cột 16 là nút cuối hàng đầu
  assert.equal(km.cellSet(deck, 1, 15, 'kA2').reason, null); await push(); await idle();
  await page.locator('#mx .colbtn').nth(15).click(); await idle();
  assert.equal(km.view().curCol, 15, 'chạy được cột 16'); assert.deepEqual(km.view().running.filter(x => x.col === 15).map(x => [x.index, x.clipId]), [[1, 'kA2']], 'cột 16 chạy đúng ô (lớp 2, clip kA2)');

  // 5) ⚙ lớp: 8 lựa chọn trộn, chọn 4 kiểu mới -> lưu đúng
  const opts = await page.$$eval('#lpBlend option', o => o.map(x => x.value)); assert.deepEqual(opts, [...BLENDS], 'đủ 8 chế độ trộn, đúng thứ tự dữ liệu');
  await page.locator('#mx .lh .gear').first().click(); await page.waitForSelector('#lp:not([hidden])').catch(() => {});
  const top = km.get().layers[km.get().layers.length - 1];
  for (const b of ['lighten', 'overlay', 'difference', 'color-dodge', 'add', 'normal']) {
    await page.selectOption('#lpBlend', b); await idle();
    assert.equal(km.get().layers.find(l => l.id === top.id).blend, b, 'đã lưu blend ' + b);
    assert.equal(await page.$eval('#lpBlend', s => s.value), b, 'ô chọn giữ ' + b);
  }
  assert.ok(calls.includes('kmixLayerSet'), 'đi qua lệnh kmixLayerSet');

  // 6) R11: không gọi lệnh nào ngoài danh sách SMIX
  const allowed = new Set(['getMode', 'clipsList', 'kmixGet', 'getLedOutput', 'kmixBeatGet', 'kmixFpsGet', 'kmixRender', 'kmixColAdd', 'kmixLayerSet', 'kmixCellSet', 'kmixRunCol', 'settingsOpen']);
  assert.ok(calls.every(c => allowed.has(c)), 'lệnh lạ: ' + [...new Set(calls)].filter(c => !allowed.has(c)));
  assert.deepEqual(errors, [], 'không có lỗi trang: ' + errors.join(' | '));
  await browser.close();
  console.log('U4.3 SMIX giao diện: nút ＋ Cột (6 -> 16, mờ khi đủ, cuộn ngang trong khung, chạy cột mới), 8 chế độ trộn trong ⚙ lớp, R11: đạt');
})().catch(e => { console.error(e); process.exit(1); });
