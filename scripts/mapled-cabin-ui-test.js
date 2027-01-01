'use strict';
// U7.5 (giao diện) — «CABIN LED» trong cửa sổ Map LED (renderer/mapled.html): Chromium thật + "main" giả dùng ĐÚNG main/outputs.js.
// Kiểm: ô chọn cabin (3 loại + Tuỳ chỉnh), tính raster/số cabin/m² ngay khi gõ, nhập theo mét, vượt cỡ canvas thì báo đỏ và khoá nút,
// «Đặt làm cỡ canvas» (có Hoàn tác), «Áp dụng cabin» vẽ lưới cabin + kéo/đổi cỡ vùng hít vào ranh giới cabin (Alt tắt hít; thay cho lưới thường),
// cabin nhớ theo máy khi mở lại (nhưng «Áp dụng» thì không), không lỗi JS, chỉ gọi 4 lệnh Map LED (R11), cỡ nhỏ nhất 900×560 không tràn.
require('./_mapled-tab');   // S10.1: tự mở đúng tab
const { chromium } = require('playwright');
const path = require('path'), assert = require('assert');
const O = require('../main/outputs');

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
  const form = async () => ({ x: +await val('#zX'), y: +await val('#zY'), w: +await val('#zW'), h: +await val('#zH') });
  const setNum = async (s, v) => { await $(s).fill(String(v)); await $(s).press('Enter'); };
  const cinfo = () => txt('#cabInfo');
  const gridCss = () => page.$eval('#cabGrid', n => ({ d: getComputedStyle(n).display, bs: n.style.backgroundSize }));
  const dragBy = async (sel, dx, dy, alt) => {   // kéo bằng chuột, dx/dy tính theo điểm ảnh canvas
    const k = await page.evaluate(() => { const c = document.querySelector('#cvs'); return c.getBoundingClientRect().width / parseFloat(document.querySelector('#cw').value); });
    const b = await (await page.$(sel)).boundingBox(), cx = b.x + b.width / 2, cy = b.y + b.height / 2;
    if (alt) await page.keyboard.down('Alt');
    await page.mouse.move(cx, cy); await page.mouse.down(); await page.mouse.move(cx + dx * k / 2, cy + dy * k / 2, { steps: 4 }); await page.mouse.move(cx + dx * k, cy + dy * k, { steps: 4 }); await page.mouse.up();
    if (alt) await page.keyboard.up('Alt');
  };

  // 1) khung mặc định: 3 cabin có sẵn + Tuỳ chỉnh, P3 128×128 (384 mm), 10 × 6; chưa áp dụng cabin, lưới ẩn
  assert.deepEqual(await page.$$eval('#cabPreset option', os => os.map(o => o.value)), ['p3', 'p391', 'p26', 'custom']);
  assert.equal(await val('#cabPreset'), 'p3');
  assert.deepEqual([await val('#cabPw'), await val('#cabPh'), await val('#cabMmw'), await val('#cabMmh'), await val('#cabCols'), await val('#cabRows')], ['128', '128', '384', '384', '10', '6']);
  assert.equal(await cinfo(), 'Raster 1280 × 768 điểm ảnh · 60 cabin · 8,85 m² · 3,84 × 2,304 m');
  assert.equal(await $('#cabApply').getAttribute('aria-pressed'), 'false'); assert.equal((await gridCss()).d, 'none', 'chưa áp dụng: không vẽ lưới cabin');
  assert.equal(await $('#cabSetCanvas').isDisabled(), false);

  // 2) đổi loại cabin giữ số cột × hàng; gõ cột/hàng tính lại ngay (ví dụ plan: 120 cabin · 30 m²)
  await $('#cabPreset').selectOption('p391');
  assert.deepEqual([await val('#cabMmw'), await val('#cabMmh')], ['500', '500']); assert.equal(await cinfo(), 'Raster 1280 × 768 điểm ảnh · 60 cabin · 15 m² · 5 × 3 m');
  await setNum('#cabCols', 12); await setNum('#cabRows', 10);
  assert.equal(await cinfo(), 'Raster 1536 × 1280 điểm ảnh · 120 cabin · 30 m² · 6 × 5 m'); assert.equal(await val('#cabWm'), '6'); assert.equal(await val('#cabHm'), '5');

  // 3) nhập theo mét -> số cột/hàng gần nhất; số sai -> báo đỏ, không đổi
  await $('#cabWm').fill('3'); await $('#cabHm').fill('2'); await $('#cabFromM').click();
  assert.deepEqual([await val('#cabCols'), await val('#cabRows')], ['6', '4']); assert.equal(await cinfo(), 'Raster 768 × 512 điểm ảnh · 24 cabin · 6 m² · 3 × 2 m');
  assert.ok((await txt('#stMain')).includes('6 cột × 4 hàng'));
  await $('#cabWm').fill('0'); await $('#cabHm').press('Enter'); assert.ok(await page.$eval('#stMain', e => e.classList.contains('bad')), 'mét không hợp lệ: báo đỏ'); assert.equal(await val('#cabCols'), '6', 'không đổi');

  // 4) sửa số tay -> «Tuỳ chỉnh»; số lạ ép về khoảng cho phép; chọn lại loại có sẵn
  await setNum('#cabPw', 100); assert.equal(await val('#cabPreset'), 'custom'); assert.ok((await cinfo()).startsWith('Raster 600 × 512'));
  await setNum('#cabPw', 5); assert.equal(await val('#cabPw'), '16', 'nhỏ hơn 16 điểm bị ép lên 16'); await setNum('#cabCols', 0); assert.equal(await val('#cabCols'), '1');
  await $('#cabPreset').selectOption('custom'); assert.equal(await val('#cabPw'), '16', 'chọn Tuỳ chỉnh giữ nguyên số');
  await $('#cabPreset').selectOption('p3'); assert.deepEqual([await val('#cabPw'), await val('#cabPh'), await val('#cabMmw')], ['128', '128', '384']);

  // 5) vượt cỡ canvas: báo đỏ + khoá nút đặt canvas; sửa lại thì mở lại
  await setNum('#cabCols', 200); await setNum('#cabRows', 10);
  assert.ok(await page.$eval('#cabInfo', e => e.classList.contains('bad')) && (await cinfo()).includes('vượt cỡ canvas tối đa'), 'quá 16384 điểm rộng');
  assert.equal(await $('#cabSetCanvas').isDisabled(), true);
  await setNum('#cabCols', 12); await setNum('#cabRows', 10); await $('#cabPreset').selectOption('p391');
  assert.equal(await $('#cabSetCanvas').isDisabled(), false); assert.ok(!(await page.$eval('#cabInfo', e => e.classList.contains('bad'))));

  // 6) «Đặt làm cỡ canvas»: canvas = raster, bản nháp có «chưa lưu», Hoàn tác về cỡ cũ
  const w0 = await val('#cw'), h0 = await val('#ch');
  await $('#cabSetCanvas').click(); assert.deepEqual([await val('#cw'), await val('#ch')], ['1536', '1280']); assert.ok((await txt('#stMain')).includes('1536 × 1280'));
  assert.ok(!(await $('#bSave').isDisabled()), 'đổi canvas = chưa lưu');
  await $('#bUndo').click(); assert.deepEqual([await val('#cw'), await val('#ch')], [w0, h0], 'Hoàn tác về cỡ cũ'); await $('#bRedo').click(); assert.equal(await val('#cw'), '1536');

  // 7) áp dụng cabin: lưới cabin vẽ đúng bước (128 × k), nút đổi chữ; tắt thì ẩn
  await $('#cabApply').click();
  assert.equal(await $('#cabApply').getAttribute('aria-pressed'), 'true'); assert.ok((await txt('#cabApply')).includes('Đang áp dụng'));
  const gc = await gridCss(); assert.equal(gc.d, 'block');
  const k = await page.evaluate(() => document.querySelector('#cvs').getBoundingClientRect().width / 1536);
  assert.ok(Math.abs(parseFloat(gc.bs) - 128 * k) < 0.02, 'bước lưới = 128 × zoom: ' + gc.bs + ' vs ' + (128 * k));
  await $('#cabApply').click(); assert.equal((await gridCss()).d, 'none'); await $('#cabApply').click();

  // 8) kéo vùng hít vào ranh giới cabin (128 điểm), Alt tắt hít, cabin thay lưới thường
  const zid = await page.$eval('#cvs .zn', n => n.dataset.id);
  await setNum('#zW', 200); await setNum('#zH', 200); await setNum('#zX', 50); await setNum('#zY', 70);
  assert.deepEqual(await form(), { x: 50, y: 70, w: 200, h: 200 });
  await dragBy(zn(zid), 100, 60, false); assert.deepEqual(await form(), { x: 128, y: 128, w: 200, h: 200 }, 'x 150->128, y 130->128');
  await dragBy(zn(zid), 100, 100, true); assert.deepEqual(await form(), { x: 228, y: 228, w: 200, h: 200 }, 'giữ Alt: không hít');
  await setNum('#zX', 50); await setNum('#zY', 70); await $('#vGrid').selectOption('16');
  await dragBy(zn(zid), 100, 60, false); assert.deepEqual(await form(), { x: 128, y: 128, w: 200, h: 200 }, 'lưới 16 px bật nhưng cabin thay lưới (nếu theo lưới sẽ ra 144, 144)');
  await $('#cabApply').click(); await setNum('#zX', 50); await setNum('#zY', 70);
  await dragBy(zn(zid), 100, 60, false); assert.deepEqual(await form(), { x: 144, y: 128, w: 200, h: 200 }, 'tắt cabin: lưới 16 px hoạt động lại (150->144, 130->128)');
  await $('#vGrid').selectOption('0'); await $('#cabApply').click();

  // 9) đổi cỡ: chỉ mép đang kéo hít vào ranh giới cabin
  await setNum('#zX', 128); await setNum('#zY', 128);
  await dragBy(zn(zid) + ' .hd[data-h="se"]', 45, 45, false); assert.deepEqual(await form(), { x: 128, y: 128, w: 256, h: 256 }, 'mép phải 373->384, mép dưới 373->384');
  await dragBy(zn(zid) + ' .hd[data-h="nw"]', 140, 140, false); assert.deepEqual(await form(), { x: 256, y: 256, w: 128, h: 128 }, 'kéo góc trái-trên 128 + 140 = 268 -> 256; mép phải/dưới (384) đứng yên');
  await $('#bUndo').click(); assert.deepEqual(await form(), { x: 128, y: 128, w: 256, h: 256 }, 'Hoàn tác một lần kéo = một bước');

  // 10) nhớ theo máy: mở lại cửa sổ vẫn còn cabin + cột × hàng, nhưng KHÔNG còn «Áp dụng cabin»
  page.removeAllListeners('dialog'); page.on('dialog', d => d.accept());   // bản nháp đang «chưa lưu» (đã đổi canvas): chấp nhận hộp «rời trang» để mở lại
  await open();
  assert.equal(await val('#cabPreset'), 'p391'); assert.deepEqual([await val('#cabCols'), await val('#cabRows')], ['12', '10']);
  assert.equal(await $('#cabApply').getAttribute('aria-pressed'), 'false'); assert.equal((await gridCss()).d, 'none');
  assert.ok((await cinfo()).includes('120 cabin · 30 m²'));
  assert.equal(st.maps.length, 0);
  await page.keyboard.press('Control+s'); await page.waitForFunction(() => document.querySelector('#bSave').disabled);
  assert.equal(st.maps.length, 1); assert.ok(!/cab/i.test(JSON.stringify(st.maps[0])), 'cabin không đi vào cấu hình Map LED (R2: không đụng dữ liệu/dự án)');
  await setNum('#cabCols', 7); await $('#cabApply').click();
  assert.equal(await $('#bSave').isDisabled(), true, 'đổi cabin / bật Áp dụng không làm cấu hình thành «chưa lưu»'); await setNum('#cabCols', 12); await $('#cabApply').click();

  // 11) gõ trong ô cabin không kích hoạt phím tắt của vùng (L khoá, Delete xoá)
  const nz = (await page.$$('#cvs .zn')).length;
  await $('#cabRows').focus(); await page.keyboard.press('l'); await page.keyboard.press('Delete');
  assert.equal((await page.$$('#cvs .zn')).length, nz); assert.equal(await page.$$eval('#cvs .zn.lk', n => n.length), 0);

  // 12) R11 + lỗi JS + cỡ nhỏ nhất
  const allowed = new Set(['getLedOutput', 'ledMapSave', 'ledMapRemove', 'setLedMapActive', 'getLedCalib', 'setLedCalib', 'ledCalibShow', 'ledMapExportJson', 'ledMapExportPng', 'ledMapImportJson']);   // + 3 lệnh xuất/nhập sơ đồ (U7.7)   // + 3 lệnh hiệu chuẩn (U7.6)
  for (const m of calls) assert.ok((allowed.has(m) || ["showModeGet", "getScreen", "ledPreflight"].includes(m)), 'lệnh lạ: ' + m);
  assert.deepEqual(errors, [], 'không lỗi JS: ' + errors.join('; '));
  await page.setViewportSize({ width: 900, height: 560 }); await page.waitForTimeout(150);
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1 && document.documentElement.scrollHeight <= innerHeight + 1), true, 'cỡ nhỏ nhất 900×560 không bị tràn');
  await browser.close();
  console.log('U7.5 Map LED — cabin LED & raster (3 loại + tuỳ chỉnh, raster/cabin/m², nhập mét, vượt 8K, đặt canvas + Hoàn tác, lưới cabin, hít khi kéo/đổi cỡ, Alt, nhớ theo máy, R11): đạt');
})().catch(e => { console.error(e); process.exit(1); });
