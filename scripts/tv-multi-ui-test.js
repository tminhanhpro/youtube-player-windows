'use strict';
require('./_mapled-tab');
// U15.4b-b (giao diện) — khối «TV 2» trong tab Output của Map LED: Chromium thật + "main" giả dùng ĐÚNG main/tv2conf.js.
// Kiểm: mở cửa sổ KHÔNG gọi lệnh TV 2 nào · mở khối mới hỏi tv2Get · danh sách nguồn (Program + Map) và màn trống · đổi nguồn/màn gọi tv2Set đúng ·
// «Hỏi khi mở» = quên màn · không có màn trống thì khoá ô + báo · Khóa show chặn đổi · lỗi từ main hiện rõ, không ném lỗi.
const { chromium } = require('playwright');
const path = require('path'), assert = require('assert');
const O = require('../main/outputs'), T = require('../main/tv2conf');

(async () => {
  const browser = await chromium.launch(), errors = [], calls = [];
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
  page.on('pageerror', e => errors.push(String(e)));
  const maps = O.normMaps([{ id: 'm1', name: 'Sân khấu A', canvas: { w: 1280, h: 384 }, zones: [{ id: 'z', name: 'Z', x: 0, y: 0, w: 640, h: 384 }] }]);
  const st = { outputs: [], displays: [{ id: 1, w: 1920, h: 1080 }, { id: 2, w: 1920, h: 1080 }, { id: 3, w: 1280, h: 720 }, { id: 4, w: 1024, h: 768 }], live: false, open: false };
  const tv2 = () => ({ ...T.info({ outputs: st.outputs, maps, displays: st.displays, hostId: 1, busy: 2 }), open: st.open });
  const linfo = () => ({ canvas: { mode: 'auto' }, maps, active: '', effective: O.effective({ mode: 'auto' }, maps, ''), presets: O.PRESETS, minZone: O.MIN_ZONE, scale: { scaleFactor: 1, warn: O.scaleWarning(1) } });
  await page.exposeFunction('__call', async (m, a) => {
    calls.push([m, a && a[0]]);
    if (m === 'getLedOutput') return linfo();
    if (m === 'getLedCalib') return { calib: null, on: false, live: false };
    if (m === 'showModeGet') return { live: st.live };
    if (m === 'getScreen') return 'LIVE';
    if (m === 'tv2Get') return tv2();
    if (m === 'tv2Set') { const cur = tv2(); const r = T.apply(st.outputs, maps, a[0], cur.displays.map(d => d.id)); if (!r.ok) return { ...cur, error: r.error }; st.outputs = r.outputs; return { ...tv2(), error: null }; }
    throw new Error('lệnh không được gọi: ' + m);
  });
  await page.addInitScript(() => {
    const h = {}; window.__emit = (c, d) => (h[c] || []).forEach(f => f(d));
    window.ytp = { on: (c, f) => { (h[c] = h[c] || []).push(f); }, send: () => {}, call: (m, a) => window.__call(m, a || []) };
  });
  await page.goto('file://' + path.join(__dirname, '..', 'renderer', 'mapled.html'));
  await page.waitForFunction(() => window.__mapledReady === true);
  await page.waitForTimeout(150);
  const txt = s => page.$eval(s, e => e.textContent), val = s => page.$eval(s, e => e.value);
  const opts = s => page.$$eval(s + ' option', o => o.map(x => [x.value, x.textContent]));
  const tvCalls = () => calls.filter(c => /^tv2/.test(c[0]));

  assert.deepStrictEqual(tvCalls(), [], 'mở cửa sổ chưa gọi lệnh TV 2');
  await page.click('#tv2Box > summary'); await page.waitForTimeout(150);
  assert.deepStrictEqual(tvCalls(), [['tv2Get', undefined]]);
  assert.deepStrictEqual((await opts('#tv2Src')).map(o => o[0]), ['program', 'map:m1']);
  assert.strictEqual(await val('#tv2Src'), 'program');
  assert.deepStrictEqual(await opts('#tv2Disp'), [['', 'Hỏi khi mở TV 2'], ['3', 'Màn 1 (1280×720)'], ['4', 'Màn 2 (1024×768)']]);   // bỏ màn chủ (1) và màn LED (2)
  assert.strictEqual(await val('#tv2Disp'), '');
  assert.match(await txt('#tv2Info'), /đang đóng/);

  // đổi nguồn sang Map, đổi màn
  await page.selectOption('#tv2Src', 'map:m1'); await page.waitForTimeout(100);
  assert.deepStrictEqual(tvCalls().pop(), ['tv2Set', { source: 'map:m1' }]); assert.strictEqual(st.outputs[0].source, 'map:m1');
  await page.selectOption('#tv2Disp', '4'); await page.waitForTimeout(100);
  assert.deepStrictEqual(tvCalls().pop(), ['tv2Set', { displayId: 4 }]); assert.strictEqual(st.outputs[0].displayId, 4);
  assert.strictEqual(await val('#tv2Src'), 'map:m1'); assert.strictEqual(await val('#tv2Disp'), '4');
  await page.selectOption('#tv2Disp', ''); await page.waitForTimeout(100);
  assert.deepStrictEqual(tvCalls().pop(), ['tv2Set', { displayId: null }]); assert.strictEqual(st.outputs[0].displayId, null);

  // lỗi từ main (màn vừa bị rút): báo rõ, danh sách làm mới theo thực tế
  await page.selectOption('#tv2Disp', '3'); await page.waitForTimeout(100);
  assert.strictEqual(st.outputs[0].displayId, 3);
  st.displays = st.displays.filter(d => d.id !== 3);   // rút cáp ngay sau khi danh sách đã hiện
  await page.evaluate(() => { const s = document.querySelector('#tv2Disp'); s.value = '3'; s.dispatchEvent(new Event('change')); }); await page.waitForTimeout(150);
  assert.match(await txt('#stMain'), /không còn trống/); assert.ok(await page.$eval('#stMain', e => e.classList.contains('bad')));
  assert.ok(!(await opts('#tv2Disp')).some(o => o[0] === '3'), 'màn đã rút không còn trong danh sách');
  assert.strictEqual(await val('#tv2Disp'), '', 'màn đã rút = quên (hỏi lại khi mở)');

  // Khóa show chặn đổi
  const before = tvCalls().length;
  await page.evaluate(() => window.__emit('show-mode', { live: true })); await page.waitForTimeout(100);
  await page.evaluate(() => { const s = document.querySelector('#tv2Src'); s.value = 'program'; s.dispatchEvent(new Event('change')); }); await page.waitForTimeout(100);
  assert.ok(tvCalls().slice(before).every(c => c[0] === 'tv2Get'), 'đang khoá show: không gửi tv2Set');
  await page.evaluate(() => window.__emit('show-mode', { live: false })); await page.waitForTimeout(100);

  // không còn màn trống
  st.displays = [{ id: 1, w: 1920, h: 1080 }, { id: 2, w: 1920, h: 1080 }];
  await page.evaluate(() => window.dispatchEvent(new Event('focus'))); await page.waitForTimeout(150);
  assert.strictEqual(await page.$eval('#tv2Disp', e => e.disabled), true);
  assert.match(await txt('#tv2Info'), /Chưa có màn hình trống/);

  assert.deepStrictEqual(errors, []);
  await browser.close(); console.log('tv-multi-ui-test: OK');
})().catch(e => { console.error(e); process.exit(1); });
