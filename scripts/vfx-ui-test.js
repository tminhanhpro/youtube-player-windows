'use strict';
// U9.1 (Chromium thật, WebGL2 thật) — khung Video FX renderer/vfx.js + nối vào lớp SMIX (renderer/kmixlayers.js ở tv.html):
//  A) máy không WebGL -> attach = null, hình hiện bình thường
//  B) shader nhiều lượt: 1 hiệu ứng, chuỗi 2/3/4 hiệu ứng ĐÚNG THỨ TỰ và ĐÚNG HƯỚNG ảnh (lật dọc/ngang hai lần = nguyên bản), tham số vào uP, hiệu ứng dịch hỏng chỉ bỏ riêng nó
//  C) canvas thay phần tử gốc (giấu nhưng video vẫn chạy), cfx áp lên canvas, update() đổi tại chỗ / về rỗng thì gỡ sạch, trần 6 bộ
//  D) nhịp vẽ: hình tĩnh vẽ một lần, hiệu ứng động ≤ ~30 khung/giây, video thật có khung vẽ; vật đo `meter` chạy được với đồng hồ FPS của SMIX
//  E) lỗi: vẽ hỏng 3 khung liên tiếp -> tự gỡ (hai lần rồi hết lỗi thì KHÔNG gỡ), mất ngữ cảnh, nguồn không đọc được (SecurityError) -> hình gốc hiện lại, onFail được gọi
//  F) trong tv.html: lớp SMIX có `fx` -> canvas nằm TRONG ô clip (cùng z-index/blend/độ mờ của lớp), lớp không fx vẫn là <video>, đổi clip thì bộ vẽ theo clip mới, bỏ fx / dỡ clip / xoá lớp thì gỡ sạch, tách phông ưu tiên, cánh gà không áp
// Không có WebGL2 ở môi trường chạy test -> BỎ QUA phần WebGL có ghi chú (không báo "qua" ảo).
const path = require('path'), fs = require('fs'), os = require('os'), http = require('http'), assert = require('assert');
const { chromium } = require('playwright');
const SRC = path.join(__dirname, '..', 'renderer');

// hiệu ứng thử (U9.2+ mới có hiệu ứng thật)
const EFFECTS = `
  sledVfx.register({ id: 'tinv', glsl: 'vec4 c = texture(uTex, uv); return vec4(1.0 - c.rgb, c.a);' });
  sledVfx.register({ id: 'tflipx', glsl: 'return texture(uTex, vec2(1.0 - uv.x, uv.y));' });
  sledVfx.register({ id: 'tflipy', glsl: 'return texture(uTex, vec2(uv.x, 1.0 - uv.y));' });
  sledVfx.register({ id: 'tmix', params: [{ key: 'a', label: 'A', min: 0, max: 1, def: 0.5 }, { key: 'b', label: 'B', min: 0, max: 1, def: 0.25 }], glsl: 'return vec4(uP[0], uP[1], 0.0, 1.0);' });
  sledVfx.register({ id: 'tres', glsl: 'return vec4(uRes.x / 255.0, uRes.y / 255.0, 0.0, 1.0);' });
  sledVfx.register({ id: 'tbad', glsl: 'return nonsense(uv);' });
  sledVfx.register({ id: 'tanim', animated: true, glsl: 'return texture(uTex, uv);' });
`;

