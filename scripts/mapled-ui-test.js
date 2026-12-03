'use strict';
// GĐ17.6 (giao diện) — cửa sổ Map LED (renderer/mapled.html): Chromium thật + "main" giả dùng ĐÚNG main/outputs.js (upsertMap/removeMap/effective).
// Kiểm: bản nháp mới, đổi cỡ canvas, thêm/xoá vùng, kéo dời + đổi cỡ + hít mép (Alt tắt hít), mũi tên 1 px/10 px, Alt+mũi tên đổi cỡ, nhập số kẹp vào canvas,
// Lưu / Lưu bản mới / Dùng / Xoá (bấm 2 lần), hỏi khi đổi cấu hình lúc còn thay đổi chưa lưu, Esc huỷ kéo, Ctrl+S, cảnh báo Windows Scale, chặn đóng khi chưa lưu.
// Chỉ gọi 4 lệnh Map LED, KHÔNG gọi nhạc/hàng đợi/Bàn LED (R11).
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

  // 18) R11: chỉ gọi đúng 4 lệnh Map LED
  const allowed = new Set(['getLedOutput', 'ledMapSave', 'ledMapRemove', 'setLedMapActive']);
  for (const m of calls) assert.ok(allowed.has(m), 'lệnh lạ: ' + m);
  assert.deepEqual(errors, [], 'không lỗi JS: ' + errors.join('; '));
  await page.setViewportSize({ width: 900, height: 560 });
  await page.waitForTimeout(150);
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1 && document.documentElement.scrollHeight <= innerHeight + 1), true, 'cỡ nhỏ nhất 900×560 không bị tràn');
  await browser.close();
  console.log('17.6 cửa sổ Map LED (bản nháp, đổi cỡ canvas, thêm/xoá vùng, kéo/hít mép/Alt, đổi cỡ 8 chấm, Esc, mũi tên 1 px, nhập số kẹp, Lưu/Lưu bản mới/Dùng/Xoá, hỏi khi chưa lưu, cảnh báo Scale, chặn đóng, R11): đạt');
})().catch(e => { console.error(e); process.exit(1); });
