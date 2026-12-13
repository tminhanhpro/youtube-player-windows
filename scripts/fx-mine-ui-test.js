'use strict';
// U11.11b (Chromium thật) — LED FX «Của tôi»: ảnh/video nạp từ máy phủ lên Program.
// Phần A (cửa sổ TV): PNG nền trong suốt (thấy clip bên dưới) · GIF CHUYỂN ĐỘNG (nhiều khung khác nhau) · video WebM chạy thật, tắt tiếng, lặp, Tốc độ -> playbackRate ·
//   «Bỏ nền đen» = mix-blend-mode trên host (điểm ảnh đen thành màu clip bên dưới) · Blackout/Màn chờ/Test che + tạm dừng video · đổi sang mẫu hạt/tắt thì gỡ sạch.
// Phần B (bảng LED FX ở cửa sổ điều khiển, kho THẬT main/fxmine.js + lớp phủ THẬT main/fxov.js, lệnh giả đúng như main.js): chip «Của tôi» · nạp từ máy · kéo thả file Explorer ·
//   bấm ô phủ lên Program (lệnh nhận ĐỦ tham số dạng mảng) · Bỏ nền đen · đổi tên · xoá bấm 2 lần (đang phủ thì tự tắt) · file mất báo «Bị mất» và không phủ.
// File thử tự tạo trong thư mục tạm (PNG/GIF viết tay, WebM ghi bằng MediaRecorder của Chromium) — không cần ffmpeg.
const path = require('path'), fs = require('fs'), os = require('os'), http = require('http'), zlib = require('zlib'), assert = require('assert'), crypto = require('crypto');
const { chromium } = require('playwright');

// ---------------------------------------------------------------- file thử
const crcT = (() => { const t = []; for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
const crc32 = b => { let c = 0xffffffff; for (const x of b) c = crcT[(c ^ x) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
function pngChunk(type, data) { const len = Buffer.alloc(4); len.writeUInt32BE(data.length); const td = Buffer.concat([Buffer.from(type), data]), crc = Buffer.alloc(4); crc.writeUInt32BE(crc32(td)); return Buffer.concat([len, td, crc]); }
/** PNG RGBA 8×8: nửa trái TRONG SUỐT, nửa phải đỏ đặc. */
function makePng() {
  const W = 8, H = 8, raw = Buffer.alloc((W * 4 + 1) * H);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const o = y * (W * 4 + 1) + 1 + x * 4; if (x >= W / 2) { raw[o] = 255; raw[o + 3] = 255; } }
  const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(W, 0); ihdr.writeUInt32BE(H, 4); ihdr[8] = 8; ihdr[9] = 6;
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), pngChunk('IHDR', ihdr), pngChunk('IDAT', zlib.deflateSync(raw)), pngChunk('IEND', Buffer.alloc(0))]);
}
/** GIF 3 khung 8×8 (đỏ → xanh lá → xanh dương), mỗi khung 100 ms, lặp mãi. LZW: clear mỗi 2 điểm để độ rộng mã luôn 3 bit. */
function makeGif() {
  const W = 8, H = 8, pal = [[255, 0, 0], [0, 255, 0], [0, 0, 255], [0, 0, 0]], out = [];
  const w16 = n => [n & 255, n >> 8];
  out.push(...Buffer.from('GIF89a'), ...w16(W), ...w16(H), 0x81, 0, 0);
  for (const c of pal) out.push(...c);
  out.push(0x21, 0xff, 11, ...Buffer.from('NETSCAPE2.0'), 3, 1, 0, 0, 0);
  for (let f = 0; f < 3; f++) {
    out.push(0x21, 0xf9, 4, 0x04, 10, 0, 0, 0);
    out.push(0x2c, 0, 0, 0, 0, ...w16(W), ...w16(H), 0);
    let bits = 0, nb = 0; const bytes = [];
    const put = (code) => { bits |= code << nb; nb += 3; while (nb >= 8) { bytes.push(bits & 255); bits >>= 8; nb -= 8; } };
    for (let i = 0; i < W * H; i += 2) { put(4); put(f); put(f); }
    put(5); if (nb > 0) bytes.push(bits & 255);
    out.push(2);
    for (let i = 0; i < bytes.length; i += 255) { const part = bytes.slice(i, i + 255); out.push(part.length, ...part); }
    out.push(0);
  }
  out.push(0x3b); return Buffer.from(out);
}
/** WebM 3 giây: nền ĐEN, ô vuông trắng chạy ngang (ghi bằng MediaRecorder của Chromium). */
async function makeWebm(browser) {
  const p = await browser.newPage();
  try {
    const b64 = await p.evaluate(async () => {
      const cv = document.createElement('canvas'); cv.width = 160; cv.height = 90; const g = cv.getContext('2d');
      const rec = new MediaRecorder(cv.captureStream(15), { mimeType: 'video/webm;codecs=vp8' }), chunks = [];
      rec.ondataavailable = e => { if (e.data.size) chunks.push(e.data); };
      const done = new Promise(r => { rec.onstop = r; }); rec.start(200);
      const t0 = performance.now();
      await new Promise(res => { const tick = () => { const t = (performance.now() - t0) / 1000; g.fillStyle = '#000'; g.fillRect(0, 0, 160, 90); g.fillStyle = '#fff'; g.fillRect((t * 40) % 130, 30, 30, 30); if (t < 3) requestAnimationFrame(tick); else res(); }; tick(); });
      rec.stop(); await done;
      const buf = new Uint8Array(await new Blob(chunks, { type: 'video/webm' }).arrayBuffer()); let s = ''; for (let i = 0; i < buf.length; i += 8192) s += String.fromCharCode.apply(null, buf.subarray(i, i + 8192));
      return btoa(s);
    });
    return Buffer.from(b64, 'base64');
  } finally { await p.close(); }
}
/** Điểm ảnh (r,g,b) tại (x,y) của trang: chụp 1×1 rồi đọc PNG (không cần thư viện). */
async function pixel(page, x, y) {
  const png = await page.screenshot({ clip: { x, y, width: 1, height: 1 } });
  let pos = 8; const idat = []; let ct = 2;
  while (pos < png.length) { const len = png.readUInt32BE(pos), type = png.toString('ascii', pos + 4, pos + 8); if (type === 'IHDR') ct = png[pos + 8 + 9]; if (type === 'IDAT') idat.push(png.subarray(pos + 8, pos + 8 + len)); pos += 12 + len; }
  const raw = zlib.inflateSync(Buffer.concat(idat)); return [raw[1], raw[2], raw[3]];
}
const near = (a, b, tol) => a.every((v, i) => Math.abs(v - b[i]) <= (tol || 40));
const md5 = b => crypto.createHash('md5').update(b).digest('hex');

