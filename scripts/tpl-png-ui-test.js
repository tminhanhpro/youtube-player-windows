'use strict';
// GĐ16.9b — trang vẽ ảnh (renderer/tpl-render.html) trong Chromium thật qua máy chủ /ui/ giả (có font nhúng) + nút "Xuất PNG" của cửa sổ soạn mẫu.
// Phần chụp bằng Electron (capturePage) không chạy được ở đây: test này chụp bằng Playwright đúng như main sẽ chụp (cửa sổ 1920×1080). Ảnh: TPLED_SHOT=1.
const path = require('path'), fs = require('fs'), http = require('http'), assert = require('assert');
const { chromium } = require('playwright');
const { Templates, sanitizeTemplate } = require('../main/templates'), X = require('../main/tplexport');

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

  // ---------- C) U12.4 kiểu tô chữ: ảnh PNG có đúng màu ánh kim / gradient (chữ không bị trong suốt mất)
  {
    const rows = [['solid', { color: '#ff3030' }], ['gold', { shadow: true, edge: true }], ['silver', { shadow: true }], ['rose', { edge: true }], ['grad', { color: '#ff0000', color2: '#0000ff', gradAngle: 90 }]];
    const tpl = sanitizeTemplate({ id: 'paint-test', name: 'Kiểu tô', bg: { type: 'solid', colors: ['#000000'] },
      scenes: [{ layers: rows.map(([pt, o], i) => Object.assign({ id: 'p' + i, type: 'text', text: 'ĐẸP ĐÔI Ễ Ợ', font: 'Anton', size: 15, w: 90, x: 50, y: 10 + i * 20, paint: pt }, o)) }] });
    assert.deepEqual(tpl.scenes[0].layers.map(l => l.paint || 'solid'), rows.map(r => r[0]));
    const page = await newRender(1920, 1080), k = store.put(tpl);
    await page.goto(base + 'tpl-render.html?k=' + k + '&scene=0'); await page.evaluate(() => window.__tplPromise);
    const css = await page.evaluate(() => [...document.querySelectorAll('.tp-t')].map(t => { const c = getComputedStyle(t), r = t.getBoundingClientRect(); return { p: t.dataset.paint, clip: c.webkitBackgroundClip || c.backgroundClip, fill: c.webkitTextFillColor, filter: c.filter, stroke: c.webkitTextStrokeWidth, r: [r.left, r.top, r.width, r.height] }; }));
    assert.deepEqual(css.map(c => c.p), rows.map(r => r[0]));
    assert.notEqual(css[0].clip, 'text'); for (const c of css.slice(1)) assert.equal(c.clip, 'text', c.p + ' dùng background-clip:text');
    assert.ok(/drop-shadow/.test(css[1].filter) && /drop-shadow/.test(css[2].filter) && css[3].filter === 'none', 'bóng theo lựa chọn');
    assert.ok(parseFloat(css[1].stroke) > 0 && parseFloat(css[3].stroke) > 0 && parseFloat(css[2].stroke) === 0, 'viền theo lựa chọn');
    const png = await page.screenshot(); assert.ok(X.isPng(png));
    if (shots) fs.writeFileSync(path.join(shots, 'u12.4-kieu-to-chu-1920x1080.png'), png);
    // đọc điểm ảnh của ảnh chụp: trung bình các điểm có mực trong khung từng dòng (nửa trái / nửa phải cho gradient)
    const avg = await page.evaluate(async ({ b64, boxes }) => {
      const img = new Image(); img.src = 'data:image/png;base64,' + b64; await img.decode();
      const c = document.createElement('canvas'); c.width = img.width; c.height = img.height; const g = c.getContext('2d'); g.drawImage(img, 0, 0);
      const mean = (x, y, w, h) => { const d = g.getImageData(Math.round(x), Math.round(y), Math.round(w), Math.round(h)).data; let n = 0, r = 0, gg = 0, b = 0; for (let i = 0; i < d.length; i += 4) if (d[i] + d[i + 1] + d[i + 2] > 120) { n++; r += d[i]; gg += d[i + 1]; b += d[i + 2]; } return n ? [r / n, gg / n, b / n, n] : [0, 0, 0, 0]; };
      return boxes.map(([x, y, w, h]) => ({ all: mean(x, y, w, h), L: mean(x, y, w / 2, h), R: mean(x + w / 2, y, w / 2, h) }));
    }, { b64: png.toString('base64'), boxes: css.map(c => c.r) });
    const [sol, gold, silv, rose, grad] = avg;
    for (const a of avg) assert.ok(a.all[3] > 3000, 'mỗi dòng có đủ điểm mực (chữ không bị trong suốt): ' + a.all[3]);
    assert.ok(sol.all[0] > 200 && sol.all[1] < 90, 'Một màu = đỏ: ' + sol.all);
    assert.ok(gold.all[0] > gold.all[2] + 60 && gold.all[1] > gold.all[2] + 30, 'Ánh kim vàng ngả vàng: ' + gold.all);
    assert.ok(Math.abs(silv.all[0] - silv.all[2]) < 25 && silv.all[0] > 140, 'Ánh kim bạc trung tính, sáng: ' + silv.all);
    assert.ok(rose.all[0] > rose.all[1] + 25 && rose.all[1] > rose.all[2] - 5, 'Vàng hồng ngả hồng: ' + rose.all);
    assert.ok(grad.L[0] > grad.L[2] + 60 && grad.R[2] > grad.R[0] + 60, 'Gradient trải trên chữ: trái đỏ, phải xanh: ' + grad.L + ' / ' + grad.R);
    await page.close();
    console.log('U12.4 Xuất PNG kiểu tô: một màu / vàng / bạc / vàng hồng / gradient ra đúng màu, bóng + viền theo lựa chọn: đạt');
    // ô Kiểu tô trong cửa sổ soạn: đổi kiểu có Hoàn tác, bản nháp gửi đi Xuất PNG mang theo kiểu tô
    await ed.locator('.stab').first().click(); await wait(100);
    const tIdx = await ed.evaluate(() => curLayers().findIndex(l => l.type === 'text'));
    await ed.evaluate(i => select(curLayers()[i].id), tIdx); await wait(80);
    assert.equal(await ed.locator('#paintBox').isVisible(), true, 'chọn lớp chữ: hiện ô Kiểu tô');
    await ed.selectOption('#paintKind', 'gold'); await wait(200);
    assert.deepEqual(await ed.evaluate(() => { const l = curLayers().find(x => x.id === S.sel); return [l.paint, l.shadow, l.edge]; }), ['gold', true, true]);
    assert.equal(await ed.evaluate(() => document.querySelector('#stage .tp-t[data-paint="gold"]') !== null), true, 'khung soạn vẽ lại bằng ánh kim');
    nextResult = { ok: true, path: 'C:\\z.png', w: 1920, h: 1080 }; await ed.locator('#sPng').click(); await wait(150);
    assert.ok(JSON.stringify(calls[calls.length - 1][0].scenes).includes('"paint":"gold"'), 'Xuất PNG gửi kèm kiểu tô');
    await ed.selectOption('#paintKind', 'grad'); await wait(150); assert.equal(await ed.locator('#paintC2').isVisible(), true, 'gradient: hiện màu thứ hai');
    await ed.keyboard.press('Escape'); await ed.locator('#hUndo').click(); await wait(150);
    assert.equal(await ed.evaluate(() => curLayers().find(x => x.id === S.sel || x.type === 'text').paint), 'gold', 'Hoàn tác về ánh kim vàng');
    await ed.locator('#hUndo').click(); await wait(150);
    assert.equal(await ed.evaluate(i => curLayers()[i].paint, tIdx), undefined, 'Hoàn tác lần nữa về Một màu');
    if (shots) await ed.screenshot({ path: path.join(shots, 'u12.4-o-kieu-to-1280x780.png') });
    console.log('U12.4 ô Kiểu tô trong trình soạn: đổi kiểu, vẽ lại, Xuất PNG mang theo, Hoàn tác: đạt');
  }

  assert.deepEqual(errors, [], 'không lỗi trang: ' + errors.join('\n'));
  await browser.close(); srv.close();
  console.log('tpl-png-ui-test: OK');
})().catch(e => { console.error(e); process.exit(1); });
