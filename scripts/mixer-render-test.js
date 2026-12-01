'use strict';
// GĐ13.3 — renderer/mixer.js trong Chromium thật: tạo/huỷ lớp, dọn src (không rò bộ nhớ), bấm dồn, lỗi tải, preview/program, tiếng.
const path = require('path'), assert = require('assert');
const { chromium } = require('playwright');

(async () => {
  const browser = await chromium.launch(), errors = [];
  const page = await browser.newPage({ viewport: { width: 960, height: 540 } });
  page.on('pageerror', e => errors.push(String(e)));
  await page.setContent('<!doctype html><html><body style="margin:0;background:#222"><div id="prog" style="position:fixed;inset:0"></div><div id="prev" style="position:fixed;left:0;top:0;width:200px;height:112px"></div></body></html>');
  await page.addScriptTag({ path: path.join(__dirname, '..', 'renderer', 'mixer.js') });
  await page.evaluate(() => {
    // ảnh PNG 1x1 các màu làm clip hình; video webm tạo ngay trong trang bằng MediaRecorder
    const png = c => { const cv = document.createElement('canvas'); cv.width = cv.height = 8; const x = cv.getContext('2d'); x.fillStyle = c; x.fillRect(0, 0, 8, 8); return cv.toDataURL('image/png'); };
    window.__img = { red: png('#f00'), green: png('#0f0'), blue: png('#00f') };
    window.__errs = [];
    window.__mkWebm = () => new Promise(res => {
      const cv = document.createElement('canvas'); cv.width = 64; cv.height = 36; const x = cv.getContext('2d');
      const rec = new MediaRecorder(cv.captureStream(15), { mimeType: 'video/webm' }), parts = [];
      rec.ondataavailable = e => parts.push(e.data); rec.onstop = () => res(URL.createObjectURL(new Blob(parts, { type: 'video/webm' })));
      rec.start(); let n = 0; const t = setInterval(() => { x.fillStyle = 'hsl(' + (n * 30) + ',90%,50%)'; x.fillRect(0, 0, 64, 36); if (++n > 12) { clearInterval(t); rec.stop(); } }, 60);
    });
    window.mx = createMixer(document.getElementById('prog'), { onError: c => window.__errs.push(c.id) });
    window.pv = createMixer(document.getElementById('prev'), { role: 'preview' });
  });
  // dùng data: URL cho ảnh (clip.url của main là http://127.0.0.1…, ở đây thay bằng data: để không cần máy chủ) — mixer.js không kiểm URL, main đã kiểm
  const take = (id, color, extra) => page.evaluate(([i, c, e]) => window.mx.apply(Object.assign({ type: 'take', clip: { id: i, name: i, kind: 'image', path: 'x', loop: true, audio: false, url: window.__img[c] }, trans: { type: 'cut', ms: 0 } }, e || {})), [id, color, extra]);
  const info = () => page.evaluate(() => ({ cur: window.mx.current(), n: window.mx.count(), ids: [...document.querySelectorAll('#prog .mx-layer')].map(l => l.dataset.clip) }));
  const settle = ms => page.waitForTimeout(ms);

  // 1) ban đầu không có lớp nào (đang ở Karaoke: hộp trong suốt, không che gì)
  assert.deepEqual(await info(), { cur: null, n: 0, ids: [] });
  // 2) take clip hình: sau khi tải xong thì thành lớp đang hiện, đúng 1 lớp, phủ toàn khung
  await take('a', 'red'); await settle(200);
  assert.deepEqual(await info(), { cur: 'a', n: 1, ids: ['a'] });
  const bb = await page.locator('#prog .mx-layer img').boundingBox(); assert.ok(bb.width === 960 && bb.height === 540, 'lớp phủ toàn khung');
  // 3) take cùng clip: không dựng lại (vẫn đúng phần tử cũ)
  await page.evaluate(() => { document.querySelector('#prog .mx-layer').__mark = 1; }); await take('a', 'red'); await settle(100);
  assert.equal(await page.evaluate(() => document.querySelector('#prog .mx-layer').__mark), 1, 'cùng clip: giữ nguyên lớp, không phát lại từ đầu');
  // 4) đổi sang clip khác: lớp cũ bị gỡ, chỉ còn 1 lớp (không phình)
  await take('b', 'green'); await settle(200); assert.deepEqual(await info(), { cur: 'b', n: 1, ids: ['b'] });
  // 5) bấm dồn 5 clip liên tiếp: không bao giờ quá 2 lớp, cuối cùng chỉ còn clip cuối
  await page.evaluate(() => { window.__max = 0; const o = new MutationObserver(() => { window.__max = Math.max(window.__max, window.mx.count()); }); o.observe(document.getElementById('prog'), { childList: true }); });
  for (const [i, c] of [['c1', 'red'], ['c2', 'green'], ['c3', 'blue'], ['c4', 'red'], ['c5', 'blue']]) await take(i, c);
  await settle(300); assert.deepEqual(await info(), { cur: 'c5', n: 1, ids: ['c5'] }); assert.ok(await page.evaluate(() => window.__max) <= 2, 'tối đa 2 lớp cùng lúc');
  // 6) clip hỏng (URL không tải được): không làm mất cảnh đang hiện, gọi onError, không để lại lớp mồ côi
  await page.evaluate(() => window.mx.apply({ type: 'take', clip: { id: 'bad', name: 'bad', kind: 'image', path: 'x', loop: true, audio: false, url: 'http://127.0.0.1:1/khong-co.png' }, trans: { type: 'cut', ms: 0 } })); await settle(600);
  assert.deepEqual(await info(), { cur: 'c5', n: 1, ids: ['c5'] }); assert.deepEqual(await page.evaluate(() => window.__errs), ['bad']);
  // 7) video: tạo thật, phát lặp, tắt tiếng mặc định; đổi đi thì DỌN SẠCH (bỏ src, không còn trong trang, không còn phát)
  const webm = await page.evaluate(() => window.__mkWebm());
  await page.evaluate(u => window.mx.apply({ type: 'take', clip: { id: 'v1', name: 'v1', kind: 'video', path: 'x', loop: true, audio: false, url: u }, trans: { type: 'cut', ms: 0 } }), webm); await settle(700);
  assert.equal((await info()).cur, 'v1');
  const v = await page.evaluate(() => { const e = document.querySelector('#prog video'); window.__v = e; return { muted: e.muted, loop: e.loop, hasSrc: !!e.getAttribute('src'), paused: e.paused, rs: e.readyState }; });
  assert.equal(v.muted, true, 'clip mặc định tắt tiếng'); assert.equal(v.loop, true); assert.equal(v.hasSrc, true); assert.ok(v.rs >= 2, 'đã có khung hình');
  await take('after', 'green'); await settle(200);
  const gone = await page.evaluate(() => ({ attached: document.body.contains(window.__v), src: window.__v.getAttribute('src'), paused: window.__v.paused, vids: document.querySelectorAll('#prog video').length }));
  assert.deepEqual(gone, { attached: false, src: null, paused: true, vids: 0 }, 'video cũ được dọn sạch (nhả src, dừng, gỡ khỏi trang)');
  // 8) clip có audio:true mới bật tiếng; setGain đổi âm lượng; role preview luôn tắt tiếng
  await page.evaluate(u => { window.mx.apply({ type: 'take', clip: { id: 'v2', name: 'v2', kind: 'video', path: 'x', loop: false, audio: true, url: u }, trans: { type: 'cut', ms: 0 } }); }, webm); await settle(600);
  let a = await page.evaluate(() => { const e = document.querySelector('#prog video'); return { muted: e.muted, vol: e.volume, loop: e.loop }; }); assert.equal(a.muted, false); assert.equal(a.loop, false);
  await page.evaluate(() => window.mx.setGain(40)); a = await page.evaluate(() => document.querySelector('#prog video').volume); assert.ok(Math.abs(a - 0.4) < 0.01, 'âm lượng clip theo gain');
  await page.evaluate(() => window.mx.setGain(999)); assert.equal(await page.evaluate(() => document.querySelector('#prog video').volume), 1, 'gain bị chặn 0..100');
  await page.evaluate(u => window.pv.apply({ type: 'preview', clip: { id: 'v2', name: 'v2', kind: 'video', path: 'x', loop: true, audio: true, url: u } }), webm); await settle(500);
  assert.equal(await page.evaluate(() => document.querySelector('#prev video').muted), true, 'xem trước luôn tắt tiếng dù clip có tiếng');
  // 9) preview/program tách bạch: preview không hiện ở Program, take không hiện ở Preview
  assert.equal(await page.evaluate(() => window.pv.current()), 'v2'); assert.equal(await page.evaluate(() => window.mx.current()), 'v2');
  await page.evaluate(() => window.mx.apply({ type: 'preview', clip: { id: 'zz', name: 'zz', kind: 'image', path: 'x', loop: true, audio: false, url: window.__img.red } })); await settle(150);
  assert.equal(await page.evaluate(() => window.mx.current()), 'v2', 'lệnh preview không đổi Program');
  await take('t1', 'red'); await settle(150); assert.equal(await page.evaluate(() => window.pv.current()), 'v2', 'lệnh take không đổi Preview');
  // 10) toK: gỡ sạch mọi lớp (hộp trống, Karaoke hiện ra bên dưới)
  await page.evaluate(() => window.mx.apply({ type: 'toK', trans: { type: 'cut', ms: 0 } })); await settle(100); assert.deepEqual(await info(), { cur: null, n: 0, ids: [] });
  // 11) sync cho cửa sổ vừa mở: onAir CLIP -> dựng lại clip; onAir K -> trống; clip thiếu url bị bỏ qua
  await page.evaluate(() => window.mx.apply({ type: 'sync', state: { onAir: 'CLIP' }, clip: { id: 's1', name: 's1', kind: 'image', path: 'x', loop: true, audio: false, url: window.__img.blue } })); await settle(200); assert.equal((await info()).cur, 's1');
  await page.evaluate(() => window.mx.apply({ type: 'sync', state: { onAir: 'K' }, clip: null })); await settle(100); assert.equal((await info()).cur, null);
  await page.evaluate(() => window.mx.apply({ type: 'take', clip: { id: 'nourl', kind: 'image' } })); await page.evaluate(() => window.mx.apply(null)); await page.evaluate(() => window.mx.apply({ type: 'lạ' })); await settle(100);
  assert.equal((await info()).n, 0, 'clip thiếu url / lệnh rác không tạo lớp và không ném lỗi');
  // 12) destroy dọn hết
  await take('d1', 'red'); await settle(150); await page.evaluate(() => window.mx.destroy()); assert.equal((await info()).n, 0);
  assert.deepEqual(errors, [], 'không lỗi JS');
  await browser.close();
  console.log('13.3 renderer/mixer.js (lớp clip: dựng/gỡ, dọn src, bấm dồn ≤2 lớp, clip hỏng, preview/program, tiếng + gain, sync, destroy): đạt');
})().catch(e => { console.error(e); process.exit(1); });
