'use strict';
// U12.2b.d.b — nút «+ Hình…» trong trình soạn Template (Chromium thật; trang nạp qua máy chủ http thật để ảnh trong kho tải được;
// main/templates.js THẬT làm bộ não giả; kho ảnh giả trả về PNG thật 200×100):
//  1) nút có mặt, bấm được khi có mẫu, bị khoá khi Phát thử;  2) chọn 1 ảnh -> 1 lớp image đúng tỉ lệ 2:1, được chọn, «đã sửa», đúng 1 bước Hoàn tác, vẽ ra ảnh thật;
//  3) Ctrl+Z / Ctrl+Y;  4) chọn 2 ảnh = 1 bước Hoàn tác, ảnh 2 dời nhẹ;  5) Huỷ hộp chọn file = không đổi gì;  6) lỗi nạp ảnh = báo lỗi, không thêm lớp;
//  7) mẫu gần đầy 40 lớp: chỉ thêm phần còn chỗ + báo;  8) mẫu đủ 40 lớp: không thêm + báo;  9) chỉ gọi đúng lệnh cho phép.
const path = require('path'), fs = require('fs'), http = require('http'), zlib = require('zlib'), assert = require('assert');
const { chromium } = require('playwright');
const { Templates } = require('../main/templates');
const mem = init => { const m = Object.assign({}, init); return { get: (k, d) => (m[k] === undefined ? d : m[k]), set: (k, v) => { m[k] = JSON.parse(JSON.stringify(v)); } }; };
const ALLOWED = ['tplList', 'tplGet', 'tplResolve', 'fontList', 'tplImgPick', 'tplEventGet'];

// PNG thật 200×100 (một màu) tự dựng, không cần thư viện
function crc32(buf) { let c, crc = 0xffffffff; for (let n = 0; n < buf.length; n++) { c = (crc ^ buf[n]) & 0xff; for (let k = 0; k < 8; k++) c = c & 1 ? (c >>> 1) ^ 0xedb88320 : c >>> 1; crc = (crc >>> 8) ^ c; } return (crc ^ 0xffffffff) >>> 0; }
function chunk(type, data) { const len = Buffer.alloc(4); len.writeUInt32BE(data.length); const td = Buffer.concat([Buffer.from(type), data]), crc = Buffer.alloc(4); crc.writeUInt32BE(crc32(td)); return Buffer.concat([len, td, crc]); }
function png(w, h) {
  const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(w, 0); ihdr.writeUInt32BE(h, 4); ihdr[8] = 8; ihdr[9] = 2;
  const row = Buffer.concat([Buffer.from([0]), Buffer.alloc(w * 3, 0x66)]), raw = Buffer.concat(Array.from({ length: h }, () => row));
  return Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), chunk('IHDR', ihdr), chunk('IDAT', zlib.deflateSync(raw)), chunk('IEND', Buffer.alloc(0))]);
}
const IMG = png(200, 100), ID1 = 'I_00aa11bb22', ID2 = 'I_33cc44dd55', ID3 = 'I_66ee77ff88';
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.woff2': 'font/woff2', '.woff': 'font/woff', '.ttf': 'font/ttf', '.png': 'image/png' };

