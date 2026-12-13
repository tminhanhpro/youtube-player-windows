'use strict';
// GĐ16.7c — cửa sổ soạn mẫu trong Chromium thật: phím mũi tên dời 1 px / Shift 10 px, nút + phím Lên/Xuống/trên cùng/dưới cùng,
// Nhân bản (Ctrl+D, giới hạn số lớp), Xoá (Delete/Backspace, chọn lớp kế, cảnh hết lớp), phím không tác dụng khi đang gõ chữ.
// Chỉ gọi 3 lệnh đọc (lưu là 16.9). Ảnh: TPLED_SHOT=1.
const path = require('path'), fs = require('fs'), assert = require('assert');
const { chromium } = require('playwright');
const { Templates } = require('../main/templates');

const mem = init => { const m = Object.assign({}, init); return { get: (k, d) => (m[k] === undefined ? d : m[k]), set: (k, v) => { m[k] = JSON.parse(JSON.stringify(v)); } }; };
const EVENT = { chuRe: 'Thành Đạt', coDau: 'Ngọc Quyên', gio: '10:30', ngay: '2026-12-20' };
const ALLOWED = ['tplList', 'tplGet', 'tplResolve', 'fontList'];   // U12.2c: ô chọn font chỉ đọc danh sách font nạp từ máy
const near = (a, b, tol, msg) => assert.ok(Math.abs(a - b) <= tol, msg + ' (được ' + a + ', mong ' + b + ')');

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
  const open = async () => { await page.goto('file://' + path.join(__dirname, '..', 'renderer', 'tpl-editor.html')); await page.waitForSelector('#layers .item'); await page.waitForTimeout(300); };
  await open();
  const wait = ms => page.waitForTimeout(ms);

  const layer = (id, sc) => page.evaluate(([i, s]) => { const l = S.draft.scenes[s || 0].layers.find(x => x.id === i); return l ? JSON.parse(JSON.stringify(l)) : null; }, [id, sc]);
  const order = sc => page.evaluate(s => S.draft.scenes[s || 0].layers.map(l => l.id), sc);              // thứ tự trong dữ liệu (cuối = trên cùng)
  const domOrder = () => page.evaluate(() => [...tp.stage.children[S.scene].children].map(n => n.dataset.id));  // thứ tự nút trên khung xem
  const listOrder = () => page.evaluate(() => [...document.querySelectorAll('#layers .item')].map(b => b.dataset.id));  // danh sách lớp (trên cùng ở đầu)
  const pick = async id => { await page.locator('#layers .item[data-id="' + id + '"]').click(); await wait(60); };
  const dirty = () => page.evaluate(() => S.dirty);
  const sel = () => page.evaluate(() => S.sel);
  const statusText = () => page.locator('#status').textContent();
  const dis = id => page.locator('#' + id).isDisabled();
  const press = async (k, n) => { for (let i = 0; i < (n || 1); i++) await page.keyboard.press(k); await wait(80); };
  const settle = () => wait(350);                      // đổi cấu trúc thì mẫu được vẽ lại (đợi font + bố cục)
  const sameOrder = (a, b, msg) => assert.deepEqual(a, b, msg + ': ' + JSON.stringify(a) + ' ≠ ' + JSON.stringify(b));

  // 0) chưa chọn lớp nào: bốn nút tắt, phím không làm gì
  for (const b of ['lUp', 'lDown', 'lDup', 'lDel']) assert.equal(await dis(b), true, 'chưa chọn lớp: nút ' + b + ' tắt');
  const base = await order(); const t2a = await layer('t2');
  await press('ArrowRight', 3); await press('Delete'); await press('Control+d'); await press(']');
  sameOrder(await order(), base, 'chưa chọn lớp: phím không đổi gì'); assert.equal(await dirty(), false); sameOrder(await layer('t2'), t2a, 'lớp không đổi');
  console.log('16.7c chưa chọn lớp: bốn nút tắt, phím không làm gì: đạt');

  // 1) mũi tên dời 1 px, Shift = 10 px (theo khung 1920×1080), từng hướng
  await pick('t2');
  const stage0 = await page.evaluate(() => { const r = document.getElementById('stage').getBoundingClientRect(); return r.width; });
  const nodeLeft = () => page.evaluate(() => { const n = [...tp.stage.children[S.scene].children].find(x => x.dataset.id === 't2'); return parseFloat(n.style.left); });
  const left0 = await nodeLeft();
  await press('ArrowRight'); let a = await layer('t2');
  near(a.x - t2a.x, 100 / 1920, 0.002, 'phải 1 px = 0,052%'); assert.equal(a.y, t2a.y, 'y đứng yên'); near((await nodeLeft()) - left0, 1, 0.01, 'nút trên khung xem dời đúng 1 px của khung 1920');
  assert.equal(await dirty(), true, 'có đổi -> báo đã sửa'); assert.ok(/đã sửa, chưa lưu/.test(await page.locator('#tname').textContent()));
  await press('ArrowLeft'); a = await layer('t2'); near(a.x, t2a.x, 0.002, 'trái 1 px đưa về chỗ cũ');
  await press('ArrowDown'); a = await layer('t2'); near(a.y - t2a.y, 100 / 1080, 0.002, 'xuống 1 px = 0,093%'); await press('ArrowUp'); a = await layer('t2'); near(a.y, t2a.y, 0.002, 'lên 1 px về chỗ cũ');
  await press('Shift+ArrowRight'); a = await layer('t2'); near(a.x - t2a.x, 1000 / 1920, 0.005, 'Shift+phải = 10 px'); await press('Shift+ArrowDown'); a = await layer('t2'); near(a.y - t2a.y, 1000 / 1080, 0.005, 'Shift+xuống = 10 px');
  await press('Shift+ArrowLeft'); await press('Shift+ArrowUp'); a = await layer('t2'); near(a.x, t2a.x, 0.01, 'Shift+trái về'); near(a.y, t2a.y, 0.01, 'Shift+lên về');
  await press('ArrowRight', 20); a = await layer('t2'); near(a.x - t2a.x, 20 * 100 / 1920, 0.01, 'giữ phím (20 lần) = 20 px');
  const bx = await page.evaluate(() => { const b = document.getElementById('sel').getBoundingClientRect(), n = [...tp.stage.children[S.scene].children].find(x => x.dataset.id === 't2').getBoundingClientRect(); return [b.x + b.width / 2, n.x + n.width / 2]; });
  near(bx[0], bx[1], 2.5, 'khung chọn đi theo lớp khi bấm mũi tên');
  assert.equal(await sel(), 't2', 'vẫn đang chọn lớp'); sameOrder(await order(), base, 'thứ tự lớp không đổi khi dời'); assert.equal((await layer('t3')).x, 50, 'lớp khác không bị đụng');
  console.log('16.7c mũi tên dời 1 px, Shift 10 px (đúng hướng, khung chọn theo, báo đã sửa): đạt');

  // 2) sát mép: không vượt, báo rõ
  await page.evaluate(() => { const l = S.draft.scenes[0].layers.find(x => x.id === 't2'); l.x = 100; });
  await press('ArrowRight'); assert.equal((await layer('t2')).x, 100, 'đã ở mép phải: đứng yên'); assert.ok(/sát mép/.test(await statusText()), 'báo sát mép: ' + await statusText());
  await press('ArrowLeft'); near((await layer('t2')).x, 100 - 100 / 1920, 0.002, 'quay vào được');
  console.log('16.7c sát mép khung: đứng yên + báo: đạt');

  // 3) Ctrl/Alt + mũi tên không dời (để dành cho việc khác), phím chữ không làm gì
  const before = await layer('t2'); await press('Control+ArrowRight'); await press('Alt+ArrowDown'); await press('a');
  sameOrder(await layer('t2'), before, 'Ctrl/Alt+mũi tên và phím chữ không dời lớp');
  console.log('16.7c Ctrl/Alt + mũi tên: không dời: đạt');

  // 4) thứ tự lớp: nút Lên / Xuống, phím ] [ , Ctrl+] / Ctrl+[
  await open(); const o0 = await order(); assert.equal(o0.indexOf('t2'), 6);
  await pick('t2'); assert.equal(await dis('lUp'), false); assert.equal(await dis('lDown'), false, 'lớp ở giữa: cả hai nút bấm được');
  await page.locator('#lUp').click(); await settle();
  let o = await order(); assert.equal(o.indexOf('t2'), 7, 'Lên: dịch một nấc về cuối mảng'); assert.equal(o.indexOf('t3'), 6, 'lớp kế bên đổi chỗ'); assert.equal(o.length, o0.length);
  sameOrder(await domOrder(), o, 'thứ tự nút trên khung xem = thứ tự dữ liệu (đã vẽ lại)'); sameOrder((await listOrder()).slice().reverse(), o, 'danh sách lớp = đảo thứ tự dữ liệu');
  assert.equal(await sel(), 't2', 'vẫn chọn lớp đang dời'); assert.equal(await dirty(), true); assert.ok(/Đã đưa lên một nấc/.test(await statusText()), 'báo: ' + await statusText());
  assert.equal(await page.locator('#layers .item[data-id="t2"]').getAttribute('aria-pressed'), 'true');
  assert.equal(await page.locator('#sel').isVisible(), true, 'khung chọn hiện lại sau khi vẽ lại');
  await page.locator('#lDown').click(); await settle(); o = await order(); assert.equal(o.indexOf('t2'), 6, 'Xuống: về chỗ cũ'); sameOrder(o, o0, 'Lên rồi Xuống = như cũ');
  await press(']'); await settle(); assert.equal((await order()).indexOf('t2'), 7, 'phím ] = lên'); await press('['); await settle(); assert.equal((await order()).indexOf('t2'), 6, 'phím [ = xuống');
  await press('Control+]'); await settle(); o = await order(); assert.equal(o[o.length - 1], 't2', 'Ctrl+] = lên trên cùng'); assert.equal(await dis('lUp'), true, 'ở trên cùng: nút Lên tắt'); assert.equal(await dis('lDown'), false);
  assert.equal((await listOrder())[0], 't2', 'đứng đầu danh sách lớp'); assert.equal(o.length, o0.length, 'không mất lớp');
  await press(']'); assert.ok(/nằm trên cùng/.test(await statusText()), 'bấm ] khi đã trên cùng: báo, không đổi'); assert.equal((await order()).slice(-1)[0], 't2');
  await press('Control+['); await settle(); o = await order(); assert.equal(o[0], 't2', 'Ctrl+[ = xuống dưới cùng'); assert.equal(await dis('lDown'), true, 'ở dưới cùng: nút Xuống tắt'); assert.equal(await dis('lUp'), false);
  await press('['); assert.ok(/nằm dưới cùng/.test(await statusText()));
  assert.equal(await page.locator('#stage').textContent().then(t => t.includes('LỄ VU QUY')), true, 'mẫu vẫn vẽ bình thường');
  console.log('16.7c thứ tự lớp: nút Lên/Xuống, phím ] [ Ctrl+] Ctrl+[, nút tắt ở đầu/cuối, khung xem + danh sách theo: đạt');

  // 5) thứ tự lớp thật sự đổi hình: hình đặc kéo lên trên chữ thì che chữ (thứ tự vẽ)
  await open(); await pick('t1'); await press('Control+['); await settle(); const dom1 = await domOrder(); assert.equal(dom1[0], 't1', 'chữ xuống dưới cùng -> vẽ đầu tiên');
  console.log('16.7c đổi thứ tự = đổi thứ tự vẽ trên khung xem: đạt');

  // 6) nhân bản: Ctrl+D và nút
  await open(); const n0 = (await order()).length; await pick('t3'); const t3 = await layer('t3');
  await press('Control+d'); await settle();
  o = await order(); assert.equal(o.length, n0 + 1, 'thêm đúng một lớp'); const ci = o.indexOf('t3') + 1, cid = o[ci]; assert.ok(/^[A-Za-z0-9_-]{1,20}$/.test(cid) && cid !== 't3', 'id mới hợp lệ: ' + cid);
  assert.equal(new Set(o).size, o.length, 'id không trùng'); const cp = await layer(cid); assert.equal(cp.text, t3.text, 'cùng chữ'); assert.equal(cp.font, t3.font); assert.equal(cp.color, t3.color); assert.equal(cp.size, t3.size);
  near(cp.x - t3.x, 1000 / 1920, 0.01, 'dời 10 px sang phải'); near(cp.y - t3.y, 1000 / 1080, 0.01, 'dời 10 px xuống'); sameOrder(await layer('t3'), t3, 'lớp gốc không đổi');
  assert.equal(await sel(), cid, 'bản sao được chọn'); sameOrder(await domOrder(), o, 'bản sao đã vẽ trên khung xem, ngay trên lớp gốc'); assert.equal(await page.locator('#layers .item').count(), n0 + 1, 'danh sách lớp thêm một dòng');
  assert.ok(/Đã nhân bản/.test(await statusText()), 'báo: ' + await statusText()); assert.equal(await dirty(), true); assert.equal(await page.locator('#sel').isVisible(), true);
  await press('ArrowDown', 3); near((await layer(cid)).y - cp.y, 3 * 100 / 1080, 0.01, 'bản sao dời được độc lập'); sameOrder(await layer('t3'), t3, 'lớp gốc vẫn không đổi');
  await page.locator('#lDup').click(); await settle(); assert.equal((await order()).length, n0 + 2, 'nút Nhân bản cũng được'); assert.equal(new Set(await order()).size, n0 + 2);
  console.log('16.7c nhân bản (Ctrl+D + nút): id mới, cùng nội dung, dời 10 px, được chọn, vẽ đúng chỗ: đạt');

  // 7) nhân bản hình + lớp xoay giữ nguyên thuộc tính
  await open(); await pick('d2'); const d2 = await layer('d2'); await page.locator('#lDup').click(); await settle();
  o = await order(); const did = o[o.indexOf('d2') + 1]; const dd = await layer(did); assert.equal(dd.shape, d2.shape); assert.equal(dd.stroke, d2.stroke); assert.equal(dd.w, d2.w); assert.equal(dd.h, d2.h); assert.equal(dd.type, 'shape');
  console.log('16.7c nhân bản hình: giữ hình dạng, màu, cỡ: đạt');

  // 8) đủ số lớp tối đa: không nhân bản nữa, báo rõ
  await open(); await pick('t3'); const cnt = await page.evaluate(() => S.draft.scenes.reduce((n, s) => n + s.layers.length, 0));
  await page.evaluate(c => { S.list.max.layers = c; }, cnt); const o8 = await order(); await press('Control+d'); await wait(150);
  sameOrder(await order(), o8, 'đủ giới hạn: không thêm lớp'); assert.ok(/đủ \d+ lớp/.test(await statusText()), 'báo lý do: ' + await statusText()); assert.equal(await page.locator('#status').getAttribute('class'), 'bad');
  await page.evaluate(c => { S.list.max.layers = c + 1; }, cnt); await press('Control+d'); await settle(); assert.equal((await order()).length, o8.length + 1, 'còn một chỗ: nhân bản được'); await press('Control+d'); await wait(150); assert.equal((await order()).length, o8.length + 1, 'rồi hết chỗ');
  console.log('16.7c giới hạn số lớp của mẫu (tính cả các cảnh): chặn + báo: đạt');

  // 9) xoá: Delete, chọn lớp kế, nút Xoá, Backspace
  await open(); const base9 = await order(); await pick('t6'); const idx = base9.indexOf('t6');
  await press('Delete'); await settle();
  o = await order(); assert.equal(o.length, base9.length - 1); assert.ok(!o.includes('t6'), 'lớp đã mất'); assert.equal(await sel(), base9[idx - 1], 'chọn lớp ngay dưới'); assert.ok(!(await domOrder()).includes('t6'), 'khung xem không còn lớp đó');
  assert.equal(await page.locator('#layers .item[data-id="t6"]').count(), 0, 'danh sách lớp không còn'); assert.equal(await dirty(), true); assert.ok(/Đã xoá lớp/.test(await statusText()), 'báo: ' + await statusText());
  assert.equal(await page.locator('#layers .item[aria-pressed=true]').getAttribute('data-id'), base9[idx - 1]); assert.equal(await page.locator('#sel').isVisible(), true, 'khung chọn nằm ở lớp kế');
  await page.locator('#lDel').click(); await settle(); assert.equal((await order()).length, base9.length - 2, 'nút Xoá cũng được');
  await press('Backspace'); await settle(); assert.equal((await order()).length, base9.length - 3, 'Backspace cũng xoá');
  console.log('16.7c xoá lớp (Delete, Backspace, nút Xoá): chọn lớp kế, khung xem + danh sách theo: đạt');

  // 10) xoá lớp dưới cùng / trên cùng, rồi xoá hết cảnh
  await open(); await pick('f1'); await press('Delete'); await settle(); o = await order(); assert.equal(o[0], 'f2'); assert.equal(await sel(), 'f2', 'xoá lớp dưới cùng: chọn lớp mới dưới cùng');
  await pick('t7'); await press('Delete'); await settle(); o = await order(); assert.equal(await sel(), o[o.length - 1], 'xoá lớp trên cùng: chọn lớp trên cùng mới');
  console.log('16.7c xoá lớp dưới cùng/trên cùng: chọn đúng lớp kế: đạt');

  await open(); await page.locator('.stab[data-scene="1"]').click(); await wait(150); const s2 = await order(1), s1 = await order(0); assert.ok(s2.length > 0);
  for (let i = 0; i < s2.length; i++) { await pick((await order(1))[0]); await press('Delete'); await settle(); }
  assert.deepEqual(await order(1), [], 'cảnh 2 hết lớp'); assert.equal(await sel(), null); sameOrder(await order(0), s1, 'cảnh 1 không bị đụng');
  assert.ok(/chưa có lớp nào/.test(await page.locator('#layers').textContent()), 'danh sách báo cảnh chưa có lớp'); for (const b of ['lUp', 'lDown', 'lDup', 'lDel']) assert.equal(await dis(b), true, 'hết lớp: nút ' + b + ' tắt');
  await press('Delete'); await press('ArrowRight'); assert.equal(await page.locator('#sel').isVisible(), false, 'hết lớp: phím không làm hỏng gì');
  await page.locator('.stab[data-scene="0"]').click(); await wait(200); assert.equal((await order(0)).length, s1.length, 'về cảnh 1 vẫn nguyên');
  console.log('16.7c xoá hết lớp của một cảnh (cảnh khác không đụng, nút tắt, không lỗi): đạt');

  // 11) đang gõ chữ thì các phím này thuộc về ô gõ, không dời/xoá lớp
  await open(); await pick('t3'); const t3b = await layer('t3'), n11 = (await order()).length; await page.focus('#hit'); await page.keyboard.press('Enter'); await wait(100);
  assert.equal(await page.locator('#tedit').isVisible(), true, 'đang sửa chữ');
  await page.keyboard.press('Control+A'); await page.keyboard.type('abc'); await press('ArrowLeft'); await press('Shift+ArrowLeft'); await press('Delete'); await press('Backspace'); await press('Control+d'); await press('[');
  assert.equal((await order()).length, n11, 'gõ chữ: không xoá/nhân bản lớp'); const mid = await layer('t3'); assert.equal(mid.x, t3b.x, 'gõ chữ: lớp không bị dời'); assert.equal(mid.y, t3b.y);
  assert.equal(await page.locator('#tedit').isVisible(), true, 'vẫn đang sửa'); const typed = await page.locator('#tedit').inputValue(); assert.ok(typed.length >= 1 && typed.length < 3, 'phím Delete/Backspace xoá chữ trong ô (còn ' + JSON.stringify(typed) + ')');
  await press('Escape'); await wait(80);
  console.log('16.7c đang sửa chữ: mũi tên/Delete/Backspace/Ctrl+D/[ chỉ tác dụng trong ô gõ: đạt');

  // 12) xem chữ đã điền: dời, đổi thứ tự, xoá vẫn chạy trên bản nháp (chữ gốc còn chỗ trống)
  await open(); await page.locator('#viewFilled').click(); await wait(300); await pick('t3'); await press('Shift+ArrowRight'); near((await layer('t3')).x - 50, 1000 / 1920, 0.01, 'dời được khi xem chữ đã điền');
  await press('Control+d'); await settle(); const o12 = await order(); const c12 = await layer(o12[o12.indexOf('t3') + 1]); assert.equal(c12.text, '{chuRe} & {coDau}', 'bản sao giữ chữ gốc (chỗ trống), không phải chữ đã điền');
  assert.ok((await page.locator('#stage').textContent()).includes('Thành Đạt & Ngọc Quyên'), 'khung xem vẫn hiện chữ đã điền');
  await press('Delete'); await settle(); assert.ok(!(await order()).includes(c12.id), 'xoá bản sao'); assert.ok((await page.locator('#stage').textContent()).includes('Thành Đạt & Ngọc Quyên'), 'vẫn xem đã điền');
  console.log('16.7c xem chữ đã điền: dời/nhân bản/xoá vẫn chạy trên bản nháp (chữ gốc nguyên): đạt');

  // 13) bản nháp sau mọi thao tác vẫn qua kiểm tra dữ liệu của main
  await open(); await pick('t3'); await press('Control+d'); await settle(); await press('Shift+ArrowRight', 3); await press('Control+]'); await settle(); await pick('d2'); await press('Delete'); await settle();
  { const { problems } = require('../main/templates'); const draft = await page.evaluate(() => JSON.parse(JSON.stringify(S.draft))); assert.deepEqual(problems(draft), [], 'bản nháp sau nhân bản/dời/đổi thứ tự/xoá vẫn hợp lệ'); }
  console.log('16.7c bản nháp sau các thao tác vẫn qua kiểm tra dữ liệu của main: đạt');

  // 14) chỉ gọi lệnh đọc, không lỗi trang
  assert.ok(calls.every(c => ALLOWED.includes(c)), 'chỉ gọi 3 lệnh đọc: ' + [...new Set(calls)].join(',')); assert.deepEqual(errors, [], 'không lỗi trang: ' + errors.join(' | '));
  console.log('16.7c chỉ gọi tplList / tplGet / tplResolve, không lỗi trang: đạt');

  if (shots) { await open(); await pick('t3'); await press('Control+d'); await settle(); await page.screenshot({ path: path.join(shots, '16.7c-bang-lop-1280x780.png') }); }
  await browser.close();
  console.log('tpl-editor-keys-ui-test: OK');
})().catch(e => { console.error(e); process.exit(1); });