(async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'vfx-'));
  const browser = await chromium.launch(), errors = [];
  const mkPage = async (init, scripts) => {
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 } });
    if (init) await ctx.addInitScript(init);
    const page = await ctx.newPage(); page.on('pageerror', e => errors.push(String(e)));
    const html = path.join(dir, 'blank-' + Math.random().toString(36).slice(2) + '.html');
    fs.writeFileSync(html, '<!doctype html><meta charset="utf-8"><body style="margin:0;background:#222"><div id="stage" style="position:relative;width:640px;height:360px;background:#000"></div>');
    await page.goto('file://' + html);
    for (const s of scripts || ['clipfx-render.js', 'vfx.js', 'fpsmeter.js']) await page.addScriptTag({ path: path.join(SRC, s) });
    return page;
  };

  // ---------------------------------------------------------------- A) máy không có WebGL
  {
    const page = await mkPage(() => { const g = HTMLCanvasElement.prototype.getContext; HTMLCanvasElement.prototype.getContext = function (t, ...a) { return /webgl/i.test(String(t)) ? null : g.call(this, t, ...a); }; });
    const r = await page.evaluate(async () => {
      sledVfx.register({ id: 'tinv', glsl: 'return texture(uTex, uv);' });
      const img = new Image(); img.src = 'data:image/gif;base64,R0lGODlhAQABAIAAAAUEBAAAACwAAAAAAQABAAACAkQBADs='; await img.decode();
      const wrap = document.getElementById('stage'); wrap.appendChild(img);
      const c = sledVfx.attach(img, wrap, [{ id: 'tinv' }]);
      return { supported: sledVfx.supported(), c, vis: img.style.visibility, canvases: wrap.querySelectorAll('canvas').length, count: sledVfx.count() };
    });
    assert.equal(r.supported, false); assert.equal(r.c, null, 'không WebGL -> attach = null'); assert.equal(r.vis, '', 'phần tử gốc KHÔNG bị giấu'); assert.equal(r.canvases, 0); assert.equal(r.count, 0);
    await page.context().close();
  }

  const page = await mkPage();
  if (!(await page.evaluate(() => sledVfx.supported()))) {
    console.log('vfx-ui-test: BỎ QUA phần WebGL — môi trường chạy test không có WebGL2 (không kiểm được shader). Phần "máy không có WebGL" đã chạy và qua.');
    await browser.close(); fs.rmSync(dir, { recursive: true, force: true }); assert.deepEqual(errors, []); return;
  }
  await page.evaluate(EFFECTS);

  // ảnh thử 64×64: TL đỏ · TR lục · BL lam · BR vàng
  const QUAD = await page.evaluate(() => { const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d'); [['#f00', 0, 0], ['#0f0', 32, 0], ['#00f', 0, 32], ['#ff0', 32, 32]].forEach(q => { x.fillStyle = q[0]; x.fillRect(q[1], q[2], 32, 32); }); return c.toDataURL('image/png'); });
  const chain = (list, o) => page.evaluate(async ([list, quad, o]) => {
    const wrap = document.getElementById('stage'); wrap.textContent = '';
    const img = new Image(); img.src = quad; await img.decode(); wrap.appendChild(img);
    const c = sledVfx.attach(img, wrap, list, o && o.cfx ? { cfx: o.cfx } : {});
    if (!c) return { ctl: null, vis: img.style.visibility, canvases: wrap.querySelectorAll('canvas').length, count: sledVfx.count() };
    c.drawNow(); const p = c.readPixels();
    const at = (x, y) => Array.from(p.data.slice(((p.h - 1 - y) * p.w + x) * 4, ((p.h - 1 - y) * p.w + x) * 4 + 4));   // (x, y) tính từ góc TRÊN-trái của ảnh
    const out = { ctl: true, w: p.w, h: p.h, tl: at(16, 16), tr: at(48, 16), bl: at(16, 48), br: at(48, 48), vis: img.style.visibility, canvases: wrap.querySelectorAll('canvas').length, stats: c.stats(), count: sledVfx.count(), prevSibling: img.nextSibling === c.canvas };
    c.destroy(); out.countAfter = sledVfx.count(); out.visAfter = img.style.visibility; out.canvasesAfter = wrap.querySelectorAll('canvas').length;
    return out;
  }, [list, QUAD, o || null]);
  const near = (a, b, m) => a.every((v, i) => Math.abs(v - b[i]) <= (m || 3));
  const RED = [255, 0, 0, 255], GRN = [0, 255, 0, 255], BLU = [0, 0, 255, 255], YEL = [255, 255, 0, 255];

  // ---------------------------------------------------------------- B) shader nhiều lượt
  {
    let r = await chain([{ id: 'tinv' }]);
    assert.ok(r.ctl && r.w === 64 && r.h === 64, 'canvas đúng cỡ nguồn'); assert.ok(near(r.tl, [0, 255, 255, 255]), 'một hiệu ứng: đỏ -> xanh ngọc, đúng góc trên-trái: ' + r.tl); assert.ok(near(r.br, [0, 0, 255, 255]), 'vàng đảo = lam');
    assert.equal(r.vis, 'hidden', 'phần tử gốc bị giấu'); assert.equal(r.canvases, 1); assert.equal(r.prevSibling, true, 'canvas nằm ngay SAU phần tử gốc (giữ thứ tự đè)'); assert.equal(r.count, 1);
    assert.equal(r.countAfter, 0, 'destroy nhả bộ đếm'); assert.equal(r.visAfter, '', 'destroy: hình gốc hiện lại'); assert.equal(r.canvasesAfter, 0);
    r = await chain([{ id: 'tflipy' }]); assert.ok(near(r.tl, BLU) && near(r.bl, RED) && near(r.tr, YEL), 'lật dọc 1 lượt: đỏ xuống dưới');
    r = await chain([{ id: 'tflipx' }]); assert.ok(near(r.tl, GRN) && near(r.tr, RED) && near(r.bl, YEL), 'lật ngang 1 lượt');
    r = await chain([{ id: 'tflipy' }, { id: 'tflipy' }]); assert.ok(near(r.tl, RED) && near(r.tr, GRN) && near(r.bl, BLU) && near(r.br, YEL), '2 lượt lật dọc = nguyên bản (ảnh đệm không bị ngược)');
    r = await chain([{ id: 'tflipx' }, { id: 'tflipy' }]); assert.ok(near(r.tl, YEL) && near(r.tr, BLU) && near(r.bl, GRN) && near(r.br, RED), 'lật ngang rồi dọc = quay 180°');
    r = await chain([{ id: 'tflipy' }, { id: 'tinv' }, { id: 'tflipy' }]); assert.ok(near(r.tl, [0, 255, 255, 255]) && near(r.tr, [255, 0, 255, 255]) && near(r.bl, [255, 255, 0, 255]) && near(r.br, BLU), '3 lượt: dọc · đảo · dọc = đảo màu, giữ vị trí');
    r = await chain([{ id: 'tflipy' }, { id: 'tflipx' }, { id: 'tflipy' }, { id: 'tflipx' }]); assert.ok(near(r.tl, RED) && near(r.tr, GRN) && near(r.bl, BLU) && near(r.br, YEL), '4 lượt (trần): nguyên bản'); assert.deepEqual(r.stats.steps, ['tflipy', 'tflipx', 'tflipy', 'tflipx']);
    r = await chain([{ id: 'tflipx' }, { id: 'tflipx' }, { id: 'tflipx' }, { id: 'tflipx' }, { id: 'tinv' }]); assert.deepEqual(r.stats.steps, ['tflipx', 'tflipx', 'tflipx', 'tflipx'], 'mục thứ 5 bị bỏ (trần 4)');
    r = await chain([{ id: 'tinv' }, { id: 'tflipx' }]); assert.ok(near(r.tl, [255, 0, 255, 255]) && near(r.tr, [0, 255, 255, 255]), 'thứ tự có nghĩa (đảo rồi lật)');
    r = await chain([{ id: 'tmix' }]); assert.ok(near(r.tl, [128, 64, 0, 255], 2), 'tham số mặc định vào uP[0], uP[1]: ' + r.tl);
    r = await chain([{ id: 'tmix', p: { a: 1, b: 0 } }]); assert.ok(near(r.tl, [255, 0, 0, 255], 2), 'tham số người dùng');
    r = await chain([{ id: 'tmix', p: { a: 9, b: -9 } }]); assert.ok(near(r.tl, [255, 0, 0, 255], 2), 'tham số ngoài khoảng bị kẹp');
    r = await chain([{ id: 'tres' }]); assert.ok(near(r.tl, [64, 64, 0, 255], 1), 'uRes = cỡ canvas');
    r = await chain([{ id: 'tinv', on: false }, { id: 'khong-co' }]); assert.equal(r.ctl, null, 'mọi mục tắt/chưa đăng ký -> không dựng bộ vẽ'); assert.equal(r.vis, '', 'hình hiện như cũ'); assert.equal(r.canvases, 0); assert.equal(r.count, 0);
    r = await chain([{ id: 'tbad' }, { id: 'tinv' }]); assert.deepEqual(r.stats.steps, ['tinv'], 'hiệu ứng dịch hỏng: bỏ riêng nó'); assert.deepEqual(r.stats.bad, ['tbad']); assert.ok(near(r.tl, [0, 255, 255, 255]), 'hiệu ứng còn lại vẫn chạy');
    r = await chain([{ id: 'tbad' }]); assert.equal(r.ctl, null, 'chỉ có hiệu ứng hỏng -> không dựng'); assert.equal(r.vis, ''); assert.equal(r.count, 0);
  }

  // ---------------------------------------------------------------- C) canvas, cfx, update, trần
  {
    const r = await page.evaluate(async quad => {
      const wrap = document.getElementById('stage'); wrap.textContent = ''; const out = {};
      const img = new Image(); img.src = quad; await img.decode(); wrap.appendChild(img);
      const c = sledVfx.attach(img, wrap, [{ id: 'tinv' }], { cfx: { fit: 'contain', filter: 'brightness(1.2)', clipPath: 'inset(10% 0% 0% 0%)' } });
      out.fit = c.canvas.style.objectFit; out.filter = c.canvas.style.filter; out.clip = c.canvas.style.clipPath; out.cls = c.canvas.className;
      out.u1 = c.update([{ id: 'tflipx' }], { fit: 'stretch' }); c.drawNow(); const p = c.readPixels(); out.tl = Array.from(p.data.slice(((p.h - 1 - 16) * p.w + 16) * 4, ((p.h - 1 - 16) * p.w + 16) * 4 + 4)); out.fit2 = c.canvas.style.objectFit; out.filter2 = c.canvas.style.filter; out.steps = c.stats().steps;
      out.u2 = c.update([{ id: 'tflipx' }, { id: 'tinv' }]); out.steps2 = c.stats().steps; out.sig = c.sig();
      out.u3 = c.update([{ id: 'tinv', on: false }]); out.dead = c.isDead(); out.vis = img.style.visibility; out.canvases = wrap.querySelectorAll('canvas').length; out.count = sledVfx.count();
      // trần bộ vẽ
      const made = [];
      for (let i = 0; i < 8; i++) { const w = document.createElement('div'); wrap.appendChild(w); const im = new Image(); im.src = quad; await im.decode(); w.appendChild(im); made.push({ c: sledVfx.attach(im, w, [{ id: 'tinv' }]), im }); }
      out.made = made.map(m => !!m.c); out.cap = sledVfx.count(); made.forEach(m => m.c && m.c.destroy()); out.afterCap = sledVfx.count(); out.visCap = made.every(m => m.im.style.visibility === '');
      return out;
    }, QUAD);
    assert.equal(r.cls, 'mx-vfx'); assert.equal(r.fit, 'contain', 'cfx.fit áp lên canvas'); assert.equal(r.filter, 'brightness(1.2)'); assert.ok(/inset/.test(r.clip), 'cfx.clipPath áp lên canvas');
    assert.equal(r.u1, true); assert.ok(near(r.tl, GRN), 'update đổi hiệu ứng tại chỗ: ' + r.tl); assert.equal(r.fit2, 'fill', 'update với cfx mới áp lại'); assert.equal(r.filter2, '', 'cfx mới không còn filter'); assert.deepEqual(r.steps, ['tflipx']);
    assert.equal(r.u2, true); assert.deepEqual(r.steps2, ['tflipx', 'tinv']); assert.ok(r.sig.includes('tflipx'));
    assert.equal(r.u3, false, 'update về rỗng -> gỡ bộ vẽ'); assert.ok(r.dead); assert.equal(r.vis, '', 'hình gốc hiện lại'); assert.equal(r.canvases, 0); assert.equal(r.count, 0);
    assert.deepEqual(r.made, [true, true, true, true, true, true, false, false], 'trần 6 bộ vẽ (mỗi bộ một ngữ cảnh WebGL)'); assert.equal(r.cap, 6); assert.equal(r.afterCap, 0); assert.ok(r.visCap, 'bộ vẽ bị từ chối thì hình gốc không bị giấu');
  }

  // ---------------------------------------------------------------- D) nhịp vẽ + đồng hồ FPS
  {
    const r = await page.evaluate(async quad => {
      const wrap = document.getElementById('stage'); wrap.textContent = ''; const out = {};
      const mk = async () => { const w = document.createElement('div'); w.style.cssText = 'position:absolute;inset:0'; wrap.appendChild(w); const im = new Image(); im.src = quad; await im.decode(); w.appendChild(im); return { w, im }; };
      const a = await mk(), st = sledVfx.attach(a.im, a.w, [{ id: 'tinv' }]);   // hình tĩnh + hiệu ứng tĩnh
      await new Promise(r => setTimeout(r, 700)); out.staticFrames = st.stats().frames; st.destroy();
      const b = await mk(), an = sledVfx.attach(b.im, b.w, [{ id: 'tanim' }]);   // hình tĩnh + hiệu ứng động
      const f0 = an.stats().frames; await new Promise(r => setTimeout(r, 1000)); out.animFrames = an.stats().frames - f0;
      // vật đo cho đồng hồ FPS
      const m = createFpsMeter(); m.start(); m.sync([{ id: 'L1', el: an.meter, playing: true }]);
      await new Promise(r => setTimeout(r, 2600)); const ms = m.measure(); out.meter = ms.layers[0]; m.stop(); an.destroy();
      return out;
    }, QUAD);
    assert.ok(r.staticFrames >= 1 && r.staticFrames <= 3, 'hình tĩnh + hiệu ứng tĩnh: chỉ vẽ khi đổi, không vẽ liên tục (' + r.staticFrames + ')');
    assert.ok(r.animFrames >= 12 && r.animFrames <= 36, 'hiệu ứng động ≤ ~30 khung/giây (' + r.animFrames + ' khung/giây)');
    assert.ok(r.meter && r.meter.fps != null && r.meter.fps >= 10 && r.meter.fps <= 36, 'đồng hồ FPS đo được số khung hiệu ứng thật qua meter: ' + JSON.stringify(r.meter)); assert.equal(r.meter.bad, false, 'chạy ổn thì không báo chậm');

    // video thật (WebM tự quay trong trang)
    const v = await page.evaluate(async () => {
      const out = {};
      if (typeof MediaRecorder === 'undefined' || !HTMLCanvasElement.prototype.captureStream) { out.skipped = 'không có MediaRecorder'; return out; }
      const url = await new Promise(res => {
        const cv = document.createElement('canvas'); cv.width = 64; cv.height = 36; const x = cv.getContext('2d');
        const rec = new MediaRecorder(cv.captureStream(30), { mimeType: 'video/webm' }), parts = []; rec.ondataavailable = e => parts.push(e.data); rec.onstop = () => res(URL.createObjectURL(new Blob(parts, { type: 'video/webm' })));
        rec.start(); let n = 0; const t = setInterval(() => { x.fillStyle = 'hsl(' + (n * 25) + ',90%,50%)'; x.fillRect(0, 0, 64, 36); if (++n > 40) { clearInterval(t); rec.stop(); } }, 40);
      });
      const wrap = document.getElementById('stage'); wrap.textContent = '';
      const vid = document.createElement('video'); vid.muted = true; vid.loop = true; vid.playsInline = true; vid.autoplay = true; wrap.appendChild(vid);
      const c = sledVfx.attach(vid, wrap, [{ id: 'tinv' }]); vid.src = url; try { await vid.play(); } catch (e) { /* autoplay */ }
      await new Promise(r => setTimeout(r, 1300));
      const t1 = vid.currentTime, f1 = c.stats().frames; await new Promise(r => setTimeout(r, 1000));
      out.attached = !!c; out.frames = c.stats().frames - f1; out.total = c.stats().frames; out.advance = vid.currentTime !== t1 || vid.loop; out.vis = vid.style.visibility; out.dead = c.isDead(); out.fails = c.stats().fails;
      c.drawNow(); const p = c.readPixels(); out.alpha = p.data[3]; out.w = p.w;
      c.destroy(); out.visAfter = vid.style.visibility; out.paused = vid.paused;
      return out;
    });
    if (v.skipped) console.log('vfx-ui-test: bỏ qua phần video thật — ' + v.skipped);
    else {
      assert.ok(v.attached && !v.dead && v.fails === 0, 'video thật: bộ vẽ chạy ổn'); assert.ok(v.total >= 3, 'video thật: có khung hiệu ứng (' + v.total + ')'); assert.ok(v.frames <= 36, 'video thật: ≤ ~30 khung/giây (' + v.frames + ')');
      assert.equal(v.vis, 'hidden', 'video bị giấu nhưng vẫn chạy'); assert.equal(v.paused, false, 'video vẫn đang chạy (giải mã bình thường)'); assert.equal(v.alpha, 255, 'khung hiệu ứng đục'); assert.equal(v.w, 64); assert.equal(v.visAfter, '');
    }
  }

  // ---------------------------------------------------------------- E) lỗi -> tự gỡ
  {
    const r = await page.evaluate(async quad => {
      const wrap = document.getElementById('stage'); const out = {};
      const mk = async () => { wrap.textContent = ''; const im = new Image(); im.src = quad; await im.decode(); wrap.appendChild(im); return im; };
      // 1) vẽ hỏng liên tục -> gỡ sau 3 khung
      let im = await mk(); let fail1 = null; const c1 = sledVfx.attach(im, wrap, [{ id: 'tanim' }], { onFail: r => { fail1 = r; } });
      const orig = WebGL2RenderingContext.prototype.drawArrays; WebGL2RenderingContext.prototype.drawArrays = function () { throw new Error('boom'); };
      await new Promise(r => setTimeout(r, 400)); WebGL2RenderingContext.prototype.drawArrays = orig;
      out.e1 = { dead: c1.isDead(), reason: c1.stats().reason, fail1, vis: im.style.visibility, canvases: wrap.querySelectorAll('canvas').length, count: sledVfx.count() };
      // 2) hai lần lỗi rồi hết -> KHÔNG gỡ (đếm liên tiếp, reset khi vẽ được)
      im = await mk(); let fail2 = null; const c2 = sledVfx.attach(im, wrap, [{ id: 'tanim' }], { onFail: r => { fail2 = r; } });
      let n = 0; WebGL2RenderingContext.prototype.drawArrays = function (...a) { if (n++ < 2) throw new Error('boom ' + n); return orig.apply(this, a); };
      await new Promise(r => setTimeout(r, 500)); WebGL2RenderingContext.prototype.drawArrays = orig;
      out.e2 = { dead: c2.isDead(), fail2, fails: c2.stats().fails, frames: c2.stats().frames, vis: im.style.visibility }; c2.destroy();
      // 3) mất ngữ cảnh WebGL
      im = await mk(); let fail3 = null; const c3 = sledVfx.attach(im, wrap, [{ id: 'tinv' }], { onFail: r => { fail3 = r; } });
      const ext = c3.canvas.getContext('webgl2').getExtension('WEBGL_lose_context'); ext.loseContext(); await new Promise(r => setTimeout(r, 300));
      out.e3 = { dead: c3.isDead(), reason: c3.stats().reason, fail3, vis: im.style.visibility, canvases: wrap.querySelectorAll('canvas').length, count: sledVfx.count() };
      return out;
    }, QUAD);
    assert.ok(r.e1.dead && r.e1.reason === 'error' && r.e1.fail1 === 'error', 'vẽ hỏng 3 khung liên tiếp -> tự gỡ + onFail("error")'); assert.equal(r.e1.vis, '', 'hình gốc hiện lại'); assert.equal(r.e1.canvases, 0); assert.equal(r.e1.count, 0);
    assert.equal(r.e2.dead, false, 'chỉ lỗi 2 lần rồi vẽ được lại -> KHÔNG gỡ'); assert.equal(r.e2.fail2, null); assert.equal(r.e2.fails, 0, 'đếm lỗi liên tiếp được xoá khi vẽ được'); assert.ok(r.e2.frames >= 1); assert.equal(r.e2.vis, 'hidden');
    assert.ok(r.e3.dead && r.e3.reason === 'contextlost' && r.e3.fail3 === 'contextlost', 'mất ngữ cảnh WebGL -> tự gỡ'); assert.equal(r.e3.vis, ''); assert.equal(r.e3.canvases, 0); assert.equal(r.e3.count, 0);

    // 4) nguồn KHÔNG có CORS -> SecurityError -> tự gỡ
    const png = Buffer.from(QUAD.split(',')[1], 'base64');
    const srv = http.createServer((req, res) => { res.writeHead(200, { 'content-type': 'image/png', 'content-length': png.length }); res.end(png); });
    await new Promise(r => srv.listen(0, '127.0.0.1', r));
    const url = 'http://127.0.0.1:' + srv.address().port + '/x.png';
    const sec = await page.evaluate(async url => {
      const wrap = document.getElementById('stage'); wrap.textContent = ''; const im = new Image(); im.src = url; await im.decode(); wrap.appendChild(im);
      let failed = null; const c = sledVfx.attach(im, wrap, [{ id: 'tinv' }], { onFail: r => { failed = r; } });
      await new Promise(r => setTimeout(r, 150));
      return { dead: c.isDead(), reason: c.stats().reason, failed, vis: im.style.visibility, canvases: wrap.querySelectorAll('canvas').length, count: sledVfx.count() };
    }, url);
    srv.close();
    assert.ok(sec.dead && sec.reason === 'security' && sec.failed === 'security', 'nguồn không đọc được (SecurityError) -> tự gỡ'); assert.equal(sec.vis, '', 'hình hiện lại bình thường'); assert.equal(sec.canvases, 0); assert.equal(sec.count, 0);
  }
  await page.context().close();

  // ---------------------------------------------------------------- F) trong tv.html: lớp SMIX
  {
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 } });
    await ctx.addInitScript(() => {
      const h = {}; window.__plan = null;
      window.__emit = (c, d) => (h[c] || []).forEach(f => f(d));
      window.ytp = { on: (c, f) => { (h[c] = h[c] || []).push(f); }, send: () => {}, call: async m => (m === 'kmixRender' ? window.__plan : null) };
      const cv = document.createElement('canvas'); cv.width = cv.height = 64; const x = cv.getContext('2d'); [['#f00', 0, 0], ['#0f0', 32, 0], ['#00f', 0, 32], ['#ff0', 32, 32]].forEach(q => { x.fillStyle = q[0]; x.fillRect(q[1], q[2], 32, 32); });
      window.__quad = cv.toDataURL('image/png');
      window.__mkWebm = () => new Promise(res => {
        const c2 = document.createElement('canvas'); c2.width = 64; c2.height = 36; const y = c2.getContext('2d');
        const rec = new MediaRecorder(c2.captureStream(15), { mimeType: 'video/webm' }), parts = []; rec.ondataavailable = e => parts.push(e.data); rec.onstop = () => res(URL.createObjectURL(new Blob(parts, { type: 'video/webm' })));
        rec.start(); let n = 0; const t = setInterval(() => { y.fillStyle = 'hsl(' + (n * 30) + ',90%,50%)'; y.fillRect(0, 0, 64, 36); if (++n > 20) { clearInterval(t); rec.stop(); } }, 60);
      });
    });
    const tv = await ctx.newPage(); tv.on('pageerror', e => errors.push(String(e)));
    await tv.goto('file://' + path.join(SRC, 'tv.html')); await tv.waitForTimeout(250);
    await tv.evaluate(EFFECTS);
    const quad = await tv.evaluate(() => window.__quad), vurl = await tv.evaluate(() => window.__mkWebm());
    const I = (id, url, extra) => Object.assign({ id, name: id, kind: 'image', path: 'x', loop: true, audio: false, url }, extra || {});
    const Vd = (id, url, extra) => Object.assign({ id, name: id, kind: 'video', path: 'x', loop: true, audio: false, url }, extra || {});
    const lay = (id, index, o) => Object.assign({ id, index, state: 'empty', clip: null, opacity: 1, blend: 'normal', zoneId: '' }, o || {});
    const plan = layers => ({ active: true, maxVideos: 6, layers, skipped: [], playing: 0 });
    const push = p => tv.evaluate(p => window.__emit('kmix-render', p), p);
    const info = () => tv.evaluate(() => {
      const out = {};
      document.querySelectorAll('#kmixbox .kx-layer').forEach(w => {
        const ml = w.querySelector('.mx-layer'), cv = w.querySelectorAll('canvas.mx-vfx'), el = ml && ml.querySelector('video, img'), cs = getComputedStyle(w);
        out[w.dataset.layer] = { vfx: cv.length, inMx: !!(ml && ml.querySelector('canvas.mx-vfx')), vis: el ? el.style.visibility : null, tag: el ? el.tagName : null, z: cs.zIndex, op: cs.opacity, blend: cs.mixBlendMode, clip: ml ? ml.dataset.clip : null, after: !!(el && cv[0] && el.nextSibling === cv[0]) };
      });
      return { layers: out, count: sledVfx.count() };
    });
    const grab = sel => tv.evaluate(sel => new Promise(res => { const c = document.querySelector(sel); const go = () => { const t = document.createElement('canvas'); t.width = c.width; t.height = c.height; const x = t.getContext('2d'); x.drawImage(c, 0, 0); const d = Array.from(x.getImageData(16, 16, 1, 1).data); d[3] ? res(d) : requestAnimationFrame(go); }; setTimeout(() => res([0, 0, 0, 0]), 2500); go(); }), sel);
    const shot = async () => { const b = await tv.screenshot({ clip: { x: 80, y: 80, width: 4, height: 4 } }); const pg = await tv.evaluate(async d => { const im = new Image(); im.src = d; await im.decode(); const c = document.createElement('canvas'); c.width = c.height = 4; const x = c.getContext('2d'); x.drawImage(im, 0, 0); return Array.from(x.getImageData(2, 2, 1, 1).data); }, 'data:image/png;base64,' + b.toString('base64')); return pg; };
    const until = async (fn, ms) => { const t0 = Date.now(); while (Date.now() - t0 < (ms || 4000)) { if (await fn()) return true; await tv.waitForTimeout(80); } return false; };

    // 1) lớp có fx + lớp không fx
    await push(plan([
      lay('a', 0, { state: 'play', clip: I('c1', quad), fx: [{ id: 'tinv' }], opacity: 0.5, blend: 'screen' }),
      lay('b', 1, { state: 'play', clip: I('c2', quad) }),
      lay('c', 2, { state: 'play', clip: Vd('v1', vurl), fx: [{ id: 'tflipx' }, { id: 'tinv' }] })]));
    assert.ok(await until(async () => { const i = await info(); return i.layers.a && i.layers.a.vfx === 1 && i.layers.c && i.layers.c.vfx === 1; }), 'lớp có fx dựng canvas hiệu ứng');
    let i = await info();
    assert.equal(i.layers.a.inMx, true, 'canvas nằm TRONG ô clip (kế thừa độ mờ/blend/vùng/Mapping của lớp)'); assert.equal(i.layers.a.after, true, 'ngay sau phần tử gốc'); assert.equal(i.layers.a.vis, 'hidden', 'phần tử gốc bị giấu');
    assert.equal(i.layers.a.z, '0'); assert.equal(i.layers.a.op, '0.5'); assert.equal(i.layers.a.blend, 'screen', 'blend/độ mờ vẫn ở ô của lớp');
    assert.equal(i.layers.b.vfx, 0, 'lớp không fx KHÔNG có canvas'); assert.equal(i.layers.b.tag, 'IMG'); assert.equal(i.layers.b.vis, '', 'lớp không fx vẫn hiện phần tử gốc như cũ');
    assert.equal(i.layers.c.tag, 'VIDEO'); assert.equal(i.layers.c.vis, 'hidden'); assert.equal(i.count, 2, 'đúng 2 bộ vẽ (lớp a, c)');
    // pixel thật của lớp a (đảo màu): chụp canvas
    await push(plan([lay('a', 0, { state: 'play', clip: I('c1', quad), fx: [{ id: 'tinv' }] })])); await tv.waitForTimeout(500);
    const pxa = await shot();
    await push(plan([lay('a', 0, { state: 'play', clip: I('c1', quad), fx: [{ id: 'tinv' }], opacity: 0.5, blend: 'screen' }), lay('b', 1, { state: 'play', clip: I('c2', quad) }), lay('c', 2, { state: 'play', clip: Vd('v1', vurl), fx: [{ id: 'tflipx' }, { id: 'tinv' }] })])); await tv.waitForTimeout(300);
    assert.ok(near(pxa, [0, 255, 255, 255], 3), 'lớp a thật sự được đảo màu trên màn: ' + pxa);

    // 2) vẽ lại cùng kế hoạch: không dựng lại
    const before = await tv.evaluate(() => document.querySelector('.kx-layer[data-layer="a"] canvas.mx-vfx'));
    await push(plan([lay('a', 0, { state: 'play', clip: I('c1', quad), fx: [{ id: 'tinv' }], opacity: 0.5, blend: 'screen' }), lay('b', 1, { state: 'play', clip: I('c2', quad) }), lay('c', 2, { state: 'play', clip: Vd('v1', vurl), fx: [{ id: 'tflipx' }, { id: 'tinv' }] })]));
    await tv.waitForTimeout(200);
    assert.equal(await tv.evaluate(() => sledVfx.count()), 2, 'cùng kế hoạch: không dựng thêm'); assert.equal(await tv.evaluate(() => document.querySelectorAll('canvas.mx-vfx').length), 2);

    // 3) đổi danh sách fx tại chỗ
    await push(plan([lay('a', 0, { state: 'play', clip: I('c1', quad), fx: [{ id: 'tflipy' }], opacity: 0.5, blend: 'screen' }), lay('b', 1, { state: 'play', clip: I('c2', quad) }), lay('c', 2, { state: 'play', clip: Vd('v1', vurl), fx: [{ id: 'tflipx' }, { id: 'tinv' }] })]));
    await tv.waitForTimeout(250);
    await push(plan([lay('a', 0, { state: 'play', clip: I('c1', quad), fx: [{ id: 'tflipy' }] })])); await tv.waitForTimeout(500);
    const pxb = await shot();
    await push(plan([lay('a', 0, { state: 'play', clip: I('c1', quad), fx: [{ id: 'tflipy' }], opacity: 0.5, blend: 'screen' }), lay('b', 1, { state: 'play', clip: I('c2', quad) }), lay('c', 2, { state: 'play', clip: Vd('v1', vurl), fx: [{ id: 'tflipx' }, { id: 'tinv' }] })])); await tv.waitForTimeout(300);
    assert.ok(near(pxb, BLU, 3), 'đổi fx tại chỗ: lật dọc -> góc trên-trái = lam: ' + pxb); assert.equal(await tv.evaluate(() => sledVfx.count()), 2);

    // 4) đổi clip của lớp có fx: bộ vẽ theo clip mới, không rò
    await push(plan([lay('a', 0, { state: 'play', clip: I('c9', quad), fx: [{ id: 'tflipy' }], opacity: 0.5, blend: 'screen' }), lay('b', 1, { state: 'play', clip: I('c2', quad) }), lay('c', 2, { state: 'play', clip: Vd('v1', vurl), fx: [{ id: 'tflipx' }, { id: 'tinv' }] })]));
    assert.ok(await until(async () => { const x = await info(); return x.layers.a.clip === 'c9' && x.layers.a.vfx === 1 && x.count === 2; }), 'đổi clip: lớp a có đúng 1 canvas theo clip mới, tổng 2 bộ vẽ');
    await tv.waitForTimeout(900);   // chờ lớp cũ bị mixer dọn
    assert.ok(await until(async () => (await info()).layers.a.vfx === 1 && (await info()).count === 2, 3000), 'sau chuyển cảnh không còn canvas của clip cũ');

    // 5) bỏ fx: lớp trở lại <video>/<img> như cũ
    await push(plan([lay('a', 0, { state: 'play', clip: I('c9', quad), opacity: 0.5, blend: 'screen' }), lay('b', 1, { state: 'play', clip: I('c2', quad) }), lay('c', 2, { state: 'play', clip: Vd('v1', vurl), fx: [{ id: 'tflipx' }, { id: 'tinv' }] })]));
    assert.ok(await until(async () => (await info()).layers.a.vfx === 0), 'bỏ fx -> gỡ canvas'); i = await info(); assert.equal(i.layers.a.vis, '', 'phần tử gốc hiện lại'); assert.equal(i.count, 1);

    // 6) id lạ / mục tắt: không dựng
    await push(plan([lay('a', 0, { state: 'play', clip: I('c9', quad), fx: [{ id: 'chua-dang-ky' }, { id: 'tinv', on: false }] }), lay('b', 1, { state: 'play', clip: I('c2', quad) }), lay('c', 2, { state: 'play', clip: Vd('v1', vurl) })]));
    assert.ok(await until(async () => (await info()).count === 0), 'id lạ + mục tắt + lớp c bỏ fx -> không còn bộ vẽ nào'); i = await info(); assert.ok(Object.values(i.layers).every(l => l.vfx === 0 && l.vis === ''), 'mọi lớp hiện phần tử gốc');

    // 7) clip đang tách phông: ưu tiên tách phông, không áp fx
    await push(plan([lay('a', 0, { state: 'play', clip: I('c9', quad, { cfx: { key: { on: true, type: 'color', color: '#00ff00', thresh: 0.18, soft: 0.12, spill: 0.5 } } }), fx: [{ id: 'tinv' }] })]));
    await tv.waitForTimeout(500);
    i = await info(); assert.equal(i.layers.a.vfx, 0, 'đang tách phông -> KHÔNG áp Video FX (ưu tiên tách phông)'); assert.equal(await tv.evaluate(() => document.querySelectorAll('.kx-layer[data-layer="a"] canvas.mx-key').length), 1, 'tách phông vẫn chạy'); assert.equal(i.count, 0);

    // 8) cánh gà: không áp
    await push(plan([lay('a', 0, { state: 'play', clip: I('c9', quad), fx: [{ id: 'tinv' }], wing: { src: { x: 0, y: 0, w: 1, h: 1 }, lead: true, from: 'a' } }), lay('b', 1, { state: 'play', clip: I('c9', quad), fx: [{ id: 'tinv' }], wing: { src: { x: 0, y: 0, w: 1, h: 1 }, lead: false, from: 'a' } })]));
    await tv.waitForTimeout(500); i = await info(); assert.equal(i.count, 0, 'lớp cánh gà không áp Video FX'); assert.ok(Object.values(i.layers).every(l => l.vfx === 0));

    // 9) lớp bị dỡ / xoá lớp / rời SMIX: gỡ sạch
    await push(plan([lay('a', 0, { state: 'play', clip: I('c9', quad), fx: [{ id: 'tinv' }] }), lay('b', 1, { state: 'play', clip: I('c2', quad), fx: [{ id: 'tinv' }] })]));
    assert.ok(await until(async () => (await info()).count === 2)); 
    await push(plan([lay('a', 0, { state: 'empty' }), lay('b', 1, { state: 'play', clip: I('c2', quad), fx: [{ id: 'tinv' }] })]));
    assert.ok(await until(async () => (await info()).count === 1), 'dỡ clip của lớp -> gỡ bộ vẽ của lớp đó');
    await push(plan([lay('b', 0, { state: 'play', clip: I('c2', quad), fx: [{ id: 'tinv' }] })]));
    await tv.waitForTimeout(250); assert.equal((await info()).count, 1, 'xoá lớp a -> không rò bộ vẽ');
    await push({ active: false });
    assert.ok(await until(async () => (await info()).count === 0), 'rời SMIX -> gỡ sạch'); assert.equal(await tv.evaluate(() => document.querySelectorAll('canvas.mx-vfx').length), 0);
    await ctx.close();
  }

  await browser.close(); fs.rmSync(dir, { recursive: true, force: true });
  assert.deepEqual(errors, [], 'không có lỗi trang: ' + errors.join(' | '));
  console.log('vfx-ui-test: OK');
})().catch(e => { console.error(e); process.exit(1); });
