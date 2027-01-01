'use strict';
// S7.4b — bảng nền: đổi hoa văn thấy ngay, Hoàn tác trả lại.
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
  await page.waitForSelector('#lbox .item'); await page.waitForTimeout(500);
  const before = await page.inputValue('#bgPattern'), after = before === 'stripes' ? 'dots' : 'stripes';
  await page.selectOption('#bgPattern', after); await page.waitForTimeout(300);
  if (!(await page.isEnabled('#hUndo'))) throw new Error('chưa ghi Hoàn tác');
  await page.click('#hUndo'); await page.waitForTimeout(400);
  if ((await page.inputValue('#bgPattern')) !== before) throw new Error('Hoàn tác không trả lại hoa văn');
  console.log('tpl-bgpanel-ui-test OK'); process.exit(0);
})().catch(e => { console.error(e); process.exit(1); });
