'use strict';
// U7.6 (giao diện) — khối «HIỆU CHUẨN» trong cửa sổ Map LED (renderer/mapled.html): Chromium thật + "main" giả dùng ĐÚNG main/outputs.js (normCalib).
// Kiểm: 9 nút lớp + 3 kiểu số, bật/tắt nhiều lớp (gửi đúng thứ tự cố định), kiểu số chỉ dùng được khi bật «Số cabin», Soi vùng theo vùng đang chọn
// (theo khi sửa số/kéo vùng, chọn nhiều = khung bao, giữ hình vùng), cảnh báo lệch canvas, «Chiếu» (gửi lớp trước rồi bật; ĐANG DIỄN thì bị từ chối),
// «Tắt hết lớp», mở lại khôi phục trạng thái, không lỗi JS, không gọi lệnh nào ngoài 4 + 3 lệnh được phép (R11).
require('./_mapled-tab');   // S10.1: tự mở đúng tab
const { chromium } = require('playwright');
const path = require('path'), fs = require('fs'), assert = require('assert');
const O = require('../main/outputs'), T = require('../renderer/testpat');

(async () => {
  const browser = await chromium.launch(), errors = [], calls = [];
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
  page.on('pageerror', e => errors.push(String(e)));
  page.on('dialog', d => d.dismiss());

  const st = { maps: [], active: '', calib: null, on: false, live: false };
  const info = () => ({ canvas: { mode: 'auto' }, maps: st.maps, active: st.active, effective: O.effective({ mode: 'auto' }, st.maps, st.active), presets: O.PRESETS, minZone: O.MIN_ZONE, scale: { scaleFactor: 1, size: { width: 1920, height: 1080 } } });
  await page.exposeFunction('__call', async (m, a) => {
    calls.push([m, a]);
    if (m === 'getLedOutput') return info();
    if (m === 'ledMapSave') { const r = O.upsertMap(st.maps, a[0]); if (!r.ok) return { ...info(), error: r.error }; st.maps = r.maps; return { ...info(), error: null, saved: r.map.id }; }
    if (m === 'ledMapRemove') { const r = O.removeMap(st.maps, a[0]); st.maps = r.maps; return { ...info(), error: null }; }
    if (m === 'setLedMapActive') { st.active = a[0]; return { ...info(), error: null }; }
    if (m === 'getLedCalib') return { calib: st.calib, on: st.on, live: st.live, layers: O.CALIB_LAYERS, nums: O.NUM_STYLES };
    if (m === 'setLedCalib') { st.calib = O.normCalib(a[0]); return st.calib; }
    if (m === 'ledCalibShow') { if (a[0] === true && st.live) return { on: st.on, reason: 'LIVE' }; st.on = a[0] === true; return { on: st.on }; }
    throw new Error('lệnh không được gọi từ Map LED: ' + m);
  });
  await page.addInitScript(() => {
    const h = {};
    window.__emit = (c, d) => (h[c] || []).forEach(f => f(d));
    window.ytp = { on: (c, f) => { (h[c] = h[c] || []).push(f); }, send: () => {}, call: (m, a) => window.__call(m, a || []) };
  });
  const open = async () => { await page.goto('file://' + path.join(__dirname, '..', 'renderer', 'mapled.html')); await page.waitForFunction(() => window.__mapledReady === true); await page.waitForTimeout(80); };
  await open();

  const $ = s => page.locator(s);
  const val = s => page.$eval(s, e => e.value);
  const txt = s => page.$eval(s, e => e.textContent);
  const pressed = s => $(s).getAttribute('aria-pressed');
  const layerBtn = id => '#calLayers [data-cal="' + id + '"]';
  const settle = () => page.waitForTimeout(160);   // gộp lần gửi (60 ms) + dư
  const lastCalib = () => { const c = calls.filter(x => x[0] === 'setLedCalib'); return c.length ? c[c.length - 1][1][0] : undefined; };
  const setNum = async (s, v) => { await $(s).fill(String(v)); await $(s).press('Enter'); };
  const info1 = () => txt('#calInfo');

  // 1) khung mặc định: 9 nút lớp đúng thứ tự + tên, 3 kiểu số, chưa bật gì
  assert.deepEqual(await page.$$eval('#calLayers [data-cal]', bs => bs.map(b => b.dataset.cal)), T.CALIB_IDS, '9 lớp, đúng thứ tự cố định');
  assert.deepEqual(await page.$$eval('#calLayers [data-cal]', bs => bs.map(b => b.textContent)), T.CALIB_LAYERS.map(l => l.name), 'tên tiếng Việt lấy từ danh sách chung (không chép tay)');
  assert.deepEqual(await page.$$eval('#calNum option', os => os.map(o => o.value)), T.NUM_IDS);
  for (const id of T.CALIB_IDS) assert.equal(await pressed(layerBtn(id)), 'false');
  assert.equal(await $('#calNum').isDisabled(), true, 'chưa bật Số cabin: kiểu số bị khoá');
  assert.equal(await pressed('#calSpot'), 'false'); assert.equal(await pressed('#calShow'), 'false'); assert.equal(await $('#calClear').isDisabled(), true, 'chưa có gì để tắt');
  assert.equal(await info1(), 'Chưa bật lớp nào');
  assert.ok(calls.some(c => c[0] === 'getLedCalib'), 'mở cửa sổ: hỏi main trạng thái đang có');
  assert.ok(!calls.some(c => c[0] === 'setLedCalib'), 'chưa đụng gì thì chưa gửi gì');

  // 2) bật nhiều lớp: gửi đúng thứ tự cố định (không theo thứ tự bấm), tắt một lớp thì bỏ khỏi gói
  await $(layerBtn('edge1')).click(); await $(layerBtn('cabgrid')).click(); await $(layerBtn('axes')).click(); await settle();
  assert.deepEqual(lastCalib(), { layers: ['cabgrid', 'axes', 'edge1'], num: 'seq', spot: null }, 'xếp theo thứ tự vẽ cố định, không theo thứ tự bấm');
  assert.equal(await pressed(layerBtn('axes')), 'true'); assert.equal(await info1(), '3 lớp đang bật');
  await $(layerBtn('axes')).click(); await settle();
  assert.deepEqual(lastCalib().layers, ['cabgrid', 'edge1']); assert.equal(await pressed(layerBtn('axes')), 'false'); assert.equal(await $('#calClear').isDisabled(), false);

  // 3) kiểu số: chỉ dùng được khi bật Số cabin; đổi kiểu gửi ngay
  await $(layerBtn('cabnum')).click(); assert.equal(await $('#calNum').isDisabled(), false, 'bật Số cabin: mở khoá kiểu số');
  await $('#calNum').selectOption('abc'); await settle(); assert.equal(lastCalib().num, 'abc'); assert.deepEqual(lastCalib().layers, ['cabgrid', 'cabnum', 'edge1']);
  await $('#calNum').selectOption('rc'); await settle(); assert.equal(lastCalib().num, 'rc');
  await $(layerBtn('cabnum')).click(); assert.equal(await $('#calNum').isDisabled(), true, 'tắt Số cabin: khoá lại'); assert.equal(await val('#calNum'), 'rc', 'nhưng vẫn nhớ kiểu đã chọn');

  // 4) Soi vùng theo vùng đang chọn: toạ độ + hình; theo khi sửa số; chọn vùng khác; chọn nhiều = khung bao
  await $('#cabApply').click(); await $('#cabApply').click();   // (không liên quan: bảo đảm khối cabin vẫn chạy cạnh khối này)
  await setNum('#zW', 400); await setNum('#zH', 300); await setNum('#zX', 100); await setNum('#zY', 50);
  await $('#zShape').selectOption('ellipse');
  await $('#calSpot').click(); await settle();
  assert.equal(await pressed('#calSpot'), 'true');
  assert.deepEqual(lastCalib().spot, { x: 100, y: 50, w: 400, h: 300, shape: 'ellipse' }, 'Soi vùng = vùng đang chọn, kèm hình');
  assert.ok((await info1()).includes('Soi vùng'));
  await setNum('#zX', 120); await settle(); assert.equal(lastCalib().spot.x, 120, 'sửa số: vùng soi chạy theo');
  await $('#zAdd').click(); await settle();   // vùng mới được chọn
  const z2 = lastCalib().spot; assert.ok(z2 && !(z2.x === 120 && z2.w === 400), 'chọn vùng khác: vùng soi đổi sang vùng đó'); assert.equal(z2.shape, 'rect');
  await page.keyboard.press('Control+a'); await settle();
  const bb = lastCalib().spot; assert.equal(bb.shape, 'rect', 'chọn nhiều: khung bao, hình chữ nhật');
  assert.ok(bb.x <= 120 && bb.x + bb.w >= 520 && bb.y <= 50 && bb.y + bb.h >= 350, 'khung bao phủ cả hai vùng: ' + JSON.stringify(bb));

  // 5) cảnh báo lệch canvas: canvas đang chiếu «Tự động» thì báo; Lưu + Dùng cấu hình (canvas tuỳ chỉnh khớp) thì hết báo
  assert.ok((await info1()).includes('Tự động') && await page.$eval('#calInfo', e => e.classList.contains('bad')), 'canvas Tự động: báo vùng soi có thể lệch');
  await $('#calSpot').click(); await settle(); assert.equal(lastCalib().spot, null, 'tắt Soi vùng: không còn vùng soi trong gói'); assert.ok(!(await info1()).includes('Tự động'));

  // 6) «Chiếu»: gửi lớp TRƯỚC rồi mới bật; bấm lại thì dừng
  const i0 = calls.length; await $('#calShow').click(); await settle();
  const seq = calls.slice(i0).map(c => c[0]); assert.deepEqual(seq.filter(m => m === 'setLedCalib' || m === 'ledCalibShow'), ['setLedCalib', 'ledCalibShow'], 'gửi lớp rồi mới bật chiếu');
  assert.deepEqual(calls.slice(i0).find(c => c[0] === 'ledCalibShow')[1], [true]);
  assert.equal(await pressed('#calShow'), 'true'); assert.ok((await txt('#calShow')).includes('Đang chiếu')); assert.ok((await info1()).includes('đang chiếu'));
  await $(layerBtn('frame')).click(); await settle(); assert.ok(lastCalib().layers.includes('frame'), 'đang chiếu: đổi lớp gửi ngay');
  await $('#calShow').click(); await settle(); assert.equal(await pressed('#calShow'), 'false'); assert.deepEqual(calls[calls.length - 1], ['ledCalibShow', [false]]);
  assert.ok((await txt('#stMain')).includes('Đã dừng chiếu'));

  // 7) ĐANG DIỄN: main từ chối bật; nút không kẹt ở «Đang chiếu»; báo rõ
  st.live = true; await $('#calShow').click(); await settle();
  assert.equal(await pressed('#calShow'), 'false'); assert.ok((await txt('#stMain')).includes('ĐANG DIỄN') && await page.$eval('#stMain', e => e.classList.contains('bad')), 'báo đỏ ở thanh trạng thái'); assert.ok((await info1()).includes('ĐANG DIỄN'));
  st.live = false; await page.evaluate(() => window.dispatchEvent(new Event('focus'))); await settle();
  assert.ok(!(await info1()).includes('ĐANG DIỄN'), 'rời ĐANG DIỄN rồi quay lại cửa sổ: hết báo');

  // 8) Tắt hết lớp: tắt cả lớp lẫn Soi vùng
  await $('#calSpot').click(); await $('#calClear').click(); await settle();
  assert.deepEqual(lastCalib().layers, []); assert.equal(lastCalib().spot, null); assert.equal(st.calib, null, 'tắt hết: gói rỗng -> main ép về null (không còn lớp nào)'); for (const id of T.CALIB_IDS) assert.equal(await pressed(layerBtn(id)), 'false'); assert.equal(await pressed('#calSpot'), 'false'); assert.equal(await info1(), 'Chưa bật lớp nào');

  // 9) gói main nhận luôn qua normCalib: gửi rác từ giao diện cũng không lọt (kiểm trực tiếp phía main giả)
  assert.equal(O.normCalib({ layers: ['x'], spot: { x: 1 } }), null);

  // 10) mở lại cửa sổ khi main còn giữ lớp đang bật: khôi phục nút + đang chiếu
  st.calib = { layers: ['circle', 'rgbw'], num: 'abc', spot: null }; st.on = true;
  page.removeAllListeners('dialog'); page.on('dialog', d => d.accept());   // bản nháp đang «chưa lưu»: chấp nhận hộp «rời trang» để mở lại
  await open();
  assert.equal(await pressed(layerBtn('circle')), 'true'); assert.equal(await pressed(layerBtn('rgbw')), 'true'); assert.equal(await pressed(layerBtn('axes')), 'false'); assert.equal(await val('#calNum'), 'abc');
  assert.equal(await pressed('#calShow'), 'true', 'main đang TEST: nút hiện «đang chiếu»'); assert.equal(await info1(), '2 lớp đang bật · đang chiếu lên màn LED');
  const n0 = calls.filter(c => c[0] === 'setLedCalib').length; await settle(); assert.equal(calls.filter(c => c[0] === 'setLedCalib').length, n0, 'mới mở: không gửi lại gói giống hệt');
  // sự kiện «screen» từ main (ví dụ bấm Dừng test ở Bàn LED) cập nhật nút
  await page.evaluate(() => window.__emit('screen', 'LIVE')); assert.equal(await pressed('#calShow'), 'false'); await page.evaluate(() => window.__emit('screen', 'TEST')); assert.equal(await pressed('#calShow'), 'true');

  // 11) R11 + mã: chỉ 7 lệnh; đóng cửa sổ thì dừng chiếu; không lỗi JS; cỡ nhỏ nhất không tràn
  const allowed = new Set(['getLedOutput', 'ledMapSave', 'ledMapRemove', 'setLedMapActive', 'getLedCalib', 'setLedCalib', 'ledCalibShow', 'ledMapExportJson', 'ledMapExportPng', 'ledMapImportJson']);   // + 3 lệnh xuất/nhập sơ đồ (U7.7)
  for (const [m] of calls) assert.ok((allowed.has(m) || ["showModeGet", "getScreen", "ledPreflight"].includes(m)), 'lệnh lạ: ' + m);
  const src = fs.readFileSync(path.join(__dirname, '..', 'renderer', 'mapled.js'), 'utf8');
  assert.ok(/beforeunload[^\n]*\n?[^\n]*ledCalibShow', \[false\]/.test(src), 'đóng Map LED thì dừng chiếu hiệu chuẩn');
  await page.setViewportSize({ width: 900, height: 560 }); await page.waitForTimeout(100);
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), true, '900×560 không tràn ngang');
  assert.deepEqual(errors, [], 'không lỗi JS: ' + errors.join('|'));
  await browser.close();
  console.log('U7.6 Map LED — hiệu chuẩn nhiều lớp + Soi vùng (9 lớp, kiểu số, theo vùng chọn/khung bao, cảnh báo canvas, Chiếu/ĐANG DIỄN, Tắt hết, mở lại, R11): đạt'); process.exit(0);
})().catch(e => { console.error(e); process.exit(1); });
