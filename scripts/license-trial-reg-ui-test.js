'use strict';
const assert = require('assert'), path = require('path'), { chromium } = require('playwright');
const run = async (reg, started) => {
  const b = await chromium.launch(), p = await b.newPage(), calls = [];
  await p.addInitScript(([reg, started]) => {
    window.__calls = [];
    window.ytp = { call: async (m, a) => { window.__calls.push([m, a]); if (m === 'licenseInfo') return { code: 'AAAA-BBBB-CCCC-DDDD', contact: '', reg, license: { ok: false }, trial: { started, left: started ? 5 : 7 }, transfer: '' };
      if (m === 'licenseRegister') return a[0].name.length < 2 ? { ok: false, message: 'Nhập họ tên' } : { ok: true, trial: { started: true, left: 7 }, pending: 1 }; return { ok: true, started: true, left: 7 }; } };
  }, [reg, started]);
  await p.goto('file://' + path.join(__dirname, '..', 'renderer', 'license.html'));
  await p.waitForFunction(() => document.querySelector('#licCode').textContent.includes('AAAA'));
  return { b, p };
};
(async () => {
  // chưa cấu hình nơi nhận → không có ô thu thông tin, còn nút dùng thử thường
  let { b, p } = await run({ enabled: false, notice: '', pending: 0 }, false);
  assert.ok(await p.locator('#licRegBox').isHidden()); assert.ok(await p.locator('#licTrial').isVisible()); await b.close();
  // đã cấu hình → hiện dòng thông báo + ô; nút thường ẩn
  ({ b, p } = await run({ enabled: true, notice: 'Họ tên và số điện thoại sẽ được gửi về Savify để liên hệ.', pending: 0 }, false));
  assert.ok(await p.locator('#licRegBox').isVisible()); assert.ok(await p.locator('#licTrial').isHidden());
  assert.ok((await p.textContent('#licRegNotice')).includes('Savify'));
  await p.fill('#licName', 'A'); await p.click('#licReg');
  assert.ok((await p.textContent('#licMsg')).includes('họ tên')); assert.ok(await p.locator('#licRegBox').isVisible(), 'lỗi thì giữ form');
  await p.fill('#licName', 'Nguyễn Văn A'); await p.fill('#licPhone', '0901234567'); await p.click('#licReg');
  await p.waitForFunction(() => document.querySelector('#licRegBox').hidden);
  assert.ok((await p.textContent('#licState')).includes('còn 7 ngày')); assert.ok((await p.textContent('#licMsg')).includes('khi có mạng'));
  const sent = await p.evaluate(() => window.__calls.filter(c => c[0] === 'licenseRegister').length); assert.strictEqual(sent, 2, 'chỉ gửi khi bấm');
  await b.close();
  // đã bắt đầu dùng thử → không hiện form
  ({ b, p } = await run({ enabled: true, notice: 'x', pending: 0 }, true));
  assert.ok(await p.locator('#licRegBox').isHidden()); await b.close();
  console.log('license-trial-reg-ui-test: OK');
})().catch(e => { console.error(e.message); process.exit(1); });
