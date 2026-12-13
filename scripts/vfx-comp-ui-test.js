'use strict';
// U9.6c (giao diện) — cửa sổ SMIX: nút «✦ FX tổng n/8» + hộp «Composition effects» (hiệu ứng toàn composition, nhóm Màu, tối đa 8).
// Chromium thật + «main» giả dùng ĐÚNG main/kmix.js. Chỉ được gọi kmixCompFxSet để sửa (không IPC mới).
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
    calls.push([m, a]);
    switch (m) {
      case 'getMode': return 'SMIX';
      case 'clipsList': return grid;
      case 'kmixGet': return km.view();
      case 'getLedOutput': return { effective: { canvas: { mode: 'auto' }, zones: [] } };
      case 'kmixBeatGet': return { bpm: 120, running: false, beat: 0, pending: null };
      case 'kmixFpsGet': case 'kmixRender': return null;
      case 'kmixCompFxSet': { const r = km.setCompFx(a[0]); if (!r.reason) await push(); return r; }
    }
    throw new Error('lệnh không được gọi trong test này: ' + m);
  });
  await page.addInitScript(() => {
    const h = {}; window.close = () => {};
    window.__emit = (c, d) => (h[c] || []).forEach(f => f(d));
    window.__sent = [];
    window.ytp = { on: (c, f) => { (h[c] = h[c] || []).push(f); }, send: () => {}, call: (m, a) => { window.__sent.push(m); return window.__call(m, a || []); } };
  });
  await page.goto('file://' + path.join(__dirname, '..', 'renderer', 'kmix.html'));
  await page.waitForFunction(() => window.__kmixReady === true);
  const cf = () => km.view().compFx;
  const settle = () => page.waitForTimeout(60);
  const compCalls = () => calls.filter(c => c[0] === 'kmixCompFxSet').length;
  const btn = () => page.locator('#bComp');

  // 1) nút trên thanh SMIX
  assert.equal(await page.textContent('#bCompT'), '✦ FX tổng 0/8', 'nút khi chưa có hiệu ứng');
  assert.ok(/chưa có hiệu ứng – bấm để thêm/.test(await btn().getAttribute('title')), 'tooltip khi rỗng');
  assert.equal(await page.$eval('#cpWrap', e => e.hidden), true, 'mặc định đóng');
  const bx = await btn().boundingBox(), bb = await page.locator('#bBrowser').boundingBox();
  assert.ok(bx && bb && (bx.y + bx.height <= bb.y + 1 || bx.x + bx.width <= bb.x + 1), 'nút nằm trước ▦ Browser (cùng hàng thì bên trái; thanh xuống dòng thì ở hàng trên), không đè');   // thanh SMIX hẹp có thể xuống dòng (tài liệu U9.6c)

  // 2) mở hộp
  await btn().click();
  assert.equal(await page.$eval('#cpWrap', e => e.hidden), false, 'hộp mở');
  assert.equal(await page.textContent('#cpTitle'), 'Composition effects');
  assert.equal(await page.textContent('#cpCount'), '0/8');
  assert.ok(/Chưa có hiệu ứng/.test(await page.textContent('#cpNote')) && /mọi lớp/.test(await page.textContent('#cpNote')), 'gợi ý khi rỗng');
  assert.equal(await page.locator('#cpAddSel optgroup').count(), 1, 'chỉ 1 nhóm (Màu)');
  assert.equal(await page.locator('#cpAddSel option').count(), 11, '11 hiệu ứng Màu, không có Biến dạng');
  assert.equal(await page.locator('#cpAddSel option[value=mirror], #cpAddSel option[value=kaleido]').count(), 0, 'không có hiệu ứng Biến dạng');
  assert.equal(await page.$eval('#cpClear', b => b.disabled), true, 'Xoá hết tắt khi rỗng');
  assert.ok(await page.$eval('#cp', d => d.contains(document.activeElement)), 'con trỏ vào trong hộp');
  assert.equal(await page.textContent('#cpBudget'), '', 'U9.6d: chưa có hiệu ứng thì dòng ngân sách rỗng'); assert.equal(await page.$eval('#cpBudget', e => getComputedStyle(e).display), 'none', 'rỗng thì ẩn');

  // 3) thêm tới trần 8
  const eight = ['sepia', 'invert', 'blackwhite', 'saturation', 'posterize', 'threshold', 'colorize', 'duotone'];
  for (const id of eight) { await page.selectOption('#cpAddSel', id); await page.click('#cpAdd'); await settle(); }
  assert.deepEqual(cf().map(e => e.id), eight, 'thêm vào cuối');
  assert.equal(await page.textContent('#cpCount'), '8/8');
  assert.equal(await page.$eval('#cpAdd', b => b.disabled), true, 'đủ 8 thì khoá nút Thêm');
  assert.equal(await page.$eval('#cpAddSel', b => b.disabled), true);
  assert.equal(await page.locator('#cpList .fxe').count(), 8);
  assert.ok(/Ngân sách hiệu ứng: 18\/24 \(75%\) — gần trần/.test(await page.textContent('#cpBudget')), 'U9.6d: 8 bước = 2 + 8×2 = 18/24 → gần trần');
  assert.equal(await page.$eval('#cpBudget', e => e.className), 'near');
  assert.equal(await page.textContent('#bCompT'), '✦ FX tổng 8/8', 'nút theo dữ liệu');
  assert.ok(await btn().evaluate(b => b.classList.contains('on') && b.classList.contains('has')), 'nút sáng');
  assert.ok(/8\/8 hiệu ứng \(Nâu cổ điển, Đảo màu/.test(await btn().getAttribute('title')), 'tooltip liệt kê');

  // 4) thanh tham số: kéo nhiều lần chỉ gửi ít, thả tay gửi giá trị cuối (mục 5 = Giảm mức màu)
  const before = compCalls();
  const rid = await page.locator('#cpList .fxe').nth(4).locator('input[type=range]').first().getAttribute('id');
  const sl = page.locator('#' + rid);
  const [min, max, step] = await sl.evaluate(r => [+r.min, +r.max, +r.step]);
  const target = Math.min(max, min + step * 7);
  await sl.evaluate((r, vals) => { for (const v of vals) { r.value = String(v); r.dispatchEvent(new Event('input', { bubbles: true })); } r.dispatchEvent(new Event('change', { bubbles: true })); }, [min + step * 4, min + step * 5, min + step * 6, target]);
  await page.waitForTimeout(250);
  assert.ok(cf()[4].p && Object.values(cf()[4].p).length === 1, 'giá trị cuối đã lưu vào mục 5');
  assert.ok(compCalls() - before <= 2, 'kéo 4 nấc chỉ gửi ≤ 2 lệnh (' + (compCalls() - before) + ')');
  assert.equal(cf().length, 8, 'kéo tham số không đổi số mục');
  // ↺ từng tham số
  await page.locator('#cpList .fxe').nth(4).locator('.fxp').first().locator('button').click(); await settle();
  assert.equal(cf()[4].p, undefined, '↺ về mặc định → gỡ khoá p');

  // 5) bật/tắt: tắt hết thì nút hết «sáng»
  await page.locator('#cpList .fxe').nth(0).locator('input[type=checkbox]').click(); await settle();
  assert.equal(cf()[0].on, false, 'tắt Nâu cổ điển');
  assert.ok(await page.locator('#cpList .fxe').nth(0).evaluate(e => e.classList.contains('off')), 'ô mờ khi tắt');
  assert.ok(await btn().evaluate(b => b.classList.contains('on')), 'còn mục bật → nút vẫn sáng');
  for (let i = 1; i < 8; i++) { await page.locator('#cpList .fxe').nth(i).locator('input[type=checkbox]').click(); await settle(); }
  assert.ok(cf().every(e => e.on === false), 'tắt hết');
  assert.ok(await btn().evaluate(b => !b.classList.contains('on') && b.classList.contains('has')), 'tắt hết → nút không sáng, viền đứt');
  assert.ok(/Tất cả đang tắt/.test(await page.textContent('#cpNote')), 'báo tất cả đang tắt');
  for (let i = 0; i < 8; i++) { await page.locator('#cpList .fxe').nth(i).locator('input[type=checkbox]').click(); await settle(); }
  assert.ok(cf().every(e => e.on === undefined), 'bật lại hết (gỡ khoá on)');

  // 6) đổi thứ tự + xoá
  await page.locator('#cpList .fxe').nth(2).getByRole('button', { name: 'Lên trước (chạy trước)' }).click(); await settle();
  assert.deepEqual(cf().slice(0, 3).map(e => e.id), ['sepia', 'blackwhite', 'invert'], '▲');
  assert.equal(await page.locator('#cpList .fxe').nth(0).getByRole('button', { name: 'Lên trước (chạy trước)' }).isDisabled(), true, '▲ của mục đầu tắt');
  assert.equal(await page.locator('#cpList .fxe').nth(7).getByRole('button', { name: 'Xuống sau (chạy sau)' }).isDisabled(), true, '▼ của mục cuối tắt');
  await page.locator('#cpList .fxe').nth(7).locator('.sm.danger').click(); await settle();
  assert.equal(cf().length, 7, '✕ xoá mục cuối');
  assert.equal(await page.$eval('#cpAdd', b => b.disabled), false, 'còn chỗ thì Thêm mở lại');
  assert.equal(await page.textContent('#cpCount'), '7/8');

  // 7) Escape đóng + trả con trỏ, mở lại đúng
  await page.keyboard.press('Escape');
  assert.equal(await page.$eval('#cpWrap', e => e.hidden), true, 'Escape đóng');
  assert.ok(await btn().evaluate(b => document.activeElement === b), 'con trỏ về nút');
  await btn().click(); assert.equal(await page.locator('#cpList .fxe').count(), 7, 'mở lại thấy 7 mục');

  // 8) Tab quay vòng trong hộp (không lọt ra ngoài)
  await page.locator('#cpClose').focus(); await page.keyboard.press('Tab');
  assert.ok(await page.$eval('#cp', d => d.contains(document.activeElement)), 'Tab từ nút cuối quay lại đầu hộp');

  // 9) Xoá hết: bấm 2 lần
  await page.click('#cpClear'); await settle();
  assert.equal(cf().length, 7, 'lần 1 chưa xoá'); assert.ok(/Bấm lần nữa/.test(await page.textContent('#cpClear')));
  await page.click('#cpClear'); await settle();
  assert.equal(cf(), undefined, 'lần 2 xoá hết (gỡ khoá compFx)');
  assert.equal(await page.textContent('#bCompT'), '✦ FX tổng 0/8'); assert.equal(await page.textContent('#cpCount'), '0/8');
  assert.ok(await btn().evaluate(b => !b.classList.contains('has') && !b.classList.contains('on')), 'nút trở về nền');

  // 10) dữ liệu đổi từ nơi khác (main đẩy) → hộp + nút vẽ lại
  km.setCompFx([{ id: 'invert' }, { id: 'sepia', on: false }]); await push(); await settle();
  assert.equal(await page.locator('#cpList .fxe').count(), 2, 'hộp theo dữ liệu mới từ main');
  assert.equal(await page.textContent('#bCompT'), '✦ FX tổng 2/8');

  // 11) click nền tối ngoài hộp = đóng; đóng khi đang kéo vẫn lưu nốt
  await page.mouse.click(5, 5);
  assert.equal(await page.$eval('#cpWrap', e => e.hidden), true, 'bấm nền ngoài hộp = đóng');
  await btn().click();
  const before11 = compCalls();
  const sid = await page.locator('#cpList .fxe').nth(0).locator('input[type=range]').first().getAttribute('id');
  const [mn, mx, st] = await page.locator('#' + sid).evaluate(r => [+r.min, +r.max, +r.step]);
  // kéo rồi đóng NGAY trong cùng một nhịp (chưa tới hẹn giờ 120 ms): lệnh phải được gửi đúng lúc đóng, không chờ hẹn giờ
  const sentNow = await page.locator('#' + sid).evaluate((r, v) => {
    const n0 = window.__sent.filter(m => m === 'kmixCompFxSet').length;
    r.value = String(v); r.dispatchEvent(new Event('input', { bubbles: true }));
    const n1 = window.__sent.filter(m => m === 'kmixCompFxSet').length;   // chưa gửi (đang gom ~120 ms)
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    return [n1 - n0, window.__sent.filter(m => m === 'kmixCompFxSet').length - n0, document.getElementById('cpWrap').hidden];
  }, Math.min(mx, mn + st * 9));
  assert.deepEqual(sentNow, [0, 1, true], 'kéo: chưa gửi · đóng hộp: gửi nốt ngay (không chờ hẹn giờ) · hộp đã đóng');
  await page.waitForTimeout(250);
  assert.ok(cf()[0].p, 'giá trị cuối đã lưu'); assert.equal(compCalls() - before11, 1, 'chỉ một lệnh cho cú kéo này (hẹn giờ không gửi trùng)');

  // 12) không lỗi, không lệnh lạ, không đụng lớp
  const ms = new Set(calls.map(c => c[0])); for (const m of ms) assert.ok(['getMode', 'clipsList', 'kmixGet', 'getLedOutput', 'kmixBeatGet', 'kmixFpsGet', 'kmixRender', 'kmixCompFxSet'].includes(m), 'lệnh lạ: ' + m);
  assert.ok(km.get().layers.every(l => !l.fx), 'Video FX từng lớp không bị đụng');
  assert.deepEqual(errors, [], 'không lỗi trang');
  await browser.close();
  console.log('vfx-comp-ui-test: OK');
})().catch(e => { console.error(e); process.exit(1); });
