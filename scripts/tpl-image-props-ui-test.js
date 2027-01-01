'use strict';
// U12.2b.d.b.2 — bảng «Thuộc tính hình ảnh» trong trình soạn Template (Chromium thật, trang nạp qua máy chủ http để ảnh vẽ thật; main/templates.js THẬT làm bộ não giả):
//  1) hiện khi chọn lớp ảnh, ẩn khi chọn chữ/hình/bỏ chọn;  2) giá trị khớp lớp;  3) Cách đặt: đổi object-fit thật, 1 bước Hoàn tác, bấm lại cùng nút không ghi gì;
//  4) Bo góc/Độ mờ/Xoay: gõ số + Enter, kẹp khoảng, dấu phẩy, gõ bậy trả ô về cũ không «đã sửa», vẽ ra đúng (bo góc, độ mờ, xoay);
//  5) kéo thanh liên tục = 1 bước Hoàn tác;  6) Ctrl+Z/Ctrl+Y khi con trỏ đang ở nút trong bảng;  7) Phát thử khoá bảng;  8) chỉ gọi lệnh cho phép, không lỗi trang.
const path = require('path'), fs = require('fs'), http = require('http'), zlib = require('zlib'), assert = require('assert');
const { chromium } = require('playwright');
const { Templates } = require('../main/templates');
const mem = init => { const m = Object.assign({}, init); return { get: (k, d) => (m[k] === undefined ? d : m[k]), set: (k, v) => { m[k] = JSON.parse(JSON.stringify(v)); } }; };
const ALLOWED = ['tplList', 'tplGet', 'tplResolve', 'fontList', 'tplImgPick', 'tplEventGet'];
function crc32(buf) { let c, crc = 0xffffffff; for (let n = 0; n < buf.length; n++) { c = (crc ^ buf[n]) & 0xff; for (let k = 0; k < 8; k++) c = c & 1 ? (c >>> 1) ^ 0xedb88320 : c >>> 1; crc = (crc >>> 8) ^ c; } return (crc ^ 0xffffffff) >>> 0; }
function chunk(type, data) { const len = Buffer.alloc(4); len.writeUInt32BE(data.length); const td = Buffer.concat([Buffer.from(type), data]), crc = Buffer.alloc(4); crc.writeUInt32BE(crc32(td)); return Buffer.concat([len, td, crc]); }
function png(w, h) { const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(w, 0); ihdr.writeUInt32BE(h, 4); ihdr[8] = 8; ihdr[9] = 2; const row = Buffer.concat([Buffer.from([0]), Buffer.alloc(w * 3, 0x66)]), raw = Buffer.concat(Array.from({ length: h }, () => row)); return Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), chunk('IHDR', ihdr), chunk('IDAT', zlib.deflateSync(raw)), chunk('IEND', Buffer.alloc(0))]); }
const IMG = png(200, 100), ID1 = 'I_00aa11bb22';
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.woff2': 'font/woff2', '.woff': 'font/woff', '.ttf': 'font/ttf', '.png': 'image/png' };

