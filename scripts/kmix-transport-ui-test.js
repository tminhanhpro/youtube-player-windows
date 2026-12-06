'use strict';
// U4.4 (Chromium) — cửa sổ TV điều khiển phát RIÊNG từng lớp SMIX bằng VIDEO THẬT: tạm dừng/chạy tiếp (clip vẫn giữ, không dựng lại, lớp khác vẫn chạy),
// chạy lại, tua (kể cả khi đang tạm dừng, kẹp trong thời lượng), ghi đè lặp (một lần -> báo "ended"; bật lặp lại thì chạy tiếp), báo ngược t/d/state mỗi ~500 ms
// chỉ khi main bật 'kmix-tp-watch', lệnh qua kênh 'kmix-transport', lớp hình tĩnh -> 'static', lệnh sai lớp bị từ chối, không đụng karaoke (R11).
// U4.5 (cuối file): cửa sổ SMIX THẬT (kmix.html) + "main" giả dùng ĐÚNG main/kmix.js — hàng nút ⏮ ⏯ ↻ ⏭, ô lặp, thanh tua + giờ, trạng thái, ô Hết clip.
// Cần ffmpeg (tạo webm có thời lượng thật 6 giây). Không có ffmpeg: các mục cần thời lượng được bỏ qua và ghi rõ — KHÔNG báo qua mục chưa chạy.
const { chromium } = require('playwright');
const path = require('path'), assert = require('assert'), os = require('os'), fs = require('fs'), cp = require('child_process');
const { Kmix } = require('../main/kmix');

