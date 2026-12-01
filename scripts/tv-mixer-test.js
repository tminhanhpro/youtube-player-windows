'use strict';
// GĐ13.4 — tv.html: #mixbox/#ftb đúng tầng, nhận lệnh `mixer` (take/cut/toK/sync), theo âm lượng + gain của nhạc, BLACK/STANDBY che hộp clip,
// không đụng trình phát karaoke (R11). Chạy trong Chromium thật với main giả (như tv-test.js).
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
    window.__img = { red: png('#f00'), green: png('#0f0') };
    window.__mkWebm = () => new Promise(res => {
      const cv = document.createElement('canvas'); cv.width = 64; cv.height = 36; const x = cv.getContext('2d');
      const rec = new MediaRecorder(cv.captureStream(15), { mimeType: 'video/webm' }), parts = [];
      rec.ondataavailable = e => parts.push(e.data); rec.onstop = () => res(URL.createObjectURL(new Blob(parts, { type: 'video/webm' })));
      rec.start(); let n = 0; const t = setInterval(() => { x.fillStyle = 'hsl(' + (n * 30) + ',90%,50%)'; x.fillRect(0, 0, 64, 36); if (++n > 12) { clearInterval(t); rec.stop(); } }, 60);
    });
  });
  await page.goto('file://' + path.join(__dirname, '..', 'renderer', 'tv.html'));
  await page.waitForTimeout(250);
  const emit = (ch, d) => page.evaluate(([c, x]) => window.__emit(c, x), [ch, d]);
  const clip = (id, color, extra) => Object.assign({ id, name: id, kind: 'image', path: 'x', loop: true, audio: false, url: null, __c: color }, extra || {});
  const withUrl = async c => { if (c.kind === 'image') c.url = await page.evaluate(k => window.__img[k], c.__c); delete c.__c; return c; };
  const ids = () => page.evaluate(() => [...document.querySelectorAll('#mixbox .mx-layer')].map(l => l.dataset.clip));

  // 1) khung: #mixbox z3 (trên màn chờ z2, dưới #ftb z4 và #fx z5), phủ toàn màn, mặc định trống, #ftb trong suốt
  const z = await page.evaluate(() => { const g = id => getComputedStyle(document.getElementById(id)); return { idle: g('idle').zIndex, mix: g('mixbox').zIndex, ftb: g('ftb').zIndex, fx: g('fx').zIndex, ftbOp: g('ftb').opacity }; });
  assert.deepEqual([z.idle, z.mix, z.ftb, z.fx, z.ftbOp], ['2', '3', '4', '5', '0'], 'tầng: idle 2 < mixbox 3 < ftb 4 < fx 5; ftb trong suốt');
  const mb = await page.locator('#mixbox').boundingBox(); assert.ok(mb.width === 1920 && mb.height === 1080, 'mixbox phủ toàn màn');
  assert.deepEqual(await ids(), [], 'mặc định không có lớp clip');
  assert.equal(await page.evaluate(() => document.getElementById('mixbox').parentElement.id), 'vbox', 'mixbox nằm trong #vbox cùng tầng với #idle/#fx');

  // đang hát: karaoke nạp video (để chứng minh bàn LED không đụng)
  await emit('state', { snap: { state: 'PLAYING' } });
  await emit('player', { type: 'load', mode: 'stream', key: 'k1', src: { video: { url: 'data:video/mp4;base64,AAAA' }, audio: null }, startMs: 0, volume: 70 });
  await page.waitForTimeout(700);   // để video giả của karaoke báo lỗi (nếu có) xong trước mốc đếm
  const karSrc = () => page.evaluate(() => { const v = document.querySelector('#vbox > video'); return v ? v.getAttribute('src') : null; });
  const src0 = await karSrc(); assert.ok(src0, 'karaoke đã nạp');
  const evCount = async () => (await page.evaluate(() => window.__sent)).filter(m => m[0] === 'player-event' && m[1].kind !== 'pos').length;   // 'pos' là nhịp báo vị trí định kỳ của chính trình phát, không phải do bàn LED
  const ev0 = await evCount();

  // 2) take -> lớp clip hiện; cut sang clip khác -> chỉ còn 1 lớp; toK -> sạch
  await emit('mixer', { type: 'take', clip: await withUrl(clip('a', 'red')), trans: { type: 'fade', ms: 800 } });
  await page.waitForTimeout(250);
  assert.deepEqual(await ids(), ['a'], 'take: hiện clip a');
  await emit('mixer', { type: 'cut', clip: await withUrl(clip('b', 'green')) });
  await page.waitForTimeout(250);
  assert.deepEqual(await ids(), ['b'], 'cut: chỉ còn clip b (không chồng lớp)');
  await emit('mixer', { type: 'preview', clip: await withUrl(clip('p', 'red')) });
  await page.waitForTimeout(150);
  assert.deepEqual(await ids(), ['b'], 'preview không lên Program');
  await emit('mixer', { type: 'toK', trans: { type: 'cut', ms: 0 } });
  assert.deepEqual(await ids(), [], 'toK (cut): gỡ lớp clip ngay');

  // 3) BLACK/STANDBY che hộp clip, về LIVE hiện lại; clip vẫn còn bên dưới
  await emit('mixer', { type: 'cut', clip: await withUrl(clip('c', 'red')) }); await page.waitForTimeout(200);
  await emit('player', { type: 'screen', mode: 'BLACK' });
  assert.equal(await page.locator('#mixbox').isVisible(), false, 'BLACK: ẩn hộp clip');
  assert.deepEqual(await ids(), ['c'], 'BLACK: clip vẫn còn bên dưới');
  await emit('player', { type: 'screen', mode: 'STANDBY' });
  assert.equal(await page.locator('#mixbox').isVisible(), false, 'STANDBY: ẩn hộp clip');
  await emit('player', { type: 'screen', mode: 'LIVE' });
  assert.equal(await page.locator('#mixbox').isVisible(), true, 'LIVE: hiện lại');

  assert.equal(await evCount(), ev0, 'take/cut/preview/toK/BLACK/LIVE không sinh player-event (không đụng karaoke)');

  // 4) tiếng: clip mặc định tắt tiếng; clip bật audio nghe theo volume × gain của nhạc
  const webm = await page.evaluate(() => window.__mkWebm());
  await emit('mixer', { type: 'cut', clip: { id: 'v1', name: 'v1', kind: 'video', path: 'x', loop: true, audio: false, url: webm } }); await page.waitForTimeout(500);
  const vstate = () => page.evaluate(() => { const v = document.querySelector('#mixbox video'); return v ? { muted: v.muted, vol: Math.round(v.volume * 100) / 100 } : null; });
  assert.equal((await vstate()).muted, true, 'clip mặc định tắt tiếng');
  await emit('mixer', { type: 'cut', clip: { id: 'v2', name: 'v2', kind: 'video', path: 'x', loop: true, audio: true, url: webm } }); await page.waitForTimeout(500);
  await emit('player', { type: 'volume', v: 40 });
  let s = await vstate(); assert.deepEqual([s.muted, s.vol], [false, 0.4], 'clip có tiếng: volume = âm lượng chính');
  await emit('player', { type: 'gain', target: 0.5, ms: 0 });
  s = await vstate(); assert.equal(s.vol, 0.2, 'MC hạ nhạc (gain 0,5) thì clip cũng hạ: 40% × 0,5');
  await emit('player', { type: 'gain', target: 1, ms: 0 });
  assert.equal((await vstate()).vol, 0.4, 'trả gain: về 40%');
  await emit('player', { type: 'load', mode: 'stream', key: 'k2', src: { video: { url: 'data:video/mp4;base64,AAAA' }, audio: null }, startMs: 0, volume: 80, gain: 0.5 });
  assert.equal((await vstate()).vol, 0.4, 'bài mới nạp với volume 80, gain 0,5: 40%');
  await emit('player', { type: 'load', mode: 'stream', key: 'k3', src: { video: { url: 'data:video/mp4;base64,AAAA' }, audio: null }, startMs: 0, volume: 80, gain: 1, fadeInMs: 1500 });
  assert.equal((await vstate()).vol, 0.8, 'bài mới vào bằng fade-in: clip theo hệ số ĐÍCH (80%), trình phát tự nhích phần nhạc');
  await emit('player', { type: 'gain', target: 1, ms: 400, from: 0 }); await page.waitForTimeout(600);
  assert.equal((await vstate()).vol, 0.8, 'lệnh gain xong: vẫn 80%');
  await emit('player', { type: 'gain', target: 0.25, ms: 600 }); await page.waitForTimeout(250);
  s = await vstate(); assert.ok(s.vol > 0.2 && s.vol < 0.8, 'gain có ms: clip nhích êm, không nhảy (' + s.vol + ')');
  await page.waitForTimeout(600); assert.equal((await vstate()).vol, 0.2, 'xong nhích: 80% × 0,25 = 20%');
  await emit('player', { type: 'gain', target: 1, ms: 0 });

  // 5) bàn LED không đụng karaoke: không phát sinh gì lên main, nguồn video karaoke giữ nguyên tới khi chính lệnh load đổi
  await emit('mixer', { type: 'toK', trans: { type: 'cut', ms: 0 } });
  assert.ok((await karSrc()), 'karaoke vẫn có nguồn video sau khi bàn LED đổi cảnh');

  // 6) cửa sổ mở sau (player-ready -> main gửi sync): dựng lại đúng cảnh; sync về Karaoke thì sạch
  const clipS = await withUrl(clip('s', 'green'));
  await emit('mixer', { type: 'sync', state: { v: 1, onAir: 'CLIP', program: { clipId: 's', startedAt: 1 }, preview: { clipId: null }, trans: { type: 'fade', ms: 800 }, ftb: false }, clip: clipS, previewClip: null });
  await page.waitForTimeout(250);
  assert.deepEqual(await ids(), ['s'], 'sync CLIP: dựng lại clip đang lên sóng');
  await emit('mixer', { type: 'sync', state: { v: 1, onAir: 'K', program: { clipId: null, startedAt: 0 }, preview: { clipId: null }, trans: { type: 'fade', ms: 800 }, ftb: false }, clip: null, previewClip: null });
  assert.deepEqual(await ids(), [], 'sync K: sạch');

  assert.deepEqual(errors, [], 'không lỗi JS: ' + errors.join(' | '));
  await browser.close();
  console.log('13.4 tv.html (#mixbox/#ftb đúng tầng, take/cut/toK/sync, tiếng theo volume×gain, BLACK/STANDBY che hộp clip, không đụng karaoke): đạt');
})().catch(e => { console.error('13.4 THẤT BẠI:', e.message); process.exit(1); });
