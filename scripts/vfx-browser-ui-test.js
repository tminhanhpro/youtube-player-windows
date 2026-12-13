'use strict';
// U9.5c (giao diện) — cửa sổ SMIX: bảng Browser → Effects (nút ▦ Browser, ô tìm không dấu, 2 nhóm Color/Distortion, KÉO THẢ vào tên lớp, Enter/nhấp đúp thêm vào lớp chọn).
// Chromium thật + «main» giả dùng ĐÚNG main/kmix.js. Chỉ được gọi kmixLayerSet({ fx }) để sửa (không IPC mới).
const { chromium } = require('playwright');
const path = require('path'), assert = require('assert');
const { Kmix } = require('../main/kmix');

(async () => {
  const browser = await chromium.launch(), errors = [], calls = [];
  const page = await browser.newPage({ viewport: { width: 1400, height: 1000 } });
  page.on('pageerror', e => errors.push(String(e)));
  const mem = {}; const store = { get: (k, d) => (mem[k] === undefined ? d : JSON.parse(JSON.stringify(mem[k]))), set: (k, v) => { mem[k] = JSON.parse(JSON.stringify(v)); } };
  const grid = { tabs: [{ id: 'tA', name: 'Nền', color: '#e53935', count: 1, slots: [{ id: 'kA1', name: 'Sóng biển', type: 'local', missing: false }] }], max: { tabs: 8, slots: 12 } };
  const km = new Kmix(store, { clipHas: id => id === 'kA1' });
  const push = () => page.evaluate(v => window.__emit('kmix', v), km.view());
  await page.exposeFunction('__call', async (m, a) => {
    calls.push(m);
    switch (m) {
      case 'getMode': return 'SMIX';
      case 'clipsList': return grid;
      case 'kmixGet': return km.view();
      case 'getLedOutput': return { effective: { canvas: { mode: 'auto' }, zones: [] } };
      case 'kmixBeatGet': return { bpm: 120, running: false, beat: 0, pending: null };
      case 'kmixFpsGet': case 'kmixRender': return null;
      case 'kmixLayerSet': { const r = km.layerSet(a[0], a[1]); if (!r.reason) await push(); return r; }
    }
    throw new Error('lệnh không được gọi trong test này: ' + m);
  });
  await page.addInitScript(() => {
    const h = {}; window.close = () => {};
    window.__emit = (c, d) => (h[c] || []).forEach(f => f(d));
    window.ytp = { on: (c, f) => { (h[c] = h[c] || []).push(f); }, send: () => {}, call: (m, a) => window.__call(m, a || []) };
  });
  await page.goto('file://' + path.join(__dirname, '..', 'renderer', 'kmix.html'));
  await page.waitForFunction(() => window.__kmixReady === true);
  const layers = () => km.get().layers, top = () => layers()[layers().length - 1], bottom = () => layers()[0];
  const hdr = i => page.locator('#mx .lh').nth(i);   // 0 = lớp trên cùng
  const nLay = layers().length;
  const settle = () => page.waitForTimeout(80);
  const ids = () => page.$$eval('#brwList .bi', es => es.map(e => e.dataset.fx));
  const status = () => page.textContent('#stMain');

  // 1) mở/đóng
  assert.equal(await page.$eval('#brw', e => e.hidden), true, 'mặc định đóng (ma trận rộng như cũ)');
  await page.click('#bBrowser');
  assert.equal(await page.$eval('#brw', e => e.hidden), false, 'mở');
  assert.equal(await page.getAttribute('#bBrowser', 'aria-pressed'), 'true');
  assert.ok(await page.$eval('#brwQ', e => document.activeElement === e), 'con trỏ vào ô tìm');
  assert.equal(await page.textContent('#brwTabFx'), 'Effects', 'tab Effects');
  assert.deepEqual(await page.$$eval('#brwList h3', es => es.map(e => e.textContent)), ['Màu (Color) · 11', 'Biến dạng (Distortion) · 12'], '2 nhóm');
  assert.equal((await ids()).length, 23);
  const sx = await page.$eval('#scroll', e => e.getBoundingClientRect().right), bx = await page.$eval('#brw', e => e.getBoundingClientRect().left);
  assert.ok(sx <= bx + 1, 'bảng nằm bên phải, không đè ma trận');

  // 2) tìm không dấu
  await page.fill('#brwQ', 'duong ham'); assert.deepEqual(await ids(), ['tunnel'], 'tìm không dấu');
  await page.fill('#brwQ', 'mau'); const m = await ids(); assert.ok(m.includes('colorize') && m.includes('posterize'), '«mau» khớp Nhuộm màu, Giảm mức màu');
  await page.fill('#brwQ', 'zzz'); assert.ok(/Không có hiệu ứng nào khớp/.test(await page.textContent('#brwList')), 'báo không khớp');
  await page.press('#brwQ', 'Escape'); assert.equal(await page.inputValue('#brwQ'), '', 'Escape xoá ô tìm'); assert.equal((await ids()).length, 23);
  assert.equal(await page.$eval('#brw', e => e.hidden), false, 'Escape trong ô tìm không đóng bảng');

  // 3) kéo thả vào tên lớp dưới cùng
  await page.locator('#brwList .bi[data-fx="kaleido"]').dragTo(hdr(nLay - 1).locator('.nm')); await settle();
  assert.deepEqual((bottom().fx || []).map(e => e.id), ['kaleido'], 'thả vào lớp dưới cùng');
  assert.equal(await hdr(nLay - 1).locator('.sm.vfx').textContent(), 'V1', 'nút V cập nhật');
  await page.locator('#brwList .bi[data-fx="sepia"]').dragTo(hdr(nLay - 1).locator('.l2')); await settle();
  assert.deepEqual(bottom().fx.map(e => e.id), ['kaleido', 'sepia'], 'thả vào bất kỳ chỗ nào của đầu lớp, thêm vào cuối');
  assert.ok(/Đã thêm Nâu cổ điển/.test(await status()), 'báo đã thêm');
  assert.equal(await page.locator('#mx .lh.dropok, #mx .lh.dropno').count(), 0, 'thả xong không còn viền');
  // thả vào ô clip (không phải đầu lớp) = không làm gì
  await page.locator('#brwList .bi[data-fx="invert"]').dragTo(page.locator('#mx .cellbtn').first()); await settle();
  assert.equal(layers().reduce((n, l) => n + (l.fx || []).length, 0), 2, 'thả vào ô clip không thêm gì');

  // 4) đủ 4 → từ chối
  for (const id of ['twirl', 'ripple']) { await page.locator('#brwList .bi[data-fx="' + id + '"]').dragTo(hdr(nLay - 1).locator('.nm')); await settle(); }
  assert.equal(bottom().fx.length, 4);
  await page.locator('#brwList .bi[data-fx="tile"]').dragTo(hdr(nLay - 1).locator('.nm')); await settle();
  assert.equal(bottom().fx.length, 4, 'quá 4 không thêm'); assert.ok(/đã đủ 4/.test(await status()), 'báo đủ 4');

  // 5) lớp khoá → từ chối
  km.layerSet(top().id, { locked: true }); await push(); await settle();
  await page.locator('#brwList .bi[data-fx="tile"]').dragTo(hdr(0).locator('.nm')); await settle();
  assert.equal(top().fx, undefined, 'lớp khoá không thêm'); assert.ok(/khoá/.test(await status()), 'báo lớp khoá');
  km.layerSet(top().id, { locked: false }); await push(); await settle();

  // 6) bàn phím: ô «thêm vào» (mặc định lớp trên cùng không khoá), Enter / nhấp đúp
  const opts = await page.$$eval('#brwTo option', es => es.map(e => e.value));
  assert.equal(opts.length, nLay, 'ô thêm vào có đủ lớp'); assert.equal(opts[0], top().id, 'lớp trên cùng đứng đầu');
  assert.equal(await page.inputValue('#brwTo'), top().id, 'mặc định lớp trên cùng');
  await page.focus('#brwQ'); await page.keyboard.type('xoay sac'); await page.keyboard.press('ArrowDown');
  assert.ok(await page.$eval('#brwList .bi[data-fx="huerotate"]', e => document.activeElement === e), '↓ từ ô tìm vào danh sách');
  await page.keyboard.press('Enter'); await settle();
  assert.deepEqual(top().fx.map(e => e.id), ['huerotate'], 'Enter thêm vào lớp chọn');
  await page.selectOption('#brwTo', layers()[1].id); await page.fill('#brwQ', '');
  await page.dblclick('#brwList .bi[data-fx="pixelate"]'); await settle();
  assert.deepEqual(layers()[1].fx.map(e => e.id), ['pixelate'], 'nhấp đúp thêm vào lớp vừa chọn');

  // 7) ô «thêm vào» theo lớp mới / đổi tên
  km.layerSet(layers()[1].id, { name: 'Logo' }); await push(); await settle();
  assert.ok((await page.$$eval('#brwTo option', es => es.map(e => e.textContent))).includes('Logo'), 'đổi tên lớp thì ô theo');
  // 8) đóng
  await page.click('#bBrowser');
  assert.equal(await page.$eval('#brw', e => e.hidden), true, 'đóng'); assert.equal(await page.getAttribute('#bBrowser', 'aria-pressed'), 'false');

  for (const c of new Set(calls)) assert.ok(['getMode', 'clipsList', 'kmixGet', 'getLedOutput', 'kmixBeatGet', 'kmixFpsGet', 'kmixRender', 'kmixLayerSet'].includes(c), 'lệnh lạ: ' + c);
  assert.deepEqual(errors, [], 'không lỗi trang');
  await browser.close();
  console.log('vfx-browser-ui-test: OK');
})().catch(e => { console.error(e); process.exit(1); });