(async () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'kxtp-'));
  const webm = path.join(tmp, 'six.webm');
  const ff = cp.spawnSync('ffmpeg', ['-y', '-loglevel', 'error', '-f', 'lavfi', '-i', 'testsrc=size=64x36:rate=10', '-t', '6', '-c:v', 'libvpx', '-b:v', '150k', '-an', webm]);
  const haveDur = ff.status === 0 && fs.existsSync(webm);
  if (!haveDur) console.log('GHI CHÚ: không có ffmpeg -> BỎ QUA các mục cần thời lượng thật (tua/chạy hết).');
  const browser = await chromium.launch(), errors = [];
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  page.on('pageerror', e => errors.push(String(e)));
  await page.addInitScript(() => {
    const h = {}; window.__sent = []; window.__calls = []; window.__plan = null;
    window.__emit = (c, d) => (h[c] || []).forEach(f => f(d));
    window.ytp = { on: (c, f) => { (h[c] = h[c] || []).push(f); }, send: (c, d) => window.__sent.push([c, d]), call: async m => { window.__calls.push(m); return m === 'kmixRender' ? window.__plan : null; } };
    const cv = document.createElement('canvas'); cv.width = cv.height = 8; const x = cv.getContext('2d'); x.fillStyle = '#f00'; x.fillRect(0, 0, 8, 8); window.__img = cv.toDataURL('image/png');
  });
  await page.goto('file://' + path.join(__dirname, '..', 'renderer', 'tv.html'));
  await page.waitForTimeout(250);
  const emit = (ch, d) => page.evaluate(([c, x]) => window.__emit(c, x), [ch, d]);
  const img = await page.evaluate(() => window.__img);
  const vurl = haveDur ? 'file://' + webm : await page.evaluate(() => new Promise(res => {
    const cv = document.createElement('canvas'); cv.width = 64; cv.height = 36; const x = cv.getContext('2d');
    const rec = new MediaRecorder(cv.captureStream(15), { mimeType: 'video/webm' }), parts = [];
    rec.ondataavailable = e => parts.push(e.data); rec.onstop = () => res(URL.createObjectURL(new Blob(parts, { type: 'video/webm' })));
    rec.start(); let n = 0; const t = setInterval(() => { x.fillStyle = 'hsl(' + (n * 30) + ',90%,50%)'; x.fillRect(0, 0, 64, 36); if (++n > 20) { clearInterval(t); rec.stop(); } }, 60);
  }));
  const V = (id, url, loop) => ({ id, name: id, kind: 'video', path: 'x', loop: loop !== false, audio: false, url });
  const I = (id, url) => ({ id, name: id, kind: 'image', path: 'x', loop: true, audio: false, url });
  const lay = (id, index, o) => Object.assign({ id, index, state: 'empty', clip: null, opacity: 1, blend: 'normal', zoneId: '' }, o || {});
  const plan = layers => ({ active: true, maxVideos: 6, layers, skipped: [], playing: 0 });
  const vid = id => page.evaluate(i => { const v = document.querySelector('#kmixbox .kx-layer[data-layer="' + i + '"] video'); return v ? { paused: v.paused, t: v.currentTime, d: v.duration, ended: v.ended, loop: v.loop, rs: v.readyState } : null; }, id);
  const info = () => page.evaluate(() => { const out = {}; document.querySelectorAll('#kmixbox .kx-layer').forEach(w => { const v = w.querySelector('video'); out[w.dataset.layer] = { clip: (w.querySelector('.mx-layer') || {}).dataset ? w.querySelector('.mx-layer').dataset.clip : null, vids: w.querySelectorAll('video').length }; }); return { layers: out, videos: window.createMixer.videoCount() }; });
  const waitFor = async (fn, ms, what) => { const t0 = Date.now(); for (;;) { const r = await fn(); if (r) return r; if (Date.now() - t0 > (ms || 4000)) throw new Error('hết giờ chờ: ' + what); await page.waitForTimeout(60); } };
  // bắt báo ngược qua đúng kênh thật (ytp.send('kmix-tp', …)) — không cần gọi trực tiếp bộ vẽ
  const tpMsgs = () => page.evaluate(() => window.__sent.filter(m => m[0] === 'kmix-tp').map(m => m[1]));
  const lastRow = async id => { const m = await tpMsgs(); for (let i = m.length - 1; i >= 0; i--) { const r = (m[i] || []).find(x => x.id === id); if (r) return r; } return null; };

  // 0) cửa sổ vừa mở: không hẹn giờ báo ngược khi main chưa bật 'kmix-tp-watch'
  await emit('kmix-render', plan([lay('A', 0, { state: 'play', clip: V('v1', vurl) }), lay('B', 1, { state: 'play', clip: V('v2', vurl) }), lay('I', 2, { state: 'play', clip: I('i1', img) })]));
  await waitFor(async () => { const a = await vid('A'), b = await vid('B'); return a && b && a.rs >= 2 && !a.paused && !b.paused; }, 6000, 'hai video chạy');
  await page.waitForTimeout(1300);
  assert.equal((await tpMsgs()).length, 0, 'chưa bật watch: không báo ngược (không tốn máy)');

  // 1) bật watch: ~500 ms một lần, có t/d/state; lớp hình tĩnh = static; lớp video = play
  await emit('kmix-tp-watch', true);
  await waitFor(async () => (await tpMsgs()).length >= 3, 3000, '≥ 3 lần báo');
  const rows0 = (await tpMsgs()).pop(); assert.deepEqual(rows0.map(r => r.id).sort(), ['A', 'B', 'I'], 'mỗi lớp có clip một dòng');
  const rA = rows0.find(r => r.id === 'A'), rI = rows0.find(r => r.id === 'I');
  assert.equal(rA.state, 'play'); assert.ok(rA.t >= 0); assert.equal(rI.state, 'static', 'hình tĩnh không có giờ'); assert.equal(rI.d, 0);
  if (haveDur) assert.ok(Math.abs(rA.d - 6) < 0.6, 'thời lượng thật ≈ 6 giây, được: ' + rA.d);
  const n1 = (await tpMsgs()).length; await page.waitForTimeout(1100); const n2 = (await tpMsgs()).length;
  assert.ok(n2 - n1 >= 1 && n2 - n1 <= 4, 'nhịp ~500 ms (1,1 giây được 1–4 lần), được ' + (n2 - n1));

  // 2) tạm dừng riêng lớp A: video A dừng, clip vẫn giữ, KHÔNG dựng lại; lớp B vẫn chạy
  const before = await info();
  const planAB = o => plan([lay('A', 0, Object.assign({ state: 'play', clip: V('v1', vurl) }, o || {})), lay('B', 1, { state: 'play', clip: V('v2', vurl) }), lay('I', 2, { state: 'play', clip: I('i1', img) })]);
  await emit('kmix-render', planAB({ paused: true }));
  await waitFor(async () => (await vid('A')).paused, 2000, 'A tạm dừng');
  const a1 = await vid('A'); await page.waitForTimeout(500); const a2 = await vid('A'), b2 = await vid('B');
  assert.ok(Math.abs(a2.t - a1.t) < 0.02, 'A đứng yên khi tạm dừng'); assert.equal(b2.paused, false, 'lớp B không bị đụng');
  assert.deepEqual(await info(), before, 'tạm dừng không dựng lại lớp/video (cùng clip, cùng số video)');
  await waitFor(async () => (await lastRow('A') || {}).state === 'pause', 2500, 'báo ngược A = pause');
  const b3 = await vid('B'); await page.waitForTimeout(400); assert.ok((await vid('B')).t > b3.t + 0.2, 'B vẫn chạy tiếp');

  // 3) tua khi đang tạm dừng: tới đúng giây, vẫn tạm dừng (xem khung hình); chạy tiếp thì chạy từ chỗ đó
  if (haveDur) {
    await emit('kmix-transport', { layerId: 'A', op: 'seek', t: 4 });
    await waitFor(async () => Math.abs((await vid('A')).t - 4) < 0.3, 2500, 'tua tới 4 giây');
    assert.equal((await vid('A')).paused, true, 'tua không làm chạy tiếp');
    await waitFor(async () => { const r = await lastRow('A'); return r && Math.abs(r.t - 4) < 0.3 && r.state === 'pause'; }, 2500, 'báo ngược thấy t≈4');
    await emit('kmix-render', planAB());
    await waitFor(async () => { const a = await vid('A'); return !a.paused && a.t > 4.05; }, 2500, 'chạy tiếp từ chỗ đã tua');
    // tua vượt thời lượng: kẹp ngay trước cuối (đang tạm dừng nên không bị lặp mất), không bị coi là đã hết
    await emit('kmix-render', planAB({ paused: true })); await waitFor(async () => (await vid('A')).paused, 2000, 'A tạm dừng để thử tua quá cuối');
    await emit('kmix-transport', { layerId: 'A', op: 'seek', t: 9999 });
    await waitFor(async () => { const a = await vid('A'); return a.t > 5.5 && a.t <= a.d; }, 2500, 'tua tới cuối bị kẹp trong thời lượng');
    assert.equal((await vid('A')).ended, false, 'tua quá cuối vẫn còn khung cuối, chưa tính là hết');
    await emit('kmix-render', planAB()); await waitFor(async () => !(await vid('A')).paused, 2000, 'A chạy tiếp sau khi tua quá cuối');
  }
  // 4) chạy lại: về đầu rồi chạy
  await emit('kmix-transport', { layerId: 'A', op: 'restart', t: 0 });
  await waitFor(async () => { const a = await vid('A'); return a.t < 0.8 && !a.paused; }, 2500, 'chạy lại về đầu');
  // chạy lại khi đang tạm dừng: về đầu và GIỮ tạm dừng
  await emit('kmix-render', planAB({ paused: true })); await waitFor(async () => (await vid('A')).paused, 2000, 'A tạm dừng lần 2');
  if (haveDur) { await emit('kmix-transport', { layerId: 'A', op: 'seek', t: 3 }); await waitFor(async () => Math.abs((await vid('A')).t - 3) < 0.3, 2500, 'tua 3'); }
  await emit('kmix-transport', { layerId: 'A', op: 'restart', t: 0 });
  await waitFor(async () => (await vid('A')).t < 0.3, 2500, 'về đầu khi đang tạm dừng'); assert.equal((await vid('A')).paused, true, 'chạy lại khi đang tạm dừng vẫn tạm dừng');
  await emit('kmix-render', planAB()); await waitFor(async () => !(await vid('A')).paused, 2000, 'A chạy tiếp');

  // 5) ghi đè lặp: clip lặp (mặc định) -> loop=true; loop:false -> chạy một lần; hết thì báo 'ended' (khung cuối còn đó); bật lặp lại thì chạy tiếp
  assert.equal((await vid('A')).loop, true, 'mặc định theo cờ clip (lặp)');
  await emit('kmix-render', planAB({ loop: false })); await waitFor(async () => (await vid('A')).loop === false, 2000, 'loop=false');
  if (haveDur) {
    await emit('kmix-transport', { layerId: 'A', op: 'seek', t: 5.4 });
    await waitFor(async () => (await vid('A')).ended, 5000, 'A chạy hết (không lặp)');
    await waitFor(async () => (await lastRow('A') || {}).state === 'ended', 2500, 'báo ngược A = ended');
    await emit('kmix-render', planAB({ loop: true }));
    await waitFor(async () => { const a = await vid('A'); return a.loop === true && !a.ended && !a.paused && a.t < 3; }, 3000, 'bật lặp khi đã hết -> chạy lại từ đầu');
  }
  await emit('kmix-render', planAB({ loop: true })); assert.equal((await vid('A')).loop, true);
  await emit('kmix-render', planAB()); await waitFor(async () => (await vid('A')).loop === true, 2000, 'bỏ ghi đè -> theo clip');
  // clip KHÔNG lặp theo cờ gốc: không ghi đè = một lần; ghi đè true = lặp; bỏ ghi đè = về một lần
  const planC = o => plan([lay('A', 0, Object.assign({ state: 'play', clip: V('v1', vurl, false) }, o || {}))]);
  await emit('kmix-render', planC()); await waitFor(async () => (await vid('A')) && (await vid('A')).loop === false, 3000, 'clip không lặp: loop=false');
  await emit('kmix-render', planC({ loop: true })); await waitFor(async () => (await vid('A')).loop === true, 2000, 'ghi đè bật lặp');
  await emit('kmix-render', planC()); await waitFor(async () => (await vid('A')).loop === false, 2000, 'bỏ ghi đè -> về cờ của clip');

  // 6) lệnh sai: lớp lạ, lớp hình tĩnh, kiểu lạ, số lạ -> không đổi gì, không lỗi
  await emit('kmix-render', planAB());
  await waitFor(async () => { const a = await vid('A'), b = await vid('B'); return a && b && !a.paused && !b.paused; }, 3000, 'chạy lại 3 lớp');
  const snap = await vid('B');
  for (const c of [{ layerId: 'Zzz', op: 'restart', t: 0 }, { layerId: 'I', op: 'seek', t: 1 }, { layerId: 'B', op: 'bay', t: 1 }, { layerId: 'B', op: 'seek', t: 'x' }, { layerId: 'B', op: 'seek', t: -3 }, null, 'x', { op: 'restart' }]) await emit('kmix-transport', c);
  await page.waitForTimeout(300); const snap2 = await vid('B'); assert.ok(snap2.t >= snap.t && snap2.t < snap.t + 1.2 && !snap2.paused, 'lệnh sai không làm gì lạ (không nhảy, không dừng)');

  // 7) tắt watch: ngừng báo; lớp bị gỡ khỏi kế hoạch thì không còn dòng; rời SMIX (kế hoạch rỗng) -> không còn dòng nào
  await emit('kmix-tp-watch', false); await page.waitForTimeout(200); const nOff = (await tpMsgs()).length; await page.waitForTimeout(1200);
  assert.equal((await tpMsgs()).length, nOff, 'tắt watch: ngừng hẳn');
  await emit('kmix-tp-watch', true); await emit('kmix-tp-watch', true); await page.waitForTimeout(100);
  await emit('kmix-render', plan([lay('A', 0, { state: 'play', clip: V('v1', vurl) })])); await page.waitForTimeout(800);
  assert.deepEqual((await tpMsgs()).pop().map(r => r.id), ['A'], 'lớp đã gỡ không còn báo');
  const nDup = (await tpMsgs()).length; await page.waitForTimeout(1100); assert.ok((await tpMsgs()).length - nDup <= 4, 'bật watch hai lần không nhân đôi hẹn giờ');
  await emit('kmix-render', { active: false, layers: [] }); await page.waitForTimeout(800);
  assert.deepEqual((await tpMsgs()).pop(), [], 'rời SMIX: không còn lớp nào để báo');
  await emit('kmix-tp-watch', false);

  // 8) R11: lệnh phát từng lớp không gọi thêm lệnh nào lên main (chỉ send báo ngược)
  const calls = await page.evaluate(() => window.__calls); assert.ok(calls.every(c => c === 'kmixRender' || !/kmix/i.test(c)), 'TV không gọi lệnh SMIX nào ngoài kmixRender: ' + calls.join());

  // ============================================================ 9) U4.5 — giao diện điều khiển từng lớp trong cửa sổ SMIX (kmix.html) + main giả dùng ĐÚNG main/kmix.js
  {
    const mem = {}, store = { get: (k, d) => (mem[k] === undefined ? d : mem[k]), set: (k, v) => { mem[k] = JSON.parse(JSON.stringify(v)); } };
    const slot = (id, name) => ({ id, name, type: 'local', missing: false });
    const grid = { tabs: [{ id: 'tA', name: 'Nền', color: '#e53935', count: 4, slots: [slot('kA1', 'Sóng biển'), slot('kA2', 'Pháo hoa'), slot('kA3', 'Logo'), slot('kA4', 'Hoa')] }], max: { tabs: 8, slots: 12 } };
    const km = new Kmix(store, { clipHas: id => grid.tabs.some(t => t.slots.some(c => c && c.id === id)) });
    const p2 = await browser.newPage({ viewport: { width: 1280, height: 1100 } }), calls2 = [], cmds = [], errs2 = [];
    p2.on('pageerror', e => errs2.push(String(e))); p2.on('dialog', d => d.dismiss());
    const push2 = () => p2.evaluate(v => window.__emit('kmix', v), km.view());
    await p2.exposeFunction('__call', async (m, a) => {
      calls2.push(m);
      switch (m) {
        case 'getMode': return 'SMIX'; case 'clipsList': return grid; case 'kmixGet': return km.view();
        case 'getLedOutput': return { effective: { canvas: { mode: 'auto' }, zones: [] } };
        case 'kmixBeatGet': return { bpm: 120, running: false, pending: 0 }; case 'kmixFpsGet': case 'kmixRender': return null;
        case 'kmixRunCell': { const r = km.runCell(a[0], a[1]); if (!r.reason) await push2(); return r; }
        case 'kmixStopLayer': { const r = km.stopLayer(a[0]); if (!r.reason) await push2(); return r; }
        case 'kmixLayerSet': { const r = km.layerSet(a[0], a[1]); if (!r.reason) await push2(); return r; }
        case 'kmixTransportSet': { const r = km.transportSet(a[0], a[1]); if (!r.reason) await push2(); return r; }
        case 'kmixTransportCmd': { const r = km.transportCmd(a[0], a[1], a[2]); if (!r.reason) cmds.push(r.cmd); return r.reason ? { reason: r.reason } : { reason: null }; }
        case 'kmixStepClip': { const r = km.stepClip(a[0], a[1]); if (!r.reason) await push2(); return r; }
        case 'kmixEmptyModeSet': { const r = km.setEmptyMode(a[0]); if (!r.reason) await push2(); return r; }
      }
      throw new Error('lệnh không được gọi từ cửa sổ SMIX trong test này: ' + m);
    });
    await p2.addInitScript(() => {
      const h = {}; window.close = () => {}; window.__emit = (c, d) => (h[c] || []).forEach(f => f(d));
      window.ytp = { on: (c, f) => { (h[c] = h[c] || []).push(f); }, send: () => {}, call: (m, a) => window.__call(m, a || []) };
    });
    const s0 = km.get(), dk = s0.deck, LI = s0.layers.map(l => l.id);   // lớp 0 = DƯỚI cùng; hàng đầu trên màn = lớp 3
    km.cellSet(dk, 0, 0, 'kA1'); km.cellSet(dk, 0, 2, 'kA3'); km.cellSet(dk, 0, 4, 'kA4');   // hàng của lớp 0 có 3 ô (cột 0, 2, 4)
    await p2.goto('file://' + path.join(__dirname, '..', 'renderer', 'kmix.html'));
    await p2.waitForFunction(() => window.__kmixReady === true);
    const hd = L => p2.locator('#mx .lh').nth(3 - L);   // L = số thứ tự lớp (0 = dưới cùng)
    const q = (L, sel) => hd(L).locator(sel);
    const tx = async (L, sel) => (await q(L, sel).textContent());
    const dis2 = async (L, sel) => q(L, sel).isDisabled();
    const emitTp = rows => p2.evaluate(r => window.__emit('kmix-tp', r), rows);
    const st2 = () => p2.$eval('#stMain', e => e.textContent);
    const idle2 = () => p2.waitForTimeout(80);

    // 9a) cấu trúc: mỗi lớp có đủ nút, ô lặp 3 giá trị, thanh tua, giờ, trạng thái
    assert.equal(await p2.locator('#mx .lh').count(), 4);
    for (let L = 0; L < 4; L++) {
      assert.deepEqual(await hd(L).locator('.l3 button.tp').allTextContents(), ['⏮', '⏸', '↻', '⏭'], 'lớp ' + L + ': ⏮ ⏯ ↻ ⏭');
      assert.deepEqual(await hd(L).locator('.l3 select.lo option').allTextContents(), ['Theo clip', 'Lặp', 'Một lần']);
      assert.equal(await q(L, '.l4 input.sk').count(), 1); assert.equal(await tx(L, '.l4 .tm'), '--:-- / --:--'); assert.equal(await tx(L, '.l3 .tst'), 'Dừng');
      assert.equal(await hd(L).locator('.l2 input[type=range]').count(), 1, 'thanh độ mờ vẫn đúng một cái');
    }
    assert.equal(await p2.$eval('#emptySel', e => e.value), 'keep', 'Hết clip mặc định = Giữ lớp (như cũ)');
    assert.deepEqual(await p2.$$eval('#emptySel option', o => o.map(x => x.textContent)), ['Giữ lớp', 'Xoá lớp']);

    // 9b) chưa chạy clip: ▶⏸ ↻ lặp tua mờ; ⏮⏭ chỉ sáng khi hàng có clip
    for (const sel of ['.l3 button.tp:nth-child(2)', '.l3 button.tp:nth-child(3)', '.l3 select.lo', '.l4 input.sk']) assert.equal(await dis2(0, sel), true, 'chưa chạy: mờ ' + sel);
    assert.equal(await dis2(0, '.l3 button.tp:nth-child(1)'), false, 'hàng có clip: ⏮ sáng'); assert.equal(await dis2(0, '.l3 button.tp:nth-child(4)'), false);
    assert.equal(await dis2(1, '.l3 button.tp:nth-child(1)'), true, 'hàng không có ô nào: ⏮ mờ'); assert.equal(await dis2(1, '.l3 button.tp:nth-child(4)'), true);

    // 9c) bấm ⏭ khi chưa chạy: chạy ô ĐẦU hàng (cột 0); ⏭ nữa: cột 2; ⏮: về cột 0; ⏮ từ cột 0: quay vòng tới cột 4
    await q(0, '.l3 button.tp:nth-child(4)').click(); await idle2();
    assert.deepEqual(km.runningList().map(r => [r.layerId, r.clipId, r.col]), [[LI[0], 'kA1', 0]], '⏭ lần đầu = ô đầu hàng'); assert.ok((await st2()).includes('Lớp 1') && (await st2()).includes('Sóng biển'), 'báo ở thanh dưới: ' + await st2());
    await q(0, '.l3 button.tp:nth-child(4)').click(); await idle2(); assert.equal(km.runningList()[0].col, 2, '⏭ bỏ qua cột trống');
    await q(0, '.l3 button.tp:nth-child(1)').click(); await idle2(); assert.equal(km.runningList()[0].col, 0, '⏮ lùi lại');
    await q(0, '.l3 button.tp:nth-child(1)').click(); await idle2(); assert.equal(km.runningList()[0].col, 4, '⏮ từ ô đầu: quay vòng tới ô cuối');
    await q(0, '.l3 button.tp:nth-child(4)').click(); await idle2(); assert.equal(km.runningList()[0].col, 0, '⏭ từ ô cuối: quay vòng về ô đầu');
    await q(1, '.l3 button.tp:nth-child(4)').click({ force: true }).catch(() => {}); await idle2();
    assert.equal(km.runningList().length, 1, 'nút mờ (hàng trống) không chạy gì');

    // 9d) đang chạy, chưa có số liệu từ Output: "Đang chạy", nút sáng, giờ --:--, thanh tua mờ (chưa có thời lượng)
    assert.equal(await tx(0, '.l3 .tst'), 'Đang chạy'); assert.equal(await dis2(0, '.l3 button.tp:nth-child(2)'), false); assert.equal(await dis2(0, '.l4 input.sk'), true, 'chưa có thời lượng thì không tua');
    assert.equal(await tx(0, '.l4 .tm'), '--:-- / --:--');
    assert.equal(await q(0, '.l3 button.tp:nth-child(2)').textContent(), '⏸', 'đang chạy: nút là ⏸');

    // 9e) có số liệu: giờ mm:ss, thanh tua theo tỷ lệ, hh:mm:ss khi ≥ 1 giờ
    await emitTp([{ id: LI[0], t: 12.4, d: 194, state: 'play' }]); await idle2();
    assert.equal(await tx(0, '.l4 .tm'), '00:12 / 03:14', 'giờ'); assert.equal(await q(0, '.l4 input.sk').inputValue(), '64', '12,4/194 ≈ 64‰'); assert.equal(await dis2(0, '.l4 input.sk'), false);
    assert.equal(await tx(0, '.l3 .tst'), 'Đang chạy');
    await emitTp([{ id: LI[0], t: 3725, d: 7300, state: 'play' }]); await idle2(); assert.equal(await tx(0, '.l4 .tm'), '1:02:05 / 2:01:40', 'từ 1 giờ: h:mm:ss');
    await emitTp([{ id: LI[0], t: 12.4, d: 194, state: 'play' }, { id: 'lLaLaLa', t: 1, d: 2, state: 'play' }]); await idle2(); assert.equal(await tx(1, '.l4 .tm'), '--:-- / --:--', 'lớp không có số liệu: không bịa giờ');

    // 9f) ⏸ / ▶: đi qua kmixTransportSet; nút đổi chữ + trạng thái "Tạm dừng"; bấm lại = chạy tiếp
    await q(0, '.l3 button.tp:nth-child(2)').click(); await idle2();
    assert.deepEqual(km.view().transport[LI[0]], { paused: true, loop: null }, 'main nhận tạm dừng'); assert.equal(await q(0, '.l3 button.tp:nth-child(2)').textContent(), '▶'); assert.equal(await tx(0, '.l3 .tst'), 'Tạm dừng');
    assert.equal(await q(0, '.l3 button.tp:nth-child(2)').getAttribute('aria-pressed'), 'true');
    await q(0, '.l3 button.tp:nth-child(2)').click(); await idle2();
    assert.deepEqual(km.view().transport, {}, 'chạy tiếp: dọn trạng thái'); assert.equal(await q(0, '.l3 button.tp:nth-child(2)').textContent(), '⏸'); assert.equal(await tx(0, '.l3 .tst'), 'Đang chạy');

    // 9g) ↻: gửi lệnh restart; khi đang tạm dừng thì chạy tiếp luôn rồi chạy lại
    cmds.length = 0; await q(0, '.l3 button.tp:nth-child(3)').click(); await idle2();
    assert.deepEqual(cmds, [{ layerId: LI[0], op: 'restart', t: 0 }], '↻ = lệnh restart cho đúng lớp');
    await q(0, '.l3 button.tp:nth-child(2)').click(); await idle2(); assert.equal(km.view().transport[LI[0]].paused, true);
    cmds.length = 0; await q(0, '.l3 button.tp:nth-child(3)').click(); await idle2();
    assert.deepEqual(cmds, [{ layerId: LI[0], op: 'restart', t: 0 }]); assert.deepEqual(km.view().transport, {}, '↻ khi đang tạm dừng: chạy tiếp luôn');

    // 9h) thanh tua: kéo (input) chỉ xem trước giờ, KHÔNG gửi lệnh; thả (change) mới gửi seek; số liệu mới đến khi đang kéo không giật thanh
    cmds.length = 0;
    await p2.evaluate(id => { const sk = [...document.querySelectorAll('#mx .lh')].find(h => h.querySelector('.sk')); return sk; }, LI[0]);
    const skSet = async (L, v, ev) => hd(L).locator('.l4 input.sk').evaluate((e, [val, evs]) => { e.value = String(val); for (const n of evs) e.dispatchEvent(new Event(n, { bubbles: true })); }, [v, ev]);
    await skSet(0, 500, ['input']); assert.equal(await tx(0, '.l4 .tm'), '01:37 / 03:14', 'xem trước giờ khi kéo (500‰ của 194 giây)'); assert.deepEqual(cmds, [], 'đang kéo: chưa gửi lệnh');
    await emitTp([{ id: LI[0], t: 20, d: 194, state: 'play' }]); await idle2(); assert.equal(await tx(0, '.l4 .tm'), '01:37 / 03:14', 'đang kéo: số liệu mới không ghi đè'); assert.equal(await q(0, '.l4 input.sk').inputValue(), '500');
    await skSet(0, 500, ['change']); await idle2(); assert.deepEqual(cmds, [{ layerId: LI[0], op: 'seek', t: 97 }], 'thả: seek tới 97 giây');
    await emitTp([{ id: LI[0], t: 97, d: 194, state: 'play' }]); await idle2(); assert.equal(await tx(0, '.l4 .tm'), '01:37 / 03:14'); assert.equal(await q(0, '.l4 input.sk').inputValue(), '500', 'thả xong thì lại theo số liệu');

    // 9i) ô lặp: Theo clip / Lặp / Một lần -> kmixTransportSet; về Theo clip thì main dọn
    const lo = hd(0).locator('.l3 select.lo');
    await lo.selectOption('off'); await idle2(); assert.deepEqual(km.view().transport[LI[0]], { paused: false, loop: false });
    await lo.selectOption('on'); await idle2(); assert.deepEqual(km.view().transport[LI[0]], { paused: false, loop: true });
    await lo.selectOption(''); await idle2(); assert.deepEqual(km.view().transport, {}, 'Theo clip = main xoá ghi đè'); assert.equal(await lo.inputValue(), '');
    await lo.selectOption('off'); await idle2(); await q(0, '.l3 button.tp:nth-child(2)').click(); await idle2();
    assert.equal(await lo.inputValue(), 'off', 'tạm dừng không làm mất ô lặp'); await q(0, '.l3 button.tp:nth-child(2)').click(); await idle2(); await lo.selectOption(''); await idle2();

    // 9j) clip đã hết: trạng thái "Đã hết", ▶ = chạy lại từ đầu (restart), không phải "chạy tiếp"
    await emitTp([{ id: LI[0], t: 194, d: 194, state: 'ended' }]); await idle2();
    assert.equal(await tx(0, '.l3 .tst'), 'Đã hết'); assert.equal(await q(0, '.l3 button.tp:nth-child(2)').textContent(), '▶');
    cmds.length = 0; await q(0, '.l3 button.tp:nth-child(2)').click(); await idle2(); assert.deepEqual(cmds, [{ layerId: LI[0], op: 'restart', t: 0 }], '▶ sau khi hết = restart'); assert.deepEqual(km.view().transport, {}, 'không đặt tạm dừng');

    // 9k) trạng thái khác: đang tải; hình tĩnh/Template (không có giờ) -> ▶⏸ ↻ lặp tua mờ, nhưng ⏮⏭ vẫn dùng được
    await emitTp([{ id: LI[0], t: 0, d: 0, state: 'loading' }]); await idle2(); assert.equal(await tx(0, '.l3 .tst'), 'Đang tải');
    await emitTp([{ id: LI[0], t: 0, d: 0, state: 'static' }]); await idle2();
    assert.ok((await tx(0, '.l3 .tst')).includes('không có giờ'), 'hình tĩnh'); for (const sel of ['.l3 button.tp:nth-child(2)', '.l3 button.tp:nth-child(3)', '.l3 select.lo', '.l4 input.sk']) assert.equal(await dis2(0, sel), true, 'hình tĩnh: mờ ' + sel);
    assert.equal(await dis2(0, '.l3 button.tp:nth-child(4)'), false, 'hình tĩnh: ⏭ vẫn dùng được'); assert.equal(await tx(0, '.l4 .tm'), '--:-- / --:--');
    await emitTp([{ id: LI[0], t: 5, d: 194, state: 'pause' }]); await idle2(); assert.equal(await tx(0, '.l3 .tst'), 'Tạm dừng', 'Output báo pause thì hiện Tạm dừng');

    // 9l) số liệu cũ quá 3,5 giây thì bỏ (không giữ giờ cũ); main tắt watch (null) thì xoá ngay
    await emitTp([{ id: LI[0], t: 12, d: 194, state: 'play' }]); await idle2(); assert.equal(await tx(0, '.l4 .tm'), '00:12 / 03:14');
    await p2.waitForTimeout(4700); assert.equal(await tx(0, '.l4 .tm'), '--:-- / --:--', 'số liệu cũ bị bỏ'); assert.equal(await tx(0, '.l3 .tst'), 'Đang chạy', 'quay về suy từ dữ liệu main');
    await emitTp([{ id: LI[0], t: 12, d: 194, state: 'play' }]); await idle2(); await emitTp(null); await idle2(); assert.equal(await tx(0, '.l4 .tm'), '--:-- / --:--', 'null (tắt watch) xoá ngay');

    // 9m) ■ dừng lớp (nút cũ) -> "Dừng", nút mờ lại; lớp KHOÁ vẫn phát được (khoá chỉ chặn sửa lớp)
    await q(0, '.l1 button:has-text("■")').click(); await idle2(); assert.equal(await tx(0, '.l3 .tst'), 'Dừng'); assert.equal(await dis2(0, '.l3 button.tp:nth-child(2)'), true);
    await q(0, '.l3 button.tp:nth-child(4)').click(); await idle2(); assert.equal(km.runningList().length, 1);
    km.layerSet(LI[0], { locked: true }); await push2(); await idle2();
    assert.equal(await dis2(0, '.l3 button.tp:nth-child(2)'), false, 'lớp khoá: ⏸ vẫn dùng được'); assert.equal(await dis2(0, '.l3 button.tp:nth-child(1)'), false);
    await q(0, '.l3 button.tp:nth-child(2)').click(); await idle2(); assert.equal(km.view().transport[LI[0]].paused, true, 'lớp khoá vẫn tạm dừng được');
    await q(0, '.l3 button.tp:nth-child(2)').click(); await idle2(); km.layerSet(LI[0], { locked: false }); km.stopAll(); await push2(); await idle2();

    // 9n) ô Hết clip: Giữ lớp / Xoá lớp -> kmixEmptyModeSet, lưu ở main, thanh dưới báo, giao diện theo dữ liệu
    await p2.selectOption('#emptySel', 'clear'); await idle2();
    assert.equal(km.get().emptyMode, 'clear'); assert.ok((await st2()).includes('Xoá lớp')); assert.equal(await p2.$eval('#emptySel', e => e.value), 'clear');
    await p2.selectOption('#emptySel', 'keep'); await idle2(); assert.ok(!('emptyMode' in km.get()), 'về Giữ lớp: không để lại vết'); assert.ok((await st2()).includes('Giữ lớp'));
    km.setEmptyMode('clear'); await push2(); await idle2(); assert.equal(await p2.$eval('#emptySel', e => e.value), 'clear', 'đổi từ nơi khác thì ô theo dữ liệu'); km.setEmptyMode('keep'); await push2();

    // 9o) chỉ gọi các lệnh SMIX đã có + không lỗi JS
    const allowed2 = new Set(['getMode', 'clipsList', 'kmixGet', 'getLedOutput', 'kmixBeatGet', 'kmixFpsGet', 'kmixRender', 'kmixRunCell', 'kmixStopLayer', 'kmixLayerSet', 'kmixTransportSet', 'kmixTransportCmd', 'kmixStepClip', 'kmixEmptyModeSet']);
    assert.ok(calls2.every(c => allowed2.has(c)), 'chỉ gọi lệnh SMIX: ' + [...new Set(calls2.filter(c => !allowed2.has(c)))].join());
    assert.deepEqual(errs2, [], 'cửa sổ SMIX không lỗi JS: ' + errs2.join(' | '));
    await p2.close();
  }

  assert.deepEqual(errors, [], 'không lỗi JS: ' + errors.join(' | '));
  await browser.close(); try { fs.rmSync(tmp, { recursive: true, force: true }); } catch (e) { /* ignore */ }
  console.log('kmix-transport-ui-test: OK' + (haveDur ? '' : ' (BỎ QUA mục tua/hết — không có ffmpeg)'));
})().catch(e => { console.error(e); process.exit(1); });
