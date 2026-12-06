'use strict';
// UX.10c (Chromium thật) — Cài đặt → Giao diện → «Bố cục & kích thước»: 3 nút bố cục mẫu, công tắc «Khoá kích thước», «Về kích thước mặc định».
// Cầu nối giả dùng ĐÚNG logic thuần renderer/layout.js như main.js (uiLayoutInfo · applyUiLayoutPreset · setUiLayoutLock · resetUiLayout).
// Kiểm: KARAOKE mờ hết + giải thích · FULL áp bố cục (✓, nhớ chế độ) · khoá làm nút mờ · ĐANG DIỄN mờ + báo · Về mặc định · đồng bộ khi cửa sổ chính đổi ('ui-layout')
// · chống bấm đúp · lỗi lưu báo được · không có cầu nối thì khoá · không tràn ngang ở 720×460. Chạy: node scripts/settings-layout-ui-test.js
const path = require('path'), assert = require('assert');
const { chromium } = require('playwright');
const L = require('../renderer/layout');
const R = f => 'file://' + path.join(__dirname, '..', 'renderer', f);
(async () => {
  const browser = await chromium.launch(), errors = [], wait = (p, ms) => p.waitForTimeout(ms);
  async function open(env, size) {
    const page = await browser.newPage({ viewport: size || { width: 980, height: 760 } });
    page.on('pageerror', e => errors.push(String(e)));
    const calls = [];
    await page.exposeFunction('__m', async (m, a) => {
      calls.push([m, ...(a || [])]); if (env.delay) await new Promise(r => setTimeout(r, env.delay)); if (env.fail && m !== 'uiLayoutInfo') throw new Error('x');
      const live = env.live === true;
      if (m === 'uiLayoutInfo') return { mode: env.mode, live, state: env.state };
      if (m === 'applyUiLayoutPreset') {
        const r = L.applyPreset(env.state, env.mode, a[0], { live }); if (r.ok) env.state = r.state;
        return { ok: r.ok, reason: r.reason, mode: env.mode, live, state: env.state, preset: r.ok ? { id: r.preset.id, label: r.preset.label } : undefined };
      }
      if (m === 'setUiLayoutLock') { if (!L.MODES.includes(env.mode)) return { ok: false, reason: 'mode', mode: env.mode, live, state: env.state }; env.state = L.setLock(env.state, env.mode, a[0] === true); return { ok: true, mode: env.mode, live, state: env.state }; }
      if (m === 'resetUiLayout') { const r = L.reset(env.state, a[0], { live }); if (r.ok) env.state = r.state; return env.state; }
      return null;
    });
    await page.addInitScript(() => { window.__h = {}; window.ytp = { on: (n, f) => { window.__h[n] = f; return () => {}; }, send() {}, call: async (m, a) => window.__m(m, a || []) }; });
    await page.goto(R('settings.html') + '#ui'); await wait(page, 300);
    return { page, calls };
  }
  const states = page => page.evaluate(() => ({
    presets: [...document.querySelectorAll('#layPresets [data-preset]')].map(b => b.dataset.preset + ':' + b.getAttribute('aria-pressed') + ':' + (b.disabled ? 'off' : 'on')),
    lock: document.getElementById('lay-lock').getAttribute('aria-checked') + ':' + (document.getElementById('lay-lock').disabled ? 'off' : 'on'),
    reset: document.getElementById('lay-reset').disabled ? 'off' : 'on', mode: document.getElementById('layMode').textContent, msg: document.getElementById('layMsg').textContent, bad: document.getElementById('layMsg').classList.contains('bad'),
    text: [...document.querySelectorAll('#layPresets .opt')].map(b => b.textContent).join('|')
  }));
  const act = calls => calls.filter(c => c[0] !== 'uiLayoutInfo' && !/^get|^about|^set(StatusBar|Sections)/.test(c[0]));

  // ---- KARAOKE: tất cả mờ, giải thích
  {
    const env = { mode: 'KARAOKE', state: L.defaults() }, { page, calls } = await open(env);
    assert.equal(await page.locator('#layPane').count(), 1, 'có khối Bố cục & kích thước'); assert.equal(await page.locator('#layPresets [data-preset]').count(), 3);
    let s = await states(page); assert.deepEqual(s.presets, ['karaoke-lon:false:off', 'cuoi:false:off', 'san-khau:false:off'], 'KARAOKE: 3 nút mờ'); assert.equal(s.lock, 'false:off'); assert.equal(s.reset, 'off');
    assert.ok(/KARAOKE/.test(s.mode) && /giữ nguyên/.test(s.mode), 'giải thích KARAOKE giữ bố cục cũ');
    await page.click('#lay-cuoi', { force: true, timeout: 500 }).catch(() => {}); await wait(page, 100); assert.deepEqual(act(calls), [], 'KARAOKE: bấm không gọi gì');
    await page.close();
  }

  // ---- FULL
  {
    const env = { mode: 'FULL', state: L.defaults() }, { page, calls } = await open(env);
    let s = await states(page); assert.deepEqual(s.presets, ['karaoke-lon:false:on', 'cuoi:false:on', 'san-khau:false:on']); assert.equal(s.lock, 'false:on'); assert.equal(s.reset, 'off', 'mặc định: «Về mặc định» mờ'); assert.ok(/FULL/.test(s.mode));
    calls.length = 0; await page.click('#lay-preset-cuoi'); await wait(page, 150);
    assert.deepEqual(act(calls), [['applyUiLayoutPreset', 'cuoi']]); s = await states(page);
    assert.deepEqual(s.presets, ['karaoke-lon:false:on', 'cuoi:true:on', 'san-khau:false:on'], 'dấu ✓ đúng'); assert.ok(s.text.includes('✓ Cưới')); assert.ok(/Đã áp bố cục «Cưới» cho FULL/.test(s.msg) && !s.bad, s.msg); assert.equal(s.reset, 'on');
    assert.equal(env.state.FULL.preset, 'cuoi'); assert.equal(env.state.SMIX.preset, null, 'chế độ khác không đổi');
    // khoá
    calls.length = 0; await page.click('#lay-lock'); await wait(page, 150); assert.deepEqual(act(calls), [['setUiLayoutLock', true]]); s = await states(page);
    assert.equal(s.lock, 'true:on'); assert.deepEqual(s.presets.map(x => x.split(':')[2]), ['off', 'off', 'off'], 'khoá: 3 nút bố cục mờ'); assert.equal(s.reset, 'off', 'khoá: «Về mặc định» mờ'); assert.ok(/khoá/i.test(s.msg)); assert.ok(s.text.includes('✓ Cưới'), 'khoá không mất dấu');
    await page.click('#lay-lock'); await wait(page, 150); s = await states(page); assert.equal(s.lock, 'false:on'); assert.ok(/mở khoá/i.test(s.msg));
    // về mặc định
    calls.length = 0; await page.click('#lay-reset'); await wait(page, 150); assert.equal(act(calls)[0][0], 'resetUiLayout'); assert.equal(act(calls)[0][1], 'FULL');
    s = await states(page); assert.deepEqual(s.presets, ['karaoke-lon:false:on', 'cuoi:false:on', 'san-khau:false:on'], 'mất dấu ✓'); assert.equal(s.reset, 'off'); assert.ok(/mặc định/.test(s.msg)); assert.equal(L.isDefault(L.slotOf(env.state, 'FULL')), true);
    // cửa sổ chính đổi bố cục / chế độ / ĐANG DIỄN → Cài đặt cập nhật
    env.state = L.applyPreset(L.defaults(), 'FULL', 'san-khau', {}).state; await page.evaluate(() => window.__h['ui-layout']()); await wait(page, 150);
    s = await states(page); assert.equal(s.presets[2], 'san-khau:true:on', 'ui-layout: dấu ✓ cập nhật theo cửa sổ chính');
    env.live = true; await page.evaluate(() => window.__h['show-mode']()); await wait(page, 150); s = await states(page); assert.deepEqual(s.presets.map(x => x.split(':')[2]), ['off', 'off', 'off'], 'show-mode: ĐANG DIỄN → nút mờ'); env.live = false;
    env.mode = 'KARAOKE'; await page.evaluate(() => window.__h['mode']()); await wait(page, 150); s = await states(page); assert.deepEqual(s.presets.map(x => x.split(':')[2]), ['off', 'off', 'off'], 'mode: sang KARAOKE → nút mờ'); env.mode = 'FULL';
    await page.evaluate(() => window.__h['mode']()); await wait(page, 150); s = await states(page); assert.equal(s.presets[2], 'san-khau:true:on', 'về FULL: sáng lại');
    // chống bấm đúp
    env.delay = 150; calls.length = 0; await page.evaluate(() => { const b = document.getElementById('lay-preset-san-khau'); b.click(); b.click(); }); await wait(page, 400);
    assert.equal(act(calls).filter(c => c[0] === 'applyUiLayoutPreset').length, 1, 'bấm đúp chỉ gọi một lần'); env.delay = 0;
    // lỗi lưu → báo
    env.fail = true; await page.click('#lay-preset-karaoke-lon'); await wait(page, 150); s = await states(page); assert.ok(s.bad && /Không lưu được/.test(s.msg), 'lỗi → báo'); env.fail = false;
    // không tràn ngang ở cỡ nhỏ nhất
    await page.setViewportSize({ width: 720, height: 460 }); await wait(page, 80); assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true, 'không tràn ngang 720×460');
    await page.close();
  }

  // ---- SMIX nhớ riêng · ĐANG DIỄN mờ + báo lý do
  {
    const env = { mode: 'SMIX', state: L.applyPreset(L.defaults(), 'FULL', 'cuoi', {}).state }, { page, calls } = await open(env);
    let s = await states(page); assert.deepEqual(s.presets.map(x => x.split(':')[1]), ['false', 'false', 'false'], 'SMIX không lấy dấu của FULL');
    await page.click('#lay-preset-san-khau'); await wait(page, 150); assert.equal(env.state.SMIX.preset, 'san-khau'); assert.equal(env.state.FULL.preset, 'cuoi', 'FULL giữ nguyên'); await page.close();
    const e2 = { mode: 'FULL', live: true, state: L.defaults() }, o2 = await open(e2); s = await states(o2.page);
    assert.deepEqual(s.presets.map(x => x.split(':')[2]), ['off', 'off', 'off'], 'ĐANG DIỄN: 3 nút mờ'); assert.ok(/ĐANG DIỄN/.test(s.mode), 'có nói đang ĐANG DIỄN'); await o2.page.close();
  }

  // ---- không có cầu nối
  {
    const page = await browser.newPage({ viewport: { width: 980, height: 760 } });
    page.on('pageerror', e => errors.push(String(e)));
    await page.goto(R('settings.html') + '#ui'); await wait(page, 250);
    assert.equal(await page.locator('#layPane button:not(:disabled)').count() <= 1, true, 'không cầu nối: nút bố cục khoá (chỉ công tắc khoá được phép sáng)');
    await page.click('#lay-preset-cuoi', { force: true, timeout: 500 }).catch(() => {}); await page.close();
  }

  await browser.close();
  assert.deepEqual(errors, [], 'không lỗi trang: ' + errors.join(' | '));
  console.log('settings-layout-ui-test: OK');
})().catch(e => { console.error(e); process.exit(1); });
