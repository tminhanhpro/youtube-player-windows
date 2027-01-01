'use strict';
// U12.13a — ô «Lọc theo nhóm» trong trình soạn mẫu, chạy thật trong Chromium (main/templates.js THẬT làm bộ não giả, 163 mẫu có sẵn):
// mặc định «Tất cả (n)» như cũ; chọn một nhóm -> chỉ hiện mẫu nhóm đó (số mẫu = số đếm trong ngoặc); «Mẫu của tôi»; chọn mẫu rồi đổi nhóm không đổi mẫu đang mở;
// chỉ gọi lệnh đọc (không ghi gì); không lỗi trang. Ảnh: TPLED_SHOT=1.
const path = require('path'), fs = require('fs'), assert = require('assert');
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
    switch (m) { case 'tplList': return T.list(); case 'tplGet': return T.get(a[0]); case 'tplResolve': return T.resolveDraft(a[0]); case 'fontList': return []; default: throw new Error('lệnh không được phép: ' + m); }
  });
  await page.addInitScript(() => { window.ytp = { on: () => () => {}, send: () => {}, call: (m, a) => window.__main(m, a || []) }; });
  await page.goto('file://' + path.join(__dirname, '..', 'renderer', 'tpl-editor.html'));
  await page.waitForSelector('#lbox .item'); await page.waitForTimeout(250);

  const L = T.list(), nB = L.builtin.length;
  const opts = () => page.$$eval('#grpSel option', os => os.map(o => ({ v: o.value, t: o.textContent })));
  const items = () => page.locator('#litems .item').count();
  const heads = () => page.locator('#litems h2').allTextContents();

  // 1) mặc định: Tất cả (n), hiện đủ như trước
  const o = await opts();
  assert.equal(o[0].t, 'Tất cả (' + (nB + L.user.length) + ')', 'ô đầu «Tất cả (n)»');
  assert.equal(await page.inputValue('#grpSel'), 'all', 'mặc định Tất cả');
  assert.equal(await page.locator('#litems .item[data-builtin="1"]').count(), nB, 'Tất cả: hiện đủ mẫu có sẵn');
  assert.ok((await heads()).includes('MẪU CÓ SẴN') && (await heads()).includes('MẪU CỦA TÔI'), 'Tất cả: giữ các tiêu đề cũ');
  assert.equal(o[o.length - 1].t, 'Mẫu của tôi (' + L.user.length + ')', 'ô cuối «Mẫu của tôi (m)»');
  assert.ok(o.length >= 15, 'nhiều nhóm: ' + o.length);
  console.log('12.13a ô lọc: «' + o[0].t + '», ' + (o.length - 2) + ' nhóm, mặc định hiện đủ: đạt');

  // 2) chọn từng nhóm: số mẫu hiện = số đếm trong ngoặc
  let checked = 0;
  for (const g of o.slice(1, -1)) {
    await page.selectOption('#grpSel', g.v);
    const n = +/\((\d+)\)$/.exec(g.t)[1];
    assert.equal(await items(), n, g.t + ': số mẫu hiện = số đếm');
    assert.equal(await page.locator('#litems .item[data-builtin="1"]').count(), n);
    assert.deepEqual(await heads(), [g.v.slice(2).toUpperCase()], g.t + ': chỉ một tiêu đề nhóm');
    checked++;
  }
  console.log('12.13a lọc ' + checked + ' nhóm: số mẫu hiện đúng số đếm, chỉ một tiêu đề: đạt');

  // 3) chọn một mẫu trong nhóm lọc -> mẫu mở; đổi sang nhóm khác: mẫu đang mở vẫn là mẫu đó
  const vq = o.find(x => x.v === 'g:Vu Quy'); await page.selectOption('#grpSel', vq.v);
  const second = page.locator('#litems .item').nth(1), id2 = await second.getAttribute('data-id'); await second.click(); await page.waitForTimeout(200);
  assert.ok(new RegExp(T.get(id2).name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).test(await page.locator('#tname').textContent()), 'mẫu chọn trong nhóm đã mở');
  await page.selectOption('#grpSel', 'all'); await page.waitForTimeout(100);
  assert.equal(await page.locator('#litems .item[aria-current=true]').getAttribute('data-id'), id2, 'đổi nhóm không đổi mẫu đang mở');
  await page.selectOption('#grpSel', o.find(x => x.v === 'g:Cảm ơn').v);
  assert.equal(await page.locator('#litems .item[aria-current=true]').count(), 0, 'nhóm khác: mẫu đang mở không nằm trong danh sách (không báo sai)');
  assert.ok(/mẫu có sẵn/.test(await page.locator('#tname').textContent()) && T.get(id2).name.length > 0, 'mẫu vẫn đang mở ở khung giữa');
  console.log('12.13a chọn mẫu trong nhóm lọc / đổi nhóm không đổi mẫu đang mở: đạt');

  // 4) «Mẫu của tôi» (đang trống)
  await page.selectOption('#grpSel', 'user');
  assert.equal(await items(), 0); assert.ok(/Chưa có mẫu của bạn/.test(await page.locator('#litems').textContent()), 'trống thì có dòng báo');
  assert.deepEqual(await heads(), ['MẪU CỦA TÔI']);
  await page.selectOption('#grpSel', 'all');

  // 5) bàn phím: gõ trong ô chọn nhóm không kích hoạt phím tắt của trình soạn (không xoá/dời lớp)
  const before = await page.locator('#lbox .item').count();
  await page.focus('#grpSel'); await page.keyboard.press('Delete'); await page.keyboard.press('ArrowDown'); await page.waitForTimeout(100);
  assert.equal(await page.locator('#lbox .item').count(), before, 'phím trong ô nhóm không đụng lớp');
  console.log('12.13a mẫu của tôi trống, phím trong ô nhóm không đụng lớp: đạt');

  if (process.env.TPLED_SHOT) { await page.selectOption('#grpSel', 'g:Sinh nhật'); await page.waitForTimeout(150); const d = path.join(__dirname, '..', 'docs', 'nghiem-thu'); fs.mkdirSync(d, { recursive: true }); await page.screenshot({ path: path.join(d, 'u12.13a-loc-nhom.jpg'), type: 'jpeg', quality: 80 }); }
  for (const c of calls) assert.ok(ALLOWED.includes(c), 'chỉ lệnh đọc: ' + c);
  assert.deepEqual(errors, [], 'không lỗi trang: ' + errors.join(' | '));
  await browser.close();
  console.log('12.13a chỉ gọi lệnh đọc, không lỗi trang: đạt');
})().catch(e => { console.error(e); process.exit(1); });