// ---------------------------------------------------------------- máy chủ file cục bộ (giống proxy.localFile: http://127.0.0.1)
function serve(dirOf) {
  const types = { '.png': 'image/png', '.gif': 'image/gif', '.webp': 'image/webp', '.webm': 'video/webm', '.mp4': 'video/mp4' };
  const srv = http.createServer((req, res) => {
    const f = path.join(dirOf(), path.basename(decodeURIComponent(req.url.split('?')[0])));
    let st; try { st = fs.statSync(f); } catch (e) { res.writeHead(404); res.end(); return; }
    const hd = { 'Content-Type': types[path.extname(f)] || 'application/octet-stream', 'Accept-Ranges': 'bytes', 'Access-Control-Allow-Origin': '*' };
    const m = /bytes=(\d*)-(\d*)/.exec(req.headers.range || '');
    if (m) { const a = m[1] ? +m[1] : 0, b = m[2] ? Math.min(+m[2], st.size - 1) : st.size - 1; res.writeHead(206, { ...hd, 'Content-Range': 'bytes ' + a + '-' + b + '/' + st.size, 'Content-Length': b - a + 1 }); fs.createReadStream(f, { start: a, end: b }).pipe(res); }
    else { res.writeHead(200, { ...hd, 'Content-Length': st.size }); fs.createReadStream(f).pipe(res); }
  });
  return new Promise(r => srv.listen(0, '127.0.0.1', () => r({ srv, base: 'http://127.0.0.1:' + srv.address().port + '/' })));
}

