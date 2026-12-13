'use strict';
// U8.5 (Chromium thật, WebGL2 thật) — bộ tách phông renderer/chromakey.js:
// shader khớp công thức CPU từng điểm ảnh (nhiều cấu hình) · canvas thay phần tử gốc, giấu video nhưng video vẫn chạy · khung hình/màu/vị trí/cắt áp lên canvas ·
// video thật (WebM tự quay trong trang): có khung vẽ, nền xanh trong suốt, vật thể giữ màu, ≤ ~30 khung/giây · trần 6 bộ tách · gỡ sạch (canvas, giấu, bộ đếm) ·
// mất ngữ cảnh WebGL / nguồn không đọc được (SecurityError) -> tự gỡ, hình hiện lại · CORS của proxy file thật (main/proxy.js) cho phép đọc khung hình ·
// máy không có WebGL -> supported() = false, attach = null, hình hiện bình thường. Không có WebGL2 ở môi trường chạy test -> BỎ QUA có ghi chú (không báo "qua" ảo).
const path = require('path'), fs = require('fs'), os = require('os'), http = require('http'), assert = require('assert');
const { chromium } = require('playwright');
const CK = require('../renderer/chromakey');
const { StreamProxy } = require('../main/proxy');

const SRC = path.join(__dirname, '..', 'renderer');
const CELLS = [   // [r,g,b] — lưới 8×4 ô, mỗi ô 8×8 điểm ảnh
  [0, 255, 0], [0, 200, 0], [10, 230, 15], [60, 190, 60], [80, 190, 80], [150, 200, 140], [30, 120, 30], [120, 255, 120],
  [255, 255, 255], [0, 0, 0], [128, 128, 128], [224, 172, 105], [255, 0, 0], [0, 0, 255], [255, 255, 0], [200, 60, 180],
  [0, 255, 255], [90, 160, 90], [20, 100, 40], [180, 220, 180], [250, 250, 20], [40, 40, 200], [100, 50, 20], [255, 128, 0],
  [0, 128, 0], [64, 255, 64], [200, 255, 200], [255, 0, 255], [10, 10, 10], [245, 245, 245], [33, 66, 99], [99, 66, 33]
];
const CW = 8, GRID_W = 8, GRID_H = 4;

