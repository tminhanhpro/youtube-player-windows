'use strict';
// U10.6b (giao diện) — clip màu đơn sắc trên LƯỚI CLIP (Chromium thật + Clips THẬT làm bộ não giả):
// ô tô đúng màu · tên «Màu #…» · GO gửi clipTake · menu ⋯ không có Lặp/Tiếng/Đổi mẫu/Đổi hiệu ứng/Đổi camera · tô «đang chạy» theo id mixer 'col:<id ô>:<hex>' · không tràn màn hình · không lỗi JS.
const path = require('path'), assert = require('assert');
const { chromium } = require('playwright');
const { Clips } = require('../main/clips');

(async () => {
  const m = {}; const store = { get: (k, d) => (m[k] === undefined ? d : m[k]), set: (k, v) => { m[k] = JSON.parse(JSON.stringify(v)); } };
  const clips = new Clips(store), tab = clips.list().tabs[0].id;
  const browser = await chromium.launch(), errors = [];
  const page = await browser.newPage({ viewport: { width: 1920, height: 1080 } });
  page.on('pageerror', e => errors.push(String(e)));
  const calls = [];
  const push = () => page.evaluate(d => window.__emit('clips-list', d), clips.list()).catch(() => {});
  await page.exposeFunction('__main', async (mm, a) => {
    calls.push([mm, a]);
    switch (mm) {
      case 'clipsList': return clips.list();
      case 'getLedDrawer': return true;
      case 'fxList': return [];
      case 'clipTake': { const f = clips.find(a[0]); return f && !f.clip.missing ? { clip: { id: a[0] } } : null; }
      default: return null;
    }
  });
  await page.addInitScript(() => {
    const handlers = {}; window.__emit = (ch, d) => (handlers[ch] || []).forEach(x => x(d));
    const own = ['clipsList', 'getLedDrawer', 'fxList', 'clipTake'];
    window.ytp = {
      on: (ch, cb) => { (handlers[ch] = handlers[ch] || []).push(cb); return () => {}; }, send: () => {}, pathFor: () => '',
      call: async (mm, a) => {
        if (mm === 'initial') return { cats: [], favs: [], search: { version: 1, query: '', source: 'tv', results: [], hasMore: false, page: 0, loading: false, error: null } };
        if (mm === 'getMode') return 'FULL';
        if (mm === 'bannerInit') return { list: [], cur: null, colors: ['#ffffff'] };
        if (mm === 'sfxList' || mm === 'dlIds') return [];
        if (own.includes(mm)) return window.__main(mm, a || []);
        return null;
      }
    };
  });
  await page.goto('file://' + path.join(__dirname, '..', 'renderer', 'dashboard.html')); await page.waitForTimeout(500);
  const wait = ms => page.waitForTimeout(ms);
  const cell = i => page.locator('#clipGrid [data-slot="' + i + '"]');
  const last = name => calls.filter(c => c[0] === name).pop();
  const overflow = () => page.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1 || document.documentElement.scrollHeight > innerHeight + 1);

  clips.clipSet(tab, 0, { type: 'color', hex: '#FF8800' });
  clips.clipSet(tab, 1, { type: 'color', hex: '#0000ff' });
  await push(); await wait(500);
  const id0 = clips.list().tabs[0].slots[0].id;

  // 1) ô tô đúng màu, có tên «Màu #…», không bị coi là mất file
  assert.strictEqual(await cell(0).locator('.cn').textContent(), 'Màu #ff8800');
  assert.strictEqual(await cell(0).evaluate(e => getComputedStyle(e).backgroundColor), 'rgb(255, 136, 0)', 'ô cam');
  assert.strictEqual(await cell(1).evaluate(e => getComputedStyle(e).backgroundColor), 'rgb(0, 0, 255)', 'ô xanh dương');
  assert.strictEqual(await cell(0).evaluate(e => e.classList.contains('miss')), false);
  assert.strictEqual(await cell(0).locator('.cgo').isDisabled(), false, 'GO bấm được');
  assert.strictEqual(await overflow(), false, 'không tràn màn hình');

  // 2) GO gửi clipTake
  await cell(0).locator('.cgo').click(); await wait(150);
  assert.deepStrictEqual(last('clipTake')[1], [id0, 'take'], 'GO gửi clipTake');

  // 3) menu ⋯: không Lặp / Tiếng / Đổi mẫu / Đổi hiệu ứng / Đổi camera
  await cell(0).locator('.cmore').click(); await wait(150);
  for (const id of ['clipMLoop', 'clipMAudio', 'clipMTpl', 'clipMFx', 'clipMCam']) assert.strictEqual(await page.locator('#' + id).isVisible(), false, id + ' phải ẩn với clip màu');
  assert.strictEqual(await page.locator('#clipMCut').isVisible(), true, 'vẫn có Cut');
  await page.keyboard.press('Escape'); await wait(100);

  // 4) đang chạy: mixer báo clip 'col:<id ô>:ff8800' lên sóng → chỉ ô 0 có LIVE; đổi màu (id khác hậu tố) vẫn nhận đúng ô; ô khác thì không
  await page.evaluate(id => window.__emit('mixer', { type: 'take', clip: { id: 'col:' + id + ':ff8800', kind: 'color' } }), id0); await wait(300);
  const mark = i => cell(i).getAttribute('data-mark');
  assert.strictEqual(await mark(0), 'live', 'ô cam đang LIVE'); assert.strictEqual(await mark(1), '', 'ô xanh không LIVE');
  assert.strictEqual(await cell(0).locator('.ctag').textContent(), 'LIVE');
  await page.evaluate(id => window.__emit('mixer', { type: 'cut', clip: { id: 'col:' + id + ':123456', kind: 'color' } }), id0); await wait(300);
  assert.strictEqual(await mark(0), 'live', 'đổi màu của chính ô đó vẫn nhận đúng ô');

  assert.deepStrictEqual(errors, [], 'không có lỗi script: ' + errors.join(' | '));
  await browser.close();
  console.log('color-grid-ui-test: OK');
})().catch(e => { console.error(e); process.exit(1); });
