'use strict';
// GĐ18.3 (giao diện) — cửa sổ SMIX (renderer/kmix.html): Chromium thật + "main" giả dùng ĐÚNG main/kmix.js.
// Kiểm: ma trận 4 lớp × 6 cột (lớp cao ở hàng đầu), ô trống "+" mở hộp chọn clip, gán/đổi/xoá ô, bấm ô = chạy trên lớp, bấm tên cột = chạy cả cột (ô trống giữ lớp cũ),
// Ẩn / Riêng / ■ / thanh độ mờ (không dựng lại khi đang kéo), bộ clip (đổi/thêm), Dừng hết, bàn phím (mũi tên, F2, Delete, Escape), clip bị xoá khỏi lưới, tự đóng khi rời SMIX,
// và nút "Mở SMIX" trên dashboard (chỉ SMIX, không làm thanh trên tràn). Chỉ gọi các lệnh kmix*/getMode/clipsList, KHÔNG gọi nhạc/hàng đợi/Bàn LED (R11).
require('./_them-menu');   // S2.6: nút «Mở SMIX» nằm trong menu «Thêm»
const { chromium } = require('playwright');
const path = require('path'), assert = require('assert');
const { Kmix } = require('../main/kmix');
const { createKmixClock } = require('../main/kmixclock');

