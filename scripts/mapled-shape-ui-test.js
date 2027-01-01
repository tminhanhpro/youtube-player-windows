'use strict';
// U7.4 (giao diện) — «Hình vùng» trong cửa sổ Map LED (renderer/mapled.html): Chromium thật + "main" giả dùng ĐÚNG main/outputs.js.
// Kiểm: ô chọn 10 hình (mặc định Chữ nhật), đổi hình thì vùng hiện đúng hình (clip-path) mà khung kéo/8 chấm/số X Y Rộng Cao không đổi,
// bản nháp có «chưa lưu», Hoàn tác/Làm lại, chọn nhiều vùng đặt cùng lúc, vùng khoá không bị đổi, Lưu → main giữ hình (chữ nhật không ghi khoá `shape`),
// mở lại cấu hình đang dùng vẫn còn hình, không lỗi JS, chỉ gọi 4 lệnh Map LED (R11), cỡ nhỏ nhất 900×560 không tràn.
require('./_mapled-tab');   // S10.1: tự mở đúng tab
const { chromium } = require('playwright');
const path = require('path'), assert = require('assert');
const O = require('../main/outputs');
const ZS = require('../renderer/zoneshape');

(async () => {
  const browser = await chromium.launch(), errors = [], calls = [];
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
  page.on('pageerror', e => errors.push(String(e)));
  page.on('dialog', d => d.dismiss());

  const st = { maps: [], active: '' };
  const info = () => ({ canvas: { mode: 'auto' }, maps: st.maps, active: st.active, effective: O.effective({ mode: 'auto' }, st.maps, st.active), presets: O.PRESETS, minZone: O.MIN_ZONE, scale: { scaleFactor: 1, size: { width: 1920, height: 1080 } } });
  await page.exposeFunction('__call', async (m, a) => {
    calls.push(m);
    if (m === 'getLedOutput') return info();
    if (m === 'ledMapSave') { const r = O.upsertMap(st.maps, a[0]); if (!r.ok) return { ...info(), error: r.error }; st.maps = r.maps; return { ...info(), error: null, saved: r.map.id }; }
    if (m === 'ledMapRemove') { const r = O.removeMap(st.maps, a[0]); st.maps = r.maps; return { ...info(), error: null }; }
    if (m === 'setLedMapActive') { st.active = a[0]; return { ...info(), error: null }; }
    if (m === 'getLedCalib') return { calib: null, on: false, live: false };   // U7.6: khối HIỆU CHUẨN hỏi trạng thái lúc mở
    if (m === 'setLedCalib') return null;
    if (m === 'ledCalibShow') return { on: a[0] === true };
    throw new Error('lệnh không được gọi từ Map LED: ' + m);
  });
  await page.addInitScript(() => {
    const h = {};
    window.__emit = (c, d) => (h[c] || []).forEach(f => f(d));
    window.ytp = { on: (c, f) => { (h[c] = h[c] || []).push(f); }, send: () => {}, call: (m, a) => window.__call(m, a || []) };
  });
  const open = async () => { await page.goto('file://' + path.join(__dirname, '..', 'renderer', 'mapled.html')); await page.waitForFunction(() => window.__mapledReady === true); };
  await open();

  const $ = s => page.locator(s);
  const val = s => page.$eval(s, e => e.value);
  const txt = s => page.$eval(s, e => e.textContent);
  const zn = id => '#cvs .zn[data-id="' + id + '"]';
  const shaped = id => page.$eval(zn(id), n => n.classList.contains('shaped'));
  const clipOf = id => page.$eval(zn(id) + ' .shp', n => getComputedStyle(n).clipPath);
  const form = async () => ({ x: +await val('#zX'), y: +await val('#zY'), w: +await val('#zW'), h: +await val('#zH') });
  const zlist = () => page.$$eval('#cvs .zn', ns => ns.map(n => n.dataset.id));
  const nPoints = s => (/^polygon\((.+)\)$/.exec(s) || [null, ''])[1].split(',').length;

  // 1) ô chọn: 10 hình đúng thứ tự, mặc định Chữ nhật, vùng chưa có hình
  const opts = await page.$$eval('#zShape option', os => os.map(o => [o.value, o.textContent]));
  assert.deepEqual(opts.map(o => o[0]), ['rect', 'round', 'ellipse', 'hex', 'oct', 'tri', 'diamond', 'star', 'heart', 'lotus'], '10 hình theo thứ tự plan');
  assert.deepEqual(opts.map(o => o[1]), ZS.SHAPES.map(s => s.name), 'tên hiển thị lấy từ module dùng chung');
  assert.equal(await val('#zShape'), 'rect'); assert.equal(await $('#zShape').isDisabled(), false);
  const z0 = (await zlist())[0]; assert.equal(await shaped(z0), false, 'vùng mới: không có class shaped');
  assert.equal(await page.$$eval(zn(z0) + ' .hd', n => n.length), 8, 'vùng đang chọn có 8 chấm đổi cỡ');
  const f0 = await form();

  // 2) đổi hình: vùng hiện đúng hình, khung/số không đổi, bản nháp chưa lưu, 8 chấm vẫn còn
  const before = await txt('#mapSel option:checked');
  await $('#zShape').selectOption('hex');
  assert.equal(await shaped(z0), true); assert.equal(nPoints(await clipOf(z0)), 6, 'lục giác = 6 đỉnh');
  assert.deepEqual(await form(), f0, 'đổi hình không đổi X/Y/Rộng/Cao');
  assert.equal(await page.$$eval(zn(z0) + ' .hd', n => n.length), 8, 'vẫn có 8 chấm sau khi đổi hình');
  assert.ok((await txt('#stMain')).includes('Lục giác'), 'thanh trạng thái báo hình đã đặt');
  assert.ok(!(await $('#bSave').isDisabled()), 'đổi hình = có thay đổi chưa lưu'); assert.ok(before !== undefined);
  for (const [id, n] of [['tri', 3], ['diamond', 4], ['oct', 8], ['star', 10], ['heart', 48], ['lotus', 80]]) { await $('#zShape').selectOption(id); assert.equal(nPoints(await clipOf(z0)), n, id + ': số đỉnh'); }
  await $('#zShape').selectOption('ellipse'); assert.ok((await clipOf(z0)).startsWith('ellipse('), 'elip'); await $('#zShape').selectOption('round'); assert.ok((await clipOf(z0)).startsWith('inset('), 'bo góc');
  await $('#zShape').selectOption('rect'); assert.equal(await shaped(z0), false, 'về Chữ nhật: bỏ shaped'); assert.equal(await clipOf(z0), 'none');

  // 3) Hoàn tác / Làm lại
  await $('#zShape').selectOption('star');
  await $('#bUndo').click(); assert.equal(await shaped(z0), false, 'Hoàn tác: về Chữ nhật'); assert.equal(await val('#zShape'), 'rect', 'ô chọn theo vùng');
  await $('#bRedo').click(); assert.equal(await shaped(z0), true); assert.equal(await val('#zShape'), 'star', 'Làm lại: sao');

  // 4) chọn nhiều vùng: đặt cùng lúc; vùng khoá không bị đổi
  await $('#gCols').fill('3'); await $('#gRows').fill('1'); await $('#sGrid').click(); if ((await zlist()).length !== 3) await $('#sGrid').click();
  const ids = await zlist(); assert.equal(ids.length, 3, 'chia 3 × 1');
  await $('#zlist .item').nth(0).click(); await $('#zlist .item').nth(1).click({ modifiers: ['Shift'] });
  assert.equal(await $('#zShape').isDisabled(), false, 'chọn nhiều: vẫn đặt hình được');
  await $('#zShape').selectOption('heart');
  assert.deepEqual([await shaped(ids[0]), await shaped(ids[1]), await shaped(ids[2])], [true, true, false], 'hai vùng đang chọn có hình, vùng thứ ba không');
  assert.ok((await txt('#stMain')).includes('2 vùng'));
  await page.keyboard.press('Escape'); await $('#zlist .item').nth(2).click(); await page.focus(zn(ids[2])); await page.keyboard.press('l');
  assert.equal(await $('#zShape').isDisabled(), true, 'vùng khoá: ô chọn hình mờ');
  await page.keyboard.press('l');
  await $('#zlist .item').nth(2).click(); await $('#zShape').selectOption('tri'); assert.equal(await shaped(ids[2]), true);
  await page.focus(zn(ids[2])); await page.keyboard.press('l'); await $('#zShape').evaluate(s => { s.disabled = false; s.value = 'oct'; s.dispatchEvent(new Event('change')); });
  assert.equal(nPoints(await clipOf(ids[2])), 3, 'vùng đang khoá không bị đổi hình dù ép gửi sự kiện'); assert.ok(await page.$eval('#stMain', e => e.classList.contains('bad')), 'báo vùng đang khoá');
  await page.focus(zn(ids[2])); await page.keyboard.press('l');

  // 5) kéo/đổi cỡ vẫn bình thường khi vùng có hình (khung chữ nhật là chỗ nắm)
  await $('#zlist .item').nth(0).click(); const xb = (await form()).x; await page.focus(zn(ids[0])); await page.keyboard.press('ArrowRight');
  assert.equal((await form()).x, xb + 1, 'mũi tên vẫn dời vùng có hình'); assert.equal(await shaped(ids[0]), true);

  // 6) Lưu → main giữ hình; chữ nhật không ghi khoá shape; Dùng → mở lại vẫn còn hình
  await $('#zlist .item').nth(1).click(); await $('#zShape').selectOption('rect');
  await page.keyboard.press('Control+s'); await page.waitForFunction(() => document.querySelector('#bSave').disabled);
  assert.equal(st.maps.length, 1); const saved = st.maps[0];
  assert.deepEqual(saved.zones.map(z => z.shape), ['heart', undefined, 'tri'], 'main lưu đúng hình từng vùng');
  assert.ok(!('shape' in saved.zones[1]), 'vùng chữ nhật không có khoá shape trong dữ liệu');
  assert.deepEqual(O.normMap(saved), saved, 'dữ liệu đã lưu là dạng chuẩn');
  await $('#bUse').click(); await page.waitForFunction(() => document.querySelector('#bUse').getAttribute('aria-pressed') === 'true');
  await open();
  const ids2 = await zlist(); assert.equal(ids2.length, 3, 'mở lại: còn 3 vùng');
  assert.deepEqual([await shaped(ids2[0]), await shaped(ids2[1]), await shaped(ids2[2])], [true, false, true], 'mở lại: hình còn nguyên');
  await $('#zlist .item').nth(2).click(); assert.equal(await val('#zShape'), 'tri', 'ô chọn hiện đúng hình của vùng đang chọn');
  assert.ok(await $('#bSave').isDisabled(), 'vừa mở: chưa có thay đổi (so sánh bản nháp tính cả hình)');
  await $('#zShape').selectOption('rect'); assert.ok(!(await $('#bSave').isDisabled()), 'đổi hình rồi → có thay đổi chưa lưu');
  await $('#bUndo').click(); assert.ok(await $('#bSave').isDisabled(), 'Hoàn tác về đúng bản đã lưu → hết «chưa lưu»');

  // 7) R11 + lỗi JS + cỡ nhỏ nhất
  const allowed = new Set(['getLedOutput', 'ledMapSave', 'ledMapRemove', 'setLedMapActive', 'getLedCalib', 'setLedCalib', 'ledCalibShow', 'ledMapExportJson', 'ledMapExportPng', 'ledMapImportJson']);   // + 3 lệnh xuất/nhập sơ đồ (U7.7)   // + 3 lệnh hiệu chuẩn (U7.6)
  for (const m of calls) assert.ok((allowed.has(m) || ["showModeGet", "getScreen", "ledPreflight"].includes(m)), 'lệnh lạ: ' + m);
  assert.deepEqual(errors, [], 'không lỗi JS: ' + errors.join('; '));
  await page.setViewportSize({ width: 900, height: 560 }); await page.waitForTimeout(150);
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1 && document.documentElement.scrollHeight <= innerHeight + 1), true, 'cỡ nhỏ nhất 900×560 không bị tràn');
  await browser.close();
  console.log('U7.4 Map LED — hình vùng (10 hình, clip-path, khung kéo không đổi, Hoàn tác/Làm lại, chọn nhiều, vùng khoá, Lưu/mở lại giữ hình, R11): đạt');
})().catch(e => { console.error(e); process.exit(1); });
