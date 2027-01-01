'use strict';
// GĐ16.7d — cửa sổ soạn mẫu trong Chromium thật: Hoàn tác / Làm lại (nút + Ctrl+Z, Ctrl+Y, Ctrl+Shift+Z) cho kéo dời, đổi cỡ, sửa chữ,
// mũi tên (gộp phím lặp), đổi thứ tự, nhân bản, xoá; hoàn tác hết về bản gốc thì hết nhãn "đã sửa"; tối đa 50 bước; đổi mẫu thì xoá lịch sử.
// Chỉ gọi 3 lệnh đọc. Ảnh: TPLED_SHOT=1.
const path = require('path'), fs = require('fs'), assert = require('assert');
const { chromium } = require('playwright');
const { Templates } = require('../main/templates');

const mem = init => { const m = Object.assign({}, init); return { get: (k, d) => (m[k] === undefined ? d : m[k]), set: (k, v) => { m[k] = JSON.parse(JSON.stringify(v)); } }; };
const EVENT = { chuRe: 'Thành Đạt', coDau: 'Ngọc Quyên', gio: '10:30', ngay: '2026-12-20' };
const ALLOWED = ['tplEventGet', 'tplList', 'tplGet', 'tplResolve', 'fontList'];   // U12.2c: ô chọn font chỉ đọc danh sách font nạp từ máy

