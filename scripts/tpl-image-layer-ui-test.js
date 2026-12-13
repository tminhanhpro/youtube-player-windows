'use strict';
// U12.2b.c — lớp `image` vẽ thật trong Chromium (qua máy chủ http thật, như cửa sổ TV/Preview): đúng chỗ/cỡ/fit/bo góc,
// ảnh thiếu (404) và src sai -> ô trống/bỏ lớp, không văng lỗi; hiệu ứng fade chạy trên lớp ảnh.
const path = require('path'), fs = require('fs'), http = require('http'), assert = require('assert');
const { chromium } = require('playwright');
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAIAAAABCAYAAAD0In+KAAAAEklEQVR4nGP4z8Dwn4GBgQEAFAEBAElyoRoAAAAASUVORK5CYII=', 'base64');
const OK = 'I_00aa11bb22', MISSING = 'I_ffffffffff';

(async () => {
  const srv = http.createServer((q, s) => {
    if (q.url === '/') { s.setHeader('content-type', 'text/html'); return s.end('<!doctype html><html><body style="margin:0;background:#222"><div id="box" style="position:fixed;left:0;top:0;width:960px;height:540px"></div></body></html>'); }
    if (q.url === '/tpl.js') { s.setHeader('content-type', 'text/javascript'); return s.end(fs.readFileSync(path.join(__dirname, '..', 'renderer', 'tpl.js'))); }
    if (q.url === '/ui/tplimg/' + OK) { s.setHeader('content-type', 'image/png'); return s.end(PNG); }
    s.statusCode = 404; s.end('no');
  });
  await new Promise(r => srv.listen(0, '127.0.0.1', r));
  const base = 'http://127.0.0.1:' + srv.address().port;
  const browser = await chromium.launch(), errors = [];
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  page.on('pageerror', e => errors.push(String(e)));
  await page.goto(base + '/'); await page.addScriptTag({ url: base + '/tpl.js' });
  const T = (layers, extra) => Object.assign({ id: 'x', name: 'x', group: 'g', bg: { type: 'solid', colors: ['#222222'] }, scenes: [{ ms: 8000, layers }] }, extra || {});
  const apply = (t, o) => page.evaluate(([t2, o2]) => { if (window.tp) window.tp.destroy(); window.tp = createTpl(document.getElementById('box'), o2 || { animate: false }); return window.tp.apply(t2); }, [t, o]);

  // 1) vị trí/cỡ: tâm (25%,40%), rộng 20% khung, cao 25% khung; box 960×540
  await apply(T([{ id: 'i1', type: 'image', src: OK, x: 25, y: 40, w: 20, h: 25, fit: 'cover', radius: 10, opacity: 0.6, rotate: 0 }]));
  await page.waitForFunction(() => { const i = document.querySelector('#box .tp-im'); return i && i.complete; });
  const r = await page.evaluate(() => { const e = document.querySelector('#box .tp-l[data-id="i1"]'), b = e.getBoundingClientRect(), i = e.querySelector('img'), c = getComputedStyle(i);
    const box = document.getElementById('box').getBoundingClientRect(); return { cx: (b.x + b.width / 2 - box.x) / box.width * 100, cy: (b.y + b.height / 2 - box.y) / box.height * 100, w: b.width / box.width * 100, h: b.height / box.height * 100, fit: c.objectFit, op: getComputedStyle(e).opacity, rad: getComputedStyle(e).borderRadius, nat: i.naturalWidth, vis: c.visibility, src: i.getAttribute('src') }; });
  const near = (a, b, tol, m) => assert.ok(Math.abs(a - b) <= tol, m + ' (được ' + a + ', mong ' + b + ')');
  near(r.cx, 25, 0.3, 'tâm x'); near(r.cy, 40, 0.3, 'tâm y'); near(r.w, 20, 0.3, 'rộng'); near(r.h, 25, 0.3, 'cao');
  assert.equal(r.fit, 'cover'); assert.equal(r.op, '0.6'); assert.equal(r.nat, 2, 'ảnh thật đã tải'); assert.equal(r.vis, 'visible'); assert.equal(r.src, '/ui/tplimg/' + OK);
  assert.ok(parseFloat(r.rad) > 0, 'bo góc: ' + r.rad);
  console.log('U12.2b.c vẽ lớp ảnh đúng chỗ/cỡ/fit/độ mờ/bo góc, ảnh thật tải được: đạt');

  // 2) ảnh thiếu trong kho (404): ô trống (ảnh ẩn), không lỗi; src sai: bỏ hẳn lớp
  await apply(T([{ id: 'm1', type: 'image', src: MISSING, x: 50, y: 50, w: 30, h: 30 }, { id: 'bad', type: 'image', src: '../etc/passwd', x: 10, y: 10, w: 10, h: 10 }, { id: 't1', type: 'text', text: 'Xin chào', x: 50, y: 80 }]));
  await page.waitForFunction(() => { const i = document.querySelector('#box .tp-l[data-id="m1"] img'); return i && getComputedStyle(i).visibility === 'hidden'; }, null, { timeout: 5000 });
  assert.equal(await page.locator('#box .tp-l[data-id="m1"]').count(), 1, 'ô giữ chỗ vẫn có');
  assert.equal(await page.locator('#box .tp-l[data-id="bad"]').count(), 0, 'src sai không vẽ');
  assert.equal(await page.locator('#box .tp-t').innerText(), 'Xin chào', 'lớp chữ bên cạnh vẫn vẽ');
  console.log('U12.2b.c ảnh thiếu = ô trống, src sai = bỏ lớp, chữ khác vẫn vẽ: đạt');

  // 3) hiệu ứng fade trên lớp ảnh: lúc đầu trong suốt rồi hiện dần
  await apply(T([{ id: 'a1', type: 'image', src: OK, x: 50, y: 50, w: 30, h: 30, anim: { in: 'fade', delay: 400, dur: 600 } }]), { animate: true });
  const op0 = await page.evaluate(() => parseFloat(getComputedStyle(document.querySelector('#box .tp-l[data-id="a1"]')).opacity));
  await page.waitForTimeout(1500);
  const op1 = await page.evaluate(() => parseFloat(getComputedStyle(document.querySelector('#box .tp-l[data-id="a1"]')).opacity));
  assert.ok(op0 < 0.5 && op1 > 0.95, 'fade: ' + op0 + ' → ' + op1);
  console.log('U12.2b.c hiệu ứng xuất hiện chạy trên lớp ảnh: đạt');

  await browser.close(); srv.close();
  assert.deepStrictEqual(errors, [], 'không có lỗi trang: ' + errors.join('; '));
  console.log('tpl-image-layer-ui-test: OK');
})().catch(e => { console.error(e); process.exit(1); });
