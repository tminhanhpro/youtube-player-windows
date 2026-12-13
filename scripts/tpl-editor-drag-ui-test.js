'use strict';
// GĐ16.7b — cửa sổ soạn mẫu trong Chromium thật: kéo dời (dính đường giữa, Alt tắt dính, Esc huỷ, kẹp trong khung), kéo chấm đổi cỡ
// (hình, chữ, lớp xoay không có chấm), nhấp đúp / Enter sửa chữ (Ctrl+Enter, Esc, bấm ra ngoài, chữ trống, đang xem chữ đã điền),
// báo "đã sửa" + hỏi lại khi đổi mẫu lúc đang sửa dở. Chỉ gọi 3 lệnh đọc. Ảnh: TPLED_SHOT=1.
const path = require('path'), fs = require('fs'), assert = require('assert');
const { chromium } = require('playwright');
const { Templates } = require('../main/templates');

const mem = init => { const m = Object.assign({}, init); return { get: (k, d) => (m[k] === undefined ? d : m[k]), set: (k, v) => { m[k] = JSON.parse(JSON.stringify(v)); } }; };
const EVENT = { chuRe: 'Thành Đạt', coDau: 'Ngọc Quyên', gio: '10:30', ngay: '2026-12-20' };
const ALLOWED = ['tplList', 'tplGet', 'tplResolve', 'fontList'];   // U12.2c: ô chọn font đọc danh sách font nạp từ máy (chỉ đọc)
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
  await page.goto('file://' + path.join(__dirname, '..', 'renderer', 'tpl-editor.html'));
  await page.waitForSelector('#layers .item'); await page.waitForTimeout(300);
  const wait = ms => page.waitForTimeout(ms);

  const rectOf = sel => page.evaluate(s => { const r = document.querySelector(s).getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height, cx: r.x + r.width / 2, cy: r.y + r.height / 2, r: r.right, b: r.bottom }; }, sel);
  const nodeSel = id => '#stage .tp-scene:nth-child(1) [data-id="' + id + '"]';
  const layer = (id, sc) => page.evaluate(([i, s]) => { const l = S.draft.scenes[s || 0].layers.find(x => x.id === i); return l ? JSON.parse(JSON.stringify(l)) : null; }, [id, sc]);
  const pick = async id => { await page.locator('#layers .item[data-id="' + id + '"]').click(); await wait(60); };
  const stageBox = () => rectOf('#stage');
  const dirty = () => page.evaluate(() => S.dirty);
  const tname = () => page.locator('#tname').textContent();
  const statusText = () => page.locator('#status').textContent();
  const dragBy = async (fromX, fromY, dx, dy, steps) => { await page.mouse.move(fromX, fromY); await page.mouse.down(); await page.mouse.move(fromX + dx / 2, fromY + dy / 2, { steps: 3 }); await page.mouse.move(fromX + dx, fromY + dy, { steps: steps || 4 }); await page.mouse.up(); await wait(120); };

  // 1) dời lớp chữ bằng chuột: x,y trong bản nháp đổi đúng quãng (theo % khung), khung chọn + danh sách lớp theo, báo "đã sửa"
  const st = await stageBox(), t3 = await layer('t3'), t2 = await layer('t2'), t2n = await rectOf(nodeSel('t2'));
  assert.equal(await dirty(), false, 'mới mở: chưa sửa'); assert.ok(!/đã sửa/.test(await tname()), 'mới mở: tên mẫu không có nhãn đã sửa');
  const dx = st.w * 0.10, dy = st.h * 0.05;
  await dragBy(t2n.cx, t2n.cy, dx, dy);
  const t2b = await layer('t2');
  near(t2b.x, t2.x + 10, 0.35, 'x đổi +10%'); near(t2b.y, t2.y + 5, 0.35, 'y đổi +5%');
  assert.equal(await dirty(), true, 'đã sửa'); assert.ok(/đã sửa, chưa lưu/.test(await tname()), 'tên mẫu có nhãn "đã sửa, chưa lưu"');
  const t2c = await rectOf(nodeSel('t2')), sel = await rectOf('#sel');
  near(t2c.cx - t2n.cx, dx, 3, 'chữ trên khung xem dời đúng quãng kéo'); near(sel.cx, t2c.cx, 2.5, 'khung chọn đi theo lớp'); near(sel.cy, t2c.cy, 2.5, '(tâm y)');
  assert.equal(await page.locator('#layers .item[data-id="t2"]').getAttribute('aria-pressed'), 'true', 'lớp vẫn đang chọn sau khi kéo');
  assert.equal(await layer('t3').then(l => l.x), t3.x, 'lớp khác không bị đụng');
  console.log('16.7b kéo dời bằng chuột (đúng quãng, khung chọn theo, báo đã sửa): đạt');

  // 2) bấm không kéo (hoặc kéo dưới 3px) thì không đổi gì
  await page.reload(); await page.waitForSelector('#layers .item'); await wait(300);
  const q = await rectOf(nodeSel('t2')); await page.mouse.click(q.cx, q.cy); await wait(60);
  assert.equal(await dirty(), false, 'bấm thường: không đổi'); await dragBy(q.cx, q.cy, 2, 1, 2);
  assert.equal(await dirty(), false, 'kéo 2px: coi như bấm'); const t2d = await layer('t2'); assert.equal(t2d.x, 50); assert.equal(t2d.y, 31);
  console.log('16.7b bấm hoặc kéo dưới 3px: không đổi dữ liệu: đạt');

  // 3) dính đường giữa: lúc đang kéo hiện đường hồng, thả ra thì x đúng 50 và đường tắt; Alt = không dính
  const st3 = await stageBox(), u = await rectOf(nodeSel('t2'));      // t2: x=50 nên đẩy ra rồi kéo về gần 50 (lệch 0,4%)
  await dragBy(u.cx, u.cy, st3.w * 0.20, 0);                       // t2.x = 70
  { const xx = (await layer('t2')).x; assert.ok(Math.abs(xx - 70) < 0.4, 'x sau khi kéo +20% = ' + xx + ', dirty=' + await dirty() + ', st3.w=' + st3.w); }
  const u2 = await rectOf(nodeSel('t2'));
  await page.mouse.move(u2.cx, u2.cy); await page.mouse.down(); await page.mouse.move(u2.cx - st3.w * 0.2 + st3.w * 0.004, u2.cy, { steps: 6 }); await wait(50);
  assert.equal(await page.locator('#gv').isVisible(), true, 'lại gần đường giữa: hiện đường dính');
  await page.mouse.up(); await wait(100);
  assert.equal((await layer('t2')).x, 50, 'thả ra: x dính đúng 50'); assert.equal(await page.locator('#gv').isVisible(), false, 'thả ra: đường dính tắt');
  const u3 = await rectOf(nodeSel('t2'));
  await page.keyboard.down('Alt'); await dragBy(u3.cx, u3.cy, st3.w * 0.004, 0); await page.keyboard.up('Alt');
  const xa = (await layer('t2')).x; assert.ok(xa !== 50 && Math.abs(xa - 50) < 1, 'giữ Alt: không dính (x = ' + xa + ')');
  console.log('16.7b dính đường giữa + Alt tắt dính: đạt');

  // 4) kẹp trong khung: kéo ra rất xa thì tâm dừng ở mép khung
  const u4 = await rectOf(nodeSel('t2')), st4 = await stageBox();
  await page.mouse.move(u4.cx, u4.cy); await page.mouse.down(); await page.mouse.move(st4.r + 300, st4.y - 200, { steps: 6 }); await page.mouse.up(); await wait(100);
  const kc = await layer('t2'); assert.ok(kc.x <= 100 && kc.y >= 0, 'tâm không ra ngoài khung'); near(kc.x, 100, 0.01, 'dừng ở mép phải'); near(kc.y, 0, 0.01, 'dừng ở mép trên');
  console.log('16.7b kẹp trong khung: đạt');

  // 5) Esc giữa chừng: huỷ, trả về chỗ cũ, không đổi dữ liệu (mẫu mới nạp lại)
  await page.reload(); await page.waitForSelector('#layers .item'); await wait(300);
  const e0 = await rectOf(nodeSel('t2')), eb = await layer('t2');
  await page.mouse.move(e0.cx, e0.cy); await page.mouse.down(); await page.mouse.move(e0.cx + 120, e0.cy + 60, { steps: 5 }); await wait(40);
  const mid = await rectOf(nodeSel('t2')); assert.ok(mid.cx - e0.cx > 100, 'đang kéo: chữ đã dời theo chuột');
  await page.keyboard.press('Escape'); await wait(250); await page.mouse.up(); await wait(150);
  const back = await rectOf(nodeSel('t2')); near(back.cx, e0.cx, 1.5, 'Esc: chữ về chỗ cũ (x)'); near(back.cy, e0.cy, 1.5, '(y)');
  assert.deepEqual(await layer('t2'), eb, 'Esc: dữ liệu không đổi'); assert.equal(await dirty(), false, 'Esc: không đánh dấu đã sửa');
  assert.equal(await page.evaluate(() => S.drag), null, 'Esc: kết thúc kéo');
  console.log('16.7b Esc giữa lúc kéo: huỷ, về chỗ cũ: đạt');

  // 6) đổi cỡ hình bằng chấm: kéo chấm dưới-phải của khung f2 thu nhỏ; cạnh trên-trái đứng yên
  await pick('f2'); const f0 = await rectOf(nodeSel('f2')), fl = await layer('f2'), hse = await rectOf('#sel b[data-h=se]');
  assert.equal(await page.locator('#sel b:visible').count(), 8, 'hình thường: đủ 8 chấm');
  await dragBy(hse.cx, hse.cy, -st.w * 0.10, -st.h * 0.10);
  const fa = await layer('f2'), f1n = await rectOf(nodeSel('f2'));
  assert.ok(fa.w < fl.w && fa.h < fl.h, 'khung nhỏ lại: w ' + fl.w + '→' + fa.w + ', h ' + fl.h + '→' + fa.h);
  near(fl.w - fa.w, 10, 0.5, 'w giảm 10%'); near(fl.h - fa.h, 10, 0.5, 'h giảm 10%');
  near(f1n.x, f0.x, 1.5, 'cạnh trái đứng yên'); near(f1n.y, f0.y, 1.5, 'cạnh trên đứng yên');
  near(f1n.w, f0.w - st.w * 0.10, 3, 'khung trên màn nhỏ lại đúng quãng'); const sf = await rectOf('#sel'); near(sf.w, f1n.w, 3, 'khung chọn khớp sau khi vẽ lại');
  assert.equal(await dirty(), true);
  console.log('16.7b đổi cỡ hình bằng chấm (cạnh đối diện đứng yên): đạt');

  // 7) kéo chấm quá tay: dừng ở mức tối thiểu, không đảo hộp
  const hse2 = await rectOf('#sel b[data-h=se]'), stx = await stageBox();
  await page.mouse.move(hse2.cx, hse2.cy); await page.mouse.down(); await page.mouse.move(stx.x - 200, stx.y - 200, { steps: 6 }); await page.mouse.up(); await wait(150);
  const fm = await layer('f2'); assert.ok(fm.w >= 1 && fm.h >= 0.5, 'không nhỏ hơn mức tối thiểu: ' + fm.w + '×' + fm.h); assert.ok(fm.w > 0 && fm.h > 0);
  console.log('16.7b kéo chấm quá tay: không đảo/không nhỏ hơn tối thiểu: đạt');

  // 8) đổi cỡ chữ: chữ to có đủ chấm: cạnh phải đổi w (chữ không đổi cỡ, cạnh trái đứng yên); chữ thấp chỉ còn 4 chấm góc, góc đổi cỡ chữ
  await pick('t3'); const l3 = await layer('t3'), r3 = await rectOf(nodeSel('t3')), he = await rectOf('#sel b[data-h=e]');
  assert.equal(await page.locator('#sel b:visible').count(), 8, 'chữ to: đủ 8 chấm');
  await dragBy(he.cx, he.cy, -st.w * 0.05, 0); const l3b = await layer('t3'), r3b = await rectOf(nodeSel('t3'));
  assert.ok(l3b.w < l3.w, 'w nhỏ lại'); assert.equal(l3b.size, l3.size, 'cạnh phải: cỡ chữ giữ'); near(r3b.x, r3.x, 1.5, 'cạnh trái đứng yên'); near(r3b.w, r3.w - st.w * 0.05, 3, 'khung chữ hẹp đúng quãng');
  await pick('t7'); assert.deepEqual(await page.locator('#sel b:visible').evaluateAll(bs => bs.map(b => b.dataset.h).sort()), ['ne', 'nw', 'se', 'sw'], 'chữ thấp: chỉ 4 chấm góc (không chồng chấm)');
  const l7 = await layer('t7'), hse3 = await rectOf('#sel b[data-h=se]'), r7c = await rectOf(nodeSel('t7'));
  await dragBy(hse3.cx, hse3.cy, st.w * 0.04, st.h * 0.03);
  const l7c = await layer('t7'), r7d = await rectOf(nodeSel('t7')); assert.ok(l7c.size > l7.size && l7c.size <= 40, 'góc: cỡ chữ tăng (' + l7.size + '→' + l7c.size + ')');
  near(r7d.x, r7c.x, 3, 'góc dưới phải: cạnh trái đứng yên'); near(r7d.y, r7c.y, 3, 'cạnh trên đứng yên');
  console.log('16.7b đổi cỡ chữ (cạnh = bề rộng khung chữ, góc = cỡ chữ; chữ thấp chỉ chấm góc): đạt');

  // 9) lớp xoay: kéo dời được, nhưng không có chấm; status nói rõ lý do (cảnh 2, lớp e4 xoay 90°)
  await page.locator('#scenes .stab').nth(1).click(); await wait(100); await pick('e4');
  assert.equal(await page.locator('#sel').isVisible(), true, 'lớp xoay vẫn có khung chọn'); assert.equal(await page.locator('#sel b:visible').count(), 0, 'lớp xoay: không có chấm đổi cỡ');
  assert.ok(/đang xoay/.test(await statusText()), 'status nói lớp đang xoay nên chưa đổi cỡ: ' + await statusText());
  const rot0 = await layer('e4', 1), er = await rectOf('#stage .tp-scene:nth-child(2) [data-id="e4"]'), stz = await stageBox();
  await dragBy(er.cx, er.cy, 0, stz.h * 0.06); const rot1 = await layer('e4', 1);
  near(rot1.y - rot0.y, 6, 0.4, 'lớp xoay: dời được'); assert.equal(rot1.w, rot0.w); assert.equal(rot1.rotate, 90, 'góc xoay giữ nguyên');
  console.log('16.7b lớp xoay: dời được, không chấm: đạt');

  // 10) đường kẻ (d1, cảnh 1): chỉ có chấm trái/phải
  await page.locator('#scenes .stab').nth(0).click(); await wait(100); await pick('d1');
  assert.deepEqual(await page.locator('#sel b:visible').evaluateAll(bs => bs.map(b => b.dataset.h).sort()), ['e', 'w'], 'đường kẻ: chỉ chấm trái/phải');
  const dl0 = await layer('d1'), dr = await rectOf('#sel b[data-h=e]'); await dragBy(dr.cx, dr.cy, st.w * 0.04, 0); const dl1 = await layer('d1');
  assert.ok(dl1.w > dl0.w, 'đường kẻ dài ra'); assert.equal(dl1.h, dl0.h, 'độ dày giữ');
  console.log('16.7b đường kẻ: chỉ đổi chiều dài: đạt');

  // 11) sửa chữ: nhấp đúp mở ô sửa chứa chữ gốc (kể cả {chỗ trống}); Ctrl+Enter ghi; danh sách lớp + khung xem đổi; Esc huỷ
  await page.reload(); await page.waitForSelector('#layers .item'); await wait(300);
  const tr = await rectOf(nodeSel('t3'));
  await page.mouse.dblclick(tr.cx, tr.cy); await wait(120);
  assert.equal(await page.locator('#tedit').isVisible(), true, 'nhấp đúp: mở ô sửa chữ'); assert.equal(await page.locator('#tedit').inputValue(), '{chuRe} & {coDau}', 'ô sửa hiện chữ gốc có {chỗ trống}');
  assert.ok(await page.evaluate(() => document.activeElement.id === 'tedit'), 'ô sửa đang có tiêu điểm');
  await page.keyboard.press('Control+A'); await page.keyboard.type('Thành Luân & Mai Trinh'); await page.keyboard.press('Control+Enter'); await wait(300);
  assert.equal(await page.locator('#tedit').isVisible(), false, 'xong: ô sửa đóng'); assert.equal((await layer('t3')).text, 'Thành Luân & Mai Trinh', 'chữ ghi vào bản nháp');
  assert.ok((await page.locator('#stage').textContent()).includes('Thành Luân & Mai Trinh'), 'khung xem vẽ chữ mới'); assert.ok(/Thành Luân & Mai Trinh/.test(await page.locator('#layers .item[data-id="t3"]').textContent()), 'danh sách lớp đổi nhãn');
  assert.equal(await dirty(), true); assert.ok(await page.evaluate(() => document.activeElement.id === 'hit'), 'tiêu điểm trả về khung soạn');
  // Esc huỷ
  const tr2 = await rectOf(nodeSel('t3')); await page.mouse.dblclick(tr2.cx, tr2.cy); await wait(100);
  await page.keyboard.press('Control+A'); await page.keyboard.type('SẼ BỊ HUỶ'); await page.keyboard.press('Escape'); await wait(120);
  assert.equal(await page.locator('#tedit').isVisible(), false); assert.equal((await layer('t3')).text, 'Thành Luân & Mai Trinh', 'Esc: giữ chữ cũ');
  assert.ok(!(await page.locator('#stage').textContent()).includes('SẼ BỊ HUỶ'));
  assert.ok(await page.locator('#sel').isVisible(), 'Esc trong ô sửa chỉ huỷ sửa, KHÔNG bỏ chọn lớp');
  console.log('16.7b sửa chữ (nhấp đúp, Ctrl+Enter ghi, Esc huỷ): đạt');

  // 12) bấm ra ngoài = xong; nhiều dòng cắt ở 4 dòng; Enter thường xuống dòng; Enter/F2 trên lớp đang chọn mở ô sửa
  await page.keyboard.press('Escape'); await wait(60); await pick('t1'); await page.focus('#hit'); await page.keyboard.press('Enter'); await wait(100);
  assert.equal(await page.locator('#tedit').isVisible(), true, 'Enter trên lớp chữ đang chọn: mở ô sửa');
  await page.keyboard.press('Control+A'); await page.keyboard.type('Dòng 1'); await page.keyboard.press('Enter'); await page.keyboard.type('Dòng 2'); await page.keyboard.press('Enter');
  await page.keyboard.type('Dòng 3'); await page.keyboard.press('Enter'); await page.keyboard.type('Dòng 4'); await page.keyboard.press('Enter'); await page.keyboard.type('Dòng 5');
  assert.equal(await page.locator('#tedit').isVisible(), true, 'Enter thường chỉ xuống dòng, chưa đóng');
  const st12 = await stageBox(); await page.mouse.click(st12.x + 4, st12.y + 4); await wait(250);
  assert.equal(await page.locator('#tedit').isVisible(), false, 'bấm ra ngoài: xong'); assert.equal((await layer('t1')).text, 'Dòng 1\nDòng 2\nDòng 3\nDòng 4', 'cắt ở 4 dòng');
  await pick('t4'); await page.focus('#hit'); await page.keyboard.press('F2'); await wait(80); assert.equal(await page.locator('#tedit').isVisible(), true, 'F2 cũng mở ô sửa'); await page.keyboard.press('Escape'); await wait(60);
  console.log('16.7b sửa chữ: bấm ra ngoài, nhiều dòng (≤4), Enter/F2: đạt');

  // 13) chữ rỗng: giữ chữ cũ + báo; hình: nhấp đúp không mở ô sửa, chỉ báo
  const tr3 = await rectOf(nodeSel('t5')), before = (await layer('t5')).text;
  await page.mouse.dblclick(tr3.cx, tr3.cy); await wait(100); await page.keyboard.press('Control+A'); await page.keyboard.press('Delete'); await page.keyboard.press('Control+Enter'); await wait(150);
  assert.equal((await layer('t5')).text, before, 'xoá hết chữ: giữ chữ cũ'); assert.ok(/không được để trống/.test(await statusText()), 'có báo lý do');
  await pick('f1'); const fr = await rectOf(nodeSel('f1')); await page.mouse.dblclick(fr.x + 2, fr.y + fr.h * 0.8); await wait(100);
  assert.equal(await page.locator('#tedit').isVisible(), false, 'nhấp đúp vào hình: không mở ô sửa chữ; edit=' + JSON.stringify(await page.evaluate(() => S.edit)) + ' sel=' + await page.evaluate(() => S.sel) + ' pos=' + JSON.stringify(fr)); assert.ok(/Chỉ lớp chữ/.test(await statusText()), 'báo chỉ lớp chữ mới sửa chữ được, status=' + await statusText());
  console.log('16.7b chữ rỗng giữ chữ cũ; hình không mở ô sửa: đạt');

  // 14) đang "Xem chữ đã điền": kéo dời vẫn được, nhưng sửa chữ bị chặn + báo
  await page.reload(); await page.waitForSelector('#layers .item'); await wait(300);
  await page.click('#viewFilled'); await page.waitForFunction(() => /Thành Đạt/.test(document.querySelector('#stage .tp-stage').textContent)); await wait(100);
  const fl2 = await rectOf(nodeSel('t3')); await page.mouse.dblclick(fl2.cx, fl2.cy); await wait(100);
  assert.equal(await page.locator('#tedit').isVisible(), false, 'xem đã điền: không mở ô sửa'); assert.ok(/Tắt/.test(await statusText()) && /đã điền/.test(await statusText()), 'báo tắt Xem chữ đã điền rồi sửa');
  const mv = await layer('t2'), mr = await rectOf(nodeSel('t2')); await dragBy(mr.cx, mr.cy, 0, st.h * 0.04); near((await layer('t2')).y - mv.y, 4, 0.4, 'xem đã điền: vẫn kéo dời được');
  assert.ok((await page.locator('#layers').textContent()).includes('{chuRe}'), 'danh sách lớp vẫn chữ gốc'); assert.equal((await layer('t3')).text, '{chuRe} & {coDau}', 'bản nháp vẫn là chữ gốc chưa điền');
  await page.click('#viewFilled'); await wait(150);
  console.log('16.7b xem chữ đã điền: dời được, sửa chữ bị chặn: đạt');

  // 15) đang sửa dở mà đổi mẫu: bấm lần đầu chỉ báo, lần hai mới bỏ; sau khi mở mẫu mới thì sạch
  assert.equal(await dirty(), true); const cur = await page.evaluate(() => S.id);
  await page.locator('#list .item[data-id="sinh-nhat-hong-kem"]').click(); await wait(150);
  assert.equal(await page.evaluate(() => S.id), cur, 'bấm lần đầu: chưa đổi mẫu'); assert.ok(/Bấm lại để bỏ thay đổi/.test(await statusText()), 'báo hỏi lại'); assert.equal(await dirty(), true);
  await page.locator('#list .item[data-id="sinh-nhat-hong-kem"]').click(); await page.waitForFunction(() => S.id === 'sinh-nhat-hong-kem'); await wait(150);
  assert.equal(await dirty(), false, 'mẫu mới: sạch'); assert.ok(!/đã sửa/.test(await tname()), 'nhãn đã sửa biến mất');
  await page.locator('#list .item[data-id="vuquy-do-hy"]').click(); await page.waitForFunction(() => S.id === 'vuquy-do-hy'); await wait(100);
  assert.equal((await layer('t3')).text, '{chuRe} & {coDau}', 'mẫu có sẵn nạp lại nguyên bản, thay đổi cũ không rò sang');
  console.log('16.7b đổi mẫu khi đang sửa dở (hỏi lại, bỏ sạch): đạt');

  // 16) đổi cảnh khi đang sửa chữ: ghi chữ rồi mới đổi; dời lớp ở cảnh 2 đúng chỗ
  { const a = await rectOf(nodeSel('t6')); await page.mouse.dblclick(a.cx, a.cy); await wait(100); await page.keyboard.press('Control+A'); await page.keyboard.type('(Tức {amLich}) ✓');
    await page.locator('#scenes .stab').nth(1).click(); await wait(250);
    assert.equal(await page.locator('#tedit').isVisible(), false); assert.equal((await layer('t6')).text, '(Tức {amLich}) ✓', 'đổi cảnh: chữ đang sửa được ghi');
    const b = await rectOf('#stage .tp-scene:nth-child(2) [data-id="u5"]'), u5 = await layer('u5', 1); await dragBy(b.cx, b.cy, st.w * 0.05, 0); near((await layer('u5', 1)).x - u5.x, 5, 0.4, 'cảnh 2: dời đúng');
    assert.equal(await page.evaluate(() => S.scene), 1); }
  console.log('16.7b đổi cảnh giữa lúc sửa chữ + dời ở cảnh 2: đạt');

  // 17) ảnh nghiệm thu + vừa nhiều cỡ cửa sổ (kéo vẫn đúng ở 980×600 và 1920×1080)
  if (shots) { await page.locator('#scenes .stab').nth(0).click(); await wait(100); await pick('t3'); await page.screenshot({ path: path.join(shots, '16.7b-trinh-soan-keo-doi-1280x780.png') }); }
  await page.close();
  for (const [w, h] of [[980, 600], [1920, 1080]]) {
    const p = await browser.newPage({ viewport: { width: w, height: h } });
    p.on('pageerror', e => errors.push(String(e))); await p.exposeFunction('__main', async (m, a) => { calls.push(m); return m === 'tplList' ? T.list() : m === 'tplGet' ? T.get(a[0]) : m === 'tplResolve' ? T.resolveDraft(a[0]) : null; });
    await p.addInitScript(() => { window.ytp = { on: () => () => {}, send: () => {}, call: (m, a) => window.__main(m, a || []) }; });
    await p.goto('file://' + path.join(__dirname, '..', 'renderer', 'tpl-editor.html')); await p.waitForSelector('#layers .item'); await p.waitForTimeout(300);
    const s0 = await p.evaluate(() => { const r = document.getElementById('stage').getBoundingClientRect(); return { w: r.width, h: r.height }; });
    const n = await p.evaluate(() => { const r = document.querySelector('#stage .tp-scene:nth-child(1) [data-id="t2"]').getBoundingClientRect(); return { cx: r.x + r.width / 2, cy: r.y + r.height / 2 }; });
    await p.mouse.move(n.cx, n.cy); await p.mouse.down(); await p.mouse.move(n.cx + s0.w * 0.1, n.cy + s0.h * 0.05, { steps: 5 }); await p.mouse.up(); await p.waitForTimeout(120);
    const l = await p.evaluate(() => S.draft.scenes[0].layers.find(x => x.id === 't2'));
    near(l.x, 60, 0.45, w + '×' + h + ': dời +10% đúng'); near(l.y, 36, 0.45, w + '×' + h + ': dời +5% đúng');
    await p.close();
  }
  console.log('16.7b kéo đúng ở cửa sổ 980×600 và 1920×1080: đạt');

  for (const c of calls) assert.ok(ALLOWED.includes(c), 'lệnh lạ: ' + c);
  console.log('16.7b chỉ gọi ' + ALLOWED.join(' / ') + ' (chưa có lệnh ghi, lưu là 16.9): đạt');
  assert.deepEqual(errors, [], 'không có lỗi trang: ' + errors.join(' | '));
  await browser.close();
  console.log('tpl-editor-drag-ui-test: OK');
})().catch(e => { console.error(e); process.exit(1); });
