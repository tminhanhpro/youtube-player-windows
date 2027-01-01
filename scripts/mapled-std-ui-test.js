'use strict';
// S10.1 — khung 3 cột + 4 tab: đổi tab không mất dữ liệu, không tràn ở 1366×768.
const path = require('path'), assert = require('assert');
const { chromium } = require('playwright');
(async () => {
  const b = await chromium.launch(), p = await b.newPage({ viewport: { width: 1366, height: 768 } });
  await p.addInitScript(() => { window.ytp = { on: () => () => {}, send: () => {}, call: () => Promise.resolve(null) }; });
  await p.goto('file://' + path.join(__dirname, '..', 'renderer', 'mapled.html')); await p.waitForTimeout(400);
  assert.equal(await p.locator('#stdTabs [role=tab]').count(), 4);
  await p.fill('#nameIn', 'Sân khấu A');
  for (const k of ['cal', '3d', 'out', 'map']) { await p.click('#tab-' + k); assert.equal(await p.locator('#side [role=tabpanel]:visible').count(), 1); assert.ok(await p.locator('#page-' + k).isVisible(), k); }
  assert.equal(await p.inputValue('#nameIn'), 'Sân khấu A');
  const w = await p.evaluate(() => ['zside', 'wrap', 'side'].map(i => Math.round(document.getElementById(i).getBoundingClientRect().width)));
  assert.ok(w[0] >= 240 && w[1] > 600 && w[2] >= 280, w.join());
  assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'không tràn ngang');
  // S10.2
  const names = () => p.$$eval('#zlist .item span', n => n.map(e => e.textContent));
  await p.click('#add-ellipse'); assert.equal((await names()).length, 2);
  assert.equal(await p.inputValue('#zShape'), 'ellipse');
  const a = await names(); await p.click('#zlist .zrow:last-child [data-act=up]'); assert.deepEqual(await names(), [a[1], a[0]]);
  await p.click('#bUndo'); assert.deepEqual(await names(), a);
  await p.click('#zlist .zrow:first-child [data-act=eye]'); assert.equal(await p.$eval('#cvs .zn', e => e.style.visibility), 'hidden');
  await p.click('#zlist .zrow:first-child [data-act=lock]'); assert.ok((await names())[0].startsWith('🔒'));
  await p.click('#zAll'); assert.equal(await p.locator('#zlist .item.sel').count(), 2);
  await p.click('#zNone'); assert.equal(await p.locator('#zlist .item.sel').count(), 1);
  // S10.3
  assert.ok(await p.locator('#stdTool #aLeft').isVisible()); assert.ok(await p.locator('#rulX').isVisible(), 'thước');
  await p.locator('#cvs').hover({ position: { x: 100, y: 100 } }); assert.ok(/X \d+ · Y \d+ · Canvas 1920×1080/.test(await p.textContent('#stPos')));
  await p.click('#tHelp'); assert.ok(await p.locator('#hint').isVisible()); await p.click('#tHelp');
  // S10.4
  await p.fill('#cabCols', '15'); await p.fill('#cabRows', '8');
  assert.equal(await p.textContent('#cabLayout'), 'Bố cục: 15 cột × 8 hàng = 120 cabin');
  await p.uncheck('#cabShowGrid'); assert.equal(await p.$eval('#cabGrid', e => e.style.visibility), 'hidden'); await p.check('#cabShowGrid');
  assert.ok(await p.evaluate(() => document.getElementById('cmBtns').compareDocumentPosition(document.getElementById('cabForm')) & 4), 'nội dung chiếu đứng trước cabin');
  // S10.5
  await p.click('#tab-cal'); assert.ok(await p.locator('#page-cal #xpPng').isVisible());
  const on = () => p.$$eval('#calLayers [aria-pressed=true]', n => n.map(e => e.dataset.cal).join());
  await p.click('#qNum'); assert.equal(await on(), 'cabgrid,cabnum');
  await p.click('#qOff'); assert.equal(await on(), '');
  // S10.6
  await p.click('#tab-3d'); await p.selectOption('#st3dShape', 'curve'); await p.fill('#st3dJoint', '5'); await p.press('#st3dJoint', 'Enter');
  assert.ok((await p.textContent('#st3dStats')).includes('15 × 8 = 120'));
  assert.ok((await p.getAttribute('#st3dTop polyline', 'points')).split(' ').length >= 4);
  await p.click('#v3Top'); assert.ok((await p.$eval('#st3dWorld', e => e.style.transform)).includes('rotateX(-90deg)'));
  await p.click('#v3Front');
  await p.locator('#st3dBox').scrollIntoViewIfNeeded(); const bx = await p.locator('#st3dBox').boundingBox();
  await p.mouse.move(bx.x + 100, bx.y + 100); await p.mouse.down(); await p.mouse.move(bx.x + 140, bx.y + 100); await p.mouse.up();
  assert.equal(await p.inputValue('#st3dView'), '20');
  assert.equal(await p.inputValue('#nameIn'), 'Sân khấu A');
  await p.screenshot({ path: '/tmp/3d.png' });
  await p.click('#tab-map');
  await p.screenshot({ path: '/tmp/map.png' });
  await b.close(); console.log('S10.1 khung Map LED 3 cột + 4 tab: đạt');
})().catch(e => { console.error(e); process.exit(1); });
