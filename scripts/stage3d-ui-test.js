'use strict';
// U7.10 (giao diện) — «MINH HOẠ 3D» trong Map LED (Chromium thật + main giả dùng đúng main/outputs.js).
const { chromium } = require('playwright'), path = require('path'), assert = require('assert');
const O = require('../main/outputs');
(async () => {
  const b = await chromium.launch(), errors = [], calls = [];
  const page = await b.newPage({ viewport: { width: 1280, height: 800 } });
  page.on('pageerror', e => errors.push(String(e)));
  const st = { maps: [], active: '' };
  const info = () => ({ canvas: { mode: 'auto' }, maps: st.maps, active: st.active, effective: O.effective({ mode: 'auto' }, st.maps, st.active), presets: O.PRESETS, minZone: O.MIN_ZONE, scale: { scaleFactor: 1, size: { width: 1920, height: 1080 } } });
  await page.exposeFunction('__call', async (m, a) => { calls.push(m); if (m === 'getLedOutput') return info(); if (m === 'showModeGet') return { on: false }; if (m === 'getScreen') return null; if (m === 'getLedCalib') return { calib: null, on: false, live: false }; if (m === 'ledMapSave') { const r = O.upsertMap(st.maps, a[0]); st.maps = r.maps || st.maps; return { ...info(), error: null, saved: r.map && r.map.id }; } return null; });
  await page.addInitScript(() => { const h = {}; window.ytp = { on: (c, f) => { (h[c] = h[c] || []).push(f); }, send: () => {}, call: (m, a) => window.__call(m, a || []) }; });
  await page.goto('file://' + path.join(__dirname, '..', 'renderer', 'mapled.html'));
  await page.waitForFunction(() => window.__mapledReady === true);
  await page.click('#tab-3d');
  const info3 = () => page.textContent('#st3dInfo');
  const cols = () => page.$$eval('#st3dWorld .st3dcol', n => n.map(e => ({ t: e.style.transform, h: +e.dataset.h, w: parseFloat(e.style.width) })));
  // mặc định: phẳng, 10 cột, góc khớp bị khoá
  assert.ok((await info3()).startsWith('Màn phẳng')); assert.equal((await cols()).length, 10); assert.ok(await page.locator('#st3dJoint').isDisabled());
  const before = await page.evaluate(() => [document.querySelector('#cw').value, document.querySelector('#ch').value]);
  // cong: góc khớp mở, hai đầu nghiêng ngược chiều, thông tin có bán kính
  await page.selectOption('#st3dShape', 'curve'); assert.ok(!(await page.locator('#st3dJoint').isDisabled()));
  await page.fill('#st3dJoint', '6'); await page.press('#st3dJoint', 'Enter');
  let c = await cols(); assert.ok((await info3()).includes('Màn cong') && (await info3()).includes('bán kính'));
  assert.ok(c[0].h * c[c.length - 1].h < 0, 'hai đầu nghiêng ngược chiều'); assert.ok(c[0].t.includes('rotateY'));
  // đổi số cột ở khối CABIN → hình cập nhật
  await page.click('#tab-map'); await page.fill('#cabCols', '20'); await page.press('#cabCols', 'Enter'); await page.click('#tab-3d'); assert.equal((await cols()).length, 20); assert.ok((await info3()).includes('120 cabin'));
  // góc nhìn đổi, không đổi cỡ canvas, không gọi lệnh nào khác ngoài các lệnh Map LED có sẵn
  await page.fill('#st3dView', '-50'); await page.dispatchEvent('#st3dView', 'input');
  assert.ok((await page.$eval('#st3dWorld', e => e.style.transform)).includes('-50deg'));
  assert.deepEqual(await page.evaluate(() => [document.querySelector('#cw').value, document.querySelector('#ch').value]), before, 'không đổi cỡ canvas');
  assert.ok(calls.every(m => ['getLedOutput', 'getLedCalib', 'showModeGet', 'getScreen'].includes(m)), 'chỉ lệnh đọc: ' + calls);
  // nhớ theo máy khi mở lại
  await page.reload(); await page.waitForFunction(() => window.__mapledReady === true); await page.click('#tab-3d');
  await page.click('#tab-3d');
  assert.equal(await page.$eval('#st3dShape', e => e.value), 'curve'); assert.equal(await page.$eval('#st3dView', e => e.value), '-50');
  if (process.env.ST3D_SHOT) { await page.locator('#st3dBox').scrollIntoViewIfNeeded(); await page.locator('#st3dBox').screenshot({ path: process.env.ST3D_SHOT }); }
  assert.deepEqual(errors, []); await b.close(); console.log('stage3d-ui-test: OK');
})().catch(e => { console.error(e.stack || e.message); process.exit(1); });
