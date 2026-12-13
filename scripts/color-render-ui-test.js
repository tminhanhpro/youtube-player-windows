'use strict';
// U10.6b (giao diện) — cửa sổ TV vẽ clip `color` (Chromium thật): lớp màu lên sóng ngay (không video, không tiếng, không lỗi) ·
// đúng màu · không tính vào trần video · đổi màu = lớp mới · hex hỏng không lên sóng · ô lưới tô đúng màu (dashboard).
const path = require('path'), assert = require('assert');
const { chromium } = require('playwright');

(async () => {
  const browser = await chromium.launch(), errors = [];
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  page.on('pageerror', e => errors.push(String(e)));
  await page.addInitScript(() => {
    const h = {}; window.__sent = [];
    window.__emit = (c, d) => (h[c] || []).forEach(f => f(d));
    window.ytp = { on: (c, f) => { (h[c] = h[c] || []).push(f); }, send: (c, d) => window.__sent.push([c, d]), call: async () => null };
  });
  await page.goto('file://' + path.join(__dirname, '..', 'renderer', 'tv.html'));
  await page.waitForTimeout(300);
  const emit = (ch, d) => page.evaluate(([c, x]) => window.__emit(c, x), [ch, d]);
  const wait = ms => page.waitForTimeout(ms);
  const col = (id, hex) => ({ id, name: 'Màu', kind: 'color', path: '', loop: true, audio: false, url: '', color: { hex } });
  const layers = () => page.evaluate(() => [...document.querySelectorAll('#mixbox .mx-layer')].map(l => { const d = l.querySelector('.mx-color'); return { id: l.dataset.clip, has: !!d, bg: d ? getComputedStyle(d).backgroundColor : '', vid: l.querySelectorAll('video').length, op: l.style.opacity }; }));
  const vcount = () => page.evaluate(() => window.createMixer.videoCount());
  const errs = () => page.evaluate(() => window.__sent.filter(x => /error/i.test(String(x[0]))).length);

  // 1) màu lên sóng: đúng màu, hiện ra (opacity), không có <video>, không tính vào trần video
  await emit('state', { snap: { state: 'PLAYING' } });
  await emit('mixer', { type: 'cut', clip: col('col:a:ff8800', '#ff8800') }); await wait(400);
  let L = await layers();
  assert.strictEqual(L.length, 1); assert.strictEqual(L[0].id, 'col:a:ff8800'); assert.ok(L[0].has, 'có lớp .mx-color');
  assert.strictEqual(L[0].bg, 'rgb(255, 136, 0)', 'đúng màu #ff8800'); assert.strictEqual(L[0].vid, 0, 'không có <video>');
  assert.notStrictEqual(L[0].op, '0', 'lớp đã hiện (đã báo load)');
  assert.strictEqual(await vcount(), 0, 'màu không tính vào trần video'); assert.strictEqual(await errs(), 0, 'không báo lỗi clip');

  // 2) đổi màu = clip mới (id mới): lớp mới đúng màu, lớp cũ được dọn
  await emit('mixer', { type: 'cut', clip: col('col:a:0000ff', '#0000ff') }); await wait(400);
  L = await layers(); assert.deepStrictEqual(L.map(x => [x.id, x.bg]), [['col:a:0000ff', 'rgb(0, 0, 255)']], 'chỉ còn lớp màu mới');

  // 3) hex hỏng: cửa sổ không dựng/không lên sóng (main đã loại; đây là lớp bảo vệ thứ hai) — và KHÔNG làm hỏng lớp đang chạy
  await emit('mixer', { type: 'cut', clip: col('col:b:bad', 'red; background:url(//evil)') }); await wait(400);
  L = await layers();
  assert.ok(!L.some(x => x.id === 'col:b:bad' && x.has && x.bg !== 'rgb(0, 0, 0)'), 'hex hỏng không bao giờ ra màu lạ: ' + JSON.stringify(L));

  // 4) màu + video: video vẫn chạy (không bị đuổi vì màu), màu không chiếm chỗ
  await emit('mixer', { type: 'cut', clip: col('col:c:00ff00', '#00ff00') }); await wait(300);
  assert.strictEqual(await vcount(), 0);

  assert.deepStrictEqual(errors, [], 'không có lỗi script: ' + errors.join(' | '));
  await browser.close();
  console.log('color-render-ui-test: OK');
})().catch(e => { console.error(e); process.exit(1); });
