'use strict';
// U5.2 — cửa sổ TV (tv.html) vẽ 3 CÁNH GÀ từ MỘT video: chia = mỗi cánh một lát (đỏ | lục | lam), nhân đôi = mỗi cánh đủ ba dải, chỉ 1 <video> được dựng
// (createMixer.videoCount() = 1), canvas lát cắt đúng vùng LED, lớp dẫn đầu chỉ làm bộ giải mã (ẩn), đổi về độc lập thì canvas biến mất và mỗi cánh tự tải clip.
const { chromium } = require('playwright');
const path = require('path'), assert = require('assert');

(async () => {
  const browser = await chromium.launch(), errors = [];
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  page.on('pageerror', e => errors.push(String(e)));
  await page.addInitScript(() => {
    const h = {}; window.__sent = [];
    window.__emit = (c, d) => (h[c] || []).forEach(f => f(d));
    window.ytp = { on: (c, f) => { (h[c] = h[c] || []).push(f); }, send: (c, d) => window.__sent.push([c, d]), call: async () => null };
    // video 3 dải đứng đỏ | lục | lam
    window.__mkBands = () => new Promise(res => {
      const cv = document.createElement('canvas'); cv.width = 192; cv.height = 108; const x = cv.getContext('2d');
      const rec = new MediaRecorder(cv.captureStream(15), { mimeType: 'video/webm' }), parts = [];
      rec.ondataavailable = e => parts.push(e.data); rec.onstop = () => res(URL.createObjectURL(new Blob(parts, { type: 'video/webm' })));
      rec.start(); let n = 0;
      const t = setInterval(() => { ['#ff0000', '#00ff00', '#0000ff'].forEach((c, i) => { x.fillStyle = c; x.fillRect(i * 64, 0, 64, 108); }); x.fillStyle = '#fff'; x.fillRect(0, 0, 2 + (n % 4), 2); if (++n > 40) { clearInterval(t); rec.stop(); } }, 50);
    });
  });
  await page.goto('file://' + path.join(__dirname, '..', 'renderer', 'tv.html'));
  await page.waitForTimeout(250);
  const emit = (ch, d) => page.evaluate(([c, x]) => window.__emit(c, x), [ch, d]);
  const vurl = await page.evaluate(() => window.__mkBands());
  const V = (id, url) => ({ id, name: id, kind: 'video', path: 'x', loop: true, audio: false, url });
  const row = (id, index, o) => Object.assign({ id, index, state: 'play', clip: V('v1', vurl), opacity: 1, blend: 'normal', zoneId: '' }, o || {});
  const plan = layers => ({ active: true, maxVideos: 6, layers, skipped: [], playing: 0 });
  const wingRows = (mode, over) => ['A', 'B', 'C'].map((id, i) => row(id, i, Object.assign({
    clip: Object.assign(V('v1', vurl), { zoneId: 'z' + (i + 1) }), zoneId: 'z' + (i + 1),
    wing: { src: mode === 'split' ? { x: i / 3, y: 0, w: 1 / 3, h: 1 } : { x: 0, y: 0, w: 1, h: 1 }, lead: i === 0, from: 'A' }
  }, over && over[i] || {})));
  // màu điểm ảnh của canvas lát cắt của lớp (toạ độ tỉ lệ fx, fy)
  const px = (layer, fx, fy) => page.evaluate(([l, a, b]) => {
    const c = document.querySelector('#kmixbox .kx-layer[data-layer="' + l + '"] canvas.kx-wing'); if (!c) return null;
    const d = c.getContext('2d').getImageData(Math.floor(c.width * a), Math.floor(c.height * b), 1, 1).data; return [d[0], d[1], d[2]];
  }, [layer, fx, fy]);
  const col = p => !p ? 'none' : p[0] > 150 && p[1] < 100 && p[2] < 100 ? 'R' : p[1] > 150 && p[0] < 100 && p[2] < 100 ? 'G' : p[2] > 150 && p[0] < 100 && p[1] < 100 ? 'B' : 'other(' + p + ')';
  const info = () => page.evaluate(() => {
    const out = {};
    document.querySelectorAll('#kmixbox .kx-layer').forEach(w => {
      const cv = w.querySelector('canvas.kx-wing'), mxl = w.querySelector('.mx-layer');
      out[w.dataset.layer] = { videos: w.querySelectorAll('video').length, canvas: !!cv, dec: w.classList.contains('kx-dec'), mxVis: mxl ? getComputedStyle(mxl).visibility : null, rect: cv ? [cv.style.left, cv.style.top, cv.style.width, cv.style.height] : null, cls: cv ? cv.className : null };
    });
    return { layers: out, videos: window.createMixer.videoCount(), wings: window.__kxInfo ? window.__kxInfo() : null };
  });
  const until = async (fn, ms) => { const t0 = Date.now(); for (;;) { const v = await fn(); if (v) return v; if (Date.now() - t0 > (ms || 6000)) return false; await page.waitForTimeout(100); } };

  // 1) CHIA: 3 cánh, 1 video
  await emit('kmix-render', plan(wingRows('split')));
  assert.ok(await until(async () => ['A', 'B', 'C'].every(async () => true) && (await px('B', 0.5, 0.5)) && col(await px('B', 0.5, 0.5)) !== 'other([0,0,0])'), 'có khung vẽ');
  await until(async () => col(await px('A', 0.5, 0.5)) === 'R' && col(await px('B', 0.5, 0.5)) === 'G' && col(await px('C', 0.5, 0.5)) === 'B', 8000);
  const split = ['A', 'B', 'C'].map(async l => [col(await px(l, 0.5, 0.5)), col(await px(l, 0.1, 0.5)), col(await px(l, 0.9, 0.5))]);
  assert.deepEqual(await Promise.all(split), [['R', 'R', 'R'], ['G', 'G', 'G'], ['B', 'B', 'B']], 'chia: mỗi cánh đúng một dải màu từ MỘT video');
  let s = await info();
  assert.equal(s.videos, 1, 'chỉ 1 bộ giải mã cho 3 cánh');
  assert.deepEqual(['A', 'B', 'C'].map(k => s.layers[k].videos), [1, 0, 0], 'chỉ lớp dẫn đầu có <video>');
  assert.deepEqual(['A', 'B', 'C'].map(k => s.layers[k].canvas), [true, true, true]);
  assert.deepEqual(['A', 'B', 'C'].map(k => s.layers[k].dec), [true, false, false], 'chia: lớp dẫn đầu chỉ làm bộ giải mã (không hiện video gốc)');
  assert.equal(s.layers.A.mxVis, 'hidden', 'video gốc của lớp dẫn đầu bị ẩn, canvas hiện lát đầu');
  assert.ok(s.layers.A.cls.includes('kx-wing'));
  const playing = await page.evaluate(() => { const v = document.querySelector('#kmixbox video'); return v && !v.paused; });
  assert.ok(playing, 'video chung đang chạy');

  // 2) vùng LED: canvas đúng hình chữ nhật của vùng (canvas tuỳ chỉnh 1920×1080, 3 vùng 1/3 chiều ngang)
  await emit('led-output', { effective: { canvas: { mode: 'custom', w: 1920, h: 1080 }, zones: [{ id: 'z1', x: 0, y: 0, w: 640, h: 1080 }, { id: 'z2', x: 640, y: 0, w: 640, h: 1080 }, { id: 'z3', x: 1280, y: 0, w: 640, h: 1080 }] } });
  await page.waitForTimeout(300);
  s = await info();
  assert.deepEqual(['A', 'B', 'C'].map(k => s.layers[k].rect), [['0%', '0%', '33.3333%', '100%'], ['33.3333%', '0%', '33.3333%', '100%'], ['66.6667%', '0%', '33.3333%', '100%']], 'mỗi canvas nằm đúng vùng LED của lớp');
  await until(async () => col(await px('A', 0.5, 0.5)) === 'R' && col(await px('C', 0.5, 0.5)) === 'B', 6000);
  assert.deepEqual([col(await px('A', 0.5, 0.5)), col(await px('B', 0.5, 0.5)), col(await px('C', 0.5, 0.5))], ['R', 'G', 'B'], 'vẫn đúng màu sau khi đặt vùng');

  // 3) NHÂN ĐÔI: mỗi cánh đủ ba dải; lớp dẫn đầu hiện thẳng video (không canvas). Canvas Tự động (không vùng) -> mỗi canvas toàn khung 16:9 nên không bị cắt theo kiểu cover
  await emit('led-output', { effective: { canvas: { mode: 'auto' }, zones: [] } });
  await emit('kmix-render', plan(wingRows('duplicate')));
  await until(async () => col(await px('B', 0.1, 0.5)) === 'R' && col(await px('B', 0.5, 0.5)) === 'G' && col(await px('C', 0.9, 0.5)) === 'B', 8000);
  assert.deepEqual([col(await px('B', 0.1, 0.5)), col(await px('B', 0.5, 0.5)), col(await px('B', 0.9, 0.5))], ['R', 'G', 'B'], 'nhân đôi: cánh B có đủ ba dải');
  assert.deepEqual([col(await px('C', 0.1, 0.5)), col(await px('C', 0.5, 0.5)), col(await px('C', 0.9, 0.5))], ['R', 'G', 'B'], 'nhân đôi: cánh C có đủ ba dải');
  s = await info();
  assert.equal(s.videos, 1, 'nhân đôi vẫn 1 bộ giải mã'); assert.deepEqual(['A', 'B', 'C'].map(k => s.layers[k].canvas), [false, true, true], 'lớp dẫn đầu hiện video thẳng');
  assert.equal(s.layers.A.dec, false); assert.notEqual(s.layers.A.mxVis, 'hidden');

  // 4) lớp dẫn đầu ẩn (opacity 0) nhưng các cánh khác còn hiện: video vẫn chạy
  await emit('kmix-render', plan(wingRows('split', [{ opacity: 0 }])));
  await page.waitForTimeout(500);
  const stillPlaying = await page.evaluate(() => { const v = document.querySelector('#kmixbox video'); return !!v && !v.paused; });
  assert.ok(stillPlaying, 'lớp dẫn đầu ẩn: bộ giải mã vẫn chạy cho cánh khác');
  assert.equal(col(await px('C', 0.5, 0.5)), 'B');

  // 5) cánh ẩn hết (state pause): tạm dừng video, giữ clip
  await emit('kmix-render', plan(wingRows('split', [{ state: 'pause', opacity: 0 }, { state: 'pause', opacity: 0 }, { state: 'pause', opacity: 0 }])));
  await page.waitForTimeout(400);
  assert.equal(await page.evaluate(() => { const v = document.querySelector('#kmixbox video'); return v ? v.paused : null; }), true, 'pause cả nhóm -> video dừng');
  assert.equal((await info()).videos, 1, 'clip vẫn giữ');

  // 6) về ĐỘC LẬP (không có `wing`): canvas biến mất, mỗi cánh tự tải clip của mình
  await emit('kmix-render', plan([row('A', 0), row('B', 1), row('C', 2)]));
  await page.waitForTimeout(700);
  s = await info();
  assert.deepEqual(['A', 'B', 'C'].map(k => s.layers[k].canvas), [false, false, false], 'độc lập: không còn canvas');
  assert.deepEqual(['A', 'B', 'C'].map(k => s.layers[k].videos), [1, 1, 1], 'độc lập: mỗi cánh một video riêng'); assert.equal(s.videos, 3);
  assert.deepEqual(['A', 'B', 'C'].map(k => s.layers[k].dec), [false, false, false]);

  // 7) quay lại chia, rồi bỏ lớp: dọn sạch, không rò video
  await emit('kmix-render', plan(wingRows('split')));
  await until(async () => (await info()).videos === 1, 5000);
  assert.equal((await info()).videos, 1, 'quay lại chia: về 1 video');
  await emit('kmix-render', { active: false, layers: [] });
  await page.waitForTimeout(300);
  s = await info(); assert.deepEqual(s.layers, {}); assert.equal(s.videos, 0, 'rời SMIX: dọn hết');

  // 8) dữ liệu `wing` lạ -> coi như lớp thường (R4), không lỗi
  await emit('kmix-render', plan([row('A', 0, { wing: { src: { x: 2, y: 0, w: 1, h: 1 }, lead: true, from: 'A' } }), row('B', 1, { wing: 'xx' })]));
  await page.waitForTimeout(500);
  s = await info(); assert.deepEqual(['A', 'B'].map(k => s.layers[k].canvas), [false, false]); assert.deepEqual(['A', 'B'].map(k => s.layers[k].videos), [1, 1], 'wing lạ -> lớp thường tự tải clip');
  await emit('kmix-render', { active: false, layers: [] });

  assert.deepEqual(errors, [], 'không lỗi JS trong trang');
  await browser.close();
  console.log('kmix-wing-ui-test OK');
})().catch(e => { console.error(e); process.exit(1); });
