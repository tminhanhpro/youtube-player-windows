'use strict';
// GĐ13.5 — chuyển cảnh Cut / Fade / về Karaoke có Fade / bấm dồn / tiếng nhích cùng hình / FTB (hình + nhạc) trên tv.html thật.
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
    window.__mkWebm = () => new Promise(res => {
      const cv = document.createElement('canvas'); cv.width = 64; cv.height = 36; const x = cv.getContext('2d');
      const rec = new MediaRecorder(cv.captureStream(15), { mimeType: 'video/webm' }), parts = [];
      rec.ondataavailable = e => parts.push(e.data); rec.onstop = () => res(URL.createObjectURL(new Blob(parts, { type: 'video/webm' })));
      rec.start(); let n = 0; const t = setInterval(() => { x.fillStyle = 'hsl(' + (n * 30) + ',90%,50%)'; x.fillRect(0, 0, 64, 36); if (++n > 20) { clearInterval(t); rec.stop(); } }, 60);
    });
  });
  await page.goto('file://' + path.join(__dirname, '..', 'renderer', 'tv.html'));
  await page.waitForTimeout(250);
  const emit = (ch, d) => page.evaluate(([c, x]) => window.__emit(c, x), [ch, d]);
  const img = (id, color) => page.evaluate(([i, c]) => ({ id: i, name: i, kind: 'image', path: 'x', loop: true, audio: false, url: window.__img[c] }), [id, color]);
  const layers = () => page.evaluate(() => [...document.querySelectorAll('#mixbox .mx-layer')].map(l => ({ id: l.dataset.clip, op: Math.round(parseFloat(getComputedStyle(l).opacity) * 100) / 100 })));
  const ids = async () => (await layers()).map(l => l.id);
  const wait = ms => page.waitForTimeout(ms);
  const trans = () => page.evaluate(() => led.mixer().transitioning());

  // A) lớp đang chờ tải luôn ẩn (không che hình đang hiện bằng nền đen)
  const hidden = await page.evaluate(async () => {
    const c = { id: 'h1', name: 'h1', kind: 'image', path: 'x', loop: true, audio: false, url: window.__img.red };
    window.__emit('mixer', { type: 'cut', clip: c });
    const l = document.querySelector('#mixbox .mx-layer');
    return { exists: !!l, op: l ? l.style.opacity : null };
  });
  assert.deepEqual([hidden.exists, hidden.op], [true, '0'], 'lớp đang chờ tải: opacity 0 (không che)');
  await wait(250);
  assert.deepEqual(await layers(), [{ id: 'h1', op: 1 }], 'có khung đầu thì hiện hẳn');

  // B) Cut: đổi ngay, 1 lớp, không chuyển cảnh nào chạy
  await emit('mixer', { type: 'take', clip: await img('a', 'red'), trans: { type: 'cut', ms: 0 } }); await wait(200);
  assert.deepEqual(await layers(), [{ id: 'a', op: 1 }], 'Cut: chỉ còn a, hiện hẳn');
  assert.equal(await trans(), false, 'Cut không có chuyển cảnh chạy');

  // C) Fade clip→clip: 2 lớp trong lúc chuyển, lớp mới mờ→rõ nằm trên, xong còn 1 lớp
  await emit('mixer', { type: 'take', clip: await img('b', 'green'), trans: { type: 'fade', ms: 900 } }); await wait(350);
  let L = await layers();
  assert.deepEqual(L.map(l => l.id), ['a', 'b'], 'Fade: a ở dưới, b ở trên');
  assert.ok(L[1].op > 0.05 && L[1].op < 0.95, 'Fade: b đang giữa chừng (opacity ' + L[1].op + ')');
  assert.equal(L[0].op, 1, 'lớp cũ giữ nguyên bên dưới');
  assert.equal(await trans(), true, 'đang chuyển cảnh');
  await wait(800);
  assert.deepEqual(await layers(), [{ id: 'b', op: 1 }], 'Fade xong: chỉ còn b, đã dọn a');
  assert.equal(await trans(), false, 'xong thì không còn chuyển cảnh');
  assert.equal(await page.evaluate(() => led.mixer().current()), 'b');

  // D) bấm dồn khi đang Fade: chuyển cảnh đang chạy nhảy tới cuối, rồi chạy lệnh mới; không dồn lớp
  await emit('mixer', { type: 'take', clip: await img('c', 'blue'), trans: { type: 'fade', ms: 1200 } }); await wait(300);
  await emit('mixer', { type: 'take', clip: await img('a', 'red'), trans: { type: 'fade', ms: 1200 } }); await wait(300);
  assert.ok((await layers()).length <= 3, 'bấm dồn: tối đa 3 lớp');
  assert.ok((await ids()).includes('a'), 'lệnh mới nhất đang chạy');
  await emit('mixer', { type: 'take', clip: await img('b', 'green'), trans: { type: 'cut', ms: 0 } }); await wait(300);
  assert.deepEqual(await layers(), [{ id: 'b', op: 1 }], 'Cut chen vào giữa Fade: dọn sạch, chỉ còn b');
  assert.equal(await trans(), false);

  // E) về Karaoke có Fade: lớp clip mờ dần để lộ karaoke, rồi bị dọn; Cut thì dọn ngay
  await emit('mixer', { type: 'toK', trans: { type: 'fade', ms: 900 } }); await wait(350);
  L = await layers();
  assert.equal(L.length, 1, 'toK Fade: lớp clip còn trong lúc mờ'); assert.ok(L[0].op > 0.05 && L[0].op < 0.95, 'toK Fade: mờ dần giữa chừng (' + L[0].op + ')');
  await wait(800);
  assert.deepEqual(await layers(), [], 'toK Fade xong: sạch');
  // clip lên từ Karaoke bằng Fade: hiện dần trên karaoke
  await emit('mixer', { type: 'take', clip: await img('a', 'red'), trans: { type: 'fade', ms: 900 } }); await wait(350);
  L = await layers(); assert.equal(L.length, 1); assert.ok(L[0].op > 0.05 && L[0].op < 0.95, 'lên từ Karaoke: hiện dần (' + L[0].op + ')');
  await wait(800);
  assert.deepEqual(await layers(), [{ id: 'a', op: 1 }]);
  await emit('mixer', { type: 'toK', trans: { type: 'cut', ms: 0 } });
  assert.deepEqual(await layers(), [], 'toK Cut: dọn ngay');
  // toK khi đang chờ clip tải / khi đang Fade: không treo lớp nào
  await emit('mixer', { type: 'take', clip: await img('b', 'green'), trans: { type: 'fade', ms: 1500 } }); await wait(250);
  await emit('mixer', { type: 'toK', trans: { type: 'cut', ms: 0 } });
  assert.deepEqual(await layers(), [], 'toK giữa chừng Fade: sạch ngay');
  await wait(300);
  assert.deepEqual(await layers(), [], 'không có lớp ma sau đó');

  // F) tiếng clip nhích cùng hình khi Fade (lớp mới lên, lớp cũ xuống)
  const webm = await page.evaluate(() => window.__mkWebm());
  const vclip = (id, audio) => ({ id, name: id, kind: 'video', path: 'x', loop: true, audio, url: webm });
  await emit('player', { type: 'volume', v: 100 });
  await emit('mixer', { type: 'cut', clip: vclip('v1', true) }); await wait(500);
  await emit('mixer', { type: 'take', clip: vclip('v2', true), trans: { type: 'fade', ms: 1000 } }); await wait(450);
  const vols = await page.evaluate(() => [...document.querySelectorAll('#mixbox .mx-layer')].map(l => ({ id: l.dataset.clip, v: Math.round(l.querySelector('video').volume * 100) / 100 })));
  assert.equal(vols.length, 2); assert.ok(vols[0].id === 'v1' && vols[0].v > 0.1 && vols[0].v < 0.95, 'tiếng clip cũ đang giảm (' + vols[0].v + ')'); assert.ok(vols[1].id === 'v2' && vols[1].v > 0.05 && vols[1].v < 0.9, 'tiếng clip mới đang tăng (' + vols[1].v + ')');
  await wait(900);
  assert.equal(await page.evaluate(() => Math.round(document.querySelector('#mixbox video').volume * 100)), 100, 'xong Fade: clip mới 100%');
  await emit('mixer', { type: 'toK', trans: { type: 'cut', ms: 0 } });

  // G) FTB: hình tối dần + nhạc nhỏ dần cùng lúc; trong lúc FTB nhạc không bật lại; tắt FTB trả đúng mức
  await emit('state', { snap: { state: 'PLAYING' } });
  await emit('player', { type: 'load', mode: 'stream', key: 'k1', src: { video: { url: 'data:video/mp4;base64,AAAA' }, audio: null }, startMs: 0, volume: 80 });
  await wait(200);
  const kv = () => page.evaluate(() => Math.round(document.querySelector('#vbox > video').volume * 100) / 100);
  const fop = () => page.evaluate(() => Math.round(parseFloat(getComputedStyle(document.getElementById('ftb')).opacity) * 100) / 100);
  assert.deepEqual([await kv(), await fop()], [0.8, 0], 'trước FTB: nhạc 80%, màn không tối');
  await emit('mixer', { type: 'ftb', on: true, ms: 1000 }); await wait(400);
  let k = await kv(), f = await fop();
  assert.ok(k > 0.02 && k < 0.78, 'FTB: nhạc đang nhỏ dần (' + k + ')'); assert.ok(f > 0.1 && f < 0.95, 'FTB: màn đang tối dần (' + f + ')');
  await wait(900);
  assert.deepEqual([await kv(), await fop()], [0, 1], 'FTB xong: im + đen hoàn toàn');
  // controller gửi gain / bài mới lúc đang FTB: vẫn im
  await emit('player', { type: 'gain', target: 1, ms: 0 }); assert.equal(await kv(), 0, 'đang FTB: gain từ controller không làm bật nhạc');
  await emit('player', { type: 'load', mode: 'stream', key: 'k2', src: { video: { url: 'data:video/mp4;base64,AAAA' }, audio: null }, startMs: 0, volume: 60, gain: 1, fadeInMs: 800 });
  assert.equal(await kv(), 0, 'đang FTB: bài mới nạp vẫn im');
  await emit('player', { type: 'volume', v: 50 }); assert.equal(await kv(), 0, 'đang FTB: đổi âm lượng vẫn im');
  // clip có tiếng cũng im trong FTB
  await emit('mixer', { type: 'cut', clip: vclip('v3', true) }); await wait(400);
  assert.equal(await page.evaluate(() => document.querySelector('#mixbox video').volume), 0, 'đang FTB: clip có tiếng cũng im');
  // tắt FTB: nhạc về đúng hệ số controller (volume 50 × gain 1 — gain đã được controller đặt về 1 ở lệnh gain trước)
  await emit('mixer', { type: 'ftb', on: false, ms: 800 }); await wait(300);
  k = await kv(); f = await fop();
  assert.ok(k > 0.02 && k < 0.5, 'tắt FTB: nhạc đang to dần (' + k + ')'); assert.ok(f > 0.05 && f < 0.95, 'tắt FTB: màn đang sáng dần (' + f + ')');
  await wait(800);
  assert.deepEqual([await kv(), await fop()], [0.5, 0], 'tắt FTB xong: nhạc 50%, màn sáng');
  assert.equal(await page.evaluate(() => Math.round(document.querySelector('#mixbox video').volume * 100)), 50, 'clip có tiếng cũng về 50%');
  await emit('mixer', { type: 'toK', trans: { type: 'cut', ms: 0 } });

  // H) đảo chiều giữa chừng không giật: FTB bật rồi tắt ngay → quay về 0 êm; FTB 0 ms đổi tức thì
  await emit('mixer', { type: 'ftb', on: true, ms: 1000 }); await wait(300);
  await emit('mixer', { type: 'ftb', on: false, ms: 1000 }); await wait(150);
  f = await fop(); assert.ok(f >= 0 && f < 0.5, 'đảo chiều: đang sáng lại từ mức giữa chừng (' + f + ')');
  await emit('mixer', { type: 'ftb', on: true, ms: 0 }); assert.deepEqual([await fop(), await kv()], [1, 0], 'FTB 0 ms: tối + im ngay');
  await emit('mixer', { type: 'ftb', on: false, ms: 0 }); assert.deepEqual([await fop(), await kv()], [0, 0.5], 'tắt FTB 0 ms: sáng + trả nhạc ngay');

  // I) cửa sổ mở sau trong lúc FTB đang bật: sync có ftb:true -> tối + im ngay (không nhích)
  const page2 = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  page2.on('pageerror', e => errors.push(String(e)));
  await page2.addInitScript(() => { const h = {}; window.__emit = (c, d) => (h[c] || []).forEach(f => f(d)); window.ytp = { on: (c, f) => { (h[c] = h[c] || []).push(f); }, send: () => {}, call: async () => null }; });
  await page2.goto('file://' + path.join(__dirname, '..', 'renderer', 'tv.html')); await page2.waitForTimeout(200);
  await page2.evaluate(() => window.__emit('player', { type: 'load', mode: 'stream', key: 'k', src: { video: { url: 'data:video/mp4;base64,AAAA' }, audio: null }, startMs: 0, volume: 70, gain: 1 }));
  await page2.evaluate(() => window.__emit('mixer', { type: 'sync', state: { v: 1, onAir: 'K', program: { clipId: null, startedAt: 0 }, preview: { clipId: null }, trans: { type: 'fade', ms: 800 }, ftb: true }, clip: null, previewClip: null }));
  const o2 = await page2.evaluate(() => ({ f: getComputedStyle(document.getElementById('ftb')).opacity, v: document.querySelector('#vbox > video').volume }));
  assert.deepEqual([o2.f, o2.v], ['1', 0], 'sync ftb:true: tối + im ngay');

  assert.deepEqual(errors, [], 'không lỗi JS: ' + errors.join(' | '));
  await browser.close();
  console.log('13.5 chuyển cảnh (lớp chờ tải ẩn, Cut, Fade, bấm dồn, về Karaoke có Fade, tiếng nhích cùng hình, FTB hình + nhạc, đảo chiều, sync khi mở cửa sổ): đạt');
})().catch(e => { console.error('13.5 THẤT BẠI:', e.message); process.exit(1); });
