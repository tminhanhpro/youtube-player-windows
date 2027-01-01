'use strict';
// S10.7 — tab Output của Map LED (Chromium thật + main giả dùng đúng main/outputs.js).
const { chromium } = require('playwright'), path = require('path'), assert = require('assert');
const O = require('../main/outputs'), L = require('../main/maplock');
(async () => {
  for (const m of ['setLedSize', 'setLedOffset', 'ledFitDisplay']) assert.ok(L.verdict(m, { live: true, from: 'map' }), 'Khóa show chặn ' + m);
  const b = await chromium.launch(), errors = [], calls = [];
  const page = await b.newPage({ viewport: { width: 1366, height: 768 } });
  page.on('pageerror', e => errors.push(String(e)));
  let cv = { mode: 'auto' };
  const info = () => ({ canvas: cv, offset: { x: cv.x || 0, y: cv.y || 0 }, fit: cv.fit || 'pixel', maps: [], active: '', effective: O.effective(cv, [], ''), presets: O.PRESETS, minZone: O.MIN_ZONE, size: { label: cv.mode === 'custom' ? cv.w + ' × ' + cv.h : 'Tự động' }, display: { w: 1280, h: 384 }, scale: { scaleFactor: 1 } });
  await page.exposeFunction('__call', async (m, a) => {
    calls.push([m, a]);
    if (m === 'getLedOutput') return info(); if (m === 'showModeGet') return { on: false }; if (m === 'setScreen') return a[0];
    if (m === 'setLedSize') { const r = O.parseSizeText(a[0]); if (!r.ok) return { ...info(), error: r.error }; cv = r.canvas; return { ...info(), error: null }; }
    if (m === 'ledFitDisplay') { cv = { mode: 'custom', w: 1280, h: 384 }; return { ...info(), error: null }; }
    if (m === 'setLedOffset') { const o = O.normOffset(a[0], a[1]); cv = O.withOffset(cv, o.x, o.y); return { ...info(), error: null }; }
    return null;
  });
  await page.addInitScript(() => { window.__on = {}; window.ytp = { on: (c, f) => { window.__on[c] = f; }, send: () => {}, call: (m, a) => window.__call(m, a || []) }; });
  await page.goto('file://' + path.join(__dirname, '..', 'renderer', 'mapled.html'));
  await page.waitForFunction(() => window.__mapledReady === true);
  await page.click('#tab-out');
  assert.ok(await page.locator('#outX').isDisabled(), 'Tự động thì khoá X/Y');
  await page.fill('#outW', '1024'); await page.fill('#outH', '512'); await page.click('#outSize');
  await page.waitForFunction(() => !document.getElementById('outX').disabled);
  assert.equal(await page.inputValue('#outW'), '1024');
  await page.fill('#outX', '16'); await page.press('#outX', 'Tab');
  await page.waitForTimeout(100); assert.equal(cv.x, 16);
  await page.click('#outByScreen'); await page.waitForFunction(() => document.getElementById('outW').value === '1280');
  await page.click('#outBlack'); await page.waitForTimeout(100); assert.ok(calls.some(c => c[0] === 'setScreen' && c[1][0] === 'BLACK'));
  await page.screenshot({ path: '/tmp/out.png' });
  await page.click('#outPattern'); assert.ok(await page.locator('#page-cal').isVisible());
  await page.evaluate(() => window.__on['map-tab']('3d')); assert.ok(await page.locator('#page-3d').isVisible(), 'S10.8 nhảy tab');
  // S10.2/10.3/10.5
  const sent = () => calls.filter(c => c[0] === 'setLedCalib').pop();
  await page.click('#tab-map'); await page.check('#zFrames'); await page.waitForTimeout(200);
  assert.equal(sent()[1][0].zones.length, 1);
  await page.uncheck('#zFrames'); await page.waitForTimeout(200); assert.ok(!sent()[1][0].zones);
  await page.click('#tLasso'); assert.equal(await page.getAttribute('#tLasso', 'aria-pressed'), 'true');
  await page.click('#tab-cal'); await page.click('#qChecker'); await page.waitForTimeout(100);
  assert.ok(calls.some(c => c[0] === 'setScreen' && c[1][1] === 'checker1px'));
  await page.click('#xpPrg'); assert.ok((await page.textContent('#stMain')).includes('Chưa có cấu hình'));
  const TP = require('../renderer/testpat');
  assert.equal(TP.normCalib({ zones: [{ x: 0, y: 0, w: 10, h: 10 }, { w: 0 }] }).zones.length, 1);
  await page.evaluate(() => { const c = document.createElement('canvas'); c.width = 200; c.height = 100; const r = window.ytpTestPat.draw(c.getContext('2d'), 200, 100, { calib: { zones: [{ x: 0, y: 0, w: 100, h: 100, name: 'A' }] } }); const d = c.getContext('2d').getImageData(1, 50, 1, 1).data; if (!r.calib.zones || d[2] < 100) throw new Error('không vẽ khung vùng'); });
  assert.deepEqual(errors, []); await b.close(); console.log('mapled-output-ui-test: OK');
})().catch(e => { console.error(e.stack || e.message); process.exit(1); });
