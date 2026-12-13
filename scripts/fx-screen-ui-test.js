'use strict';
// U11.10 (Chromium thật) — 30 mẫu «Hiệu ứng màn» chạy làm lớp phủ #fxscbox trên cửa sổ TV: FPS ≥ 25 (trần 30), có chuyển động, nền trong suốt (có điểm ảnh trong suốt), AN TOÀN: mọi điểm ảnh có alpha ≤ 0,35 (≈ 90/255)
// ở MỌI khung lấy mẫu, chạy cùng LED Effect + viền (3 canvas riêng), Blackout/Màn chờ/Test che, tắt lớp màn không tắt hai lớp kia.
const path = require('path'), assert = require('assert');
const { chromium } = require('playwright');
(async () => {
  const browser = await chromium.launch(), errors = [];
  const page = await browser.newPage({ viewport: { width: 960, height: 540 } });
  page.on('pageerror', e => errors.push(String(e)));
  await page.addInitScript(() => { const h = {}; window.__emit = (c, d) => (h[c] || []).forEach(f => f(d)); window.ytp = { on: (c, f) => { (h[c] = h[c] || []).push(f); }, send: () => {}, call: async m => (/Get$/.test(m) ? { on: false } : null) }; });
  await page.goto('file://' + path.join(__dirname, '..', 'renderer', 'tv.html')); await page.waitForTimeout(300);
  const info = await page.evaluate(() => ({ lot: window.ytpFxLotMan.LOT.map(d => d.id), clip: window.ytpFx.list().length, n: window.ytpFx.overlayList().filter(x => x.tab === 'Hiệu ứng màn').length }));
  assert.equal(info.lot.length, 30); assert.equal(info.clip, 8); assert.equal(info.n, 30);
  const probe = () => page.evaluate(() => {
    const c = document.querySelector('#fxscbox canvas'), W = c.width, H = c.height, d = c.getContext('2d').getImageData(0, 0, W, H).data;
    let mx = 0, op = 0, clear = 0, h = 0;
    for (let i = 3; i < d.length; i += 4) { const a = d[i]; if (a > mx) mx = a; if (a > 8) { op++; h = (h * 31 + i + (a >> 2) + (d[i - 3] >> 3) * 7 + (d[i - 2] >> 2) * 13 + (d[i - 1] >> 2) * 17) >>> 0; } else clear++; }
    return { mx, op, clear, h, n: W * H };
  });
  const fps = {};
  for (const id of info.lot) {
    await page.evaluate(i => window.__emit('fxsc', { on: true, fx: i, density: 1, speed: 1, color: window.ytpFx.get(i).color, n: 1 }), id);
    await page.waitForTimeout(900);
    const seen = new Set(); let mx = 0, anyOp = 0, anyClear = 0;
    for (let k = 0; k < 14; k++) { const r = await probe(); mx = Math.max(mx, r.mx); anyOp = Math.max(anyOp, r.op); anyClear = Math.max(anyClear, r.clear); seen.add(r.h); await page.waitForTimeout(170); }
    const inf = await page.evaluate(() => fxsc.info()); fps[id] = inf.fps;
    assert.equal(inf.fx, id); assert.ok(inf.running, id + ': đang chạy'); assert.ok(inf.fps >= 25 && inf.fps <= 31, id + ': FPS ' + inf.fps);
    assert.ok(mx <= 92, id + ': alpha điểm ảnh tối đa ' + mx + '/255 (> 0,35)');
    assert.ok(anyOp > 100, id + ': có lúc nhìn thấy (' + anyOp + ' điểm)'); if (!/^mn_(loe|sac)_/.test(id)) assert.ok(anyClear > 0, id + ': còn điểm trong suốt (chỉ loé/chuyển sắc phủ cả khung nhẹ)');
    assert.ok(seen.size >= 3, id + ': CHUYỂN ĐỘNG (' + seen.size + ' khung khác nhau)');
  }
  await page.evaluate(() => { window.__emit('fxov', { on: true, fx: 'petals', density: 1, speed: 1, color: '#d3122f', n: 1 }); window.__emit('fxbd', { on: true, fx: 'vn_dui_vang', density: 1, speed: 1, color: '#ffcf6b', n: 2 }); window.__emit('fxsc', { on: true, fx: 'mn_loe_vang', density: 1, speed: 1, color: '#ffd36b', n: 9 }); });
  await page.waitForTimeout(800);
  const all3 = await page.evaluate(() => ['fxovbox', 'fxbdbox', 'fxscbox'].map(i => ({ h: document.getElementById(i).hidden, c: document.querySelectorAll('#' + i + ' canvas').length })));
  assert.ok(all3.every(x => !x.h && x.c === 1), 'ba lớp chạy cùng lúc, mỗi lớp một canvas');
  for (const m of ['BLACK', 'STANDBY', 'TEST']) { await page.evaluate(mm => window.__emit('player', { type: 'screen', mode: mm }), m); await page.waitForTimeout(150); assert.ok(await page.evaluate(() => document.getElementById('fxscbox').hidden && !fxsc.info().running), m + ' che lớp màn'); }
  await page.evaluate(() => window.__emit('player', { type: 'screen', mode: 'LIVE' })); await page.waitForTimeout(300);
  await page.evaluate(() => window.__emit('fxsc', { on: false })); await page.waitForTimeout(150);
  assert.ok(await page.evaluate(() => document.getElementById('fxscbox').hidden && !document.getElementById('fxovbox').hidden && !document.getElementById('fxbdbox').hidden), 'tắt lớp màn: hai lớp kia vẫn chạy');
  assert.deepEqual(errors, [], errors.join(' | ')); await browser.close();
  const v = Object.values(fps); console.log('fx-screen-ui-test (U11.10): OK · 30 mẫu · FPS min ' + Math.min(...v) + ' max ' + Math.max(...v));
})().catch(e => { console.error(e); process.exit(1); });
