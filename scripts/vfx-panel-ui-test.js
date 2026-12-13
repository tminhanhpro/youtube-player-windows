'use strict';
// U9.5b (giao diện) — cửa sổ SMIX: nút «V» trên mỗi lớp + hộp «Video FX · <lớp>». Chromium thật + «main» giả dùng ĐÚNG main/kmix.js.
// Kiểm: tooltip đúng chữ plan, thêm (≤ 4), tham số (thanh trượt gửi giá trị cuối, ↺), bật/tắt, đổi thứ tự, xoá, Xoá hết bấm 2 lần, lớp khoá chỉ xem, Escape trả con trỏ về nút V,
// mọi thay đổi chỉ đi qua kmixLayerSet({ fx }) (không IPC mới).
const { chromium } = require('playwright');
const path = require('path'), assert = require('assert');
const { Kmix } = require('../main/kmix');

(async () => {
  const browser = await chromium.launch(), errors = [], calls = [];
  const page = await browser.newPage({ viewport: { width: 1280, height: 1000 } });
  page.on('pageerror', e => errors.push(String(e)));
  const mem = {}; const store = { get: (k, d) => (mem[k] === undefined ? d : JSON.parse(JSON.stringify(mem[k]))), set: (k, v) => { mem[k] = JSON.parse(JSON.stringify(v)); } };
  const grid = { tabs: [{ id: 'tA', name: 'Nền', color: '#e53935', count: 1, slots: [{ id: 'kA1', name: 'Sóng biển', type: 'local', missing: false }] }], max: { tabs: 8, slots: 12 } };
  const km = new Kmix(store, { clipHas: id => id === 'kA1' });
  const push = () => page.evaluate(v => window.__emit('kmix', v), km.view());
  await page.exposeFunction('__call', async (m, a) => {
    calls.push([m, a]);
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
  const L0 = km.get().layers[0].id, bottomV = () => page.locator('#mx .lh').last().locator('.sm.vfx');   // hàng cuối = lớp 1 (dưới cùng)
  const fx = () => km.get().layers[0].fx;
  const settle = () => page.waitForTimeout(60);
  const fxCalls = () => calls.filter(c => c[0] === 'kmixLayerSet' && c[1][1] && 'fx' in c[1][1]).length;

  // 1) nút V
  const n = km.get().layers.length;
  assert.equal(await page.locator('#mx .lh .sm.vfx').count(), n, 'mỗi lớp một nút V');
  assert.equal(await bottomV().textContent(), 'V');
  assert.equal(await bottomV().getAttribute('title'), 'Video FX: chưa có hiệu ứng – bấm để thêm', 'tooltip đúng chữ plan');
  const order = await page.locator('#mx .lh').last().locator('.l1 > *').evaluateAll(es => es.map(e => e.textContent));
  assert.ok(order.indexOf('V') === order.indexOf('⚙') - 1, 'V nằm ngay trước ⚙');

  // 2) mở hộp
  await bottomV().click();
  assert.equal(await page.$eval('#fxWrap', e => e.hidden), false, 'hộp mở');
  assert.ok((await page.textContent('#fxTitle')).startsWith('Video FX · '), 'tiêu đề');
  assert.equal(await page.textContent('#fxCount'), '0/4');
  assert.ok(/Chưa có hiệu ứng/.test(await page.textContent('#fxNote')), 'gợi ý khi rỗng');
  assert.equal(await page.locator('#fxAddSel optgroup').count(), 2, '2 nhóm trong ô thêm');
  assert.equal(await page.locator('#fxAddSel option').count(), 23, '23 hiệu ứng');
  assert.equal(await page.$eval('#fxClear', b => b.disabled), true, 'Xoá hết tắt khi rỗng');

  // 3) thêm 4, trần
  for (const id of ['sepia', 'kaleido', 'twirl', 'ripple']) { await page.selectOption('#fxAddSel', id); await page.click('#fxAdd'); await settle(); }
  assert.deepEqual(fx().map(e => e.id), ['sepia', 'kaleido', 'twirl', 'ripple'], 'thêm vào cuối');
  assert.equal(await page.textContent('#fxCount'), '4/4');
  assert.equal(await page.$eval('#fxAdd', b => b.disabled), true, 'đủ 4 thì khoá nút Thêm');
  assert.equal(await page.locator('#fxList .fxe').count(), 4);
  assert.equal(await bottomV().textContent(), 'V4'); assert.ok(await bottomV().evaluate(b => b.classList.contains('on') && b.classList.contains('has')), 'V sáng');
  assert.ok(/4\/4 hiệu ứng \(Nâu cổ điển, Kính vạn hoa, Xoáy, Gợn nước\)/.test(await bottomV().getAttribute('title')), 'tooltip liệt kê');
  assert.ok(/động/.test(await page.locator('#fxList .fxe').nth(3).textContent()), 'đánh dấu hiệu ứng động');

  // 4) thanh tham số: kéo nhiều lần chỉ gửi ít, thả tay gửi giá trị cuối
  const before = fxCalls();
  const seg = page.locator('#fxp-1-segments');
  await seg.evaluate(r => { for (const v of [7, 8, 9, 10]) { r.value = String(v); r.dispatchEvent(new Event('input', { bubbles: true })); } r.dispatchEvent(new Event('change', { bubbles: true })); });
  await page.waitForTimeout(250);
  assert.equal(fx()[1].p.segments, 10, 'giá trị cuối đã lưu');
  assert.ok(fxCalls() - before <= 2, 'kéo 4 nấc chỉ gửi ≤ 2 lệnh (' + (fxCalls() - before) + ')');
  assert.equal(await page.textContent('#fxList .fxe:nth-child(2) .fxp .fxv'), '10', 'số hiện cạnh thanh');
  // ↺ tham số
  await page.locator('#fxList .fxe').nth(1).locator('.fxp').first().locator('button').click(); await settle();
  assert.equal(fx()[1].p, undefined, '↺ về mặc định → gỡ khoá p');

  // 5) bật/tắt
  await page.locator('#fxList .fxe').nth(0).locator('input[type=checkbox]').click(); await settle();
  assert.equal(fx()[0].on, false, 'tắt sepia');
  assert.ok(await page.locator('#fxList .fxe').nth(0).evaluate(e => e.classList.contains('off')), 'ô mờ khi tắt');
  // 6) đổi thứ tự: Xoáy lên
  await page.locator('#fxList .fxe').nth(2).getByRole('button', { name: 'Lên trước (vẽ trước)' }).click(); await settle();
  assert.deepEqual(fx().map(e => e.id), ['sepia', 'twirl', 'kaleido', 'ripple'], '▲');
  assert.equal(await page.locator('#fxList .fxe').nth(0).getByRole('button', { name: 'Lên trước (vẽ trước)' }).isDisabled(), true, '▲ của mục đầu bị tắt');
  // 7) xoá một
  await page.locator('#fxList .fxe').nth(3).locator('.sm.danger').click(); await settle();
  assert.deepEqual(fx().map(e => e.id), ['sepia', 'twirl', 'kaleido'], '✕');
  assert.equal(await page.$eval('#fxAdd', b => b.disabled), false, 'còn chỗ thì Thêm mở lại');

  // 8) Escape đóng + trả con trỏ, mở lại vẫn đúng
  await page.keyboard.press('Escape');
  assert.equal(await page.$eval('#fxWrap', e => e.hidden), true, 'Escape đóng');
  assert.ok(await bottomV().evaluate(b => document.activeElement === b), 'con trỏ về nút V');
  await bottomV().click(); assert.equal(await page.locator('#fxList .fxe').count(), 3, 'mở lại thấy 3 mục');

  // 9) Xoá hết: bấm 2 lần
  await page.click('#fxClear'); await settle();
  assert.equal(fx().length, 3, 'lần 1 chưa xoá'); assert.ok(/Bấm lần nữa/.test(await page.textContent('#fxClear')));
  await page.click('#fxClear'); await settle();
  assert.equal(fx(), undefined, 'lần 2 xoá hết (gỡ khoá fx)'); assert.equal(await bottomV().textContent(), 'V');
  await page.click('#fxClose');

  // 10) dữ liệu đổi từ nơi khác (main đẩy) → hộp vẽ lại
  await bottomV().click();
  km.layerSet(L0, { fx: [{ id: 'invert' }] }); await push(); await settle();
  assert.equal(await page.locator('#fxList .fxe').count(), 1, 'hộp theo dữ liệu mới từ main');

  // 11) lớp khoá: chỉ xem
  km.layerSet(L0, { locked: true }); await push(); await settle();
  assert.ok(/đang khoá/.test(await page.textContent('#fxNote')), 'báo lớp khoá');
  assert.equal(await page.$$eval('#fx .body input, #fx .body select, #fxAdd, #fxClear', es => es.every(e => e.disabled)), true, 'mọi điều khiển tắt');
  await page.keyboard.press('Escape');
  assert.equal(await bottomV().isDisabled(), false, 'lớp khoá vẫn mở hộp để xem');

  // 12) không lỗi, không lệnh lạ
  const ms = new Set(calls.map(c => c[0])); for (const m of ms) assert.ok(['getMode', 'clipsList', 'kmixGet', 'getLedOutput', 'kmixBeatGet', 'kmixFpsGet', 'kmixRender', 'kmixLayerSet'].includes(m), 'lệnh lạ: ' + m);
  assert.deepEqual(errors, [], 'không lỗi trang');
  await browser.close();
  console.log('vfx-panel-ui-test: OK');
})().catch(e => { console.error(e); process.exit(1); });
