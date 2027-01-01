'use strict';
const assert = require('assert'), path = require('path'), { chromium } = require('playwright');
(async () => {
  const b = await chromium.launch(), p = await b.newPage({ viewport: { width: 500, height: 720 } });
  await p.addInitScript(() => {
    window.__info = { code: 'AAAA-BBBB-CCCC-DDDD', contact: '', license: { ok: false, reason: 'expired', until: '2026-12-01' }, trial: { started: true, left: 0 }, transfer: '', reg: { enabled: false } };
    window.ytp = { call: async (m, a) => {
      if (m === 'licenseInfo') return window.__info;
      if (m === 'licenseActivate') { if (a[0] === 'SLED-DUNG') { window.__info = { ...window.__info, license: { ok: true, until: '2027-01-05', daysLeft: 5, warn: true } }; return { ok: true }; } return { ok: false, reason: 'machine_mismatch' }; }
      return { ok: true }; } };
  });
  await p.goto('file://' + path.join(__dirname, '..', 'renderer', 'license.html'));
  await p.waitForFunction(() => document.querySelector('#licCode').textContent.includes('AAAA'));
  assert.ok(await p.locator('#licContact').isHidden()); assert.ok(await p.locator('#licRelease').isHidden()); assert.ok(await p.locator('#licTrial').isHidden());
  assert.ok((await p.textContent('#licState')).includes('01/12/2026'));
  await p.click('#licCopy'); assert.ok((await p.textContent('#licMsg')).includes('Đã sao chép'));
  await p.click('#licActivate'); assert.ok((await p.textContent('#licMsg')).includes('Dán khoá'));
  await p.fill('#licKey', 'SLED-SAI'); await p.click('#licActivate'); await p.waitForFunction(() => document.querySelector('#licMsg').textContent.includes('máy khác'));
  assert.strictEqual(await p.inputValue('#licKey'), 'SLED-SAI', 'lỗi thì giữ ô');
  await p.fill('#licKey', 'SLED-DUNG'); await p.click('#licActivate'); await p.waitForFunction(() => document.querySelector('#licMsg').textContent === 'Đã kích hoạt.');
  assert.ok((await p.textContent('#licState')).includes('05/01/2027')); assert.ok((await p.textContent('#licDetail')).includes('Còn 5 ngày')); assert.ok(await p.locator('#licRelease').isVisible());
  if (process.env.SHOT) await p.screenshot({ path: process.env.SHOT });
  await b.close(); console.log('license-ui-test: OK');
})().catch(e => { console.error(e.message); process.exit(1); });
