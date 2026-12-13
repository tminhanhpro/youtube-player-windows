'use strict';
// U10.5c-1 — hộp «Thêm camera…» của cửa sổ «Thư viện Video & Nhóm» (Chromium thật + camera giả --use-fake-device-for-media-stream),
// đứng trên bộ điều khiển kho THẬT (main/medialibctl.js): menu ＋ Thêm có mục camera · hộp liệt kê camera (có tên) · tick/bỏ tick · «Thêm đã chọn» vào nhóm đang chọn ·
// thêm lại = «đã có» (trùng) · không có camera → lời nhắc + «Làm mới» · Esc đóng hộp trước · KARAOKE → cửa sổ tự đóng, không ghi kho · chỉ gọi lệnh cho phép (R3) · không lỗi JS.
const { chromium } = require('playwright');
const path = require('path'), assert = require('assert');
const { MediaLibCtl } = require('../main/medialibctl');

(async () => {
  const mem = {}, store = { get: (k, d) => (k in mem ? JSON.parse(JSON.stringify(mem[k])) : d), set: (k, v) => { mem[k] = JSON.parse(JSON.stringify(v)); } };
  const ctl = new MediaLibCtl(store, {}), state = { mode: 'FULL', calls: [] };
  const browser = await chromium.launch({ args: ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream'] }), errors = [];
  const page = await browser.newPage({ viewport: { width: 1020, height: 660 } });
  page.on('pageerror', e => errors.push(String(e)));
  await page.addInitScript(() => {
    const h = {}; window.__emit = (c, d) => (h[c] || []).forEach(f => f(d)); window.__closed = 0; window.close = () => { window.__closed++; };
    window.ytp = { pathFor: () => '', on: (c, f) => { (h[c] = h[c] || []).push(f); }, send: () => {}, call: (m, a) => window.__host(m, a || []) };
  });
  await page.exposeFunction('__host', async (m, a) => {
    state.calls.push([m, a]);
    if (m === 'getMode') return state.mode;
    if (state.mode === 'KARAOKE' && m.startsWith('ml')) return { reason: 'NOMODE' };
    const push = r => { if (r && r.reason === null) setTimeout(() => page.evaluate(() => window.__emit('medialib', {})).catch(() => {}), 0); return r; };
    switch (m) {
      case 'mlView': return { reason: null, ...ctl.view(a[0]) };
      case 'mlAddCam': return push(ctl.addCams(a[0], a[1]));
      case 'mlGroupAdd': return push(ctl.groupAdd(a[0]));
      case 'mlThumbs': return { reason: null, urls: {} };
      default: return null;
    }
  });
  const url = 'file://' + path.join(__dirname, '..', 'renderer', 'medialib.html');
  const wait = ms => page.waitForTimeout(ms);
  const vis = sel => page.evaluate(s => { const e = document.querySelector(s); return !!e && !e.hidden && e.getClientRects().length > 0; }, sel);
  const text = sel => page.evaluate(s => (document.querySelector(s) || {}).textContent || '', sel);
  const names = () => page.evaluate(() => [...document.querySelectorAll('#items li .nm')].map(x => x.textContent));
  await page.goto(url); await wait(300);

  // 1) menu ＋ Thêm có mục «Thêm camera…»; bấm thì mở hộp, đóng menu
  await page.click('#add'); assert.equal(await vis('#addCam'), true, 'menu Thêm có mục camera');
  await page.click('#addCam'); await wait(900);
  assert.equal(await vis('#camDlg'), true, 'hộp camera mở'); assert.equal(await vis('#addMenu'), false, 'menu Thêm đã đóng');
  const rows = await page.evaluate(() => [...document.querySelectorAll('#camList li')].map(li => ({ txt: li.textContent, on: li.querySelector('input').checked })));
  assert.ok(rows.length >= 1, 'liệt kê được camera giả: ' + JSON.stringify(rows)); assert.ok(rows.every(r => r.on), 'mặc định tick hết'); assert.ok(rows[0].txt.includes('📷') && rows[0].txt.trim().length > 3, 'có tên thiết bị');
  assert.equal(await page.evaluate(() => document.getElementById('camOk').disabled), false, '«Thêm đã chọn» bấm được');

  // 2) bỏ tick hết → nút Thêm tắt; tick lại → bật
  await page.evaluate(() => document.querySelectorAll('#camList input').forEach(c => { c.checked = false; c.dispatchEvent(new Event('change')); }));
  assert.equal(await page.evaluate(() => document.getElementById('camOk').disabled), true, 'không tick camera nào thì tắt nút Thêm');
  await page.evaluate(() => document.querySelectorAll('#camList input').forEach(c => { c.checked = true; c.dispatchEvent(new Event('change')); }));

  // 3) Esc đóng hộp trước (cửa sổ chưa đóng)
  await page.keyboard.press('Escape'); await wait(60); assert.equal(await vis('#camDlg'), false, 'Esc đóng hộp camera'); assert.equal(await page.evaluate(() => window.__closed), 0, 'Esc chưa đóng cả cửa sổ');

  // 4) thêm vào NHÓM đang chọn
  await page.click('#groupNew'); await page.fill('#newGroupName', 'Quay phim'); await page.click('#newGroupOk'); await wait(300);
  await page.click('#groups .gn[data-g]:not([data-g="all"]):not([data-g="none"])'); await wait(250);
  await page.click('#add'); await page.click('#addCam'); await wait(900); await page.click('#camOk'); await wait(400);
  assert.equal(await vis('#camDlg'), false, 'thêm xong đóng hộp'); assert.ok(/^Đã thêm \d+ camera/.test(await text('#msg')), 'báo đã thêm: ' + await text('#msg'));
  const cams = ctl.view({ type: 'cam' }); assert.ok(cams.total >= 1, 'kho có mục camera'); assert.ok(cams.items.every(x => x.groupId && x.type === 'cam' && x.deviceId), 'vào đúng nhóm đang chọn');
  assert.ok((await names()).length >= 1, 'danh sách hiện mục camera'); assert.ok(await page.evaluate(() => document.querySelector('#items li .tp').textContent.includes('Camera')), 'cột loại ghi «Camera»');

  // 5) thêm lại cùng thiết bị = trùng
  const n0 = ctl.view({}).total;
  await page.click('#add'); await page.click('#addCam'); await wait(900); await page.click('#camOk'); await wait(400);
  assert.equal(ctl.view({}).total, n0, 'không thêm trùng'); assert.ok(/đã có trong thư viện/.test(await text('#msg')), 'báo «đã có»: ' + await text('#msg'));

  // 6) không có camera → lời nhắc; Làm mới
  await page.evaluate(() => { const md = navigator.mediaDevices, e = md.enumerateDevices.bind(md); window.__none = true; md.enumerateDevices = async () => (window.__none ? [] : e()); });
  await page.click('#add'); await page.click('#addCam'); await wait(700);
  assert.equal(await vis('#camNone'), true, 'không có camera thì có lời nhắc'); assert.equal(await page.evaluate(() => document.querySelectorAll('#camList li').length), 0); assert.equal(await page.evaluate(() => document.getElementById('camOk').disabled), true);
  await page.evaluate(() => { window.__none = false; }); await page.click('#camRefresh'); await wait(900);
  assert.equal(await vis('#camNone'), false, 'Làm mới thấy lại camera'); assert.ok(await page.evaluate(() => document.querySelectorAll('#camList li').length) >= 1);
  await page.click('#camClose'); await wait(60); assert.equal(await vis('#camDlg'), false, 'Đóng');

  // 7) bố cục không tràn ở cửa sổ nhỏ
  await page.setViewportSize({ width: 760, height: 480 }); await page.click('#add'); await page.click('#addCam'); await wait(700);
  const box = await page.evaluate(() => { const r = document.querySelector('#camDlg .box').getBoundingClientRect(); return { l: r.left, r: r.right, t: r.top, b: r.bottom, w: innerWidth, h: innerHeight }; });
  assert.ok(box.l >= 0 && box.r <= box.w && box.t >= 0 && box.b <= box.h, 'hộp nằm trọn trong cửa sổ nhỏ: ' + JSON.stringify(box)); await page.click('#camClose');

  // 8) KARAOKE: không có đường ghi kho (cửa sổ tự đóng, mlAddCam bị từ chối)
  state.mode = 'KARAOKE'; const total = ctl.view({}).total; await page.evaluate(() => window.__emit('mode', 'KARAOKE')); await wait(80);
  assert.ok(await page.evaluate(() => window.__closed) >= 1, 'sang KARAOKE thì đóng'); assert.equal(ctl.view({}).total, total, 'KARAOKE không ghi kho');
  assert.deepEqual(await page.evaluate(() => window.__host('mlAddCam', [[{ deviceId: 'x' }], undefined])), { reason: 'NOMODE' }, 'main từ chối mlAddCam ở KARAOKE');

  // 9) mã nguồn: chỉ textContent, chỉ lệnh cho phép
  const used = [...new Set(state.calls.map(c => c[0]))];
  for (const m of used) assert.ok(['getMode', 'mlView', 'mlAddCam', 'mlGroupAdd', 'mlThumbs'].includes(m), 'lệnh lạ: ' + m);
  assert.deepEqual(errors, [], 'không lỗi JS: ' + errors.join(' | '));
  await browser.close();
  console.log('U10.5c-1 hộp «Thêm camera…» (menu Thêm · liệt kê camera có tên · tick/bỏ tick · thêm vào nhóm đang chọn · trùng báo «đã có» · không có camera + Làm mới · Esc đóng hộp trước · bố cục nhỏ · KARAOKE từ chối) OK');
})().catch(e => { console.error(e); process.exit(1); });
