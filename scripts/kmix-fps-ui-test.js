'use strict';
// GĐ18.8 (giao diện) — đồng hồ FPS + cảnh báo quá tải, Chromium thật.
//  A) renderer/kmix.html (cửa sổ KMIX): ô FPS ở thanh trên, dòng "hình/giây từng lớp", viền đỏ lớp chậm, câu cảnh báo ở thanh dưới (gộp với cảnh báo vượt trần video),
//     "—" khi chưa đo/chưa có video/cửa sổ LED ẩn, số liệu cũ quá 3,5 giây thì tự bỏ, số liệu hỏng bị bỏ qua, không tràn ngang, chỉ gọi lệnh KMIX (R11).
//  B) renderer/tv.html (cửa sổ TV): chỉ đo khi nhận 'kmix-fps-watch' true; có video lớp đang chạy thì gửi 'kmix-fps' mỗi giây với số thật; lớp tạm dừng không tính; tắt thì ngừng gửi.
const { chromium } = require('playwright');
const path = require('path'), assert = require('assert');
const { Kmix } = require('../main/kmix');

(async () => {
  const browser = await chromium.launch(), errors = [];

  // ================================================================ A) cửa sổ KMIX
  {
    const page = await browser.newPage({ viewport: { width: 1180, height: 640 } }), calls = [];
    page.on('pageerror', e => errors.push('A: ' + e));
    const mem = {}; const store = { get: (k, d) => (mem[k] === undefined ? d : mem[k]), set: (k, v) => { mem[k] = JSON.parse(JSON.stringify(v)); } };
    const slot = (id, name) => ({ id, name, type: 'local', missing: false });
    const grid = { tabs: [{ id: 'tA', name: 'Nền', color: '#e53935', count: 3, slots: [slot('k1', 'Sóng biển'), slot('k2', 'Pháo hoa'), slot('k3', 'Hoa rơi')] }], max: { tabs: 8, slots: 12 } };
    const km = new Kmix(store, { clipHas: id => grid.tabs[0].slots.some(c => c.id === id) });
    let skipped = [], fpsNow = null;
    await page.exposeFunction('__call', async (m, a) => {
      calls.push(m);
      switch (m) {
        case 'getMode': return 'KMIX';
        case 'clipsList': return grid;
        case 'getLedOutput': return { effective: { canvas: { mode: 'auto' }, zones: [] } };
        case 'kmixRender': return { active: true, maxVideos: 6, layers: [], skipped, playing: 0 };
        case 'kmixGet': return km.view();
        case 'kmixBeatGet': return { bpm: 120, running: false, beat: 1, bar: 1, beatsPerBar: 4, autoEvery: 0, quant: 'none', pending: 0 };
        case 'kmixFpsGet': return fpsNow;
      }
      throw new Error('lệnh không được gọi từ cửa sổ KMIX: ' + m);
    });
    await page.addInitScript(() => {
      const h = {}; window.close = () => {};
      window.__emit = (c, d) => (h[c] || []).forEach(f => f(d));
      window.ytp = { on: (c, f) => { (h[c] = h[c] || []).push(f); }, send: () => {}, call: (m, a) => window.__call(m, a || []) };
    });
    await page.goto('file://' + path.join(__dirname, '..', 'renderer', 'kmix.html'));
    await page.waitForFunction(() => window.__kmixReady === true);
    const emit = (c, d) => page.evaluate(([x, y]) => window.__emit(x, y), [c, d]);
    const txt = s => page.$eval(s, e => e.textContent);
    const cls = async s => (await page.locator(s).getAttribute('class') || '').split(' ');
    const ly = km.view().layers.map(l => l.id);   // ly[0] = Lớp 1 (dưới cùng)
    const info = (o) => Object.assign({ t: 1, raf: 60, playing: 2, hidden: false, rafBad: false, slow: [], overloaded: false, layers: [
      { id: ly[0], fps: 30, nominal: 30, rate: 1, drop: 0, playing: true, bad: false },
      { id: ly[1], fps: 29.6, nominal: 30, rate: 1, drop: 0, playing: true, bad: false },
      { id: ly[2], fps: 0, nominal: null, rate: null, drop: null, playing: false, bad: false } ] }, o || {});
    const slowHeads = () => page.$$eval('.lh', ns => ns.map(n => n.classList.contains('slow')));   // thứ tự DOM: lớp cao nhất trước

    // 1) chưa có số liệu: "—", không cảnh báo, không dòng từng lớp
    assert.equal(await txt('#fpsVal'), '—'); assert.ok(!(await cls('#fpsBox')).includes('ok')); assert.ok(!(await cls('#fpsBox')).includes('bad'));
    assert.equal(await txt('#stFps'), ''); assert.equal(await txt('#stWarn'), '');
    assert.match(await page.locator('#fpsBox').getAttribute('title'), /Chưa đo/);

    // 2) đang chạy ổn: số FPS màn, xanh, dòng từng lớp chỉ liệt kê lớp đang chạy
    await emit('kmix-fps', info());
    assert.equal(await txt('#fpsVal'), '60'); assert.ok((await cls('#fpsBox')).includes('ok'));
    assert.equal(await txt('#stFps'), 'Hình/giây từng lớp: Lớp 1 30 · Lớp 2 30'); assert.equal(await txt('#stWarn'), '');
    assert.deepEqual(await slowHeads(), [false, false, false, false]);
    assert.match(await page.locator('#fpsBox').getAttribute('title'), /60 hình\/giây/);

    // 3) lớp 2 quá tải: ô đỏ, viền đỏ đúng lớp, câu cảnh báo nêu tên lớp + số hình/giây
    const slow = info({ slow: [ly[1]], overloaded: true }); slow.layers[1] = { id: ly[1], fps: 11.2, nominal: 30, rate: 0.37, drop: 0.2, playing: true, bad: true };
    await emit('kmix-fps', slow);
    assert.ok((await cls('#fpsBox')).includes('bad')); assert.ok(!(await cls('#fpsBox')).includes('ok'));
    assert.deepEqual(await slowHeads(), [false, false, true, false], 'hàng DOM: Lớp 4, Lớp 3, Lớp 2, Lớp 1');
    assert.match(await txt('#stWarn'), /Máy đang quá tải: Lớp 2 \(11 hình\/giây\) chạy chậm/); assert.match(await txt('#stWarn'), /Ẩn bớt lớp/);
    assert.equal(await txt('#stFps'), 'Hình/giây từng lớp: Lớp 1 30 · Lớp 2 11');

    // 4) gộp với cảnh báo vượt trần video (18.4): cả hai cùng hiện; hết quá tải thì chỉ còn câu vượt trần
    skipped = [{ layerId: ly[2] }]; await emit('kmix-render', { active: true, maxVideos: 6, layers: [], skipped, playing: 0 });
    let w = await txt('#stWarn'); assert.match(w, /Vượt 6 video cùng lúc: Lớp 3 chưa chạy/); assert.match(w, /Máy đang quá tải: Lớp 2/);
    await emit('kmix-fps', info()); w = await txt('#stWarn'); assert.match(w, /Vượt 6 video/); assert.ok(!/quá tải/.test(w));
    assert.ok((await page.$$eval('.lh', ns => ns.map(n => n.classList.contains('skip')))).includes(true), 'viền vàng vượt trần vẫn còn');
    skipped = []; await emit('kmix-render', { active: true, maxVideos: 6, layers: [], skipped, playing: 0 }); assert.equal(await txt('#stWarn'), '');

    // 5) chỉ cả cửa sổ vẽ chậm (rAF), không riêng lớp nào
    await emit('kmix-fps', info({ raf: 14.4, rafBad: true, overloaded: true }));
    assert.match(await txt('#stWarn'), /màn LED chỉ vẽ được 14 hình\/giây/); assert.deepEqual(await slowHeads(), [false, false, false, false]); assert.ok((await cls('#fpsBox')).includes('bad'));

    // 6) chưa có video chạy / cửa sổ LED ẩn / đang làm nóng (fps null): "—" hoặc "…", không cảnh báo
    await emit('kmix-fps', info({ playing: 0, raf: 60 })); assert.equal(await txt('#fpsVal'), '—'); assert.match(await page.locator('#fpsBox').getAttribute('title'), /Chưa có video nào đang chạy/); assert.equal(await txt('#stFps'), '');
    await emit('kmix-fps', info({ hidden: true, overloaded: true, slow: [ly[0]] })); assert.equal(await txt('#fpsVal'), '—'); assert.equal(await txt('#stWarn'), ''); assert.match(await page.locator('#fpsBox').getAttribute('title'), /ẩn hoặc thu nhỏ/); assert.deepEqual(await slowHeads(), [false, false, false, false], 'ẩn thì không viền đỏ');
    const warm = info({ raf: null }); warm.layers[0].fps = null; await emit('kmix-fps', warm); assert.equal(await txt('#fpsVal'), '…'); assert.equal(await txt('#stFps'), 'Hình/giây từng lớp: Lớp 1 … · Lớp 2 30');

    // 7) số liệu hỏng/null bị bỏ qua; null xoá số liệu cũ
    await emit('kmix-fps', info()); assert.equal(await txt('#fpsVal'), '60');
    for (const bad of ['rác', 5, { layers: 'x' }, [] ]) { await emit('kmix-fps', bad); assert.equal(await txt('#fpsVal'), '—', 'hỏng -> xoá: ' + JSON.stringify(bad)); await emit('kmix-fps', info()); }
    await emit('kmix-fps', null); assert.equal(await txt('#fpsVal'), '—'); assert.equal(await txt('#stFps'), '');

    // 8) số liệu cũ quá 3,5 giây tự bỏ (không giữ cảnh báo cũ)
    await emit('kmix-fps', slow); assert.match(await txt('#stWarn'), /quá tải/);
    await page.waitForFunction(() => document.getElementById('fpsVal').textContent === '—', null, { timeout: 7000 });
    assert.equal(await txt('#stWarn'), ''); assert.deepEqual(await slowHeads(), [false, false, false, false]);

    // 9) dựng lại ma trận (đổi cấu trúc) khi đang có cảnh báo: viền đỏ không mất; ô FPS không đổi chỗ ở cỡ nhỏ nhất, không tràn ngang
    await emit('kmix-fps', slow); assert.equal(km.layerAdd().reason, null);
    await emit('kmix', km.view());
    assert.deepEqual(await slowHeads(), [false, false, false, true, false], 'dựng lại 5 lớp: viền đỏ vẫn đúng Lớp 2');
    await page.setViewportSize({ width: 860, height: 560 });
    const ov = await page.evaluate(() => ({ sw: document.documentElement.scrollWidth, iw: window.innerWidth, bw: document.body.scrollWidth }));
    assert.ok(ov.sw <= ov.iw + 1 && ov.bw <= ov.iw + 1, 'tràn ngang: ' + JSON.stringify(ov));
    const box = await page.locator('#fpsBox').boundingBox(); assert.ok(box && box.width > 40 && box.x >= 0 && box.x + box.width <= 861, 'ô FPS nằm trong cửa sổ');

    // 10) lúc mở cửa sổ có sẵn số liệu thì hiện ngay (kmixFpsGet) — mở trang mới
    fpsNow = info(); const p2 = await browser.newPage({ viewport: { width: 1180, height: 640 } }); p2.on('pageerror', e => errors.push('A2: ' + e));
    await p2.exposeFunction('__call', async (m, a) => { calls.push(m); switch (m) { case 'getMode': return 'KMIX'; case 'clipsList': return grid; case 'getLedOutput': return { effective: { canvas: { mode: 'auto' }, zones: [] } }; case 'kmixRender': return { active: true, maxVideos: 6, layers: [], skipped: [], playing: 0 }; case 'kmixGet': return km.view(); case 'kmixBeatGet': return { bpm: 120, running: false, beat: 1, bar: 1, beatsPerBar: 4, autoEvery: 0, quant: 'none', pending: 0 }; case 'kmixFpsGet': return fpsNow; } throw new Error('lệnh lạ ' + m); });
    await p2.addInitScript(() => { const h = {}; window.close = () => {}; window.__emit = (c, d) => (h[c] || []).forEach(f => f(d)); window.ytp = { on: (c, f) => { (h[c] = h[c] || []).push(f); }, send: () => {}, call: (m, a) => window.__call(m, a || []) }; });
    await p2.goto('file://' + path.join(__dirname, '..', 'renderer', 'kmix.html')); await p2.waitForFunction(() => window.__kmixReady === true);
    assert.equal(await p2.$eval('#fpsVal', e => e.textContent), '60'); await p2.close();

    // 11) R11: cửa sổ KMIX chỉ gọi lệnh KMIX/đọc dữ liệu, không gọi nhạc/hàng đợi/Bàn LED
    const allowed = /^(getMode|clipsList|getLedOutput|kmix[A-Za-z]*)$/;
    assert.ok(calls.every(c => allowed.test(c)), 'lệnh lạ: ' + calls.filter(c => !allowed.test(c)));
    assert.ok(calls.includes('kmixFpsGet'));
    await page.close();
  }

  // ================================================================ B) cửa sổ TV
  {
    const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
    page.on('pageerror', e => errors.push('B: ' + e));
    await page.addInitScript(() => {
      const h = {}; window.__sent = []; window.__plan = null;
      window.__emit = (c, d) => (h[c] || []).forEach(f => f(d));
      window.ytp = { on: (c, f) => { (h[c] = h[c] || []).push(f); }, send: (c, d) => window.__sent.push([c, d]), call: async m => (m === 'kmixRender' ? window.__plan : null) };
      window.__mkWebm = () => new Promise(res => {
        const cv = document.createElement('canvas'); cv.width = 64; cv.height = 36; const x = cv.getContext('2d');
        const rec = new MediaRecorder(cv.captureStream(15), { mimeType: 'video/webm' }), parts = [];
        rec.ondataavailable = e => parts.push(e.data); rec.onstop = () => res(URL.createObjectURL(new Blob(parts, { type: 'video/webm' })));
        rec.start(); let n = 0; const t = setInterval(() => { x.fillStyle = 'hsl(' + (n * 30) + ',90%,50%)'; x.fillRect(0, 0, 64, 36); if (++n > 40) { clearInterval(t); rec.stop(); } }, 60);
      });
    });
    await page.goto('file://' + path.join(__dirname, '..', 'renderer', 'tv.html'));
    await page.waitForTimeout(250);
    const emit = (ch, d) => page.evaluate(([c, x]) => window.__emit(c, x), [ch, d]);
    const sent = () => page.evaluate(() => window.__sent.filter(s => s[0] === 'kmix-fps').map(s => s[1]));
    const vurl = await page.evaluate(() => window.__mkWebm()), vurl2 = await page.evaluate(() => window.__mkWebm());
    const V = (id, url) => ({ id, name: id, kind: 'video', path: 'x', loop: true, audio: false, url });
    const lay = (id, index, o) => Object.assign({ id, index, state: 'empty', clip: null, opacity: 1, blend: 'normal', zoneId: '' }, o || {});
    const plan = layers => ({ active: true, maxVideos: 6, layers, skipped: [], playing: 0 });
    await emit('kmix-render', plan([lay('L1', 0, { state: 'play', clip: V('c1', vurl) }), lay('L2', 1, { state: 'pause', clip: V('c2', vurl2), opacity: 0 })]));
    await page.waitForTimeout(500);

    // 1) chưa bật xem: không gửi gì
    await page.waitForTimeout(2300); assert.equal((await sent()).length, 0, 'chưa có kmix-fps-watch thì không đo/không gửi');

    // 2) bật xem: gửi mỗi giây, số thật cho lớp đang chạy; lớp tạm dừng có mặt nhưng playing:false
    await emit('kmix-fps-watch', true); await page.waitForTimeout(4200);
    let s = await sent(); assert.ok(s.length >= 3 && s.length <= 6, 'gửi ~1 lần/giây, thực tế ' + s.length);
    const last = s[s.length - 1];
    assert.ok(typeof last.raf === 'number' && last.raf > 5, 'rAF ' + last.raf); assert.equal(last.playing, 1); assert.equal(last.hidden, false);
    const l1 = last.layers.find(x => x.id === 'L1'), l2 = last.layers.find(x => x.id === 'L2');
    assert.ok(l1 && l1.playing === true && typeof l1.fps === 'number' && l1.fps > 2, 'lớp đang chạy có fps thật: ' + JSON.stringify(l1));
    assert.ok(!l2 || l2.playing === false, 'lớp tạm dừng không tính là đang chạy');
    assert.ok(last.layers.every(x => Object.keys(x).sort().join() === 'bad,drop,fps,id,nominal,playing,rate'), 'đúng các trường');

    // 3) đổi kế hoạch: bỏ lớp 1 thì ngừng theo dõi nó; dừng hết thì playing 0
    await emit('kmix-render', plan([lay('L1', 0), lay('L2', 1, { state: 'pause', clip: V('c2', vurl2), opacity: 0 })]));
    await page.waitForTimeout(1500); s = await sent(); const l3 = s[s.length - 1]; assert.equal(l3.playing, 0); assert.ok(!l3.layers.some(x => x.id === 'L1' && x.playing));

    // 4) tắt xem: ngừng gửi hẳn
    await emit('kmix-fps-watch', false); await page.waitForTimeout(300); const n0 = (await sent()).length; await page.waitForTimeout(2500); assert.equal((await sent()).length, n0, 'tắt rồi thì không gửi nữa');
    // bật/tắt lặp lại không nhân đôi hẹn giờ
    await emit('kmix-fps-watch', true); await emit('kmix-fps-watch', true); await emit('kmix-fps-watch', 'rác'); await page.waitForTimeout(150);
    const n1 = (await sent()).length; await page.waitForTimeout(2500); const dn = (await sent()).length - n1; assert.ok(dn <= 3, 'bật hai lần vẫn chỉ ~1 lần/giây: ' + dn);
    await page.close();
  }

  assert.deepEqual(errors, [], 'lỗi trang: ' + errors.join(' | '));
  await browser.close();
  console.log('kmix-fps-ui-test: OK');
})().catch(e => { console.error(e); process.exit(1); });
