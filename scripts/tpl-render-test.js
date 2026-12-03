'use strict';
// GĐ16.3 — renderer/tpl.js trong Chromium thật: vẽ mẫu đã điền (khung ảo 1920×1080 scale vừa mọi cửa sổ), nền/hoạ tiết, hình, nhiều cảnh,
// hiệu ứng canvas (40–80 hạt, dừng khi ẩn), an toàn chữ (không HTML), chụp ảnh nghiệm thu vào docs/nghiem-thu/.
const path = require('path'), fs = require('fs'), assert = require('assert');
const { chromium } = require('playwright');
const T = require('../main/templates');

const SHOTS = path.join(__dirname, '..', 'docs', 'nghiem-thu');
const SAMPLE = () => ({
  id: 'vuquy-do-hy', name: 'Lễ Vu Quy · Đỏ hỷ', group: 'Vu Quy',
  bg: { type: 'gradient', colors: ['#8e0b13', '#c01822'], pattern: 'dots', overlay: 'sparkle-gold' },
  scenes: [{ ms: 8000, layers: [
    { id: 'l4', type: 'shape', shape: 'frame', stroke: '#e6c675', strokeW: 0.35, x: 50, y: 50, w: 94, h: 90 },
    { id: 'l1', type: 'text', text: 'LỄ VU QUY', font: 'Cormorant', size: 5.2, color: '#e6c675', x: 50, y: 20, w: 80, align: 'center', spacing: 0.12, bold: true },
    { id: 'l2', type: 'text', text: '{chuRe} & {coDau}', font: 'GreatVibes', size: 11, color: '#fff3d6', x: 50, y: 46, w: 90, hideIfEmpty: true, shadow: true },
    { id: 'l3', type: 'text', text: '{gio} · {ngayDL}', size: 3.2, color: '#ffffff', x: 50, y: 72, w: 80 },
    { id: 'l5', type: 'shape', shape: 'line', stroke: '#e6c675', strokeW: 0.2, x: 50, y: 60, w: 40, h: 1 }
  ] }]
});
const FULL = { chuRe: 'Thành Đạt', coDau: 'Ngọc Quyên', gio: '10:30', ngay: '2026-12-20' };
const close = (a, b, tol, msg) => assert.ok(Math.abs(a - b) <= tol, msg + ' (được ' + a + ', mong ' + b + ')');