(async () => {
  const root = path.join(__dirname, '..', 'renderer');
  const srv = http.createServer((q, s) => {
    const u = decodeURIComponent(q.url.split('?')[0]);
    if (u.startsWith('/ui/tplimg/')) { if (u.slice(11) === ID1) { s.setHeader('content-type', 'image/png'); return s.end(IMG); } s.statusCode = 404; return s.end('no'); }
    const f = path.join(root, u === '/' ? 'tpl-editor.html' : u);
    if (!f.startsWith(root) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { s.statusCode = 404; return s.end('no'); }
    s.setHeader('content-type', MIME[path.extname(f)] || 'application/octet-stream'); s.end(fs.readFileSync(f));
  });
  await new Promise(r => srv.listen(0, '127.0.0.1', r));
  const base = 'http://127.0.0.1:' + srv.address().port;
  const browser = await chromium.launch(), errors = [], calls = [];
  const T = new Templates(mem({ tplEvent: { chuRe: 'Thành Đạt', coDau: 'Ngọc Quyên', gio: '10:30', ngay: '2026-12-20' } }));
  const page = await browser.newPage({ viewport: { width: 1280, height: 780 } });
  page.on('pageerror', e => errors.push(String(e))); page.on('dialog', d => { errors.push('dialog: ' + d.message()); d.dismiss(); });
  await page.exposeFunction('__main', async (m, a) => {
    calls.push(m);
    switch (m) {
      case 'tplEventGet': return {}; case 'tplList': return T.list(); case 'tplGet': return T.get(a[0]); case 'tplResolve': return T.resolveDraft(a[0]);
      case 'fontList': return []; case 'tplImgPick': return { images: [{ id: ID1, name: 'a' }] };
      default: throw new Error('lệnh không được phép: ' + m);
    }
  });
  await page.addInitScript(() => { window.ytp = { on: () => () => {}, send: () => {}, call: (m, a) => window.__main(m, a || []) }; });
  await page.goto(base + '/'); await page.waitForSelector('#lbox .item'); await page.waitForTimeout(300);
  const wait = ms => page.waitForTimeout(ms);
  const dirty = () => page.evaluate(() => S.dirty), undoN = () => page.evaluate(() => S.hist.sizes().undo);
  const visible = sel => page.locator(sel).isVisible();
  const layer = id => page.evaluate(i => JSON.parse(JSON.stringify(curLayers().find(l => l.id === i) || null)), id);
  const near = (a, b, m) => assert.ok(Math.abs(a - b) < 0.06, m + ' (được ' + a + ', mong ' + b + ')');
  const info = await page.evaluate(() => { const L = curLayers(); const t = L.find(l => l.type === 'text'), s = L.find(l => l.type === 'shape'); return { t: t && t.id, s: s && s.id }; });
  const draw = id => page.evaluate(i => { const e = document.querySelector('.tp-l[data-id="' + i + '"]'), im = e && e.querySelector('img'); if (!e) return null; const c = getComputedStyle(e);
    return { op: parseFloat(c.opacity), tf: c.transform, br: parseFloat(c.borderTopLeftRadius) || 0, fit: im ? getComputedStyle(im).objectFit : null }; }, id);

  // 1) ẩn lúc chưa có lớp ảnh; thêm ảnh -> hiện; chọn chữ/hình -> ẩn; chọn lại ảnh -> hiện
  assert.equal(await visible('#imgBox'), false, 'chưa chọn lớp: ẩn');
  await page.click('#lImg'); await wait(600);
  const id = await page.evaluate(() => S.sel); const lay = await layer(id); assert.equal(lay.type, 'image');
  assert.equal(await visible('#imgBox'), true, 'chọn lớp ảnh: có bảng'); assert.equal(await visible('#propBox'), false, 'không lẫn với bảng chữ');
  await page.locator('#lbox .item[data-id="' + info.t + '"]').click(); await wait(80); assert.equal(await visible('#imgBox'), false, 'chọn chữ: ẩn');
  if (info.s) { await page.locator('#lbox .item[data-id="' + info.s + '"]').click(); await wait(80); assert.equal(await visible('#imgBox'), false, 'chọn hình: ẩn'); }
  await page.locator('#lbox .item[data-id="' + id + '"]').click(); await wait(80); assert.equal(await visible('#imgBox'), true, 'chọn lại ảnh: hiện');
  console.log('1) hiện/ẩn bảng theo lớp đang chọn: đạt');

  // 2) giá trị khớp lớp mới thêm
  assert.equal(await page.getAttribute('#imgFit-contain', 'aria-pressed'), 'true'); assert.equal(await page.getAttribute('#imgFit-cover', 'aria-pressed'), 'false');
  assert.equal(await page.inputValue('#imgRadius'), '0'); assert.equal(await page.inputValue('#imgOpacity'), '100'); assert.equal(await page.inputValue('#imgRotate'), '0');
  await page.waitForFunction(i => { const e = document.querySelector('.tp-l[data-id="' + i + '"] img'); return e && e.complete && e.naturalWidth === 200; }, id, { timeout: 5000 });
  const u0 = await undoN(); await page.evaluate(() => { S.dirty = false; });
  console.log('2) giá trị khớp lớp: đạt');

  // 3) Cách đặt
  await page.click('#imgFit-cover'); await wait(150);
  assert.equal((await layer(id)).fit, 'cover'); assert.equal(await page.getAttribute('#imgFit-cover', 'aria-pressed'), 'true'); assert.equal(await page.getAttribute('#imgFit-contain', 'aria-pressed'), 'false');
  assert.equal(await dirty(), true); assert.equal(await undoN(), u0 + 1); assert.equal((await draw(id)).fit, 'cover', 'vẽ object-fit: cover');
  await page.click('#imgFit-fill'); await wait(150); assert.equal((await draw(id)).fit, 'fill'); assert.equal(await undoN(), u0 + 2);
  await page.click('#imgFit-fill'); await wait(100); assert.equal(await undoN(), u0 + 2, 'bấm lại cùng nút không ghi Hoàn tác');
  console.log('3) cách đặt: đổi thật + Hoàn tác: đạt');

  // 4) bo góc / độ mờ / xoay
  const set = async (sel, v) => { await page.fill(sel, v); await page.press(sel, 'Enter'); await wait(130); };
  let u = await undoN();
  await set('#imgRadius', '12,5'); assert.equal((await layer(id)).radius, 12.5); assert.equal(await undoN(), u + 1); assert.ok((await draw(id)).br > 0, 'vẽ bo góc');
  await set('#imgRadius', '500'); assert.equal((await layer(id)).radius, 50, 'kẹp 50'); assert.equal(await page.inputValue('#imgRadius'), '50');
  u = await undoN(); await set('#imgRadius', 'abc'); assert.equal((await layer(id)).radius, 50); assert.equal(await page.inputValue('#imgRadius'), '50', 'gõ bậy trả về cũ'); assert.equal(await undoN(), u, 'không ghi Hoàn tác');
  await set('#imgOpacity', '40'); assert.equal((await layer(id)).opacity, 0.4); near((await draw(id)).op, 0.4, 'vẽ độ mờ 40 %');
  await set('#imgOpacity', '-20'); assert.equal((await layer(id)).opacity, 0, 'kẹp 0'); await set('#imgOpacity', '250'); assert.equal((await layer(id)).opacity, 1, 'kẹp 100 %'); assert.equal(await page.inputValue('#imgOpacity'), '100');
  await set('#imgRotate', '30'); assert.equal((await layer(id)).rotate, 30); assert.notEqual((await draw(id)).tf, 'none', 'vẽ có xoay');
  await set('#imgRotate', '-999'); assert.equal((await layer(id)).rotate, -180, 'kẹp −180'); await set('#imgRotate', '12,5'); assert.equal((await layer(id)).rotate, 12.5); assert.equal(await page.inputValue('#imgRotate'), '12,5');
  u = await undoN(); await page.evaluate(() => { S.dirty = false; }); await set('#imgRotate', 'xx'); assert.equal(await dirty(), false, 'gõ bậy không «đã sửa»'); assert.equal(await undoN(), u);
  console.log('4) bo góc / độ mờ / xoay: gõ số, kẹp, dấu phẩy, gõ bậy, vẽ đúng: đạt');

  // 5) kéo thanh liên tục = 1 bước Hoàn tác
  u = await undoN();
  await page.evaluate(() => { const r = document.getElementById('imgRadiusRange'); for (const v of [3, 6, 9, 12, 15]) { r.value = v; r.dispatchEvent(new Event('input', { bubbles: true })); } });
  await wait(200); assert.equal((await layer(id)).radius, 15); assert.equal(await undoN(), u + 1, 'kéo thanh liên tục gộp 1 bước');
  await page.evaluate(() => { const r = document.getElementById('imgOpacityRange'); for (const v of [90, 70, 50]) { r.value = v; r.dispatchEvent(new Event('input', { bubbles: true })); } });
  await wait(150); assert.equal((await layer(id)).opacity, 0.5); assert.equal(await page.inputValue('#imgOpacity'), '50');
  console.log('5) kéo thanh gộp 1 bước Hoàn tác: đạt');

  // 6) Ctrl+Z / Ctrl+Y khi con trỏ đang ở nút trong bảng
  await page.click('#imgFit-contain'); await wait(120); assert.equal((await layer(id)).fit, 'contain');
  await page.keyboard.press('Control+z'); await wait(150); assert.equal((await layer(id)).fit, 'fill', 'Ctrl+Z trả cách đặt cũ'); assert.equal(await page.getAttribute('#imgFit-fill', 'aria-pressed'), 'true', 'bảng cập nhật theo');
  await page.keyboard.press('Control+y'); await wait(150); assert.equal((await layer(id)).fit, 'contain', 'Ctrl+Y làm lại');
  console.log('6) Ctrl+Z / Ctrl+Y trong bảng: đạt');

  // 7) Phát thử khoá bảng
  await page.evaluate(() => { S.play = true; drawTools(); });
  for (const s of ['#imgFit-cover', '#imgRadius', '#imgOpacity', '#imgRotate', '#imgRadiusRange']) assert.equal(await page.locator(s).isDisabled(), true, 'khoá: ' + s);
  await page.evaluate(() => { S.play = false; drawTools(); }); assert.equal(await page.locator('#imgRadius').isDisabled(), false);
  console.log('7) Phát thử khoá bảng: đạt');

  // 8) lệnh cho phép + không lỗi
  for (const c of calls) assert.ok(ALLOWED.includes(c), 'lệnh lạ: ' + c);
  assert.deepEqual(errors, [], 'không lỗi trang: ' + errors.join(' | '));
  console.log('8) chỉ gọi lệnh cho phép, không lỗi trang: đạt');
  await browser.close(); srv.close();
  console.log('tpl-image-props-ui-test: OK');
})().catch(e => { console.error(e); process.exit(1); });
