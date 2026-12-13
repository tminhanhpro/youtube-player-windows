'use strict';
// U12.4b.a — hiệu ứng chữ theo lớp trong Chromium thật (renderer/tpl.js): đồng hồ thật chạy, ≥ 3 khung chụp phải KHÁC nhau,
// animate:false thì đứng yên ở trạng thái cuối, gõ chữ giữ nguyên bố cục, vệt sáng chỉ chạy trên chữ tô nền, nền nghỉ khi xong. Ảnh: TPLED_SHOT=1.
const path = require('path'), fs = require('fs'), assert = require('assert');
const { chromium } = require('playwright');
const T = require('../main/templates');
const SHOTS = path.join(__dirname, '..', 'docs', 'nghiem-thu');

const TPL = () => T.sanitizeTemplate({
  id: 'thu-dong', name: 'Thử động', bg: { type: 'solid', colors: ['#3a0c10'] },
  scenes: [{ ms: 9000, layers: [
    { id: 'a', type: 'text', text: 'Thành Đạt', font: 'GreatVibes', size: 10, color: '#fff3d6', x: 50, y: 30, w: 90, paint: 'gold', shadow: true, anim: { in: 'shimmer', delay: 200, dur: 1200, loop: true } },
    { id: 'b', type: 'text', text: 'Ngọc Quyên', size: 8, color: '#ffffff', x: 50, y: 50, w: 90, anim: { in: 'slide-up', delay: 300, dur: 800 } },
    { id: 'c', type: 'text', text: 'Chúc mừng hạnh phúc', size: 4, color: '#e6c675', x: 50, y: 66, w: 80, anim: { in: 'type', delay: 400, dur: 1000 } },
    { id: 'd', type: 'shape', shape: 'frame', stroke: '#e6c675', strokeW: 0.3, x: 50, y: 50, w: 90, h: 80, anim: { in: 'zoom', delay: 0, dur: 700 } },
    { id: 'e', type: 'text', text: 'Mãi bên nhau', size: 4, color: '#ffffff', x: 50, y: 80, w: 80, anim: { in: 'glow', delay: 100, dur: 900 } },
    { id: 'f', type: 'text', text: 'Không hiệu ứng', size: 3, color: '#ffffff', x: 50, y: 92, w: 80 }
  ] }]
});
const close = (a, b, tol, msg) => assert.ok(Math.abs(a - b) <= tol, msg + ' (được ' + a + ', mong ' + b + ')');

