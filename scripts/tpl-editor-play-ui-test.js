'use strict';
// GĐ16.8c — cửa sổ soạn mẫu trong Chromium thật: "Phát thử" chạy cả chuỗi cảnh đúng thứ tự và thời gian, tự lặp, khoá sửa lúc phát,
// dừng bằng Esc / bấm khung / nút Dừng / bấm tab. Chạy nhanh bằng S.timeScale. Ảnh: TPLED_SHOT=1.
const path = require('path'), fs = require('fs'), assert = require('assert');
const { chromium } = require('playwright');
const { Templates } = require('../main/templates');

const mem = init => { const m = Object.assign({}, init); return { get: (k, d) => (m[k] === undefined ? d : m[k]), set: (k, v) => { m[k] = JSON.parse(JSON.stringify(v)); } }; };

(async () => {
  const browser = await chromium.launch(), errors = [];
  const shots = process.env.TPLED_SHOT ? path.join(__dirname, '..', 'docs', 'nghiem-thu') : null; if (shots) fs.mkdirSync(shots, { recursive: true });
  const T = new Templates(mem({ tplEvent: { chuRe: 'Thành Đạt', coDau: 'Ngọc Quyên', gio: '10:30', ngay: '2026-12-20' } }));
  const page = await browser.newPage({ viewport: { width: 1280, height: 780 } });
  page.on('pageerror', e => errors.push(String(e))); page.on('dialog', d => { errors.push('dialog: ' + d.message()); d.dismiss(); });
  await page.exposeFunction('__main', async (m, a) => { switch (m) { case 'tplList': return T.list(); case 'tplGet': return T.get(a[0]); case 'tplResolve': return T.resolveDraft(a[0]); default: throw new Error('lệnh không được phép: ' + m); } });
  await page.addInitScript(() => { window.ytp = { on: () => () => {}, send: () => {}, call: (m, a) => window.__main(m, a || []) }; });
  const open = async id => { await page.goto('file://' + path.join(__dirname, '..', 'renderer', 'tpl-editor.html')); await page.waitForSelector('#lbox .item'); await page.waitForTimeout(250); if (id) { await page.locator('#list .item[data-id="' + id + '"]').click(); await page.waitForTimeout(300); } };
  const wait = ms => page.waitForTimeout(ms);
  const cur = () => page.evaluate(() => S.scene), playing = () => page.evaluate(() => !!S.play);
  const dis = id => page.locator('#' + id).isDisabled(), status = () => page.locator('#status').textContent();
  const scenes = () => page.evaluate(() => JSON.stringify(S.draft.scenes));
  const tabs = () => page.locator('#scenes .stab').count();
  const onNow = () => page.evaluate(() => [...tp.stage.children].findIndex(n => n.classList.contains('on')));
  // ghi lại dãy cảnh theo thời gian (mỗi 5 ms) trong `ms`, trả [{i, t}] mỗi lần đổi cảnh
  const record = ms => page.evaluate(ms => new Promise(res => { const out = [], t0 = performance.now(); let last = -1; const id = setInterval(() => { if (S.scene !== last) { last = S.scene; out.push({ i: last, t: Math.round(performance.now() - t0) }); } if (performance.now() - t0 > ms) { clearInterval(id); res(out); } }, 5); }), ms);

  // 0) 1 cảnh: nút tắt
  await open('chao-mung-quy-khach'); assert.equal(await dis('sPlay'), true, 'mẫu 1 cảnh: không phát thử được');
  console.log('16.8c mẫu 1 cảnh: nút Phát thử tắt: đạt');

  // 1) chuỗi 3 cảnh 1,5 / 3 / 1,5 giây, tốc độ ×0.1 -> 150 / 300 / 150 ms
  await open('vuquy-do-hy'); await page.locator('#sAdd').click(); await wait(250);                // cảnh 2 mới (10 giây) -> đặt lại
  await page.locator('#sSec').fill('1,5'); await page.keyboard.press('Enter'); await wait(100);   // cảnh 2 = 1,5 giây
  await page.locator('.stab').nth(0).click(); await wait(80); await page.locator('#sSec').fill('3'); await page.keyboard.press('Enter'); await wait(100);   // cảnh 1 = 3 giây
  await page.locator('.stab').nth(2).click(); await wait(80); await page.locator('#sSec').fill('1,5'); await page.keyboard.press('Enter'); await wait(100); // cảnh 3 = 1,5 giây
  await page.locator('.stab').nth(0).click(); await wait(100);
  assert.deepEqual(await page.evaluate(() => S.draft.scenes.map(s => s.ms)), [3000, 1500, 1500]);
  const before = await scenes(), dirtyBefore = await page.evaluate(() => S.dirty);
  await page.evaluate(() => { S.timeScale = 0.2; });   // U22.1: ×0,2 để máy 1 nhân không trễ quá dung sai 90 ms
  assert.equal(await dis('sPlay'), false); await page.locator('#sPlay').click();
  assert.equal(await playing(), true); assert.equal(await page.locator('#sPlay').textContent(), '■ Dừng'); assert.equal(await page.locator('#sPlay').getAttribute('aria-pressed'), 'true'); assert.ok(await page.evaluate(() => document.body.classList.contains('playing')));
  assert.ok(/Đang phát thử · cảnh 1\/3/.test(await status()), await status());
  const seq = await record(2600);
  const order = seq.map(x => x.i); console.log('   dãy cảnh đã phát:', JSON.stringify(seq));
  assert.deepEqual(order.slice(0, 6), [0, 1, 2, 0, 1, 2], 'phát lần lượt 1 -> 2 -> 3 rồi tự lặp về 1');
  // thời gian giữa các lần đổi: 600 (cảnh 1) rồi 300 (cảnh 2) rồi 300 (cảnh 3) ± dung sai
  const gap = k => seq[k + 4].t - seq[k + 3].t;   // S11.8: đo ở vòng lặp thứ 2 (vòng đầu bị hụt vì bấm giờ sau khi đã bấm Phát thử)
  assert.ok(Math.abs(gap(0) - 600) < 90, 'cảnh 1 hiện ~600 ms (3 giây ×0,2): ' + gap(0)); assert.ok(Math.abs(gap(1) - 300) < 90, 'cảnh 2 ~300 ms: ' + gap(1)); assert.ok(Math.abs(gap(2) - 300) < 90, 'cảnh 3 ~300 ms: ' + gap(2));
  assert.ok(gap(0) > gap(1) + 60, 'cảnh 1 (3 giây) hiện lâu hơn cảnh 2 (1,5 giây)');
  // U22.1: đọc cảnh, khung xem, tab trong CÙNG một lần (đọc rời thì cảnh có thể đổi giữa hai lần đọc)
  const at = await page.evaluate(() => ({ cur: S.scene, on: [...tp.stage.children].findIndex(n => n.classList.contains('on')), tab: document.querySelector('#scenes .stab[aria-selected=true]').getAttribute('data-scene') }));
  assert.equal(at.on, at.cur, 'khung xem luôn đúng cảnh đang phát'); assert.equal(at.tab, String(at.cur), 'tab sáng theo cảnh đang phát');
  console.log('16.8c phát thử: đúng thứ tự, đúng thời gian từng cảnh, hết cảnh cuối tự lặp về cảnh đầu, tab + khung xem theo: đạt');

  // 2) lúc phát: khoá sửa
  for (const id of ['sAdd', 'sDup', 'sDel', 'sLeft', 'sRight']) assert.equal(await page.evaluate(i => getComputedStyle(document.getElementById(i).closest('.grp')).pointerEvents, id), 'none', id + ' bị khoá lúc phát');
  assert.equal(await page.evaluate(() => getComputedStyle(document.getElementById('list')).pointerEvents), 'none', 'danh sách mẫu bị khoá');
  for (const k of ['Delete', 'Control+d', 'Control+z', 'ArrowRight', 'Enter', ']']) await page.keyboard.press(k);
  await wait(60); assert.equal(await scenes(), before, 'phím sửa lúc phát không đổi bản nháp'); assert.equal(await tabs(), 3); assert.equal(await playing(), true, 'phím thường không làm dừng');
  await page.evaluate(() => { S.sel = null; document.getElementById('hit').dispatchEvent(new KeyboardEvent('keydown', { key: 'F2', bubbles: true })); }); assert.equal(await page.locator('#tedit').isHidden(), true, 'F2 lúc phát không mở ô sửa chữ');
  console.log('16.8c lúc phát: nút, danh sách mẫu, phím Delete / Ctrl+D / Ctrl+Z / mũi tên / Enter đều bị khoá, bản nháp không đổi: đạt');

  // 3) Esc dừng, ở nguyên cảnh hiện tại, cảnh không bị trôi tiếp
  await page.keyboard.press('Escape'); await wait(30);
  const stopAt = await cur(); assert.equal(await playing(), false); assert.equal(await page.locator('#sPlay').textContent(), '▶ Phát thử'); assert.ok(!(await page.evaluate(() => document.body.classList.contains('playing'))));
  assert.ok(/Đã dừng phát thử ở cảnh \d\/3/.test(await status()), await status()); await wait(900); assert.equal(await cur(), stopAt, 'dừng rồi thì không đổi cảnh nữa'); assert.equal(await onNow(), stopAt);
  assert.equal(await scenes(), before, 'phát thử không làm đổi bản nháp'); assert.equal(await page.evaluate(() => S.dirty), dirtyBefore, 'phát thử không đổi nhãn "đã sửa"');
  assert.equal(await page.evaluate(() => getComputedStyle(document.getElementById('sAdd').closest('.grp')).pointerEvents), 'auto', 'hết khoá');
  console.log('16.8c Esc dừng đúng chỗ, không trôi tiếp, không đổi nhãn đã sửa, nút mở khoá lại: đạt');

  // 4) bấm vào khung = dừng; bấm lại nút = phát lại từ cảnh đang xem; bấm tab = dừng + nhảy
  await page.locator('#sPlay').click(); assert.equal(await playing(), true); await page.locator('#hit').click({ position: { x: 40, y: 40 } }); await wait(30); assert.equal(await playing(), false, 'bấm vào khung để dừng'); assert.equal(await page.evaluate(() => S.sel), null, 'bấm khung để dừng không chọn lớp');
  await page.locator('.stab').nth(1).click(); await wait(80); await page.locator('#sPlay').click(); await wait(30); assert.equal(await cur(), 1, 'phát từ cảnh đang xem'); await page.locator('.stab').nth(2).click(); await wait(60);
  assert.equal(await playing(), false, 'bấm tab = dừng'); assert.equal(await cur(), 2, 'và nhảy tới cảnh đó'); assert.equal(await page.locator('#sPlay').getAttribute('aria-pressed'), 'false');
  await page.locator('#sPlay').click(); await wait(30); await page.locator('#sPlay').click(); await wait(30); assert.equal(await playing(), false, 'bấm nút Dừng');
  console.log('16.8c dừng bằng bấm khung / bấm tab / nút Dừng; phát lại từ cảnh đang xem: đạt');

  // 5) sau khi phát vẫn sửa bình thường, hoàn tác đúng
  await page.locator('#sAdd').click(); await wait(250); assert.equal(await tabs(), 4); await page.keyboard.press('Control+z'); await wait(250); assert.equal(await tabs(), 3); assert.equal(await scenes(), before);
  // đổi mẫu lúc đang phát: dừng hẳn, không còn bộ hẹn giờ chạy ngầm
  await page.locator('#sPlay').click(); assert.equal(await playing(), true); await page.locator('#list .item[data-id="tan-hon-vang"]').evaluate(b => { b.click(); b.click(); }); await wait(250); assert.equal(await playing(), false, 'mở mẫu khác thì dừng phát'); assert.equal(await page.evaluate(() => S.id), 'tan-hon-vang');
  const c0 = await cur(); await wait(500); assert.equal(await cur(), c0, 'không còn bộ hẹn giờ chạy ngầm');
  if (shots) { await page.locator('#sPlay').click(); await wait(80); await page.screenshot({ path: path.join(shots, 'gd16-8c-tpl-editor-phat-thu-1280x780.png') }); await page.keyboard.press('Escape'); }
  console.log('16.8c sửa + hoàn tác sau khi phát, đổi mẫu lúc phát: đạt');

  // 6) mẫu mặc định thời gian thật (timeScale 1): cảnh đầu giữ đúng 10 giây — kiểm nhanh bằng mốc 1 giây vẫn ở cảnh đầu
  await open('vuquy-do-hy'); await page.locator('#sPlay').click(); await wait(1200); assert.equal(await cur(), 0, 'thời gian thật: sau 1,2 giây vẫn ở cảnh 1 (10 giây)'); assert.ok(/còn (8|9|10) giây/.test(await status()), await status()); await page.keyboard.press('Escape');
  console.log('16.8c thời gian thật (không tăng tốc): đúng: đạt');

  assert.deepEqual(errors, [], 'không lỗi trang: ' + errors.join('\n'));
  await browser.close();
  console.log('tpl-editor-play-ui-test: OK');
})().catch(e => { console.error(e); process.exit(1); });
