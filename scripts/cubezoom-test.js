'use strict';
// GĐ13.17 — CubeZoom trên tv.html thật (Chromium): clip→clip là hai mặt khối lập phương xoay (CSS 3D), có nền đen dưới; từ/về Karaoke chạy như Fade;
// T-bar kéo tay đặt được từng góc xoay (p nhỏ: mặt mới còn hẹp, p lớn: mặt cũ đã hẹp); p=1 dọn sạch, p=0 huỷ và trả hình cũ nguyên vẹn; bấm dồn không dồn lớp;
// kiểu lạ/thiếu clip cũ không làm hỏng. Không đụng trình phát karaoke (R11).
const { chromium } = require('playwright');
const path = require('path'), assert = require('assert');

(async () => {
  const browser = await chromium.launch(), errors = [];
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  page.on('pageerror', e => errors.push(String(e)));
  await page.addInitScript(() => {
    const h = {}; window.__sent = [];
    window.__emit = (c, d) => (h[c] || []).forEach(f => f(d));
    window.ytp = { on: (c, f) => { (h[c] = h[c] || []).push(f); }, send: (c, d) => window.__sent.push([c, d]), call: async () => null };
    const png = c => { const cv = document.createElement('canvas'); cv.width = cv.height = 8; const x = cv.getContext('2d'); x.fillStyle = c; x.fillRect(0, 0, 8, 8); return cv.toDataURL('image/png'); };
    window.__img = { red: png('#f00'), green: png('#0f0'), blue: png('#00f') };
  });
  await page.goto('file://' + path.join(__dirname, '..', 'renderer', 'tv.html')); await page.waitForTimeout(250);
  const emit = (ch, d) => page.evaluate(([c, x]) => window.__emit(c, x), [ch, d]);
  const img = (id, color) => page.evaluate(([i, c]) => ({ id: i, name: i, kind: 'image', path: 'x', loop: true, audio: false, url: window.__img[c] }), [id, color]);
  const wait = ms => page.waitForTimeout(ms);
  const CZ = ms => ({ type: 'cubezoom', ms });
  /** mỗi lớp: id, transform (computed), chiều rộng chiếu so với khung (0..1+), opacity, thứ tự DOM */
  const info = () => page.evaluate(() => { const W = document.getElementById('mixbox').getBoundingClientRect().width; return { base: !!document.querySelector('#mixbox .mx-base'), layers: [...document.querySelectorAll('#mixbox .mx-layer')].map(l => ({ id: l.dataset.clip, tr: getComputedStyle(l).transform, inline: l.style.transform, w: Math.round(l.getBoundingClientRect().width / W * 100) / 100, op: Math.round(parseFloat(getComputedStyle(l).opacity) * 100) / 100 })) }; });
  const trans = () => page.evaluate(() => led.mixer().transitioning());

  // 0) có clip a đang chiếu (Cut)
  await emit('mixer', { type: 'take', clip: await img('a', 'red'), trans: { type: 'cut', ms: 0 } }); await wait(250);
  let r = await info(); assert.deepEqual(r.layers.map(l => [l.id, l.tr]), [['a', 'none']], 'a đang chiếu, chưa có biến đổi 3D'); assert.equal(r.base, false);

  // 1) clip→clip bằng T-bar: kiểm từng góc xoay (hoạt ảnh bị tạm dừng nên đo được chính xác)
  const b = await img('b', 'green'), tb = p => emit('mixer', { type: 'tbar', p, clip: b, trans: CZ(800) });
  await tb(0.05); await wait(300); r = await info();
  assert.deepEqual(r.layers.map(l => l.id), ['a', 'b'], 'cũ ở dưới, mới ở trên'); assert.equal(r.base, true, 'có nền đen dưới để không lộ karaoke');
  assert.ok(r.layers.every(l => /^matrix3d/.test(l.tr)), 'cả hai lớp đều có biến đổi 3D thật: ' + JSON.stringify(r.layers.map(l => l.tr.slice(0, 18))));
  assert.ok(r.layers[0].w > 0.7, 'p=0,05: mặt cũ gần như đủ khung (' + r.layers[0].w + ')'); assert.ok(r.layers[1].w < 0.3, 'p=0,05: mặt mới còn hẹp sát mép (' + r.layers[1].w + ')');
  await tb(0.5); await wait(120); r = await info();
  assert.ok(r.layers[0].w < 0.85 && r.layers[1].w < 0.85 && r.layers[0].w > 0.1 && r.layers[1].w > 0.1, 'p=0,5: cả hai mặt cùng xiên và thu nhỏ (' + r.layers.map(l => l.w) + ')');
  assert.notEqual(r.layers[0].tr, r.layers[1].tr, 'hai mặt có góc khác nhau');
  await tb(0.95); await wait(120); r = await info();
  assert.ok(r.layers[1].w > 0.7, 'p=0,95: mặt mới gần đủ khung (' + r.layers[1].w + ')'); assert.ok(r.layers[0].w < 0.3, 'p=0,95: mặt cũ đã hẹp (' + r.layers[0].w + ')');
  // p=1: lên sóng hẳn, dọn sạch biến đổi/nền đen/lớp cũ
  await tb(1); await wait(150); r = await info();
  assert.deepEqual(r.layers.map(l => [l.id, l.tr, l.inline, l.op]), [['b', 'none', '', 1]], 'p=1: chỉ còn b, hết biến đổi 3D, hiện hẳn'); assert.equal(r.base, false, 'p=1: gỡ nền đen'); assert.equal(await trans(), false);
  assert.equal(await page.evaluate(() => led.mixer().current()), 'b');

  // 2) T-bar kéo dở rồi huỷ (p=0): trả hình cũ nguyên vẹn, dọn lớp mới + nền đen
  const c = await img('c', 'blue'); await emit('mixer', { type: 'tbar', p: 0.4, clip: c, trans: CZ(800) }); await wait(250); r = await info(); assert.equal(r.layers.length, 2);
  await emit('mixer', { type: 'tbar', p: 0, clip: c, trans: CZ(800) }); await wait(120); r = await info();
  assert.deepEqual(r.layers.map(l => [l.id, l.tr, l.op]), [['b', 'none', 1]], 'huỷ: chỉ còn b, nguyên vẹn (không còn nghiêng)'); assert.equal(r.base, false, 'huỷ: gỡ nền đen');

  // 3) chạy theo thời gian: giữa chừng có 2 lớp xoay, xong thì sạch
  await emit('mixer', { type: 'take', clip: await img('d', 'red'), trans: CZ(900) }); await wait(450); r = await info();
  assert.deepEqual(r.layers.map(l => l.id), ['b', 'd']); assert.ok(r.layers.every(l => /^matrix3d/.test(l.tr)), 'đang xoay theo thời gian'); assert.equal(r.base, true); assert.equal(await trans(), true);
  await wait(800); r = await info(); assert.deepEqual(r.layers.map(l => [l.id, l.tr, l.inline, l.op]), [['d', 'none', '', 1]], 'xong: một lớp, sạch'); assert.equal(r.base, false); assert.equal(await trans(), false);

  // 4) bấm dồn khi đang CubeZoom: chuyển cảnh đang chạy nhảy tới cuối, rồi chạy lệnh mới; không dồn lớp
  await emit('mixer', { type: 'take', clip: await img('e', 'green'), trans: CZ(1500) }); await wait(300);
  await emit('mixer', { type: 'take', clip: await img('f', 'blue'), trans: CZ(1500) }); await wait(350); r = await info();
  assert.ok(r.layers.length <= 3, 'không quá 3 lớp (' + r.layers.length + ')'); assert.ok(!r.layers.some(l => l.id === 'd'), 'lớp d đã dọn');
  await emit('mixer', { type: 'cut', clip: await img('g', 'red') }); await wait(250); r = await info();
  assert.deepEqual(r.layers.map(l => [l.id, l.tr, l.inline]), [['g', 'none', '']], 'Cut giữa chừng: dọn sạch, không dư biến đổi'); assert.equal(r.base, false);

  // 5) từ Karaoke (không có clip cũ để xoay) và về Karaoke: chạy như Fade — không có nền đen/biến đổi 3D
  await emit('mixer', { type: 'toK', trans: { type: 'cut', ms: 0 } }); await wait(150); assert.equal((await info()).layers.length, 0, 'đã về Karaoke');
  await emit('mixer', { type: 'take', clip: await img('h', 'green'), trans: CZ(900) }); await wait(450); r = await info();
  assert.equal(r.layers.length, 1); assert.equal(r.layers[0].tr, 'none', 'từ Karaoke: không xoay'); assert.equal(r.base, false, 'từ Karaoke: không nền đen'); assert.ok(r.layers[0].op > 0.05 && r.layers[0].op < 0.95, 'đang mờ dần như Fade (' + r.layers[0].op + ')');
  await wait(700); r = await info(); assert.deepEqual(r.layers.map(l => [l.id, l.op, l.tr]), [['h', 1, 'none']]);
  await emit('mixer', { type: 'toK', trans: CZ(900) }); await wait(450); r = await info();
  assert.equal(r.layers.length, 1); assert.equal(r.layers[0].tr, 'none', 'về Karaoke: không xoay'); assert.ok(r.layers[0].op < 0.95 && r.layers[0].op > 0.05, 'mờ dần để lộ karaoke (' + r.layers[0].op + ')');
  await wait(700); assert.equal((await info()).layers.length, 0, 'xong: dọn hết');

  // 6) kích thước khung khác (cửa sổ khác cỡ): vẫn xoay đúng, xong vẫn sạch
  await page.setViewportSize({ width: 960, height: 540 }); await wait(150);
  await emit('mixer', { type: 'cut', clip: await img('i', 'red') }); await wait(200);
  await emit('mixer', { type: 'tbar', p: 0.05, clip: await img('j', 'green'), trans: CZ(800) }); await wait(250); r = await info();
  assert.ok(r.layers[0].w > 0.7 && r.layers[1].w < 0.3, 'khung 960px: góc xoay đúng (' + r.layers.map(l => l.w) + ')');
  await emit('mixer', { type: 'tbar', p: 1, clip: await img('j', 'green'), trans: CZ(800) }); await wait(150); r = await info(); assert.deepEqual(r.layers.map(l => [l.id, l.tr]), [['j', 'none']]);

  // 7) trình phát karaoke không bị đụng
  assert.ok(!(await page.evaluate(() => window.__sent)).some(m => m[0] === 'player-event' && m[1] && m[1].kind !== 'pos'), 'không có lệnh nào tới trình phát');
  assert.deepEqual(errors, [], 'không lỗi JS: ' + errors.join(' | '));
  await browser.close();
  console.log('13.17 CubeZoom (hai mặt khối xoay 3D + nền đen, đo từng góc bằng T-bar, p=1 dọn sạch, huỷ trả nguyên, chạy theo thời gian, bấm dồn, từ/về Karaoke như Fade, đổi cỡ khung, không đụng trình phát): đạt');
})().catch(e => { console.error(e); process.exit(1); });
