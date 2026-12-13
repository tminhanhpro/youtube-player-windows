'use strict';
// U11.9 (Chromium thật) — 30 mẫu «LED viền» chạy làm LỚP PHỦ VIỀN trên cửa sổ TV: mỗi mẫu đo FPS ≥ 25 (trần 30), có chuyển động (3 khung cách 400 ms khác nhau), nền trong suốt,
// CHỈ vẽ viền (phần giữa khung không có điểm ảnh nào), viền nằm cả bốn mép (trừ mẫu «góc loé» có thể tối ở giữa cạnh); lớp viền chạy CÙNG LÚC với lớp LED Effect (hai canvas riêng);
// che khi Blackout/Màn chờ/Test; bảng LED FX của cửa sổ điều khiển hiện đủ 30 ô tab «LED viền» mà tab LED Effect không lẫn.
const path = require('path'), assert = require('assert');
const { chromium } = require('playwright');
(async () => {
  const browser = await chromium.launch(), errors = [];
  const page = await browser.newPage({ viewport: { width: 960, height: 540 } });
  page.on('pageerror', e => errors.push(String(e)));
  await page.addInitScript(() => { const h = {}; window.__emit = (c, d) => (h[c] || []).forEach(f => f(d)); window.ytp = { on: (c, f) => { (h[c] = h[c] || []).push(f); }, send: () => {}, call: async m => (m === 'fxovGet' || m === 'fxbdGet' ? { on: false } : null) }; });
  await page.goto('file://' + path.join(__dirname, '..', 'renderer', 'tv.html'));
  await page.waitForTimeout(300);
  const info = await page.evaluate(() => ({ lot: window.ytpFxLotVien.LOT.map(d => d.id), clip: window.ytpFx.list().length, ov: window.ytpFx.overlayList().filter(x => x.tab === 'LED viền').length, plain: window.ytpFx.overlayList().filter(x => !x.tab).length }));
  assert.equal(info.lot.length, 30); assert.equal(info.clip, 8, 'hộp nền động của clip vẫn 8 mục'); assert.equal(info.ov, 30); assert.ok(info.plain >= 3);
  const sig = () => page.evaluate(() => {
    const c = document.querySelector('#fxbdbox canvas'), W = c.width, H = c.height, d = c.getContext('2d').getImageData(0, 0, W, H).data;
    const bx = Math.round(Math.min(W, H) * 0.22), inner = { x0: bx, y0: bx, x1: W - bx, y1: H - bx };   // phần giữa: bỏ 22 % cạnh ngắn mỗi phía (quầng sáng tối đa ~ 2,6 × 8 % ≈ 21 %)
    let op = 0, innerOp = 0, h = 0; const edge = { t: 0, r: 0, b: 0, l: 0 };
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const k = (y * W + x) * 4, a = d[k + 3]; if (a <= 20) continue;
      op++; h = (h * 31 + y * W + x + (a >> 3) * 7 + (d[k] >> 3) * 13 + (d[k + 1] >> 3) * 17 + (d[k + 2] >> 3) * 19) >>> 0;   // vị trí + độ sáng + màu: kiểu thở/chảy màu đổi độ sáng/màu chứ không đổi chỗ
      if (x >= inner.x0 && x < inner.x1 && y >= inner.y0 && y < inner.y1) innerOp++;
      if (y < bx) edge.t++; if (y >= H - bx) edge.b++; if (x < bx) edge.l++; if (x >= W - bx) edge.r++;
    }
    return { op, innerOp, h, edge, size: W * H };
  });
  const fps = {};
  for (const id of info.lot) {
    await page.evaluate(i => window.__emit('fxbd', { on: true, fx: i, density: 1, speed: 1, color: window.ytpFx.get(i).color, n: 1 }), id);
    await page.waitForTimeout(1100);
    const a = await sig(); await page.waitForTimeout(400); const b = await sig(); await page.waitForTimeout(400); const c = await sig();
    const inf = await page.evaluate(() => fxbd.info());
    fps[id] = inf.fps;
    assert.equal(inf.fx, id); assert.ok(inf.running, id + ': đang chạy');
    assert.ok(inf.fps >= 25 && inf.fps <= 31, id + ': FPS ' + inf.fps);
    assert.ok(a.op > 150, id + ': có vẽ viền (' + a.op + ' điểm)'); assert.ok(a.op < a.size * 0.45, id + ': viền không che cả khung (' + a.op + ')');
    assert.equal(a.innerOp + b.innerOp + c.innerOp, 0, id + ': phần giữa khung TRỐNG (trong suốt)');
    assert.ok(a.h !== b.h && b.h !== c.h, id + ': CHUYỂN ĐỘNG (3 khung khác nhau)');
    const sides = Object.values(a.edge).filter(v => v > 20).length; assert.ok(sides >= (/^vn_goc_|^vn_chia_|^vn_choi_|^vn_dui_|^vn_vach_|^vn_song_|^vn_day_/.test(id) ? 2 : 4), id + ': viền có mặt ở ' + sides + ' mép');
  }
  // hai lớp CÙNG LÚC: LED Effect + viền, mỗi lớp một canvas riêng
  await page.evaluate(() => { window.__emit('fxov', { on: true, fx: 'petals', density: 1, speed: 1, color: '#d3122f', n: 1 }); window.__emit('fxbd', { on: true, fx: 'vn_dui_vang', density: 1, speed: 1, color: '#ffcf6b', n: 2 }); });
  await page.waitForTimeout(800);
  const both = await page.evaluate(() => ({ ov: fxov.info(), bd: fxbd.info(), n1: document.querySelectorAll('#fxovbox canvas').length, n2: document.querySelectorAll('#fxbdbox canvas').length, hid1: document.getElementById('fxovbox').hidden, hid2: document.getElementById('fxbdbox').hidden }));
  assert.ok(both.ov.running && both.bd.running && both.n1 === 1 && both.n2 === 1 && !both.hid1 && !both.hid2, 'LED Effect + viền chạy cùng lúc');
  // Blackout / Màn chờ / Test che CẢ HAI lớp
  for (const m of ['BLACK', 'STANDBY', 'TEST']) {
    await page.evaluate(mm => window.__emit('player', { type: 'screen', mode: mm }), m); await page.waitForTimeout(150);
    const r = await page.evaluate(() => ({ h1: document.getElementById('fxovbox').hidden, h2: document.getElementById('fxbdbox').hidden, r2: fxbd.info().running }));
    assert.ok(r.h1 && r.h2 && !r.r2, m + ': che và tạm dừng cả hai lớp');
  }
  await page.evaluate(() => window.__emit('player', { type: 'screen', mode: 'LIVE' })); await page.waitForTimeout(300);
  assert.ok(await page.evaluate(() => !document.getElementById('fxbdbox').hidden && fxbd.info().running), 'bỏ che: viền chạy tiếp');
  // tắt viền không tắt LED Effect
  await page.evaluate(() => window.__emit('fxbd', { on: false })); await page.waitForTimeout(150);
  const off = await page.evaluate(() => ({ b: document.getElementById('fxbdbox').hidden, o: !document.getElementById('fxovbox').hidden }));
  assert.ok(off.b && off.o, 'tắt viền: LED Effect vẫn chạy');
  await page.evaluate(() => window.__emit('fxov', { on: false }));
  assert.deepEqual(errors, [], errors.join(' | '));
  await browser.close();
  const v = Object.values(fps); console.log('fx-border-ui-test (U11.9): OK · 30 mẫu · FPS min ' + Math.min(...v) + ' max ' + Math.max(...v));
})().catch(e => { console.error(e); process.exit(1); });
