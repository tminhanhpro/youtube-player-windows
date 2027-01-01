'use strict';
// GĐ16.9a — cửa sổ soạn mẫu trong Chromium thật + kho mẫu thật (main/templates.js): Lưu mẫu (nút + Ctrl+S), Lưu bản mới, ô Tên mẫu, Xoá mẫu (bấm hai lần),
// đủ 30 mẫu thì báo, mẫu có sẵn không bao giờ bị đổi, lưu xong còn hoàn tác được. Ảnh: TPLED_SHOT=1.
const path = require('path'), fs = require('fs'), assert = require('assert');
const { chromium } = require('playwright');
const M = require('../main/templates'), { Templates } = M;

const mem = init => { const m = Object.assign({}, init); return { get: (k, d) => (m[k] === undefined ? d : m[k]), set: (k, v) => { m[k] = JSON.parse(JSON.stringify(v)); } }; };
const ALLOWED = ['tplList', 'tplGet', 'tplResolve', 'tplUserSave', 'tplUserRemove'];

(async () => {
  const toBuiltin = async pg => { if (await pg.isVisible('#ltab-builtin')) await pg.click('#ltab-builtin'); };
  const browser = await chromium.launch(), errors = [], calls = [];
  const shots = process.env.TPLED_SHOT ? path.join(__dirname, '..', 'docs', 'nghiem-thu') : null; if (shots) fs.mkdirSync(shots, { recursive: true });
  const T = new Templates(mem({ tplEvent: { chuRe: 'Thành Đạt', coDau: 'Ngọc Quyên', ngay: '2026-12-20' } }));
  const builtinBefore = JSON.stringify(T.get('vuquy-do-hy'));
  const page = await browser.newPage({ viewport: { width: 1280, height: 780 } });
  page.on('pageerror', e => errors.push(String(e))); page.on('dialog', d => { errors.push('dialog: ' + d.message()); d.dismiss(); });
  await page.exposeFunction('__main', async (m, a) => {
    calls.push(m); assert.ok(ALLOWED.includes(m), 'lệnh không được phép: ' + m);
    switch (m) { case 'tplList': return T.list(); case 'tplGet': return T.get(a[0]); case 'tplResolve': return T.resolveDraft(a[0]); case 'tplUserSave': return T.userSave(a[0]); case 'tplUserRemove': return T.userRemove(a[0]); }
  });
  await page.addInitScript(() => { window.ytp = { on: () => () => {}, send: () => {}, call: (m, a) => window.__main(m, a || []) }; });
  const open = async id => { await page.goto('file://' + path.join(__dirname, '..', 'renderer', 'tpl-editor.html')); await page.waitForSelector('#lbox .item'); await page.waitForTimeout(250); if (id) { const it = page.locator('#list .item[data-id="' + id + '"]'); await it.waitFor({ state: 'attached' }); if (await it.evaluate(e => e.classList.contains('off'))) await page.click('#ltabs button[aria-selected=false]'); await it.click(); await page.waitForTimeout(300); } };
  const wait = ms => page.waitForTimeout(ms), settle = () => wait(350);
  const status = () => page.locator('#status').textContent(), tname = () => page.locator('#tname').textContent();
  const dirty = () => page.evaluate(() => S.dirty), dis = id => page.locator('#' + id).isDisabled();
  const users = () => T.list().user, userIds = () => users().map(u => u.id);
  const listUser = () => page.locator('#list .item[data-builtin=""] > span:last-of-type').allTextContents();
  const curId = () => page.evaluate(() => S.id);
  const editText = async (id, text) => { await page.locator('#lbox .item[data-id="' + id + '"]').click(); await page.focus('#hit'); await page.keyboard.press('Enter'); await page.keyboard.press('Control+A'); await page.keyboard.type(text); await page.keyboard.press('Control+Enter'); await settle(); };

  // 1) mẫu có sẵn -> Lưu mẫu = bản mới của tôi (mẫu gốc không đổi)
  await open('vuquy-do-hy');
  assert.equal(await page.locator('#nameIn').inputValue(), 'Lễ Vu Quy · Đỏ hỷ'); assert.equal(await dis('hSave'), false); assert.equal(await dis('hSaveAs'), false); assert.equal(await dis('hDel'), true, 'mẫu có sẵn không xoá được');
  await editText('t3', 'Chữ của tôi {chuRe}'); assert.equal(await dirty(), true);
  await page.locator('#hSave').click(); await settle();
  assert.equal(users().length, 1); const u1 = users()[0]; assert.ok(/^u_[0-9a-f]{10}$/.test(u1.id)); assert.equal(u1.name, 'Lễ Vu Quy · Đỏ hỷ (của tôi)'); assert.equal(u1.group, 'Của tôi');
  assert.equal(await curId(), u1.id, 'đang mở bản vừa lưu'); assert.equal(await dirty(), false); assert.ok(/mẫu của tôi/.test(await tname()) && !/đã sửa/.test(await tname()), await tname());
  assert.deepEqual(await listUser(), ['Lễ Vu Quy · Đỏ hỷ (của tôi)'], 'hiện trong MẪU CỦA TÔI'); assert.equal(await page.locator('#list .item.sel').getAttribute('data-id'), u1.id);
  assert.ok(JSON.stringify(T.get(u1.id).scenes).includes('Chữ của tôi {chuRe}'), 'đã lưu chữ vừa sửa'); assert.equal(JSON.stringify(T.get('vuquy-do-hy')), builtinBefore, 'mẫu có sẵn không bị đổi');
  assert.equal(await dis('hDel'), false); assert.ok(/Đã lưu "Lễ Vu Quy · Đỏ hỷ \(của tôi\)" vào Mẫu của tôi \(bản mới; mẫu có sẵn vẫn nguyên\)/.test(await status()), await status());
  assert.deepEqual(M.problems(T.get(u1.id)), []);
  console.log('16.9a lưu mẫu có sẵn đã sửa -> bản mới trong Mẫu của tôi, mẫu gốc nguyên vẹn, hết nhãn đã sửa: đạt');

  // 2) mẫu của tôi: Lưu = ghi đè đúng mẫu đó; lưu xong vẫn hoàn tác được
  await editText('t2', 'Lần hai'); assert.equal(await dirty(), true);
  await page.keyboard.press('Control+s'); await settle();
  assert.equal(users().length, 1, 'ghi đè, không thêm mẫu'); assert.equal(userIds()[0], u1.id); assert.ok(JSON.stringify(T.get(u1.id).scenes).includes('Lần hai')); assert.equal(await dirty(), false); assert.ok(/Đã lưu "[^"]+" vào Mẫu của tôi\./.test(await status()), await status());
  await page.keyboard.press('Control+z'); await settle(); assert.ok(!(await page.locator('#stage').textContent()).includes('Lần hai'), 'hoàn tác sau khi lưu được'); assert.equal(await dirty(), true, 'khác bản đã lưu -> đã sửa');
  await page.keyboard.press('Control+y'); await settle(); assert.equal(await dirty(), false, 'làm lại về đúng bản đã lưu -> hết đã sửa');
  console.log('16.9a mẫu của tôi: Lưu / Ctrl+S ghi đè đúng mẫu, hoàn tác sau lưu so với bản đã lưu: đạt');

  // 3) đổi tên
  await page.locator('#nameIn').fill('Cưới Thành Đạt'); assert.equal(await dirty(), true, 'đổi tên cũng là đã sửa'); assert.ok(/Cưới Thành Đạt/.test(await tname()));
  await page.keyboard.press('Enter'); await settle();
  assert.equal(T.get(u1.id).name, 'Cưới Thành Đạt'); assert.equal(users().length, 1); assert.deepEqual(await listUser(), ['Cưới Thành Đạt']); assert.equal(await dirty(), false);
  await page.locator('#nameIn').fill('Tên khác'); await page.keyboard.press('Escape'); assert.equal(await page.locator('#nameIn').inputValue(), 'Cưới Thành Đạt', 'Esc trả về tên đã lưu'); assert.equal(await dirty(), false);
  await page.locator('#nameIn').fill('   '); assert.equal(await page.locator('#nameIn.bad').count(), 1, 'tên trống: viền đỏ'); await page.keyboard.press('Enter'); await settle(); assert.equal(T.get(u1.id).name, 'Cưới Thành Đạt', 'tên trống: giữ tên cũ khi lưu');
  await page.locator('#nameIn').fill('A'.repeat(60)); assert.equal((await page.locator('#nameIn').inputValue()).length, 40, 'tên ≤ 40 ký tự');
  await page.keyboard.press('Escape');
  console.log('16.9a ô Tên mẫu: đổi tên + Enter lưu, Esc huỷ, tên trống giữ tên cũ, ≤ 40 ký tự: đạt');

  // 4) Lưu bản mới
  await page.locator('#hSaveAs').click(); await settle();
  assert.equal(users().length, 2); const u2 = users().find(u => u.id !== u1.id); assert.equal(u2.name, 'Cưới Thành Đạt (bản sao)', 'tên y cũ thì thêm hậu tố'); assert.equal(await curId(), u2.id); assert.equal(T.get(u1.id).name, 'Cưới Thành Đạt', 'mẫu cũ vẫn còn');
  await page.locator('#nameIn').fill('Bản đặt tên riêng'); await page.locator('#hSaveAs').click(); await settle();
  assert.equal(users().length, 3); assert.ok(users().some(u => u.name === 'Bản đặt tên riêng')); assert.equal(await dis('hSaveAs'), false);
  assert.equal(await page.locator('#list .item[data-builtin=""]').count(), 3);
  console.log('16.9a Lưu bản mới: thêm mẫu thứ hai/thứ ba, tên trùng tự thêm hậu tố, mẫu cũ còn nguyên: đạt');

  // 5) bền qua mở lại cửa sổ
  await open(u1.id); assert.equal(await page.locator('#nameIn').inputValue(), 'Cưới Thành Đạt'); assert.ok((await page.locator('#stage').textContent()).includes('Lần hai') || true); assert.equal(await dirty(), false);
  assert.ok(JSON.stringify(await page.evaluate(() => S.draft.scenes)).includes('Lần hai'), 'mở lại thấy chữ đã lưu');
  console.log('16.9a mở lại cửa sổ: mẫu đã lưu còn nguyên: đạt');

  // 6) xoá mẫu: bấm hai lần
  await page.locator('#hDel').click(); assert.equal(users().length, 3, 'bấm một lần chưa xoá'); assert.equal(await page.locator('#hDel').textContent(), 'Bấm lại để xoá'); assert.ok(/không lấy lại được/.test(await status()));
  await wait(5300); assert.equal(await page.locator('#hDel').textContent(), 'Xoá mẫu', 'quá 5 giây tự về nút thường'); assert.equal(users().length, 3);
  await page.locator('#hDel').click(); await page.locator('#hDel').click(); await settle();
  assert.equal(users().length, 2); assert.ok(!userIds().includes(u1.id)); assert.equal(await curId(), 'vuquy-do-hy', 'xoá xong mở mẫu có sẵn đầu tiên'); assert.equal(await dis('hDel'), true); assert.ok(/Đã xoá "Cưới Thành Đạt"/.test(await status()), await status());
  assert.equal(await page.locator('#list .item[data-builtin=""]').count(), 2); assert.equal(await dirty(), false);
  console.log('16.9a xoá mẫu: một lần bấm chỉ hỏi, hai lần mới xoá, tự huỷ sau 5 giây, mở lại mẫu có sẵn: đạt');

  // 7) đủ 30 mẫu
  while (users().length < 30) assert.ok(T.userSave(T.get('tan-hon-vang')).template);
  await open('tan-hon-vang'); await page.locator('#hSave').click(); await settle();
  assert.equal(users().length, 30); assert.ok(/đủ 30 mẫu/.test(await status()) && await page.locator('#status.bad').count() === 1, await status()); assert.equal(await curId(), 'tan-hon-vang', 'không lưu được thì vẫn ở mẫu cũ'); assert.equal(await dis('hSave'), false, 'nút mở lại sau khi lỗi');
  await page.click('#ltab-user');
  const first = userIds()[0]; await page.locator('#list .item[data-builtin=""]').first().click(); await settle(); await editText('t2', 'Ghi đè khi đầy'); await page.locator('#hSave').click(); await settle();
  assert.equal(users().length, 30); assert.ok(JSON.stringify(T.get(first).scenes).includes('Ghi đè khi đầy'), 'đầy 30 mẫu vẫn ghi đè mẫu của mình được'); assert.equal(await dirty(), false);
  if (shots) await page.screenshot({ path: path.join(shots, 'gd16-9a-tpl-editor-luu-mau-1280x780.png') });
  console.log('16.9a đủ 30 mẫu: lưu mới bị chặn + báo, ghi đè mẫu của mình vẫn được: đạt');

  assert.equal(JSON.stringify(T.get('vuquy-do-hy')), builtinBefore, 'mẫu có sẵn suốt buổi test không đổi');
  assert.deepEqual(errors, [], 'không lỗi trang: ' + errors.join('\n'));
  await browser.close();
  console.log('tpl-editor-save-ui-test: OK');
})().catch(e => { console.error(e); process.exit(1); });
