'use strict';
// U12.4b.b — nền động của mẫu trong Chromium thật: LED FX phủ vẽ DƯỚI chữ, chuyển động (≥ 3 khung khác nhau), ≤ 30 FPS, dừng khi tạm dừng,
// animate:false / id lạ / trang không nạp hiệu ứng thì bỏ qua không lỗi, huỷ mẫu thì dọn sạch. Ảnh: TPLED_SHOT=1.
const path = require('path'), fs = require('fs'), assert = require('assert');
const { chromium } = require('playwright');
const T = require('../main/templates');
const R = path.join(__dirname, '..', 'renderer'), SHOTS = path.join(__dirname, '..', 'docs', 'nghiem-thu');

const TPL = (amb, extra) => T.sanitizeTemplate(Object.assign({
  id: 'amb-thu', name: 'Nền động thử', bg: { type: 'gradient', colors: ['#3a0c10', '#7a1420'] }, ambient: amb,
  scenes: [{ ms: 9000, layers: [{ id: 'a', type: 'text', text: 'Thành Đạt & Ngọc Quyên', font: 'GreatVibes', size: 8, color: '#fff3d6', x: 50, y: 50, w: 90 }] }]
}, extra || {}));

(async () => {
  const browser = await chromium.launch(), errors = [];
  const newPage = async withFx => {
    const page = await browser.newPage({ viewport: { width: 960, height: 540 } });
    page.on('pageerror', e => errors.push(String(e)));
    await page.setContent('<!doctype html><html><body style="margin:0;background:#222"><div id="box" style="position:fixed;left:0;top:0;width:960px;height:540px"></div></body></html>');
    if (withFx) for (const f of ['fx-gen.js', 'fx-particles.js', 'fx-lot-cuoi.js']) await page.addScriptTag({ path: path.join(R, f) });
    await page.addScriptTag({ path: path.join(R, 'tpl.js') });
    return page;
  };
  const mk = (page, o) => page.evaluate(o2 => { if (window.tp) window.tp.destroy(); window.tp = createTpl(document.getElementById('box'), o2); return true; }, o || {});
  const apply = (page, t) => page.evaluate(t2 => window.tp.apply(t2), t);
  const sig = page => page.evaluate(() => { const c = document.querySelector('#box .tp-amb canvas'); if (!c) return null; const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; let op = 0, h = 0; for (let i = 3; i < d.length; i += 4) { if (d[i] > 8) { op++; h = (h * 31 + i + d[i]) | 0; } } return { op, h, n: d.length / 4 }; });
  const AMB = { fxId: 'cw_canhhoa_hong', params: { density: 1 } };

  // 1) có ytpFx: nền động nằm DƯỚI chữ, có hạt, chuyển động
  const page = await newPage(true); await mk(page, { loop: false, seed: 1 });
  assert.strictEqual(await apply(page, TPL(AMB)), true);
  const order = await page.evaluate(() => [...document.querySelector('#box .tp').children].map(e => e.className));
  assert.ok(order.indexOf('tp-amb') > order.indexOf('tp-pat') && order.indexOf('tp-amb') < order.indexOf('tp-stage'), 'nền động nằm giữa hoạ tiết và chữ: ' + order.join(','));
  await page.waitForTimeout(500);
  const a = await sig(page); await page.waitForTimeout(450); const b = await sig(page); await page.waitForTimeout(450); const c = await sig(page);
  assert.ok(a && a.op > 100 && a.op < a.n * 0.5, 'có hạt vẽ và nền trong suốt (' + (a && a.op) + '/' + (a && a.n) + ')');
  assert.ok(a.h !== b.h && b.h !== c.h && a.h !== c.h, '3 khung cách 450 ms khác nhau (hạt chuyển động)');
  let inf = await page.evaluate(() => tp.ambientInfo()); assert.ok(inf && inf.fxId === 'cw_canhhoa_hong' && inf.running, 'ambientInfo báo đang chạy');
  assert.ok(inf.fps >= 20 && inf.fps <= 31, 'FPS ≤ 30 (đo ' + inf.fps + ')');
  assert.strictEqual(await page.evaluate(() => document.querySelectorAll('#box .tp-amb canvas').length), 1, 'một canvas nền động');
  if (process.env.TPLED_SHOT) { fs.mkdirSync(SHOTS, { recursive: true }); await page.screenshot({ path: path.join(SHOTS, 'u12.4b-ambient.jpg'), type: 'jpeg', quality: 80 }); }
  console.log('12.4b.b nền động: dưới chữ, có hạt, chuyển động, ≤ 30 FPS: đạt');

  // 2) tạm dừng / chạy tiếp
  await page.evaluate(() => tp.pause()); await page.waitForTimeout(150);
  const p1 = await sig(page); await page.waitForTimeout(400); const p2 = await sig(page);
  assert.strictEqual(p1.h, p2.h, 'tạm dừng thì hạt đứng yên'); assert.strictEqual((await page.evaluate(() => tp.ambientInfo())).running, false);
  await page.evaluate(() => tp.resume()); await page.waitForTimeout(500); const p3 = await sig(page); await page.waitForTimeout(300); const p4 = await sig(page);
  assert.notStrictEqual(p3.h, p4.h, 'chạy tiếp thì hạt chuyển động lại');
  // 3) màu + tốc độ + mật độ truyền xuống
  const dense = async d => { await apply(page, TPL({ fxId: 'cw_canhhoa_hong', params: { density: d } })); await page.waitForTimeout(700); return (await sig(page)).op; };
  const lo = await dense(0.25), hi = await dense(2); assert.ok(hi > lo * 1.5, 'mật độ 2 nhiều hạt hơn 0,25 (' + lo + ' → ' + hi + ')');
  console.log('12.4b.b tạm dừng/chạy tiếp, mật độ truyền xuống: đạt');

  // 4) đổi mẫu → bỏ nền động; mẫu không ambient không có .tp-amb; huỷ → dọn sạch
  await apply(page, TPL(undefined)); assert.strictEqual(await page.evaluate(() => document.querySelectorAll('#box .tp-amb').length), 0, 'mẫu không có nền động -> không có .tp-amb');
  assert.strictEqual(await page.evaluate(() => tp.ambientInfo()), null);
  await apply(page, TPL(AMB)); await page.evaluate(() => tp.destroy()); assert.strictEqual(await page.evaluate(() => document.querySelectorAll('#box canvas, #box .tp-amb').length), 0, 'huỷ mẫu dọn hết');
  console.log('12.4b.b đổi mẫu / huỷ: dọn sạch: đạt');

  // 5) animate:false (trình soạn, xuất PNG) và id lạ: bỏ qua, không lỗi
  await mk(page, { loop: false, animate: false }); await apply(page, TPL(AMB));
  assert.strictEqual(await page.evaluate(() => document.querySelectorAll('#box .tp-amb').length), 0, 'animate:false không có nền động (ảnh PNG giữ y như cũ)');
  await mk(page, { loop: false }); assert.strictEqual(await apply(page, TPL({ fxId: 'khong_co_that' })), true, 'id lạ vẫn vẽ mẫu');
  assert.strictEqual(await page.evaluate(() => document.querySelectorAll('#box .tp-amb').length), 0, 'id lạ -> không gắn gì'); assert.strictEqual(await page.evaluate(() => document.querySelectorAll('#box .tp-t').length), 1);
  await apply(page, TPL({ fxId: 'cw_nhan_lo_lung' })); // thử id khác
  await page.waitForTimeout(300); assert.ok((await sig(page)).op > 20, 'id khác vẫn vẽ');
  await page.close();
  // 6) trang không nạp hiệu ứng (như trình soạn): bỏ qua, không lỗi
  const p0 = await newPage(false); await mk(p0, { loop: false }); assert.strictEqual(await apply(p0, TPL(AMB)), true);
  assert.strictEqual(await p0.evaluate(() => document.querySelectorAll('#box .tp-amb').length), 0, 'không có ytpFx -> không gắn'); await p0.close();
  console.log('12.4b.b animate:false, id lạ, trang không nạp hiệu ứng: bỏ qua an toàn: đạt');

  // 7) cùng lúc với hiệu ứng chữ và lớp phủ canvas cũ
  const p5 = await newPage(true); await mk(p5, { loop: false, seed: 1 });
  await apply(p5, TPL(AMB, { bg: { type: 'solid', colors: ['#300'], overlay: 'sparkle-gold' }, scenes: [{ ms: 9000, layers: [{ id: 'a', type: 'text', text: 'Chúc mừng', anim: { in: 'type', dur: 800 } }] }] }));
  await p5.waitForTimeout(600); assert.ok((await sig(p5)).op > 20, 'nền động + lớp phủ cũ + gõ chữ chạy cùng nhau');
  assert.strictEqual(await p5.evaluate(() => document.querySelectorAll('#box .tp-ov, #box .tp-amb').length), 2); await p5.close();
  assert.deepStrictEqual(errors, [], 'không lỗi trang: ' + errors.join('|'));
  await browser.close();
  console.log('tpl-ambient-ui-test: OK');
})().catch(e => { console.error(e); process.exit(1); });
