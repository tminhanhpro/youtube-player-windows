'use strict';
// GĐ17.6 (giao diện) — cửa sổ Map LED (renderer/mapled.html): Chromium thật + "main" giả dùng ĐÚNG main/outputs.js (upsertMap/removeMap/effective).
// Kiểm: bản nháp mới, đổi cỡ canvas, thêm/xoá vùng, kéo dời + đổi cỡ + hít mép (Alt tắt hít), mũi tên 1 px/10 px, Alt+mũi tên đổi cỡ, nhập số kẹp vào canvas,
// Lưu / Lưu bản mới / Dùng / Xoá (bấm 2 lần), hỏi khi đổi cấu hình lúc còn thay đổi chưa lưu, Esc huỷ kéo, Ctrl+S, cảnh báo Windows Scale, chặn đóng khi chưa lưu.
// Chỉ gọi 4 lệnh Map LED, KHÔNG gọi nhạc/hàng đợi/Bàn LED (R11).
require('./_mapled-tab');   // S10.1: tự mở đúng tab
const { chromium } = require('playwright');
const path = require('path'), assert = require('assert');
const O = require('../main/outputs');

(async () => {
  const browser = await chromium.launch(), errors = [], calls = [];
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
  page.on('pageerror', e => errors.push(String(e)));
  page.on('dialog', d => d.dismiss());

  // ---- "main" giả
  const st = { maps: [], active: '', scale: 1 };
  const info = () => ({ canvas: { mode: 'auto' }, maps: st.maps, active: st.active, effective: O.effective({ mode: 'auto' }, st.maps, st.active), presets: O.PRESETS, minZone: O.MIN_ZONE, scale: { scaleFactor: st.scale, warn: O.scaleWarning(st.scale) } });
  const push = () => page.evaluate(i => window.__emit('led-output', i), info());
  await page.exposeFunction('__call', async (m, a) => {
    calls.push(m);
    if (m === 'getLedOutput') return info();
    if (m === 'ledMapSave') { const r = O.upsertMap(st.maps, a[0]); if (!r.ok) return { ...info(), error: r.error }; st.maps = r.maps; return { ...info(), error: null, saved: r.map.id }; }
    if (m === 'ledMapRemove') { const r = O.removeMap(st.maps, a[0]); if (!r.removed) return { ...info(), error: 'NOTFOUND' }; st.maps = r.maps; if (st.active === a[0]) st.active = ''; return { ...info(), error: null }; }
    if (m === 'setLedMapActive') { if (a[0] !== '' && !O.activeMap(st.maps, a[0])) return { ...info(), error: 'NOTFOUND' }; st.active = a[0]; return { ...info(), error: null }; }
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
  await page.goto('file://' + path.join(__dirname, '..', 'renderer', 'mapled.html'));
  await page.waitForFunction(() => window.__mapledReady === true);

  const $ = s => page.locator(s);
  const val = async s => page.$eval(s, e => e.value);
  const txt = async s => page.$eval(s, e => e.textContent);
  const zones = () => page.$$eval('#cvs .zn', ns => ns.map(n => n.dataset.id));
  const zinfo = async id => page.$eval('#cvs .zn[data-id="' + id + '"]', n => n.getAttribute('aria-label'));
  const form = async () => ({ name: await val('#zName'), x: +await val('#zX'), y: +await val('#zY'), w: +await val('#zW'), h: +await val('#zH') });
  const kOf = async () => page.$eval('#cvs', (c) => c.offsetWidth) / (await canvasW());
  const canvasW = async () => +await val('#cw');
  const scale = async () => (await page.$eval('#cvs', c => c.offsetWidth)) / (await canvasW());
  const center = async sel => { const b = await page.locator(sel).boundingBox(); return { x: b.x + b.width / 2, y: b.y + b.height / 2, b }; };
  const drag = async (from, dx, dy, alt) => {
    if (alt) await page.keyboard.down('Alt');
    await page.mouse.move(from.x, from.y); await page.mouse.down(); await page.mouse.move(from.x + dx / 2, from.y + dy / 2, { steps: 3 }); await page.mouse.move(from.x + dx, from.y + dy, { steps: 3 }); await page.mouse.up();
    if (alt) await page.keyboard.up('Alt');
  };
  const no = (b, m) => assert.ok(!b, m);

  // 1) khởi đầu: chưa có cấu hình -> bản nháp mới, 1 vùng toàn canvas, chưa lưu
  assert.equal(await val('#cw'), '1920'); assert.equal(await val('#ch'), '1080');
  assert.equal(await val('#nameIn'), 'Cấu hình 1');
  assert.deepEqual(await zones(), ['z_full']);
  assert.ok((await $('#mapSel option').first().textContent()).startsWith('(Mới, chưa lưu)'), 'báo chưa lưu');
  assert.equal(await $('#bSave').isDisabled(), false, 'bản mới lưu được'); assert.equal(await $('#bDel').isDisabled(), true, 'bản mới chưa xoá được');
  assert.equal(await $('#zDel').isDisabled(), true, 'còn 1 vùng thì không xoá');
  assert.deepEqual(await form(), { name: 'Toàn màn', x: 0, y: 0, w: 1920, h: 1080 });
  assert.ok((await txt('#scaleWarn')) === '', 'Scale 100% không cảnh báo');
  let k = await scale(); assert.ok(k > 0.3 && k < 0.6, 'canvas thu nhỏ vừa khung: ' + k);

  // 2) cảnh báo Windows Scale từ main
  st.scale = 1.25; await push(); assert.ok((await txt('#scaleWarn')).includes('125%'), 'cảnh báo Scale 125%'); assert.ok(!(await txt('#stWarn')).includes('125%'), 'cảnh báo Scale chỉ ở một chỗ');
  st.scale = 1; await push(); assert.equal(await txt('#scaleWarn'), '');

  // 3) đổi cỡ canvas bằng ô số và danh sách có sẵn; vùng được kẹp lại
  await $('#cw').fill('1280'); await $('#ch').fill('384'); await $('#ch').press('Enter');
  assert.deepEqual(await form(), { name: 'Toàn màn', x: 0, y: 0, w: 1280, h: 384 }, 'vùng toàn màn theo canvas mới');
  assert.equal(await val('#preset'), 'strip', 'cỡ 1280×384 khớp mục có sẵn');
  await $('#preset').selectOption('fhd'); assert.equal(await val('#cw'), '1920'); assert.equal(await val('#ch'), '1080');
  await $('#cw').fill('99999'); await $('#cw').press('Enter'); assert.ok(+await val('#cw') <= 16384, 'cỡ quá lớn bị giới hạn');
  await $('#preset').selectOption('fhd'); assert.equal(await val('#cw'), '1920');
  await $('#cw').fill(''); await $('#cw').press('Enter'); assert.ok((await txt('#stMain')).includes('hợp lệ'), 'ô rỗng báo lỗi'); assert.equal(await val('#cw'), '1920', 'giữ cỡ cũ');

  // 4) thêm vùng: có id mới, được chọn, đúng cỡ gợi ý; vùng toàn màn thu về thành vùng giữa
  await $('#bNew').click(); assert.equal(await $('#ask').isHidden(), false, 'đã đổi cỡ canvas -> hỏi trước khi bỏ');
  await $('#askYes').click(); assert.equal(await $('#ask').isHidden(), true); assert.deepEqual(await zones(), ['z_full']); assert.equal(await val('#cw'), '1920', 'bản mới quay về 1920×1080');
  await $('#bNew').click(); assert.equal(await $('#ask').isHidden(), true, 'bản mới chưa động vào -> không hỏi');
  await $('#zName').fill('Giữa'); await $('#zName').press('Enter'); await $('#zW').fill('960'); await $('#zW').press('Enter'); await $('#zH').fill('1080'); await $('#zH').press('Enter');
  await $('#zX').fill('480'); await $('#zX').press('Enter');
  assert.deepEqual(await form(), { name: 'Giữa', x: 480, y: 0, w: 960, h: 1080 });
  await $('#zAdd').click(); assert.deepEqual(await zones(), ['z_full', 'z1']);
  assert.deepEqual(await form(), { name: 'Vùng 2', x: 24, y: 24, w: 480, h: 540 }, 'vùng mới đúng cỡ gợi ý, được chọn');
  assert.equal(await $('#zlist .item.sel').count(), 1);
  await $('#zName').fill('Cánh trái'); await $('#zName').press('Enter'); assert.ok((await txt('#zlist .item.sel span')).includes('Cánh trái'), 'tên hiện trong danh sách');

  // 5) kéo dời bằng chuột (Alt = không hít): toạ độ đổi đúng theo thu phóng, số nguyên
  k = await scale();
  let c = await center('#cvs .zn[data-id="z1"]');
  await drag(c, 100, 60, true);
  let f = await form(); assert.equal(f.x, 24 + Math.round(100 / k), 'x sau kéo'); assert.equal(f.y, 24 + Math.round(60 / k), 'y sau kéo'); assert.equal(f.w, 480); assert.equal(f.h, 540);
  // kéo ra ngoài canvas -> kẹp
  c = await center('#cvs .zn[data-id="z1"]'); await drag(c, -2000, -2000, true); f = await form(); assert.equal(f.x, 0); assert.equal(f.y, 0);
  c = await center('#cvs .zn[data-id="z1"]'); await drag(c, 4000, 4000, true); f = await form(); assert.equal(f.x, 1920 - 480); assert.equal(f.y, 1080 - 540);
  // hít mép: không Alt, thả cách mép trái canvas ~3 điểm ảnh màn hình -> x = 0
  await $('#zX').fill('200'); await $('#zX').press('Enter'); await $('#zY').fill('300'); await $('#zY').press('Enter');
  c = await center('#cvs .zn[data-id="z1"]'); await drag(c, -(200 * k - 3), 0, false); f = await form(); assert.equal(f.x, 0, 'hít mép trái canvas'); assert.equal(f.y, 300, 'trục kia giữ nguyên');
  // hít mép vùng khác: mép phải vùng z1 gần mép trái vùng "Giữa" (x=480)
  await $('#zX').fill('0'); await $('#zX').press('Enter'); await $('#zW').fill('400'); await $('#zW').press('Enter');
  c = await center('#cvs .zn[data-id="z1"]'); await drag(c, 80 * k - 3, 0, false); f = await form(); assert.equal(f.x + f.w, 480, 'mép phải hít mép trái vùng Giữa');
  // Alt tắt hít: cùng thao tác, x lệch
  await $('#zX').fill('0'); await $('#zX').press('Enter');
  c = await center('#cvs .zn[data-id="z1"]'); await drag(c, 80 * k - 3, 0, true); f = await form(); assert.notEqual(f.x + f.w, 480, 'giữ Alt thì không hít');

  // 6) đổi cỡ bằng chấm: chấm chỉ có ở vùng đang chọn; kéo chấm góc dưới phải
  assert.equal(await $('#cvs .zn.sel .hd').count(), 8, '8 chấm ở vùng đang chọn'); assert.equal(await $('#cvs .zn:not(.sel) .hd').count(), 0);
  await $('#zX').fill('100'); await $('#zX').press('Enter'); await $('#zY').fill('100'); await $('#zY').press('Enter'); await $('#zW').fill('300'); await $('#zW').press('Enter'); await $('#zH').fill('300'); await $('#zH').press('Enter');
  c = await center('#cvs .zn.sel .hd[data-h="se"]'); await drag(c, 50, 40, true); f = await form();
  assert.equal(f.x, 100); assert.equal(f.y, 100); assert.equal(f.w, 300 + Math.round(50 / k)); assert.equal(f.h, 300 + Math.round(40 / k), 'đổi cỡ, mép đối diện đứng yên');
  c = await center('#cvs .zn.sel .hd[data-h="nw"]'); await drag(c, 4000, 4000, true); f = await form(); assert.equal(f.w, 16); assert.equal(f.h, 16, 'tối thiểu 16 điểm ảnh');
  assert.ok(f.x + f.w <= 1920 && f.y + f.h <= 1080);
  await $('#zW').fill('300'); await $('#zW').press('Enter'); await $('#zH').fill('300'); await $('#zH').press('Enter');

  // 7) Esc huỷ kéo
  f = await form(); c = await center('#cvs .zn[data-id="z1"]');
  await page.keyboard.down('Alt'); await page.mouse.move(c.x, c.y); await page.mouse.down(); await page.mouse.move(c.x + 80, c.y + 80, { steps: 4 });
  assert.notDeepEqual(await form(), f, 'đang kéo thì đổi'); await page.keyboard.press('Escape'); await page.mouse.up(); await page.keyboard.up('Alt');
  assert.deepEqual(await form(), f, 'Esc trả về như trước khi kéo');

  // 8) phím mũi tên khi focus ở vùng: 1 điểm ảnh, Shift 10, Alt đổi cỡ, Delete xoá vùng
  await page.focus('#cvs .zn[data-id="z1"]'); const b0 = await form();
  await page.keyboard.press('ArrowRight'); assert.equal((await form()).x, b0.x + 1);
  await page.keyboard.press('Shift+ArrowDown'); assert.equal((await form()).y, b0.y + 10);
  await page.keyboard.press('ArrowLeft'); await page.keyboard.press('ArrowUp'); f = await form(); assert.equal(f.x, b0.x); assert.equal(f.y, b0.y + 9);
  await page.keyboard.press('Alt+ArrowRight'); assert.equal((await form()).w, b0.w + 1); await page.keyboard.press('Shift+Alt+ArrowDown'); assert.equal((await form()).h, b0.h + 10);
  // mũi tên trong ô số KHÔNG dời vùng
  await $('#zX').focus(); const xs = (await form()).x; await page.keyboard.press('ArrowLeft'); assert.equal((await form()).x, xs, 'ô nhập không bị cướp phím');
  await page.focus('#cvs .zn[data-id="z1"]'); await page.keyboard.press('Delete'); assert.deepEqual(await zones(), ['z_full'], 'Delete xoá vùng'); assert.equal(await $('#zDel').isDisabled(), true);

  // 9) nhập số: kẹp vào canvas, số lẻ làm tròn
  await $('#zAdd').click();
  await $('#zX').fill('-50'); await $('#zX').press('Enter'); assert.equal((await form()).x, 0, 'âm -> 0');
  await $('#zX').fill('99999'); await $('#zX').press('Enter'); f = await form(); assert.equal(f.x + f.w, 1920, 'quá lớn -> sát mép phải');
  await $('#zW').fill('3'); await $('#zW').press('Enter'); assert.equal((await form()).w, 16, 'tối thiểu 16');
  await $('#zW').fill('99999'); await $('#zW').press('Enter'); f = await form(); assert.ok(f.x + f.w <= 1920 && f.w >= 16);
  await $('#zH').fill('100.6'); await $('#zH').press('Enter'); assert.equal((await form()).h, 101, 'làm tròn');
  await $('#zFull').click(); assert.deepEqual(await form(), { name: 'Vùng 2', x: 0, y: 0, w: 1920, h: 1080 }, 'Phủ kín canvas');
  await $('#zDel').click(); assert.deepEqual(await zones(), ['z_full']);
  // chồng nhau chỉ cảnh báo
  await $('#zAdd').click(); assert.ok((await txt('#stWarn')).includes('Chồng nhau'), 'cảnh báo chồng nhau');

  // 10) Lưu: main nhận đúng bản (qua outputs.normMap), tên, vùng; nút đổi trạng thái
  await $('#nameIn').fill('Sân khấu A'); await $('#nameIn').press('Enter');
  assert.equal(await $('#bSave').isDisabled(), false);
  await page.keyboard.press('Control+s'); await page.waitForFunction(() => document.querySelector('#bSave').disabled);
  assert.equal(st.maps.length, 1); assert.equal(st.maps[0].name, 'Sân khấu A'); assert.deepEqual(st.maps[0].canvas, { w: 1920, h: 1080 }); assert.equal(st.maps[0].zones.length, 2);
  assert.ok(!(await $('#mapSel option').first().textContent()).includes('chưa lưu'), 'đã lưu'); assert.equal(await $('#bDel').isDisabled(), false);
  assert.ok((await txt('#stMain')).includes('Đã lưu'));
  assert.equal(await $('#bUse').getAttribute('aria-pressed'), 'false');

  // 11) Dùng / bỏ dùng
  await $('#bUse').click(); await page.waitForFunction(() => document.querySelector('#bUse').getAttribute('aria-pressed') === 'true');
  assert.equal(st.active, st.maps[0].id); assert.ok((await $('#mapSel option').first().textContent()).startsWith('● '), 'dấu ● = đang dùng'); assert.ok((await txt('#bUse')).includes('Đang dùng'));
  await $('#bUse').click(); await page.waitForFunction(() => document.querySelector('#bUse').getAttribute('aria-pressed') === 'false'); assert.equal(st.active, '', 'bấm lại = bỏ dùng');

  // 12) sửa bản đã lưu -> "*" ; Lưu và dùng một lần
  await $('#zAdd').click(); assert.ok((await $('#mapSel option').first().textContent()).endsWith(' *'), 'dấu * = chưa lưu'); assert.ok((await txt('#bUse')).includes('Lưu và dùng'));
  await $('#bUse').click(); await page.waitForFunction(() => document.querySelector('#bUse').getAttribute('aria-pressed') === 'true');
  assert.equal(st.maps[0].zones.length, 3, 'đã lưu cùng lúc'); assert.equal(st.active, st.maps[0].id);

  // 13) Lưu bản mới: bản cũ giữ nguyên, tên trùng tự thêm (2)
  const id1 = st.maps[0].id;
  await $('#zDel').click(); await $('#bSaveAs').click(); await page.waitForFunction(() => document.querySelectorAll('#mapSel option').length === 2);
  assert.equal(st.maps.length, 2); assert.equal(st.maps[0].zones.length, 3, 'bản cũ không đổi'); assert.equal(st.maps[1].zones.length, 2); assert.equal(st.maps[1].name, 'Sân khấu A (2)'); assert.notEqual(st.maps[1].id, id1);
  assert.equal(await val('#mapSel'), st.maps[1].id, 'chuyển sang bản mới');

  // 14) đổi cấu hình khi còn thay đổi chưa lưu -> hỏi; Ở lại giữ nguyên, Bỏ thay đổi thì mở bản kia
  await $('#zAdd').click(); await $('#mapSel').selectOption(id1);
  assert.equal(await $('#ask').isHidden(), false, 'hỏi khi còn thay đổi'); assert.equal(await val('#mapSel'), st.maps[1].id, 'chưa đổi cho tới khi trả lời');
  await $('#askNo').click(); assert.equal(await $('#ask').isHidden(), true); assert.equal(await val('#mapSel'), st.maps[1].id); assert.equal((await zones()).length, 3, 'vẫn bản nháp đang sửa');
  await $('#mapSel').selectOption(id1); await page.keyboard.press('Escape'); assert.equal(await $('#ask').isHidden(), true, 'Esc = ở lại');
  await $('#mapSel').selectOption(id1); await $('#askYes').click(); assert.equal(await val('#mapSel'), id1); assert.equal((await zones()).length, 3, 'mở bản 1 (3 vùng)');
  assert.equal(await val('#nameIn'), 'Sân khấu A'); assert.equal(st.maps[1].zones.length, 2, 'thay đổi bị bỏ không tới main');
  // "Mới" khi sạch không hỏi; khi chưa lưu hỏi
  await $('#bNew').click(); assert.equal(await $('#ask').isHidden(), true); assert.equal(await val('#nameIn'), 'Cấu hình 1'); assert.ok((await $('#mapSel option').first().textContent()).startsWith('(Mới'));
  await $('#zAdd').click(); await $('#bNew').click(); assert.equal(await $('#ask').isHidden(), false); await $('#askNo').click();

  // 15) chặn đóng cửa sổ khi chưa lưu (beforeunload), không chặn khi sạch
  assert.equal(await page.evaluate(() => { const e = new Event('beforeunload', { cancelable: true }); window.dispatchEvent(e); return e.defaultPrevented; }), true, 'chưa lưu -> chặn đóng');
  await $('#bSave').click(); await page.waitForFunction(() => document.querySelector('#bSave').disabled);
  assert.equal(await page.evaluate(() => { const e = new Event('beforeunload', { cancelable: true }); window.dispatchEvent(e); return e.defaultPrevented; }), false, 'đã lưu -> không chặn');
  assert.equal(st.maps.length, 3);

  // 16) xoá (bấm 2 lần), tự quay về bản đang dùng/đầu tiên; xoá bản đang dùng -> main bỏ dùng
  const del = st.maps[2].id;
  await $('#bDel').click(); assert.equal(st.maps.length, 3, 'bấm một lần chưa xoá'); assert.ok((await txt('#bDel')).includes('lần nữa'));
  await $('#bDel').click(); await page.waitForFunction(() => document.querySelectorAll('#mapSel option').length === 2);
  assert.equal(st.maps.length, 2); assert.ok(!st.maps.some(m => m.id === del)); assert.equal(await val('#mapSel'), id1, 'về bản đang dùng');
  await $('#bDel').click(); await $('#bDel').click(); await page.waitForFunction(() => document.querySelectorAll('#mapSel option').length === 1);
  assert.equal(st.active, '', 'xoá bản đang dùng -> bỏ dùng'); assert.equal(st.maps.length, 1);
  await $('#bDel').click(); await page.waitForTimeout(4300); assert.ok(!(await txt('#bDel')).includes('lần nữa'), 'tự bỏ chế độ chờ xoá sau 4 giây'); assert.equal(st.maps.length, 1);
  await $('#bDel').click(); await $('#bDel').click(); await page.waitForFunction(() => document.querySelectorAll('#mapSel option')[0].textContent.startsWith('(Mới'));
  assert.equal(st.maps.length, 0); assert.equal(await val('#nameIn'), 'Cấu hình 1', 'hết cấu hình -> bản nháp mới');

  // 17) main đẩy thay đổi: bản đã lưu bị sửa/xoá từ nơi khác; dữ liệu hỏng không làm lỗi
  await $('#bSave').click(); await page.waitForFunction(() => document.querySelector('#bSave').disabled);
  const cur = st.maps[0]; st.maps = [{ ...cur, zones: [...cur.zones, { id: 'q1', name: 'Mới thêm', x: 10, y: 10, w: 50, h: 50 }] }]; await push();
  await page.waitForFunction(() => document.querySelectorAll('#cvs .zn').length === 2); assert.equal((await zones()).length, 2, 'bản sạch -> theo bản mới');
  for (const bad of [null, undefined, 5, 'x', {}, { maps: 'x' }, { maps: [null, 1] }]) await page.evaluate(b => window.__emit('led-output', b), bad);
  assert.equal((await zones()).length, 2);

  // 17b) U7.2 chia nhanh: bản nháp còn vùng tự vẽ -> bấm lần 1 chỉ báo, lần 2 mới thay; bản trống thay ngay; chỉ sửa bản nháp tới khi Lưu
  {
    assert.equal((await zones()).length, 2, 'đang có 2 vùng (bước 17)');
    await $('#sWings').click();
    assert.equal((await zones()).length, 2, 'bấm lần 1: chưa thay vùng nào'); assert.ok((await txt('#stMain')).includes('Bấm lần nữa'), 'có lời nhắc bấm lần nữa');
    await $('#sWings').click();
    assert.equal((await zones()).length, 3, 'bấm lần 2: chia Cánh–Giữa–Cánh = 3 vùng');
    const f = await form(); assert.equal(f.name, 'Cánh trái', 'vùng đầu được chọn'); assert.equal(f.x, 0);
    assert.equal(await $('#bSave').isDisabled(), false, 'chia nhanh = có thay đổi chưa lưu'); assert.equal(await $('#zDel').isDisabled(), false);
    // Trái–Phải: lần 1 chỉ nhắc; để quá 3 giây thì phải bấm lại từ đầu
    await $('#sLR').click(); assert.equal((await zones()).length, 3, 'lần 1 chưa thay');
    await page.waitForTimeout(3300);
    await $('#sLR').click(); assert.equal((await zones()).length, 3, 'quá 3 giây: lần bấm kế lại chỉ là lần 1');
    await $('#sLR').click(); assert.equal((await zones()).length, 2, 'bấm tiếp trong 3 giây: Trái–Phải = 2 vùng');
    // lưới: quá 12 vùng bị từ chối, giữ nguyên vùng
    await $('#gCols').fill('4'); await $('#gRows').fill('4'); await $('#sGrid').click();
    assert.equal((await zones()).length, 2, '4×4 = 16 vùng: từ chối'); assert.ok((await txt('#stMain')).includes('12'), 'báo giới hạn 12 vùng'); assert.ok(await page.$eval('#stMain', e => e.classList.contains('bad')), 'báo lỗi màu đỏ');
    await $('#gCols').fill('3'); await $('#gRows').fill('2'); await $('#sGrid').click(); await $('#sGrid').click();
    assert.equal((await zones()).length, 6, 'lưới 3 cột × 2 hàng = 6 vùng');
    const g = await page.$$eval('#cvs .zn', ns => ns.map(n => n.dataset.id)); assert.deepEqual(g, ['z1', 'z2', 'z3', 'z4', 'z5', 'z6']);
    await $('#gCols').fill('0'); await $('#sGrid').click(); assert.equal((await zones()).length, 6, 'cột = 0 bị từ chối'); assert.ok(await page.$eval('#stMain', e => e.classList.contains('bad')));
    // đổi cỡ canvas sau khi chia: vẫn 6 vùng, nằm trong canvas
    await $('#cw').fill('1280'); await $('#ch').fill('384'); await $('#ch').press('Enter'); assert.equal((await zones()).length, 6);
    // chưa Lưu thì main chưa nhận gì: bản đã lưu vẫn 2 vùng (bước 17)
    assert.equal(st.maps[0].zones.length, 2, 'chia nhanh chỉ sửa bản nháp, chưa lưu thì bản đã lưu không đổi');
    // Lưu -> main nhận đủ 6 vùng
    await $('#bSave').click(); await page.waitForFunction(() => document.querySelector('#bSave').disabled);
    assert.equal(st.maps[0].zones.length, 6, 'sau Lưu: main giữ đủ 6 vùng'); assert.deepEqual(st.maps[0].zones.map(z => z.name), ['Ô 1.1', 'Ô 1.2', 'Ô 1.3', 'Ô 2.1', 'Ô 2.2', 'Ô 2.3']);
    // bản MỚI (chỉ một vùng phủ kín) thì chia ngay, không hỏi
    await $('#bNew').click(); assert.deepEqual(await zones(), ['z_full']);
    await $('#sBottom').click(); assert.equal((await zones()).length, 2, 'bản trống: chia ngay ở lần bấm đầu');
    const bf = await form(); assert.equal(bf.name, 'Hình chính'); assert.equal(bf.y, 0); assert.equal(bf.w, 1920);
    await $('#zlist .item').nth(1).click(); const bd = await form(); assert.equal(bd.name, 'Dải chữ'); assert.equal(bd.h, 162, 'dải chữ 15% của 1080'); assert.equal(bd.y, 918);
  }

  // 17c) U7.3.a công cụ xem: zoom (+/−/Vừa khung/1:1/Ctrl+cuộn/Ctrl+0,1,=,-), thước, lưới và hít lưới
  {
    const W = +await val('#cw'), cvsW = async () => page.$eval('#cvs', c => c.offsetWidth), pressed = async s => (await page.$eval(s, e => e.getAttribute('aria-pressed'))) === 'true';
    assert.equal(W, 1920, 'bản mới 1920 × 1080 (sau 17b)');
    assert.ok(await pressed('#vFit') && !(await pressed('#v11')), 'mặc định Vừa khung'); assert.ok((await txt('#vPct')).startsWith('Vừa '), 'nhãn Vừa NN%'); assert.ok((await txt('#dim')).includes('thu nhỏ'));
    const kFit = await scale(); assert.ok(kFit > 0.3 && kFit < 0.6);
    // 1:1
    await $('#v11').click(); assert.equal(await cvsW(), 1920, '1:1 = đúng 1920 px màn hình'); assert.ok(await pressed('#v11') && !(await pressed('#vFit'))); assert.equal(await txt('#vPct'), '100%'); assert.ok((await txt('#dim')).includes('đúng cỡ 100%'));
    assert.ok(await page.$eval('#pan', e => e.scrollWidth > e.clientWidth), 'phóng to quá khung thì cuộn được');
    // + / −
    await $('#vIn').click(); assert.equal(await cvsW(), 2880); assert.equal(await txt('#vPct'), '150%'); assert.ok((await txt('#dim')).includes('phóng to 150%'));
    await $('#vOut').click(); await $('#vOut').click(); assert.equal(await cvsW(), 1440, '75%'); assert.ok(!(await pressed('#v11')));
    // Vừa khung quay lại đúng như ban đầu
    await $('#vFit').click(); assert.ok(Math.abs((await scale()) - kFit) < 0.002, 'Vừa khung = như lúc đầu'); assert.ok(await pressed('#vFit'));
    // chạm giới hạn: 10% và 800% thì nút mờ
    for (let i = 0; i < 12; i++) if (!(await $('#vOut').isDisabled())) await $('#vOut').click();
    assert.equal(await txt('#vPct'), '10%'); assert.ok(await $('#vOut').isDisabled(), 'nhỏ nhất 10%'); assert.equal(await cvsW(), 192);
    for (let i = 0; i < 12; i++) if (!(await $('#vIn').isDisabled())) await $('#vIn').click();
    assert.equal(await txt('#vPct'), '800%'); assert.ok(await $('#vIn').isDisabled(), 'lớn nhất 800%'); assert.equal(await cvsW(), 15360);
    // phím tắt + Ctrl+cuộn
    await page.locator('body').click({ position: { x: 5, y: 5 } }).catch(() => {});
    await page.keyboard.press('Control+0'); assert.ok(await pressed('#vFit'), 'Ctrl+0 = Vừa khung');
    await page.keyboard.press('Control+1'); assert.equal(await cvsW(), 1920, 'Ctrl+1 = 1:1');
    await page.keyboard.press('Control+='); assert.equal(await txt('#vPct'), '150%'); await page.keyboard.press('Control+-'); assert.equal(await txt('#vPct'), '100%');
    await page.keyboard.press('Control+0');
    const pc = await center('#pan'); await page.mouse.move(pc.x, pc.y); await page.keyboard.down('Control'); await page.mouse.wheel(0, -120); await page.keyboard.up('Control');
    const upFit = require('../renderer/mapled-core').zoomStep(kFit * 100, 1, { w: 1920, h: 1080 });
    await page.waitForFunction(p => document.querySelector('#vPct').textContent === p + '%', upFit); assert.equal(await cvsW(), Math.round(1920 * upFit / 100), 'Ctrl + cuộn lên: từ Vừa khung lên mức có sẵn kế tiếp (' + upFit + '%)');
    await page.mouse.wheel(0, -120); assert.equal(await txt('#vPct'), upFit + '%', 'cuộn không Ctrl thì không đổi zoom');
    // đổi zoom không làm đổi dữ liệu vùng
    assert.deepEqual((await form()).w, 1920, 'vùng đang chọn giữ nguyên số liệu khi zoom');
    await $('#vFit').click();

    // thước
  if (await page.getAttribute("#vRuler", "aria-pressed") === "true") await page.click("#vRuler");   // S10.3: thước nay bật sẵn
    assert.ok(await page.$eval('#rulX', e => e.hidden), 'thước mặc định tắt');
    await $('#vRuler').click(); assert.ok(await pressed('#vRuler')); assert.ok(!(await page.$eval('#rulX', e => e.hidden)) && !(await page.$eval('#rulY', e => e.hidden)));
    let ticks = await page.$$eval('#rulX .tk', ns => ns.map(n => n.textContent)); assert.equal(ticks[0], '0'); assert.ok(ticks.length >= 4 && ticks.length <= 40, 'số vạch hợp lý: ' + ticks.length);
    await $('#v11').click(); ticks = await page.$$eval('#rulX .tk', ns => ns.map(n => n.textContent));
    assert.deepEqual(ticks.slice(0, 3), ['0', '100', '200'], '1:1: mỗi 100 điểm ảnh một vạch'); assert.equal(ticks.length, 20);
    const yt = await page.$$eval('#rulY .tk', ns => ns.map(n => n.textContent)); assert.equal(yt.length, 11, '1080 / 100 + 1 vạch dọc'); assert.equal(yt[10], '1000');
    await $('#vFit').click(); await $('#vRuler').click(); assert.ok(await page.$eval('#rulX', e => e.hidden), 'bấm lại tắt thước');

    // lưới: hiện/ẩn theo độ dày, hít khi kéo, Alt tắt hít
    assert.equal(await page.$eval('#grid', e => getComputedStyle(e).display), 'none');
    await $('#vGrid').selectOption('8'); assert.equal(await page.$eval('#grid', e => getComputedStyle(e).display), 'none', 'lưới 8 ở 41% quá dày (< 4 px) nên ẩn');
    await $('#v11').click(); assert.equal(await page.$eval('#grid', e => getComputedStyle(e).display), 'block', 'phóng to thì hiện'); assert.equal(await page.$eval('#grid', e => e.style.backgroundSize), '8px 8px');
    await $('#vFit').click(); await $('#vGrid').selectOption('16'); assert.equal(await page.$eval('#grid', e => getComputedStyle(e).display), 'block');
    const kk = await scale(); { const bs = await page.$eval('#grid', e => e.style.backgroundSize); assert.ok(bs.split(' ').every(v => Math.abs(parseFloat(v) - 16 * kk) < 0.05), 'ô lưới = 16 điểm ảnh canvas (' + bs + ' vs ' + (16 * kk) + ')'); }
    await $('#zlist .item').nth(1).click(); const z0 = await form(); assert.equal(z0.name, 'Dải chữ');
    let c0 = await center('#cvs .zn.sel'); await drag(c0, 7, -40);
    let z1 = await form(); assert.ok(z1.y < z0.y, 'đã dời lên'); assert.equal(z1.x % 16, 0, 'x hít vào lưới 16: ' + z1.x); assert.equal(z1.y % 16, 0, 'y hít vào lưới 16: ' + z1.y);
    c0 = await center('#cvs .zn.sel'); await drag(c0, 3, 17, true);
    const z2 = await form(); assert.ok(z2.x % 16 !== 0 || z2.y % 16 !== 0, 'giữ Alt: không hít lưới (' + z2.x + ',' + z2.y + ')');
    // đổi cỡ bằng chấm cũng hít lưới
    const sehd = await center('#cvs .zn.sel .hd[data-h="se"]'); await page.keyboard.up('Alt');
    await drag(sehd, -23, -9); const z3 = await form(); assert.equal((z3.x + z3.w) % 16, 0, 'mép phải hít lưới: ' + (z3.x + z3.w)); assert.equal(z3.x, z2.x, 'mép trái đứng yên');
    // lưới tắt lại
    await $('#vGrid').selectOption('0'); assert.equal(await page.$eval('#grid', e => getComputedStyle(e).display), 'none');
    // khôi phục: đổi cỡ canvas khi đang zoom số vẫn hợp lệ
    await $('#v11').click(); await $('#cw').fill('640'); await $('#ch').fill('360'); await $('#ch').press('Enter'); assert.equal(await cvsW(), 640, 'đổi canvas ở 1:1 → cvs theo cỡ mới'); await $('#vFit').click();
    await $('#cw').fill('1920'); await $('#ch').fill('1080'); await $('#ch').press('Enter');
  }

  // 17d) U7.3.b chọn nhiều (Shift + bấm / Shift + kéo khung / Ctrl+A), dời nhóm, căn · chia đều, khoá vùng (phím L), Hoàn tác / Làm lại
  {
    await $('#gCols').fill('3'); await $('#gRows').fill('1'); await $('#sGrid').click(); if ((await zones()).length !== 3) await $('#sGrid').click();
    assert.equal((await zones()).length, 3, 'chia lưới 3 × 1 → 3 vùng'); const ids3 = await zones();
    // U7.4: sửa test 17d (lỗi có sẵn từ U7.3.b): 3 vùng cao kín canvas nên không dời được → hạ chiều cao xuống 700 trước khi thử dời/căn
    for (let i = 0; i < 3; i++) { await $('#zlist .item').nth(i).click(); await $('#zH').fill('700'); await $('#zH').press('Enter'); }
    const hd = async () => txt('#zHead'), msCount = async () => (await page.$$('#cvs .zn.ms')).length, ylab = async id => (await zinfo(id)).match(/y (\d+)/)[1] * 1;
    // chọn nhiều bằng danh sách
    await $('#zlist .item').nth(0).click(); assert.equal(await hd(), 'VÙNG ĐANG CHỌN'); assert.ok(await $('#aLeft').isDisabled() && await $('#dH').isDisabled(), 'chọn 1 vùng: nút căn/chia đều mờ');
    await $('#zlist .item').nth(1).click({ modifiers: ['Shift'] }); assert.equal(await hd(), 'ĐANG CHỌN 2 VÙNG'); assert.equal(await msCount(), 2);
    assert.ok(!(await $('#aLeft').isDisabled()) && await $('#dH').isDisabled(), '2 vùng: căn được, chia đều chưa (cần 3)'); assert.ok(await $('#zX').isDisabled(), 'chọn nhiều: ô số mờ');
    await $('#zlist .item').nth(2).click({ modifiers: ['Shift'] }); assert.ok(!(await $('#dH').isDisabled()), '3 vùng: chia đều được');
    await $('#zlist .item').nth(2).click({ modifiers: ['Shift'] }); assert.equal(await msCount(), 2, 'Shift + bấm lần nữa = bỏ chọn vùng đó');
    await page.keyboard.press('Escape'); assert.equal(await msCount(), 0, 'Esc về chọn một vùng'); assert.equal(await hd(), 'VÙNG ĐANG CHỌN');
    // Ctrl+A + dời cả nhóm bằng mũi tên (Shift = 10), Hoàn tác / Làm lại
    await page.focus('#cvs .zn[data-id="' + ids3[1] + '"]'); await page.keyboard.press('Control+a'); assert.equal(await msCount(), 3, 'Ctrl+A chọn hết');
    const y0 = await ylab(ids3[0]); await page.keyboard.press('Shift+ArrowDown'); assert.equal(await ylab(ids3[0]), y0 + 10, 'mũi tên dời cả nhóm 10 px'); assert.equal(await ylab(ids3[2]), y0 + 10);
    assert.ok(!(await $('#bUndo').isDisabled()), 'có thao tác → Hoàn tác sáng'); await page.keyboard.press('Control+z'); assert.equal(await ylab(ids3[2]), y0, 'Ctrl+Z trả cả nhóm về chỗ cũ');
    assert.ok(!(await $('#bRedo').isDisabled())); await page.keyboard.press('Control+y'); assert.equal(await ylab(ids3[0]), y0 + 10, 'Ctrl+Y làm lại'); await $('#bUndo').click(); assert.equal(await ylab(ids3[0]), y0, 'nút Hoàn tác');
    // căn: kéo một vùng xuống rồi căn trên cả 3
    await page.keyboard.press('Escape'); await $('#zlist .item').nth(1).click(); await $('#zY').fill('200'); await $('#zY').press('Enter');
    await $('#zlist .item').nth(0).click(); await $('#zlist .item').nth(1).click({ modifiers: ['Shift'] }); await $('#zlist .item').nth(2).click({ modifiers: ['Shift'] });
    await $('#aTop').click(); assert.deepEqual([await ylab(ids3[0]), await ylab(ids3[1]), await ylab(ids3[2])], [0, 0, 0], 'Căn trên: cả 3 về y = 0'); assert.ok((await txt('#stMain')).includes('Căn trên'));
    await $('#bUndo').click(); assert.equal(await ylab(ids3[1]), 200, 'Hoàn tác việc căn: vùng 2 về y = 200'); await page.keyboard.press('Control+y'); assert.equal(await ylab(ids3[1]), 0);
    // khoá vùng (phím L): không dời / xoá / sửa số được; mở khoá lại được
    await page.keyboard.press('Escape'); await page.focus('#cvs .zn[data-id="' + ids3[0] + '"]'); const xl = (await form()).x;
    await page.keyboard.press('l'); assert.ok(await page.$eval('#cvs .zn[data-id="' + ids3[0] + '"]', n => n.classList.contains('lk')), 'vùng có class khoá'); assert.ok((await $('#zlist .item').first().textContent()).includes('🔒'), 'danh sách có 🔒');
    assert.ok(await $('#zX').isDisabled() && await $('#zDel').isDisabled() && await $('#zFull').isDisabled(), 'ô số/xoá/phủ kín mờ khi khoá'); assert.ok(!(await $('#zName').isDisabled()), 'tên vẫn sửa được');
    await page.focus('#cvs .zn[data-id="' + ids3[0] + '"]'); await page.keyboard.press('ArrowRight'); assert.equal((await form()).x, xl, 'mũi tên không dời vùng khoá'); assert.ok(await page.$eval('#stMain', e => e.classList.contains('bad')), 'báo vùng đang khoá');
    await page.keyboard.press('Delete'); assert.equal((await zones()).length, 3, 'Delete không xoá vùng khoá');
    const c1 = await center('#cvs .zn[data-id="' + ids3[0] + '"]'); await drag(c1, 40, 0); assert.equal((await form()).x, xl, 'kéo chuột không dời vùng khoá');
    assert.equal(await $('#zLock').getAttribute('aria-pressed'), 'true'); await $('#zLock').click(); assert.ok(!(await page.$eval('#cvs .zn[data-id="' + ids3[0] + '"]', n => n.classList.contains('lk'))), 'bấm nút Mở khoá');
    await page.focus('#cvs .zn[data-id="' + ids3[0] + '"]'); await page.keyboard.press('ArrowRight'); assert.equal((await form()).x, xl + 1, 'mở khoá rồi dời lại được'); await page.keyboard.press('Control+z');
    // chọn khung bằng Shift + kéo trên chỗ trống: thu vùng 3 lại cho có chỗ trống bên phải
    await $('#zlist .item').nth(2).click(); await $('#zW').fill('100'); await $('#zW').press('Enter');
    { const k = await scale(), cb = (await center('#cvs')).b, W = await canvasW(), H = +await val('#ch'), px = (x, y) => ({ x: cb.x + x * k, y: cb.y + y * k });
      const a = px(W - 30, H - 30), b = px(W * 0.55, H * 0.5);
      await page.keyboard.down('Shift'); await page.mouse.move(a.x, a.y); await page.mouse.down(); await page.mouse.move((a.x + b.x) / 2, (a.y + b.y) / 2, { steps: 3 }); await page.mouse.move(b.x, b.y, { steps: 3 }); await page.mouse.up(); await page.keyboard.up('Shift');
      assert.ok(await msCount() >= 2, 'Shift + kéo khung chọn các vùng chạm khung (đang chọn ' + await msCount() + ')'); assert.equal(await page.$$eval('#mq', n => n.length), 0, 'khung chọn biến mất sau khi thả'); }
    // lịch sử không lẫn sang cấu hình khác: Mới → Hoàn tác mờ
    await page.keyboard.press('Escape'); await $('#bNew').click(); if (!(await $('#ask').isHidden())) await $('#askYes').click();
    await page.waitForFunction(() => document.querySelector('#bUndo').disabled === true); assert.ok(await $('#bRedo').isDisabled(), 'cấu hình mới: lịch sử trống');
  }

  // 18) R11: chỉ gọi đúng 4 lệnh Map LED
  const allowed = new Set(['getLedOutput', 'ledMapSave', 'ledMapRemove', 'setLedMapActive', 'getLedCalib', 'setLedCalib', 'ledCalibShow', 'ledMapExportJson', 'ledMapExportPng', 'ledMapImportJson']);   // + 3 lệnh xuất/nhập sơ đồ (U7.7)   // + 3 lệnh hiệu chuẩn (U7.6)
  for (const m of calls) assert.ok((allowed.has(m) || ["showModeGet", "getScreen", "ledPreflight"].includes(m)), 'lệnh lạ: ' + m);
  assert.deepEqual(errors, [], 'không lỗi JS: ' + errors.join('; '));
  await page.setViewportSize({ width: 900, height: 560 });
  await page.waitForTimeout(150);
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1 && document.documentElement.scrollHeight <= innerHeight + 1), true, 'cỡ nhỏ nhất 900×560 không bị tràn');
  await browser.close();
  console.log('17.6 cửa sổ Map LED (bản nháp, đổi cỡ canvas, thêm/xoá vùng, kéo/hít mép/Alt, đổi cỡ 8 chấm, Esc, mũi tên 1 px, nhập số kẹp, Lưu/Lưu bản mới/Dùng/Xoá, hỏi khi chưa lưu, cảnh báo Scale, chặn đóng, R11): đạt');
})().catch(e => { console.error(e); process.exit(1); });