(async () => {
  const browser = await chromium.launch(), errors = [];
  const page = await browser.newPage({ viewport: { width: 1920, height: 1080 } });
  page.on('pageerror', e => errors.push(String(e))); page.on('dialog', d => { errors.push('dialog: ' + d.message()); d.dismiss(); });
  await page.setContent('<!doctype html><html><body style="margin:0;background:#222"><div id="box" style="position:fixed;left:0;top:0;width:1280px;height:720px"></div></body></html>');
  await page.addScriptTag({ path: path.join(__dirname, '..', 'renderer', 'tpl.js') });
  const mk = (opts) => page.evaluate(o => { if (window.tp) window.tp.destroy(); window.tp = createTpl(document.getElementById('box'), o); return true; }, opts || {});
  const apply = (t) => page.evaluate(t2 => window.tp.apply(t2), t);
  const rect = sel => page.evaluate(s => { const r = document.querySelector(s).getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height, cx: r.x + r.width / 2, cy: r.y + r.height / 2 }; }, sel);
  const size = (w, h) => page.evaluate(([a, b]) => { const e = document.getElementById('box'); e.style.width = a + 'px'; e.style.height = b + 'px'; }, [w, h]);
  const sleep = ms => page.waitForTimeout(ms);

  // 1) tương thích: danh sách font của renderer = FONTS của main
  await mk({});
  assert.deepEqual(await page.evaluate(() => Object.keys(createTpl.FONT_STACK).sort()), [...T.FONTS].sort(), 'FONT_STACK trùng FONTS của main/templates.js');
  assert.deepEqual(await page.evaluate(() => [createTpl.W, createTpl.H]), [1920, 1080]);
  console.log('16.3 danh sách font renderer = main: đạt');

  // 2) vẽ mẫu đã điền: chữ, vị trí, cỡ
  const R = T.resolve(SAMPLE(), FULL);
  assert.equal(await apply(R), true, 'apply xong (font + bố cục)');
  assert.equal(await page.locator('#box .tp-l').count(), 5, '5 lớp');
  assert.equal(await page.locator('#box .tp-t').count(), 3, '3 lớp chữ');
  const texts = await page.evaluate(() => [...document.querySelectorAll('#box .tp-l[data-id]')].map(e => [e.dataset.id, (e.querySelector('.tp-t') || {}).textContent]));
  assert.deepEqual(texts.filter(x => x[1] != null), [['l1', 'LỄ VU QUY'], ['l2', 'Thành Đạt & Ngọc Quyên'], ['l3', '10:30 · ngày 20 tháng 12 năm 2026']]);
  assert.ok(Math.abs((await page.evaluate(() => tp.scale())) - 1280 / 1920) < 1e-6, 'scale = 1280/1920');
  let r = await rect('#box .tp-l[data-id=l1]'); close(r.cx, 640, 1.5, 'l1 giữa ngang'); close(r.cy, 144, 8, 'l1 ở 20% chiều cao'); close(r.w, 0.8 * 1280, 1.5, 'l1 rộng 80%');
  const fs1 = await page.evaluate(() => parseFloat(getComputedStyle(document.querySelector('#box .tp-l[data-id=l1] .tp-t')).fontSize)); close(fs1, 0.052 * 1080, 0.1, 'cỡ chữ 5,2% chiều cao khung ảo');
  r = await rect('#box .tp-l[data-id=l4]'); close(r.w, 0.94 * 1280, 1.5, 'khung rộng 94%'); close(r.h, 0.9 * 720, 1.5, 'khung cao 90%'); close(r.cx, 640, 1.5, 'khung giữa'); close(r.cy, 360, 1.5, 'khung giữa dọc');
  r = await rect('#box .tp-stage'); close(r.w, 1280, 0.5, 'stage vừa 1280'); close(r.h, 720, 0.5, 'stage vừa 720');
  console.log('16.3 vẽ mẫu đã điền (chữ, vị trí, cỡ chữ theo % khung): đạt');

  // 3) vừa mọi cửa sổ (contain), đổi cỡ cửa sổ tự cập nhật; nền phủ kín
  await size(1000, 1000); await sleep(150);
  r = await rect('#box .tp-stage'); close(r.w, 1000, 0.5, '1000×1000: vừa chiều rộng'); close(r.h, 562.5, 0.5, 'chiều cao theo 16:9'); close(r.cy, 500, 0.5, 'căn giữa dọc (viền trên/dưới)');
  assert.ok(Math.abs((await page.evaluate(() => tp.scale())) - 1000 / 1920) < 1e-6);
  let bg = await rect('#box .tp-bg'); assert.deepEqual([bg.w, bg.h], [1000, 1000], 'nền phủ kín cả khi khác 16:9');
  await size(400, 225); await sleep(150); r = await rect('#box .tp-l[data-id=l1]'); close(r.cx, 200, 1, 'ô nhỏ 400×225'); close(r.w, 320, 1);
  await size(1280, 720); await sleep(150);
  console.log('16.3 scale vừa mọi cửa sổ + nền phủ kín + đổi cỡ: đạt');

  // 4) nền + hoạ tiết
  const css = () => page.evaluate(() => { const b = getComputedStyle(document.querySelector('#box .tp-bg')), p = getComputedStyle(document.querySelector('#box .tp-pat')); return { bi: b.backgroundImage, bc: b.backgroundColor, pi: p.backgroundImage, ps: p.backgroundSize }; });
  let c = await css(); assert.ok(/linear-gradient\(160deg/.test(c.bi) && /rgb\(142, 11, 19\)/.test(c.bi) && /rgb\(192, 24, 34\)/.test(c.bi), 'nền gradient 160° hai màu: ' + c.bi); assert.ok(/radial-gradient/.test(c.pi), 'hoạ tiết chấm');
  assert.ok(/^(\d+(\.\d+)?)px (\d+(\.\d+)?)px$/.test(c.ps) && parseFloat(c.ps) > 20 && parseFloat(c.ps) < 40, 'chấm tỉ lệ theo scale (48 × 0,667 = 32px): ' + c.ps);
  const bgOf = async bg => { await apply({ id: 'x', scenes: [{ layers: [] }], bg }); return css(); };
  c = await bgOf({ type: 'solid', colors: ['#112233'], pattern: 'none', overlay: 'none' }); assert.equal(c.bc, 'rgb(17, 34, 51)'); assert.equal(c.bi, 'none'); assert.equal(c.pi, 'none');
  c = await bgOf({ type: 'radial', colors: ['#ffffff', '#000000'] }); assert.ok(/radial-gradient/.test(c.bi));
  for (const p of ['stripes', 'diamonds', 'lines', 'dots']) { c = await bgOf({ colors: ['#222222'], pattern: p }); assert.ok(/gradient/.test(c.pi), 'hoạ tiết ' + p); }
  c = await bgOf({ type: 'gradient', colors: ['javascript:alert(1)', 'url(x)', '#abc'] }); assert.equal(c.bi, 'none', 'màu không phải hex bị bỏ -> còn 1 màu -> nền đặc'); assert.equal(c.bc, 'rgb(170, 187, 204)');
  c = await bgOf({ colors: ['#111111', '#222222'], pattern: 'khong-co' }); assert.equal(c.pi, 'none', 'hoạ tiết lạ -> không vẽ');
  c = await bgOf(undefined); assert.equal(c.bc, 'rgb(0, 0, 0)');
  console.log('16.3 nền đặc/gradient/radial + 4 hoạ tiết + màu lạ bị bỏ: đạt');

  // 5) an toàn: chữ chỉ là textContent, giá trị lạ không lọt CSS/HTML
  await apply(T.resolve({ id: 'sec', name: 'S', scenes: [{ layers: [{ id: 'a', type: 'text', text: '{chuRe}' }, { id: 'b', type: 'text', text: '{coDau}' }] }] }, { chuRe: '<img src=x onerror=alert(1)>', coDau: '<b>đậm</b><script>window.__x=1</script>' }));
  assert.equal(await page.locator('#box img').count(), 0, 'không có thẻ img'); assert.equal(await page.locator('#box b, #box script').count(), 0, 'không có b/script');
  assert.equal(await page.evaluate(() => window.__x), undefined);
  assert.equal(await page.locator('#box .tp-t').first().textContent(), '<img src=x onerror=alert(1)>', 'hiện nguyên chữ');
  await apply({ id: 'evil', scenes: [{ layers: [{ id: 'a', type: 'text', text: 'T', color: 'red;background:url(//x)', font: '"x";}body{display:none', size: 'abc', x: 'zz', align: 'evil', rotate: 'NaN', opacity: 99 }, { id: 'b', type: 'shape', shape: '<svg onload=1>', stroke: 'red' }, { id: 'c', type: 'video' }, null, 5] }] });
  const ev = await page.evaluate(() => { const t = document.querySelector('#box .tp-t'), cs = getComputedStyle(t); return { n: document.querySelectorAll('#box .tp-l').length, color: cs.color, ff: cs.fontFamily, fs: cs.fontSize, ta: cs.textAlign, op: getComputedStyle(t.parentElement).opacity, body: getComputedStyle(document.body).display }; });
  assert.equal(ev.n, 1, 'lớp hình lạ / loại lạ / rác bị bỏ'); assert.equal(ev.color, 'rgb(255, 255, 255)'); assert.ok(/Be Vietnam Pro/.test(ev.ff), 'font lạ -> font mặc định'); assert.equal(ev.fs, '43.2px', 'cỡ chữ sai -> 4% × 1080'); assert.equal(ev.ta, 'center'); assert.equal(ev.op, '1'); assert.equal(ev.body, 'block');
  for (const bad of [null, undefined, 5, 'x', {}, { scenes: [] }, { scenes: 'x' }]) assert.equal(await apply(bad), false, 'mẫu hỏng -> false, không lỗi'); assert.equal(await page.locator('#box .tp-l').count(), 0);
  console.log('16.3 an toàn (textContent, màu/font/số lạ về mặc định, mẫu hỏng không lỗi): đạt');

  // 6) hình: frame/rect/ellipse/line/diamond
  await apply({ id: 'shapes', scenes: [{ layers: [
    { id: 's1', type: 'shape', shape: 'frame', stroke: '#e6c675', x: 20, y: 20, w: 20, h: 20, strokeW: 1 }, { id: 's2', type: 'shape', shape: 'rect', fill: '#ff0000', x: 50, y: 20, w: 20, h: 20, radius: 25 },
    { id: 's3', type: 'shape', shape: 'ellipse', fill: '#00ff00', stroke: '#ffffff', x: 80, y: 20, w: 20, h: 20 }, { id: 's4', type: 'shape', shape: 'line', stroke: '#0000ff', x: 30, y: 60, w: 40, h: 2, strokeW: 0.5 },
    { id: 's5', type: 'shape', shape: 'diamond', fill: '#ffff00', x: 70, y: 60, w: 15, h: 30, rotate: 0 }, { id: 's6', type: 'shape', shape: 'rect', x: 50, y: 90, w: 10, h: 5 }] }], bg: { colors: ['#000000'] } });
  const sh = await page.evaluate(() => [...document.querySelectorAll('#box .tp-l')].map(e => { const g = e.querySelector('svg > *'), r = e.getBoundingClientRect(); return [e.dataset.id, g.tagName, g.getAttribute('fill'), g.getAttribute('stroke'), Math.round(r.width), Math.round(r.height)]; }));
  assert.deepEqual(sh, [['s1', 'rect', 'none', '#e6c675', 256, 144], ['s2', 'rect', '#ff0000', 'none', 256, 144], ['s3', 'ellipse', '#00ff00', '#ffffff', 256, 144], ['s4', 'line', 'none', '#0000ff', 512, 14], ['s5', 'polygon', '#ffff00', 'none', 192, 216], ['s6', 'rect', '#ffffff', 'none', 128, 36]], 'hình đúng loại, màu, kích thước (1280×720); hình không màu -> tô trắng');
  console.log('16.3 5 loại hình (frame/rect/ellipse/line/diamond): đạt');

  // 7) nhiều cảnh: tự lặp theo ms (timeScale để test nhanh), go(), pause/resume
  const two = { id: 'two', bg: { colors: ['#000000'] }, scenes: [{ ms: 1500, layers: [{ id: 'a', type: 'text', text: 'Cảnh một' }] }, { ms: 1500, layers: [{ id: 'b', type: 'text', text: 'Cảnh hai' }] }, { ms: 3000, layers: [{ id: 'c', type: 'text', text: 'Cảnh ba' }] }] };
  await mk({ timeScale: 0.1 }); const seq = []; await page.evaluate(() => { window.__seq = []; tp.root.parentElement.__x = 1; });
  await page.evaluate(() => { window.tp.destroy(); window.tp = createTpl(document.getElementById('box'), { timeScale: 0.1, onScene: i => window.__seq.push(i) }); });
  await apply(two); assert.equal(await page.evaluate(() => [tp.sceneIndex(), tp.sceneCount()]).then(x => x.join('/')), '0/3');
  assert.deepEqual(await page.evaluate(() => [...document.querySelectorAll('#box .tp-scene')].map(s => s.classList.contains('on'))), [true, false, false]);
  await sleep(1100); const seq2 = await page.evaluate(() => window.__seq.slice()); assert.deepEqual(seq2.slice(0, 5), [0, 1, 2, 0, 1], 'chạy 0→1→2→0→1 (150ms, 150ms, 300ms, rồi lặp): ' + seq2.join(','));
  await page.evaluate(() => tp.pause()); const n0 = await page.evaluate(() => window.__seq.length); await sleep(500); assert.equal(await page.evaluate(() => window.__seq.length), n0, 'pause: không đổi cảnh nữa');
  await page.evaluate(() => tp.go(2)); assert.equal(await page.evaluate(() => tp.sceneIndex()), 2); await page.evaluate(() => tp.go(9)); assert.equal(await page.evaluate(() => tp.sceneIndex()), 2, 'go ngoài khoảng bị bỏ');
  await page.evaluate(() => tp.resume()); await sleep(600); assert.ok((await page.evaluate(() => window.__seq.length)) > n0 + 1, 'resume: chạy tiếp');
  await mk({ loop: false, timeScale: 0.1 }); await apply(two); await sleep(500); assert.equal(await page.evaluate(() => tp.sceneIndex()), 0, 'loop:false: đứng ở cảnh 1');
  await mk({ timeScale: 0.1 }); await apply({ id: 'one', scenes: [{ ms: 1500, layers: [] }] }); await sleep(400); assert.equal(await page.evaluate(() => tp.sceneIndex()), 0, '1 cảnh: không đổi');
  console.log('16.3 nhiều cảnh (lặp, go, pause/resume, loop:false): đạt');

  // 8) hiệu ứng canvas: số hạt, độ phân giải, có hình, dừng khi ẩn, dọn khi huỷ
  await mk({ seed: 7 });
  for (const [kind, n] of [['sparkle-gold', 60], ['sparkle-white', 60], ['bokeh', 40], ['petals', 45]]) {
    await apply({ id: 'ov', bg: { colors: ['#220000'], overlay: kind }, scenes: [{ layers: [] }] });
    const info = await page.evaluate(() => tp.overlayInfo()); assert.deepEqual([info.kind, info.count, info.width, info.height], [kind, n, 960, 540], 'hạt/độ phân giải ' + kind); assert.ok(info.count >= 40 && info.count <= 80);
    let lit = 0; for (let i = 0; i < 40 && !lit; i++) { await page.evaluate(() => tp.overlayStep(250)); lit = await page.evaluate(() => { const c = document.querySelector('#box canvas.tp-ov'), d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; let n = 0; for (let i = 3; i < d.length; i += 4) if (d[i] > 8) n++; return n; }); }
    assert.ok(lit > 20, kind + ': có điểm ảnh được vẽ (' + lit + ')');
  }
  await apply({ id: 'ov', bg: { colors: ['#220000'], overlay: 'none' }, scenes: [{ layers: [] }] }); assert.equal(await page.locator('#box canvas').count(), 0, 'overlay none: không có canvas'); assert.equal(await page.evaluate(() => tp.overlayInfo()), null);
  await apply({ id: 'ov', bg: { colors: ['#220000'], overlay: 'lua-chay' }, scenes: [{ layers: [] }] }); assert.equal(await page.locator('#box canvas').count(), 0, 'overlay lạ: không có canvas');
  await apply({ id: 'ov', bg: { colors: ['#220000'], overlay: 'sparkle-gold' }, scenes: [{ layers: [] }] });
  const f0 = await page.evaluate(() => tp.frames()); await sleep(500); const f1 = await page.evaluate(() => tp.frames());
  assert.ok(f1 - f0 >= 8 && f1 - f0 <= 18, 'chạy khoảng 30 fps (500ms ≈ 15 khung, được ' + (f1 - f0) + ')');
  // cửa sổ ẩn -> dừng; hiện lại -> chạy tiếp
  await page.evaluate(() => { Object.defineProperty(document, 'hidden', { configurable: true, get: () => true }); document.dispatchEvent(new Event('visibilitychange')); }); await sleep(120);
  const h0 = await page.evaluate(() => tp.frames()); await sleep(400); assert.equal(await page.evaluate(() => tp.frames()), h0, 'cửa sổ ẩn: dừng vẽ'); assert.equal((await page.evaluate(() => tp.overlayInfo())).running, false);
  await page.evaluate(() => { delete document.hidden; document.dispatchEvent(new Event('visibilitychange')); }); await sleep(400); assert.ok((await page.evaluate(() => tp.frames())) > h0 + 5, 'hiện lại: vẽ tiếp');
  await page.evaluate(() => tp.pause()); const p0 = await page.evaluate(() => tp.frames()); await sleep(300); assert.equal(await page.evaluate(() => tp.frames()), p0, 'pause: dừng hiệu ứng');
  await page.evaluate(() => tp.resume()); await sleep(300); assert.ok((await page.evaluate(() => tp.frames())) > p0, 'resume: chạy lại');
  const f2 = await page.evaluate(() => tp.frames()); await page.evaluate(() => tp.clear()); await sleep(250); assert.equal(await page.evaluate(() => tp.frames()), f2, 'clear: dừng vòng vẽ'); assert.equal(await page.locator('#box canvas').count(), 0);
  await mk({ animate: false, seed: 3 }); await apply({ id: 'ov', bg: { colors: ['#220000'], overlay: 'bokeh' }, scenes: [{ layers: [] }] }); await sleep(300); assert.equal(await page.evaluate(() => tp.frames()), 0, 'animate:false: không tự chạy (cho xuất PNG)');
  console.log('16.3 hiệu ứng canvas (40–80 hạt, ≤960×540, ~30 fps, dừng khi ẩn/pause/clear): đạt');

  // 9) apply liên tiếp: không dồn lớp, promise cũ không báo 'sẵn sàng' sai; huỷ dọn sạch
  await mk({}); await page.evaluate(() => { window.__ready = []; document.getElementById('box').addEventListener('tpl-ready', e => window.__ready.push(e.detail.id)); });
  const both = await page.evaluate(async (a) => { const p1 = tp.apply(Object.assign({}, a, { id: 'a' })), p2 = tp.apply(Object.assign({}, a, { id: 'b' })); return [await p1, await p2]; }, { bg: { colors: ['#333333'] }, scenes: [{ layers: [{ id: 'x', type: 'text', text: 'Hi' }] }] });
  assert.deepEqual(both, [false, true], 'lần apply cũ bị thay thế'); assert.deepEqual(await page.evaluate(() => window.__ready), ['b'], 'chỉ báo sẵn sàng cho mẫu cuối'); assert.equal(await page.locator('#box .tp-l').count(), 1);
  await page.evaluate(() => tp.destroy()); assert.equal(await page.locator('#box *').count(), 0, 'destroy dọn sạch'); await page.evaluate(() => { window.tp = null; });
  console.log('16.3 apply liên tiếp + sự kiện tpl-ready + destroy: đạt');

  // 10) tiếng Việt đủ dấu hiển thị (kiểm tra bố cục; font nhúng + test dấu từng font ở 16.4)
  await mk({}); await apply(T.resolve({ id: 'vn', scenes: [{ layers: [{ id: 'a', type: 'text', text: '{chuRe} & {coDau}\n{boNhaTrai} — {meNhaGai}', size: 6, w: 90 }] }] }, { chuRe: 'Thành Đạt', coDau: 'Ngọc Quyên', boNhaTrai: 'Nguyễn Văn Ước', meNhaGai: 'Trần Thị Thu Hà' }));
  assert.equal(await page.locator('#box .tp-t').textContent(), 'Thành Đạt & Ngọc Quyên\nNguyễn Văn Ước — Trần Thị Thu Hà'); r = await rect('#box .tp-t'); assert.ok(r.h > 2 * 0.06 * 720 * 1.1, 'xuống dòng \\n thành 2 dòng'); assert.ok(r.w <= 0.9 * 1280 + 1);
  console.log('16.3 tiếng Việt + xuống dòng: đạt');

  // 11) ảnh nghiệm thu: mẫu Vu Quy đã điền ở 1920×1080 và 1280×720, cảnh chưa nhập thông tin (lớp hideIfEmpty biến mất)
  fs.mkdirSync(SHOTS, { recursive: true });
  for (const [w, h] of [[1920, 1080], [1280, 720]]) {
    await size(w, h); await mk({ animate: false, seed: 11 }); await apply(R); await page.evaluate(() => { for (let i = 0; i < 30; i++) tp.overlayStep(120); }); await sleep(700);
    await page.locator('#box').screenshot({ path: path.join(SHOTS, 'gd16-tpl-vuquy-' + w + 'x' + h + '.png') });
  }
  await size(1280, 720); await mk({ animate: false, seed: 11 }); await apply(T.resolve(SAMPLE(), {})); await sleep(700);
  assert.equal(await page.locator('#box .tp-t').count(), 2, 'chưa nhập thông tin: lớp {chuRe} & {coDau} biến mất');
  await page.locator('#box').screenshot({ path: path.join(SHOTS, 'gd16-tpl-vuquy-trong-1280x720.png') });
  console.log('16.3 ảnh nghiệm thu: docs/nghiem-thu/gd16-tpl-vuquy-*.png');

  assert.deepEqual(errors, [], 'không có lỗi trang: ' + errors.join(' | '));
  await browser.close();
  console.log('tpl-render-test: OK');
})().catch(e => { console.error(e); process.exit(1); });
