'use strict';
// U7.6 (giao diện) — tv.html vẽ hiệu chuẩn nhiều lớp + Soi vùng trong Chromium thật, đọc điểm ảnh thật; không calib thì giống cũ; đổi calib vẫn chỉ MỘT canvas; về LIVE gỡ sạch.
const { chromium } = require('playwright');
const path = require('path'), assert = require('assert');

(async () => {
  const browser = await chromium.launch(), errors = [];
  const ctx = await browser.newContext({ viewport: { width: 1920, height: 1080 }, deviceScaleFactor: 1 });
  const page = await ctx.newPage(); page.on('pageerror', e => errors.push(String(e)));
  await page.addInitScript(() => {
    const h = {}; window.__sent = [];
    window.__emit = (c, d) => (h[c] || []).forEach(f => f(d));
    window.ytp = { on: (c, f) => { (h[c] = h[c] || []).push(f); }, send: (c, d) => window.__sent.push([c, d]), call: async () => null };
  });
  await page.goto('file://' + path.join(__dirname, '..', 'renderer', 'tv.html')); await page.waitForTimeout(200);
  const emit = (ch, d) => page.evaluate(([c, x]) => window.__emit(c, x), [ch, d]);
  const SIZE = { w: 640, h: 360 };
  const T = (pattern, calib) => ({ type: 'screen', mode: 'TEST', test: { pattern, cab: { w: 128, h: 120 }, size: SIZE, ...(calib ? { calib } : {}) } });
  const px = (x, y) => page.evaluate(([a, b]) => Array.from(document.querySelector('canvas.testpat').getContext('2d').getImageData(a, b, 1, 1).data), [x, y]);
  const cnt = () => page.evaluate(() => document.querySelectorAll('canvas.testpat').length);
  const show = async (pattern, calib) => { await emit('player', T(pattern, calib)); await page.waitForTimeout(80); };

  // 1) không calib: mẫu cabin cũ (viền đỏ), y như trước U7.6
  await show('cabin'); assert.equal(await cnt(), 1); assert.deepEqual(await px(0, 0), [255, 59, 48, 255], 'mẫu cũ: viền đỏ');

  // 2) chồng lớp: nền đen, từng lớp đúng chỗ, mẫu đã chọn bị bỏ; vẫn chỉ MỘT canvas
  await show('cabin', { layers: ['cabgrid', 'axes', 'rgbw', 'cabnum', 'frame', 'corners', 'edge1', 'diag', 'circle'], num: 'abc', spot: null });
  assert.equal(await cnt(), 1, 'đổi sang chồng lớp không chồng canvas');
  assert.deepEqual(await px(0, 0), [255, 255, 255, 255], 'cạnh 1 px trên cùng');
  assert.deepEqual(await px(1, 100), [255, 59, 48, 255], 'viền ngoài đỏ');
  assert.deepEqual(await px(128, 20), [122, 122, 122, 255], 'lưới cabin ở x = 128');
  assert.deepEqual(await px(320, 5), [0, 229, 255, 255], 'trục dọc giữa');
  assert.deepEqual(await px(3, 20), [52, 199, 89, 255], 'góc L xanh lá');
  assert.deepEqual(await px(20, 170), [0, 0, 0, 255], 'chỗ không có lớp nào là đen (mẫu cabin cũ bị bỏ)');
  const lit = await page.evaluate(() => { const c = document.querySelector('canvas.testpat'), d = c.getContext('2d').getImageData(64 - 20, 60 - 20, 40, 40).data; let n = 0; for (let i = 0; i < d.length; i += 4) if (d[i] > 200 && d[i + 1] > 200 && d[i + 2] > 200) n++; return n; });
  assert.ok(lit > 15, 'số cabin (chữ trắng "A1") hiện ở giữa ô đầu: ' + lit + ' điểm sáng');

  // 3) chỉ bật 1 lớp: các lớp còn lại thật sự tắt
  await show('cabin', { layers: ['edge1'] });
  assert.deepEqual(await px(0, 0), [255, 255, 255, 255]); assert.deepEqual(await px(1, 100), [0, 0, 0, 255], 'viền ngoài tắt'); assert.deepEqual(await px(320, 5), [0, 0, 0, 255], 'trục giữa tắt');

  // 4) Soi vùng: chỉ vùng chọn sáng. Lớp: viền 1 px + trục giữa + ô cờ (không lớp). Hình chữ nhật, elip.
  await show('cabin', { layers: ['axes', 'edge1'], spot: { x: 300, y: 150, w: 100, h: 100, shape: 'rect' } });
  assert.deepEqual(await px(320, 200), [0, 229, 255, 255], 'trục giữa nằm trong vùng soi vẫn sáng'); assert.deepEqual(await px(320, 20), [0, 0, 0, 255], 'trục giữa ngoài vùng soi bị đen'); assert.deepEqual(await px(0, 0), [0, 0, 0, 255], 'cạnh 1 px ngoài vùng soi bị đen');
  await show('checker1px', { layers: [], spot: { x: 10, y: 10, w: 40, h: 40, shape: 'rect' } });
  assert.deepEqual(await px(11, 10), [255, 255, 255, 255], 'chỉ Soi vùng: ô cờ vẫn sáng trong vùng'); assert.deepEqual(await px(12, 10), [0, 0, 0, 255]); assert.deepEqual(await px(101, 100), [0, 0, 0, 255], 'ngoài vùng: đen dù ô lẻ phải sáng');
  assert.equal(await page.evaluate(() => { const d = document.querySelector('canvas.testpat').getContext('2d').getImageData(0, 0, 640, 360).data; let n = 0; for (let y = 0; y < 360; y++) for (let x = 0; x < 640; x++) if (d[(y * 640 + x) * 4] > 200 && (x < 10 || x >= 50 || y < 10 || y >= 50)) n++; return n; }), 0, 'không điểm sáng nào lọt ra ngoài vùng 40×40');
  await show('red', { layers: [], spot: { x: 200, y: 100, w: 200, h: 160, shape: 'ellipse' } });
  assert.deepEqual(await px(300, 180), [255, 0, 0, 255], 'tâm elip sáng'); assert.deepEqual(await px(205, 104), [0, 0, 0, 255], 'góc ngoài elip (trong khung chữ nhật) bị đen'); assert.deepEqual(await px(100, 100), [0, 0, 0, 255]);
  await show('red', { layers: [], spot: { x: 200, y: 100, w: 200, h: 160, shape: 'star' } });
  assert.deepEqual(await px(300, 190), [255, 0, 0, 255], 'tâm sao sáng'); assert.deepEqual(await px(203, 103), [0, 0, 0, 255], 'góc khung ngoài sao bị đen');

  // 5) calib hỏng: bỏ qua, vẽ như cũ, không lỗi
  await show('bars', { layers: ['zzz'], spot: { x: 'a' } }); assert.deepEqual(await px(10, 10), [255, 255, 255, 255], 'calib hỏng = mẫu thanh màu như cũ');
  await show('bars', 'rác'); assert.deepEqual(await px(10, 10), [255, 255, 255, 255]);

  // 6) về LIVE: gỡ sạch, không gửi lệnh lên main (R11)
  const s0 = await page.evaluate(() => window.__sent.length);
  await emit('player', { type: 'screen', mode: 'LIVE' }); await page.waitForTimeout(60);
  assert.equal(await cnt(), 0, 'LIVE: gỡ canvas'); assert.equal(await page.evaluate(n => window.__sent.length - n, s0), 0, 'không gửi lệnh nào lên main');
  assert.deepEqual(errors, [], 'không lỗi JS: ' + errors.join('|'));
  await browser.close();
  console.log('U7.6 tv.html hiệu chuẩn nhiều lớp + Soi vùng (điểm ảnh thật: 9 lớp, đen ngoài vùng, elip/sao, calib hỏng, gỡ sạch, R11): đạt'); process.exit(0);
})().catch(e => { console.error(e); process.exit(1); });
