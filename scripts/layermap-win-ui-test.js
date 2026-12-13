'use strict';
// U6.5 thêm mục 5c (tab Viền màu) và 5d (tab Input Mapping, khung hình tĩnh từ hình/video thật, kéo khung).
// U6.4 thêm mục 5b: tab «Cắt mép · Bo góc» (thanh cắt, bo góc, dính mép khung, xem trước, lớp khoá).
// U6.3 — hộp thoại Mapping (renderer/layermap.html) trong Chromium, main giả: mở đúng lớp theo ?layer=, lớp chưa có Mapping hiện nút Bật (hộp phủ kín khung),
// ô số X/Y/Rộng/Cao (Enter áp, bỏ xoay + góc), 7 nút căn, thanh trượt % (giữ tỉ lệ), xoay, ↺ từng mục, Reset tất cả (bấm hai lần), lưới Output, lớp khoá, số sai,
// canvas tuỳ chỉnh/Tự động, rời SMIX thì đóng, Xong/Esc đóng, không lỗi JS. Mọi ghi đi qua kmixLayerSet({ map }) (main thật kiểm lại, ở kmix-test).
const { chromium } = require('playwright');
const path = require('path'), assert = require('assert');

(async () => {
  const browser = await chromium.launch(), errors = [];
  const page = await browser.newPage({ viewport: { width: 900, height: 760 } });
  page.on('pageerror', e => errors.push(String(e)));
  const os = require('os'), fs = require('fs'), cp = require('child_process');
  const vid = path.join(os.tmpdir(), 'lm-ui-still-' + process.pid + '.webm');
  const hasVid = (() => { try { const r = cp.spawnSync('ffmpeg', ['-y', '-loglevel', 'error', '-f', 'lavfi', '-i', 'testsrc=size=320x160:rate=10:duration=2', '-c:v', 'libvpx', '-b:v', '200k', vid]); return r.status === 0 && fs.existsSync(vid); } catch (e) { return false; } })();
  await page.addInitScript(() => {
    const h = {}; window.__emit = (c, d) => (h[c] || []).forEach(f => f(d)); window.__calls = []; window.__closed = 0; window.close = () => { window.__closed++; };
    window.__plan = { layers: [] }; window.__mode = 'SMIX'; window.__led = { effective: { canvas: { mode: 'custom', w: 1920, h: 1080 } } }; window.__grid = false;
    window.__st = { layers: [{ id: 'A', name: 'Lớp 1' }, { id: 'B', name: 'Lớp 2', map: { x: 100, y: 50, w: 400, h: 200, rot: 30, corners: [20, 0, 380, 0, 400, 200, 0, 200] } }, { id: 'C', name: 'Lớp 3', locked: true, map: { x: 0, y: 0, w: 100, h: 100 } }] };
    const view = () => JSON.parse(JSON.stringify(window.__st));
    window.ytp = {
      on: (c, f) => { (h[c] = h[c] || []).push(f); }, send: () => {},
      call: async (m, a) => {
        window.__calls.push([m, a]);
        if (m === 'getMode') return window.__mode;
        if (m === 'getLedOutput') return window.__led;
        if (m === 'kmixGet') return view();
        if (m === 'kmixRender') return window.__plan;
        if (m === 'layerMapGrid') return window.__grid;
        if (m === 'layerMapGridSet') { window.__grid = !!a[0]; return window.__grid; }
        if (m === 'kmixLayerSet') {   // giống main/kmix.js layerSet: khoá -> LOCKED; map null = bỏ; map hỏng -> INVALID
          const l = window.__st.layers.find(x => x.id === a[0]); if (!l) return { reason: 'NOTFOUND' };
          if (l.locked) return { reason: 'LOCKED' };
          if (a[1].map === null) delete l.map; else { const mp = window.LayerMap.normMap(a[1].map); if (!mp) return { reason: 'INVALID' }; l.map = mp; }
          setTimeout(() => window.__emit('kmix', view()), 0); return { reason: null, layer: l };
        }
        return null;
      }
    };
  });
  const url = id => 'file://' + path.join(__dirname, '..', 'renderer', 'layermap.html') + (id ? '?layer=' + id : '');
  const sets = () => page.evaluate(() => window.__calls.filter(c => c[0] === 'kmixLayerSet').map(c => c[1]));
  const lastSet = async () => { const s = await sets(); return s[s.length - 1]; };
  const clear = () => page.evaluate(() => { window.__calls.length = 0; });
  const st = () => page.evaluate(() => JSON.parse(JSON.stringify(window.__st)));
  const until = async (fn, ms) => { const t0 = Date.now(); for (;;) { const v = await fn(); if (v) return v; if (Date.now() - t0 > (ms || 4000)) return false; await page.waitForTimeout(50); } };
  const val = id => page.$eval('#' + id, e => e.value);
  const near = (a, b, e, m) => assert.ok(Math.abs(a - b) <= (e || 0.01), (m || '') + ' ' + a + ' != ' + b);
  const type = async (id, text) => { await page.fill('#' + id, text); };

  // 1) mở lớp theo ?layer=B: có Mapping -> thấy form, số đúng, danh sách lớp có đủ 3 lớp, lớp có map đánh dấu ▭
  await page.goto(url('B')); await until(async () => (await val('nX')) !== '');
  assert.equal(await page.$eval('#laySel', e => e.value), 'B'); assert.equal(await page.$$eval('#laySel option', o => o.length), 3); assert.ok((await page.$$eval('#laySel option', o => o.map(x => x.textContent))).join('|').includes('▭'));
  assert.equal(await page.$eval('#form', e => e.hidden), false); assert.equal(await page.$eval('#empty', e => e.hidden), true);
  assert.deepEqual([await val('nX'), await val('nY'), await val('nW'), await val('nH')], ['100', '50', '400', '200']);
  assert.ok((await page.textContent('#canvasInfo')).includes('1920×1080'));
  // thanh trượt = % khung: x 100/1920 = 5,2 %, w 400/1920 = 20,8 %, xoay 30°
  assert.equal(await val('sX'), '5.2'); assert.equal(await val('sW'), '20.8'); assert.equal(await val('sR'), '30'); assert.ok((await page.textContent('#vR')).includes('30'));
  assert.equal(await page.$$eval('[data-al]', b => b.length), 7, '7 nút căn'); assert.equal(await page.$$eval('.tab', t => t.length), 4); assert.equal(await page.$$eval('.tab:not(:disabled)', t => t.length), 4, 'U6.5: cả 4 tab dùng được'); assert.equal(await page.$eval('#formCrop', e => e.hidden), true, 'mở ra ở tab Vị trí'); assert.equal(await page.$eval('#tabPos', e => e.getAttribute('aria-selected')), 'true');

  // 2) ô số + Enter: đặt hộp thẳng (bỏ xoay và 4 góc)
  await clear(); await type('nX', '200'); await page.press('#nX', 'Enter');
  await until(async () => (await sets()).length >= 1);
  let m = (await lastSet())[1].map; assert.deepEqual([m.x, m.y, m.w, m.h], [200, 50, 400, 200]); assert.equal(m.rot, undefined, 'Enter bỏ xoay'); assert.equal(m.corners, undefined, 'Enter bỏ 4 góc');
  assert.equal((await lastSet())[0], 'B'); assert.equal((await sets()).length, 1, 'một lệnh cho một lần Enter');
  assert.equal(await val('nX'), '200', 'ô vẫn hiện số vừa áp'); assert.equal(await val('sR'), '0', 'thanh xoay về 0');
  // gõ nhiều ô rồi Enter ở ô cuối: áp cả bốn
  await clear(); await type('nX', '10'); await type('nY', '20'); await type('nW', '640'); await type('nH', '360'); await page.press('#nH', 'Enter');
  await until(async () => (await sets()).length >= 1); m = (await lastSet())[1].map; assert.deepEqual([m.x, m.y, m.w, m.h], [10, 20, 640, 360]);
  // số sai: không gửi gì, ô đỏ, báo lỗi; số phẩy thập phân kiểu Việt chấp nhận
  await clear(); await type('nW', 'abc'); await page.press('#nW', 'Enter'); await page.waitForTimeout(150);
  assert.equal((await sets()).length, 0, 'số sai không gửi'); assert.equal(await page.$eval('#nW', e => e.classList.contains('bad')), true); assert.ok((await page.textContent('#msg')).includes('không hợp lệ'));
  await type('nW', '0'); await page.press('#nW', 'Enter'); await page.waitForTimeout(100); assert.equal((await sets()).length, 0, 'Rộng 0 không hợp lệ');
  await type('nW', '500,5'); await type('nX', '0'); await page.press('#nW', 'Enter'); await until(async () => (await sets()).length >= 1); m = (await lastSet())[1].map; assert.equal(m.w, 500.5, 'dấu phẩy = thập phân'); assert.equal(await page.$eval('#nW', e => e.classList.contains('bad')), false);

  // 3) 7 nút căn (khung 1920×1080; hộp 500,5×360)
  const al = async (k) => { await clear(); await page.click('[data-al="' + k + '"]'); await until(async () => (await sets()).length >= 1); return (await lastSet())[1].map; };
  m = await al('left'); assert.equal(m.x, 0); m = await al('right'); near(m.x, 1920 - 500.5); m = await al('centerH'); near(m.x, (1920 - 500.5) / 2);
  m = await al('top'); assert.equal(m.y, 0); m = await al('bottom'); assert.equal(m.y, 1080 - 360); m = await al('centerV'); near(m.y, 360);
  m = await al('middle'); near(m.x, (1920 - 500.5) / 2); near(m.y, 360);

  // 4) thanh trượt: Ngang/Dọc theo % khung; Rộng % giữ tỉ lệ (mặc định bật) rồi tắt thì chỉ đổi rộng
  const slide = async (id, v) => { await clear(); await page.$eval('#' + id, (e, x) => { e.value = String(x); e.dispatchEvent(new Event('input', { bubbles: true })); }, v); await until(async () => (await sets()).length >= 1); await page.waitForTimeout(80); return (await lastSet())[1].map; };
  m = await slide('sX', 50); near(m.x, 960); m = await slide('sY', 25); near(m.y, 270);
  await page.click('#bEnable').catch(() => {});   // chưa hiện (lớp B đã có map): bỏ qua
  m = await slide('sW', 50); near(m.w, 960); near(m.h, 360 * (960 / 500.5), 0.5, 'giữ tỉ lệ: cao đi theo'); const ratio = m.w / m.h;
  m = await slide('sH', 25); near(m.h, 270); near(m.w / m.h, ratio, 0.01, 'đổi cao: rộng đi theo, tỉ lệ giữ');
  await page.uncheck('#keep'); const hBefore = m.h; m = await slide('sW', 100); near(m.w, 1920); near(m.h, hBefore, 0.01, 'tắt giữ tỉ lệ: cao không đổi');
  m = await slide('sR', 45); assert.equal(m.rot, 45); assert.equal(await val('sR'), '45'); m = await slide('sR', 0); assert.equal(m.rot, undefined, '0° bỏ xoay');
  // kéo thanh trượt liên tục: nhiều sự kiện input nhưng thứ tự lệnh đúng và giá trị cuối cùng thắng
  await clear(); await page.$eval('#sX', e => { for (let v = 0; v <= 30; v += 1) { e.value = String(v); e.dispatchEvent(new Event('input', { bubbles: true })); } });
  await until(async () => { const s = await sets(); return s.length >= 1 && Math.abs(s[s.length - 1][1].map.x - 576) < 0.5; }); assert.ok((await sets()).length <= 31); near((await st()).layers[1].map.x, 576, 0.5, 'giá trị cuối cùng được lưu');

  // 5) ↺ từng mục
  await clear(); await page.click('.sec .rst[data-rst="x"]'); await until(async () => (await sets()).length >= 1); assert.equal((await lastSet())[1].map.x, 0);
  await page.click('#form .sl .rst[data-rst="rot"]'); await page.waitForTimeout(100);
  await slide('sR', 20); await clear(); await page.click('#form .sl .rst[data-rst="rot"]'); await until(async () => (await sets()).length >= 1); assert.equal((await lastSet())[1].map.rot, undefined);
  await clear(); await page.click('.sec .rst[data-rst="w"]'); await until(async () => (await sets()).length >= 1); assert.equal((await lastSet())[1].map.w, 1920); await clear(); await page.click('.sec .rst[data-rst="h"]'); await until(async () => (await sets()).length >= 1); assert.equal((await lastSet())[1].map.h, 1080);

  // 5b) U6.4 — tab «Cắt mép · Bo góc»
  const keepB = await page.evaluate(() => JSON.parse(JSON.stringify(window.__st.layers[1].map)));
  const putB = async mp => { await page.evaluate(x => { window.__st.layers[1].map = x; window.__emit('kmix', JSON.parse(JSON.stringify(window.__st))); }, mp); await page.waitForTimeout(250); };
  await putB({ x: -100, y: 0, w: 400, h: 200 });
  await page.click('#tabCrop'); assert.equal(await page.$eval('#formCrop', e => e.hidden), false); assert.equal(await page.$eval('#form', e => e.hidden), true, 'đổi tab: ẩn form Vị trí'); assert.equal(await page.$eval('#tabCrop', e => e.getAttribute('aria-selected')), 'true'); assert.equal(await page.$eval('#tabPos', e => e.getAttribute('aria-selected')), 'false');
  assert.deepEqual([await val('cL'), await val('cT'), await val('cR'), await val('cB'), await val('rad')], ['0', '0', '0', '0', '0']); assert.equal(await page.$eval('#rad', e => e.max), '100', 'bo góc tối đa = nửa cạnh ngắn (200/2)');
  // xem trước: hộp đúng chỗ trong khung 1920×1080 (x = −100 → −5,2083 %)
  const pvPos = await page.$eval('#pvFill', e => ({ l: parseFloat(e.style.left), w: parseFloat(e.style.width), t: parseFloat(e.style.top), h: parseFloat(e.style.height), clip: e.style.clipPath })); near(pvPos.l, -100 / 1920 * 100, 0.01); near(pvPos.w, 400 / 1920 * 100, 0.01); assert.ok(pvPos.clip === 'none' || pvPos.clip === '', 'chưa cắt: chưa có clip-path');
  m = await slide('cL', 10); assert.deepEqual(m.crop, { l: 0.1, t: 0, r: 0, b: 0 }); assert.deepEqual([m.x, m.y, m.w, m.h], [-100, 0, 400, 200], 'cắt mép không đổi vị trí/cỡ'); assert.ok((await page.textContent('#vcL')).includes('10'));
  m = await slide('cT', 25); assert.deepEqual(m.crop, { l: 0.1, t: 0.25, r: 0, b: 0 }, 'cộng dồn các cạnh');
  m = await slide('cR', 85); assert.equal(m.crop.l, 0.1); near(m.crop.r, 0.8, 1e-6, 'Trái+Phải ≤ 90 %: cạnh vừa kéo bị hạ'); await until(async () => (await val('cR')) === '80'); assert.equal(await val('cR'), '80', 'thanh trượt trở về giá trị hợp lệ');
  m = await slide('rad', 30); assert.equal(m.radius, 30); assert.ok((await page.textContent('#vrad')).includes('30'));
  const pvClip = await page.$eval('#pvFill', e => e.style.clipPath); assert.ok(pvClip.includes('inset') && pvClip.includes('round'), 'xem trước: có cắt + bo góc: ' + pvClip);
  // ↺ từng mục
  await clear(); await page.click('[data-crst="l"]'); await until(async () => (await sets()).length >= 1); m = (await lastSet())[1].map; assert.equal(m.crop.l, 0); assert.equal(m.crop.t, 0.25, 'chỉ đúng cạnh trái về 0'); assert.equal(m.radius, 30);
  await clear(); await page.click('[data-crst="radius"]'); await until(async () => (await sets()).length >= 1); m = (await lastSet())[1].map; assert.equal(m.radius, undefined); assert.ok(m.crop, '↺ bo góc không đụng cắt mép');
  // dính mép khung: x = −100 → chỉ «trái» và «cả 4» dùng được
  await putB({ x: -100, y: 0, w: 400, h: 200 });
  assert.equal(await page.$eval('[data-cut="l"]', e => e.disabled), false); assert.equal(await page.$eval('[data-cut="all"]', e => e.disabled), false); for (const k of ['t', 'r', 'b']) assert.equal(await page.$eval('[data-cut="' + k + '"]', e => e.disabled), true, 'cạnh ' + k + ' không tràn -> mờ');
  await clear(); await page.click('[data-cut="l"]'); await until(async () => (await sets()).length >= 1); m = (await lastSet())[1].map; near(m.crop.l, 0.25, 1e-6, 'cắt đúng phần tràn'); near(m.x + m.crop.l * m.w, 0, 1e-6, 'mép hình dính mép khung');
  // hộp xoay: không có cạnh thẳng -> mọi nút dính mép mờ
  await putB({ x: -100, y: 0, w: 400, h: 200, rot: 30 }); for (const k of ['l', 't', 'r', 'b', 'all']) assert.equal(await page.$eval('[data-cut="' + k + '"]', e => e.disabled), true, 'xoay: ' + k + ' mờ');
  // tràn cả 4 phía
  await putB({ x: -50, y: -40, w: 2100, h: 1200 }); assert.equal(await page.$eval('[data-cut="all"]', e => e.disabled), false); await clear(); await page.click('[data-cut="all"]'); await until(async () => (await sets()).length >= 1); m = (await lastSet())[1].map;
  near(m.x + m.crop.l * m.w, 0, 0.01); near(m.y + m.crop.t * m.h, 0, 0.01); near(m.x + m.w - m.crop.r * m.w, 1920, 0.01); near(m.y + m.h - m.crop.b * m.h, 1080, 0.01);
  // Bỏ cắt mép và bo góc: giữ vị trí, cỡ
  await putB({ x: 5, y: 6, w: 400, h: 200, crop: { l: 0.1, t: 0, r: 0, b: 0 }, radius: 12 }); assert.equal(await page.$eval('#bCropClear', e => e.disabled), false);
  await clear(); await page.click('#bCropClear'); await until(async () => (await sets()).length >= 1); m = (await lastSet())[1].map; assert.equal(m.crop, undefined); assert.equal(m.radius, undefined); assert.deepEqual([m.x, m.y, m.w, m.h], [5, 6, 400, 200]); await until(async () => await page.$eval('#bCropClear', e => e.disabled));
  // lớp khoá (C): tab Cắt mép mờ hết, kéo thanh vẫn bị main từ chối (LOCKED)
  await page.selectOption('#laySel', 'C'); await until(async () => (await page.textContent('#msg')).includes('khoá')); assert.equal(await page.$eval('#cL', e => e.disabled), true); assert.equal(await page.$eval('#rad', e => e.disabled), true); assert.equal(await page.$eval('[data-cut="all"]', e => e.disabled), true); assert.equal(await page.$eval('#bCropClear', e => e.disabled), true);
  await page.selectOption('#laySel', 'B'); await page.click('#tabPos'); assert.equal(await page.$eval('#form', e => e.hidden), false); assert.equal(await page.$eval('#formCrop', e => e.hidden), true, 'về tab Vị trí');
  await putB(keepB);

  // 5c) tab Viền màu: kéo độ dày, chọn màu, bỏ viền, ↺, xem trước, lớp khoá
  await putB({ x: 100, y: 50, w: 400, h: 200 }); await page.click('#tabBorder');
  assert.equal(await page.$eval('#formBorder', e => e.hidden), false); assert.equal(await page.$eval('#form', e => e.hidden), true); assert.equal(await page.$eval('#formCrop', e => e.hidden), true); assert.equal(await page.$eval('#tabBorder', e => e.getAttribute('aria-selected')), 'true');
  assert.equal(await val('bdW'), '0'); assert.ok((await page.textContent('#vbdW')).includes('Không viền')); assert.equal(await page.$eval('#bBdClear', e => e.disabled), true, 'chưa có viền: nút Bỏ viền mờ');
  await clear(); await page.$eval('#bdW', e => { e.value = '12'; e.dispatchEvent(new Event('input', { bubbles: true })); }); await until(async () => (await sets()).length >= 1);
  m = (await lastSet())[1].map; assert.deepEqual(m.border, { w: 12, color: '#ffffff' }); assert.deepEqual([m.x, m.y, m.w, m.h], [100, 50, 400, 200], 'viền không đụng vị trí cỡ'); await until(async () => (await page.textContent('#vbdW')).includes('12'));
  await clear(); await page.click('[data-bc="#ff1744"]'); await until(async () => (await sets()).length >= 1); m = (await lastSet())[1].map; assert.deepEqual(m.border, { w: 12, color: '#ff1744' }, 'chọn màu giữ độ dày'); await until(async () => (await page.$eval('[data-bc="#ff1744"]', e => e.getAttribute('aria-pressed'))) === 'true'); assert.equal(await val('bdColor'), '#ff1744'); assert.equal(await page.textContent('#vbdC'), '#ff1744');
  await clear(); await page.$eval('#bdColor', e => { e.value = '#00aa55'; e.dispatchEvent(new Event('input', { bubbles: true })); }); await until(async () => (await sets()).length >= 1); assert.deepEqual((await lastSet())[1].map.border, { w: 12, color: '#00aa55' }, 'ô chọn màu tuỳ ý');
  // xem trước: khung con có viền đúng màu, đúng độ dày thu nhỏ (≥ 1 px)
  const bd = await page.$eval('#pvBBd > div', e => { const c = getComputedStyle(e); return { w: parseFloat(c.borderTopWidth), color: c.borderTopColor }; }); assert.ok(bd.w >= 1 && bd.color === 'rgb(0, 170, 85)', 'xem trước vẽ viền: ' + JSON.stringify(bd));
  await clear(); await page.click('[data-brst="color"]'); await until(async () => (await sets()).length >= 1); assert.deepEqual((await lastSet())[1].map.border, { w: 12, color: '#ffffff' }, '↺ màu về trắng');
  await clear(); await page.click('#bBdClear'); await until(async () => (await sets()).length >= 1); assert.equal((await lastSet())[1].map.border, undefined, 'Bỏ viền'); await until(async () => (await page.$eval('#bBdClear', e => e.disabled)));
  await clear(); await page.click('[data-bc="#ffea00"]'); await until(async () => (await sets()).length >= 1); assert.deepEqual((await lastSet())[1].map.border, { w: 4, color: '#ffea00' }, 'chưa có viền mà chọn màu: bật viền 4 px');
  await clear(); await page.click('[data-brst="w"]'); await until(async () => (await sets()).length >= 1); assert.equal((await lastSet())[1].map.border, undefined, '↺ độ dày = bỏ viền');
  await page.selectOption('#laySel', 'C'); await until(async () => (await page.textContent('#msg')).includes('khoá')); assert.equal(await page.$eval('#bdW', e => e.disabled), true); assert.equal(await page.$eval('#bdColor', e => e.disabled), true); assert.equal(await page.$eval('[data-bc="#ffffff"]', e => e.disabled), true, 'lớp khoá: tab Viền màu mờ');
  await page.selectOption('#laySel', 'B'); await putB(keepB);

  // 5d) tab Input Mapping: khung hình tĩnh (hình thật / video thật / mẫu), số %, mẫu nhanh, kéo khung bằng chuột
  const png = await page.evaluate(() => { const c = document.createElement('canvas'); c.width = 200; c.height = 100; const x = c.getContext('2d'); x.fillStyle = '#e53935'; x.fillRect(0, 0, 200, 100); return c.toDataURL('image/png'); });
  await page.evaluate(u => { window.__plan = { layers: [{ id: 'B', clip: { kind: 'image', url: u } }] }; }, png);
  await putB({ x: 100, y: 50, w: 400, h: 200 }); await page.click('#tabInput');
  assert.equal(await page.$eval('#formInput', e => e.hidden), false); assert.equal(await page.$eval('#formBorder', e => e.hidden), true);
  await until(async () => await page.$eval('#stPh', e => e.hidden)); assert.equal(await page.$eval('#stImg', e => e.hidden), false, 'hình của lớp hiện làm khung hình tĩnh'); assert.ok((await page.$eval('#st', e => e.style.aspectRatio)).replace(/\s/g, '') === '200/100', 'khung theo tỉ lệ hình');
  assert.deepEqual([await val('iX'), await val('iY'), await val('iW'), await val('iH')], ['0', '0', '100', '100'], 'chưa đặt = cả khung hình'); assert.equal(await page.$eval('#bInAll', e => e.getAttribute('aria-pressed')), 'true');
  // số + Enter
  await clear(); await type('iW', '50'); await page.press('#iW', 'Enter'); await until(async () => (await sets()).length >= 1); assert.deepEqual((await lastSet())[1].map.input, { x: 0, y: 0, w: 0.5, h: 1 }); assert.deepEqual([m = (await lastSet())[1].map].map(q => [q.x, q.y, q.w, q.h])[0], [100, 50, 400, 200], 'Input không đụng hộp');
  await clear(); await type('iX', '60'); await page.press('#iX', 'Enter'); await until(async () => (await sets()).length >= 1); assert.deepEqual((await lastSet())[1].map.input, { x: 0.5, y: 0, w: 0.5, h: 1 }, 'x tràn: kẹp vào cho vừa'); await until(async () => (await val('iX')) === '50');
  await clear(); await type('iH', '0'); await page.press('#iH', 'Enter'); await page.waitForTimeout(150); assert.equal((await sets()).length, 0, 'Cao 0 % không hợp lệ: không gửi'); assert.equal(await page.$eval('#iH', e => e.classList.contains('bad')), true); assert.ok((await page.textContent('#msg')).includes('không hợp lệ'));
  await type('iH', '100'); await page.press('#iH', 'Enter'); await until(async () => (await sets()).length >= 1);
  // mẫu nhanh
  await clear(); await page.click('[data-ip="center"]'); await until(async () => (await sets()).length >= 1); assert.deepEqual((await lastSet())[1].map.input, { x: 0.25, y: 0.25, w: 0.5, h: 0.5 });
  // khung chọn hiện đúng vị trí
  const box = async () => page.$eval('#stSel', e => ({ l: parseFloat(e.style.left), t: parseFloat(e.style.top), w: parseFloat(e.style.width), h: parseFloat(e.style.height) }));
  await until(async () => (await box()).w === 50); assert.deepEqual(await box(), { l: 25, t: 25, w: 50, h: 50 });
  // kéo: dời cả khung từ giữa
  const stg = await page.$eval('#st', e => { const r = e.getBoundingClientRect(); return { x: r.left, y: r.top, w: r.width, h: r.height }; });
  const at = (fx, fy) => [stg.x + stg.w * fx, stg.y + stg.h * fy];
  await clear(); { const [x0, y0] = at(0.5, 0.5), [x1, y1] = at(0.6, 0.6); await page.mouse.move(x0, y0); await page.mouse.down(); await page.mouse.move(x1, y1, { steps: 4 }); await page.mouse.up(); }
  await until(async () => (await sets()).length >= 1); await page.waitForTimeout(100); let inp = (await lastSet())[1].map.input; near(inp.x, 0.35, 0.02, 'dời x'); near(inp.y, 0.35, 0.02, 'dời y'); near(inp.w, 0.5, 0.001); near(inp.h, 0.5, 0.001);
  // kéo chấm góc dưới-phải: đổi cỡ, góc trên-trái đứng yên
  await page.evaluate(() => { window.__calls.length = 0; });
  { const b = await box(); const [x0, y0] = at((b.l + b.w) / 100, (b.t + b.h) / 100), [x1, y1] = at(0.95, 0.9); await page.mouse.move(x0, y0); await page.mouse.down(); await page.mouse.move(x1, y1, { steps: 4 }); await page.mouse.up(); }
  await until(async () => (await sets()).length >= 1); await page.waitForTimeout(100); inp = (await lastSet())[1].map.input; near(inp.x, 0.35, 0.02, 'góc trên-trái đứng yên'); near(inp.y, 0.35, 0.02); near(inp.x + inp.w, 0.95, 0.03, 'mép phải theo chuột'); near(inp.y + inp.h, 0.9, 0.03, 'mép dưới theo chuột');
  // kéo ở ngoài khung: vẽ khung mới
  await clear(); { const [x0, y0] = at(0.05, 0.05), [x1, y1] = at(0.2, 0.25); await page.mouse.move(x0, y0); await page.mouse.down(); await page.mouse.move(x1, y1, { steps: 4 }); await page.mouse.up(); }
  await until(async () => (await sets()).length >= 1); await page.waitForTimeout(100); inp = (await lastSet())[1].map.input; near(inp.x, 0.05, 0.02, 'khung mới'); near(inp.y, 0.05, 0.02); near(inp.w, 0.15, 0.03); near(inp.h, 0.2, 0.03);
  // Cả khung hình = bỏ input
  await clear(); await page.click('#bInAll'); await until(async () => (await sets()).length >= 1); assert.equal((await lastSet())[1].map.input, undefined);
  // lớp chưa chạy clip: khung mẫu 16:9 + lời giải thích; vùng vẫn đặt được
  await page.evaluate(() => { window.__plan = { layers: [] }; }); await page.click('#bStill'); await until(async () => !(await page.$eval('#stPh', e => e.hidden))); assert.ok((await page.textContent('#stPh')).includes('chưa chạy clip')); assert.equal(await page.$eval('#stImg', e => e.hidden), true); assert.equal((await page.$eval('#st', e => e.style.aspectRatio)).replace(/\s/g, ''), '16/9');
  await clear(); await page.click('[data-ip="left"]'); await until(async () => (await sets()).length >= 1); assert.deepEqual((await lastSet())[1].map.input, { x: 0, y: 0, w: 0.5, h: 1 }, 'khung mẫu vẫn đặt được vùng');
  // clip Template (không có url): khung mẫu + lời giải thích riêng
  await page.evaluate(() => { window.__plan = { layers: [{ id: 'B', clip: { kind: 'tpl', name: 'Mẫu' } }] }; }); await page.click('#bStill'); await until(async () => (await page.textContent('#stPh')).includes('Template'));
  // video thật (nếu có ffmpeg trong máy chạy test): lấy khung hình, tỉ lệ 2:1
  if (hasVid) {
    await page.evaluate(u => { window.__plan = { layers: [{ id: 'B', clip: { kind: 'video', url: u } }] }; }, 'file://' + vid); await page.click('#bStill');
    await until(async () => await page.$eval('#stPh', e => e.hidden), 8000); assert.equal(await page.$eval('#stCv', e => e.style.display), 'block', 'video: khung hình vẽ vào canvas'); assert.equal((await page.$eval('#st', e => e.style.aspectRatio)).replace(/\s/g, ''), '320/160');
    const shot = (await page.locator('#stCv').screenshot()).toString('base64');   // file:// làm canvas bị 'tainted' (chỉ trong test); đọc điểm ảnh qua ảnh chụp
    const px = await page.evaluate(b => new Promise(ok => { const im = new Image(); im.onload = () => { const c = document.createElement('canvas'); c.width = im.width; c.height = im.height; const x = c.getContext('2d'); x.drawImage(im, 0, 0); const d = x.getImageData(0, 0, c.width, c.height).data; let n = 0; for (let i = 0; i < d.length; i += 16) if (d[i] + d[i + 1] + d[i + 2] > 30) n++; ok(n); }; im.src = 'data:image/png;base64,' + b; }), shot); assert.ok(px > 50, 'khung hình video không đen (' + px + ')');
  } else console.log('  (bỏ qua thử video thật: máy này không có ffmpeg)');
  // đổi lớp khi đang ở tab Input: lấy lại khung hình theo lớp mới (lớp A không có clip -> khung mẫu)
  await page.evaluate(() => { window.__plan = { layers: [{ id: 'B', clip: { kind: 'image', url: 'data:image/gif;base64,R0lGODlhAQABAAAAACw=' } }] }; });
  await page.selectOption('#laySel', 'A'); await until(async () => !(await page.$eval('#empty', e => e.hidden))); assert.equal(await page.$eval('#formInput', e => e.hidden), true, 'lớp A chưa có Mapping: ẩn form');
  // lớp khoá: ô số mờ, kéo không gửi gì
  await page.selectOption('#laySel', 'C'); await until(async () => (await page.textContent('#msg')).includes('khoá')); assert.equal(await page.$eval('#iX', e => e.disabled), true); assert.equal(await page.$eval('#bInAll', e => e.disabled), true);
  await page.selectOption('#laySel', 'B'); await page.click('#tabPos'); assert.equal(await page.$eval('#formInput', e => e.hidden), true, 'về tab Vị trí'); await putB(keepB);
  try { fs.unlinkSync(vid); } catch (e) { /* bỏ qua */ }

  // 6) lưới Output: bật/tắt qua layerMapGridSet; main đổi trạng thái thì ô tick theo
  await clear(); await page.check('#grid'); await until(async () => (await page.evaluate(() => window.__calls.some(c => c[0] === 'layerMapGridSet' && c[1][0] === true)))); assert.equal(await page.$eval('#grid', e => e.checked), true);
  await page.evaluate(() => window.__emit('layermap-grid', false)); assert.equal(await page.$eval('#grid', e => e.checked), false, 'main tắt lưới thì ô tick tắt theo');

  // 7) Reset tất cả: bấm lần 1 chỉ chờ xác nhận, lần 2 mới bỏ Mapping (map: null) -> hiện nút Bật
  await clear(); await page.click('#bResetAll'); await page.waitForTimeout(120); assert.equal((await sets()).length, 0, 'bấm 1 lần chưa reset'); assert.ok((await page.textContent('#bResetAll')).includes('lần nữa'));
  await page.click('#bResetAll'); await until(async () => (await sets()).length >= 1); assert.equal((await lastSet())[1].map, null); await until(async () => !(await page.$eval('#empty', e => e.hidden)));
  assert.equal(await page.$eval('#form', e => e.hidden), true); assert.equal((await st()).layers[1].map, undefined);

  // 8) lớp chưa có Mapping (A): chọn từ danh sách -> nút Bật -> hộp phủ kín khung 1920×1080
  await page.selectOption('#laySel', 'A'); await until(async () => !(await page.$eval('#empty', e => e.hidden)));
  assert.equal(await page.$eval('#bResetAll', e => e.disabled), true, 'chưa có map thì không Reset');
  await clear(); await page.click('#bEnable'); await until(async () => (await sets()).length >= 1);
  assert.deepEqual((await lastSet()), ['A', { map: { x: 0, y: 0, w: 1920, h: 1080 } }]); await until(async () => await page.$eval('#empty', e => e.hidden)); assert.deepEqual([await val('nW'), await val('nH')], ['1920', '1080']);
  assert.equal(await val('sW'), '100'); assert.equal(await val('sH'), '100');

  // 9) lớp khoá (C): form mờ, nút Bật mờ, có lời nhắc; không gửi gì
  await page.selectOption('#laySel', 'C'); await until(async () => (await page.textContent('#msg')).includes('khoá'));
  assert.equal(await page.$eval('#nX', e => e.disabled), true); assert.equal(await page.$eval('#bResetAll', e => e.disabled), true); assert.equal(await page.$eval('#grid', e => e.disabled), false, 'lưới vẫn bật được');
  await clear(); await page.$eval('#sX', e => { e.disabled = false; e.value = '10'; e.dispatchEvent(new Event('input', { bubbles: true })); }); await until(async () => (await sets()).length >= 1);
  await page.waitForTimeout(150); assert.ok((await page.textContent('#msg')).includes('khoá'), 'main trả LOCKED -> báo khoá'); assert.deepEqual((await st()).layers[2].map, { x: 0, y: 0, w: 100, h: 100 }, 'lớp khoá không đổi');

  // 10) lớp bị xoá/đổi từ nơi khác: danh sách theo kịp, lớp đang chọn biến mất thì chọn lớp trên cùng; lớp chọn đổi tên được cập nhật
  await page.evaluate(() => { window.__st.layers = window.__st.layers.filter(l => l.id !== 'C'); window.__st.layers[0].name = 'Nền'; window.__emit('kmix', JSON.parse(JSON.stringify(window.__st))); });
  await until(async () => (await page.$$eval('#laySel option', o => o.length)) === 2); assert.equal(await page.$eval('#laySel', e => e.value), 'B'); assert.ok((await page.$$eval('#laySel option', o => o.map(x => x.textContent))).some(t => t.includes('Nền')));
  await page.evaluate(() => window.__emit('layermap-select', 'A')); await until(async () => (await page.$eval('#laySel', e => e.value)) === 'A');

  // 11) canvas: tuỳ chỉnh 3840×1080 -> % theo khung mới; Tự động (lấy cỡ màn Output) -> ghi chú; rời SMIX -> đóng
  await page.evaluate(() => window.__emit('led-output', { effective: { canvas: { mode: 'custom', w: 3840, h: 1080 } } }));
  await until(async () => (await page.textContent('#canvasInfo')).includes('3840×1080')); assert.equal(await val('sW'), '50', 'rộng 1920 trên khung 3840 = 50 %');
  await page.evaluate(() => window.__emit('led-output', { effective: { canvas: { mode: 'auto' } }, display: { w: 2560, h: 1440 } }));
  await until(async () => (await page.textContent('#canvasInfo')).includes('Tự động')); assert.ok((await page.textContent('#canvasInfo')).includes('2560×1440'));
  const closed0 = await page.evaluate(() => window.__closed); await page.evaluate(() => window.__emit('mode', 'FULL')); assert.equal(await page.evaluate(() => window.__closed), closed0 + 1, 'rời SMIX: đóng hộp');
  await page.evaluate(() => window.__emit('mode', 'SMIX')); assert.equal(await page.evaluate(() => window.__closed), closed0 + 1, 'vẫn SMIX: không đóng');

  // 12) Xong và Esc đóng hộp
  await page.click('#bDone'); assert.equal(await page.evaluate(() => window.__closed), closed0 + 2); await page.keyboard.press('Escape'); assert.equal(await page.evaluate(() => window.__closed), closed0 + 3);

  // 13) mở khi không ở SMIX: tự đóng; không có lớp: báo trống
  await page.evaluate(() => { window.__mode = 'FULL'; }); await page.goto(url()); await until(async () => (await page.evaluate(() => window.__closed)) >= 1);
  await page.evaluate(() => { window.__mode = 'SMIX'; });
  await page.addInitScript(() => { window.__st = { layers: [] }; });
  await page.goto(url()); await page.waitForTimeout(300); assert.equal(await page.$eval('#bEnable', e => e.hidden), true); assert.ok((await page.textContent('#emptyText')).includes('Chưa có lớp'));

  assert.deepEqual(errors, [], 'không lỗi JS: ' + errors.join(' | '));
  await browser.close();
  console.log('layermap-win-ui-test: OK');
})().catch(e => { console.error(e); process.exit(1); });
