'use strict';
// U6.2 — cửa sổ TV (tv.html) vẽ MAPPING từng lớp trong Chromium: hộp đúng vị trí/kích thước (co theo canvas LED), xoay 90° đổi khung bao, 4 góc kéo bằng matrix3d,
// cắt/bo bằng clip-path, viền, vùng nguồn (object-view-box) đổi hình thật, điểm ảnh thật (chụp màn hình): trong hộp = đỏ, ngoài hộp = đen;
// lớp không có map vẫn lấp đầy như cũ; bỏ map -> về lớp thường; map hỏng -> lớp thường; đổi canvas LED -> hộp đặt lại; 4 lớp có map vẫn ≥ 25 khung/giây; không lỗi JS.
const { chromium } = require('playwright');
const path = require('path'), assert = require('assert'), zlib = require('zlib');

function decodePng(buf) {   // đủ cho ảnh chụp 8-bit RGB/RGBA không xen kẽ
  let o = 8, w = 0, h = 0, ct = 0; const idat = [];
  while (o < buf.length) { const len = buf.readUInt32BE(o), t = buf.toString('ascii', o + 4, o + 8), d = buf.slice(o + 8, o + 8 + len); if (t === 'IHDR') { w = d.readUInt32BE(0); h = d.readUInt32BE(4); ct = d[9]; } else if (t === 'IDAT') idat.push(d); o += 12 + len; }
  const bpp = ct === 6 ? 4 : 3, raw = zlib.inflateSync(Buffer.concat(idat)), stride = w * bpp, px = Buffer.alloc(h * stride);
  for (let y = 0; y < h; y++) {
    const f = raw[y * (stride + 1)], row = raw.slice(y * (stride + 1) + 1, (y + 1) * (stride + 1));
    for (let x = 0; x < stride; x++) {
      const a = x >= bpp ? px[y * stride + x - bpp] : 0, b = y ? px[(y - 1) * stride + x] : 0, c = x >= bpp && y ? px[(y - 1) * stride + x - bpp] : 0;
      let v = row[x];
      if (f === 1) v += a; else if (f === 2) v += b; else if (f === 3) v += (a + b) >> 1; else if (f === 4) { const p = a + b - c, pa = Math.abs(p - a), pb = Math.abs(p - b), pc = Math.abs(p - c); v += pa <= pb && pa <= pc ? a : pb <= pc ? b : c; }
      px[y * stride + x] = v & 255;
    }
  }
  return { w, h, at: (x, y) => { const i = y * stride + x * bpp; return [px[i], px[i + 1], px[i + 2]]; } };
}

