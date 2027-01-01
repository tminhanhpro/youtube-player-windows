'use strict';
// U12.4b.c — trình soạn mẫu trong Chromium thật: ô «Hiệu ứng xuất hiện» (kiểu · trễ · dài · lặp) cho lớp đang chọn, ô «Nền động» cho cả mẫu,
// tất cả có Hoàn tác / Làm lại và nhãn «đã sửa»; nút «✦ Xem hiệu ứng» chạy cảnh đang xem có chuyển động + nền động rồi tự tắt; Lưu mẫu giữ anim + ambient.
// Ảnh: TPLED_SHOT=1 -> docs/nghiem-thu/u12.4b-c-trinh-soan.jpg
const path = require('path'), fs = require('fs'), assert = require('assert');
const { chromium } = require('playwright');
const { Templates } = require('../main/templates');

const mem = init => { const m = Object.assign({}, init); return { get: (k, d) => (m[k] === undefined ? d : m[k]), set: (k, v) => { m[k] = JSON.parse(JSON.stringify(v)); } }; };

(async () => {
  const browser = await chromium.launch(), errors = [];
  const T = new Templates(mem({ tplEvent: { chuRe: 'Thành Đạt', coDau: 'Ngọc Quyên' } }));
  const page = await browser.newPage({ viewport: { width: 1280, height: 780 } });
  page.on('pageerror', e => errors.push(String(e))); page.on('dialog', d => { errors.push('dialog: ' + d.message()); d.dismiss(); });
  await page.exposeFunction('__main', async (m, a) => { switch (m) { case 'tplList': return T.list(); case 'tplGet': return T.get(a[0]); case 'tplResolve': return T.resolveDraft(a[0]); case 'tplUserSave': return T.userSave(a[0]); case 'fontList': return []; default: throw new Error('lệnh không được phép: ' + m); } });
  await page.addInitScript(() => { window.ytp = { on: () => () => {}, send: () => {}, call: (m, a) => window.__main(m, a || []) }; });
  await page.goto('file://' + path.join(__dirname, '..', 'renderer', 'tpl-editor.html')); await page.waitForSelector('#lbox .item'); await page.waitForTimeout(250);
  await page.locator('#list .item[data-id="vuquy-do-hy"]').click(); await page.waitForTimeout(300);
  const wait = ms => page.waitForTimeout(ms);
  const ev = (f, a) => page.evaluate(f, a);
  const layer = id => ev(i => JSON.parse(JSON.stringify(S.draft.scenes[S.scene].layers.find(l => l.id === i) || null)), id);
  const dirty = () => ev(() => S.dirty), undo = () => page.locator('#hUndo').click(), redo = () => page.locator('#hRedo').click();
  const visible = id => page.locator('#' + id).isVisible();

  // 0) chưa chọn lớp: không có ô hiệu ứng lớp; ô nền động luôn có; nút Xem hiệu ứng có
  assert.equal(await visible('animBox'), false, 'chưa chọn lớp -> ẩn ô hiệu ứng'); assert.equal(await visible('ambBox'), true, 'ô nền động luôn hiện');
  assert.equal(await visible('sFx'), true);
  const nFx = await ev(() => document.querySelectorAll('#ambKind option').length); assert.ok(nFx > 150, 'nền động liệt kê đủ các lô LED FX (' + nFx + ')');
  assert.equal(await ev(() => document.querySelectorAll('#ambKind optgroup').length) >= 7, true, 'chia nhóm theo lô');
  console.log('12.4b.c ô nền động luôn hiện, đủ ' + (nFx - 1) + ' hiệu ứng theo nhóm; ô hiệu ứng lớp ẩn khi chưa chọn: đạt');

  // 1) chọn lớp chữ t1 -> ô hiệu ứng: 10 kiểu, trễ/dài/lặp tắt khi «Không»
  await ev(() => select('t1')); await wait(80);
  assert.equal(await visible('animBox'), true);
  assert.equal(await ev(() => [...document.querySelectorAll('#animKind option')].filter(o => !o.hidden).length), 10, 'lớp chữ: 10 kiểu');
  assert.equal(await page.locator('#animKind').inputValue(), 'none'); assert.equal(await page.locator('#animDelay').isDisabled(), true, 'Không -> ô trễ tắt');
  await page.locator('#animKind').selectOption('zoom'); await wait(80);
  assert.deepStrictEqual((await layer('t1')).anim, { in: 'zoom', delay: 0, dur: 1000, loop: false }); assert.equal(await dirty(), true, 'có nhãn đã sửa');
  assert.equal(await page.locator('#animDelay').isDisabled(), false);
  await page.locator('#animDelay').fill('0,5'); await page.locator('#animDelay').press('Tab'); await wait(60);
  await page.locator('#animDur').fill('2'); await page.locator('#animDur').press('Tab'); await wait(60);
  await page.locator('#animLoop').check(); await wait(60);
  assert.deepStrictEqual((await layer('t1')).anim, { in: 'zoom', delay: 500, dur: 2000, loop: true });
  await page.locator('#animDur').fill('99'); await page.locator('#animDur').press('Tab'); await wait(60);
  assert.equal((await layer('t1')).anim.dur, 2000, 'ngoài khoảng không ghi'); assert.ok(/0,1 đến 10/.test(await page.locator('#status').textContent()));
  assert.equal(await page.locator('#animDur').inputValue(), '2', 'ô trả lại giá trị cũ');
  await page.locator('#animDelay').fill('0.5'); await page.locator('#animDelay').press('Enter'); await wait(60); assert.equal(await page.locator('#animDelay').inputValue(), '0,5', 'dấu chấm cũng nhận, hiện lại bằng dấu phẩy');
  // phím Delete trong ô không xoá lớp
  await page.locator('#animDelay').focus(); await page.keyboard.press('Delete'); await wait(40); assert.ok(await layer('t1'), 'Delete trong ô không xoá lớp');
  console.log('12.4b.c lớp chữ: chọn kiểu, trễ 0,5 s, dài 2 s, lặp; giá trị ngoài khoảng bị từ chối; phím trong ô không đụng lớp: đạt');

  // 2) hoàn tác từng bước về bản gốc, làm lại
  await undo(); assert.equal((await layer('t1')).anim.loop, false, 'hoàn tác: bỏ lặp');
  await undo(); await undo(); await undo(); assert.equal((await layer('t1')).anim, undefined, 'hoàn tác hết: không còn anim'); assert.equal(await dirty(), false, 'về bản gốc: hết nhãn đã sửa');
  assert.equal(await page.locator('#animKind').inputValue(), 'none', 'ô theo hoàn tác');
  await redo(); await redo(); assert.deepStrictEqual((await layer('t1')).anim, { in: 'zoom', delay: 500, dur: 1000, loop: false }, 'làm lại 2 bước');
  console.log('12.4b.c hoàn tác / làm lại hiệu ứng lớp, hết nhãn đã sửa khi về bản gốc: đạt');

  // 3) lớp hình: 8 kiểu, không có Gõ chữ / Vệt sáng
  await ev(() => select('d1')); await wait(60);
  const shapeOpts = await ev(() => [...document.querySelectorAll('#animKind option')].filter(o => !o.hidden).map(o => o.value));
  assert.equal(shapeOpts.length, 8); assert.ok(!shapeOpts.includes('type') && !shapeOpts.includes('shimmer'), 'lớp hình không có Gõ chữ / Vệt sáng');
  assert.equal(await visible('paintBox'), false, 'lớp hình không có ô Kiểu tô chữ');
  await page.locator('#animKind').selectOption('fade'); await wait(60); assert.equal((await layer('d1')).anim.in, 'fade');
  console.log('12.4b.c lớp hình: 8 kiểu (không gõ chữ / vệt sáng): đạt');

  const amb0 = await ev(() => S.draft.ambient);   // SA.2c: mẫu đời đầu nay có sẵn nền động
  // 4) nền động: chọn, mật độ, tốc độ, hoàn tác
  await page.locator('#ambKind').selectOption('cw_canhhoa_hong'); await wait(60);
  assert.deepStrictEqual(await ev(() => S.draft.ambient), { fxId: 'cw_canhhoa_hong', params: { density: 0.7, speed: 0.8 } });
  await page.locator('#ambDensity').selectOption('1.5'); await wait(40); await page.locator('#ambSpeed').selectOption('0.6'); await wait(40);
  assert.deepStrictEqual(await ev(() => S.draft.ambient.params), { density: 1.5, speed: 0.6 });
  await undo(); assert.deepStrictEqual(await ev(() => S.draft.ambient.params), { density: 1.5, speed: 0.8 }, 'hoàn tác tốc độ');
  assert.equal(await page.locator('#ambSpeed').inputValue(), '1', 'ô tốc độ theo hoàn tác');
  await undo(); await undo(); assert.deepStrictEqual(await ev(() => S.draft.ambient), amb0, 'hoàn tác: về nền động gốc của mẫu');
  await redo(); await redo(); await redo(); assert.deepStrictEqual(await ev(() => S.draft.ambient), { fxId: 'cw_canhhoa_hong', params: { density: 1.5, speed: 0.6 } }, 'làm lại đủ');
  assert.equal(await ev(() => document.querySelectorAll('#stage > .tp .tp-amb').length), 0, 'khung soạn đứng yên: không vẽ nền động');
  console.log('12.4b.c nền động: chọn / mật độ / tốc độ, hoàn tác / làm lại, khung soạn vẫn đứng yên: đạt');

  // 5) Xem hiệu ứng: khung phụ có nền động + chữ chuyển động; Esc dừng (không bỏ chọn lớp); bấm khung dừng; tự tắt hết giờ
  await ev(() => select('t1')); await page.locator('#animKind').selectOption('fade'); await page.locator('#animDelay').fill('0'); await page.locator('#animDelay').press('Tab');
  await page.locator('#animDur').fill('1,5'); await page.locator('#animDur').press('Tab'); await wait(60);
  await page.locator('#sFx').click(); await wait(120);
  assert.equal(await ev(() => tplAnimUi.viewing()), true); assert.equal(await page.locator('#sFx').getAttribute('aria-pressed'), 'true');
  assert.equal(await ev(() => document.querySelectorAll('#fxView .tp-amb canvas').length), 1, 'Xem hiệu ứng có nền động');
  const op = () => ev(() => { const v = tplAnimUi.view(); const sc = v.stage.children[v.sceneIndex()]; const n = [...sc.children].find(x => x.querySelector('.tp-t') && /Vu Quy|VU QUY|vu quy/i.test(x.textContent)) || sc.querySelector('.tp-l'); return Number(getComputedStyle(n).opacity); });
  const o1 = await op(); await wait(400); const o2 = await op(); await wait(500); const o3 = await op();
  assert.ok(o1 < o2 && o2 <= o3 && o1 < 0.9, 'chữ hiện dần (độ mờ ' + [o1, o2, o3].map(x => x.toFixed(2)).join(' → ') + ')');
  if (process.env.TPLED_SHOT) { const d = path.join(__dirname, '..', 'docs', 'nghiem-thu'); fs.mkdirSync(d, { recursive: true }); await page.screenshot({ path: path.join(d, 'u12.4b-c-trinh-soan.jpg'), type: 'jpeg', quality: 80 }); }
  await page.keyboard.press('Escape'); await wait(60);
  assert.equal(await ev(() => tplAnimUi.viewing()), false, 'Esc dừng xem'); assert.equal(await ev(() => document.querySelectorAll('#fxView').length), 0, 'dọn sạch khung phụ');
  assert.equal(await ev(() => S.sel), 't1', 'Esc chỉ dừng xem, không bỏ chọn lớp');
  await page.locator('#sFx').click(); await wait(150); await page.locator('#fxView').click(); await wait(60); assert.equal(await ev(() => tplAnimUi.viewing()), false, 'bấm vào khung dừng xem');
  await ev(() => { S.timeScale = 0.02; }); await page.locator('#sFx').click(); await wait(80); assert.equal(await ev(() => tplAnimUi.viewing()), true);
  await wait(500); assert.equal(await ev(() => tplAnimUi.viewing()), false, 'hết thời gian cảnh thì tự tắt'); assert.ok(/xem xong/.test(await page.locator('#status').textContent()));
  await ev(() => { S.timeScale = 1; });
  // sửa lúc đang xem -> tắt xem
  await page.locator('#sFx').click(); await wait(100); await page.locator('#animLoop').check(); await wait(80); assert.equal(await ev(() => tplAnimUi.viewing()), false, 'sửa lúc đang xem thì tắt xem');
  console.log('12.4b.c Xem hiệu ứng: có nền động, chữ hiện dần, Esc / bấm khung / hết giờ / sửa đều tắt, không bỏ chọn lớp: đạt');

  // 6) lúc Phát thử: ô bị khoá; bắt đầu Phát thử thì tắt xem
  await page.locator('#sFx').click(); await wait(80); await page.locator('#sPlay').click(); await wait(80);
  assert.equal(await ev(() => tplAnimUi.viewing()), false, 'Phát thử tắt Xem hiệu ứng'); assert.equal(await page.locator('#ambKind').isDisabled(), true, 'lúc phát khoá ô nền động');
  assert.equal(await ev(() => getComputedStyle(document.getElementById('sFx')).pointerEvents), 'none', 'lúc phát khoá nút Xem hiệu ứng');
  await page.keyboard.press('Escape'); await wait(60); assert.equal(await ev(() => !!S.play), false);
  console.log('12.4b.c lúc Phát thử: ô và nút bị khoá: đạt');

  // 7) Lưu mẫu (mẫu có sẵn -> bản của tôi): giữ anim + ambient, mở lại vẫn có
  await page.locator('#hSave').click(); await wait(400);
  const saved = T.userList(); assert.equal(saved.length, 1, 'đã lưu 1 mẫu của tôi');
  assert.deepStrictEqual(saved[0].ambient, { fxId: 'cw_canhhoa_hong', params: { density: 1.5, speed: 0.6 } }, 'lưu giữ nền động');
  assert.deepStrictEqual(saved[0].scenes[0].layers.find(l => l.id === 't1').anim, { in: 'fade', delay: 0, dur: 1500, loop: true }, 'lưu giữ hiệu ứng lớp');
  assert.equal(await dirty(), false, 'lưu xong hết nhãn đã sửa');
  await page.locator('#ambKind').selectOption(''); await wait(60); assert.equal(await dirty(), true); await undo(); assert.equal(await dirty(), false, 'bỏ nền động rồi hoàn tác: về bản đã lưu');
  console.log('12.4b.c Lưu mẫu giữ anim + ambient, nhãn đã sửa tính cả nền động: đạt');

  // 8) mẫu có id nền động không còn trong app: ô báo, không lỗi
  await ev(() => { S.draft.ambient = { fxId: 'da_bi_xoa', params: {} }; drawTools(); });
  assert.equal(await page.locator('#ambKind').inputValue(), 'da_bi_xoa'); assert.ok(/Không còn trong app/.test(await ev(() => document.querySelector('#ambKind').selectedOptions[0].textContent)));
  console.log('12.4b.c id nền động đã mất: hiện «Không còn trong app», không lỗi: đạt');

  assert.deepStrictEqual(errors, [], 'không lỗi trang: ' + errors.join('|'));
  await browser.close();
  console.log('tpl-anim-ui-test: OK');
})().catch(e => { console.error(e); process.exit(1); });
