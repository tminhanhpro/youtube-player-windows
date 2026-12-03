'use strict';
// GĐ16.9b — trang vẽ ảnh (renderer/tpl-render.html) trong Chromium thật qua máy chủ /ui/ giả (có font nhúng) + nút "Xuất PNG" của cửa sổ soạn mẫu.
// Phần chụp bằng Electron (capturePage) không chạy được ở đây: test này chụp bằng Playwright đúng như main sẽ chụp (cửa sổ 1920×1080). Ảnh: TPLED_SHOT=1.
const path = require('path'), fs = require('fs'), http = require('http'), assert = require('assert');
const { chromium } = require('playwright');
const { Templates } = require('../main/templates'), X = require('../main/tplexport');

const root = path.join(__dirname, '..', 'renderer');
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.woff': 'font/woff', '.woff2': 'font/woff2', '.json': 'application/json', '.png': 'image/png' };
const mem = init => { const m = Object.assign({}, init); return { get: (k, d) => (m[k] === undefined ? d : m[k]), set: (k, v) => { m[k] = JSON.parse(JSON.stringify(v)); } }; };
const EVENT = { chuRe: 'Thành Đạt', coDau: 'Ngọc Quyên', gio: '10:30', ngay: '2026-12-20', diaDiem: 'Trung tâm tiệc cưới Hoa Sen' };