(async () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'fxmineui-')), src = path.join(tmp, 'src'), store = path.join(tmp, 'fxmine');
  fs.mkdirSync(src);
  const browser = await chromium.launch(), errors = [];
  const webm = await makeWebm(browser); assert.ok(webm.length > 1000, 'ghi được WebM thử (' + webm.length + ' byte)');
  fs.writeFileSync(path.join(src, 'logo.png'), makePng()); fs.writeFileSync(path.join(src, 'nhay.gif'), makeGif()); fs.writeFileSync(path.join(src, 'lua.webm'), webm);
  fs.writeFileSync(path.join(src, 'chu.txt'), 'x');
  const S = await serve(() => src), M = await serve(() => store);
  const wait = ms => new Promise(r => setTimeout(r, ms));

  // ================================================================ PHẦN A — cửa sổ TV
  {
    const page = await browser.newPage({ viewport: { width: 960, height: 540 } });
    page.on('pageerror', e => errors.push('TV: ' + e));
    await page.addInitScript(() => {
      const h = {}; window.__emit = (c, d) => (h[c] || []).forEach(f => f(d));
      window.ytp = { on: (c, f) => { (h[c] = h[c] || []).push(f); }, send: () => {}, call: async m => (m === 'fxovGet' ? { on: false } : null) };
    });
    await page.goto('file://' + path.join(__dirname, '..', 'renderer', 'tv.html')); await page.waitForTimeout(300);
    const emit = (ch, d) => page.evaluate(([c, x]) => window.__emit(c, x), [ch, d]);
    const box = () => page.evaluate(() => { const b = document.getElementById('fxovbox'); return { hidden: b.hidden, canvases: b.querySelectorAll('canvas').length, imgs: b.querySelectorAll('img.fxmine').length, videos: b.querySelectorAll('video.fxmine').length, blend: b.style.mixBlendMode }; });
    const mine = (type, file, blend, speed, n) => ({ on: true, fx: 'm0123456789ab', density: 1, speed: speed || 1, color: '#ffffff', mine: { url: S.base + file, type, blend: blend || '' }, n });
    await emit('state', { snap: { state: 'PLAYING' } });
    await emit('mixer', { type: 'cut', clip: { id: 'col:b', name: 'Màu', kind: 'color', path: '', loop: true, audio: false, url: '', color: { hex: '#0000ff' } } });
    await page.waitForTimeout(300);

    // 1) PNG nền trong suốt: nửa trái thấy clip xanh dương, nửa phải đỏ đặc; không có canvas
    await emit('fxov', mine('image', 'logo.png', '', 1, 1)); await page.waitForTimeout(500);
    assert.deepEqual(await box(), { hidden: false, canvases: 0, imgs: 1, videos: 0, blend: '' }, 'PNG: một <img>, không canvas');
    assert.ok(await page.evaluate(() => { const i = document.querySelector('#fxovbox img'); return i.complete && i.naturalWidth === 8; }), 'PNG tải được');
    assert.ok(near(await pixel(page, 300, 270), [0, 0, 255]), 'PNG: nơi trong suốt thấy clip bên dưới');
    assert.ok(near(await pixel(page, 700, 270), [255, 0, 0]), 'PNG: nơi đặc thấy màu đỏ của ảnh');

    // 2) GIF chuyển động: lấy mẫu liên tục, ≥ 3 khung khác nhau
    await emit('fxov', mine('image', 'nhay.gif', '', 1, 2)); await page.waitForTimeout(400);
    assert.equal((await box()).imgs, 1, 'đổi ảnh: vẫn chỉ 1 <img>');
    const gifSeen = new Set(); for (let k = 0; k < 14; k++) { gifSeen.add(md5(await page.screenshot({ clip: { x: 400, y: 200, width: 100, height: 100 } }))); await wait(70); }
    assert.ok(gifSeen.size >= 3, 'GIF CHUYỂN ĐỘNG: ' + gifSeen.size + ' khung khác nhau');

    // 3) video: chạy thật, tắt tiếng, lặp; nền đen khi chưa bỏ nền
    await emit('fxov', mine('video', 'lua.webm', '', 1, 3)); await page.waitForTimeout(900);
    const v1 = await page.evaluate(() => { const v = document.querySelector('#fxovbox video'); return { paused: v.paused, muted: v.muted, loop: v.loop, ready: v.readyState, t: v.currentTime, rate: v.playbackRate, fit: getComputedStyle(v).objectFit }; });
    assert.deepEqual([v1.paused, v1.muted, v1.loop, v1.ready >= 2, v1.rate, v1.fit], [false, true, true, true, 1, 'cover'], 'video: đang chạy, tắt tiếng, lặp, phủ kín (cover) ' + JSON.stringify(v1));
    await page.waitForTimeout(500); const t2 = await page.evaluate(() => document.querySelector('#fxovbox video').currentTime); assert.ok(t2 > v1.t, 'video tiến lên (' + v1.t + ' → ' + t2 + ')');
    assert.ok(near(await pixel(page, 3, 536), [0, 0, 0], 30), 'chưa «Bỏ nền đen»: nền video đen che clip');
    const vidSeen = new Set(); for (let k = 0; k < 6; k++) { vidSeen.add(md5(await page.screenshot({ clip: { x: 0, y: 150, width: 960, height: 240 } }))); await wait(350); }
    assert.ok(vidSeen.size >= 3, 'video CHUYỂN ĐỘNG: ' + vidSeen.size + ' khung khác nhau');

    // 4) «Bỏ nền đen»: mix-blend-mode trên host -> nền đen biến mất, thấy clip xanh dương
    await page.evaluate(() => { document.querySelector('#fxovbox video').dataset.tag = 'cu'; });
    await emit('fxov', mine('video', 'lua.webm', 'screen', 1, 4)); await page.waitForTimeout(900);
    const b4 = await box(); assert.equal(b4.blend, 'screen'); assert.equal(b4.videos, 1);
    assert.notEqual(await page.evaluate(() => document.querySelector('#fxovbox video').dataset.tag || ''), 'cu', 'đổi cách bỏ nền: dựng lại phần tử');
    assert.ok(near(await pixel(page, 3, 536), [0, 0, 255], 40), 'Bỏ nền đen: nền đen thành màu clip bên dưới');
    await emit('fxov', mine('video', 'lua.webm', 'lighten', 1, 5)); await page.waitForTimeout(600);
    assert.equal((await box()).blend, 'lighten'); assert.ok(near(await pixel(page, 3, 536), [0, 0, 255], 40), 'lighten cũng bỏ nền đen');

    // 5) Tốc độ -> playbackRate, đổi tại chỗ (không dựng lại)
    await page.evaluate(() => { document.querySelector('#fxovbox video').dataset.tag = 'giu'; });
    await emit('fxov', mine('video', 'lua.webm', 'lighten', 2, 6)); await page.waitForTimeout(300);
    assert.deepEqual(await page.evaluate(() => { const v = document.querySelector('#fxovbox video'); return [v.dataset.tag, v.playbackRate]; }), ['giu', 2], 'Tốc độ 2 -> playbackRate 2, cùng phần tử');
    await emit('fxov', mine('video', 'lua.webm', 'lighten', 3, 7)); await page.waitForTimeout(200);
    assert.equal(await page.evaluate(() => document.querySelector('#fxovbox video').playbackRate), 3);

    // 6) Blackout/Màn chờ/Test che + tạm dừng; bỏ che chạy tiếp
    for (const mode of ['BLACK', 'STANDBY', 'TEST']) {
      await emit('player', { type: 'screen', mode }); await page.waitForTimeout(150);
      assert.ok(await page.evaluate(() => document.getElementById('fxovbox').hidden && document.querySelector('#fxovbox video').paused), mode + ' che lớp phủ và tạm dừng video');
    }
    await emit('player', { type: 'screen', mode: 'LIVE' }); await page.waitForTimeout(500);
    assert.ok(await page.evaluate(() => !document.getElementById('fxovbox').hidden && !document.querySelector('#fxovbox video').paused), 'bỏ che: video chạy tiếp');

    // 7) sang mẫu hạt: gỡ video, trả mix-blend-mode; về «Của tôi»: gỡ canvas
    await emit('fxov', { on: true, fx: 'petals', density: 1, speed: 1, color: '#d3122f', n: 8 }); await page.waitForTimeout(400);
    assert.deepEqual(await box(), { hidden: false, canvases: 1, imgs: 0, videos: 0, blend: '' }, 'sang hạt: một canvas, không video, hết blend');
    await emit('fxov', mine('image', 'logo.png', '', 1, 9)); await page.waitForTimeout(300);
    assert.deepEqual(await box(), { hidden: false, canvases: 0, imgs: 1, videos: 0, blend: '' }, 'về ảnh: gỡ canvas hạt');
    await emit('fxov', mine('video', 'khong-co.webm', 'screen', 1, 10)); await page.waitForTimeout(400);
    await emit('fxov', { on: false }); await page.waitForTimeout(200);
    assert.deepEqual(await box(), { hidden: true, canvases: 0, imgs: 0, videos: 0, blend: '' }, 'tắt: gỡ sạch, hết blend');
    assert.equal(await page.evaluate(() => document.querySelectorAll('#mixbox .mx-layer').length), 1, 'clip bên dưới không bị đụng');
    await page.close();
  }

  // ================================================================ PHẦN B — bảng LED FX
  {
    const FXGEN = require('../renderer/fx-gen'), Mine = require('../main/fxmine'), { createFxOv } = require('../main/fxov');
    const lib = Mine.create(store), calls = [];
    const mime = p => ({ '.png': 'image/png', '.gif': 'image/gif', '.webm': 'video/webm' }[path.extname(p)] || 'application/octet-stream');
    const mineDef = id => { const it = /^m[0-9a-f]{12}$/.test(id) ? lib.list().find(i => i.id === id) : null; return it && !it.missing ? { overlay: true, color: '#ffffff', mine: { url: M.base + it.file, type: it.type, blend: it.blend } } : null; };   // y như main.js
    const mineList = () => lib.list().map(it => ({ id: it.id, name: it.name, group: 'Của tôi', color: '#ffffff', mine: true, type: it.type, blend: it.blend, missing: it.missing, ...(it.missing ? {} : { url: M.base + it.file }) }));
    let page; const emit = (c, d) => page.evaluate(([cc, x]) => window.__emit(cc, x), [c, d]).catch(() => {});
    const ov = createFxOv({ fxDef: id => FXGEN.get(id) || mineDef(id), mode: () => 'FULL', send: st => emit('fxov', st) });
    const after = (id, removed) => { const st = ov.get(); if (!st.on || st.fx !== id) return; if (removed) ov.off(); else ov.on(id, { density: st.density, speed: st.speed, color: st.color }); };
    page = await browser.newPage({ viewport: { width: 1920, height: 1080 } });
    page.on('pageerror', e => errors.push('Bảng: ' + (e.stack || e)));
    await page.exposeFunction('__main', async (m, a) => {
      calls.push([m, a]);
      switch (m) {
        case 'fxovList': return FXGEN.overlayList().concat(mineList());
        case 'fxovGet': return ov.get();
        case 'fxbdGet': case 'fxscGet': return { on: false };
        case 'fxovOn': return ov.on(a[0], a[1]);
        case 'fxovSet': return ov.set(a[0]);
        case 'fxovOff': return ov.off();
        case 'localDrop': return { added: 1 };
        case 'fxminePick': return { ok: true, ...lib.add([path.join(src, 'logo.png'), path.join(src, 'nhay.gif'), path.join(src, 'lua.webm'), path.join(src, 'chu.txt')]) };
        case 'fxmineAdd': return { ok: true, ...lib.add(a[0]) };
        case 'fxmineUpdate': { const ok = lib.update(a[0], a[1]); if (ok) after(a[0], false); return { ok }; }
        case 'fxmineRemove': { const ok = lib.remove(a[0]); if (ok) after(a[0], true); return { ok }; }
        default: return null;
      }
    });
    await page.addInitScript(() => {
      const handlers = {}; window.__emit = (ch, d) => (handlers[ch] || []).forEach(x => x(d));
      const own = ['fxovList', 'fxovGet', 'fxbdGet', 'fxscGet', 'fxovOn', 'fxovSet', 'fxovOff', 'fxminePick', 'fxmineAdd', 'fxmineUpdate', 'fxmineRemove', 'localDrop'];
      window.ytp = {
        on: (ch, cb) => { (handlers[ch] = handlers[ch] || []).push(cb); return () => {}; }, send: () => {}, pathFor: f => '/chon/' + f.name,
        call: async (mm, a) => {
          if (mm === 'initial') return { cats: [], favs: [], search: { version: 1, query: '', source: 'tv', results: [], hasMore: false, page: 0, loading: false, error: null } };
          if (mm === 'getMode') return 'FULL';
          if (mm === 'bannerInit') return { list: [], cur: null, colors: ['#ffffff'] };
          if (mm === 'sfxList' || mm === 'dlIds' || mm === 'decksList') return [];
          if (mm === 'deckLive') return { deckId: null, played: [], last: null, next: null };
          if (own.includes(mm)) return window.__main(mm, Array.isArray(a) ? a : []);
          return null;
        }
      };
    });
    await page.goto('file://' + path.join(__dirname, '..', 'renderer', 'dashboard.html')); await page.waitForTimeout(600);
    const last = n => calls.filter(c => c[0] === n).pop(), count = n => calls.filter(c => c[0] === n).length;
    const open = () => page.evaluate(() => { const p = document.getElementById('ledFxPanel'); if (p.hidden) document.getElementById('ledFxBtn').click(); });
    const chip = txt => page.locator('#ledFxPanel .ledfx-row button', { hasText: txt }).first();
    const cards = () => page.locator('#ledFxPanel .ledfx-card.mine');
    const now = () => page.locator('.ledfx-now').textContent();
    await open(); await page.waitForTimeout(400);

    // chip «Của tôi» rỗng
    assert.ok(/Của tôi \(0\)/.test(await page.locator('#ledFxPanel').textContent()), 'chip «Của tôi (0)»');
    assert.ok(await page.locator('.ledfx-minebar').isHidden(), 'chưa chọn nhóm «Của tôi»: thanh nạp ẩn');
    await chip('Của tôi').click(); await page.waitForTimeout(150);
    assert.ok(await page.locator('.ledfx-minebar').isVisible(), 'nhóm «Của tôi»: thanh nạp hiện');
    assert.ok(/Chưa có mẫu nào của bạn/.test(await page.locator('.ledfx-grid').textContent()), 'rỗng: có hướng dẫn');
    // các tab khác không có thanh nạp
    await page.locator('#ledFxPanel .ledfx-row button', { hasText: 'LED viền' }).click(); await page.waitForTimeout(100);
    assert.ok(await page.locator('.ledfx-minebar').isHidden(), 'tab LED viền không có «Của tôi»');
    await page.locator('#ledFxPanel .ledfx-row button', { hasText: 'LED Effect' }).click(); await chip('Của tôi').click();

    // nạp từ máy (3 hợp lệ, 1 sai đuôi)
    await page.locator('.ledfx-minebar button').click(); await page.waitForTimeout(700);
    assert.equal(await cards().count(), 3, '3 ô «Của tôi»');
    assert.ok(/Đã thêm 3 mẫu · bỏ qua 1: chu\.txt \(sai định dạng\)/.test(await now()) || /Đã thêm 3 mẫu/.test(await page.locator('.ledfx-minemsg').textContent()), 'báo kết quả nạp: ' + await page.locator('.ledfx-minemsg').textContent());
    assert.ok(/Của tôi \(3\)/.test(await page.locator('#ledFxPanel').textContent()));
    assert.equal(await page.locator('.ledfx-card.mine .ledfx-view img').count(), 2, 'ô ảnh: <img> chạy thật (PNG, GIF)');
    assert.equal(await page.locator('.ledfx-card.mine .ledfx-view video').count(), 1, 'ô video: <video> chạy thật');
    assert.equal(await page.locator('.ledfx-card.mine input[type=checkbox]').count(), 1, 'chỉ video có «Bỏ nền đen»');
    assert.ok(await page.evaluate(() => { const v = document.querySelector('.ledfx-card.mine video'); return v.muted && v.loop; }), 'ô video tắt tiếng, lặp');
    const names = await page.locator('.ledfx-card.mine .ledfx-name').allTextContents(); assert.deepEqual(names.sort(), ['lua', 'logo', 'nhay'].sort());

    // bấm ô GIF -> phủ lên Program (lệnh nhận đủ tham số dạng mảng)
    const idOf = n => lib.list().find(i => i.name === n).id;
    const gifId = idOf('nhay'), vidId = idOf('lua'), pngId = idOf('logo');
    await page.locator('.ledfx-card.mine', { hasText: 'nhay' }).click(); await page.waitForTimeout(500);
    const on1 = last('fxovOn'); assert.ok(on1 && on1[1][0] === gifId && on1[1][1] && typeof on1[1][1].speed === 'number', 'fxovOn nhận (id, tuỳ chọn): ' + JSON.stringify(on1));
    assert.ok(/Đang chạy: nhay/.test(await now()), 'dòng trạng thái: ' + await now());
    assert.equal(await page.locator('#fxovl img.fxmine').count(), 1, 'khung Program (#fxovl) thấy ảnh');
    assert.ok(await page.evaluate(() => document.querySelector('#ledFxPanel input[type=range]:nth-of-type(1)').disabled !== undefined), 'có thanh trượt');
    const dis = await page.evaluate(() => { const r = [...document.querySelectorAll('#ledFxPanel input[type=range]')]; const c = document.querySelector('#ledFxPanel input[type=color]'); return { density: r[0].disabled, speed: r[1].disabled, color: c.disabled }; });
    assert.deepEqual(dis, { density: true, speed: false, color: true }, 'ảnh/video: khoá Mật độ và Màu, còn Tốc độ');
    assert.ok(await page.locator('.ledfx-card.mine.on', { hasText: 'nhay' }).count() === 1, 'ô đang phủ được đánh dấu');

    // kéo ô vào khung Program
    await page.evaluate(id => { const dt = new DataTransfer(); dt.setData('application/x-ytp-ledfx', id); const p = document.getElementById('fxovl').parentElement; p.dispatchEvent(new DragEvent('dragover', { dataTransfer: dt, bubbles: true, cancelable: true })); p.dispatchEvent(new DragEvent('drop', { dataTransfer: dt, bubbles: true, cancelable: true })); }, pngId); await page.waitForTimeout(400);
    assert.equal(last('fxovOn')[1][0], pngId, 'kéo thả ô vào Program: phủ ảnh PNG'); assert.ok(/Đang chạy: logo/.test(await now()));

    // video + Bỏ nền đen -> blend trên khung Program
    await page.locator('.ledfx-card.mine', { hasText: 'lua' }).click(); await page.waitForTimeout(400);
    assert.equal(await page.locator('#fxovl video.fxmine').count(), 1); assert.equal(await page.evaluate(() => document.getElementById('fxovl').style.mixBlendMode), '', 'chưa bỏ nền: không blend');
    await page.locator('.ledfx-card.mine', { hasText: 'lua' }).locator('input[type=checkbox]').check(); await page.waitForTimeout(500);
    assert.deepEqual(last('fxmineUpdate')[1], [vidId, { blend: 'screen' }], 'Bỏ nền đen -> fxmineUpdate(id, {blend:"screen"})');
    assert.equal(lib.list().find(i => i.id === vidId).blend, 'screen');
    assert.equal(await page.evaluate(() => document.getElementById('fxovl').style.mixBlendMode), 'screen', 'đang phủ: khung Program đổi sang blend screen ngay');
    assert.ok(await page.locator('.ledfx-card.mine', { hasText: 'lua' }).locator('input[type=checkbox]').isChecked(), 'ô nhớ trạng thái đã tích');
    assert.ok(await page.locator('.ledfx-card.mine.on', { hasText: 'lua' }).count() === 1, 'ô vẫn được đánh dấu sau khi dựng lại');

    // đổi tên (Enter), Esc huỷ
    const lua = () => page.locator('.ledfx-card.mine', { hasText: /lua|Lửa/ });
    await page.locator('.ledfx-card.mine', { hasText: 'lua' }).locator('button', { hasText: '✎' }).click();
    await page.locator('.ledfx-rename').fill('Lửa cháy'); await page.keyboard.press('Escape'); await page.waitForTimeout(150);
    assert.equal(lib.list().find(i => i.id === vidId).name, 'lua', 'Esc: không đổi tên');
    await page.locator('.ledfx-card.mine', { hasText: 'lua' }).locator('button', { hasText: '✎' }).click();
    await page.locator('.ledfx-rename').fill('Lửa cháy'); await page.keyboard.press('Enter'); await page.waitForTimeout(500);
    assert.deepEqual(last('fxmineUpdate')[1], [vidId, { name: 'Lửa cháy' }]); assert.equal(lib.list().find(i => i.id === vidId).name, 'Lửa cháy');
    assert.ok(/Đang chạy: Lửa cháy/.test(await now()), 'tên mới hiện ở dòng trạng thái: ' + await now());
    assert.ok(await lua().count() === 1);

    // xoá phải bấm 2 lần; đang phủ thì tự tắt; file gốc còn nguyên
    const delBtn = () => page.locator('.ledfx-card.mine', { hasText: 'Lửa cháy' }).locator('button', { hasText: /✕|Xoá\?/ });
    const rm0 = count('fxmineRemove'); await delBtn().click(); await page.waitForTimeout(150);
    assert.equal(count('fxmineRemove'), rm0, 'bấm 1 lần chỉ hỏi lại'); assert.ok(/Xoá\?/.test(await delBtn().textContent()));
    await delBtn().click(); await page.waitForTimeout(500);
    assert.equal(count('fxmineRemove'), rm0 + 1); assert.equal(await cards().count(), 2); assert.equal(ov.get().on, false, 'đang phủ mẫu bị xoá -> lớp phủ tự tắt');
    assert.equal(await page.locator('#fxovl video.fxmine, #fxovl img.fxmine').count(), 0, 'khung Program gỡ sạch');
    assert.ok(/Chưa phủ hiệu ứng/.test(await now()));
    assert.ok(fs.existsSync(path.join(src, 'lua.webm')), 'file gốc còn nguyên');

    // file mất -> «Bị mất», bấm không phủ
    fs.unlinkSync(path.join(store, lib.list().find(i => i.id === pngId).file));
    await page.locator('#ledFxPanel button', { hasText: '✕' }).first().click().catch(() => {});   // đóng bảng
    await open(); await page.waitForTimeout(500); await chip('Của tôi').click(); await page.waitForTimeout(200);
    assert.ok(await page.locator('.ledfx-card.mine.missing', { hasText: 'Bị mất' }).count() === 1, 'ô báo «Bị mất»');
    assert.equal(await page.locator('.ledfx-card.mine.missing').getAttribute('draggable'), null, 'ô mất không kéo được');
    const on0 = count('fxovOn'); await page.locator('.ledfx-card.mine.missing').click(); await page.waitForTimeout(250);
    assert.equal(count('fxovOn'), on0, 'bấm ô mất: không gửi lệnh phủ'); assert.ok(/đã bị mất/.test(await now()));

    // kéo file từ Explorer thả vào lưới «Của tôi»: đường dẫn lấy qua pathFor, tối đa 20
    const add0 = count('fxmineAdd');
    await page.evaluate(() => { const dt = new DataTransfer(); dt.items.add(new File(['x'], 'moi1.png')); dt.items.add(new File(['x'], 'moi2.webm')); const g = document.querySelector('.ledfx-grid'); g.dispatchEvent(new DragEvent('dragover', { dataTransfer: dt, bubbles: true, cancelable: true })); g.dispatchEvent(new DragEvent('drop', { dataTransfer: dt, bubbles: true, cancelable: true })); });
    await page.waitForTimeout(400);
    assert.equal(count('fxmineAdd'), add0 + 1); assert.deepEqual(last('fxmineAdd')[1][0], ['/chon/moi1.png', '/chon/moi2.webm'], 'thả file: gửi đường dẫn thật qua pathFor');
    assert.equal(count('localDrop'), 0, 'thả vào lưới «Của tôi»: KHÔNG lọt vào hàng đợi nhạc (bộ thả toàn cửa sổ bỏ qua)');
    assert.ok(await page.locator('#dropHint').isHidden(), 'gợi ý thả file được ẩn');
    // thả ở nhóm khác: bỏ qua
    await chip('Tất cả').click(); const add1 = count('fxmineAdd');
    await page.evaluate(() => { const dt = new DataTransfer(); dt.items.add(new File(['x'], 'a.png')); const g = document.querySelector('.ledfx-grid'); g.dispatchEvent(new DragEvent('drop', { dataTransfer: dt, bubbles: true, cancelable: true })); }); await page.waitForTimeout(200);
    assert.equal(count('fxmineAdd'), add1, 'nhóm khác «Của tôi»: bảng không nhận thả file');
    assert.equal(count('localDrop'), 1, 'nhóm khác: bộ thả toàn cửa sổ vẫn làm việc như cũ (nhạc vào hàng đợi)');
    await page.close();
  }

  assert.deepEqual(errors, [], errors.join(' | '));
  await browser.close(); S.srv.close(); M.srv.close(); fs.rmSync(tmp, { recursive: true, force: true });
  console.log('fx-mine-ui-test (U11.11b): OK · PNG trong suốt · GIF/video chuyển động · Bỏ nền đen · bảng «Của tôi»');
})().catch(e => { console.error(e); process.exit(1); });
