'use strict';
// GĐ21R.4 (Chromium thật) — lớp Phát lại ở tv.html: đúng tầng (trên #mixbox/#kmixbox, dưới #ftb/#stinger/#fx), nhận lệnh `mixer` {type:'replay'} (đoạn thật do MediaRecorder sinh),
// phát lần lượt TẮT TIẾNG với đúng tốc độ, chỉ hiện sau khung hình đầu, hết thì tự ẩn + thu hồi URL, dừng / thay thế giữa chừng, đoạn hỏng bị bỏ qua (hỏng hết thì ẩn + báo error),
// màn đen/chờ/TEST che lớp, không đụng Bàn LED / karaoke / FTB, không gửi lệnh nào lên main.
const { chromium } = require('playwright');
const path = require('path'), assert = require('assert');

(async () => {
  const browser = await chromium.launch(), errors = [];
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  page.on('pageerror', e => errors.push(String(e)));
  await page.addInitScript(() => {
    const h = {}; window.__sent = []; window.__revoked = 0; window.__created = 0;
    window.__emit = (c, d) => (h[c] || []).forEach(f => f(d));
    window.ytp = { on: (c, f) => { (h[c] = h[c] || []).push(f); }, send: (c, d) => window.__sent.push([c, d]), call: async () => null };
    const rv = URL.revokeObjectURL.bind(URL), cr = URL.createObjectURL.bind(URL);
    URL.revokeObjectURL = u => { window.__revoked++; return rv(u); }; URL.createObjectURL = b => { window.__created++; return cr(b); };
    // một đoạn video thật (~1,2 giây) -> ArrayBuffer; mỗi đoạn một màu để biết đang phát đoạn nào
    window.__seg = (hue, ms) => new Promise(res => {
      const cv = document.createElement('canvas'); cv.width = 320; cv.height = 180; const x = cv.getContext('2d');
      const rec = new MediaRecorder(cv.captureStream(25), { mimeType: 'video/webm' }), parts = [];
      rec.ondataavailable = e => parts.push(e.data); rec.onstop = async () => res(await new Blob(parts, { type: 'video/webm' }).arrayBuffer());
      x.fillStyle = 'hsl(' + hue + ',90%,50%)'; x.fillRect(0, 0, 320, 180); rec.start();
      const t = setInterval(() => { x.fillStyle = 'hsl(' + hue + ',90%,50%)'; x.fillRect(0, 0, 320, 180); }, 40);
      setTimeout(() => { clearInterval(t); rec.stop(); }, ms || 1000);
    });
  });
  await page.goto('file://' + path.join(__dirname, '..', 'renderer', 'tv.html'));
  await page.waitForTimeout(300);
  const emit = (ch, d) => page.evaluate(([c, x]) => window.__emit(c, x), [ch, d]);
  const until = async (fn, ms, what) => { const t0 = Date.now(); while (Date.now() - t0 < (ms || 5000)) { if (await fn()) return; await page.waitForTimeout(30); } throw new Error('hết giờ chờ: ' + (what || fn)); };
  const box = () => page.evaluate(() => { const b = document.getElementById('replaybox'); const vs = [...b.querySelectorAll('video')]; return { hidden: b.hidden, vis: getComputedStyle(b).visibility, disp: getComputedStyle(b).display, vids: vs.map(v => ({ vis: v.style.visibility, muted: v.muted, rate: v.playbackRate, src: !!v.getAttribute('src'), paused: v.paused, t: v.currentTime })) }; });
  const playing = async () => (await box()).vids.filter(v => v.vis === 'visible' && !v.paused).length;
  // phát lệnh: tạo đoạn trong trang rồi phát luôn (ArrayBuffer đi thẳng vào lệnh như main gửi)
  const send = (hues, extra, ms) => page.evaluate(async ([hs, ex, d]) => { const src = []; for (const h of hs) src.push(await window.__seg(h, d)); window.__emit('mixer', Object.assign({ type: 'replay', src, mime: 'video/webm', rate: 1 }, ex || {})); return src.length; }, [hues, extra || null, ms || 700]);

  // 1) khung: #replaybox z3, sau #kmixbox, trước #ftb/#stinger/#fx; ẩn sẵn; trong #vbox
  const z = await page.evaluate(() => { const g = id => getComputedStyle(document.getElementById(id)); const ids = [...document.getElementById('vbox').children].map(e => e.id); return { rb: g('replaybox').zIndex, mix: g('mixbox').zIndex, ftb: g('ftb').zIndex, st: g('stinger').zIndex, fx: g('fx').zIndex, order: ids, par: document.getElementById('replaybox').parentElement.id }; });
  assert.equal(z.rb, '3'); assert.ok(Number(z.rb) > 2 && Number(z.rb) < Number(z.ftb) && Number(z.rb) < Number(z.fx) && Number(z.ftb) < Number(z.fx), 'tầng: idle 2 < replay 3 < ftb 4 < fx 5');
  assert.equal(z.par, 'vbox'); assert.ok(z.order.indexOf('replaybox') > z.order.indexOf('mixbox') && z.order.indexOf('replaybox') > z.order.indexOf('kmixbox') && z.order.indexOf('replaybox') < z.order.indexOf('ftb') && z.order.indexOf('replaybox') < z.order.indexOf('fx'), 'thứ tự DOM: ' + z.order);
  let b0 = await box(); assert.equal(b0.hidden, true, 'ẩn sẵn'); assert.equal(b0.disp, 'none'); assert.equal(b0.vids.length, 0, 'chưa tạo thẻ video nào');

  // dựng cảnh bên dưới: một clip ảnh trong #mixbox (phải còn nguyên trong suốt quá trình)
  await emit('state', { snap: { state: 'PLAYING' } });
  const png = await page.evaluate(() => { const c = document.createElement('canvas'); c.width = c.height = 8; const x = c.getContext('2d'); x.fillStyle = '#0f0'; x.fillRect(0, 0, 8, 8); return c.toDataURL('image/png'); });
  await emit('mixer', { type: 'take', clip: { id: 'c1', name: 'c1', kind: 'image', path: 'x', loop: true, audio: false, url: png }, trans: { type: 'cut', ms: 0 }, state: { onAir: 'c1', ftb: false } });
  await page.waitForTimeout(200);
  const under = () => page.evaluate(() => [...document.querySelectorAll('#mixbox .mx-layer')].map(l => l.dataset.clip));
  assert.deepEqual(await under(), ['c1'], 'có clip bên dưới');
  const sentBefore = await page.evaluate(() => window.__sent.length), kvBefore = await page.evaluate(() => document.querySelectorAll('#vbox > video').length);

  // 2) phát 3 đoạn tốc độ 1: tắt tiếng, hiện sau khung đầu, phủ đúng cỡ cửa sổ, đi hết rồi tự ẩn
  const ended = await page.evaluate(() => { window.__r0 = window.__revoked; window.__c0 = window.__created; return 0; });
  await send([0, 120, 240], { rate: 1 });
  await until(async () => (await box()).hidden === false, 4000, 'lớp hiện lên');
  let b = await box(); assert.ok(b.vids.length === 2, 'hai thẻ video luân phiên'); assert.ok(b.vids.every(v => v.muted), 'TẮT TIẾNG'); assert.ok(b.vids.some(v => v.vis === 'visible' && !v.paused), 'đang chạy');
  const geo = await page.evaluate(() => { const v = [...document.querySelectorAll('#replaybox video')].find(x => x.style.visibility === 'visible'); const r = v.getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height, fit: getComputedStyle(v).objectFit }; });
  assert.deepEqual([geo.x, geo.y, geo.w, geo.h, geo.fit], [0, 0, 1280, 720, 'fill'], 'phủ đúng cỡ cửa sổ, góc trên-trái: ' + JSON.stringify(geo));
  assert.deepEqual(await under(), ['c1'], 'clip bên dưới KHÔNG bị đụng khi đang phát lại');
  assert.equal(await page.evaluate(() => document.getElementById('mixbox').hidden), false);
  await until(async () => (await box()).hidden === true, 9000, 'hết thì tự ẩn');
  b = await box(); assert.ok(b.vids.every(v => !v.src && v.paused), 'thẻ video đã nhả nguồn');
  assert.deepEqual(await under(), ['c1'], 'hết phát lại: hình cũ vẫn ở đó');
  const rc = await page.evaluate(() => [window.__created - window.__c0, window.__revoked - window.__r0]); assert.deepEqual(rc, [3, 3], 'tạo 3 URL, thu hồi đủ 3 (không rò)');
  console.log('21R.4 Chromium: 3 đoạn phát lần lượt, tắt tiếng, phủ cỡ cửa sổ, hết thì tự ẩn và thu hồi URL');

  // 3) tốc độ: 0,5× kéo dài gấp đôi và áp đúng playbackRate
  const t0 = Date.now(); await send([60], { rate: 0.5 }, 1000);
  await until(async () => (await box()).hidden === false, 4000, 'lớp hiện (0,5×)'); const rate = (await box()).vids.find(v => v.vis === 'visible').rate; assert.equal(rate, 0.5, 'playbackRate = 0,5');
  await until(async () => (await box()).hidden === true, 9000, 'hết (0,5×)'); console.log('21R.4 Chromium: tốc độ 0,5× áp đúng playbackRate (' + (Date.now() - t0) + ' ms cho đoạn ~1 giây)');
  // 4) dừng giữa chừng: ẩn ngay, thu hồi URL
  await page.evaluate(() => { window.__r0 = window.__revoked; });
  await send([0, 90, 180, 270], { rate: 0.25 }, 700); await until(async () => (await box()).hidden === false, 4000, 'đang phát (để dừng)');
  await emit('mixer', { type: 'replay', stop: true }); await page.waitForTimeout(60);
  b = await box(); assert.equal(b.hidden, true, 'dừng thì ẩn ngay'); assert.ok(b.vids.every(v => !v.src)); assert.equal(await page.evaluate(() => window.__revoked - window.__r0), 4, 'dừng thì thu hồi đủ 4 URL');
  await emit('mixer', { type: 'replay', stop: true }); await emit('mixer', { type: 'replay', stop: true }); assert.equal((await box()).hidden, true, 'dừng khi không phát: an toàn');
  // 5) lệnh mới thay thế lệnh đang phát (không chồng hai lớp)
  await send([0, 100], { rate: 0.25 }, 700); await until(async () => (await box()).hidden === false, 4000, 'phát lần 1'); await page.evaluate(() => { window.__r0 = window.__revoked; });
  await send([200], { rate: 1 }, 700); await page.waitForTimeout(100);
  assert.ok(await page.evaluate(() => window.__revoked - window.__r0 >= 2), 'lần cũ bị thu hồi khi thay'); assert.equal(await page.evaluate(() => document.querySelectorAll('#replaybox video').length), 2, 'vẫn chỉ hai thẻ video');
  await until(async () => (await box()).hidden === true, 9000, 'lần thay thế chạy hết');
  // 6) đoạn hỏng ở giữa bị bỏ qua, các đoạn tốt vẫn phát và đếm đủ
  await page.evaluate(async () => { const a = await window.__seg(10, 600), c = await window.__seg(200, 600); window.__emit('mixer', { type: 'replay', src: [a, new Uint8Array([1, 2, 3, 4]).buffer, c], mime: 'video/webm', rate: 1 }); });
  await until(async () => (await box()).hidden === false, 5000, 'phát dù có đoạn hỏng'); await until(async () => (await box()).hidden === true, 10000, 'hết dù có đoạn hỏng');
  // 7) hỏng hết: lớp không bao giờ hiện, không treo
  await page.evaluate(() => window.__emit('mixer', { type: 'replay', src: [new Uint8Array([9, 9, 9]).buffer, new Uint8Array([8, 8]).buffer], mime: 'video/webm', rate: 1 }));
  await page.waitForTimeout(1200); assert.equal((await box()).hidden, true, 'hỏng hết thì không hiện lớp'); assert.equal(await page.evaluate(() => window.__revoked - window.__r0 > 0), true);
  // lệnh rỗng / không hợp lệ: bỏ qua
  await emit('mixer', { type: 'replay', src: [], rate: 1 }); await emit('mixer', { type: 'replay' }); await emit('mixer', { type: 'replay', src: 'x' }); assert.equal((await box()).hidden, true, 'lệnh rỗng / sai: không làm gì');
  console.log('21R.4 Chromium: dừng giữa chừng, thay thế, đoạn hỏng bị bỏ qua, hỏng hết thì không hiện, lệnh sai bị bỏ qua');

  // 8) màn đen / chờ / TEST che lớp; FTB nằm trên (tầng 4 > 3); không đụng karaoke
  await send([30, 150], { rate: 0.25 }, 700); await until(async () => (await box()).hidden === false, 4000, 'đang phát (thử màn)');
  for (const m of ['BLACK', 'STANDBY', 'TEST']) { await emit('player', { type: 'screen', mode: m }); assert.equal((await box()).vis, 'hidden', m + ' che lớp phát lại'); }
  await emit('player', { type: 'screen', mode: 'NORMAL' }); assert.equal((await box()).vis, 'visible', 'hết che thì hiện lại');
  await emit('mixer', { type: 'ftb', on: true, ms: 0 }); await page.waitForTimeout(80);
  const top = await page.evaluate(() => { const o = document.getElementById('ftb').style.opacity || getComputedStyle(document.getElementById('ftb')).opacity; return o; }); assert.ok(Number(top) > 0, 'FTB vẫn bật được khi đang phát lại (nằm trên lớp)');
  await emit('mixer', { type: 'ftb', on: false, ms: 0 }); await emit('mixer', { type: 'replay', stop: true });
  assert.equal(await page.evaluate(() => window.__sent.length), sentBefore, 'lớp phát lại không gửi lệnh nào lên main (kể cả mixer-ended)');
  assert.equal(await page.evaluate(() => document.querySelectorAll('#vbox > video').length), kvBefore, 'số video karaoke trong #vbox không đổi (lớp phát lại nằm riêng trong #replaybox)');
  assert.deepEqual(errors, [], 'không lỗi JS: ' + errors.join(' | '));
  console.log('21R.4 Chromium: màn đen/chờ/TEST che lớp, FTB vẫn nằm trên, không gửi lệnh nào lên main');
  await browser.close(); console.log('replaylayer-ui-test: ĐẠT');
})().catch(e => { console.error(e); process.exit(1); });
