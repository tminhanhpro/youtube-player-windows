'use strict';
// U12.2b.b — bảng «Thuộc tính chữ» trong trình soạn Template (Chromium thật, main/templates.js THẬT làm bộ não giả):
// hiện khi chọn lớp chữ / ẩn khi chọn hình hoặc bỏ chọn; đổi cỡ (gõ số + Enter, kéo thanh gộp 1 bước Hoàn tác), căn lề, đậm, nghiêng;
// gõ bậy thì trả ô về cỡ cũ và KHÔNG đánh dấu «đã sửa»; Hoàn tác/Làm lại; «+ Chữ» mới có bảng; chỉ gọi lệnh đọc.
const path = require('path'), assert = require('assert');
const { chromium } = require('playwright');
const { Templates } = require('../main/templates');
const mem = init => { const m = Object.assign({}, init); return { get: (k, d) => (m[k] === undefined ? d : m[k]), set: (k, v) => { m[k] = JSON.parse(JSON.stringify(v)); } }; };
const ALLOWED = ['tplEventGet', 'tplList', 'tplGet', 'tplResolve', 'fontList'];

(async () => {
  const browser = await chromium.launch(), errors = [], calls = [];
  const T = new Templates(mem({ tplEvent: { chuRe: 'Thành Đạt', coDau: 'Ngọc Quyên', gio: '10:30', ngay: '2026-12-20' } }));
  const page = await browser.newPage({ viewport: { width: 1280, height: 780 } });
  page.on('pageerror', e => errors.push(String(e))); page.on('dialog', d => { errors.push('dialog: ' + d.message()); d.dismiss(); });
  await page.exposeFunction('__main', async (m, a) => {
    calls.push(m);
    switch (m) {
      case 'tplList': return T.list(); case 'tplGet': return T.get(a[0]); case 'tplResolve': return T.resolveDraft(a[0]);
      case 'fontList': return [];
      default: throw new Error('lệnh không được phép: ' + m);
    }
  });
  await page.addInitScript(() => { window.ytp = { on: () => () => {}, send: () => {}, call: (m, a) => window.__main(m, a || []) }; });
  await page.goto('file://' + path.join(__dirname, '..', 'renderer', 'tpl-editor.html'));
  await page.waitForSelector('#lbox .item'); await page.waitForTimeout(250);
  const wait = ms => page.waitForTimeout(ms);
  const layer = id => page.evaluate(i => JSON.parse(JSON.stringify(curLayers().find(l => l.id === i) || null)), id);
  const dirty = () => page.evaluate(() => S.dirty);
  const undoN = () => page.evaluate(() => S.hist.sizes().undo);
  const visible = sel => page.locator(sel).isVisible();

  // 1) chưa chọn gì thì chưa có bảng; chọn lớp chữ thì có
  assert.equal(await visible('#propBox'), false, 'chưa chọn lớp: ẩn');
  const info = await page.evaluate(() => { const L = curLayers(); const t = L.find(l => l.type === 'text'), s = L.find(l => l.type === 'shape'); return { t: t && t.id, s: s && s.id }; });
  assert.ok(info.t, 'mẫu đầu có lớp chữ');
  await page.locator('#lbox .item[data-id="' + info.t + '"]').click(); await wait(80);
  assert.equal(await visible('#propBox'), true, 'chọn lớp chữ: có bảng');
  const l0 = await layer(info.t);
  assert.equal(await page.inputValue('#propSize'), String(l0.size).replace('.', ','), 'ô cỡ khớp lớp');
  assert.equal(await page.getAttribute('#propAlign-' + (l0.align || 'center'), 'aria-pressed'), 'true', 'nút căn lề khớp lớp');
  assert.equal(await page.isChecked('#propBold'), l0.bold === true); assert.equal(await page.isChecked('#propItalic'), l0.italic === true);
  if (info.s) { await page.locator('#lbox .item[data-id="' + info.s + '"]').click(); await wait(60); assert.equal(await visible('#propBox'), false, 'chọn hình: ẩn bảng'); await page.locator('#lbox .item[data-id="' + info.t + '"]').click(); await wait(60); }
  assert.equal(await dirty(), false, 'chỉ chọn thì chưa «đã sửa»');
  // S7.2b: nút trên từng dòng lớp
  const count = () => page.evaluate(() => curLayers().length), n0 = await count();
  const row = id => page.locator('#lbox .lrow:has(.item[data-id="' + id + '"])');
  await row(info.t).locator('[data-act="dup"]').click(); await wait(80); assert.equal(await count(), n0 + 1, 'nhân đôi từ dòng lớp');
  await page.locator('#lbox .lrow:has(.item[aria-pressed="true"]) [data-act="del"]').click(); await wait(80); assert.equal(await count(), n0, 'xoá từ dòng lớp');
  assert.equal(await page.locator('#lbox .lrow [data-act="up"]').first().isDisabled(), true, 'lớp trên cùng không lên được');
  await page.evaluate(() => { travel(-1); travel(-1); S.dirty = false; }); await wait(120);
  await page.locator('#lbox .item[data-id="' + info.t + '"]').click(); await wait(80);
  console.log('1) hiện/ẩn bảng theo lớp đang chọn: đạt');

  // 2) gõ cỡ + Enter: lưu 9,5; thành 1 bước Hoàn tác; bản nháp «đã sửa»
  const u0 = await undoN();
  await page.fill('#propSize', '9,5'); await page.press('#propSize', 'Enter'); await wait(120);
  assert.equal((await layer(info.t)).size, 9.5); assert.equal(await dirty(), true); assert.equal(await undoN(), u0 + 1);
  assert.equal(await page.inputValue('#propSize'), '9,5');
  // ngoài khoảng thì kẹp
  await page.fill('#propSize', '500'); await page.press('#propSize', 'Enter'); await wait(120);
  assert.equal((await layer(info.t)).size, 40, 'kẹp 40'); assert.equal(await page.inputValue('#propSize'), '40');
  // gõ bậy: ô trả về cỡ cũ, không thêm bước Hoàn tác
  const u1 = await undoN();
  await page.fill('#propSize', 'abc'); await page.press('#propSize', 'Enter'); await wait(100);
  assert.equal((await layer(info.t)).size, 40); assert.equal(await page.inputValue('#propSize'), '40'); assert.equal(await undoN(), u1, 'gõ bậy không ghi Hoàn tác');
  console.log('2) cỡ chữ: gõ số, kẹp khoảng, gõ bậy: đạt');

  // 3) kéo thanh cỡ liên tục = 1 bước Hoàn tác
  await wait(900);   // quá 0,8 giây: bước mới
  const u2 = await undoN();
  for (const v of ['6', '7', '8', '9']) { await page.$eval('#propSizeRange', (r, x) => { r.value = x; r.dispatchEvent(new Event('input', { bubbles: true })); }, v); await wait(40); }
  assert.equal((await layer(info.t)).size, 9); assert.equal(await undoN(), u2 + 1, 'kéo liên tục gộp 1 bước');
  console.log('3) kéo thanh cỡ gộp 1 bước Hoàn tác: đạt');

  // 4) căn lề, đậm, nghiêng
  await page.click('#propAlign-right'); await wait(80);
  assert.equal((await layer(info.t)).align, 'right'); assert.equal(await page.getAttribute('#propAlign-right', 'aria-pressed'), 'true'); assert.equal(await page.getAttribute('#propAlign-center', 'aria-pressed'), 'false');
  const wantB = l0.bold !== true, wantI = l0.italic !== true;   // đảo trạng thái gốc (mẫu có thể đã đậm sẵn)
  await page.setChecked('#propBold', wantB); await wait(60); await page.setChecked('#propItalic', wantI); await wait(60);
  let L1 = await layer(info.t); assert.equal(L1.bold === true, wantB); assert.equal(L1.italic === true, wantI);
  // chữ thật trên khung xem có áp đậm/nghiêng/căn lề
  const css = await page.evaluate(id => { const n = [...document.querySelectorAll('#stage .tp-scene')[S.scene].children].find(x => x.dataset.id === id); const tn = [n, ...n.querySelectorAll('*')].find(e => e.style && e.style.fontWeight) || n; const c = getComputedStyle(tn); return { fw: c.fontWeight, fs: c.fontStyle, ta: c.textAlign }; }, info.t);
  assert.equal(Number(css.fw) >= 600 || css.fw === 'bold', wantB, 'đậm thật: ' + css.fw); assert.equal(css.fs === 'italic', wantI); assert.equal(css.ta, 'right');
  console.log('4) căn lề, đậm, nghiêng (có hiện đúng trên khung xem): đạt');

  // 5) Hoàn tác lần lượt về đúng
  await page.keyboard.press('Control+z'); await wait(120);
  await page.keyboard.press('Control+z'); await wait(120);
  await page.keyboard.press('Control+z'); await wait(120);
  L1 = await layer(info.t); assert.ok((L1.bold === true) === (l0.bold === true) && (L1.italic === true) === (l0.italic === true) && (L1.align || 'center') === (l0.align || 'center'), 'hoàn tác 3 bước: nghiêng, đậm, căn lề');
  assert.equal(await page.isChecked('#propBold'), l0.bold === true, 'ô Đậm theo hoàn tác');
  await page.keyboard.press('Control+y'); await wait(120);
  assert.equal((await layer(info.t)).align, 'right', 'làm lại căn lề');
  console.log('5) Hoàn tác / Làm lại: đạt');

  // 6) «+ Chữ» mới có bảng với cỡ mặc định
  await page.click('#lAdd'); await wait(150);
  assert.equal(await visible('#propBox'), true); assert.equal(await page.inputValue('#propSize'), '6');
  // 7) chỉ gọi lệnh đọc
  for (const c of calls) assert.ok(ALLOWED.includes(c), 'lệnh lạ: ' + c);
  assert.equal(errors.length, 0, 'lỗi trang: ' + errors.join(' | '));
  console.log('6-7) «+ Chữ» có bảng, chỉ lệnh đọc, không lỗi trang: đạt');
  await browser.close();
  console.log('tpl-props-ui-test: OK');
})().catch(e => { console.error(e); process.exit(1); });