(async () => {
  const browser = await chromium.launch(), errors = [];
  const page = await browser.newPage({ viewport: { width: 960, height: 540 } });
  page.on('pageerror', e => errors.push(String(e)));
  await page.setContent('<!doctype html><html><body style="margin:0;background:#222"><div id="box" style="position:fixed;left:0;top:0;width:960px;height:540px"></div></body></html>');
  await page.addScriptTag({ path: path.join(__dirname, '..', 'renderer', 'tpl.js') });
  const mk = o => page.evaluate(o2 => { if (window.tp) window.tp.destroy(); window.tp = createTpl(document.getElementById('box'), o2); return true; }, o || {});
  const apply = t => page.evaluate(t2 => window.tp.apply(t2), t);
  const L = id => page.evaluate(i => { const e = document.querySelector('#box .tp-l[data-id=' + i + ']'); const r = e.getBoundingClientRect(), s = e.style; return { op: parseFloat(s.opacity), tr: s.translate, sc: s.scale, f: s.filter, x: r.x, y: r.y, w: r.width, h: r.height }; }, id);
  const sleep = ms => page.waitForTimeout(ms);
  const shot = async n => { if (process.env.TPLED_SHOT) { fs.mkdirSync(SHOTS, { recursive: true }); await page.screenshot({ path: path.join(SHOTS, 'u12.4b-' + n + '.jpg'), type: 'jpeg', quality: 80 }); } };

  // 1) đồng hồ thật: đầu cảnh các lớp có hiệu ứng ẩn/lệch, lớp không hiệu ứng hiện ngay
  await mk({ loop: false, seed: 1 }); assert.strictEqual(await apply(TPL()), true);
  assert.strictEqual(await page.evaluate(() => tp.animCount()), 5, '5 lớp có hiệu ứng (lớp f không có)');
  let b = await L('b'); assert.ok(b.op < 0.3 && b.tr !== 'none', 'slide-up: đầu cảnh gần ẩn và còn lệch (op ' + b.op + ', ' + b.tr + ')');
  assert.strictEqual((await L('f')).op, 1, 'lớp không hiệu ứng hiện ngay'); assert.strictEqual((await L('f')).tr, '', 'lớp không hiệu ứng không bị đụng tới');
  // 3 khung theo thời gian thật phải khác nhau
  await page.evaluate(() => window.tp.animAt(null));
  const frames = [];
  for (let i = 0; i < 3; i++) { await sleep(i ? 450 : 80); frames.push((await page.screenshot({ type: 'png' })).toString('base64')); if (i === 1) await shot('khung2'); }
  assert.ok(frames[0] !== frames[1] && frames[1] !== frames[2] && frames[0] !== frames[2], '3 khung chụp theo thời gian thật khác nhau');
  console.log('12.4b.a đồng hồ thật: 3 khung khác nhau, lớp không hiệu ứng đứng yên: đạt');

  // 2) mốc thời gian cố định (animAt): trước giờ / giữa / xong
  await page.evaluate(() => tp.animAt(0)); await shot('t0');
  b = await L('b'); close(b.op, 0, 0.001, 'slide-up trước giờ ẩn'); assert.ok(b.tr.includes('160'), 'slide-up lệch 160px khung ảo: ' + b.tr);
  let c = await page.evaluate(() => [...document.querySelectorAll('#box .tp-l[data-id=c] .tp-t span')].map(s => s.style.visibility)); assert.ok(c.length === 16 && c.every(v => v === 'hidden'), 'gõ chữ: chưa hiện chữ nào');
  const d0 = await L('d'); close(d0.op, 0, 0.001, 'zoom: lớp hình bắt đầu từ ẩn'); close(parseFloat(d0.sc), 0.6, 0.001, 'zoom: bắt đầu 60%');
  await page.evaluate(() => tp.animAt(900)); await shot('t900');
  c = await page.evaluate(() => [...document.querySelectorAll('#box .tp-l[data-id=c] .tp-t span')].map(s => s.style.visibility));
  const shown = c.filter(v => v === 'visible').length; assert.ok(shown > 3 && shown < c.length, 'gõ chữ giữa chừng: ' + shown + '/' + c.length);
  assert.ok(c.slice(0, shown).every(v => v === 'visible') && c.slice(shown).every(v => v === 'hidden'), 'gõ từ trái sang phải');
  await page.evaluate(() => tp.animAt(4000)); await shot('t4000');
  for (const id of ['b', 'c', 'd', 'e']) { const s = await L(id); close(s.op, 1, 0.001, id + ' xong thì hiện rõ'); assert.ok(s.tr === 'none' || s.tr === '', id + ' hết lệch'); }
  c = await page.evaluate(() => [...document.querySelectorAll('#box .tp-l[data-id=c] .tp-t span')].map(s => s.style.visibility)); assert.ok(c.every(v => v === 'visible'), 'gõ chữ xong hiện đủ');
  assert.strictEqual(await page.evaluate(() => document.querySelector('#box .tp-l[data-id=c] .tp-t').textContent), 'Chúc mừng hạnh phúc', 'gõ chữ không đổi nội dung');
  // glow giữa chừng có filter, xong thì bỏ filter
  await page.evaluate(() => tp.animAt(450)); assert.ok((await L('e')).f.includes('drop-shadow'), 'glow giữa chừng có sáng rực');
  await page.evaluate(() => tp.animAt(4000)); assert.strictEqual((await L('e')).f, '', 'glow xong bỏ filter');
  console.log('12.4b.a mốc cố định: trượt, phóng, gõ chữ (trái→phải), sáng rực: đạt');

  // 3) gõ chữ giữ nguyên bố cục (hộp lớp không nhảy khi chữ hiện dần)
  await page.evaluate(() => tp.animAt(0)); const g0 = await L('c'); await page.evaluate(() => tp.animAt(4000)); const g1 = await L('c');
  close(g0.w, g1.w, 0.5, 'gõ chữ: bề rộng lớp không đổi'); close(g0.h, g1.h, 0.5, 'gõ chữ: chiều cao lớp không đổi'); close(g0.x, g1.x, 0.5, 'gõ chữ: vị trí không đổi');

  // 4) vệt sáng: chỉ trên chữ tô nền, vệt chạy theo thời gian rồi lặp
  const bp = () => page.evaluate(() => { const t = document.querySelector('#box .tp-l[data-id=a] .tp-t'); return { pos: t.style.backgroundPosition, img: t.style.backgroundImage, clip: t.style.backgroundClip || t.style.webkitBackgroundClip }; });
  await page.evaluate(() => tp.animAt(0)); const s0 = await bp(); await page.evaluate(() => tp.animAt(800)); const s1 = await bp(); await page.evaluate(() => tp.animAt(1500 + 3000)); const s2 = await bp();
  assert.ok(s1.img.startsWith('linear-gradient(100deg') && s1.clip === 'text', 'vệt sáng nằm trên chữ tô nền');
  assert.notStrictEqual(s0.pos, s1.pos, 'vệt sáng dịch chuyển'); assert.ok(s0.pos.startsWith('100%'), 'trước giờ vệt ở ngoài chữ'); await shot('shimmer');
  await page.evaluate(() => tp.animAt(200 + (1200 + 2000 + 500) + 600)); assert.ok(!(await bp()).pos.startsWith('100%'), 'chu kỳ sau vệt lại chạy (lặp)');
  // shimmer trên chữ một màu: tự thành chữ tô nền cùng màu, vẫn thấy chữ
  await apply(T.sanitizeTemplate({ id: 'sm', name: 's', scenes: [{ layers: [{ id: 'a', type: 'text', text: 'Một màu', color: '#ff0000', anim: { in: 'shimmer', dur: 800 } }] }] }));
  const sm = await page.evaluate(() => { const t = document.querySelector('#box .tp-t'), cs = getComputedStyle(t); return { img: t.style.backgroundImage, fill: t.style.webkitTextFillColor }; });
  assert.ok(sm.img.includes('rgb(255, 0, 0), rgb(255, 0, 0)') && sm.img.includes('100deg') && sm.fill === 'transparent', 'chữ một màu + shimmer = tô nền cùng màu: ' + sm.img);
  console.log('12.4b.a vệt sáng: chạy, lặp, cả trên chữ một màu: đạt');

  // 5) animate:false (trình soạn, xuất PNG): đứng yên ở trạng thái cuối, không span, không vệt
  await mk({ loop: false, animate: false, seed: 1 }); await apply(TPL());
  assert.strictEqual(await page.evaluate(() => tp.animCount()), 0, 'animate:false không đăng ký hiệu ứng');
  for (const id of ['a', 'b', 'c', 'd', 'e']) { const s = await L(id); assert.strictEqual(s.op, 1, id + ' hiện rõ'); assert.ok(s.tr === '' && s.sc === '', id + ' không bị lệch'); }
  assert.strictEqual(await page.evaluate(() => document.querySelectorAll('#box .tp-t span').length), 0, 'không tách ký tự');
  console.log('12.4b.a animate:false = trạng thái cuối, như trước: đạt');

  // 6) nghỉ khi xong, cửa sổ ẩn dừng, nhiều cảnh: hiệu ứng chạy lại từ đầu khi cảnh hiện lại
  await mk({ loop: false, seed: 1, timeScale: 0.2 });
  await apply(T.sanitizeTemplate({ id: 'm', name: 'm', scenes: [
    { ms: 8000, layers: [{ id: 'a', type: 'text', text: 'Một', anim: { in: 'fade', dur: 400 } }] },
    { ms: 8000, layers: [{ id: 'b', type: 'text', text: 'Hai', anim: { in: 'fade', dur: 400 } }] }] }));
  await sleep(900); const f1 = await page.evaluate(() => tp.frames()); await sleep(400); const f2 = await page.evaluate(() => tp.frames());
  assert.strictEqual(f1, f2, 'xong hết hiệu ứng, không nền động -> vòng vẽ nghỉ (frames ' + f1 + ' → ' + f2 + ')');
  await page.evaluate(() => tp.go(1)); await sleep(60); b = await L('b'); assert.ok(b.op < 1, 'sang cảnh 2: hiệu ứng chạy lại từ đầu (op ' + b.op + ')');
  await sleep(500); assert.strictEqual((await L('b')).op, 1, 'rồi hiện rõ');
  await page.evaluate(() => tp.go(0)); await sleep(60); assert.ok((await L('a')).op < 1, 'về cảnh 1: chạy lại từ đầu');
  console.log('12.4b.a nhiều cảnh chạy lại từ đầu, xong thì nghỉ: đạt');

  // 7) an toàn: chữ vẫn là textContent, không HTML
  await apply(T.sanitizeTemplate({ id: 'x', name: 'x', scenes: [{ layers: [{ id: 'a', type: 'text', text: '<img src=x onerror=alert(1)>', anim: { in: 'type', dur: 500 } }] }] }));
  assert.strictEqual(await page.evaluate(() => document.querySelectorAll('#box img').length), 0, 'chữ gõ không thành HTML');
  assert.deepStrictEqual(errors, [], 'không lỗi trang: ' + errors.join('|'));
  await browser.close();
  console.log('tpl-motion-ui-test: OK');
})().catch(e => { console.error(e); process.exit(1); });