(async () => {
  const T = new Templates(mem({ tplEvent: EVENT }));
  const srv = http.createServer((q, s) => {
    const u = new URL(q.url, 'http://x'); if (!u.pathname.startsWith('/ui/')) { s.writeHead(404); return s.end(); }
    const f = path.join(root, path.normalize(u.pathname.slice(4))); if (!f.startsWith(root) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { s.writeHead(404); return s.end(); }
    s.writeHead(200, { 'content-type': MIME[path.extname(f)] || 'application/octet-stream', 'cache-control': 'no-store' }); fs.createReadStream(f).pipe(s);
  });
  await new Promise(r => srv.listen(0, '127.0.0.1', r)); const base = 'http://127.0.0.1:' + srv.address().port + '/ui/';
  const browser = await chromium.launch(), errors = [];
  const shots = process.env.TPLED_SHOT ? path.join(__dirname, '..', 'docs', 'nghiem-thu') : null; if (shots) fs.mkdirSync(shots, { recursive: true });
  const store = new X.RenderData(60000);

  // ---------- A) trang vẽ ảnh
  const newRender = async (vw, vh) => {
    const page = await browser.newPage({ viewport: { width: vw, height: vh } });
    page.on('pageerror', e => errors.push(String(e)));
    await page.exposeFunction('__take', async k => store.take(k));
    await page.addInitScript(() => { window.ytp = { on: () => () => {}, send: () => {}, call: (m, a) => (m === 'tplRenderData' ? window.__take(a[0]) : Promise.reject(new Error('lệnh lạ ' + m))) }; });
    return page;
  };
  const filled = id => T.resolved(id);
  const renderScene = async (id, scene, vw, vh) => {
    const page = await newRender(vw || 1920, vh || 1080), k = store.put(filled(id));
    await page.goto(base + 'tpl-render.html?k=' + k + '&scene=' + scene);
    const info = await page.evaluate(() => window.__tplPromise);
    return { page, info, k };
  };

  let { page, info, k } = await renderScene('vuquy-do-hy', 0);
  assert.deepEqual([info.w, info.h, info.scene, info.scale], [1920, 1080, 0, 1], JSON.stringify(info));
  assert.equal(store.take(k), null, 'token đã dùng một lần');
  const txt0 = await page.locator('.tp-scene.on').textContent(); assert.ok(txt0.includes('Thành Đạt & Ngọc Quyên'), 'chữ đã điền: ' + txt0); assert.ok(!/\{[A-Za-z]+\}/.test(txt0), 'không còn chỗ trống chưa điền');
  assert.equal(await page.evaluate(() => getComputedStyle(document.querySelector('.tp-scene.on')).opacity), '1', 'cảnh hiện đủ ngay, không đang mờ dần');
  assert.equal(await page.evaluate(() => getComputedStyle(document.querySelector('.tp-scene.on')).transitionDuration), '0s', 'tắt hiệu ứng mờ để chụp ngay');
  assert.equal(await page.evaluate(() => [...document.querySelectorAll('.tp-scene')].filter(s => getComputedStyle(s).opacity === '1').length), 1, 'chỉ một cảnh hiện');
  assert.equal(await page.evaluate(() => document.fonts.check('32px "Cormorant Garamond"', 'Thành Đạt')), true, 'font nhúng đã nạp (dấu tiếng Việt)');
  const png0 = await page.screenshot(); const sz = X.pngSize(png0); assert.deepEqual(sz, { w: 1920, h: 1080 }); assert.ok(X.isPng(png0));
  if (shots) fs.writeFileSync(path.join(shots, 'gd16-9b-xuat-png-vuquy-canh1-1920x1080.png'), png0);
  console.log('16.9b trang vẽ ảnh: 1920×1080, chữ đã điền, không mờ dần, font nhúng, token một lần, PNG đúng kích thước: đạt');

  // cảnh 2 khác cảnh 1; scene ngoài khoảng bị kẹp
  const r1 = await renderScene('vuquy-do-hy', 1); assert.equal(r1.info.scene, 1); const png1 = await r1.page.screenshot(); assert.ok(!png0.equals(png1), 'ảnh cảnh 2 khác cảnh 1');
  assert.notEqual(await r1.page.locator('.tp-scene.on').textContent(), txt0);
  if (shots) fs.writeFileSync(path.join(shots, 'gd16-9b-xuat-png-vuquy-canh2-1920x1080.png'), png1);
  const r9 = await renderScene('vuquy-do-hy', 99); assert.equal(r9.info.scene, 1, 'cảnh 99 -> cảnh cuối'); const rm = await renderScene('vuquy-do-hy', -3); assert.equal(rm.info.scene, 0);
  console.log('16.9b chọn cảnh: cảnh 2 khác cảnh 1, chỉ số ngoài khoảng bị kẹp: đạt');

  // kết quả giống hệt nhau giữa hai lần vẽ (không có yếu tố ngẫu nhiên) -> ảnh xuất ra ổn định
  const again = await renderScene('vuquy-do-hy', 0); assert.ok((await again.page.screenshot()).equals(png0), 'vẽ hai lần ra đúng cùng một ảnh');
  console.log('16.9b vẽ hai lần ra đúng cùng một ảnh (hiệu ứng nền dùng hạt cố định): đạt');

  // mọi mẫu có sẵn vẽ được, mọi cảnh, có chữ
  for (const t of T.list().builtin) for (let s = 0; s < t.scenes; s++) { const x = await renderScene(t.id, s); assert.equal(x.info.scene, s, t.id); assert.ok((await x.page.locator('.tp-scene.on').textContent()).trim().length > 0, t.id + ' cảnh ' + (s + 1) + ' có chữ'); await x.page.close(); }
  console.log('16.9b cả ' + T.list().builtin.length + ' mẫu có sẵn, mọi cảnh: vẽ được: đạt');

  // cửa sổ nhỏ hơn 1920×1080 vẫn vừa khung (scale), tỉ lệ khác 16:9 không bị hở
  const small = await renderScene('tan-hon-vang', 0, 1280, 720); assert.equal(small.info.scale, 1280 / 1920 > 720 / 1080 ? 720 / 1080 : 1280 / 1920); await small.page.close();

  // token sai / đã dùng: trang báo lỗi, không vẽ gì
  const bad = await newRender(800, 450); await bad.goto(base + 'tpl-render.html?k=khongco&scene=0'); const err = await bad.evaluate(() => window.__tplPromise.then(() => 'ok', e => String(e && e.message || e))); assert.ok(/token hết hạn/.test(err), err);
  assert.equal(await bad.locator('.tp-scene').count(), 0, 'không vẽ gì khi không có dữ liệu');
  console.log('16.9b token sai: báo lỗi rõ, không vẽ gì: đạt');

  // ---------- B) nút Xuất PNG trong cửa sổ soạn
  const calls = [];
  const ed = await browser.newPage({ viewport: { width: 1280, height: 780 } });
  ed.on('pageerror', e => errors.push(String(e))); ed.on('dialog', d => { errors.push('dialog: ' + d.message()); d.dismiss(); });
  let nextResult = { ok: true, path: 'C:\\Anh\\x.png', w: 1920, h: 1080 }, gate = null;
  await ed.exposeFunction('__main', async (m, a) => {
    switch (m) { case 'tplList': return T.list(); case 'tplGet': return T.get(a[0]); case 'tplResolve': return T.resolveDraft(a[0]);
      case 'tplExportPng': calls.push(a); if (gate) await gate; return nextResult; default: throw new Error('lệnh không được phép: ' + m); }
  });
  await ed.addInitScript(() => { window.ytp = { on: () => () => {}, send: () => {}, call: (m, a) => window.__main(m, a || []) }; });
  await ed.goto('file://' + path.join(root, 'tpl-editor.html')); await ed.waitForSelector('#layers .item'); await ed.waitForTimeout(300);
  const wait = ms => ed.waitForTimeout(ms), status = () => ed.locator('#status').textContent();
  assert.equal(await ed.locator('#sPng').isDisabled(), false);
  await ed.locator('#sPng').click(); await wait(150);
  assert.equal(calls.length, 1); const [dr, idx] = calls[0]; assert.equal(idx, 0); assert.equal(dr.id, 'vuquy-do-hy'); assert.equal(dr.name, 'Lễ Vu Quy · Đỏ hỷ'); assert.equal(dr.scenes.length, 2); assert.ok(!('builtin' in dr), 'chỉ gửi các trường của mẫu');
  assert.ok(/Đã xuất ảnh 1920×1080 \(cảnh 1, chữ đã điền theo Thông tin lễ cưới\): C:\\Anh\\x\.png/.test(await status()), await status()); assert.equal(await ed.locator('#status.bad').count(), 0);
  // đang sửa dở: ảnh gồm cả phần sửa (gửi bản nháp chứ không phải mẫu đã lưu) + đúng cảnh đang xem
  await ed.locator('.stab').nth(1).click(); await wait(100); await ed.locator('#layers .item').first().click(); await ed.focus('#hit'); await ed.keyboard.press('Enter'); await ed.keyboard.press('Control+A'); await ed.keyboard.type('Chữ vừa sửa'); await ed.keyboard.press('Control+Enter'); await wait(300);
  await ed.locator('#sPng').click(); await wait(150); const [dr2, idx2] = calls[1]; assert.equal(idx2, 1, 'xuất đúng cảnh đang xem'); assert.ok(JSON.stringify(dr2.scenes).includes('Chữ vừa sửa'), 'xuất cả phần đang sửa chưa lưu');
  assert.equal(await ed.evaluate(() => S.dirty), true, 'xuất ảnh không làm mẫu thành đã lưu / không đổi nhãn');
  // các kết quả lỗi
  for (const [res, re, bad] of [[{ ok: false, reason: 'CANCEL' }, /Đã huỷ, chưa xuất ảnh/, false], [{ ok: false, reason: 'BUSY' }, /Đang xuất một ảnh khác/, true], [{ ok: false, reason: 'INVALID' }, /không hợp lệ/, true],
    [{ ok: false, reason: 'WRITE', path: 'D:\\a.png', message: 'EACCES' }, /Không ghi được file ảnh vào D:\\a\.png/, true], [{ ok: false, reason: 'RENDER', message: 'Vẽ mẫu quá 15 giây' }, /Không xuất được ảnh: Vẽ mẫu quá 15 giây/, true]]) {
    nextResult = res; await ed.locator('#sPng').click(); await wait(120); assert.ok(re.test(await status()), JSON.stringify(res) + ' -> ' + await status()); assert.equal(await ed.locator('#status.bad').count(), bad ? 1 : 0);
  }
  // đang xuất thì nút tắt, xong thì bật lại; lúc phát thử thì khoá
  let release; gate = new Promise(r => { release = r; }); nextResult = { ok: true, path: 'C:\\y.png', w: 1920, h: 1080 };
  await ed.locator('#sPng').click(); await wait(100); assert.equal(await ed.locator('#sPng').isDisabled(), true, 'đang xuất: nút tắt'); assert.ok(/Đang chọn nơi lưu ảnh cảnh 2/.test(await status()), await status());
  const n = calls.length; await ed.evaluate(() => document.getElementById('sPng').click()); assert.equal(calls.length, n, 'bấm chồng không gửi lệnh thứ hai'); release(); gate = null; await wait(150); assert.equal(await ed.locator('#sPng').isDisabled(), false);
  await ed.locator('#sPlay').click(); await wait(60); assert.equal(await ed.evaluate(() => getComputedStyle(document.getElementById('sPng')).pointerEvents), 'none', 'lúc phát thử khoá nút'); const n2 = calls.length; await ed.evaluate(() => document.getElementById('sPng').click()); assert.equal(calls.length, n2, 'lúc phát thử không xuất'); await ed.keyboard.press('Escape');
  if (shots) await ed.screenshot({ path: path.join(shots, 'gd16-9b-tpl-editor-xuat-png-1280x780.png') });
  console.log('16.9b nút Xuất PNG: gửi bản nháp + đúng cảnh, báo kết quả / huỷ / các lỗi, tắt khi đang xuất và khi phát thử: đạt');

  assert.deepEqual(errors, [], 'không lỗi trang: ' + errors.join('\n'));
  await browser.close(); srv.close();
  console.log('tpl-png-ui-test: OK');
})().catch(e => { console.error(e); process.exit(1); });