(async () => {
  const browser = await chromium.launch(), errors = [];
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  page.on('pageerror', e => errors.push(String(e)));
  await page.addInitScript(() => {
    const h = {}; window.__emit = (c, d) => (h[c] || []).forEach(f => f(d));
    window.ytp = { on: (c, f) => { (h[c] = h[c] || []).push(f); }, send: () => {}, call: async () => null };
    window.__mk = (colors) => new Promise(res => {   // video dải đứng (1 màu = toàn đỏ; nhiều màu = dải đều nhau)
      const cv = document.createElement('canvas'); cv.width = 192; cv.height = 108; const x = cv.getContext('2d');
      const rec = new MediaRecorder(cv.captureStream(15), { mimeType: 'video/webm' }), parts = [];
      rec.ondataavailable = e => parts.push(e.data); rec.onstop = () => res(URL.createObjectURL(new Blob(parts, { type: 'video/webm' })));
      rec.start(); let n = 0;
      const t = setInterval(() => { const w = 192 / colors.length; colors.forEach((c, i) => { x.fillStyle = c; x.fillRect(i * w, 0, w + 1, 108); }); x.fillStyle = '#fff'; x.fillRect(0, 0, 2 + (n % 4), 2); if (++n > 40) { clearInterval(t); rec.stop(); } }, 50);
    });
  });
  await page.goto('file://' + path.join(__dirname, '..', 'renderer', 'tv.html'));
  await page.waitForTimeout(250);
  const emit = (ch, d) => page.evaluate(([c, x]) => window.__emit(c, x), [ch, d]);
  const red = await page.evaluate(() => window.__mk(['#ff0000']));
  const bands = await page.evaluate(() => window.__mk(['#ff0000', '#00ff00', '#0000ff', '#ffff00']));
  const V = (id, url) => ({ id, name: id, kind: 'video', path: 'x', loop: true, audio: false, url });
  const row = (id, index, o) => Object.assign({ id, index, state: 'play', clip: V('v-' + id, red), opacity: 1, blend: 'normal', zoneId: '' }, o || {});
  const plan = layers => ({ active: true, maxVideos: 6, layers, skipped: [], playing: 0 });
  const rect = id => page.evaluate(l => { const w = document.querySelector('#kmixbox .kx-layer[data-layer="' + l + '"]'); if (!w) return null; const r = w.getBoundingClientRect(), b = document.getElementById('kmixbox').getBoundingClientRect(); return { x: r.x - b.x, y: r.y - b.y, w: r.width, h: r.height }; }, id);
  const sty = id => page.evaluate(l => { const w = document.querySelector('#kmixbox .kx-layer[data-layer="' + l + '"]'); return w ? { clip: w.style.clipPath, tr: w.style.transform, cls: w.className, ovb: w.style.getPropertyValue('--kx-ovb'), bd: !!w.querySelector('.kx-bd'), w: w.style.width, inset: w.style.inset } : null; }, id);
  const near = (a, b, e, m) => assert.ok(Math.abs(a - b) <= e, (m || '') + ' ' + a + ' != ' + b);
  const until = async (fn, ms) => { const t0 = Date.now(); for (;;) { const v = await fn(); if (v) return v; if (Date.now() - t0 > (ms || 6000)) return false; await page.waitForTimeout(100); } };
  const shot = async () => decodePng(await page.screenshot({ type: 'png' }));
  const isRed = p => p[0] > 150 && p[1] < 90 && p[2] < 90, isBlack = p => p[0] < 40 && p[1] < 40 && p[2] < 40;

  // 1) lớp không có map: lấp đầy khung như cũ (R2)
  await emit('kmix-render', plan([row('A', 0)]));
  await until(async () => (await shot()).at(640, 360).some(v => v > 100), 8000);
  let r = await rect('A'); assert.deepEqual([r.x, r.y, r.w, r.h], [0, 0, 1280, 720], 'không map: ô lớp phủ kín khung'); let s = await sty('A'); assert.equal(s.tr, ''); assert.equal(s.clip, '');

  // 2) có map, canvas Tự động (1 px map = 1 px khung): hộp 400×200 ở (100,50) — trong hộp đỏ, ngoài hộp đen
  await emit('kmix-render', plan([row('A', 0, { map: { x: 100, y: 50, w: 400, h: 200 } })]));
  await until(async () => { const i = await shot(); return isRed(i.at(300, 150)); }, 8000);
  r = await rect('A'); near(r.x, 100, 1, 'x'); near(r.y, 50, 1, 'y'); near(r.w, 400, 1, 'w'); near(r.h, 200, 1, 'h');
  let img = await shot();
  assert.ok(isRed(img.at(300, 150)), 'trong hộp = đỏ'); assert.ok(isBlack(img.at(50, 50)) && isBlack(img.at(700, 400)) && isBlack(img.at(300, 300)), 'ngoài hộp = đen (không lộ lớp khác)');
  assert.ok(isRed(img.at(105, 55)) && isRed(img.at(495, 245)), 'sát mép trong hộp vẫn đỏ'); assert.ok(isBlack(img.at(95, 150)) && isBlack(img.at(505, 150)), 'ngay sát ngoài mép là đen');
  assert.equal((await page.evaluate(() => window.createMixer.videoCount())), 1);
  assert.equal((await page.evaluate(() => document.querySelectorAll('#kmixbox video').length)), 1, 'vẫn 1 video');

  // 3) canvas LED tuỳ chỉnh: cửa sổ vẽ ĐÚNG W×H điểm ảnh (khung #kmixbox thành 1920×1080) nên 1 px map = 1 px canvas; đổi canvas 4K thì hộp vẫn đúng px (không co theo cửa sổ thử 1280×720)
  await emit('led-output', { effective: { canvas: { mode: 'custom', w: 1920, h: 1080 }, zones: [] } });
  await emit('kmix-render', plan([row('A', 0, { map: { x: 300, y: 150, w: 600, h: 300 } })]));
  await page.waitForTimeout(300);
  let bx = await page.evaluate(() => { const b = document.getElementById('kmixbox'); return [b.clientWidth, b.clientHeight]; }); assert.deepEqual(bx, [1920, 1080], 'khung = đúng canvas');
  r = await rect('A'); near(r.x, 300, 1.5); near(r.y, 150, 1.5); near(r.w, 600, 1.5); near(r.h, 300, 1.5);
  await emit('led-output', { effective: { canvas: { mode: 'custom', w: 3840, h: 2160 }, zones: [] } }); await page.waitForTimeout(300);
  r = await rect('A'); near(r.x, 300, 1.5); near(r.w, 600, 1.5, 'canvas 4K: hộp vẫn 600 px');
  await emit('led-output', { effective: { canvas: { mode: 'auto' }, zones: [] } }); await page.waitForTimeout(200);
  bx = await page.evaluate(() => { const b = document.getElementById('kmixbox'); return [b.clientWidth, b.clientHeight]; }); assert.deepEqual(bx, [1280, 720], 'canvas Tự động: khung theo cửa sổ');

  // 4) xoay 90°: khung bao của hộp 400×200 quay quanh tâm (300,150): thành 200×400 tại (200,50)
  await emit('kmix-render', plan([row('A', 0, { map: { x: 100, y: 50, w: 400, h: 200, rot: 90 } })])); await page.waitForTimeout(300);
  r = await rect('A'); near(r.x, 200, 1.5); near(r.y, -50, 1.5); near(r.w, 200, 1.5); near(r.h, 400, 1.5, 'xoay 90° đổi khung bao');
  img = await shot(); assert.ok(isRed(img.at(300, 100)), 'sau xoay: điểm trong vùng mới (cột đứng) đỏ'); assert.ok(isBlack(img.at(120, 150)), 'điểm thuộc hộp cũ mà ngoài hộp mới = đen');

  // 5) 4 góc (corner pin): kéo góc TR xuống 100 px -> khung bao x:100..500, y:50..250 (BR & BL giữ nguyên); điểm gần góc TR bị cắt thành đen
  await emit('kmix-render', plan([row('A', 0, { map: { x: 100, y: 50, w: 400, h: 200, corners: [0, 0, 400, 100, 400, 200, 0, 200] } })])); await page.waitForTimeout(300);
  s = await sty('A'); assert.ok(/matrix3d/.test(s.tr), 'có matrix3d'); r = await rect('A');
  near(r.x, 100, 1.5); near(r.w, 400, 1.5); near(r.y, 50, 1.5, 'khung bao bắt đầu ở góc TL (y=50)'); near(r.h, 200, 1.5, 'tới đáy y=250'); 
  img = await shot(); assert.ok(isRed(img.at(120, 200)), 'trong tứ giác = đỏ'); assert.ok(isBlack(img.at(480, 80)), 'phần trên-phải đã bị kéo xuống = đen');

  // 6) cắt mép + bo góc + viền
  await emit('kmix-render', plan([row('A', 0, { map: { x: 100, y: 50, w: 400, h: 200, crop: { l: 0.25, t: 0, r: 0, b: 0 }, radius: 40, border: { w: 6, color: '#00ff00' } } })])); await page.waitForTimeout(300);
  s = await sty('A'); assert.equal(s.clip, 'inset(0% 0% 0% 25% round 40px)'); assert.ok(s.bd, 'có lớp viền'); img = await shot();
  assert.ok(isBlack(img.at(130, 150)), 'phần bị cắt (25% trái) = đen'); assert.ok(isRed(img.at(300, 150)), 'phần còn lại = đỏ');
  assert.ok(isBlack(img.at(201, 51)), 'góc trên-trái của phần còn lại đã bo -> đen'); // (200,50) là góc khung cắt; bo 40 px nên điểm sát góc bị bỏ
  assert.ok(img.at(350, 52)[1] > 150 && img.at(350, 52)[0] < 90, 'cạnh trên có viền lục 6 px');

  // 7) vùng nguồn (input): video 4 dải đỏ|lục|lam|vàng; input x 0.25..0.5 => hộp chỉ hiện dải lục
  await emit('kmix-render', plan([row('A', 0, { clip: V('vb', bands), map: { x: 100, y: 50, w: 400, h: 200 } })]));
  await until(async () => { const i = await shot(); const p = i.at(300, 150); return p[1] > 150; }, 8000);
  img = await shot(); const col = p => p[0] > 150 && p[1] < 100 && p[2] < 100 ? 'R' : p[1] > 150 && p[0] < 100 && p[2] < 100 ? 'G' : p[2] > 150 && p[0] < 100 && p[1] < 100 ? 'B' : p[0] > 150 && p[1] > 150 && p[2] < 100 ? 'Y' : 'other(' + p + ')';
  assert.deepEqual([col(img.at(130, 150)), col(img.at(250, 150)), col(img.at(350, 150)), col(img.at(470, 150))], ['R', 'G', 'B', 'Y'], 'chưa có input: đủ 4 dải trong hộp');
  await emit('kmix-render', plan([row('A', 0, { clip: V('vb', bands), map: { x: 100, y: 50, w: 400, h: 200, input: { x: 0.25, y: 0, w: 0.25, h: 1 } } })])); await page.waitForTimeout(500);
  s = await sty('A'); assert.equal(s.ovb, 'inset(0% 50% 0% 25%)'); assert.ok(s.cls.includes('kx-in'));
  img = await shot(); assert.deepEqual([col(img.at(130, 150)), col(img.at(300, 150)), col(img.at(470, 150))], ['G', 'G', 'G'], 'input: cả hộp chỉ còn dải lục của video nguồn');

  // 8) bỏ map -> về lớp thường (phủ kín, không còn kiểu); map hỏng -> lớp thường (R4)
  await emit('kmix-render', plan([row('A', 0)])); await page.waitForTimeout(300);
  s = await sty('A'); assert.deepEqual([s.tr, s.clip, s.ovb, s.bd, s.w], ['', '', '', false, ''], 'gỡ map: sạch kiểu'); r = await rect('A'); assert.deepEqual([r.x, r.y, r.w, r.h], [0, 0, 1280, 720]);
  for (const bad of [{ x: 'a' }, 'zzz', 5, { x: 0, y: 0, w: 100, h: 100, corners: [0, 0, 100, 0, 0, 100, 100, 100] }]) {
    await emit('kmix-render', plan([row('A', 0, { map: bad })])); await page.waitForTimeout(150);
    r = await rect('A'); const okPlain = bad && bad.corners ? true : (r.w === 1280 && r.h === 720); assert.ok(okPlain, 'map hỏng -> lớp thường: ' + JSON.stringify(bad));
  }
  // corners lõm bị normMap bỏ nhưng x,y,w,h còn -> hộp 100×100 không méo
  r = await rect('A'); near(r.w, 100, 1.5);

  // 9) lớp ghi vùng LED + map: map thắng (bỏ vùng); lớp khác trong cùng kế hoạch không bị ảnh hưởng
  await emit('led-output', { effective: { canvas: { mode: 'custom', w: 1280, h: 720 }, zones: [{ id: 'z1', x: 0, y: 0, w: 640, h: 720 }] } });
  await emit('kmix-render', plan([row('A', 0, { zoneId: 'z1', clip: Object.assign(V('v-z', red), { zoneId: 'z1' }), map: { x: 700, y: 100, w: 200, h: 200 } }), row('B', 1, { zoneId: 'z1', clip: Object.assign(V('v-w', red), { zoneId: 'z1' }) })]));
  await page.waitForTimeout(500);
  r = await rect('A'); near(r.x, 700, 1.5); near(r.w, 200, 1.5, 'map thắng vùng LED'); r = await rect('B'); near(r.w, 1280, 1.5, 'lớp B (vùng) vẫn là ô phủ kín (clip bên trong đặt theo vùng)');
  const inner = await page.evaluate(() => { const l = document.querySelector('#kmixbox .kx-layer[data-layer="B"] .mx-layer'); return l ? l.getBoundingClientRect().width : null; });
  assert.ok(inner && inner < 700, 'lớp B không map: clip vẫn nằm trong vùng LED (nửa trái)'); 
  await emit('led-output', { effective: { canvas: { mode: 'auto' }, zones: [] } });

  // 10) hiệu năng: 4 lớp video, mỗi lớp có map xoay + 4 góc, vẫn ≥ 25 khung/giây (đếm requestAnimationFrame 2 giây)
  const m4 = i => ({ x: 20 + i * 300, y: 80, w: 280, h: 240, rot: 8 * (i % 2 ? 1 : -1), corners: [0, 0, 280, 14, 280, 240, 0, 226], radius: 12, border: { w: 3, color: '#ffffff' } });
  await emit('kmix-render', plan([0, 1, 2, 3].map(i => row('P' + i, i, { clip: V('vp' + i, bands), map: m4(i) }))));
  await page.waitForTimeout(1200);
  const fps = await page.evaluate(() => new Promise(res => { let n = 0; const t0 = performance.now(); const f = () => { n++; if (performance.now() - t0 < 2000) requestAnimationFrame(f); else res(n / ((performance.now() - t0) / 1000)); }; requestAnimationFrame(f); }));
  assert.ok(fps >= 25, '4 lớp có Mapping: ' + fps.toFixed(1) + ' khung/giây (cần ≥ 25)');
  console.log('  4 lớp Mapping: ' + fps.toFixed(1) + ' khung/giây');

  // 11) rời SMIX: dọn sạch
  await emit('kmix-render', { active: false, layers: [] }); await page.waitForTimeout(300);
  assert.equal(await page.evaluate(() => document.querySelectorAll('#kmixbox .kx-layer').length), 0); assert.equal(await page.evaluate(() => window.createMixer.videoCount()), 0);

  assert.deepEqual(errors, [], 'không lỗi JS trong trang');
  await browser.close();
  console.log('layermap-ui-test OK');
})().catch(e => { console.error(e); process.exit(1); });
