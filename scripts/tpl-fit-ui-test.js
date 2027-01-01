'use strict';
// S7.5 — bảng nền: đổi hoa văn thấy ngay, Hoàn tác trả lại.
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
  await page.waitForSelector('#lbox .item'); await page.setViewportSize({width:1366,height:768}); await page.waitForTimeout(600);
  const check = async name => {
    const r = await page.evaluate(() => ({
      over: ['bar', 'list', 'center', 'layers', 'evbox'].filter(id => { const e = document.getElementById(id); return e.scrollWidth > e.clientWidth + 1; }),
      page: document.documentElement.scrollWidth > innerWidth || document.documentElement.scrollHeight > innerHeight,
      stage: Math.round(document.getElementById('stage').getBoundingClientRect().height) }));
    console.log(name, JSON.stringify(r));
    if (r.over.length || r.page || r.stage < 150) throw new Error('tràn hoặc khung vẽ quá nhỏ: ' + name);
  };
  await check('chưa chọn');
  await page.click('#evbox summary'); await page.waitForTimeout(500); await check('mở thông tin lễ');
  await page.locator('#lbox .item', { hasText: '{chuRe}' }).first().click(); await page.waitForTimeout(500); await check('chọn lớp chữ');
  await page.screenshot({ path: '/tmp/fit.png' });
  console.log('tpl-fit-ui-test OK'); process.exit(0);
})().catch(e => { console.error(e); process.exit(1); });
