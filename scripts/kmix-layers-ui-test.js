'use strict';
// GĐ18.4 — tv.html vẽ nhiều lớp SMIX: tầng đúng, mỗi lớp một ô chứa theo thứ tự, độ mờ + blend (add = plus-lighter), lớp ẩn thì TẠM DỪNG video (clip vẫn giữ),
// lớp bỏ/rỗng được dọn sạch (video về 0), vẽ lại cùng kế hoạch không dựng lại, rời SMIX dọn hết, BLACK che nhóm lớp, âm lượng đi theo, không đụng karaoke (R11).
const { chromium } = require('playwright');
const path = require('path'), assert = require('assert');

(async () => {
  const browser = await chromium.launch(), errors = [];
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  page.on('pageerror', e => errors.push(String(e)));
  await page.addInitScript(() => {
    const h = {}; window.__sent = []; window.__calls = [];
    window.__plan = null;
    window.__emit = (c, d) => (h[c] || []).forEach(f => f(d));
    window.ytp = { on: (c, f) => { (h[c] = h[c] || []).push(f); }, send: (c, d) => window.__sent.push([c, d]), call: async m => { window.__calls.push(m); return m === 'kmixRender' ? window.__plan : null; } };
    const png = c => { const cv = document.createElement('canvas'); cv.width = cv.height = 8; const x = cv.getContext('2d'); x.fillStyle = c; x.fillRect(0, 0, 8, 8); return cv.toDataURL('image/png'); };
    window.__img = { red: png('#f00'), green: png('#0f0') };
    window.__mkWebm = () => new Promise(res => {
      const cv = document.createElement('canvas'); cv.width = 64; cv.height = 36; const x = cv.getContext('2d');
      const rec = new MediaRecorder(cv.captureStream(15), { mimeType: 'video/webm' }), parts = [];
      rec.ondataavailable = e => parts.push(e.data); rec.onstop = () => res(URL.createObjectURL(new Blob(parts, { type: 'video/webm' })));
      rec.start(); let n = 0; const t = setInterval(() => { x.fillStyle = 'hsl(' + (n * 30) + ',90%,50%)'; x.fillRect(0, 0, 64, 36); if (++n > 20) { clearInterval(t); rec.stop(); } }, 60);
    });
  });
  await page.goto('file://' + path.join(__dirname, '..', 'renderer', 'tv.html'));
  await page.waitForTimeout(250);
  const emit = (ch, d) => page.evaluate(([c, x]) => window.__emit(c, x), [ch, d]);
  const vurl = await page.evaluate(() => window.__mkWebm());
  const vurl2 = await page.evaluate(() => window.__mkWebm());
  const imgR = await page.evaluate(() => window.__img.red), imgG = await page.evaluate(() => window.__img.green);
  const V = (id, url) => ({ id, name: id, kind: 'video', path: 'x', loop: true, audio: true, url });
  const I = (id, url) => ({ id, name: id, kind: 'image', path: 'x', loop: true, audio: false, url });
  const lay = (id, index, o) => Object.assign({ id, index, state: 'empty', clip: null, opacity: 1, blend: 'normal', zoneId: '' }, o || {});
  const plan = layers => ({ active: true, maxVideos: 6, layers, skipped: [], playing: 0 });
  const info = () => page.evaluate(() => {
    const out = {};
    document.querySelectorAll('#kmixbox .kx-layer').forEach(w => {
      const v = w.querySelector('video'), cs = getComputedStyle(w);
      out[w.dataset.layer] = { z: cs.zIndex, op: cs.opacity, blend: cs.mixBlendMode, vis: cs.visibility, clip: (w.querySelector('.mx-layer') || {}).dataset ? w.querySelector('.mx-layer').dataset.clip : null, paused: v ? v.paused : null, hasVideo: !!v };
    });
    return { layers: out, base: !document.querySelector('#kmixbox .kx-base').hidden, videos: window.createMixer.videoCount(), box: document.getElementById('kmixbox').hidden };
  });

  // 1) khung: #kmixbox z3, sau #mixbox trong DOM, dưới #ftb z4 và #fx z5; cô lập để blend không lộ karaoke; mặc định trống
  const z = await page.evaluate(() => { const g = id => getComputedStyle(document.getElementById(id)); const k = document.getElementById('kmixbox'), m = document.getElementById('mixbox');
    return { k: g('kmixbox').zIndex, iso: g('kmixbox').isolation, after: !!(m.compareDocumentPosition(k) & Node.DOCUMENT_POSITION_FOLLOWING), parent: k.parentElement.id, ftb: g('ftb').zIndex, fx: g('fx').zIndex }; });
  assert.deepEqual([z.k, z.iso, z.after, z.parent, z.ftb, z.fx], ['3', 'isolate', true, 'vbox', '4', '5'], 'tầng + cô lập');
  assert.deepEqual((await info()).layers, {}, 'mặc định chưa có lớp');
  assert.ok((await page.evaluate(() => window.__calls)).includes('kmixRender'), 'cửa sổ vừa mở hỏi kế hoạch vẽ');

  // karaoke nạp video để chứng minh SMIX không đụng
  await emit('state', { snap: { state: 'PLAYING' } });
  await emit('player', { type: 'load', mode: 'stream', key: 'k1', src: { video: { url: 'data:video/mp4;base64,AAAA' }, audio: null }, startMs: 0, volume: 70 });
  await page.waitForTimeout(500);
  const karSrc = () => page.evaluate(() => { const v = document.querySelector('#vbox > video'); return v ? v.getAttribute('src') : null; });
  const kar0 = await karSrc(); assert.ok(kar0, 'karaoke đã nạp');
  const evN = async () => (await page.evaluate(() => window.__sent)).filter(m => m[0] === 'player-event' && m[1].kind !== 'pos').length;
  const ev0 = await evN();

  // 2) bốn lớp: 2 video + 2 hình, alpha/blend khác nhau
  await emit('kmix-render', plan([
    lay('A', 0, { state: 'play', clip: V('v1', vurl) }),
    lay('B', 1, { state: 'play', clip: I('i1', imgR), opacity: 0.5, blend: 'add' }),
    lay('C', 2, { state: 'play', clip: V('v2', vurl2), opacity: 0.8, blend: 'multiply' }),
    lay('D', 3, { state: 'play', clip: I('i2', imgG), blend: 'screen' })
  ]));
  await page.waitForTimeout(600);
  let s = await info();
  assert.deepEqual(Object.keys(s.layers), ['A', 'B', 'C', 'D'], 'một ô chứa mỗi lớp');
  assert.deepEqual(['A', 'B', 'C', 'D'].map(k => s.layers[k].z), ['0', '1', '2', '3'], 'lớp cao nằm trên');
  assert.deepEqual(['A', 'B', 'C', 'D'].map(k => s.layers[k].clip), ['v1', 'i1', 'v2', 'i2'], 'mỗi lớp đúng clip');
  assert.deepEqual(['A', 'B', 'C', 'D'].map(k => s.layers[k].op), ['1', '0.5', '0.8', '1']);
  assert.deepEqual(['A', 'B', 'C', 'D'].map(k => s.layers[k].blend), ['normal', 'plus-lighter', 'multiply', 'screen'], 'blend: cộng = plus-lighter');
  // U4.3: 4 chế độ trộn mới -> CSS mix-blend-mode tương ứng (lớp A/B/C/D đổi blend, vẫn cùng clip, không dựng lại)
  await emit('kmix-render', plan([
    lay('A', 0, { state: 'play', clip: V('v1', vurl), blend: 'lighten' }),
    lay('B', 1, { state: 'play', clip: I('i1', imgR), opacity: 0.5, blend: 'overlay' }),
    lay('C', 2, { state: 'play', clip: V('v2', vurl2), opacity: 0.8, blend: 'difference' }),
    lay('D', 3, { state: 'play', clip: I('i2', imgG), blend: 'color-dodge' })
  ]));
  await page.waitForTimeout(300);
  s = await info();
  assert.deepEqual(['A', 'B', 'C', 'D'].map(k => s.layers[k].blend), ['lighten', 'overlay', 'difference', 'color-dodge'], 'U4.3: 4 blend mới -> mix-blend-mode');
  await emit('kmix-render', plan([
    lay('A', 0, { state: 'play', clip: V('v1', vurl) }),
    lay('B', 1, { state: 'play', clip: I('i1', imgR), opacity: 0.5, blend: 'add' }),
    lay('C', 2, { state: 'play', clip: V('v2', vurl2), opacity: 0.8, blend: 'multiply' }),
    lay('D', 3, { state: 'play', clip: I('i2', imgG), blend: 'screen' })
  ]));
  await page.waitForTimeout(300);
  s = await info();
  assert.equal(s.base, true, 'có lớp hiện: nền đen phía dưới bật'); assert.equal(s.videos, 2, '2 video đang giải mã');
  assert.equal(s.layers.A.paused, false); assert.equal(s.layers.C.paused, false);

  // 3) vẽ lại cùng kế hoạch (chỉ đổi độ mờ): KHÔNG dựng lại video, không phát lại từ đầu
  const vidId = () => page.evaluate(() => { const v = document.querySelector('#kmixbox [data-layer="A"] video'); v.__id = v.__id || Math.random(); return v.__id; });
  const id0 = await vidId();
  await emit('kmix-render', plan([
    lay('A', 0, { state: 'play', clip: V('v1', vurl), opacity: 0.3 }),
    lay('B', 1, { state: 'play', clip: I('i1', imgR), opacity: 0.5, blend: 'add' }),
    lay('C', 2, { state: 'play', clip: V('v2', vurl2), opacity: 0.8, blend: 'multiply' }),
    lay('D', 3, { state: 'play', clip: I('i2', imgG), blend: 'screen' })
  ]));
  await page.waitForTimeout(150);
  assert.equal(await vidId(), id0, 'đổi độ mờ không dựng lại video'); assert.equal((await info()).layers.A.op, '0.3');

  // 4) lớp ẩn / alpha 0 -> TẠM DỪNG video nhưng GIỮ clip; hiện lại thì chạy tiếp (cùng phần tử)
  await emit('kmix-render', plan([
    lay('A', 0, { state: 'pause', clip: V('v1', vurl), opacity: 0 }),
    lay('B', 1, { state: 'play', clip: I('i1', imgR), opacity: 0.5, blend: 'add' }),
    lay('C', 2, { state: 'play', clip: V('v2', vurl2), opacity: 0.8, blend: 'multiply' }),
    lay('D', 3, { state: 'play', clip: I('i2', imgG), blend: 'screen' })
  ]));
  await page.waitForTimeout(250);
  s = await info();
  assert.equal(s.layers.A.paused, true, 'lớp ẩn: video tạm dừng'); assert.equal(s.layers.A.vis, 'hidden'); assert.equal(s.layers.A.clip, 'v1', 'vẫn giữ clip');
  assert.equal(s.layers.C.paused, false, 'lớp khác vẫn chạy'); assert.equal(await vidId(), id0, 'không dựng lại');
  await emit('kmix-render', plan([
    lay('A', 0, { state: 'play', clip: V('v1', vurl), opacity: 1 }),
    lay('B', 1, { state: 'play', clip: I('i1', imgR), opacity: 0.5, blend: 'add' }),
    lay('C', 2, { state: 'play', clip: V('v2', vurl2), opacity: 0.8, blend: 'multiply' }),
    lay('D', 3, { state: 'play', clip: I('i2', imgG), blend: 'screen' })
  ]));
  await page.waitForTimeout(300);
  s = await info(); assert.equal(s.layers.A.paused, false, 'hiện lại: chạy tiếp'); assert.equal(s.layers.A.vis, 'visible'); assert.equal(await vidId(), id0);

  // 5) đổi clip của một lớp (ô khác) chỉ đổi lớp đó; lớp bị bỏ (skip)/rỗng được dọn sạch: video giảm
  await emit('kmix-render', plan([
    lay('A', 0, { state: 'skip' }),
    lay('B', 1, { state: 'play', clip: I('i2', imgG), opacity: 0.5, blend: 'add' }),
    lay('C', 2, { state: 'play', clip: V('v2', vurl2), opacity: 0.8, blend: 'multiply' }),
    lay('D', 3, { state: 'empty' })
  ]));
  await page.waitForTimeout(250);
  s = await info();
  assert.equal(s.layers.B.clip, 'i2', 'lớp B đổi clip'); assert.equal(s.layers.C.clip, 'v2');
  assert.equal(s.layers.A.hasVideo, false, 'lớp bỏ: nhả video'); assert.equal(s.layers.A.clip, null); assert.equal(s.layers.D.clip, null);
  assert.equal(s.videos, 1, 'chỉ còn 1 video giải mã');

  // 6) lớp biến mất khỏi kế hoạch (xoá lớp) -> gỡ ô chứa
  await emit('kmix-render', plan([lay('B', 0, { state: 'play', clip: I('i2', imgG) }), lay('C', 1, { state: 'play', clip: V('v2', vurl2), opacity: 0.8 })]));
  await page.waitForTimeout(200);
  s = await info(); assert.deepEqual(Object.keys(s.layers), ['B', 'C'], 'lớp bị xoá thì gỡ ô chứa');

  // 7) BLACK/STANDBY/TEST che nhóm lớp; LIVE hiện lại; clip vẫn còn
  await emit('player', { type: 'screen', mode: 'BLACK' }); assert.equal((await info()).box, true, 'BLACK: che các lớp');
  assert.deepEqual(Object.keys((await info()).layers), ['B', 'C'], 'clip vẫn còn bên dưới');
  await emit('player', { type: 'screen', mode: 'LIVE' }); assert.equal((await info()).box, false, 'LIVE: hiện lại');
  await emit('player', { type: 'screen', mode: 'TEST' }); assert.equal((await info()).box, true, 'TEST: che các lớp'); await emit('player', { type: 'screen', mode: 'LIVE' });

  // 8) âm lượng: lớp video có tiếng đi theo âm lượng nhạc (như hộp clip); tắt tiếng clip riêng thì im
  await emit('player', { type: 'volume', v: 40 }); await page.waitForTimeout(100);
  const vol = () => page.evaluate(() => { const v = document.querySelector('#kmixbox [data-layer="C"] video'); return v ? [Math.round(v.volume * 100), v.muted] : null; });
  assert.deepEqual(await vol(), [40, false], 'âm lượng theo nhạc');
  await emit('kmix-render', plan([lay('C', 0, { state: 'play', clip: Object.assign(V('v2', vurl2), { audio: false }) })])); await page.waitForTimeout(100);
  // clip cùng id/url nhưng audio đổi: lớp giữ nguyên (đổi tiếng cần dựng lại ở bước sau), không được lỗi
  assert.ok(await vol(), 'vẫn còn video');

  // 9) lớp mới dựng sau khi đổi âm lượng/loa vẫn đúng âm lượng
  await emit('kmix-render', plan([lay('C', 0, { state: 'play', clip: V('v2', vurl2) }), lay('E', 1, { state: 'play', clip: V('v3', vurl) })])); await page.waitForTimeout(500);
  const volE = await page.evaluate(() => { const v = document.querySelector('#kmixbox [data-layer="E"] video'); return Math.round(v.volume * 100); });
  assert.equal(volE, 40, 'lớp dựng sau cũng theo âm lượng hiện tại');

  // 10) rời SMIX: kế hoạch rỗng -> dọn hết (không còn video nào), đổi chế độ thì cửa sổ hỏi lại main
  const callsBefore = (await page.evaluate(() => window.__calls)).filter(m => m === 'kmixRender').length;
  await page.evaluate(() => { window.__plan = { active: false, maxVideos: 6, layers: [], skipped: [], playing: 0 }; });
  await emit('mode', 'FULL'); await page.waitForTimeout(250);
  assert.ok((await page.evaluate(() => window.__calls)).filter(m => m === 'kmixRender').length > callsBefore, 'đổi chế độ: hỏi lại kế hoạch');
  s = await info(); assert.deepEqual(s.layers, {}, 'rời SMIX: dọn hết lớp'); assert.equal(s.videos, 0, 'không còn video giải mã'); assert.equal(s.base, false);
  // kế hoạch hỏng/lạ không gây lỗi
  for (const bad of [null, undefined, 'x', 5, {}, { active: true }, { active: true, layers: 'x' }, { active: true, layers: [null, 5, {}] }]) await emit('kmix-render', bad);
  assert.deepEqual((await info()).layers, {}, 'kế hoạch lạ: không dựng gì');

  // 10b) GĐ18.6: lớp gán vùng chỉ chiếu đúng hình chữ nhật của vùng; hai lớp ở hai vùng = hai cánh; đổi vùng không dựng lại/không phát lại; canvas Tự động = toàn khung
  const eff = { canvas: { mode: 'custom', w: 1280, h: 720 }, zones: [{ id: 'zL', name: 'Trái', x: 0, y: 0, w: 640, h: 720 }, { id: 'zR', name: 'Phải', x: 640, y: 0, w: 640, h: 720 }] };
  await emit('led-output', { effective: eff });
  const rect = id => page.evaluate(i => { const w = document.querySelector('#kmixbox [data-layer="' + i + '"] .mx-layer'); if (!w) return null; const r = w.getBoundingClientRect(), k = document.getElementById('kmixbox').getBoundingClientRect(); return [Math.round(r.left - k.left), Math.round(r.top - k.top), Math.round(r.width), Math.round(r.height)]; }, id);
  await emit('kmix-render', plan([
    lay('P', 0, { state: 'play', clip: Object.assign(V('vz1', vurl), { zoneId: 'zL' }), zoneId: 'zL' }),
    lay('Q', 1, { state: 'play', clip: Object.assign(I('iz2', imgR), { zoneId: 'zR' }), zoneId: 'zR' }),
    lay('R', 2, { state: 'play', clip: I('iz3', imgG) })
  ]));
  await page.waitForTimeout(500);
  const stage = await page.evaluate(() => { const r = document.getElementById('stage').getBoundingClientRect(); return [Math.round(r.width), Math.round(r.height)]; });
  assert.deepEqual(await rect('P'), [0, 0, stage[0] / 2, stage[1]], 'lớp P chỉ chiếu nửa trái'); assert.deepEqual(await rect('Q'), [stage[0] / 2, 0, stage[0] / 2, stage[1]], 'lớp Q chỉ chiếu nửa phải (hai cánh)');
  assert.deepEqual(await rect('R'), [0, 0, stage[0], stage[1]], 'lớp không gán vùng: toàn khung');
  const vidP = () => page.evaluate(() => { const v = document.querySelector('#kmixbox [data-layer="P"] video'); v.__id = v.__id || Math.random(); return [v.__id, v.paused]; });
  const p0 = await vidP();
  await emit('kmix-render', plan([
    lay('P', 0, { state: 'play', clip: Object.assign(V('vz1', vurl), { zoneId: 'zR' }), zoneId: 'zR' }),
    lay('Q', 1, { state: 'play', clip: Object.assign(I('iz2', imgR), { zoneId: 'zR' }), zoneId: 'zR' }),
    lay('R', 2, { state: 'play', clip: I('iz3', imgG) })
  ]));
  await page.waitForTimeout(200);
  assert.deepEqual(await rect('P'), [stage[0] / 2, 0, stage[0] / 2, stage[1]], 'đổi vùng: chuyển sang nửa phải ngay'); assert.deepEqual(await vidP(), p0, 'đổi vùng không dựng lại video, không dừng');
  await emit('kmix-render', plan([
    lay('P', 0, { state: 'play', clip: Object.assign(V('vz1', vurl), { zoneId: 'zKhongCo' }), zoneId: 'zKhongCo' }),
    lay('Q', 1, { state: 'empty' }), lay('R', 2, { state: 'empty' })
  ]));
  await page.waitForTimeout(150);
  assert.deepEqual(await rect('P'), [0, 0, stage[0], stage[1]], 'vùng không còn trong Map: tạm chiếu toàn khung (không mất hình)');
  await emit('led-output', { effective: { canvas: { mode: 'auto' }, zones: [] } }); await page.waitForTimeout(100);
  assert.deepEqual(await rect('P'), [0, 0, stage[0], stage[1]], 'canvas Tự động: mọi lớp toàn khung');
  await emit('led-output', { effective: eff });
  await emit('kmix-render', plan([lay('P', 0, { state: 'play', clip: Object.assign(V('vz1', vurl), { zoneId: 'zL' }), zoneId: 'zL' })]));
  await page.waitForTimeout(150);
  assert.deepEqual(await rect('P'), [0, 0, stage[0] / 2, stage[1]], 'đổi Map (vùng quay lại): lớp vào đúng vùng ngay');
  await emit('led-output', { effective: { canvas: { mode: 'custom', w: 1280, h: 720 }, zones: [{ id: 'zL', name: 'Trái', x: 0, y: 0, w: 320, h: 360 }] } }); await page.waitForTimeout(100);
  assert.deepEqual(await rect('P'), [0, 0, stage[0] / 4, stage[1] / 2], 'sửa kích thước vùng trong Map: lớp theo ngay, không dựng lại');
  await emit('kmix-render', { active: false, layers: [] }); await page.waitForTimeout(100);

  // 11) R11: karaoke không bị đụng
  assert.equal(await karSrc(), kar0, 'karaoke giữ nguyên'); assert.equal(await evN(), ev0, 'không phát sinh sự kiện trình phát');
  assert.deepEqual(errors, [], 'không có lỗi trang: ' + errors.join(' | '));
  await browser.close();
  console.log('kmix-layers-ui-test OK');
})().catch(e => { console.error(e); process.exit(1); });
