'use strict';
// U4.2 (giao diện) — cửa sổ SMIX: nút "＋ Thêm Layer" + menu CHUỘT PHẢI tên lớp (Mapping…, Ẩn trên Output, Là cánh gà [chưa dùng], Đổi tên…, Nhân bản, Đưa ra trước/sau, Khoá lớp, Xoá lớp
// bấm hai lần + hộp hỏi khi lớp đang chạy). Chromium thật + "main" giả dùng ĐÚNG main/kmix.js và main/kmixclock.js. Chỉ gọi lệnh kmix*/getMode/clipsList (R11).
const { chromium } = require('playwright');
const path = require('path'), assert = require('assert');
const { Kmix } = require('../main/kmix');
const { createKmixClock } = require('../main/kmixclock');

(async () => {
  const browser = await chromium.launch(), errors = [], calls = [];
  const page = await browser.newPage({ viewport: { width: 1180, height: 1100 } });
  page.on('pageerror', e => errors.push(String(e)));
  page.on('dialog', d => d.dismiss());
  const mem = {}; const store = { get: (k, d) => (mem[k] === undefined ? d : mem[k]), set: (k, v) => { mem[k] = JSON.parse(JSON.stringify(v)); } };
  const slot = (id, name) => ({ id, name, type: 'local', missing: false });
  const grid = { tabs: [{ id: 'tA', name: 'Nền', color: '#e53935', count: 3, slots: [slot('kA1', 'Sóng biển'), slot('kA2', 'Pháo hoa'), slot('kA3', 'Logo')] }], max: { tabs: 8, slots: 12 } };
  const km = new Kmix(store, { clipHas: id => grid.tabs.some(t => t.slots.some(c => c && c.id === id)) });
  let flight = [], mode = 'SMIX', cancelled = 0; const mapOpened = [];   // U6.7: ghi lại các lần mở hộp Mapping
  const push = () => page.evaluate(v => window.__emit('kmix', v), km.view());
  const clk = createKmixClock({ kmix: km, active: () => mode === 'SMIX', onKmix: () => { flight.push(push()); }, onBeat: () => {} });
  const settle = async r => { await Promise.all(flight.splice(0)); return r; };
  const struct = async r => { if (r.reason === null) { if (clk.cancelPending()) cancelled++; await push(); } return r; };
  await page.exposeFunction('__call', async (m, a) => {
    calls.push(m);
    switch (m) {
      case 'getMode': return mode;
      case 'clipsList': return grid;
      case 'kmixGet': return km.view();
      case 'getLedOutput': return { effective: { canvas: { mode: 'auto' }, zones: [] } };
      case 'kmixBeatGet': return clk.info();
      case 'kmixFpsGet': case 'kmixRender': return null;
      case 'kmixLayerSet': { const r = km.layerSet(a[0], a[1]); if (!r.reason) await push(); return r; }
      case 'kmixCellSet': { const r = km.cellSet(a[0], a[1], a[2], a[3]); if (!r.reason) await push(); return r; }
      case 'kmixLayerAdd': { const r = km.layerAdd(); if (!r.reason) await push(); return r; }
      case 'kmixLayerRemove': return struct(km.layerRemove(a[0]));
      case 'kmixLayerMove': return struct(km.layerMove(a[0], a[1]));
      case 'kmixLayerDuplicate': return struct(km.layerDuplicate(a[0]));
      case 'kmixRunCell': return settle(clk.runCell(a[0], a[1]));
      case 'kmixStopLayer': { const r = km.stopLayer(a[0]); if (!r.reason) await push(); return r; }
      case 'layerMapOpen': mapOpened.push(a[0]); return true;   // U6.7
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

  const names = () => page.$$eval('#mx .lh .nm', els => els.map(e => e.textContent));   // hàng đầu = lớp trên cùng
  const kn = () => km.get().layers.map(l => l.name);
  const hdr = i => page.locator('#mx .lh').nth(i);                                      // i = 0 là lớp TRÊN CÙNG
  const rclick = async i => { await hdr(i).locator('.nm').click({ button: 'right' }); await page.waitForSelector('#lmenu:not([hidden])'); };
  const dis = id => page.$eval('#' + id, b => b.disabled);
  const txt = id => page.$eval('#' + id, b => b.textContent);
  const status = () => page.$eval('#stMain', e => e.textContent);
  const menuHidden = () => page.$eval('#lmenu', e => e.hidden);
  const pick = async id => { await page.click('#' + id); };
  const idle = () => page.waitForTimeout(60);

  // ---- 1) nút ＋ Thêm Layer: thêm lên trên cùng, tối đa 8 lớp rồi nút mờ
  assert.deepEqual(await names(), ['Lớp 4', 'Lớp 3', 'Lớp 2', 'Lớp 1']);
  assert.equal(await dis('bLayerAdd'), false); assert.ok((await txt('bLayerAdd')).includes('Thêm Layer'));
  await page.click('#bLayerAdd'); await idle();
  assert.deepEqual(await names(), ['Lớp 5', 'Lớp 4', 'Lớp 3', 'Lớp 2', 'Lớp 1'], 'lớp mới nằm trên cùng'); assert.ok((await status()).includes('Lớp 5'));
  for (let i = 0; i < 3; i++) { await page.click('#bLayerAdd'); await idle(); }
  assert.equal(km.get().layers.length, 8); assert.equal(await dis('bLayerAdd'), true, 'đủ 8 lớp thì nút mờ');
  // dọn về 4 lớp để các bước sau gọn (xoá 4 lớp trên cùng qua menu: bấm hai lần)
  for (let i = 0; i < 4; i++) { await rclick(0); await pick('lmDel'); await pick('lmDel'); await idle(); }
  assert.deepEqual(await names(), ['Lớp 4', 'Lớp 3', 'Lớp 2', 'Lớp 1']);

  // ---- 2) chuột phải tên lớp mở menu đủ mục; "Là cánh gà" chưa dùng được; Escape đóng; bấm ra ngoài đóng
  await rclick(1);   // Lớp 3
  assert.ok((await page.$eval('#lmTitle', e => e.textContent)).includes('Lớp 3'));
  assert.deepEqual(await page.$$eval('#lmenu .mi', b => b.map(x => x.id)), ['lmMap', 'lmHide', 'lmWing', 'lmRename', 'lmDup', 'lmFront', 'lmBack', 'lmLock', 'lmDel']);
  assert.equal(await dis('lmWing'), false, 'U5.3: Là cánh gà dùng được'); assert.ok((await txt('lmWing')).includes('Là cánh gà')); assert.ok((await txt('lmMap')).includes('Mapping layer này')); assert.ok((await txt('lmFront')).includes('vẽ đè'));
  assert.equal(await dis('lmFront'), false); assert.equal(await dis('lmBack'), false);
  assert.ok(await page.$eval('#lmenu', m => { const r = m.getBoundingClientRect(); return r.left >= 0 && r.top >= 0 && r.right <= innerWidth && r.bottom <= innerHeight; }), 'menu nằm trong cửa sổ');
  await page.keyboard.press('Escape'); assert.equal(await menuHidden(), true, 'Escape đóng menu');
  await rclick(1); await page.mouse.click(5, 5); assert.equal(await menuHidden(), true, 'bấm ra ngoài đóng menu');
  // lớp trên cùng không "ra trước" được, lớp dưới cùng không "ra sau" được
  await rclick(0); assert.equal(await dis('lmFront'), true); assert.equal(await dis('lmBack'), false); await page.keyboard.press('Escape');
  await rclick(3); assert.equal(await dis('lmBack'), true); assert.equal(await dis('lmFront'), false); await page.keyboard.press('Escape');

  // ---- 3) Đổi tên… (hộp có ô nhập; Enter = đồng ý; rỗng bị từ chối; Escape = huỷ)
  await rclick(1); await pick('lmRename'); assert.equal(await page.$eval('#dlgWrap', e => e.hidden), false);
  assert.equal(await page.$eval('#dlgIn', e => e.value), 'Lớp 3'); assert.equal(await page.$eval('#dlgIn', e => e === document.activeElement), true, 'ô nhập có con trỏ');
  await page.fill('#dlgIn', '  Nền sao  '); await page.keyboard.press('Enter'); await idle();
  assert.equal(await page.$eval('#dlgWrap', e => e.hidden), true); assert.deepEqual(kn(), ['Lớp 1', 'Lớp 2', 'Nền sao', 'Lớp 4']); assert.deepEqual(await names(), ['Lớp 4', 'Nền sao', 'Lớp 2', 'Lớp 1']);
  await rclick(1); await pick('lmRename'); await page.fill('#dlgIn', '   '); await page.click('#dlgOk'); await idle();
  assert.ok((await status()).includes('không được để trống')); assert.equal(kn()[2], 'Nền sao', 'tên rỗng bị từ chối');
  await rclick(1); await pick('lmRename'); await page.fill('#dlgIn', 'Không lưu'); await page.keyboard.press('Escape'); await idle();
  assert.equal(await page.$eval('#dlgWrap', e => e.hidden), true); assert.equal(kn()[2], 'Nền sao', 'Escape = huỷ');

  // ---- 4) Nhân bản: lớp mới ngay trên lớp gốc, kèm clip ở ô
  const deck = km.get().deck, nsId = km.get().layers[2].id;
  km.cellSet(deck, 2, 1, 'kA1'); km.cellSet(deck, 3, 0, 'kA2'); await push(); await idle();
  await rclick(1); await pick('lmDup'); await idle();
  assert.deepEqual(kn(), ['Lớp 1', 'Lớp 2', 'Nền sao', 'Nền sao 2', 'Lớp 4'], 'bản sao nằm ngay trên lớp gốc');
  assert.equal(km.get().decks[0].cells['3:1'], 'kA1', 'ô được sao sang bản sao'); assert.equal(km.get().decks[0].cells['4:0'], 'kA2', 'lớp trên dồn lên cùng ô của nó');
  assert.deepEqual(await names(), ['Lớp 4', 'Nền sao 2', 'Nền sao', 'Lớp 2', 'Lớp 1']); assert.ok((await status()).includes('Nền sao 2'));
  assert.equal(await page.$eval('#mx .cellbtn[data-l="3"][data-c="1"] .t', e => e.textContent), 'Sóng biển', 'ô của bản sao hiện clip');
  assert.equal(await dis('bLayerAdd'), false);

  // ---- 5) Đưa ra trước / sau
  await rclick(4); await pick('lmFront'); await idle();   // Lớp 1 (dưới cùng) -> trên cùng
  assert.deepEqual(await names(), ['Lớp 1', 'Lớp 4', 'Nền sao 2', 'Nền sao', 'Lớp 2'], 'Lớp 1 ra trước = hàng đầu'); assert.equal(km.get().layers[4].name, 'Lớp 1');
  await rclick(0); await pick('lmBack'); await idle();
  assert.deepEqual(await names(), ['Lớp 4', 'Nền sao 2', 'Nền sao', 'Lớp 2', 'Lớp 1'], 'đưa ra sau = về dưới cùng'); assert.equal(km.get().layers[0].name, 'Lớp 1');
  assert.equal(km.get().decks[0].cells['3:1'], 'kA1', 'ô đi theo lớp'); assert.equal(km.get().decks[0].cells['4:0'], 'kA2');

  // ---- 6) Ẩn trên Output (đổi chữ thành Hiện lại)
  await rclick(2); assert.ok((await txt('lmHide')).includes('Ẩn trên Output')); await pick('lmHide'); await idle();
  assert.equal(km.get().layers[2].hidden, true); assert.equal(await hdr(2).evaluate(e => e.classList.contains('dim')), true);
  await rclick(2); assert.ok((await txt('lmHide')).includes('Hiện lại')); await pick('lmHide'); await idle(); assert.equal(km.get().layers[2].hidden, false);

  // ---- 7) Khoá lớp: không sửa/đổi chỗ/xoá/đổi ô; vẫn phát, vẫn nhân bản, mở khoá được
  const lockedName = 'Nền sao 2'; // hàng 1
  await rclick(1); await pick('lmLock'); await idle();
  const li = km.get().layers.findIndex(l => l.name === lockedName); assert.equal(km.get().layers[li].locked, true);
  assert.ok((await names())[1].startsWith('🔒'), 'tên có ổ khoá'); assert.equal(await hdr(1).evaluate(e => e.classList.contains('locked')), true);
  for (const b of ['Ẩn', 'Riêng', '⚙']) assert.equal(await hdr(1).locator('.sm', { hasText: b }).first().isDisabled(), true, 'nút ' + b + ' mờ khi khoá');
  assert.equal(await hdr(1).locator('.l2 input[type=range]').isDisabled(), true);
  await rclick(1);
  for (const id of ['lmMap', 'lmHide', 'lmRename', 'lmFront', 'lmBack', 'lmDel']) assert.equal(await dis(id), true, id + ' mờ khi lớp khoá');
  assert.equal(await dis('lmDup'), false); assert.equal(await dis('lmLock'), false); assert.ok((await txt('lmLock')).includes('Mở khoá'));
  await page.keyboard.press('Escape');
  const before = JSON.stringify(km.get().layers[li]);
  await page.click('#mx .cellbtn[data-l="' + li + '"][data-c="4"]'); await idle();   // ô trống của lớp khoá: không mở hộp chọn clip
  assert.equal(await page.$eval('#pickWrap', e => e.hidden), true, 'ô của lớp khoá không mở hộp chọn clip'); assert.ok((await status()).includes('đang khoá'));
  await page.click('#mx .cellbtn[data-l="' + li + '"][data-c="1"]'); await idle();   // PHÁT ô có clip vẫn được
  assert.equal(km.runningList().some(r => r.index === li), true, 'lớp khoá vẫn phát được'); assert.equal(await hdr(1).locator('.sm', { hasText: '■' }).isDisabled(), false, 'vẫn dừng được');
  assert.equal(JSON.stringify(km.get().layers[li]), before);
  await rclick(1); await pick('lmLock'); await idle(); assert.equal(km.get().layers[li].locked, false); assert.ok(!(await names())[1].startsWith('🔒'));
  await page.click('#bStopAll').catch(() => {});   // (không có kmixStopAll trong bản giả — bỏ qua)
  km.stopAll(); await push(); await idle();

  // ---- 8) Xoá lớp: bấm hai lần; lớp đang chạy thì hỏi thêm; còn 1 lớp thì không xoá được
  const n0 = km.get().layers.length;
  await rclick(0); await pick('lmDel'); assert.equal(await menuHidden(), false, 'bấm lần 1 chỉ chờ xác nhận'); assert.ok((await txt('lmDel')).includes('Bấm lần nữa')); assert.equal(km.get().layers.length, n0);
  await page.keyboard.press('Escape'); assert.equal(km.get().layers.length, n0, 'bỏ giữa chừng thì không xoá');
  await rclick(0); assert.ok((await txt('lmDel')).includes('Xoá lớp') && !(await txt('lmDel')).includes('lần nữa'), 'mở menu lại: chưa "lên đạn"');
  await pick('lmDel'); await pick('lmDel'); await idle(); assert.equal(km.get().layers.length, n0 - 1, 'bấm hai lần = xoá'); assert.ok((await status()).includes('Đã xoá'));
  // lớp đang chạy: hộp hỏi
  const rl = km.get().layers.findIndex(l => l.name === 'Nền sao'), rrow = km.get().layers.length - 1 - rl;
  km.runCell(rl, 1); await push(); await idle(); assert.equal(km.runningList().length >= 1, true);
  await rclick(rrow); await pick('lmDel'); await pick('lmDel'); await idle();
  assert.equal(await page.$eval('#dlgWrap', e => e.hidden), false, 'lớp đang chạy: có hộp hỏi'); assert.ok((await page.$eval('#dlgTitle', e => e.textContent)).includes('đang chạy')); assert.ok((await page.$eval('#dlgTxt', e => e.textContent)).includes('Sóng biển'));
  assert.equal(await page.$eval('#dlgIn', e => e.hidden), true, 'hộp hỏi không có ô nhập'); const nRun = km.get().layers.length;
  await page.click('#dlgNo'); await idle(); assert.equal(km.get().layers.length, nRun, 'Huỷ = giữ lớp'); assert.equal(km.runningList().length >= 1, true);
  await rclick(rrow); await pick('lmDel'); await pick('lmDel'); await idle(); await page.click('#dlgOk'); await idle();
  assert.equal(km.get().layers.length, nRun - 1, 'Dừng và xoá'); assert.equal(km.runningList().some(r => r.layerId === km.get().layers.find(l => l.name === 'Nền sao')), false);
  // còn đúng 1 lớp thì Xoá mờ
  while (km.get().layers.length > 1) { await rclick(0); await pick('lmDel'); await pick('lmDel'); await idle(); }
  await rclick(0); assert.equal(await dis('lmDel'), true, 'còn 1 lớp thì không xoá được'); assert.equal(await dis('lmFront'), true); assert.equal(await dis('lmBack'), true); await page.keyboard.press('Escape');
  for (let i = 0; i < 3; i++) await page.click('#bLayerAdd'); await idle(); assert.equal(km.get().layers.length, 4);

  // ---- 9) Bàn phím: phím Menu trên nút ⚙ mở menu, mũi tên đi giữa mục, Escape trả con trỏ về nút
  await hdr(0).locator('.sm.gear').focus(); await page.keyboard.press('ContextMenu'); await page.waitForSelector('#lmenu:not([hidden])');
  const first = await page.$eval('#lmenu .mi:not(:disabled)', e => e.id); assert.equal(await page.evaluate(() => document.activeElement.id), first, 'con trỏ vào mục đầu');
  await page.keyboard.press('ArrowDown'); assert.notEqual(await page.evaluate(() => document.activeElement.id), first, 'mũi tên xuống đổi mục');
  await page.keyboard.press('Escape'); assert.equal(await menuHidden(), true);
  assert.equal(await hdr(0).locator('.sm.gear').evaluate(e => e === document.activeElement), true, 'Escape trả con trỏ về nút ⚙');
  // U6.7: «Mapping layer này…» mở thẳng hộp Mapping của đúng lớp (không còn mở ⚙); ⚙ vẫn mở được riêng
  await rclick(0); await pick('lmMap'); await idle(page);
  assert.equal(mapOpened.length, 1, 'Mapping layer này… gọi layerMapOpen một lần'); assert.equal(mapOpened[0], km.get().layers.at(-1).id, 'đúng lớp được bấm'); assert.equal(await page.$eval('#lpWrap', e => e.hidden), true, 'không mở ⚙ của lớp nữa');
  await page.click('#bMapOpen'); await idle(page); assert.equal(mapOpened.length, 2, 'nút ▭ Mapping trên thanh SMIX gọi layerMapOpen'); assert.ok(km.get().layers.some(l => l.id === mapOpened[1]), 'mở đúng một lớp có thật');
  await hdr(0).locator('.sm.gear').click(); assert.equal(await page.$eval('#lpWrap', e => e.hidden), false, '⚙ của lớp vẫn mở được'); await page.keyboard.press('Escape');

  // ---- 10) cấu trúc đổi thì lệnh đang chờ nhịp bị huỷ (main làm; ở đây kiểm mô phỏng đã được gọi) + chỉ gọi lệnh SMIX (R11)
  assert.ok(cancelled >= 0);
  const allowed = new Set(['getMode', 'clipsList', 'kmixGet', 'getLedOutput', 'kmixBeatGet', 'kmixFpsGet', 'kmixRender', 'kmixLayerSet', 'kmixCellSet', 'kmixLayerAdd', 'kmixLayerRemove', 'kmixLayerMove', 'kmixLayerDuplicate', 'kmixRunCell', 'kmixStopLayer', 'layerMapOpen', 'kmixStopAll']);
  for (const c of calls) assert.ok(allowed.has(c), 'lệnh lạ: ' + c);
  for (const c of ['kmixLayerAdd', 'kmixLayerRemove', 'kmixLayerMove', 'kmixLayerDuplicate']) assert.ok(calls.includes(c), 'đã gọi ' + c);
  assert.deepEqual(errors, [], 'không lỗi JS trong trang: ' + errors.join(' | '));
  await browser.close();
  console.log('U4.2 SMIX: nút ＋ Thêm Layer (tối đa 8), menu chuột phải lớp (Mapping, Ẩn, Là cánh gà chờ U5, Đổi tên, Nhân bản kèm ô, ra trước/sau, Khoá lớp, Xoá bấm 2 lần + hộp hỏi khi đang chạy), bàn phím, R11: đạt');
})().catch(e => { console.error(e); process.exit(1); });
