'use strict';
// GĐ13.7 — Merge, Wipe (4 hướng, cả khi về Karaoke) và T-bar kéo tay trên tv.html thật (Chromium).
const { chromium } = require('playwright');
const path = require('path'), assert = require('assert');

(async () => {
  const browser = await chromium.launch(), errors = [];
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  page.on('pageerror', e => errors.push(String(e)));
  await page.addInitScript(() => {
    const h = {};
    window.__emit = (c, d) => (h[c] || []).forEach(f => f(d));
    window.ytp = { on: (c, f) => { (h[c] = h[c] || []).push(f); }, send: () => {}, call: async () => null };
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
  const wait = ms => page.waitForTimeout(ms);
  // trạng thái từng lớp: id, opacity, clip-path (chuỗi), blend
  const layers = () => page.evaluate(() => [...document.querySelectorAll('#mixbox .mx-layer')].map(l => { const cs = getComputedStyle(l); return { id: l.dataset.clip, op: Math.round(parseFloat(cs.opacity) * 100) / 100, clip: cs.clipPath, blend: cs.mixBlendMode }; }));
  const bases = () => page.evaluate(() => document.querySelectorAll('#mixbox .mx-base').length);
  /** bốn cạnh của clip-path inset(...) -> [top,right,bottom,left] (CSS rút gọn 1–4 giá trị được bung đủ; đơn vị % hoặc px) */
  const inset = c => { const m = /inset\(([^)]*)\)/.exec(c); if (!m) return null; const v = m[1].trim().split(/\s+/).map(parseFloat); if (v.length === 1) return [v[0], v[0], v[0], v[0]]; if (v.length === 2) return [v[0], v[1], v[0], v[1]]; if (v.length === 3) return [v[0], v[1], v[2], v[1]]; return v.slice(0, 4); };
  const emitTake = async (id, color, trans) => emit('mixer', { type: 'take', clip: await img(id, color), trans });
  await emit('mixer', { type: 'cut', clip: await img('a', 'red') }); await wait(250);

  // A) Merge clip→clip: hai lớp, lớp mới trộn `screen` đang hiện dần, lớp cũ mờ dần, có nền đen phía dưới; xong còn 1 lớp, sạch kiểu dáng
  await emitTake('b', 'green', { type: 'merge', ms: 1000 }); await wait(450);
  let L = await layers();
  assert.deepEqual(L.map(l => l.id), ['a', 'b'], 'Merge: a dưới, b trên');
  assert.ok(L[1].op > 0.05 && L[1].op < 0.95, 'Merge: b hiện dần (' + L[1].op + ')'); assert.equal(L[1].blend, 'screen', 'Merge: b trộn screen');
  assert.ok(L[0].op > 0.05 && L[0].op < 0.95, 'Merge: a mờ dần (' + L[0].op + ')');
  assert.ok(Math.abs(L[0].op + L[1].op - 1) < 0.2, 'Merge: tổng độ đục ≈ 1 (a ' + L[0].op + ' + b ' + L[1].op + ')');
  assert.equal(await bases(), 1, 'Merge: có nền đen phía dưới');
  assert.equal(await page.evaluate(() => document.getElementById('mixbox').firstElementChild.className), 'mx-base', 'nền đen nằm dưới cùng');
  await wait(800);
  L = await layers(); assert.deepEqual(L.map(l => [l.id, l.op, l.blend]), [['b', 1, 'normal']], 'Merge xong: chỉ còn b, hiện hẳn, kiểu trộn bình thường');
  assert.equal(await bases(), 0, 'Merge xong: gỡ nền đen');
  // Merge từ Karaoke (không có clip cũ): chạy như Fade, không dựng nền đen
  await emit('mixer', { type: 'toK', trans: { type: 'cut', ms: 0 } });
  await emitTake('a', 'red', { type: 'merge', ms: 800 }); await wait(350);
  L = await layers(); assert.equal(L.length, 1); assert.ok(L[0].op > 0.05 && L[0].op < 0.95, 'Merge từ Karaoke: hiện dần (' + L[0].op + ')'); assert.equal(L[0].blend, 'normal', 'không có clip cũ: không trộn screen'); assert.equal(await bases(), 0);
  await wait(700);

  // B) Wipe 4 hướng: lớp mới lộ dần đúng hướng; bên dưới lớp cũ vẫn nguyên (opacity 1)
  // [top,right,bottom,left] của phần bị che: bắt đầu che hết một phía → 0
  const dirs = { left: 3, right: 1, up: 0, down: 2 };   // chỉ số cạnh đang co lại về 0 (left: cạnh trái co; right: cạnh phải co; up: cạnh trên; down: cạnh dưới)
  let cur = 'a';
  for (const [dir, edge] of Object.entries(dirs)) {
    const nextId = cur === 'a' ? 'b' : 'a', color = nextId === 'a' ? 'red' : 'green';
    await emitTake(nextId, color, { type: 'wipe', ms: 1000, dir }); await wait(450);
    L = await layers();
    assert.deepEqual(L.map(l => l.id), [cur, nextId], `Wipe ${dir}: lớp cũ dưới, mới trên`);
    assert.equal(L[1].op, 1, `Wipe ${dir}: lớp mới đục hẳn (chỉ clip-path đổi)`); assert.equal(L[0].op, 1, `Wipe ${dir}: lớp cũ nguyên vẹn`);
    const ins = inset(L[1].clip); assert.ok(ins, `Wipe ${dir}: có clip-path (${L[1].clip})`);
    assert.ok(ins[edge] > 5 && ins[edge] < 95, `Wipe ${dir}: cạnh ${edge} đang co giữa chừng (${ins})`);
    ins.forEach((v, i) => { if (i !== edge) assert.ok(Math.abs(v) < 0.5, `Wipe ${dir}: cạnh ${i} giữ 0 (${ins})`); });
    await wait(800);
    L = await layers(); assert.deepEqual(L.map(l => [l.id, l.op, l.clip === 'none' || /^inset\(0(px)?( 0(px)?){0,3}\)$/.test(l.clip)]), [[nextId, 1, true]], `Wipe ${dir} xong: còn 1 lớp, hiện hẳn, clip-path sạch (${L.map(l => l.clip)})`);
    cur = nextId;
  }
  // Wipe thiếu hướng/hướng lạ -> left
  const nid = cur === 'a' ? 'b' : 'a'; await emitTake(nid, nid === 'a' ? 'red' : 'green', { type: 'wipe', ms: 900, dir: 'xoay' }); await wait(400);
  L = await layers(); { const ins = inset(L[1].clip); assert.ok(ins && ins[3] > 5 && ins[3] < 95, 'hướng lạ: quét như left (' + L[1].clip + ')'); }
  await wait(800); cur = nid;

  // C) Wipe về Karaoke: clip đang chiếu bị quét đi theo hướng (cạnh phải co khi left), rồi dọn
  await emit('mixer', { type: 'toK', trans: { type: 'wipe', ms: 1000, dir: 'left' } }); await wait(450);
  L = await layers(); assert.equal(L.length, 1, 'toK Wipe: lớp clip còn trong lúc quét');
  { const ins = inset(L[0].clip); assert.ok(ins && ins[1] > 5 && ins[1] < 95, 'toK Wipe left: cạnh phải co giữa chừng (' + L[0].clip + ')'); assert.equal(L[0].op, 1, 'toK Wipe: không mờ'); }
  await wait(800); assert.deepEqual(await layers(), [], 'toK Wipe xong: sạch');

  // D) tiếng clip nhích cùng hình khi Merge/Wipe
  const webm = await page.evaluate(() => window.__mkWebm());
  const vclip = (id, audio) => ({ id, name: id, kind: 'video', path: 'x', loop: true, audio, url: webm });
  await emit('player', { type: 'volume', v: 100 });
  for (const trans of [{ type: 'merge', ms: 1000 }, { type: 'wipe', ms: 1000, dir: 'up' }]) {
    await emit('mixer', { type: 'cut', clip: vclip('v1', true) }); await wait(500);
    await emit('mixer', { type: 'take', clip: vclip('v2', true), trans }); await wait(450);
    const vols = await page.evaluate(() => [...document.querySelectorAll('#mixbox .mx-layer')].map(l => ({ id: l.dataset.clip, v: Math.round(l.querySelector('video').volume * 100) / 100 })));
    assert.equal(vols.length, 2, trans.type + ': 2 lớp'); assert.ok(vols[0].v > 0.1 && vols[0].v < 0.95, trans.type + ': tiếng clip cũ đang giảm (' + vols[0].v + ')'); assert.ok(vols[1].v > 0.05 && vols[1].v < 0.9, trans.type + ': tiếng clip mới đang tăng (' + vols[1].v + ')');
    await wait(900);
    assert.equal(await page.evaluate(() => Math.round(document.querySelector('#mixbox video').volume * 100)), 100, trans.type + ' xong: 100%');
    await emit('mixer', { type: 'toK', trans: { type: 'cut', ms: 0 } });
  }

  // E) T-bar: kéo tay. Nền: đang Karaoke, clip a lên dần theo p (kiểu fade), tạm dừng ở đâu giữ nguyên ở đó (không chạy theo đồng hồ)
  const tb = async (p, id = 'a', color = 'red', trans = { type: 'fade', ms: 800 }) => emit('mixer', { type: 'tbar', p, clip: await img(id, color), trans });
  await tb(0.3); await wait(300);
  L = await layers(); assert.equal(L.length, 1); assert.ok(Math.abs(L[0].op - 0.3) < 0.03, 'T-bar 30%: opacity ≈ 0,3 (' + L[0].op + ')');
  await wait(700); L = await layers(); assert.ok(Math.abs(L[0].op - 0.3) < 0.03, 'T-bar đứng yên khi không kéo (' + L[0].op + ')');
  assert.equal(await page.evaluate(() => led.mixer().tbarActive()), true); assert.equal(await page.evaluate(() => led.mixer().current()), null, 'chưa lên sóng');
  await tb(0.75); L = await layers(); assert.ok(Math.abs(L[0].op - 0.75) < 0.03, 'T-bar 75% (' + L[0].op + ')');
  await tb(0.1); L = await layers(); assert.ok(Math.abs(L[0].op - 0.1) < 0.03, 'kéo ngược về 10% (' + L[0].op + ')');
  // huỷ (p = 0): lớp mới bị dọn, về Karaoke nguyên vẹn
  await tb(0); assert.deepEqual(await layers(), [], 'T-bar về 0: dọn sạch'); assert.equal(await page.evaluate(() => led.mixer().tbarActive()), false);
  // kéo hết cỡ (p = 1): lên sóng hẳn, sạch kiểu dáng
  await tb(0.5); await wait(150); await tb(1); L = await layers();
  assert.deepEqual(L.map(l => [l.id, l.op, l.blend]), [['a', 1, 'normal']], 'T-bar 100%: a lên sóng hẳn'); assert.equal(await page.evaluate(() => led.mixer().current()), 'a'); assert.equal(await page.evaluate(() => led.mixer().tbarActive()), false);

  // F) T-bar clip→clip: Merge (screen + nền đen), tổng độ đục giữ ≈ 1; rồi Wipe theo hướng
  await tb(0.5, 'b', 'green', { type: 'merge', ms: 800 }); await wait(150);
  L = await layers(); assert.deepEqual(L.map(l => l.id), ['a', 'b']); assert.equal(L[1].blend, 'screen');
  assert.ok(Math.abs(L[1].op - 0.5) < 0.03 && Math.abs(L[0].op - 0.5) < 0.03, 'T-bar Merge 50%: a ' + L[0].op + ' / b ' + L[1].op); assert.equal(await bases(), 1);
  await tb(0, 'b', 'green', { type: 'merge', ms: 800 }); L = await layers();
  assert.deepEqual(L.map(l => [l.id, l.op, l.blend]), [['a', 1, 'normal']], 'huỷ Merge: a nguyên vẹn (opacity 1, kiểu trộn bình thường)'); assert.equal(await bases(), 0, 'huỷ: gỡ nền đen');
  await tb(0.5, 'b', 'green', { type: 'wipe', ms: 800, dir: 'right' }); await wait(150);
  L = await layers(); assert.deepEqual(L.map(l => l.id), ['a', 'b']); { const ins = inset(L[1].clip); assert.ok(ins && ins[1] > 40 && ins[1] < 60, 'T-bar Wipe right 50%: cạnh phải ≈ 50% (' + L[1].clip + ')'); assert.equal(L[1].op, 1); }
  await tb(1, 'b', 'green', { type: 'wipe', ms: 800, dir: 'right' }); L = await layers();
  assert.deepEqual(L.map(l => [l.id, l.op]), [['b', 1]], 'T-bar Wipe 100%: b lên sóng, a đã dọn'); assert.ok(L[0].clip === 'none' || /^inset\(0(px)?( 0(px)?){0,3}\)$/.test(L[0].clip), 'clip-path sạch (' + L[0].clip + ')');

  // G) T-bar đang dở rồi có lệnh khác: lệnh khác thắng, T-bar bị huỷ sạch, không có lớp ma
  await tb(0.4, 'a', 'red'); assert.equal((await layers()).length, 2);
  await emit('mixer', { type: 'cut', clip: await img('c', 'blue') }); await wait(150);
  assert.deepEqual((await layers()).map(l => [l.id, l.op]), [['c', 1]], 'cut giữa chừng T-bar: chỉ còn c'); assert.equal(await page.evaluate(() => led.mixer().tbarActive()), false);
  await tb(0.4, 'a', 'red'); await emit('mixer', { type: 'toK', trans: { type: 'cut', ms: 0 } }); assert.deepEqual(await layers(), [], 'toK giữa chừng T-bar: sạch'); assert.equal(await page.evaluate(() => led.mixer().tbarActive()), false);
  // kéo từ Karaoke rồi toK (huỷ): sạch
  await tb(0.4, 'a', 'red'); await wait(100); await emit('mixer', { type: 'toK', trans: { type: 'cut', ms: 0 } }); assert.deepEqual(await layers(), [], 'toK huỷ T-bar kéo từ Karaoke');
  // sync giữa chừng: dựng lại cảnh đang chiếu, bỏ T-bar
  await tb(0.4, 'a', 'red'); await emit('mixer', { type: 'sync', state: { v: 1, onAir: 'K', program: { clipId: null, startedAt: 0 }, preview: { clipId: null }, trans: { type: 'fade', ms: 800 }, ftb: false }, clip: null, previewClip: null }); assert.deepEqual(await layers(), [], 'sync: bỏ T-bar');

  // H) kéo dồn dập (30 lần/giây trong 1 giây): chỉ một lớp mới, không phình; kéo tới 1 lên sóng
  await emit('mixer', { type: 'cut', clip: await img('a', 'red') }); await wait(200);
  const bimg = await img('b', 'green'); let maxLayers = 0;
  for (let i = 1; i <= 30; i++) { await emit('mixer', { type: 'tbar', p: i / 30, clip: bimg, trans: { type: 'wipe', ms: 800, dir: 'left' } }); maxLayers = Math.max(maxLayers, (await layers()).length); await wait(20); }
  assert.ok(maxLayers <= 2, 'kéo dồn dập: tối đa 2 lớp (' + maxLayers + ')'); assert.deepEqual((await layers()).map(l => l.id), ['b'], 'kéo hết cỡ: b lên sóng'); assert.equal(await page.evaluate(() => led.mixer().current()), 'b');
  // T-bar tới đúng clip đang chiếu: không làm gì
  await tb(0.5, 'b', 'green'); assert.deepEqual((await layers()).map(l => l.id), ['b'], 'cùng clip đang chiếu: không dựng lớp'); assert.equal(await page.evaluate(() => led.mixer().tbarActive()), false);
  // clip hỏng giữa chừng kéo: dọn, không treo
  await emit('mixer', { type: 'cut', clip: await img('a', 'red') }); await wait(200);
  await emit('mixer', { type: 'tbar', p: 0.5, clip: { id: 'bad', name: 'bad', kind: 'image', path: 'x', loop: true, audio: false, url: 'http://127.0.0.1:1/khong-co.png' }, trans: { type: 'fade', ms: 800 } }); await wait(500);
  assert.deepEqual((await layers()).map(l => [l.id, l.op]), [['a', 1]], 'clip hỏng: dọn lớp hỏng, hình cũ giữ nguyên'); assert.equal(await page.evaluate(() => led.mixer().tbarActive()), false);

  // I) tầng lớp: #mixbox (z3) dưới #ftb (z4) dưới #fx (z5) như trước; cửa sổ preview (nhỏ) không nhận T-bar
  assert.deepEqual(await page.evaluate(() => ['mixbox', 'ftb', 'fx'].map(i => getComputedStyle(document.getElementById(i)).zIndex)), ['3', '4', '5']);
  const pv = await page.evaluate(() => { const box = document.createElement('div'); box.style.cssText = 'position:fixed;left:0;top:0;width:160px;height:90px'; document.body.appendChild(box); const m = window.createMixer(box, { role: 'preview' }); m.apply({ type: 'tbar', p: 0.5, clip: { id: 'p', kind: 'image', url: window.__img.red }, trans: { type: 'fade', ms: 800 } }); return box.querySelectorAll('.mx-layer').length; });
  assert.equal(pv, 0, 'Preview bỏ qua T-bar');

  assert.deepEqual(errors, [], 'không lỗi JS: ' + errors.join(' | '));
  await browser.close();
  console.log('13.7 hình (Merge chồng sáng + nền đen, Wipe 4 hướng + hướng lạ, Wipe về Karaoke, tiếng theo hình, T-bar: kéo/huỷ/lên sóng, Merge/Wipe theo p, lệnh khác huỷ T-bar, kéo dồn, cùng clip, clip hỏng): đạt');
})().catch(e => { console.error('13.7 THẤT BẠI:', e.message); process.exit(1); });
