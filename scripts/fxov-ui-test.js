'use strict';
// U11.1 (Chromium thật) — cửa sổ TV: lớp phủ LED FX nằm trên clip (thấy màu clip bên dưới — nền trong suốt) · CHUYỂN ĐỘNG thật (3 khung cách 400 ms khác nhau) ·
// đổi mật độ/tốc độ/màu tại chỗ (không gắn lại canvas) · Blackout che + tạm dừng · tắt thì gỡ canvas · FTB nằm trên lớp phủ.
const path = require('path'), assert = require('assert');
const { chromium } = require('playwright');

(async () => {
  const browser = await chromium.launch(), errors = [];
  const page = await browser.newPage({ viewport: { width: 960, height: 540 } });
  page.on('pageerror', e => errors.push(String(e)));
  await page.addInitScript(() => {
    const h = {}; window.__sent = [];
    window.__emit = (c, d) => (h[c] || []).forEach(f => f(d));
    window.ytp = { on: (c, f) => { (h[c] = h[c] || []).push(f); }, send: (c, d) => window.__sent.push([c, d]), call: async m => (m === 'fxovGet' ? { on: false } : null) };
  });
  await page.goto('file://' + path.join(__dirname, '..', 'renderer', 'tv.html'));
  await page.waitForTimeout(300);
  const emit = (ch, d) => page.evaluate(([c, x]) => window.__emit(c, x), [ch, d]);
  const wait = ms => page.waitForTimeout(ms);
  const box = () => page.evaluate(() => { const b = document.getElementById('fxovbox'), c = b.querySelector('canvas'); return { hidden: b.hidden, canvases: b.querySelectorAll('canvas').length, fx: c ? c.dataset.fx : '' }; });
  // ảnh chụp lớp phủ: lấy điểm ảnh canvas lớp phủ (số điểm ảnh không trong suốt + chữ ký) — chứng minh có vẽ và có chuyển động
  const sig = () => page.evaluate(() => { const c = document.querySelector('#fxovbox canvas'); if (!c) return null; const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; let opaque = 0, clear = 0, h = 0; for (let i = 3; i < d.length; i += 4 * 7) { if (d[i] > 20) { opaque++; h = (h * 31 + i) >>> 0; } else clear++; } return { opaque, clear, h }; });

  // nền: clip màu xanh dương lên sóng
  await emit('state', { snap: { state: 'PLAYING' } });
  await emit('mixer', { type: 'cut', clip: { id: 'col:b', name: 'Màu', kind: 'color', path: '', loop: true, audio: false, url: '', color: { hex: '#0000ff' } } });
  await wait(300);
  assert.deepEqual(await box(), { hidden: true, canvases: 0, fx: '' }, 'chưa bật: lớp phủ ẩn, không có canvas');

  // 1) bật lớp phủ
  await emit('fxov', { on: true, fx: 'petals', density: 1.5, speed: 1.5, color: '#ff3366', n: 1 }); await wait(500);
  assert.deepEqual(await box(), { hidden: false, canvases: 1, fx: 'petals' });
  const s1 = await sig(); await wait(400); const s2 = await sig(); await wait(400); const s3 = await sig();
  assert.ok(s1.opaque > 50, 'có vẽ hạt (' + s1.opaque + ')'); assert.ok(s1.clear > s1.opaque * 3, 'phần lớn trong suốt: Program bên dưới vẫn thấy');
  assert.ok(s1.h !== s2.h && s2.h !== s3.h && s1.h !== s3.h, 'CHUYỂN ĐỘNG: 3 khung cách 400 ms khác nhau');
  // điểm ảnh thật trên màn: nơi không có hạt thấy màu xanh của clip
  const shot = await page.screenshot(); assert.ok(shot.length > 1000);
  const blueSeen = await page.evaluate(async () => { const c = document.querySelector('#fxovbox canvas'), d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; for (let y = 10; y < c.height; y += 37) for (let x = 10; x < c.width; x += 41) { if (d[(y * c.width + x) * 4 + 3] === 0) return true; } return false; });
  assert.ok(blueSeen, 'có điểm hoàn toàn trong suốt');
  const tz = await page.evaluate(() => { const st = el => getComputedStyle(document.getElementById(el)).zIndex; return { ov: st('fxovbox'), mix: st('mixbox'), ftb: st('ftb'), fx: st('fx') }; });
  assert.deepEqual(tz, { ov: '3', mix: '3', ftb: '4', fx: '5' }, 'tầng: cùng tầng clip (sau trong DOM), dưới FTB/cổ vũ');

  // 2) đổi mật độ/màu: cùng canvas
  const tag = await page.evaluate(() => { const c = document.querySelector('#fxovbox canvas'); c.dataset.tag = 'x'; return 1; });
  await emit('fxov', { on: true, fx: 'petals', density: 0.25, speed: 3, color: '#00ff00', n: 2 }); await wait(400);
  assert.equal(await page.evaluate(() => document.querySelector('#fxovbox canvas').dataset.tag), 'x', 'đổi tuỳ chọn tại chỗ, không gắn lại');
  const s4 = await sig(); assert.ok(s4.opaque < s1.opaque, 'mật độ thấp -> ít điểm vẽ hơn (' + s4.opaque + ' < ' + s1.opaque + ')');

  // 3) Blackout che + tạm dừng; bỏ che thì chạy tiếp
  await emit('player', { type: 'screen', mode: 'BLACK' }); await wait(200);
  assert.equal((await box()).hidden, true, 'Blackout che lớp phủ');
  const p1 = await sig(); await wait(400); const p2 = await sig(); assert.equal(p1.h, p2.h, 'đang che: không vẽ (tạm dừng)');
  await emit('player', { type: 'screen', mode: 'LIVE' }); await wait(500);
  assert.equal((await box()).hidden, false); const p3 = await sig(); assert.notEqual(p3.h, p2.h, 'bỏ che: chạy tiếp');
  await emit('player', { type: 'screen', mode: 'TEST' }); await wait(100); assert.equal((await box()).hidden, true, 'Test che');
  await emit('player', { type: 'screen', mode: 'STANDBY' }); await wait(100); assert.equal((await box()).hidden, true, 'Màn chờ che');
  await emit('player', { type: 'screen', mode: 'LIVE' }); await wait(100);

  // 4) đổi hiệu ứng rồi tắt
  await emit('fxov', { on: true, fx: 'hearts', density: 1, speed: 1, color: '#ff4d8d', n: 3 }); await wait(300);
  assert.deepEqual(await box(), { hidden: false, canvases: 1, fx: 'hearts' }, 'đổi hiệu ứng: thay canvas, chỉ 1 canvas');
  await emit('fxov', { on: true, fx: 'wave', n: 4 }); await wait(200);
  assert.equal((await box()).canvases, 1, 'U11.12: nền «Visual LED» đục được phủ');
  assert.equal(await page.evaluate(() => document.getElementById('fxovbox').style.mixBlendMode), 'screen', 'nền đục hoà «screen» để không che hình');
  await emit('fxov', { on: true, fx: 'sakura', density: 1, speed: 1, color: '#ffb0c4', n: 5 }); await wait(200);
  await emit('fxov', { on: false }); await wait(200);
  assert.deepEqual(await box(), { hidden: true, canvases: 0, fx: '' }, 'tắt: gỡ canvas');
  // lớp clip không bị đụng
  assert.equal(await page.evaluate(() => document.querySelectorAll('#mixbox .mx-layer').length), 1, 'clip bên dưới vẫn còn');
  assert.equal((await page.evaluate(() => window.__sent.filter(x => /fxov/.test(String(x[0]))).length)), 0, 'TV không gửi gì về lớp phủ lên main');
  assert.deepEqual(errors, [], 'không lỗi trang: ' + errors.join(' | '));
  await browser.close();
  console.log('fxov-ui-test (U11.1): OK');
})().catch(e => { console.error(e); process.exit(1); });