(async () => {
  const browser = await chromium.launch(), errors = [], calls = [];
  const shots = process.env.TPLED_SHOT ? path.join(__dirname, '..', 'docs', 'nghiem-thu') : null; if (shots) fs.mkdirSync(shots, { recursive: true });
  const T = new Templates(mem({ tplEvent: EVENT }));
  const page = await browser.newPage({ viewport: { width: 1280, height: 780 } });
  page.on('pageerror', e => errors.push(String(e))); page.on('dialog', d => { errors.push('dialog: ' + d.message()); d.dismiss(); });
  await page.exposeFunction('__main', async (m, a) => {
    calls.push(m);
    switch (m) { case 'tplList': return T.list(); case 'tplGet': return T.get(a[0]); case 'tplResolve': return T.resolveDraft(a[0]); default: throw new Error('lệnh không được phép: ' + m); }
  });
  await page.addInitScript(() => { window.ytp = { on: () => () => {}, send: () => {}, call: (m, a) => window.__main(m, a || []) }; });
  const open = async () => { await page.goto('file://' + path.join(__dirname, '..', 'renderer', 'tpl-editor.html')); await page.waitForSelector('#lbox .item'); await page.waitForTimeout(300); };
  await open();
  const wait = ms => page.waitForTimeout(ms);

  const scenes = () => page.evaluate(() => JSON.stringify(S.draft.scenes));
  const layer = (id, sc) => page.evaluate(([i, s]) => { const l = S.draft.scenes[s || 0].layers.find(x => x.id === i); return l ? JSON.parse(JSON.stringify(l)) : null; }, [id, sc]);
  const order = sc => page.evaluate(s => S.draft.scenes[s || 0].layers.map(l => l.id), sc);
  const domOrder = () => page.evaluate(() => [...tp.stage.children[S.scene].children].map(n => n.dataset.id));
  const pick = async id => { await page.locator('#lbox .item[data-id="' + id + '"]').click(); await wait(60); };
  const dirty = () => page.evaluate(() => S.dirty);
  const sel = () => page.evaluate(() => S.sel);
  const tname = () => page.locator('#tname').textContent();
  const statusText = () => page.locator('#status').textContent();
  const dis = id => page.locator('#' + id).isDisabled();
  const press = async (k, n) => { for (let i = 0; i < (n || 1); i++) await page.keyboard.press(k); await wait(80); };
  const settle = () => wait(380);
  const rectOf = sel => page.evaluate(s => { const r = document.querySelector(s).getBoundingClientRect(); return { cx: r.x + r.width / 2, cy: r.y + r.height / 2, w: r.width, h: r.height, x: r.x, y: r.y, r: r.right, b: r.bottom }; }, sel);
  const nodeSel = id => '#stage .tp-scene:nth-child(1) [data-id="' + id + '"]';
  const dragBy = async (x, y, dx, dy) => { await page.mouse.move(x, y); await page.mouse.down(); await page.mouse.move(x + dx / 2, y + dy / 2, { steps: 3 }); await page.mouse.move(x + dx, y + dy, { steps: 4 }); await page.mouse.up(); await wait(150); };
  const sizes = () => page.evaluate(() => S.hist.sizes());

  // 0) mới mở: hai nút tắt, phím không làm gì, báo rõ
  const orig = await scenes();
  assert.equal(await dis('hUndo'), true); assert.equal(await dis('hRedo'), true);
  await press('Control+z'); assert.ok(/Không còn gì để hoàn tác/.test(await statusText()), 'báo: ' + await statusText()); await press('Control+y'); assert.ok(/Không còn gì để làm lại/.test(await statusText()));
  assert.equal(await scenes(), orig); assert.equal(await dirty(), false);
  console.log('16.7d mới mở: hai nút tắt, Ctrl+Z / Ctrl+Y không làm gì và báo: đạt');

  // 1) kéo dời: hoàn tác về chỗ cũ, làm lại đi tới chỗ mới; khung chọn + nút trên khung xem theo
  await pick('t2'); const t2a = await layer('t2'), st = await rectOf('#stage'), n = await rectOf(nodeSel('t2'));
  await dragBy(n.cx, n.cy, st.w * 0.1, st.h * 0.05); const t2b = await layer('t2'); assert.ok(t2b.x > t2a.x + 9);
  assert.equal(await dis('hUndo'), false, 'có sửa: nút Hoàn tác bấm được'); assert.equal(await dis('hRedo'), true); assert.equal(await dirty(), true);
  await press('Control+z'); await settle(); assert.deepEqual(await layer('t2'), t2a, 'hoàn tác kéo dời: về đúng chỗ cũ'); assert.equal(await dirty(), false, 'về đúng bản gốc: hết nhãn đã sửa'); assert.ok(!/đã sửa/.test(await tname()));
  assert.ok(/Đã hoàn tác: dời lớp/.test(await statusText()), 'báo: ' + await statusText()); assert.equal(await dis('hUndo'), true); assert.equal(await dis('hRedo'), false);
  const nb = await rectOf(nodeSel('t2')); assert.ok(Math.abs(nb.cx - n.cx) < 2, 'nút trên khung xem đã về chỗ cũ'); assert.equal(await sel(), 't2'); const sb = await rectOf('#sel'); assert.ok(Math.abs(sb.cx - nb.cx) < 3, 'khung chọn theo');
  await press('Control+y'); await settle(); assert.deepEqual(await layer('t2'), t2b, 'làm lại: về chỗ mới'); assert.equal(await dirty(), true); assert.ok(/Đã làm lại: dời lớp/.test(await statusText()));
  await press('Control+z'); await settle(); await press('Control+Shift+z'); await settle(); assert.deepEqual(await layer('t2'), t2b, 'Ctrl+Shift+Z cũng là làm lại');
  console.log('16.7d kéo dời: hoàn tác / làm lại (Ctrl+Z, Ctrl+Y, Ctrl+Shift+Z), khung xem + khung chọn theo, hết "đã sửa" khi về bản gốc: đạt');

  // 2) đổi cỡ bằng chấm
  await open(); await pick('f2'); const d2a = await layer('f2'), sr = await rectOf('#sel'), s2 = await rectOf('#stage');
  const h = await rectOf('#sel b[data-h=se]'); await dragBy(h.cx, h.cy, s2.w * 0.04, s2.h * 0.04); const d2b = await layer('f2'); assert.ok(d2b.w !== d2a.w, 'đã đổi cỡ');
  await page.locator('#hUndo').click(); await settle(); assert.deepEqual(await layer('f2'), d2a, 'hoàn tác đổi cỡ'); assert.ok(/Đã hoàn tác: đổi cỡ lớp/.test(await statusText()));
  await page.locator('#hRedo').click(); await settle(); assert.deepEqual(await layer('f2'), d2b, 'làm lại đổi cỡ (bằng nút)');
  console.log('16.7d đổi cỡ bằng chấm + dùng nút Hoàn tác / Làm lại: đạt');

  // 3) sửa chữ
  await open(); await pick('t3'); const t3a = await layer('t3'); await page.focus('#hit'); await press('Enter'); await page.keyboard.press('Control+A'); await page.keyboard.type('Thành Luân & Mai Trinh'); await page.keyboard.press('Control+Enter'); await settle();
  assert.equal((await layer('t3')).text, 'Thành Luân & Mai Trinh'); assert.ok((await page.locator('#stage').textContent()).includes('Thành Luân & Mai Trinh'));
  await press('Control+z'); await settle(); assert.equal((await layer('t3')).text, t3a.text, 'hoàn tác sửa chữ'); assert.ok(!(await page.locator('#stage').textContent()).includes('Thành Luân'), 'khung xem vẽ lại chữ cũ'); assert.ok(/#t3|\{chuRe\}/.test(await page.locator('#lbox').textContent()), 'danh sách lớp lại hiện chữ cũ');
  await press('Control+y'); await settle(); assert.equal((await layer('t3')).text, 'Thành Luân & Mai Trinh'); assert.equal(await dirty(), true);
  // sửa chữ nhưng không đổi gì -> không thành một bước
  await open(); await pick('t3'); await page.focus('#hit'); await press('Enter'); await page.keyboard.press('Control+Enter'); await wait(150); assert.equal((await sizes()).undo, 0, 'sửa mà chữ y nguyên: không tạo bước');
  console.log('16.7d sửa chữ: hoàn tác / làm lại; chữ không đổi thì không tạo bước: đạt');

  // 4) mũi tên: giữ phím nhiều lần = một bước; ngắt quãng = bước khác
  await open(); await pick('t2'); const m0 = await layer('t2');
  await press('ArrowRight', 12); await press('Shift+ArrowDown', 3); assert.equal((await sizes()).undo, 1, '15 lần bấm liền nhau gộp thành 1 bước'); const m1 = await layer('t2'); assert.ok(m1.x > m0.x && m1.y > m0.y);
  await press('Control+z'); await settle(); assert.deepEqual(await layer('t2'), m0, 'một lần hoàn tác về trước cả chuỗi phím'); assert.equal(await dirty(), false);
  await press('Control+y'); await settle(); assert.deepEqual(await layer('t2'), m1);
  await wait(900); await press('ArrowRight'); assert.equal((await sizes()).undo, 2, 'cách quá 0,8 giây: bước mới'); await press('Control+z'); await settle(); assert.deepEqual(await layer('t2'), m1, 'chỉ hoàn tác lần bấm sau');
  await press('ArrowLeft'); await press('Control+z'); await settle(); assert.deepEqual(await layer('t2'), m1, 'hoàn tác xong bấm mũi tên: bước mới, không gộp vào bước cũ');
  console.log('16.7d mũi tên: bấm liền gộp 1 bước, ngắt quãng thì tách bước: đạt');

  // 5) đổi thứ tự / nhân bản / xoá, hoàn tác từng bước rồi làm lại
  await open(); const o0 = await order(); await pick('t2');
  await press('Control+]'); await settle(); const o1 = await order(); assert.notDeepEqual(o1, o0);
  await press('Control+d'); await settle(); const o2 = await order(); assert.equal(o2.length, o0.length + 1); const dupId = await sel();
  await press('Delete'); await settle(); const o3 = await order(); assert.equal(o3.length, o0.length); assert.ok(!o3.includes(dupId));
  assert.equal((await sizes()).undo, 3);
  await press('Control+z'); await settle(); assert.deepEqual(await order(), o2, 'hoàn tác xoá: lớp về lại đúng chỗ'); assert.equal(await sel(), dupId, 'và được chọn lại'); assert.deepEqual(await domOrder(), o2, 'khung xem vẽ lại đủ'); assert.ok(/Đã hoàn tác: xoá lớp/.test(await statusText()));
  assert.equal(await page.locator('#sel').isVisible(), true);
  await press('Control+z'); await settle(); assert.deepEqual(await order(), o1, 'hoàn tác nhân bản'); assert.equal(await page.locator('#lbox .item').count(), o1.length);
  await press('Control+z'); await settle(); assert.deepEqual(await order(), o0, 'hoàn tác đổi thứ tự'); assert.equal(await scenes(), orig, 'về đúng bản gốc từng chữ'); assert.equal(await dirty(), false); assert.equal(await dis('hUndo'), true);
  await press('Control+y', 3); await settle(); assert.deepEqual(await order(), o3, 'làm lại cả ba bước'); assert.equal(await dis('hRedo'), true); assert.equal(await dirty(), true);
  console.log('16.7d đổi thứ tự → nhân bản → xoá: hoàn tác từng bước về đúng bản gốc, làm lại đủ ba: đạt');

  // 6) sửa mới sau khi hoàn tác thì mất "làm lại"
  await press('Control+z'); await settle(); assert.equal(await dis('hRedo'), false); await press('ArrowDown'); assert.equal(await dis('hRedo'), true, 'sửa mới: xoá hàng làm lại'); const sz = await sizes(); assert.equal(sz.redo, 0);
  await press('Control+y'); assert.ok(/Không còn gì để làm lại/.test(await statusText()));
  console.log('16.7d sửa mới sau khi hoàn tác: hết "làm lại": đạt');

  // 7) hoàn tác ở cảnh khác: tự chuyển về cảnh đã sửa
  await open(); await page.locator('.stab[data-scene="1"]').click(); await wait(200); const sc2 = await order(1); await pick(sc2[0]); await press('Delete'); await settle(); assert.equal((await order(1)).length, sc2.length - 1);
  await page.locator('.stab[data-scene="0"]').click(); await wait(200); assert.equal(await page.evaluate(() => S.scene), 0);
  await press('Control+z'); await settle(); assert.equal(await page.evaluate(() => S.scene), 1, 'hoàn tác: nhảy về cảnh 2 nơi đã xoá'); assert.deepEqual(await order(1), sc2); assert.equal(await page.locator('.stab[aria-selected=true]').getAttribute('data-scene'), '1');
  assert.equal(await sel(), sc2[0], 'chọn lại lớp đã xoá');
  console.log('16.7d hoàn tác ở cảnh khác: tự về đúng cảnh + chọn lại lớp: đạt');

  // 8) đang gõ chữ: Ctrl+Z là của ô gõ, không hoàn tác bản nháp
  await open(); await pick('t3'); await press('ArrowRight'); const before = await scenes(); await page.focus('#hit'); await press('Enter'); await page.keyboard.type('xyz'); await press('Control+z');
  assert.equal(await scenes(), before, 'đang gõ: Ctrl+Z không đụng bản nháp'); assert.equal(await page.locator('#tedit').isVisible(), true); await press('Escape'); await wait(80);
  // bấm nút Hoàn tác lúc đang sửa chữ: bấm ra ngoài = ghi chữ (một bước), rồi hoàn tác chính bước đó
  await pick('t3'); await page.focus('#hit'); await press('Enter'); await page.keyboard.type('abc'); await page.locator('#hUndo').click(); await settle(); assert.equal(await page.locator('#tedit').isVisible(), false, 'hộp sửa chữ đóng'); assert.equal((await layer('t3')).text, '{chuRe} & {coDau}', 'chữ dở không còn trong bản nháp (bấm ra ngoài thì ghi chữ, hoàn tác lấy lại ngay)'); assert.equal(await dirty(), true, 'bước dời bằng phím trước đó vẫn còn'); assert.equal((await sizes()).undo, 1);
  console.log('16.7d đang gõ chữ: Ctrl+Z thuộc ô gõ; bấm nút Hoàn tác lúc đang gõ thì lấy lại chữ cũ, giữ nguyên các bước trước: đạt');

  // 9) xem chữ đã điền: hoàn tác vẫn chạy trên bản nháp (chữ gốc), khung xem vẫn là chữ đã điền
  await open(); await page.locator('#viewFilled').click(); await wait(300); await pick('t3'); await press('Shift+ArrowRight'); const f1 = await layer('t3'); await press('Control+z'); await settle();
  assert.ok((await layer('t3')).x < f1.x, 'hoàn tác khi xem đã điền'); assert.ok((await page.locator('#stage').textContent()).includes('Thành Đạt & Ngọc Quyên'), 'vẫn hiện chữ đã điền'); assert.equal((await layer('t3')).text, '{chuRe} & {coDau}');
  console.log('16.7d xem chữ đã điền: hoàn tác chạy trên bản nháp, khung xem vẫn chữ đã điền: đạt');

  // 10) tối đa 50 bước (lịch sử thật của cửa sổ)
  await open(); await pick('t2'); const x0 = (await layer('t2')).x;
  await page.evaluate(() => { const l = S.draft.scenes[0].layers.find(q => q.id === 't2'); for (let i = 0; i < 55; i++) { rec('bước ' + i); l.x = Math.round((l.x + 0.5) * 100) / 100; } markDirty(); });
  assert.equal((await sizes()).undo, 50, 'chỉ giữ 50 bước'); await page.evaluate(() => redraw()); await settle();
  for (let i = 0; i < 52; i++) { await page.keyboard.press('Control+z'); await wait(30); } await settle();
  const xe = (await layer('t2')).x; assert.ok(Math.abs(xe - (x0 + 2.5)) < 0.02, 'hoàn tác hết 50 bước chỉ lùi được 50/55 lần dời (còn lại +2,5): x=' + xe + ' gốc=' + x0); assert.equal(await dis('hUndo'), true); assert.equal(await dirty(), true, 'chưa về bản gốc: vẫn báo đã sửa');
  console.log('16.7d giới hạn 50 bước: bước thứ 51 trở đi bị bỏ, hoàn tác dừng đúng chỗ: đạt');

  // 11) đổi mẫu: xoá lịch sử (không hoàn tác sang mẫu khác)
  await open(); await pick('t2'); await press('ArrowRight'); assert.equal(await dis('hUndo'), false);
  await page.locator('#list .item[data-builtin="1"]').nth(1).click(); await wait(100); await page.locator('#list .item[data-builtin="1"]').nth(1).click(); await settle();
  assert.equal(await dirty(), false); assert.equal(await dis('hUndo'), true, 'mẫu mới: hết lịch sử'); assert.equal(await dis('hRedo'), true); await press('Control+z'); assert.ok(/Không còn gì/.test(await statusText()));
  console.log('16.7d đổi mẫu: xoá sạch lịch sử, hai nút tắt: đạt');

  // 12) mẹo trên nút + bản nháp cuối vẫn hợp lệ + chỉ lệnh đọc
  await open(); await pick('t3'); await press('ArrowRight'); assert.ok(/Hoàn tác: dời lớp bằng phím/.test(await page.locator('#hUndo').getAttribute('title')), 'mẹo nút nói bước sắp hoàn tác'); await press('Control+z'); await settle(); assert.ok(/Làm lại: dời lớp bằng phím/.test(await page.locator('#hRedo').getAttribute('title')));
  await pick('t3'); await press('Control+d'); await settle(); await press('Control+z'); await settle(); await press('Control+y'); await settle(); await press('Shift+ArrowRight', 2);
  { const { problems } = require('../main/templates'); assert.deepEqual(problems(await page.evaluate(() => JSON.parse(JSON.stringify(S.draft)))), [], 'bản nháp sau hoàn tác/làm lại vẫn hợp lệ'); }
  assert.ok(calls.every(c => ALLOWED.includes(c)), 'chỉ lệnh đọc: ' + [...new Set(calls)].join(',')); assert.deepEqual(errors, [], 'không lỗi trang: ' + errors.join(' | '));
  console.log('16.7d mẹo trên nút, bản nháp vẫn hợp lệ, chỉ gọi 3 lệnh đọc, không lỗi trang: đạt');

  if (shots) { await open(); await pick('t3'); await press('Control+d'); await settle(); await press('Control+d'); await settle(); await press('Control+z'); await settle(); await page.screenshot({ path: path.join(shots, '16.7d-hoan-tac-1280x780.png') }); }
  await browser.close();
  console.log('tpl-editor-undo-ui-test: OK');
})().catch(e => { console.error(e); process.exit(1); });