(async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'chroma-'));
  const browser = await chromium.launch(), errors = [];
  const mkPage = async (init) => {
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 } });
    if (init) await ctx.addInitScript(init);
    const page = await ctx.newPage(); page.on('pageerror', e => errors.push(String(e)));
    const html = path.join(dir, 'blank-' + Math.random().toString(36).slice(2) + '.html'); fs.writeFileSync(html, '<!doctype html><meta charset="utf-8"><body style="margin:0;background:#222"><div id="stage" style="position:relative;width:640px;height:360px;background:#000"></div>');
    await page.goto('file://' + html);   // gốc file:// giống cửa sổ thật của app
    await page.addScriptTag({ path: path.join(SRC, 'clipfx-render.js') }); await page.addScriptTag({ path: path.join(SRC, 'chromakey.js') });
    return page;
  };

  // ---------------------------------------------------------------- 0) máy không có WebGL
  {
    const page = await mkPage(() => { const g = HTMLCanvasElement.prototype.getContext; HTMLCanvasElement.prototype.getContext = function (t, ...a) { return /webgl/i.test(String(t)) ? null : g.call(this, t, ...a); }; });
    const r = await page.evaluate(async () => {
      const img = new Image(); img.src = 'data:image/gif;base64,R0lGODlhAQABAIAAAAUEBAAAACwAAAAAAQABAAACAkQBADs='; await img.decode();
      const wrap = document.getElementById('stage'); wrap.appendChild(img);
      const k = sledChroma.attach(img, wrap, { key: { on: true } });
      return { supported: sledChroma.supported(), keyer: k, vis: img.style.visibility, canvases: wrap.querySelectorAll('canvas').length, count: sledChroma.count() };
    });
    assert.equal(r.supported, false, 'không WebGL -> supported() = false'); assert.equal(r.keyer, null, 'attach = null'); assert.equal(r.vis, '', 'phần tử gốc KHÔNG bị giấu'); assert.equal(r.canvases, 0); assert.equal(r.count, 0);
    await page.context().close();
  }

  const page = await mkPage();
  const hasGl = await page.evaluate(() => sledChroma.supported());
  if (!hasGl) {
    console.log('chroma-ui-test: BỎ QUA phần WebGL — môi trường chạy test không có WebGL2 (không kiểm được shader). Phần "máy không có WebGL" đã chạy và qua.');
    await browser.close(); fs.rmSync(dir, { recursive: true, force: true }); assert.deepEqual(errors, []); return;
  }

  // ---------------------------------------------------------------- 1) shader khớp CPU từng điểm ảnh
  const parity = async (key) => page.evaluate(async ([cells, cw, gw, gh, key]) => {
    const c = document.createElement('canvas'); c.width = gw * cw; c.height = gh * cw; const x = c.getContext('2d');
    cells.forEach((p, i) => { x.fillStyle = 'rgb(' + p.join(',') + ')'; x.fillRect((i % gw) * cw, Math.floor(i / gw) * cw, cw, cw); });
    const img = new Image(); img.src = c.toDataURL('image/png'); await img.decode();
    const wrap = document.getElementById('stage'); wrap.textContent = ''; wrap.appendChild(img);
    const k = sledChroma.attach(img, wrap, { key: Object.assign({ on: true }, key) });
    if (!k) return { err: 'attach null' };
    k.drawNow(); const px = k.readPixels(); k.destroy();
    return { w: px.w, h: px.h, data: Array.from(px.data) };
  }, [CELLS, CW, GRID_W, GRID_H, key]);
  const configs = [{}, { color: '#0000ff' }, { thresh: 0.3, soft: 0.05 }, { thresh: 0.1, soft: 0.5, spill: 1 }, { spill: 0 }, { color: '#808080', thresh: 0.05 }, { color: '#ff0000', spill: 0.8, soft: 0.02 }];
  for (const cfg of configs) {
    const r = await parity(cfg); assert.ok(!r.err, r.err);
    assert.equal(r.w, GRID_W * CW); assert.equal(r.h, GRID_H * CW);
    let worst = 0;
    CELLS.forEach((rgb, i) => {
      const cx = (i % GRID_W) * CW + CW / 2, cy = Math.floor(i / GRID_W) * CW + CW / 2;
      const o = ((r.h - 1 - cy) * r.w + cx) * 4;   // readPixels đếm từ DƯỚI lên
      const e = CK.process(rgb, Object.assign({ on: true }, cfg));
      const exp = [e.r * e.a, e.g * e.a, e.b * e.a, e.a * 255];
      for (let k = 0; k < 4; k++) { const d = Math.abs(r.data[o + k] - exp[k]); worst = Math.max(worst, d); assert.ok(d <= 3.5, 'cấu hình ' + JSON.stringify(cfg) + ' ô ' + i + ' ' + rgb + ' kênh ' + k + ': GPU ' + r.data[o + k] + ' ≠ CPU ' + exp[k].toFixed(1)); }
    });
  }

  // ---------------------------------------------------------------- 2) DOM: canvas thay phần tử gốc, áp khung hình/màu/vị trí/cắt, gỡ sạch
  const dom = await page.evaluate(async () => {
    const out = {};
    const img = new Image(); img.src = 'data:image/gif;base64,R0lGODlhAQABAIAAAAUEBAAAACwAAAAAAQABAAACAkQBADs='; await img.decode();
    const wrap = document.getElementById('stage'); wrap.textContent = ''; wrap.appendChild(img);
    out.off = sledChroma.attach(img, wrap, { key: { on: false } }) === null; out.noKey = sledChroma.attach(img, wrap, { fit: 'contain' }) === null;
    out.notMedia = sledChroma.attach(document.createElement('div'), wrap, { key: { on: true } }) === null;
    const cfx = { fit: 'contain', filter: 'brightness(1.2)', transform: 'scale(1.5)', clipPath: 'inset(10% 0% 0% 0%)', key: { on: true } };
    const k = sledChroma.attach(img, wrap, cfx);
    out.has = !!k; out.cls = k.canvas.className; out.next = img.nextSibling === k.canvas; out.hidden = img.style.visibility; out.count = sledChroma.count();
    out.cs = { fit: k.canvas.style.objectFit, filter: k.canvas.style.filter, transform: k.canvas.style.transform, clip: k.canvas.style.clipPath };
    out.size = [k.canvas.width, k.canvas.height]; out.aria = k.canvas.getAttribute('aria-hidden'); out.crossOrigin = img.crossOrigin;
    out.upd = k.update({ fit: 'stretch', key: { on: true, color: '#0000ff', thresh: 0.4 } }); out.fit2 = k.canvas.style.objectFit; out.filter2 = k.canvas.style.filter;
    out.updOff = k.update({ key: { on: false } }); out.dead = k.isDead(); out.canvasGone = !k.canvas.parentNode; out.visBack = img.style.visibility; out.count0 = sledChroma.count();
    k.destroy(); out.twice = sledChroma.count();   // gọi lại vẫn an toàn
    // trần số bộ tách
    const list = [];
    for (let i = 0; i < 8; i++) { const im = new Image(); im.src = img.src; await im.decode(); const w2 = document.createElement('div'); w2.appendChild(im); wrap.appendChild(w2); list.push([im, w2, sledChroma.attach(im, w2, { key: { on: true } })]); }
    out.made = list.filter(x => x[2]).length; out.cap = sledChroma.MAX_KEYERS; out.countFull = sledChroma.count();
    list.forEach(x => x[2] && x[2].destroy()); out.countAfter = sledChroma.count();
    return out;
  });
  assert.ok(dom.off && dom.noKey && dom.notMedia, 'không bật / không có key / không phải video-ảnh -> null');
  assert.ok(dom.has); assert.equal(dom.cls, 'mx-key'); assert.ok(dom.next, 'canvas nằm ngay sau phần tử gốc'); assert.equal(dom.hidden, 'hidden', 'phần tử gốc bị giấu'); assert.equal(dom.count, 1); assert.equal(dom.aria, 'true');
  assert.equal(dom.crossOrigin, null, 'phần tử ĐÃ có src thì không đổi crossOrigin (đổi sẽ tải lại)');
  assert.deepEqual(dom.cs, { fit: 'contain', filter: 'brightness(1.2)', transform: 'scale(1.5)', clip: 'inset(10% 0% 0%)' }, 'canvas mang đúng khung hình/màu/vị trí/cắt');
  assert.deepEqual(dom.size, [1, 1], 'canvas cỡ bằng nguồn (ảnh 1×1)');
  assert.ok(dom.upd); assert.equal(dom.fit2, 'fill', 'update đổi khung hình (stretch = fill)'); assert.equal(dom.filter2, '', 'update đặt lại màu theo cfx mới');
  assert.equal(dom.updOff, false); assert.ok(dom.dead); assert.ok(dom.canvasGone, 'tắt key -> gỡ canvas'); assert.equal(dom.visBack, '', 'hiện lại phần tử gốc'); assert.equal(dom.count0, 0); assert.equal(dom.twice, 0);
  assert.equal(dom.cap, 6); assert.equal(dom.made, 6, 'tối đa 6 bộ tách cùng lúc'); assert.equal(dom.countFull, 6); assert.equal(dom.countAfter, 0);

  // ---------------------------------------------------------------- 3) mất ngữ cảnh WebGL -> tự gỡ, hình hiện lại
  const lost = await page.evaluate(async () => {
    const img = new Image(); img.src = 'data:image/gif;base64,R0lGODlhAQABAIAAAAUEBAAAACwAAAAAAQABAAACAkQBADs='; await img.decode();
    const wrap = document.getElementById('stage'); wrap.textContent = ''; wrap.appendChild(img);
    const k = sledChroma.attach(img, wrap, { key: { on: true } }); const hidden = img.style.visibility;
    k.canvas.getContext('webgl2').getExtension('WEBGL_lose_context').loseContext();
    await new Promise(r => setTimeout(r, 300));
    return { hidden, dead: k.isDead(), reason: k.stats().reason, vis: img.style.visibility, canvases: wrap.querySelectorAll('canvas').length, count: sledChroma.count() };
  });
  assert.equal(lost.hidden, 'hidden'); assert.ok(lost.dead, 'mất ngữ cảnh -> bộ tách tự gỡ'); assert.equal(lost.reason, 'contextlost'); assert.equal(lost.vis, '', 'hình gốc hiện lại'); assert.equal(lost.canvases, 0); assert.equal(lost.count, 0);

  // ---------------------------------------------------------------- 4) CORS: proxy file THẬT cho đọc khung hình; nguồn không CORS -> SecurityError -> tự gỡ
  const png = Buffer.from(await page.evaluate(() => { const c = document.createElement('canvas'); c.width = c.height = 16; const x = c.getContext('2d'); x.fillStyle = '#00ff00'; x.fillRect(0, 0, 16, 16); x.fillStyle = '#ff0000'; x.fillRect(4, 4, 8, 8); return c.toDataURL('image/png').split(',')[1]; }), 'base64');
  const pngFile = path.join(dir, 'k.png'); fs.writeFileSync(pngFile, png);
  const proxy = new StreamProxy(() => 'http://127.0.0.1:0'); proxy.files.set('png1', { path: pngFile, mime: 'image/png' });
  const srvOk = http.createServer((req, res) => proxy.route(req, res, new URL(req.url, 'http://x')));
  const srvNoCors = http.createServer((req, res) => { res.writeHead(200, { 'content-type': 'image/png', 'content-length': png.length }); res.end(png); });
  await new Promise(r => srvOk.listen(0, '127.0.0.1', r)); await new Promise(r => srvNoCors.listen(0, '127.0.0.1', r));
  const urlOk = 'http://127.0.0.1:' + srvOk.address().port + '/internal/f/png1', urlNo = 'http://127.0.0.1:' + srvNoCors.address().port + '/x.png';
  const head = await fetch(urlOk); assert.equal(head.headers.get('access-control-allow-origin'), '*', 'proxy file có header CORS');
  const cors = await page.evaluate(async ([urlOk, urlNo]) => {
    const out = {};
    // a) dựng như mixer: tạo phần tử, attach TRƯỚC khi đặt src (attach đặt crossOrigin), rồi đặt src
    const im = new Image(); const wrap = document.getElementById('stage'); wrap.textContent = ''; wrap.appendChild(im);
    const k = sledChroma.attach(im, wrap, { key: { on: true } }); im.src = urlOk; await im.decode().catch(() => {}); await new Promise(r => setTimeout(r, 200));
    out.coBefore = im.crossOrigin; out.okFrames = k ? k.stats().frames : -1; out.okDead = k ? k.isDead() : null;
    if (k && !k.isDead()) { k.drawNow(); const p = k.readPixels(); const at = (x, y) => Array.from(p.data.slice(((p.h - 1 - y) * p.w + x) * 4, ((p.h - 1 - y) * p.w + x) * 4 + 4)); out.corner = at(1, 1); out.center = at(8, 8); k.destroy(); }
    // b) nguồn KHÔNG có CORS đã tải xong rồi mới attach -> đọc bị chặn -> tự gỡ, hình hiện
    const im2 = new Image(); im2.src = urlNo; await im2.decode(); const w2 = document.createElement('div'); wrap.appendChild(w2); w2.appendChild(im2);
    const k2 = sledChroma.attach(im2, w2, { key: { on: true } }); await new Promise(r => setTimeout(r, 100));
    out.noCors = { dead: k2.isDead(), reason: k2.stats().reason, vis: im2.style.visibility, canvases: w2.querySelectorAll('canvas').length, count: sledChroma.count() };
    return out;
  }, [urlOk, urlNo]);
  assert.equal(cors.coBefore, 'anonymous', 'attach TRƯỚC khi có src thì đặt crossOrigin = anonymous');
  assert.ok(cors.okFrames >= 1 && cors.okDead === false, 'proxy file (có CORS): vẽ được khung hình (' + cors.okFrames + ')');
  assert.equal(cors.corner[3], 0, 'phông xanh -> trong suốt'); assert.ok(cors.center[3] >= 252 && cors.center[0] >= 250 && cors.center[1] <= 4, 'vật đỏ giữ nguyên: ' + cors.center);
  assert.ok(cors.noCors.dead && cors.noCors.reason === 'security', 'nguồn không CORS -> SecurityError -> tự gỡ (' + cors.noCors.reason + ')'); assert.equal(cors.noCors.vis, '', 'hình hiện lại bình thường'); assert.equal(cors.noCors.canvases, 0); assert.equal(cors.noCors.count, 0);
  srvOk.close(); srvNoCors.close();

  // ---------------------------------------------------------------- 5) video thật (WebM tự quay trong trang)
  const vid = await page.evaluate(async () => {
    const out = { skipped: '' };
    if (typeof MediaRecorder === 'undefined' || !HTMLCanvasElement.prototype.captureStream) { out.skipped = 'không có MediaRecorder'; return out; }
    // quay 1,2 giây: nền xanh lá, ô đỏ chạy ngang
    const c = document.createElement('canvas'); c.width = 160; c.height = 90; const x = c.getContext('2d');
    const mime = ['video/webm;codecs=vp8', 'video/webm'].find(m => MediaRecorder.isTypeSupported(m)); if (!mime) { out.skipped = 'không có codec WebM'; return out; }
    const rec = new MediaRecorder(c.captureStream(30), { mimeType: mime }), chunks = []; rec.ondataavailable = e => e.data.size && chunks.push(e.data);
    let n = 0; const iv = setInterval(() => { x.fillStyle = '#00ff00'; x.fillRect(0, 0, 160, 90); x.fillStyle = '#ff0000'; x.fillRect(60 + (n++ % 10), 25, 40, 40); }, 33);
    rec.start(100); await new Promise(r => setTimeout(r, 1300)); clearInterval(iv);
    await new Promise(r => { rec.onstop = r; rec.stop(); });
    const url = URL.createObjectURL(new Blob(chunks, { type: 'video/webm' }));
    const v = document.createElement('video'); v.muted = true; v.loop = true; v.playsInline = true; v.autoplay = true;
    const wrap = document.getElementById('stage'); wrap.textContent = ''; wrap.appendChild(v);
    const k = sledChroma.attach(v, wrap, { key: { on: true } }); v.src = url;
    await new Promise(r => { if (v.readyState >= 2) r(); else v.addEventListener('loadeddata', r, { once: true }); setTimeout(r, 4000); });
    try { await v.play(); } catch (e) { /* tự phát */ }
    const t0 = performance.now(), f0 = k.stats().frames; await new Promise(r => setTimeout(r, 1000)); const dt = (performance.now() - t0) / 1000, f1 = k.stats().frames;
    out.frames = f1 - f0; out.fps = (f1 - f0) / dt; out.fails = k.stats().fails; out.dead = k.isDead(); out.paused = v.paused; out.hidden = v.style.visibility; out.time = v.currentTime; out.size = [k.canvas.width, k.canvas.height];
    k.drawNow(); const p = k.readPixels(), at = (px, py) => Array.from(p.data.slice(((p.h - 1 - py) * p.w + px) * 4, ((p.h - 1 - py) * p.w + px) * 4 + 4));
    out.corner = at(5, 5); out.center = at(80, 45);
    k.destroy(); out.vis = v.style.visibility; out.count = sledChroma.count();
    return out;
  });
  if (vid.skipped) console.log('chroma-ui-test: BỎ QUA phần video thật — ' + vid.skipped);
  else {
    assert.ok(vid.frames >= 5, 'video thật: có khung vẽ mới (' + vid.frames + ' khung/giây)'); assert.ok(vid.fps <= 36, 'không vượt ~30 khung/giây (R5): ' + vid.fps.toFixed(1));
    assert.equal(vid.fails, 0); assert.equal(vid.dead, false); assert.equal(vid.paused, false, 'video bị giấu vẫn chạy/giải mã'); assert.equal(vid.hidden, 'hidden'); assert.ok(vid.time > 0, 'thời gian video tiến');
    assert.deepEqual(vid.size, [160, 90], 'canvas cỡ bằng video');
    assert.equal(vid.corner[3], 0, 'video: nền xanh trong suốt'); assert.ok(vid.center[3] >= 240 && vid.center[0] >= 200 && vid.center[1] <= 40, 'video: ô đỏ giữ nguyên: ' + vid.center);
    assert.equal(vid.vis, '', 'destroy -> hiện lại'); assert.equal(vid.count, 0);
  }

  assert.deepEqual(errors, [], 'không có lỗi trang: ' + errors.join(' | '));
  await browser.close(); fs.rmSync(dir, { recursive: true, force: true });
  console.log('chroma-ui-test OK' + (vid.skipped ? ' (bỏ qua video thật)' : ''));
})().catch(e => { console.error(e); process.exit(1); });