(async () => {
  const root = path.join(__dirname, '..', 'renderer');
  const srv = http.createServer((q, s) => {
    const u = decodeURIComponent(q.url.split('?')[0]);
    if (u.startsWith('/ui/tplimg/')) { if ([ID1, ID2, ID3].includes(u.slice(11))) { s.setHeader('content-type', 'image/png'); return s.end(IMG); } s.statusCode = 404; return s.end('no'); }
    const f = path.join(root, u === '/' ? 'tpl-editor.html' : u);
    if (!f.startsWith(root) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { s.statusCode = 404; return s.end('no'); }
    s.setHeader('content-type', MIME[path.extname(f)] || 'application/octet-stream'); s.end(fs.readFileSync(f));
  });
  await new Promise(r => srv.listen(0, '127.0.0.1', r));
  const base = 'http://127.0.0.1:' + srv.address().port;

  const browser = await chromium.launch(), errors = [], calls = [];
  const T = new Templates(mem({ tplEvent: { chuRe: 'Thành Đạt', coDau: 'Ngọc Quyên', gio: '10:30', ngay: '2026-12-20' } }));
  let pickAnswer = { images: [] };
  const page = await browser.newPage({ viewport: { width: 1280, height: 780 } });
  page.on('pageerror', e => errors.push(String(e))); page.on('dialog', d => { errors.push('dialog: ' + d.message()); d.dismiss(); });
  await page.exposeFunction('__main', async (m, a) => {
    calls.push(m);
    switch (m) {
      case 'tplEventGet': return {}; case 'tplList': return T.list(); case 'tplGet': return T.get(a[0]); case 'tplResolve': return T.resolveDraft(a[0]);
      case 'fontList': return []; case 'tplImgPick': return pickAnswer;
      default: throw new Error('lệnh không được phép: ' + m);
    }
  });
  await page.addInitScript(() => { window.ytp = { on: () => () => {}, send: () => {}, call: (m, a) => window.__main(m, a || []) }; });
  await page.goto(base + '/');
  await page.waitForSelector('#lbox .item'); await page.waitForTimeout(300);
  const wait = ms => page.waitForTimeout(ms);
  const dirty = () => page.evaluate(() => S.dirty), undoN = () => page.evaluate(() => S.hist.sizes().undo), redoN = () => page.evaluate(() => S.hist.sizes().redo);
  const imgs = () => page.evaluate(() => curLayers().filter(l => l.type === 'image').map(l => JSON.parse(JSON.stringify(l))));
  const total = () => page.evaluate(() => curLayers().length);
  const status = () => page.evaluate(() => ({ t: $('status').textContent, bad: $('status').classList.contains('bad') }));
  const click = async answer => { pickAnswer = answer; await page.click('#lImg'); await wait(500); };
  const near = (a, b, m) => assert.ok(Math.abs(a - b) < 0.05, m + ' (được ' + a + ', mong ' + b + ')');

  // 1) nút có mặt; bấm được khi có mẫu; khoá khi Phát thử
  assert.equal(await page.locator('#lImg').count(), 1, 'có nút + Hình…'); assert.equal((await page.locator('#lImg').innerText()).trim(), '+ Hình…');
  assert.equal(await page.locator('#lImg').isDisabled(), false, 'có mẫu thì bấm được');
  await page.evaluate(() => { S.play = true; drawTools(); }); assert.equal(await page.locator('#lImg').isDisabled(), true, 'Phát thử thì khoá');
  await page.evaluate(() => { S.play = false; drawTools(); }); assert.equal(await page.locator('#lImg').isDisabled(), false);
  assert.equal(await dirty(), false); const n0 = await total(), u0 = await undoN();
  console.log('1) nút «+ Hình…»: có mặt, bấm được, khoá khi Phát thử: đạt');

  // 2) chọn 1 ảnh
  await click({ images: [{ id: ID1, name: 'anh-1' }] });
  let L = await imgs(); assert.equal(L.length, 1, 'thêm đúng 1 lớp ảnh'); assert.equal(await total(), n0 + 1);
  const a = L[0]; assert.equal(a.src, ID1); assert.equal(a.type, 'image'); assert.equal(a.x, 50); assert.equal(a.y, 50); assert.equal(a.fit, 'contain');
  near(a.w, 50, 'ảnh ngang 2:1: rộng 50 %'); near((a.w * 16) / (a.h * 9), 2, 'tỉ lệ khung hình theo ảnh thật (đo qua http) = 2:1');
  assert.equal(await page.evaluate(() => S.sel), a.id, 'lớp mới được chọn'); assert.equal(await dirty(), true, 'đã sửa'); assert.equal(await undoN(), u0 + 1, 'đúng 1 bước Hoàn tác');
  assert.equal(await page.locator('#lbox .item[data-id="' + a.id + '"]').count(), 1, 'có trong danh sách lớp');
  assert.ok((await page.locator('#lbox .item[data-id="' + a.id + '"]').innerText()).includes('Hình ảnh'), 'tên «Hình ảnh»');
  await page.waitForFunction(id => { const i = document.querySelector('.tp-l[data-id="' + id + '"] img'); return i && i.complete && i.naturalWidth === 200; }, a.id, { timeout: 5000 });
  assert.equal((await status()).bad, false);
  console.log('2) chọn 1 ảnh: 1 lớp đúng tỉ lệ, được chọn, 1 bước Hoàn tác, vẽ ra ảnh thật: đạt');

  // 3) Hoàn tác / Làm lại
  await page.click('#hit', { position: { x: 5, y: 5 } }).catch(() => {}); await page.keyboard.press('Control+z'); await wait(150);
  assert.equal((await imgs()).length, 0, 'Ctrl+Z gỡ lớp ảnh'); assert.equal(await total(), n0); assert.equal(await redoN(), 1);
  await page.keyboard.press('Control+y'); await wait(150); assert.equal((await imgs()).length, 1, 'Ctrl+Y thêm lại'); assert.equal((await imgs())[0].src, ID1);
  console.log('3) Hoàn tác/Làm lại lớp ảnh: đạt');

  // 4) chọn 2 ảnh một lúc = 1 bước Hoàn tác; ảnh 2 dời nhẹ; id không trùng
  const u1 = await undoN();
  await click({ images: [{ id: ID2, name: 'b' }, { id: ID3, name: 'c' }] });
  L = await imgs(); assert.equal(L.length, 3); assert.equal(await undoN(), u1 + 1, '2 ảnh = 1 bước Hoàn tác');
  const two = L.slice(1); assert.equal(two[0].src, ID2); assert.equal(two[1].src, ID3); near(two[1].x - two[0].x, 3, 'ảnh 2 dời 3 %');
  assert.equal(new Set(L.map(l => l.id)).size, 3, 'id không trùng'); assert.equal(await page.evaluate(() => S.sel), two[1].id, 'chọn lớp cuối');
  assert.ok((await status()).t.includes('2'), 'báo 2 hình: ' + (await status()).t);
  console.log('4) chọn 2 ảnh một lúc: 1 bước Hoàn tác, ảnh 2 dời nhẹ, id không trùng: đạt');

  // 5) Huỷ hộp chọn file
  const t5 = await total(), u5 = await undoN(), sel5 = await page.evaluate(() => S.sel);
  await click({ images: [] }); assert.equal(await total(), t5); assert.equal(await undoN(), u5, 'huỷ không ghi Hoàn tác'); assert.equal(await page.evaluate(() => S.sel), sel5);
  await click(null); assert.equal(await total(), t5, 'trả về rỗng/lạ không lỗi');
  await click({ images: 'bậy' }); assert.equal(await total(), t5);
  assert.equal(await page.locator('#lImg').isDisabled(), false, 'bấm xong nút mở lại');
  console.log('5) Huỷ / trả về lạ: không đổi gì: đạt');

  // 6) lỗi nạp ảnh
  await click({ images: [], error: 'Không đọc được file' }); assert.equal(await total(), t5);
  { const s = await status(); assert.equal(s.bad, true); assert.ok(s.t.includes('Không đọc được file'), s.t); }
  console.log('6) lỗi nạp ảnh: báo lỗi, không thêm lớp: đạt');

  // 7) gần đầy 40 lớp: chỉ thêm phần còn chỗ
  await page.evaluate(() => { const L = curLayers(); let k = 0; while (E.countLayers(S.draft) < maxLayers() - 1) L.push({ id: 'pad' + (k++), type: 'shape', shape: 'rect', x: 5, y: 5, w: 3, h: 3, fill: '#ffffff', stroke: null, strokeW: 0, radius: 0, opacity: 1, rotate: 0 }); drawLayers(); });
  const t7 = await total(), i7 = (await imgs()).length;
  await click({ images: [{ id: ID1, name: 'a' }, { id: ID2, name: 'b' }] });
  assert.equal((await imgs()).length, i7 + 1, 'chỉ còn chỗ cho 1 lớp'); assert.equal(await page.evaluate(() => E.countLayers(S.draft)), await page.evaluate(() => maxLayers()));
  { const s = await status(); assert.equal(s.bad, true, 'báo bị cắt bớt'); assert.ok(/1 hình/.test(s.t), s.t); }
  console.log('7) gần đầy 40 lớp: chỉ thêm phần còn chỗ và báo: đạt');

  // 8) đã đủ 40 lớp: không thêm
  const t8 = await total(), u8 = await undoN();
  await click({ images: [{ id: ID3, name: 'c' }] });
  assert.equal(await total(), t8, 'đủ lớp thì không thêm'); assert.equal(await undoN(), u8, 'không ghi Hoàn tác'); { const s = await status(); assert.equal(s.bad, true); assert.ok(s.t.includes('40'), s.t); }
  console.log('8) đủ 40 lớp: không thêm + báo: đạt');

  // 9) chỉ gọi lệnh được phép; không lỗi trang
  for (const c of calls) assert.ok(ALLOWED.includes(c), 'lệnh lạ: ' + c);
  assert.ok(calls.includes('tplImgPick'));
  assert.deepEqual(errors, [], 'không lỗi trang/hộp thoại: ' + errors.join(' | '));
  console.log('9) chỉ gọi lệnh cho phép, không lỗi trang: đạt');
  await browser.close(); srv.close();
  console.log('tpl-image-add-ui-test: OK');
})().catch(e => { console.error(e); process.exit(1); });
