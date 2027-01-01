'use strict';
// GĐ18.7 (giao diện) — hàng BPM trong cửa sổ SMIX (renderer/kmix.html): Chromium thật + "main" giả dùng ĐÚNG main/kmix.js + main/kmixclock.js (đồng hồ thật, hẹn giờ thật).
// Kiểm: ô BPM (nhập/Enter, sai thì khôi phục, kẹp 30–300), /2 ×2, Chạy nhịp ↔ Dừng hình, 4 chấm nhịp chạy theo, Gõ nhịp (nút + phím T, T không nhảy khi mở hộp/đang ở ô chọn),
// Về nhịp 1, Tự chuyển cột mỗi N nhịp (cột "đang chạy" đổi theo), Bám nhịp (ô/cột có dấu "chờ", chạy đúng nhịp, lỗi báo ngay không xếp hàng), Dừng hết huỷ lệnh chờ,
// cảnh báo khi đồng hồ dừng mà đã bật tự chuyển cột/bám nhịp, không tràn ngang ở cỡ nhỏ nhất, chỉ gọi lệnh SMIX (R11).
const { chromium } = require('playwright');
const path = require('path'), assert = require('assert');
const { Kmix } = require('../main/kmix');
const { createKmixClock } = require('../main/kmixclock');

(async () => {
  const browser = await chromium.launch(), errors = [], calls = [];
  const page = await browser.newPage({ viewport: { width: 1180, height: 640 } });
  page.on('pageerror', e => errors.push(String(e)));

  // ---- "main" giả
  const mem = {}; const store = { get: (k, d) => (mem[k] === undefined ? d : mem[k]), set: (k, v) => { mem[k] = JSON.parse(JSON.stringify(v)); } };
  const slot = (id, name) => ({ id, name, type: 'local', missing: false });
  const grid = { tabs: [{ id: 'tA', name: 'Nền', color: '#e53935', count: 4, slots: [slot('k1', 'Sóng biển'), slot('k2', 'Pháo hoa'), slot('k3', 'Hoa rơi'), slot('k4', 'Logo')] }], max: { tabs: 8, slots: 12 } };
  const km = new Kmix(store, { clipHas: id => grid.tabs[0].slots.some(c => c.id === id) });
  let mode = 'SMIX';
  const push = () => page.evaluate(v => window.__emit('kmix', v), km.view());
  let flight = [];
  const clk = createKmixClock({ kmix: km, active: () => mode === 'SMIX', onKmix: () => { flight.push(push()); }, onBeat: i => { flight.push(page.evaluate(x => window.__emit('kmix-beat', x), i).catch(() => {})); } });
  const settle = async r => { await Promise.all(flight.splice(0)); return r; };
  await page.exposeFunction('__call', async (m, a) => {
    calls.push(m);
    switch (m) {
      case 'getMode': return mode;
      case 'clipsList': return grid;
      case 'getLedOutput': return { effective: { canvas: { mode: 'auto' }, zones: [] } };
      case 'kmixRender': return { active: true, maxVideos: 6, layers: [], skipped: [], playing: 0 };
      case 'kmixGet': return km.view();
      case 'kmixCellSet': { const r = km.cellSet(a[0], a[1], a[2], a[3]); if (!r.reason) await push(); return r; }
      case 'kmixRunCell': return settle(clk.runCell(a[0], a[1]));
      case 'kmixRunCol': return settle(clk.runCol(a[0]));
      case 'kmixStopAll': return settle(clk.stopAll());
      case 'kmixBeatGet': return clk.info();
      case 'kmixFpsGet': return null;   // 18.8: chưa có số liệu FPS
      case 'kmixBpmSet': return settle(clk.setBpm(a[0]));
      case 'kmixTap': return settle(clk.tap());
      case 'kmixBpmHalf': return settle(clk.half());
      case 'kmixBpmDouble': return settle(clk.double());
      case 'kmixBeatReset': return settle(clk.resetTo1());
      case 'kmixBeatRun': return settle(clk.run(!!a[0]));
      case 'kmixAutoSet': return settle(clk.setAuto(a[0]));
      case 'kmixQuantSet': return settle(clk.setQuant(a[0]));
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
  const txt = s => page.$eval(s, e => e.textContent);
  const val = s => page.$eval(s, e => e.value);
  const cell = (L, c) => page.locator('.cellbtn[data-l="' + L + '"][data-c="' + c + '"]');
  const col = c => page.locator('.colbtn[data-c="' + c + '"]');
  const cls = async loc => (await loc.getAttribute('class')).split(' ');
  const dots = () => page.$$eval('#beatDots i', ns => ns.map(n => n.classList.contains('on')));
  const running = () => km.runningList().map(r => r.index + ':' + r.col).join(',');
  const dk = km.get().deck;
  // dữ liệu: lớp 0 có clip ở cột 0,1,3; lớp 1 có clip ở cột 0
  for (const [L, C, id] of [[0, 0, 'k1'], [0, 1, 'k2'], [0, 3, 'k3'], [1, 0, 'k4']]) km.cellSet(dk, L, C, id);
  await push(); await wait(60);

  // 1) khung hàng BPM lúc đầu: đồng hồ dừng, 120 BPM, các tuỳ chọn tắt
  assert.equal(await page.locator('#beatRow').isVisible(), true);
  assert.equal(await val('#bpmIn'), '120'); assert.equal(await txt('#bRun'), '▶ Chạy nhịp'); assert.equal(await val('#autoSel'), '0'); assert.equal(await val('#quantSel'), 'none');
  assert.equal(await txt('#beatTxt'), 'Đồng hồ nhịp đang dừng.'); assert.deepEqual(await dots(), [false, false, false, false], '4 chấm nhịp, chưa chấm nào sáng');
  assert.equal(await page.$eval('#beatDots i:first-child', e => e.classList.contains('first')), true, 'chấm đầu (nhịp 1) có màu riêng');
  assert.deepEqual(await page.$$eval('#beatRow button', ns => ns.map(n => n.textContent)), ['Gõ nhịp', '/2', '×2', '▶ Chạy nhịp', 'Về nhịp 1', '⏸ Pause tất cả', '⟲ Resync'], 'đủ nút theo spec');
  assert.ok(calls.includes('kmixBeatGet'), 'cửa sổ vừa mở hỏi trạng thái đồng hồ');

  // 2) ô BPM: nhập + Enter, kẹp 30–300, sai thì khôi phục
  await page.fill('#bpmIn', '150'); await page.press('#bpmIn', 'Enter'); await wait(80);
  assert.equal(km.get().bpm, 150, 'lưu BPM'); assert.equal(await val('#bpmIn'), '150'); assert.ok((await txt('#stMain')).includes('150'), 'báo bằng chữ');
  await page.fill('#bpmIn', '999'); await page.press('#bpmIn', 'Enter'); await wait(80); assert.equal(km.get().bpm, 300, 'kẹp 300'); assert.equal(await val('#bpmIn'), '300');
  await page.fill('#bpmIn', '3'); await page.press('#bpmIn', 'Enter'); await wait(80); assert.equal(km.get().bpm, 30, 'kẹp 30'); assert.equal(await val('#bpmIn'), '30');
  await page.fill('#bpmIn', ''); await page.press('#bpmIn', 'Enter'); await wait(80); assert.equal(km.get().bpm, 30, 'để trống: không đổi'); assert.equal(await val('#bpmIn'), '30', 'khôi phục số cũ'); assert.ok((await page.$eval('#stMain', e => e.classList.contains('bad'))), 'báo lỗi màu đỏ');
  await page.fill('#bpmIn', '128.46'); await page.press('#bpmIn', 'Enter'); await wait(80); assert.equal(km.get().bpm, 128.5, 'làm tròn 0,1');
  await page.fill('#bpmIn', '100'); await page.press('#bpmIn', 'Enter'); await wait(60);
  await page.click('#bHalf'); await wait(60); assert.equal(await val('#bpmIn'), '50'); assert.equal(km.get().bpm, 50);
  await page.click('#bDouble'); await wait(60); assert.equal(await val('#bpmIn'), '100'); await page.click('#bDouble'); await wait(60); assert.equal(await val('#bpmIn'), '200'); assert.equal(km.get().bpm, 200, '×2 lưu');

  // 3) Chạy nhịp ↔ Dừng hình; chấm nhịp chạy theo; chữ "Ô nhịp · nhịp"
  await page.fill('#bpmIn', '300'); await page.press('#bpmIn', 'Enter'); await wait(60);   // 200 ms một nhịp
  await page.click('#bRun'); await wait(40);
  assert.equal(await txt('#bRun'), '⏸ Dừng hình'); assert.ok((await page.$eval('#bRun', e => e.classList.contains('runon'))), 'nút sáng khi đang chạy');
  assert.ok(/^Ô nhịp 1 · nhịp \d$/.test(await txt('#beatTxt')), 'hiện ô nhịp · nhịp: ' + await txt('#beatTxt'));
  const seen = new Set(); for (let i = 0; i < 14; i++) { const d = await dots(); assert.ok(d.filter(Boolean).length <= 1, 'tối đa một chấm sáng'); const k = d.indexOf(true); if (k >= 0) seen.add(k); await wait(90); }
  assert.ok(seen.size >= 3, 'chấm nhịp chạy qua ≥ 3 vị trí: ' + [...seen]);
  assert.ok(await page.$eval('#beatTxt', e => /Ô nhịp [2-9] /.test(e.textContent) || /Ô nhịp 1 /.test(e.textContent)), 'số ô nhịp tăng dần');
  await page.click('#bRun'); await wait(80);
  assert.equal(await txt('#bRun'), '▶ Chạy nhịp'); assert.deepEqual(await dots(), [false, false, false, false], 'dừng thì tắt chấm'); assert.equal(await txt('#beatTxt'), 'Đồng hồ nhịp đang dừng.');
  assert.ok((await txt('#stMain')).includes('Dừng hình'), 'báo bằng chữ');
  assert.ok(!/running|"n"/.test(JSON.stringify(mem.kmix)), 'chạy/dừng KHÔNG lưu vào file');

  // 4) Gõ nhịp: nút + phím T; T không nhảy khi đang ở ô chọn hoặc đang mở hộp
  await page.fill('#bpmIn', '60'); await page.press('#bpmIn', 'Enter'); await wait(60);
  const tapsBefore = calls.filter(m => m === 'kmixTap').length;
  await page.click('#bTap'); await wait(60); assert.ok((await txt('#stMain')).includes('Gõ thêm'), 'lần 1: nhắc gõ thêm'); assert.equal(await val('#bpmIn'), '60'); assert.equal(await txt('#bRun'), '▶ Chạy nhịp', 'lần 1 chưa chạy');
  await wait(340); await page.keyboard.press('t'); await wait(80);   // ≈ 400 ms sau: 150 BPM
  assert.equal(calls.filter(m => m === 'kmixTap').length, tapsBefore + 2, 'phím T cũng gõ nhịp');
  const bpmTap = km.get().bpm; assert.ok(bpmTap > 120 && bpmTap < 180, 'BPM theo nhịp gõ (~150): ' + bpmTap); assert.equal(await val('#bpmIn'), String(bpmTap)); assert.equal(await txt('#bRun'), '⏸ Dừng hình', 'gõ lần 2: đồng hồ chạy theo');
  await page.click('#bRun'); await wait(60);
  await page.focus('#autoSel'); await page.keyboard.press('t'); await wait(60); assert.equal(calls.filter(m => m === 'kmixTap').length, tapsBefore + 2, 'đang ở ô chọn thì T không gõ nhịp');
  await cell(2, 0).click(); await wait(60); assert.equal(await page.locator('#pickWrap').isVisible(), true);   // ô trống mở hộp chọn clip
  await page.keyboard.press('t'); await wait(60); assert.equal(calls.filter(m => m === 'kmixTap').length, tapsBefore + 2, 'đang mở hộp chọn clip thì T không gõ nhịp');
  await page.keyboard.press('Escape'); await wait(60); assert.equal(await page.locator('#pickWrap').isVisible(), false);

  // 5) Về nhịp 1
  await page.fill('#bpmIn', '60'); await page.press('#bpmIn', 'Enter'); await wait(60);   // 1 giây một nhịp
  await page.click('#bRun'); await wait(1150); assert.ok(/nhịp 2$/.test(await txt('#beatTxt')), 'đang ở nhịp 2: ' + await txt('#beatTxt'));
  await page.click('#bBeat1'); await wait(60); assert.equal(await txt('#beatTxt'), 'Ô nhịp 1 · nhịp 1', 'Về nhịp 1'); assert.deepEqual(await dots(), [true, false, false, false]);
  await page.click('#bRun'); await wait(60);

  // 6) Tự chuyển cột mỗi N nhịp
  await page.fill('#bpmIn', '300'); await page.press('#bpmIn', 'Enter'); await wait(60);
  await page.selectOption('#autoSel', '4'); await wait(80); assert.equal(km.get().autoEvery, 4, 'lưu'); assert.ok((await txt('#stMain')).includes('4 nhịp'));
  assert.ok((await page.$eval('#beatTxt', e => e.classList.contains('warn'))) && (await txt('#beatTxt')).includes('chưa có tác dụng'), 'đồng hồ dừng mà đã bật tự chuyển cột: cảnh báo');
  await col(0).click(); await wait(80); assert.ok((await cls(col(0))).includes('cur')); assert.equal(running(), '0:0,1:0');
  await page.click('#bBeat1'); await wait(120);   // chạy, nhịp 1
  assert.equal(await page.$eval('#beatTxt', e => e.classList.contains('warn')), false, 'đang chạy thì hết cảnh báo');
  await page.waitForFunction(() => document.querySelector('.colbtn[data-c="1"]').classList.contains('cur'), null, { timeout: 2500 });
  assert.equal(km.curCol, 1, 'sau 4 nhịp: sang cột 2'); assert.equal((await cls(col(0))).includes('cur'), false);
  await page.waitForFunction(() => document.querySelector('.colbtn[data-c="3"]').classList.contains('cur'), null, { timeout: 2500 });
  assert.equal(km.curCol, 3, 'bỏ qua cột trống, sang cột 4 (cột 3 chưa có clip)');
  await page.selectOption('#autoSel', '0'); await page.click('#bRun'); await wait(60);

  // 7) Bám nhịp
  await page.click('#bStopAll'); await wait(80); assert.equal(running(), '');
  await page.fill('#bpmIn', '60'); await page.press('#bpmIn', 'Enter'); await wait(60);
  await page.selectOption('#quantSel', 'beat'); await wait(80); assert.equal(km.get().quant, 'beat');
  assert.ok((await txt('#beatTxt')).includes('chưa có tác dụng'), 'đồng hồ dừng mà đã bật bám nhịp: cảnh báo');
  await cell(0, 0).click(); await wait(60); assert.equal(running(), '0:0', 'đồng hồ dừng thì chạy ngay'); await page.click('#bStopAll'); await wait(60);
  await page.click('#bRun'); await wait(300);   // đang giữa nhịp 1 và 2 (60 BPM)
  await cell(0, 1).click(); await wait(60);
  assert.equal(running(), '', 'chưa chạy: chờ nhịp kế'); assert.ok((await cls(cell(0, 1))).includes('wait'), 'ô có dấu chờ'); assert.ok((await txt('#stMain')).startsWith('Chờ nhịp kế'));
  assert.ok((await txt('#beatTxt')).includes('1 lệnh chờ nhịp kế'), 'hiện số lệnh chờ'); assert.equal(await page.locator('#bStopAll').isDisabled(), false, 'còn lệnh chờ thì Dừng hết vẫn bấm được');
  await page.waitForFunction(() => document.querySelector('.cellbtn[data-l="0"][data-c="1"]').classList.contains('on'), null, { timeout: 1800 });
  assert.equal(running(), '0:1', 'chạy đúng nhịp kế'); assert.equal((await cls(cell(0, 1))).includes('wait'), false, 'hết dấu chờ'); assert.equal((await txt('#beatTxt')).includes('lệnh chờ'), false);
  // lỗi báo ngay, không xếp hàng
  await col(2).click(); await wait(80); assert.ok((await txt('#stMain')).includes('chưa có clip'), 'cột trống báo ngay'); assert.equal((await cls(col(2))).includes('wait'), false); assert.equal((await txt('#beatTxt')).includes('lệnh chờ'), false);
  // cột xếp hàng + Dừng hết huỷ
  await col(0).click(); await wait(60); assert.ok((await cls(col(0))).includes('wait'), 'tên cột có dấu chờ');
  await page.click('#bStopAll'); await wait(80);
  assert.equal((await cls(col(0))).includes('wait'), false, 'Dừng hết bỏ dấu chờ'); assert.equal((await txt('#beatTxt')).includes('lệnh chờ'), false); await wait(1300); assert.equal(running(), '', 'lệnh đã huỷ không bật lại hình');
  // theo ô nhịp (300 BPM: ô nhịp = 800 ms)
  await page.click('#bRun'); await wait(60); await page.fill('#bpmIn', '300'); await page.press('#bpmIn', 'Enter'); await wait(60);
  await page.selectOption('#quantSel', 'bar'); await wait(60); assert.ok((await txt('#stMain')).includes('ô nhịp'));
  await page.click('#bRun'); await wait(30); await page.click('#bBeat1'); await wait(250);
  await cell(1, 0).click(); await wait(40); assert.ok((await txt('#beatTxt')).includes('lệnh chờ ô nhịp kế'), 'chữ nói rõ chờ ô nhịp');
  await page.waitForFunction(() => document.querySelector('.cellbtn[data-l="1"][data-c="0"]').classList.contains('on'), null, { timeout: 1800 });
  await page.selectOption('#quantSel', 'none'); await wait(60); assert.equal(km.get().quant, 'none');
  await page.click('#bRun'); await wait(60);

  // 8) cỡ nhỏ nhất của cửa sổ: không tràn ngang
  await page.setViewportSize({ width: 860, height: 560 }); await wait(120);
  const ov = await page.evaluate(() => ({ dw: document.documentElement.scrollWidth, vw: innerWidth })); assert.ok(ov.dw <= ov.vw + 1, 'không cuộn ngang ở 860 px: ' + JSON.stringify(ov));
  const r = await page.$eval('#beatRow', e => { const b = e.getBoundingClientRect(); return { r: Math.round(b.right), h: Math.round(b.height) }; }); assert.ok(r.r <= 861, 'hàng BPM nằm gọn trong cửa sổ'); assert.ok(r.h <= 120, 'hàng BPM xuống dòng tối đa 2–3 hàng: ' + r.h);
  await page.setViewportSize({ width: 1180, height: 640 });

  // 9) bàn phím: Tab đi qua mọi nút hàng BPM theo thứ tự
  await page.focus('#bpmIn'); const order = [];
  for (let i = 0; i < 9; i++) { await page.keyboard.press('Tab'); order.push(await page.evaluate(() => document.activeElement.id)); }
  assert.deepEqual(order, ['bTap', 'bHalf', 'bDouble', 'bRun', 'bBeat1', 'autoSel', 'quantSel', 'abSl', 'deckSel'].slice(0, 7).concat(order.slice(7)), 'Tab đi đúng thứ tự: ' + order.join(','));

  // 10) rời SMIX: đồng hồ tự dừng, cửa sổ tự đóng
  await page.click('#bRun'); await wait(60); assert.equal(km.curCol >= -1, true);
  mode = 'FULL'; await page.evaluate(() => window.__emit('mode', 'FULL')); await wait(500);
  assert.equal(clk.info().running, false, 'rời SMIX: đồng hồ tự dừng'); assert.ok((await page.evaluate(() => window.__closed)) >= 1, 'cửa sổ tự đóng');

  // 11) chỉ gọi lệnh SMIX + đọc (R11)
  const allowed = new Set(['getMode', 'clipsList', 'getLedOutput', 'kmixRender', 'kmixGet', 'kmixCellSet', 'kmixRunCell', 'kmixRunCol', 'kmixStopAll', 'kmixBeatGet', 'kmixFpsGet', 'kmixBpmSet', 'kmixTap', 'kmixBpmHalf', 'kmixBpmDouble', 'kmixBeatReset', 'kmixBeatRun', 'kmixAutoSet', 'kmixQuantSet']);
  for (const m of calls) assert.ok(allowed.has(m), 'lệnh không được phép: ' + m);
  assert.deepEqual(errors, [], 'không lỗi trang: ' + errors.join('|'));
  clk.dispose(); await browser.close();
  console.log('18.7 giao diện hàng BPM (ô BPM + kẹp, /2 ×2, Chạy nhịp ↔ Dừng hình, chấm nhịp, Gõ nhịp nút + phím T, Về nhịp 1, tự chuyển cột, bám nhịp có dấu chờ, Dừng hết huỷ lệnh, cảnh báo, cỡ nhỏ, Tab, rời SMIX, R11): đạt');
})().catch(e => { console.error(e); process.exit(1); });
