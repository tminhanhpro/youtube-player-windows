'use strict';
// GĐ16.8b — cửa sổ soạn mẫu trong Chromium thật: thêm / nhân bản / xoá / dời cảnh, ô thời gian mỗi cảnh, giới hạn 6 cảnh và 40 lớp,
// hoàn tác / làm lại cho mọi thao tác chuỗi cảnh. Chỉ gọi 3 lệnh đọc. Ảnh: TPLED_SHOT=1.
const path = require('path'), fs = require('fs'), assert = require('assert');
const { chromium } = require('playwright');
const { Templates } = require('../main/templates');

const mem = init => { const m = Object.assign({}, init); return { get: (k, d) => (m[k] === undefined ? d : m[k]), set: (k, v) => { m[k] = JSON.parse(JSON.stringify(v)); } }; };
const EVENT = { chuRe: 'Thành Đạt', coDau: 'Ngọc Quyên', gio: '10:30', ngay: '2026-12-20' };

(async () => {
  const browser = await chromium.launch(), errors = [];
  const shots = process.env.TPLED_SHOT ? path.join(__dirname, '..', 'docs', 'nghiem-thu') : null; if (shots) fs.mkdirSync(shots, { recursive: true });
  const T = new Templates(mem({ tplEvent: EVENT }));
  const page = await browser.newPage({ viewport: { width: 1280, height: 780 } });
  page.on('pageerror', e => errors.push(String(e))); page.on('dialog', d => { errors.push('dialog: ' + d.message()); d.dismiss(); });
  await page.exposeFunction('__main', async (m, a) => {
    switch (m) { case 'tplList': return T.list(); case 'tplGet': return T.get(a[0]); case 'tplResolve': return T.resolveDraft(a[0]); default: throw new Error('lệnh không được phép: ' + m); }
  });
  await page.addInitScript(() => { window.ytp = { on: () => () => {}, send: () => {}, call: (m, a) => window.__main(m, a || []) }; });
  const open = async id => { await page.goto('file://' + path.join(__dirname, '..', 'renderer', 'tpl-editor.html')); await page.waitForSelector('#layers .item'); await page.waitForTimeout(250); if (id) { await page.locator('#list .item[data-id="' + id + '"]').click(); await page.waitForTimeout(300); } };
  const wait = ms => page.waitForTimeout(ms), settle = () => wait(350);
  const scenes = () => page.evaluate(() => JSON.stringify(S.draft.scenes));
  const msList = () => page.evaluate(() => S.draft.scenes.map(s => s.ms));
  const idsOf = () => page.evaluate(() => S.draft.scenes.map(s => s.layers.map(l => l.id).join(',')));
  const cur = () => page.evaluate(() => S.scene);
  const tabs = () => page.locator('#scenes .stab').allTextContents();
  const dis = id => page.locator('#' + id).isDisabled();
  const dirty = () => page.evaluate(() => S.dirty);
  const status = () => page.locator('#status').textContent();
  const info = () => page.locator('#sInfo').textContent();
  const secVal = () => page.locator('#sSec').inputValue();
  const domScenes = () => page.evaluate(() => tp.stage.children.length);
  const press = async (k, n) => { for (let i = 0; i < (n || 1); i++) await page.keyboard.press(k); await wait(80); };
  const setSec = async v => { await page.locator('#sSec').fill(v); await page.keyboard.press('Enter'); await wait(120); };

  // 0) mới mở mẫu 2 cảnh
  await open('vuquy-do-hy');
  assert.deepEqual(await tabs(), ['Cảnh 1 · 10 giây', 'Cảnh 2 · 7 giây']); assert.equal(await secVal(), '10');
  assert.equal(await dis('sAdd'), false); assert.equal(await dis('sDup'), false); assert.equal(await dis('sDel'), false);
  assert.equal(await dis('sLeft'), true, 'cảnh đầu: không dời trái'); assert.equal(await dis('sRight'), false);
  assert.ok(/2\/6 cảnh · cả vòng 17 giây/.test(await info()), await info());
  const orig = await scenes();
  console.log('16.8b mới mở: tab, ô thời gian, nút đúng trạng thái, dòng tổng "2/6 cảnh · cả vòng 17 giây": đạt');

  // 1) thêm cảnh: ngay sau cảnh đang xem, thời gian theo cảnh trước, có sẵn chữ, vẽ ra khung xem
  await page.locator('#sAdd').click(); await settle();
  assert.equal(await cur(), 1, 'nhảy sang cảnh mới'); assert.deepEqual(await msList(), [10000, 10000, 7000]); assert.deepEqual((await idsOf())[1], 't1');
  assert.equal(await domScenes(), 3, 'khung xem có 3 cảnh'); assert.ok((await page.locator('#stage .tp-scene.on').textContent()).includes('Chữ mới'), 'cảnh mới hiện "Chữ mới"');
  assert.deepEqual(await tabs(), ['Cảnh 1 · 10 giây', 'Cảnh 2 · 10 giây', 'Cảnh 3 · 7 giây']); assert.equal(await dirty(), true); assert.ok(/Đã thêm cảnh 2/.test(await status()), await status());
  assert.equal(await page.locator('#layers .item').count(), 1, 'danh sách lớp là của cảnh mới');
  console.log('16.8b thêm cảnh: nằm sau cảnh đang xem, nhảy tới, có chữ mẫu, vẽ ra khung xem: đạt');

  // 2) sửa chữ trong cảnh mới được (không cần nút thêm lớp)
  await page.locator('#layers .item').first().click(); await page.focus('#hit'); await press('Enter'); await page.keyboard.press('Control+A'); await page.keyboard.type('Cảm ơn quý khách'); await page.keyboard.press('Control+Enter'); await settle();
  assert.ok((await page.locator('#stage .tp-scene.on').textContent()).includes('Cảm ơn quý khách'));
  console.log('16.8b sửa chữ trong cảnh mới: đạt');

  // 3) hoàn tác / làm lại chuỗi: sửa chữ -> thêm cảnh -> về bản gốc
  await press('Control+z'); await settle(); assert.ok((await page.locator('#stage .tp-scene.on').textContent()).includes('Chữ mới'));
  await press('Control+z'); await settle(); assert.equal(await scenes(), orig, 'hoàn tác thêm cảnh: về đúng bản gốc'); assert.equal(await dirty(), false); assert.equal((await tabs()).length, 2); assert.equal(await domScenes(), 2);
  assert.ok(/Đã hoàn tác: thêm cảnh/.test(await status()), await status());
  await press('Control+y'); await settle(); assert.equal((await tabs()).length, 3); assert.equal(await cur(), 1, 'làm lại: nhảy lại tới cảnh mới');
  console.log('16.8b hoàn tác / làm lại thêm cảnh (về đúng bản gốc, hết nhãn đã sửa): đạt');

  // 4) ô thời gian
  await open('vuquy-do-hy'); await page.locator('.stab').nth(1).click(); await wait(100); assert.equal(await secVal(), '7', 'ô hiện thời gian của cảnh đang xem');
  await setSec('12,5'); assert.deepEqual(await msList(), [10000, 12500]); assert.deepEqual(await tabs(), ['Cảnh 1 · 10 giây', 'Cảnh 2 · 12,5 giây']); assert.equal(await secVal(), '12,5'); assert.ok(/cả vòng 22,5 giây/.test(await info()), await info());
  assert.ok(/Cảnh 2 hiện 12,5 giây/.test(await status()), await status()); assert.equal(await dirty(), true);
  await setSec('0.3'); assert.equal((await msList())[1], 1500, 'quá ngắn -> 1,5 giây'); assert.equal(await secVal(), '1,5'); assert.ok(/kẹp lại/.test(await status()), await status());
  await setSec('500'); assert.equal((await msList())[1], 60000, 'quá dài -> 60 giây'); assert.equal(await secVal(), '60'); assert.ok(/kẹp lại/.test(await status()), 'báo kẹp, không bị ghi đè bởi lần blur: ' + await status());
  await setSec('abc'); assert.equal((await msList())[1], 60000, 'không phải số: giữ nguyên'); assert.equal(await secVal(), '60'); assert.ok(/phải là số giây/.test(await status()) && await page.locator('#status.bad').count() === 1, await status());
  await setSec(''); assert.equal((await msList())[1], 60000); assert.equal(await secVal(), '60');
  // gõ giống cũ: không thành bước hoàn tác
  const n0 = await page.evaluate(() => S.hist.sizes().undo); await setSec('60'); assert.equal(await page.evaluate(() => S.hist.sizes().undo), n0, 'gõ lại đúng số cũ: không tạo bước');
  // gộp các lần sửa liền nhau của cùng một cảnh thành một bước, hoàn tác về giá trị trước đó
  await open('vuquy-do-hy'); await page.locator('.stab').nth(1).click(); await setSec('9'); await setSec('11'); await press('Control+z'); await settle(); assert.equal((await msList())[1], 7000, 'hai lần đổi thời gian liền nhau = một bước: hoàn tác về 7 giây'); assert.equal(await secVal(), '7'); assert.equal(await dirty(), false);
  await press('Control+y'); await settle(); assert.equal((await msList())[1], 11000); assert.equal(await secVal(), '11');
  // bấm sang tab khác khi đang gõ dở: ghi vào đúng cảnh đang gõ
  await open('vuquy-do-hy'); await page.locator('#sSec').fill('4'); await page.locator('.stab').nth(1).click(); await wait(150); assert.deepEqual(await msList(), [4000, 7000], 'gõ dở rồi bấm tab khác: số gõ vào cảnh 1 (đúng cảnh đang gõ)'); assert.equal(await secVal(), '7');
  console.log('16.8b ô thời gian: "12,5", kẹp 1,5–60, chữ sai giữ nguyên + báo, gõ lại số cũ không tạo bước, gộp bước, bấm tab khi gõ dở: đạt');

  // 5) nhân bản cảnh + giới hạn 40 lớp
  await open('vuquy-do-hy'); const o2 = await scenes();
  await page.locator('#sDup').click(); await settle();
  assert.deepEqual(await msList(), [10000, 10000, 7000]); assert.equal(await cur(), 1); assert.equal((await idsOf())[0], (await idsOf())[1], 'bản sao giữ nguyên id lớp (id chỉ cần khác nhau trong từng cảnh)'); assert.ok(/Đã nhân bản thành cảnh 2/.test(await status()), await status());
  assert.equal(await domScenes(), 3);
  // sửa bản sao không đổi bản gốc
  await page.locator('#layers .item').first().click(); await page.focus('#hit'); await press('Enter'); await page.keyboard.press('Control+A'); await page.keyboard.type('Bản sao'); await page.keyboard.press('Control+Enter'); await settle();
  assert.ok(!(await page.evaluate(() => JSON.stringify(S.draft.scenes[0]))).includes('Bản sao'), 'cảnh gốc không bị đổi');
  await press('Control+z'); await press('Control+z'); await settle(); assert.equal(await scenes(), o2, 'hoàn tác hai bước: về bản gốc');
  await page.locator('#sDup').click(); await settle(); await page.locator('.stab').nth(0).click(); await wait(80);   // 24 + 13 = 37 lớp
  await page.locator('#sDup').click(); await settle();                                                           // cần thêm 13 -> 50 > 40
  assert.equal((await tabs()).length, 3, 'không nhân bản thêm được'); assert.ok(/cần thêm 13 lớp.*37\/40/.test(await status()) && await page.locator('#status.bad').count() === 1, await status());
  console.log('16.8b nhân bản cảnh (bản sao độc lập, hoàn tác, báo khi vượt 40 lớp): đạt');

  // 6) xoá cảnh
  await open('vuquy-do-hy'); const o3 = await scenes(); await page.locator('.stab').nth(1).click(); await wait(80);
  await page.locator('#sDel').click(); await settle(); assert.equal((await tabs()).length, 1); assert.equal(await cur(), 0); assert.equal(await dis('sDel'), true, 'còn 1 cảnh: tắt nút xoá'); assert.ok(/Đã xoá cảnh 2/.test(await status()), await status()); assert.equal(await domScenes(), 1);
  await press('Control+z'); await settle(); assert.equal(await scenes(), o3, 'hoàn tác xoá cảnh: đủ cả lớp'); assert.equal(await cur(), 1, 'nhảy về cảnh đã xoá'); assert.equal(await dirty(), false);
  await open('chao-mung-quy-khach'); assert.equal(await dis('sDel'), true, 'mẫu 1 cảnh: không xoá được'); assert.equal((await tabs()).length, 1);
  await page.locator('#sDel').click({ force: true }).catch(() => {}); assert.equal((await tabs()).length, 1);
  console.log('16.8b xoá cảnh (chọn cảnh kế, hoàn tác đủ lớp, không xoá cảnh cuối cùng): đạt');

  // 7) dời cảnh
  await open('vuquy-do-hy'); const o4 = await scenes();
  await page.locator('#sRight').click(); await settle(); assert.deepEqual(await msList(), [7000, 10000]); assert.equal(await cur(), 1, 'cảnh vẫn được chọn sau khi dời'); assert.equal(await dis('sRight'), true); assert.equal(await dis('sLeft'), false);
  assert.deepEqual(await tabs(), ['Cảnh 1 · 7 giây', 'Cảnh 2 · 10 giây']); assert.ok(/Đã dời sang cảnh 2/.test(await status()), await status());
  await page.locator('#sLeft').click(); await settle(); assert.deepEqual(await msList(), [10000, 7000]); assert.equal(await cur(), 0);
  await press('Control+z'); await settle(); assert.deepEqual(await msList(), [7000, 10000]); await press('Control+z'); await settle(); assert.equal(await scenes(), o4); assert.equal(await dirty(), false);
  console.log('16.8b dời cảnh trái/phải (nút tắt ở đầu/cuối, hoàn tác): đạt');

  // 8) đủ 6 cảnh
  await open('vuquy-do-hy'); for (let i = 0; i < 4; i++) { await page.locator('#sAdd').click(); await wait(120); }
  assert.equal((await tabs()).length, 6); assert.equal(await dis('sAdd'), true); assert.equal(await dis('sDup'), true); assert.ok(/6\/6 cảnh/.test(await info()), await info());
  assert.equal(await domScenes(), 6);
  if (shots) await page.screenshot({ path: path.join(shots, 'gd16-8b-tpl-editor-6-canh-1280x780.png') });
  console.log('16.8b đủ 6 cảnh: nút thêm / nhân bản tắt, vẽ đủ 6 cảnh: đạt');

  // 9) lưu qua main vẫn hợp lệ: bản nháp sau mọi thao tác qua kiểm tra của main
  const M = require('../main/templates'); const draft = await page.evaluate(() => JSON.parse(JSON.stringify(S.draft)));
  assert.deepEqual(M.problems(draft), [], 'bản nháp qua kiểm tra của main: ' + M.problems(draft).join('; '));
  console.log('16.8b bản nháp 6 cảnh qua kiểm tra của main: đạt');

  // 10) phím tắt của lớp không bị ô thời gian nuốt / không đụng cảnh
  await open('vuquy-do-hy'); await page.locator('#sSec').focus(); await press('Delete'); await press('Control+d'); assert.equal((await tabs()).length, 2, 'gõ phím trong ô thời gian không xoá / nhân bản lớp hay cảnh');

  assert.deepEqual(errors, [], 'không lỗi trang: ' + errors.join('\n'));
  await browser.close();
  console.log('tpl-editor-scenes-ui-test: OK');
})().catch(e => { console.error(e); process.exit(1); });
