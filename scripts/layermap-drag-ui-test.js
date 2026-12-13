'use strict';
// U6.6 — hộp Mapping: khung Xem trước kéo trực tiếp (kéo trong hộp = dời, 4 chấm xanh = kéo góc, phím mũi tên), nút Thẳng lại 4 góc,
// Hoàn tác / Làm lại (một lần kéo = một bước, tối đa 50 bước, Ctrl+Z/Ctrl+Y, không cướp Ctrl+Z của ô gõ số), lớp khoá. Chuột mô phỏng bằng playwright.
const { chromium } = require('playwright');
const path = require('path'), assert = require('assert');

(async () => {
  const browser = await chromium.launch(), errors = [];
  const page = await browser.newPage({ viewport: { width: 900, height: 1000 } });
  page.on('pageerror', e => errors.push(String(e)));
  await page.addInitScript(() => {
    const h = {}; window.__emit = (c, d) => (h[c] || []).forEach(f => f(d)); window.__calls = []; window.__closed = 0; window.close = () => { window.__closed++; };
    window.__st = { layers: [{ id: 'A', name: 'Lớp 1' }, { id: 'B', name: 'Lớp 2', map: { x: 200, y: 100, w: 400, h: 200 } }, { id: 'C', name: 'Lớp 3', locked: true, map: { x: 0, y: 0, w: 100, h: 100 } }] };
    const view = () => JSON.parse(JSON.stringify(window.__st));
    window.ytp = {
      on: (c, f) => { (h[c] = h[c] || []).push(f); }, send: () => {},
      call: async (m, a) => {
        window.__calls.push([m, a]);
        if (m === 'getMode') return 'SMIX';
        if (m === 'getLedOutput') return { effective: { canvas: { mode: 'custom', w: 1920, h: 1080 } } };
        if (m === 'kmixGet') return view();
        if (m === 'kmixRender') return { layers: [] };
        if (m === 'layerMapGrid') return false;
        if (m === 'layerMapGridSet') return !!a[0];
        if (m === 'kmixLayerSet') {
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
  const st = () => page.evaluate(() => JSON.parse(JSON.stringify(window.__st)));
  const mapOf = async id => (await st()).layers.find(l => l.id === id).map;
  const sets = () => page.evaluate(() => window.__calls.filter(c => c[0] === 'kmixLayerSet').length);
  const until = async (fn, ms) => { const t0 = Date.now(); for (;;) { const v = await fn(); if (v) return v; if (Date.now() - t0 > (ms || 4000)) return false; await page.waitForTimeout(40); } };
  const near = (a, b, e, m) => assert.ok(Math.abs(a - b) <= (e || 0.01), (m || '') + ' ' + a + ' != ' + b);
  const settle = () => page.waitForTimeout(220);
  const putB = async mp => { await page.evaluate(x => { if (x) window.__st.layers[1].map = x; else delete window.__st.layers[1].map; window.__emit('kmix', JSON.parse(JSON.stringify(window.__st))); }, mp); await settle(); };
  // canvas px <-> màn hình, theo viewBox thật của svg
  const geo = () => page.$eval('#pvdSvg', e => { const r = e.getBoundingClientRect(), vb = e.getAttribute('viewBox').split(' ').map(Number); return { l: r.left, t: r.top, w: r.width, h: r.height, vb }; });
  const scr = async (X, Y) => { const g = await geo(); return [g.l + (X - g.vb[0]) / g.vb[2] * g.w, g.t + (Y - g.vb[1]) / g.vb[3] * g.h]; };
  const handle = async i => page.$eval('.hnd[data-i="' + i + '"]', e => { const r = e.getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; });
  const dragFromTo = async (a, b) => { await page.mouse.move(a[0], a[1]); await page.mouse.down(); await page.mouse.move((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, { steps: 3 }); await page.mouse.move(b[0], b[1], { steps: 4 }); await page.mouse.up(); await settle(); };
  const undoN = () => page.$eval('#bUndo', e => e.disabled);
  const val = id => page.$eval('#' + id, e => e.value);

  // 1) khung xem trước có đủ: hộp + 4 chấm xanh, toạ độ khớp map
  await page.goto(url('B')); await until(async () => (await val('nX')) !== '');
  assert.equal(await page.$$eval('.hnd', e => e.length), 4, '4 chấm xanh'); assert.equal(await page.$$eval('#pvdSvg .poly', e => e.length), 1);
  let pts = await page.$eval('#pvdSvg .poly', e => e.getAttribute('points')); assert.equal(pts, '200,100 600,100 600,300 200,300', 'hộp thẳng: 4 góc đúng toạ độ canvas');
  const [hx, hy] = await handle(2), [ex, ey] = await scr(600, 300); near(hx, ex, 1.5); near(hy, ey, 1.5, 'chấm BR nằm đúng góc hộp');
  assert.equal(await page.$eval('#bUndo', e => e.disabled), true); assert.equal(await page.$eval('#bRedo', e => e.disabled), true); assert.equal(await page.$eval('#bStraight', e => e.disabled), true, 'chưa kéo góc: nút Thẳng lại mờ');

  // 2) kéo trong hộp = dời cả hộp (không đụng cỡ/xoay), cả lần kéo = MỘT bước Hoàn tác
  const c0 = await sets(); await dragFromTo(await scr(400, 200), await scr(500, 260));
  let m = await mapOf('B'); near(m.x, 300, 8, 'dời x +100'); near(m.y, 160, 8, 'dời y +60'); assert.deepEqual([m.w, m.h], [400, 200]); assert.equal(m.corners, undefined); assert.ok((await sets()) - c0 > 2, 'kéo gửi nhiều lần');
  await until(async () => !(await undoN())); await page.click('#bUndo'); await until(async () => (await mapOf('B')).x === 200); m = await mapOf('B'); assert.deepEqual([m.x, m.y], [200, 100], 'một lần Hoàn tác trả cả lần kéo');
  assert.equal(await undoN(), true, 'chỉ có đúng 1 bước'); assert.equal(await page.$eval('#bRedo', e => e.disabled), false);
  await page.click('#bRedo'); await until(async () => (await mapOf('B')).x !== 200); assert.ok((await mapOf('B')).x > 250, 'Làm lại đưa về vị trí đã kéo'); await page.click('#bUndo'); await until(async () => (await mapOf('B')).x === 200);
  // Redo bị xoá khi có thao tác mới
  await page.focus('#pvd'); await page.keyboard.press('ArrowRight'); await until(async () => (await mapOf('B')).x === 201); assert.equal(await page.$eval('#bRedo', e => e.disabled), true, 'thao tác mới xoá hàng Làm lại');
  await page.keyboard.press('ArrowLeft'); await until(async () => (await mapOf('B')).x === 200);

  // 3) kéo chấm BR = corner pin: hộp giữ nguyên, có corners, chấm bám theo chuột
  await dragFromTo(await handle(2), await scr(650, 340));
  m = await mapOf('B'); assert.deepEqual([m.x, m.y, m.w, m.h], [200, 100, 400, 200], 'kéo góc không đổi hộp'); assert.ok(m.corners, 'có 4 góc'); near(m.corners[4], 450, 6, 'BR x trong toạ độ hộp'); near(m.corners[5], 240, 6, 'BR y'); assert.deepEqual(m.corners.slice(0, 4), [0, 0, 400, 0], 'ba góc kia đứng yên'); near(m.corners[6], 0); near(m.corners[7], 200);
  const [bx, by] = await handle(2), [tx, ty] = await scr(650, 340); near(bx, tx, 6, 'chấm theo chuột'); near(by, ty, 6);
  assert.equal(await page.$eval('#bStraight', e => e.disabled), false); await until(async () => !(await undoN()));
  // 3b) kéo thêm góc TL: cộng dồn
  await dragFromTo(await handle(0), await scr(260, 130)); m = await mapOf('B'); assert.ok(m.corners[0] > 40 && m.corners[1] > 15, 'TL dời'); near(m.corners[4], 450, 6, 'BR giữ');
  // 3c) kéo TL qua BR -> lõm/chéo: góc giữ vị trí cũ + báo
  const before = JSON.stringify((await mapOf('B')).corners);
  await page.mouse.move(...await handle(0)); await page.mouse.down(); await page.mouse.move(...await scr(1400, 900), { steps: 6 }); await settle();
  assert.equal(JSON.stringify((await mapOf('B')).corners), before, 'kéo ra hình chéo: giữ góc cũ'); assert.ok((await page.textContent('#msg')).includes('lõm') || (await page.textContent('#msg')).includes('chéo')); assert.equal(await page.$eval('#pvdSvg .poly', e => e.classList.contains('bad')), true, 'viền đỏ báo không hợp lệ');
  await page.mouse.up(); await settle();
  // 3d) Thẳng lại 4 góc
  await page.click('#bStraight'); await until(async () => (await mapOf('B')).corners === undefined); m = await mapOf('B'); assert.deepEqual([m.x, m.y, m.w, m.h], [200, 100, 400, 200]); assert.equal(await page.$eval('#bStraight', e => e.disabled), true);
  await page.click('#bUndo'); await until(async () => (await mapOf('B')).corners !== undefined); assert.ok((await mapOf('B')).corners, 'Hoàn tác việc thẳng lại: góc trở về');
  await page.click('#bUndo'); await until(async () => JSON.stringify((await mapOf('B')).corners) !== before); // hoàn tác kéo TL
  await page.click('#bUndo'); await until(async () => (await mapOf('B')).corners === undefined); assert.equal((await mapOf('B')).corners, undefined, 'hoàn tác kéo BR: về hộp thẳng'); assert.ok((await page.$eval('#bUndo', e => e.title)).includes('còn 2 bước'), 'còn đúng 2 bước (hai lần bấm phím mũi tên ở trên)');
  assert.equal(await page.$eval('#bRedo', e => e.disabled), false);

  // 4) hộp xoay 30°: chấm theo chuột đúng (toạ độ qua xoay)
  await putB({ x: 300, y: 200, w: 400, h: 200, rot: 30 });
  const rp = await page.$eval('#pvdSvg .poly', e => e.getAttribute('points').split(' ').map(s => s.split(',').map(Number))); near(rp[0][0], 376.79, 0.05); near(rp[0][1], 113.4, 0.1, 'TL xoay quanh tâm');
  await dragFromTo(await handle(1), await scr(780, 250)); m = await mapOf('B'); assert.equal(m.rot, 30, 'giữ góc xoay'); const [h1x, h1y] = await handle(1), [t1x, t1y] = await scr(780, 250); near(h1x, t1x, 6, 'chấm TR theo chuột (xoay)'); near(h1y, t1y, 6);
  await putB({ x: 200, y: 100, w: 400, h: 200 });

  // 5) phím mũi tên: 1 px, Shift 10 px; chỉ khi khung xem trước đang focus
  await page.focus('#pvd'); await page.keyboard.press('ArrowRight'); await until(async () => (await mapOf('B')).x === 201); await page.keyboard.press('Shift+ArrowDown'); await until(async () => (await mapOf('B')).y === 110); await page.keyboard.press('ArrowUp'); await until(async () => (await mapOf('B')).y === 109); await page.keyboard.press('ArrowLeft'); await until(async () => (await mapOf('B')).x === 200);
  // tối đa 50 bước: ấn 60 lần phím rồi hoàn tác hết
  await putB({ x: 200, y: 100, w: 400, h: 200 }); await page.evaluate(() => document.getElementById('bUndo').disabled); await page.focus('#pvd');
  for (let i = 0; i < 60; i++) await page.keyboard.press('ArrowRight'); await until(async () => (await mapOf('B')).x === 260);
  let n = 0; while (!(await undoN()) && n < 80) { await page.click('#bUndo'); n++; await page.waitForTimeout(15); } await until(async () => (await mapOf('B')).x === 210, 3000);
  assert.equal(n, 50, 'Hoàn tác tối đa 50 bước (đã ấn ' + n + ')'); assert.equal((await mapOf('B')).x, 210, '60 lần dời, chỉ lùi được 50 → còn 210');
  await putB({ x: 200, y: 100, w: 400, h: 200 });

  // 6) Ctrl+Z / Ctrl+Y: ngoài ô gõ thì hoàn tác lớp; trong ô gõ số thì để ô gõ lo
  await page.focus('#pvd'); await page.keyboard.press('ArrowDown'); await until(async () => (await mapOf('B')).y === 101);
  await page.keyboard.press('Control+z'); await until(async () => (await mapOf('B')).y === 100); await page.keyboard.press('Control+y'); await until(async () => (await mapOf('B')).y === 101); await page.keyboard.press('Control+Shift+Z'); await page.waitForTimeout(100); assert.equal((await mapOf('B')).y, 101, 'Ctrl+Shift+Z = làm lại: không còn gì để làm lại');
  await page.keyboard.press('Control+z'); await until(async () => (await mapOf('B')).y === 100);
  await page.focus('#nX'); await page.fill('#nX', '777'); const s0 = await sets(); await page.keyboard.press('Control+z'); await page.waitForTimeout(150); assert.equal(await sets(), s0, 'Ctrl+Z trong ô gõ số: không hoàn tác Mapping'); await page.fill('#nX', '200'); await page.press('#nX', 'Escape').catch(() => {}); await page.focus('#pvd');

  // 7) thanh trượt: kéo cả thanh = MỘT bước Hoàn tác
  await putB({ x: 200, y: 100, w: 400, h: 200 });
  const sb = await page.$eval('#sX', e => { const r = e.getBoundingClientRect(); return { l: r.left, t: r.top + r.height / 2, w: r.width }; });
  const nHist0 = await page.$eval('#bUndo', e => e.title);
  await page.mouse.move(sb.l + sb.w * 0.5, sb.t); await page.mouse.down(); await page.mouse.move(sb.l + sb.w * 0.6, sb.t, { steps: 6 }); await page.mouse.move(sb.l + sb.w * 0.7, sb.t, { steps: 6 }); await page.mouse.up(); await settle();
  const xs = (await mapOf('B')).x; assert.notEqual(xs, 200, 'thanh trượt đã đổi X'); const t1 = await page.$eval('#bUndo', e => e.title);
  await page.click('#bUndo'); await until(async () => (await mapOf('B')).x !== xs); assert.equal((await mapOf('B')).x, 200, 'một lần Hoàn tác trả cả lần kéo thanh trượt về chỗ cũ');
  assert.notEqual(t1, nHist0, 'số bước thay đổi sau khi kéo thanh trượt');

  // 8) Hoàn tác "Reset tất cả" và "Bật Mapping riêng"
  await putB({ x: 10, y: 20, w: 300, h: 150 }); await page.click('#bResetAll'); await page.click('#bResetAll'); await until(async () => (await mapOf('B')) === undefined);
  await page.click('#bUndo'); await until(async () => !!(await mapOf('B'))); assert.deepEqual([(await mapOf('B')).x, (await mapOf('B')).w], [10, 300], 'Hoàn tác Reset tất cả: Mapping trở lại');
  await page.selectOption('#laySel', 'A'); await until(async () => !(await page.$eval('#bEnable', e => e.hidden))); await page.click('#bEnable'); await until(async () => !!(await mapOf('A')));
  await page.click('#bUndo'); await until(async () => (await mapOf('A')) === undefined); assert.equal(await page.$eval('#empty', e => e.hidden), false, 'Hoàn tác Bật Mapping: lớp A lại chưa có Mapping');
  await page.click('#bRedo'); await until(async () => !!(await mapOf('A'))); await page.click('#bUndo'); await until(async () => (await mapOf('A')) === undefined);

  // 9) lớp khoá (C): khung xem trước không kéo được; Hoàn tác bước của lớp khoá bị từ chối, giữ lịch sử
  await page.selectOption('#laySel', 'C'); await until(async () => (await page.textContent('#msg')).includes('khoá')); assert.equal(await page.$eval('#pvd', e => e.classList.contains('lock')), true);
  const sC = await sets(); await dragFromTo(await scr(50, 50), await scr(300, 300)); await page.waitForTimeout(100); assert.equal(await sets(), sC, 'lớp khoá: kéo không gửi gì'); assert.equal(await page.$eval('#bStraight', e => e.disabled), true);
  await page.selectOption('#laySel', 'B'); await page.waitForTimeout(150);
  await page.evaluate(() => { window.__st.layers[1].locked = true; window.__emit('kmix', JSON.parse(JSON.stringify(window.__st))); }); await settle();
  const sB = await sets(), canUndo = !(await undoN()); if (canUndo) { await page.click('#bUndo'); await page.waitForTimeout(150); assert.equal(await sets(), sB, 'lớp khoá: Hoàn tác không gửi'); assert.ok((await page.textContent('#msg')).includes('khoá')); assert.equal(await undoN(), false, 'bước không bị tiêu'); }
  await page.evaluate(() => { delete window.__st.layers[1].locked; window.__emit('kmix', JSON.parse(JSON.stringify(window.__st))); }); await settle();

  // 10) Hoàn tác bước của lớp khác: chuyển chọn sang lớp đó
  await page.selectOption('#laySel', 'B'); await putB({ x: 200, y: 100, w: 400, h: 200 }); await page.focus('#pvd'); await page.keyboard.press('ArrowRight'); await until(async () => (await mapOf('B')).x === 201);
  await page.selectOption('#laySel', 'A'); await page.waitForTimeout(100); await page.click('#bUndo'); await until(async () => (await mapOf('B')).x === 200); assert.equal(await page.$eval('#laySel', e => e.value), 'B', 'Hoàn tác chuyển sang lớp của bước đó');

  assert.deepEqual(errors, [], 'không lỗi JS: ' + errors.join(' | '));
  await browser.close();
  console.log('layermap-drag-ui-test: OK');
})().catch(e => { console.error(e); process.exit(1); });
