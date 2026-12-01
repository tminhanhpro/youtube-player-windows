'use strict';
// GĐ13.14 — cửa sổ TV phát Stinger (Chromium thật, main giả như tv-mixer-test): #stinger đúng tầng (trên #mixbox/#ftb, dưới #fx, không làm lệch `#vbox > video`),
// lệnh `take` kiểu stinger -> video chạy che màn, clip mới tải sẵn ẨN rồi đổi hình ĐÚNG lúc stinger chạy tới cutMs, hết video thì ẩn;
// lệnh khác tới giữa chừng huỷ stinger, file hỏng thì đổi hình ngay, BLACK che stinger, cửa sổ mở sau không có stinger, karaoke không bị đụng (R11).
const { chromium } = require('playwright');
const path = require('path'), assert = require('assert');

(async () => {
  const browser = await chromium.launch(), errors = [];
  const page = await browser.newPage({ viewport: { width: 1920, height: 1080 } });
  page.on('pageerror', e => errors.push(String(e)));
  await page.addInitScript(() => {
    const h = {}; window.__sent = [];
    window.__emit = (c, d) => (h[c] || []).forEach(f => f(d));
    window.ytp = { on: (c, f) => { (h[c] = h[c] || []).push(f); }, send: (c, d) => window.__sent.push([c, d]), call: async () => null };
    const png = c => { const cv = document.createElement('canvas'); cv.width = cv.height = 8; const x = cv.getContext('2d'); x.fillStyle = c; x.fillRect(0, 0, 8, 8); return cv.toDataURL('image/png'); };
    window.__img = { red: png('#f00'), green: png('#0f0'), blue: png('#00f') };
    window.__mkWebm = () => new Promise(res => {
      const cv = document.createElement('canvas'); cv.width = 64; cv.height = 36; const x = cv.getContext('2d');
      const rec = new MediaRecorder(cv.captureStream(15), { mimeType: 'video/webm' }), parts = [];
      rec.ondataavailable = e => parts.push(e.data); rec.onstop = () => res(URL.createObjectURL(new Blob(parts, { type: 'video/webm' })));
      rec.start(); let n = 0; const t = setInterval(() => { x.fillStyle = 'hsl(' + (n * 30) + ',90%,50%)'; x.fillRect(0, 0, 64, 36); if (++n > 20) { clearInterval(t); rec.stop(); } }, 60);   // ≈ 1,2 giây
    });
  });
  await page.goto('file://' + path.join(__dirname, '..', 'renderer', 'tv.html'));
  await page.waitForTimeout(250);
  const emit = (ch, d) => page.evaluate(([c, x]) => window.__emit(c, x), [ch, d]);
  const wait = ms => page.waitForTimeout(ms);
  const img = (id, color) => page.evaluate(([i, c]) => ({ id: i, name: i, kind: 'image', path: 'x', loop: true, audio: false, url: window.__img[c] }), [id, color]);
  const stTrans = (url, cutMs) => ({ type: 'stinger', ms: 0, slot: 1, cutMs, url });
  const sv = () => page.evaluate(() => { const v = document.getElementById('stingerVid'); return { hidden: v.hidden, vis: v.style.visibility, src: v.getAttribute('src'), muted: v.muted, t: v.currentTime }; });
  const layers = () => page.evaluate(() => [...document.querySelectorAll('#mixbox .mx-layer')].map(l => ({ id: l.dataset.clip, op: getComputedStyle(l).opacity })));
  const shownIds = async () => (await layers()).filter(l => l.op === '1').map(l => l.id);
  const stOn = async () => { const s = await sv(); return !s.hidden && s.vis === 'visible'; };
  const url = await page.evaluate(() => window.__mkWebm());
  const mark = () => page.evaluate(() => {   // đo: lúc clip hiện (opacity 1) video stinger đang ở giây thứ mấy
    window.__m = {}; const t0 = performance.now(), v = document.getElementById('stingerVid'); cancelAnimationFrame(window.__raf);
    const tick = () => {
      const l = document.querySelector('#mixbox .mx-layer'), vis = l && getComputedStyle(l).opacity === '1';
      if (!window.__m.shown && vis) window.__m.shown = { at: performance.now() - t0, cur: v.currentTime };
      if (!window.__m.sv && !v.hidden && v.style.visibility === 'visible') window.__m.sv = performance.now() - t0;
      if (window.__m.sv && !window.__m.gone && v.hidden) window.__m.gone = performance.now() - t0;
      window.__raf = requestAnimationFrame(tick);
    }; tick();
  });
  const marks = () => page.evaluate(() => window.__m);

  // 1) khung: #stinger bọc video, cùng tầng 4 sau #ftb (nằm trên #mixbox z3 và #ftb), dưới #fx z5; `#vbox > video` vẫn chỉ là video karaoke
  const z = await page.evaluate(() => { const g = id => getComputedStyle(document.getElementById(id)); const kids = [...document.getElementById('vbox').children].map(e => e.id); return { mix: g('mixbox').zIndex, ftb: g('ftb').zIndex, st: g('stinger').zIndex, fx: g('fx').zIndex, order: kids, pe: g('stinger').pointerEvents, vids: document.querySelectorAll('#vbox > video').length, parent: document.getElementById('stingerVid').parentElement.id }; });
  assert.deepEqual([z.mix, z.ftb, z.st, z.fx], ['3', '4', '4', '5'], 'tầng: mixbox 3 < ftb 4 ≤ stinger 4 (sau ftb trong DOM) < fx 5');
  assert.ok(z.order.indexOf('stinger') > z.order.indexOf('ftb') && z.order.indexOf('stinger') < z.order.indexOf('fx'), 'thứ tự DOM: ftb → stinger → fx'); assert.equal(z.pe, 'none'); assert.equal(z.parent, 'stinger');
  assert.equal(z.vids, 1, '`#vbox > video` vẫn đúng 1 phần tử = video karaoke (stinger nằm trong div bọc)');
  let s0 = await sv(); assert.ok(s0.hidden && !s0.src && s0.muted, 'mặc định: ẩn, không nguồn, tắt tiếng');

  // karaoke đang hát (để chứng minh stinger không đụng)
  await emit('state', { snap: { state: 'PLAYING' } });
  await emit('player', { type: 'load', mode: 'stream', key: 'k1', src: { video: { url: 'data:video/mp4;base64,AAAA' }, audio: null }, startMs: 0, volume: 70 });
  await wait(200);
  const keep = () => page.evaluate(() => { const v = document.querySelector('#vbox > video'); return v ? { same: v === window.__kv, src: v.getAttribute('src') } : null; });
  await page.evaluate(() => { window.__kv = document.querySelector('#vbox > video'); });
  const k0 = await keep(); assert.ok(k0 && k0.same && k0.src, 'karaoke đã nạp');
  const playerCmds0 = await page.evaluate(() => window.__sent.length);

  // 2) stinger: clip mới tải sẵn ẨN, đổi hình đúng lúc video tới cutMs (300 ms), hết video thì ẩn
  const A = await img('ca', 'red');
  await mark();
  await emit('mixer', { type: 'take', clip: A, trans: stTrans(url, 300) });
  await wait(120);
  assert.equal(await stOn(), true, 'stinger hiện ngay khi nhận lệnh (video đã có khung đầu)');
  assert.deepEqual(await shownIds(), [], 'trước điểm cắt: clip mới CHƯA hiện (đã tải sẵn, ẩn)');
  assert.equal((await layers()).length, 1, 'lớp chờ đã dựng sẵn (tải trước)');
  await wait(900);
  let m = await marks();
  assert.ok(m.shown, 'clip đã hiện'); assert.ok(m.shown.cur * 1000 >= 300 - 30, 'đổi hình khi stinger chạy tới ≥ cutMs (đo currentTime lúc clip hiện = ' + Math.round(m.shown.cur * 1000) + ' ms)'); assert.ok(m.shown.cur * 1000 <= 300 + 300, 'không trễ quá 300 ms sau điểm cắt (' + Math.round(m.shown.cur * 1000) + ' ms)');
  assert.deepEqual(await shownIds(), ['ca'], 'sau điểm cắt: clip A đang hiện');
  await wait(900);
  s0 = await sv(); assert.ok(s0.hidden && !s0.src, 'hết video: stinger ẩn + dọn nguồn'); m = await marks(); assert.ok(m.gone > m.shown.at, 'stinger ẩn SAU khi đã đổi hình');
  assert.deepEqual(await shownIds(), ['ca'], 'clip vẫn đang hiện sau khi stinger hết');
  assert.equal(await stOn(), false);

  // 3) lệnh khác giữa chừng: cut sang clip khác -> stinger dừng, lớp chờ của lệnh cũ bị bỏ, không có clip thừa
  const B = await img('cb', 'green'), C = await img('cc', 'blue');
  await emit('mixer', { type: 'take', clip: B, trans: stTrans(url, 800) });
  await wait(150); assert.equal(await stOn(), true);
  await emit('mixer', { type: 'cut', clip: C });
  await wait(200);
  assert.equal(await stOn(), false, 'cut giữa chừng: stinger tắt ngay'); assert.deepEqual(await shownIds(), ['cc']);
  assert.deepEqual((await layers()).map(l => l.id), ['cc'], 'không còn lớp của clip B (không đổi hình thừa lúc cutMs tới)');
  await wait(900); assert.deepEqual(await shownIds(), ['cc'], 'qua điểm cắt cũ: hình không bị đổi lại sang B');

  // 4) toK giữa chừng: về Karaoke, stinger tắt, không còn lớp clip
  await emit('mixer', { type: 'take', clip: A, trans: stTrans(url, 800) }); await wait(150);
  await emit('mixer', { type: 'toK', trans: { type: 'cut', ms: 0 } }); await wait(200);
  assert.equal(await stOn(), false); assert.deepEqual((await layers()).map(l => l.id), [], 'về Karaoke: không còn lớp clip');
  await wait(900); assert.deepEqual((await layers()).map(l => l.id), [], 'stinger đã huỷ không đổi hình sau đó');

  // 5) hai stinger nối nhau: lệnh sau thay lệnh trước (chỉ clip sau hiện)
  await emit('mixer', { type: 'take', clip: A, trans: stTrans(url, 600) }); await wait(100);
  await emit('mixer', { type: 'take', clip: B, trans: stTrans(url, 200) }); await wait(700);
  assert.deepEqual(await shownIds(), ['cb'], 'stinger mới thay stinger cũ: chỉ clip B hiện'); assert.ok(!(await layers()).some(l => l.id === 'ca'), 'clip A bị bỏ');
  await wait(900); assert.equal(await stOn(), false);

  // 6) cutMs = 0: clip đổi ngay khi tải xong, stinger vẫn chạy tiếp tới hết
  await emit('mixer', { type: 'cut', clip: C }); await wait(100);
  await emit('mixer', { type: 'take', clip: A, trans: stTrans(url, 0) }); await wait(250);
  assert.deepEqual(await shownIds(), ['ca'], 'cutMs 0: clip hiện ngay'); assert.equal(await stOn(), true, 'stinger vẫn đang chạy che phần còn lại');
  await wait(1300); assert.equal(await stOn(), false);

  // 7) file stinger hỏng: đổi hình ngay (không treo màn), stinger không hiện
  await emit('mixer', { type: 'cut', clip: C }); await wait(100);
  await emit('mixer', { type: 'take', clip: B, trans: stTrans('http://127.0.0.1:1/khong-co.webm', 5000) });
  await wait(500);
  assert.deepEqual(await shownIds(), ['cb'], 'stinger lỗi: clip mới lên ngay, không chờ tới cutMs 5 giây'); assert.equal(await stOn(), false);

  // 8) màn BLACK/STANDBY che cả stinger; về LIVE hiện lại
  await emit('mixer', { type: 'cut', clip: C }); await wait(100);
  await emit('mixer', { type: 'take', clip: A, trans: stTrans(url, 900) }); await wait(150);
  assert.equal(await stOn(), true);
  await emit('player', { type: 'screen', mode: 'BLACK' }); await wait(60);
  assert.equal((await sv()).vis, 'hidden', 'BLACK: stinger bị che'); await emit('player', { type: 'screen', mode: 'LIVE' }); await wait(60);
  assert.equal((await sv()).vis, 'visible', 'LIVE: stinger hiện lại'); await wait(1300);
  await emit('player', { type: 'screen', mode: 'BLACK' }); await wait(30);
  await emit('mixer', { type: 'cut', clip: C }); await emit('player', { type: 'screen', mode: 'LIVE' }); await wait(100);
  assert.equal(await stOn(), false, 'stinger đã tắt thì LIVE lại không làm nó hiện');

  // 9) cửa sổ vừa mở (sync) không có stinger dở dang; sync giữa chừng huỷ stinger
  await emit('mixer', { type: 'take', clip: A, trans: stTrans(url, 900) }); await wait(150);
  await emit('mixer', { type: 'sync', state: { onAir: 'CLIP', ftb: false, trans: { type: 'fade', ms: 800 } }, clip: B, previewClip: null }); await wait(250);
  assert.equal(await stOn(), false, 'sync: huỷ stinger'); assert.deepEqual(await shownIds(), ['cb'], 'sync dựng đúng clip đang lên sóng, không hiệu ứng');
  await wait(900); assert.deepEqual(await shownIds(), ['cb']);

  // 10) FTB không huỷ stinger; preview không huỷ
  await emit('mixer', { type: 'take', clip: A, trans: stTrans(url, 900) }); await wait(150);
  await emit('mixer', { type: 'preview', clip: C }); await emit('mixer', { type: 'ftb', on: true, ms: 200 }); await wait(100);
  assert.equal(await stOn(), true, 'preview/FTB không huỷ stinger'); await emit('mixer', { type: 'ftb', on: false, ms: 0 }); await wait(1300);

  // 11) stinger không động tới karaoke và trình phát; tiếng stinger luôn tắt
  const k1 = await keep(); assert.ok(k1 && k1.same && k1.src === k0.src, 'karaoke giữ nguyên node + nguồn qua mọi lần stinger');
  assert.equal((await sv()).muted, true, 'stinger không tiếng');
  const sent = await page.evaluate(() => window.__sent.filter(m => m[0] === 'player-event' && m[1].kind !== 'pos').length); assert.ok(sent <= playerCmds0 + 0, 'stinger không phát sinh sự kiện trình phát');
  assert.deepEqual(errors, [], 'không có lỗi JS: ' + errors.join(' | '));
  await browser.close();
  console.log('13.14 tv.html Stinger (tầng + `#vbox > video` không lệch, clip tải sẵn ẩn rồi đổi đúng lúc cutMs đo bằng currentTime, hết video thì ẩn, cut/toK/take mới/sync huỷ stinger không đổi hình thừa, cutMs 0, file hỏng đổi ngay, BLACK che, FTB/preview không huỷ, karaoke không bị đụng): đạt');
})().catch(e => { console.error('13.14 THẤT BẠI:', e && e.stack || e); process.exit(1); });