(async () => {
  const browser = await chromium.launch(), errors = [], calls = [];
  const page = await browser.newPage({ viewport: { width: 1180, height: 640 } });
  page.on('pageerror', e => errors.push(String(e)));
  page.on('dialog', d => d.dismiss());

  // ---- "main" giả
  const mem = {}; const store = { get: (k, d) => (mem[k] === undefined ? d : mem[k]), set: (k, v) => { mem[k] = JSON.parse(JSON.stringify(v)); } };
  const slot = (id, name, type, extra) => ({ id, name, type: type || 'local', missing: false, ...(extra || {}) });
  let grid = { tabs: [
    { id: 'tA', name: 'Nền', color: '#e53935', count: 3, slots: [slot('kA1', 'Sóng biển'), slot('kA2', 'Pháo hoa'), slot('kA3', 'Logo', 'image'), null] },
    { id: 'tB', name: 'Cưới', color: '#1e88e5', count: 2, slots: [slot('kB1', 'Chữ chào mừng', 'tpl'), slot('kB2', 'Clip mất', 'local', { missing: true })] }
  ], max: { tabs: 8, slots: 12 } };
  const has = id => grid.tabs.some(t => t.slots.some(c => c && c.id === id));
  const km = new Kmix(store, { clipHas: has });
  let mode = 'SMIX';
  let ledInfo = { effective: { canvas: { mode: 'auto' }, zones: [] } };   // 18.6: Output LED/Map LED đang dùng (main thật cũng chỉ nhận vùng có trong đây)
  const push = () => page.evaluate(v => window.__emit('kmix', v), km.view());
  const pushClips = () => page.evaluate(g => window.__emit('clips-list', g), grid);
  // 18.7: chạy ô/cột/Dừng hết đi qua đồng hồ nhịp (đúng như main thật); đồng hồ để dừng nên bấm là chạy ngay như trước
  let flight = [];
  const clk = createKmixClock({ kmix: km, active: () => mode === 'SMIX', onKmix: () => { flight.push(push()); }, onBeat: i => { flight.push(page.evaluate(x => window.__emit('kmix-beat', x), i).catch(() => {})); } });
  const settle = async r => { await Promise.all(flight.splice(0)); return r; };
  await page.exposeFunction('__call', async (m, a) => {
    calls.push(m);
    switch (m) {
      case 'getMode': return mode;
      case 'clipsList': return grid;
      case 'kmixGet': return km.view();
      case 'getLedOutput': return ledInfo;
      case 'kmixLayerSet': { if (a[1] && typeof a[1].zoneId === 'string' && a[1].zoneId !== '' && !ledInfo.effective.zones.some(z => z.id === a[1].zoneId)) return { reason: 'NOZONE' }; const r = km.layerSet(a[0], a[1]); if (!r.reason) await push(); return r; }
      case 'kmixCellSet': { const r = km.cellSet(a[0], a[1], a[2], a[3]); if (!r.reason) await push(); return r; }
      case 'kmixSetAb': { const r = km.setAb(a[0]); if (!r.reason) await push(); return r; }
      case 'kmixBeatGet': return clk.info();
      case 'kmixFpsGet': return null;   // 18.8: chưa có số liệu FPS
      case 'kmixRunCell': return settle(clk.runCell(a[0], a[1]));
      case 'kmixRunCol': return settle(clk.runCol(a[0]));
      case 'kmixStopLayer': { const r = km.stopLayer(a[0]); if (!r.reason) await push(); return r; }
      case 'kmixStopAll': return settle(clk.stopAll());
      case 'kmixDeckUse': { const r = km.deckUse(a[0]); if (!r.reason) await push(); return r; }
      case 'kmixDeckAdd': { const r = km.deckAdd(a[0]); if (!r.reason) await push(); return r; }
    }
    throw new Error('lệnh không được gọi từ cửa sổ SMIX: ' + m);
  });
  await page.addInitScript(() => {
    const h = {}; window.__closed = 0; window.close = () => { window.__closed++; };
    window.__emit = (c, d) => (h[c] || []).forEach(f => f(d));
    window.ytp = { on: (c, f) => { (h[c] = h[c] || []).push(f); }, send: () => {}, call: (m, a) => window.__call(m, a || []) };
  });
  await page.goto('file://' + path.join(__dirname, '..', 'renderer', 'kmix.html'));
  await page.waitForFunction(() => window.__kmixReady === true);
  const wait = ms => page.waitForTimeout(ms);
  const cell = (L, c) => page.locator('.cellbtn[data-l="' + L + '"][data-c="' + c + '"]');
  const cls = async (L, c) => (await cell(L, c).getAttribute('class')).split(' ');
  const txt = s => page.$eval(s, e => e.textContent);
  const layerIds = km.get().layers.map(l => l.id);

  // 1) khung 4 × 6: 6 tên cột, 24 ô, 4 đầu lớp; lớp cao nằm trên; toàn ô trống
  assert.equal(await page.locator('.colbtn').count(), 6); assert.equal(await page.locator('.cellbtn').count(), 24); assert.equal(await page.locator('.lh').count(), 4);
  assert.deepEqual(await page.$$eval('.lh .nm', ns => ns.map(n => n.textContent)), ['Lớp 4', 'Lớp 3', 'Lớp 2', 'Lớp 1'], 'lớp cao ở hàng đầu');
  assert.equal(await page.locator('.cellbtn.empty').count(), 24, 'ô nào cũng trống lúc đầu'); assert.equal(await txt('#cell-x').catch(() => 'x'), 'x');
  assert.equal(await txt('.colbtn[data-c="0"]'), '▶ Cột 1');
  assert.ok((await txt('#stRun')).includes('Chưa lớp nào'), 'chưa chạy gì'); assert.equal(await page.locator('#bStopAll').isDisabled(), true);
  assert.equal(await page.locator('#deckSel option').count(), 1);
  // không tràn ngang ở cỡ nhỏ nhất
  const ov = await page.evaluate(() => ({ dw: document.documentElement.scrollWidth, vw: innerWidth }));
  assert.ok(ov.dw <= ov.vw + 1, 'trang không bị cuộn ngang');

  // 2) bấm ô trống -> hộp chọn clip; liệt kê clip của tab đầu; chọn thì gán, chưa chạy
  await cell(0, 0).click(); assert.equal(await page.locator('#pickWrap').isVisible(), true);
  assert.ok((await txt('#pTitle')).includes('Lớp 1') && (await txt('#pTitle')).includes('Cột 1'));
  assert.deepEqual(await page.$$eval('#pgrid .pc', ns => ns.map(n => n.firstChild.textContent)), ['Sóng biển', 'Pháo hoa', 'Logo'], 'tab Nền có 3 clip');
  assert.equal(await page.locator('#pClear').isDisabled(), true, 'ô trống thì chưa có gì để xoá');
  await page.locator('#pTab').selectOption('tB'); assert.deepEqual(await page.$$eval('#pgrid .pc', ns => ns.map(n => n.firstChild.textContent)), ['Chữ chào mừng', 'Clip mất']);
  assert.ok((await page.locator('#pgrid .pc.lost').count()) === 1, 'clip mất file đánh dấu');
  await page.locator('#pTab').selectOption('tA');
  await page.locator('#pgrid .pc', { hasText: 'Sóng biển' }).click(); await wait(80);
  assert.equal(await page.locator('#pickWrap').isHidden(), true, 'gán xong đóng hộp');
  assert.equal(km.cellOf(km.get().deck, 0, 0), 'kA1', 'đã gán vào dữ liệu'); assert.ok((await cls(0, 0)).includes('empty') === false);
  assert.equal(await txt('.cellbtn[data-l="0"][data-c="0"] .t'), 'Sóng biển'); assert.deepEqual(km.runningList(), [], 'gán xong chưa chạy');
  assert.ok((await cls(0, 0)).includes('on') === false);

  // 3) gán thêm: cùng cột 1 ở lớp 2, cột 2 ở lớp 1; ô thứ ba là clip mất
  const assign = async (L, c, name, tab) => { await cell(L, c).click(); if (tab) await page.locator('#pTab').selectOption(tab); await page.locator('#pgrid .pc', { hasText: name }).click(); await wait(60); };
  await assign(1, 0, 'Pháo hoa'); await assign(0, 1, 'Logo'); await assign(2, 0, 'Chữ chào mừng', 'tB'); await assign(3, 2, 'Clip mất', 'tB');
  assert.deepEqual(km.colCells(km.get().deck, 0).map(x => x.clipId), ['kA1', 'kA2', 'kB1'], 'cột 1 có 3 clip theo thứ tự lớp');
  assert.ok((await cls(3, 2)).includes('lost'), 'clip mất file hiện màu báo');

  // 4) bấm ô có clip = chạy trên đúng lớp, ô sáng; lớp khác không đổi
  await cell(0, 0).click(); await wait(60);
  assert.deepEqual(km.runningList().map(r => [r.index, r.clipId, r.col]), [[0, 'kA1', 0]]);
  assert.ok((await cls(0, 0)).includes('on'), 'ô đang chạy sáng'); assert.ok(!(await cls(1, 0)).includes('on'));
  assert.ok((await txt('#stRun')).includes('Đang chạy 1 lớp') && (await txt('#stRun')).includes('Lớp 1 ← Sóng biển'), await txt('#stRun'));
  assert.equal(await page.locator('#bStopAll').isDisabled(), false);
  await cell(0, 1).click(); await wait(60);
  assert.deepEqual(km.runningList().map(r => [r.index, r.clipId, r.col]), [[0, 'kA3', 1]], 'ô khác cùng lớp thay clip cũ');
  assert.ok((await cls(0, 1)).includes('on') && !(await cls(0, 0)).includes('on'));

  // 5) bấm tên cột = chạy cả cột; cột đang chạy được tô; ô trống của lớp khác giữ nguyên
  await page.locator('.colbtn[data-c="0"]').click(); await wait(60);
  assert.deepEqual(km.runningList().map(r => [r.index, r.clipId]), [[0, 'kA1'], [1, 'kA2'], [2, 'kB1']], 'cả cột 1 chạy; lớp 4 trống giữ nguyên (không chạy gì)');
  assert.ok((await page.locator('.colbtn[data-c="0"]').getAttribute('class')).includes('cur'), 'cột vừa chạy được tô');
  await page.locator('.colbtn[data-c="5"]').click(); await wait(60);
  assert.ok((await txt('#stMain')).includes('chưa có clip'), 'cột trống báo rõ'); assert.equal(km.runningList().length, 3, 'cột trống không đổi gì');
  await page.locator('.colbtn[data-c="1"]').click(); await wait(60);
  assert.deepEqual(km.runningList().map(r => [r.index, r.clipId, r.col]), [[0, 'kA3', 1], [1, 'kA2', 0], [2, 'kB1', 0]], 'chạy cột 2: chỉ lớp 1 có clip ở cột này, lớp khác GIỮ clip đang chạy');

  // 6) Ẩn / Riêng / ■ (theo lớp, thứ tự hiển thị đảo: hàng 0 = lớp 4)
  const head = L => page.locator('.lh').nth(3 - L);   // hàng đầu = lớp 4
  await head(1).locator('button', { hasText: 'Ẩn' }).click(); await wait(60);
  assert.equal(km.get().layers[1].hidden, true); assert.ok((await head(1).getAttribute('class')).includes('dim'), 'lớp ẩn mờ đi');
  assert.equal(await head(1).locator('button', { hasText: 'Ẩn' }).getAttribute('aria-pressed'), 'true');
  await head(1).locator('button', { hasText: 'Ẩn' }).click(); await wait(60); assert.equal(km.get().layers[1].hidden, false);
  await head(2).locator('button', { hasText: 'Riêng' }).click(); await wait(60);
  assert.equal(km.get().layers[2].solo, true); assert.ok((await head(0).getAttribute('class')).includes('dim') && (await head(1).getAttribute('class')).includes('dim'), 'có lớp Riêng thì lớp khác mờ');
  assert.ok(!(await head(2).getAttribute('class')).includes('dim'));
  await head(2).locator('button', { hasText: 'Riêng' }).click(); await wait(60);
  assert.equal(await head(3).locator('button', { hasText: '■' }).isDisabled(), true, 'lớp chưa chạy: ■ khoá');
  await head(1).locator('button', { hasText: '■' }).click(); await wait(60);
  assert.deepEqual(km.runningList().map(r => r.index), [0, 2], 'dừng đúng lớp 2'); assert.ok(!(await cls(1, 0)).includes('on'));

  // 7) thanh độ mờ: kéo không dựng lại khung; giá trị lưu đúng
  const rg = head(0).locator('.l2 input[type=range]'); const keepNode = await rg.elementHandle();
  await rg.fill('40'); await wait(150);
  assert.equal(km.get().layers[0].alpha, 0.4); assert.equal(await head(0).locator('.pc').textContent(), '40%');
  assert.equal(await keepNode.evaluate(n => n.isConnected), true, 'thanh độ mờ không bị dựng lại khi đổi giá trị');
  await rg.fill('100'); await wait(150); assert.equal(km.get().layers[0].alpha, 1);

  // 8) đổi clip ô (chuột phải) và xoá ô (nút Xoá ô + Delete)
  await cell(0, 0).click({ button: 'right' }); assert.equal(await page.locator('#pickWrap').isVisible(), true);
  assert.ok((await page.locator('#pgrid .pc.cur').textContent()).startsWith('Sóng biển'), 'clip hiện tại được đánh dấu'); assert.equal(await page.locator('#pClear').isDisabled(), false);
  await page.locator('#pgrid .pc', { hasText: 'Pháo hoa' }).click(); await wait(60); assert.equal(km.cellOf(km.get().deck, 0, 0), 'kA2');
  await cell(0, 0).click({ button: 'right' }); await page.locator('#pClear').click(); await wait(60); assert.equal(km.cellOf(km.get().deck, 0, 0), null, 'Xoá ô'); assert.ok((await cls(0, 0)).includes('empty'));
  await cell(2, 0).focus(); await page.keyboard.press('Delete'); await wait(60); assert.equal(km.cellOf(km.get().deck, 2, 0), null, 'Delete xoá ô');

  // 9) Dừng hết
  await page.locator('#bStopAll').click(); await wait(60);
  assert.deepEqual(km.runningList(), []); assert.equal(await page.locator('.cellbtn.on').count(), 0); assert.equal(await page.locator('#bStopAll').isDisabled(), true);

  // 10) bộ clip: thêm, đổi, mỗi bộ có bảng ô riêng
  await page.locator('#bDeckAdd').click(); await wait(80);
  assert.equal(await page.locator('#deckSel option').count(), 2); assert.equal(km.get().decks.length, 2);
  assert.equal(await page.locator('.cellbtn.empty').count(), 24, 'bộ mới trống'); const d1 = km.get().decks[0].id;
  await page.locator('#deckSel').selectOption(d1); await wait(80);
  assert.equal(km.get().deck, d1); assert.equal(await txt('.cellbtn[data-l="1"][data-c="0"] .t'), 'Pháo hoa', 'về bộ 1: ô còn nguyên');

  // 11) bàn phím: mũi tên đi giữa cột/ô; F2 mở hộp; Escape đóng và trả con trỏ về ô
  await page.locator('.colbtn[data-c="0"]').focus(); await page.keyboard.press('ArrowDown');
  assert.equal(await page.evaluate(() => document.activeElement.dataset.l + ':' + document.activeElement.dataset.c), '3:0', 'xuống từ tên cột = ô lớp trên cùng');
  await page.keyboard.press('ArrowRight'); await page.keyboard.press('ArrowDown'); assert.equal(await page.evaluate(() => document.activeElement.dataset.l + ':' + document.activeElement.dataset.c), '2:1');
  await page.keyboard.press('End'); assert.equal(await page.evaluate(() => document.activeElement.dataset.c), '5'); await page.keyboard.press('Home'); assert.equal(await page.evaluate(() => document.activeElement.dataset.c), '0');
  await page.keyboard.press('ArrowUp'); await page.keyboard.press('ArrowUp'); assert.equal(await page.evaluate(() => document.activeElement.classList.contains('colbtn')), true, 'lên hết hàng thì về tên cột');
  await page.keyboard.press('ArrowUp'); assert.equal(await page.evaluate(() => document.activeElement.classList.contains('colbtn')), true, 'không đi ra ngoài');
  await cell(1, 0).focus(); await page.keyboard.press('F2'); assert.equal(await page.locator('#pickWrap').isVisible(), true);
  assert.equal(await page.evaluate(() => document.activeElement.closest('#pick') !== null), true, 'con trỏ nằm trong hộp');
  for (let i = 0; i < 12; i++) await page.keyboard.press('Tab');
  assert.equal(await page.evaluate(() => document.activeElement.closest('#pick') !== null), true, 'Tab không lọt ra ngoài hộp');
  await page.keyboard.press('Escape'); assert.equal(await page.locator('#pickWrap').isHidden(), true);
  assert.equal(await page.evaluate(() => document.activeElement.dataset.l + ':' + document.activeElement.dataset.c), '1:0', 'Escape trả con trỏ về ô');
  await cell(1, 0).focus(); await page.keyboard.press('Enter'); await wait(60); assert.equal(km.runningList().length, 1, 'Enter bấm ô như chuột');

  // 12) clip bị xoá khỏi lưới -> ô tự trống, lớp đang chạy clip đó dừng
  grid = { ...grid, tabs: grid.tabs.map(t => ({ ...t, slots: t.slots.map(c => (c && c.id === 'kA2' ? null : c)) })) };
  await pushClips(); await push(); await wait(80);
  assert.equal(km.cellOf(km.get().deck, 1, 0), null, 'ô trỏ clip đã xoá được dọn khi đọc'); assert.ok((await cls(1, 0)).includes('empty')); assert.deepEqual(km.runningList(), [], 'clip đã xoá thì lớp dừng');

  // 13) lưới clip trống: hộp chọn báo cách thêm clip
  const keep = grid; grid = { tabs: [{ id: 'tA', name: 'Nền', color: '#e53935', count: 0, slots: [null] }], max: { tabs: 8, slots: 12 } }; await pushClips();
  await cell(3, 4).click(); assert.equal(await page.locator('#pempty').isVisible(), true); await page.keyboard.press('Escape'); grid = keep; await pushClips();

  // 14) rời SMIX: cửa sổ tự đóng (trạng thái SMIX không đổi)
  const before = JSON.stringify(km.get());
  assert.equal(await page.evaluate(() => window.__closed), 0); await page.evaluate(() => window.__emit('mode', 'FULL')); assert.equal(await page.evaluate(() => window.__closed), 1, 'sang FULL: đóng'); await page.evaluate(() => window.__emit('mode', 'KARAOKE')); assert.equal(await page.evaluate(() => window.__closed), 2);
  await page.evaluate(() => window.__emit('mode', 'SMIX')); assert.equal(await page.evaluate(() => window.__closed), 2, 'SMIX: ở lại'); assert.equal(JSON.stringify(km.get()), before, 'đổi chế độ không đụng dữ liệu SMIX');

  // 14b) GĐ18.4: main báo lớp bị bỏ vì vượt trần video -> cảnh báo ở thanh trạng thái + viền vàng ở tên lớp; hết vượt thì tắt
  const lid = km.get().layers.map(l => l.id);
  await page.evaluate(([id, name]) => window.__emit('kmix-render', { active: true, maxVideos: 6, layers: [], skipped: [{ layerId: id, index: 2 }], playing: 6 }), [lid[2], '']);
  const w1 = await page.evaluate(() => ({ t: document.getElementById('stWarn').textContent, n: document.querySelectorAll('.lh.skip').length }));
  assert.ok(/Vượt 6 video/.test(w1.t) && w1.t.includes(km.get().layers[2].name) && w1.n === 1, 'cảnh báo vượt trần: ' + w1.t);
  await page.evaluate(() => window.__emit('kmix-render', { active: true, maxVideos: 6, layers: [], skipped: [], playing: 3 }));
  const w2 = await page.evaluate(() => ({ t: document.getElementById('stWarn').textContent, n: document.querySelectorAll('.lh.skip').length }));
  assert.ok(w2.t === '' && w2.n === 0, 'hết vượt thì tắt cảnh báo');
  for (const bad of [null, undefined, 5, 'x', { skipped: 'x' }]) await page.evaluate(b => window.__emit('kmix-render', b), bad);

  // 14c) GĐ18.5: ⚙ của lớp (blend + bus) và thanh A/B
  const lps = () => page.evaluate(() => ({ open: !document.getElementById('lpWrap').hidden, title: document.getElementById('lpTitle').textContent, blend: document.getElementById('lpBlend').value, bus: ['lpT', 'lpA', 'lpB'].filter(i => document.getElementById(i).getAttribute('aria-pressed') === 'true'), focus: document.activeElement && document.activeElement.id, hint: document.getElementById('lpHint').textContent }));
  assert.equal((await lps()).open, false, '⚙ đóng sẵn');
  assert.equal(await page.locator('.lh .gear').count(), 4, 'mỗi lớp đúng một nút ⚙ (không thêm nút nào khác)');
  assert.deepEqual(await page.$$eval('.lh .l1 button', bs => bs.slice(0, 7).map(b => b.textContent)), ['Ẩn', 'Riêng', 'A', '■', 'V', '⚙', 'Ẩn'], 'hàng đầu lớp: Ẩn · Riêng · A · ■ · V · ⚙');
  assert.ok(await page.$eval('#abBox', e => e.classList.contains('idle')), 'chưa lớp nào ở bus A/B: thanh A/B mờ đi');
  assert.equal(await page.$eval('#abSl', e => e.value), '50'); assert.equal(await txt('#abPc'), 'A 50% · B 50%');
  await page.locator('.lh .gear').nth(1).click();   // hàng 2 từ trên = Lớp 3
  let st = await lps();
  assert.deepEqual([st.open, st.title, st.blend, st.bus, st.focus], [true, 'Cài đặt · Lớp 3', 'normal', ['lpT'], 'lpBlend'], '⚙ mở: đúng lớp, focus vào ô blend');
  await page.selectOption('#lpBlend', 'add'); await wait(80);
  assert.equal(km.get().layers[2].blend, 'add', 'đổi blend ghi vào dữ liệu');
  await page.locator('#lpA').click(); await wait(80);
  st = await lps(); assert.deepEqual(st.bus, ['lpA'], 'bus A được chọn'); assert.equal(km.get().layers[2].bus, 'A'); assert.ok(/mờ dần khi kéo thanh A\/B sang B/.test(st.hint));
  assert.deepEqual(await page.$$eval('.lh .bus:not([hidden])', ns => ns.map(n => n.textContent)), ['A'], 'đầu lớp hiện chip bus A');
  assert.equal(await page.$eval('#abBox', e => e.classList.contains('idle')), false, 'có lớp ở bus A: thanh A/B sáng');
  await page.locator('#lpB').click(); await wait(80); assert.equal(km.get().layers[2].bus, 'B'); await page.locator('#lpT').click(); await wait(80); assert.equal(km.get().layers[2].bus, 'T');
  await page.keyboard.press('Escape'); st = await lps(); assert.equal(st.open, false, 'Escape đóng'); assert.ok(await page.evaluate(() => document.activeElement.classList.contains('gear')), 'trả con trỏ về nút ⚙');
  await page.locator('.lh .gear').nth(1).click(); await page.mouse.click(5, 5); assert.equal((await lps()).open, false, 'bấm ra ngoài đóng');
  // Tab quay vòng trong hộp
  await page.locator('.lh .gear').nth(1).click(); for (let i = 0; i < 6; i++) await page.keyboard.press('Tab');
  assert.equal((await lps()).open, true); assert.ok(await page.evaluate(() => !!document.activeElement.closest('#lp')), 'Tab không ra khỏi hộp'); await page.keyboard.press('Escape');
  // thanh A/B: kéo ghi ab; không dựng lại khung; layer bus A mờ theo
  km.layerSet(layerIds[2], { bus: 'A' }); await push(); const nBefore = await page.locator('.cellbtn').count();
  await page.locator('#abSl').focus(); await page.keyboard.press('Home'); await wait(150);
  assert.equal(km.get().ab, 0, 'Home: kéo hết về A'); assert.equal(await txt('#abPc'), 'A 100% · B 0%');
  assert.equal(km.effective()[2].opacity, 1, 'ab=0: lớp bus A hiện hết'); await page.keyboard.press('End'); await wait(150);
  assert.equal(km.get().ab, 1, 'End: hết về B'); assert.equal(km.effective()[2].opacity, 0, 'ab=1: lớp bus A tắt hẳn'); assert.equal(await txt('#abPc'), 'A 0% · B 100%');
  assert.equal(await page.locator('.cellbtn').count(), nBefore, 'kéo A/B không dựng lại ma trận');
  km.setAb(0.5); km.layerSet(layerIds[2], { bus: 'T', blend: 'normal' }); await push();

  // 14d) GĐ18.6: gán lớp -> vùng LED trong ⚙
  const zs = () => page.evaluate(() => ({ opts: [...document.getElementById('lpZone').options].map(o => o.value + '|' + o.textContent), val: document.getElementById('lpZone').value, dis: document.getElementById('lpZone').disabled, hint: document.getElementById('lpZoneHint').textContent, chips: [...document.querySelectorAll('.lh .zn:not([hidden])')].map(n => n.textContent) }));
  await page.locator('.lh .gear').nth(1).click(); let z0 = await zs();
  assert.ok(z0.dis && z0.opts.length === 1 && /Chưa có vùng nào/.test(z0.hint), 'chưa có vùng (canvas Tự động): ô chọn tắt + hướng dẫn: ' + z0.hint);
  ledInfo = { effective: { canvas: { mode: 'custom', w: 1280, h: 720 }, zones: [{ id: 'zL', name: 'Cánh trái', x: 0, y: 0, w: 640, h: 720 }, { id: 'zR', name: 'Cánh phải', x: 640, y: 0, w: 640, h: 720 }] } };
  await page.evaluate(i => window.__emit('led-output', i), ledInfo); z0 = await zs();
  assert.deepEqual(z0.opts, ['|Toàn khung (không chia vùng)', 'zL|Cánh trái', 'zR|Cánh phải'], 'danh sách vùng theo Map đang dùng (cập nhật ngay khi Map đổi, hộp vẫn mở)'); assert.equal(z0.dis, false);
  await page.selectOption('#lpZone', 'zR'); await wait(100);
  assert.equal(km.get().layers[2].zoneId, 'zR', 'chọn vùng ghi vào lớp'); z0 = await zs(); assert.equal(z0.val, 'zR'); assert.deepEqual(z0.chips, ['▭ Cánh phải'], 'đầu lớp có chip tên vùng');
  await page.keyboard.press('Escape');
  // vùng bị xoá khỏi Map: giữ zoneId, báo "không còn", chip vàng; lớp vẫn đổi được sang vùng khác
  ledInfo = { effective: { canvas: { mode: 'custom', w: 1280, h: 720 }, zones: [{ id: 'zL', name: 'Cánh trái', x: 0, y: 0, w: 640, h: 720 }] } };
  await page.evaluate(i => window.__emit('led-output', i), ledInfo);
  assert.deepEqual(await page.$$eval('.lh .zn.lostz', ns => ns.map(n => n.title)), ['Vùng không còn trong Map LED đang dùng: lớp tạm chiếu toàn khung'], 'chip báo vùng không còn');
  await page.locator('.lh .gear').nth(1).click(); z0 = await zs(); assert.ok(z0.opts.some(o => /Vùng không còn/.test(o)) && z0.val === 'zR', 'ô chọn nêu rõ vùng không còn');
  await page.selectOption('#lpZone', 'zL'); await wait(100); assert.equal(km.get().layers[2].zoneId, 'zL');
  await page.selectOption('#lpZone', ''); await wait(100); assert.equal(km.get().layers[2].zoneId, '', 'Toàn khung = bỏ vùng'); assert.equal((await zs()).chips.length, 0, 'chip biến mất');
  // lệnh bị từ chối (vùng không có trong Map) -> báo bằng chữ, giữ nguyên
  const before2 = JSON.stringify(km.get().layers[2]);
  const rr = await page.evaluate(id => window.ytp.call('kmixLayerSet', [id, { zoneId: 'zMa' }]), layerIds[2]); assert.equal(rr.reason, 'NOZONE'); assert.equal(JSON.stringify(km.get().layers[2]), before2);
  await page.keyboard.press('Escape');

  // 15) chỉ gọi các lệnh SMIX + đọc (R11)
  const allowed = new Set(['getMode', 'clipsList', 'kmixGet', 'kmixRender', 'kmixSetAb', 'getLedOutput', 'kmixLayerSet', 'kmixCellSet', 'kmixRunCell', 'kmixRunCol', 'kmixStopLayer', 'kmixStopAll', 'kmixDeckUse', 'kmixDeckAdd', 'kmixBeatGet', 'kmixFpsGet']);
  for (const m of calls) assert.ok(allowed.has(m), 'lệnh không được phép: ' + m);
  await page.close();

  // 16) cửa sổ mở khi đang ở chế độ khác SMIX thì tự đóng ngay
  mode = 'FULL';
  const p2 = await browser.newPage({ viewport: { width: 1180, height: 640 } });
  await p2.addInitScript(() => { window.__closed = 0; window.close = () => { window.__closed++; }; const h = {}; window.ytp = { on: (c, f) => { (h[c] = h[c] || []).push(f); }, send: () => {}, call: (m, a) => window.__call(m, a || []) }; });
  await p2.exposeFunction('__call', async m => (m === 'getMode' ? 'FULL' : null));
  await p2.goto('file://' + path.join(__dirname, '..', 'renderer', 'kmix.html')); await p2.waitForTimeout(200);
  assert.equal(await p2.evaluate(() => window.__closed), 1, 'mở sai chế độ thì đóng ngay'); await p2.close();

  // 17) dashboard: nút "Mở SMIX" chỉ hiện ở SMIX, bấm gọi kmixOpen, thanh trên không tràn
  const dcalls = [];
  for (const [w, h] of [[1920, 1080], [1366, 768], [1280, 720]]) {
    const dp = await browser.newPage({ viewport: { width: w, height: h } });
    dp.on('pageerror', e => errors.push(String(e)));
    await dp.exposeFunction('__dcall', async (m, a) => { dcalls.push(m); return m === 'getMode' ? 'KARAOKE' : m === 'kmixOpen' ? true : m === 'initial' ? { cats: [], favs: [], search: { version: 1, query: '', source: 'tv', results: [], hasMore: false, page: 0, loading: false, error: null } } : m === 'bannerInit' ? { list: [], cur: null, colors: ['#ffffff'] } : (m === 'sfxList' || m === 'dlIds') ? [] : null; });
    await dp.addInitScript(() => { const hd = {}; window.__emit = (c, d) => (hd[c] || []).forEach(f => f(d)); window.ytp = { on: (c, f) => { (hd[c] = hd[c] || []).push(f); return () => {}; }, send: () => {}, call: (m, a) => window.__dcall(m, a || []) }; });
    await dp.goto('file://' + path.join(__dirname, '..', 'renderer', 'dashboard.html')); await dp.waitForTimeout(500);
    const vis = async () => { await dp.evaluate(() => window.ytpCmdBar && window.ytpCmdBar.open()); const v = await dp.$eval('#kmixOpen', e => e.getBoundingClientRect().width > 0 && getComputedStyle(e).display !== 'none'); await dp.evaluate(() => window.ytpCmdBar && window.ytpCmdBar.close()); return v; };
    assert.equal(await vis(), false, `${w}px KARAOKE: không thấy nút Mở SMIX (R1)`);
    await dp.evaluate(() => window.__emit('mode', 'FULL')); await dp.waitForTimeout(80); assert.equal(await vis(), false, `${w}px FULL: không thấy nút Mở SMIX`);
    await dp.evaluate(() => window.__emit('mode', 'SMIX')); await dp.waitForTimeout(120); assert.equal(await vis(), true, `${w}px SMIX: thấy nút Mở SMIX`);
    const m = await dp.evaluate(() => { const top = document.querySelector('header.top'); const kids = [...top.children].filter(e => e.getBoundingClientRect().width > 0 && !e.classList.contains('grow')).map(e => e.getBoundingClientRect()); return { sw: top.scrollWidth, cw: top.clientWidth, h: top.getBoundingClientRect().height, kids: kids.map(b => [b.left, b.right, b.top, b.bottom]), vw: innerWidth }; });
    assert.ok(m.sw <= m.cw + 1, `${w}px SMIX: thanh trên tràn ngang (${m.sw} > ${m.cw})`);
    m.kids.sort((x, y) => x[0] - y[0]);   // S2: thứ tự hiển thị theo CSS order, không theo thứ tự DOM
    for (let i = 1; i < m.kids.length; i++) assert.ok(m.kids[i][0] >= m.kids[i - 1][1] - 1, `${w}px SMIX: nút chồng nhau ở mục ${i}`);
    for (const k of m.kids) assert.ok(k[3] - k[2] <= m.h + 1 && k[1] <= m.vw + 1, `${w}px SMIX: nút xuống dòng hoặc ra ngoài cửa sổ`);
    if (w === 1920) { await dp.click('#kmixOpen'); await dp.waitForTimeout(80); assert.ok(dcalls.includes('kmixOpen'), 'bấm nút gọi kmixOpen'); }
    await dp.close();
  }

  assert.deepEqual(errors, [], 'không có lỗi trang: ' + errors.join(' | '));
  await browser.close();
  console.log('18.3 giao diện SMIX (ma trận 4×6, gán/đổi/xoá ô, chạy ô + cột, Ẩn/Riêng/■/độ mờ, bộ clip, Dừng hết, bàn phím, clip bị xoá, tự đóng khi rời SMIX, nút Mở SMIX chỉ ở SMIX, R11): đạt');
})().catch(e => { console.error(e); process.exit(1); });
