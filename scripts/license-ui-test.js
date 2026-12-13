'use strict';
const assert = require('assert'), path = require('path'), { chromium } = require('playwright');
(async () => {
  const b = await chromium.launch(), p = await b.newPage();
  await p.addInitScript(() => { window.ytp = { call: async m => m === 'licenseInfo' ? { code: 'AAAA-BBBB-CCCC-DDDD', contact: '', license: { ok: false }, trial: { started: false, left: 7 }, transfer: '', reg: { enabled: false } } : { ok: true } }; });
  await p.goto('file://' + path.join(__dirname, '..', 'renderer', 'license.html'));
  await p.waitForFunction(() => document.querySelector('#licCode').textContent.includes('AAAA'));
  assert.ok(await p.locator('#licContact').isHidden());
  await p.click('#licCopy'); assert.ok((await p.textContent('#licMsg')).includes('Đã sao chép'));
  await b.close(); console.log('license-ui-test: OK');
})().catch(e => { console.error(e.message); process.exit(1); });
