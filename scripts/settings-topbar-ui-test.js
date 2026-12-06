'use strict';
// UX.11e (Chromium thật) — Cài đặt → Giao diện → «Thanh trên»: công tắc «Hiện chữ cạnh biểu tượng» + chọn «Mở menu bằng» (bấm / di chuột / chuột phải).
// Cầu nối giả dùng ĐÚNG logic thuần renderer/topbar.js như main.js (getUiTopbar · setUiTopbar). Kiểm: trạng thái mặc định · đổi từng tuỳ chọn gọi đúng IPC và giữ phần còn lại · đồng bộ khi cửa sổ khác đổi ('ui-topbar')
// · chống bấm đúp · lỗi lưu báo được và không đổi hiển thị · không có cầu nối thì khoá · không tràn ngang ở 720×460. Chạy: node scripts/settings-topbar-ui-test.js
const path = require('path'), assert = require('assert');
const { chromium } = require('playwright');
const T = require('../renderer/topbar');
const R = f => 'file://' + path.join(__dirname, '..', 'renderer', f);
(async () => {
  const browser = await chromium.launch(), errors = [], wait = (p, ms) => p.waitForTimeout(ms);
  async function open(env, size) {
    const page = await browser.newPage({ viewport: size || { width: 980, height: 760 } });
    page.on('pageerror', e => errors.push(String(e)));
    const calls = [];
    await page.exposeFunction('__m', async (m, a) => {
      calls.push([m, ...(a || [])]); if (env.delay && m === 'setUiTopbar') await new Promise(r => setTimeout(r, env.delay));
      if (m === 'getUiTopbar') return env.state;
      if (m === 'setUiTopbar') { if (env.fail) throw new Error('x'); env.state = T.normalize(a[0]); return env.state; }
      return null;
    });
    await page.addInitScript(nobridge => { window.__h = {}; if (!nobridge) window.ytp = { on: (n, f) => { (window.__h[n] = window.__h[n] || []).push(f); return () => {}; }, send() {}, call: async (m, a) => window.__m(m, a || []) }; }, env.nobridge === true);
    await page.goto(R('settings.html') + '#ui'); await wait(page, 300);
    return { page, calls };
  }
  const st = page => page.evaluate(() => ({
    labels: document.getElementById('tb-labels').getAttribute('aria-checked') + ':' + (document.getElementById('tb-labels').disabled ? 'off' : 'on'), labelsText: document.getElementById('tb-labels').textContent,
    open: [...document.querySelectorAll('#tbOpen [data-open]')].map(b => b.dataset.open + ':' + b.getAttribute('aria-checked') + ':' + (b.disabled ? 'off' : 'on')),
    hint: document.getElementById('tbHint').textContent, msg: document.getElementById('tbMsg').textContent, bad: document.getElementById('tbMsg').classList.contains('bad')
  }));
  const act = calls => calls.filter(c => c[0] === 'setUiTopbar');

  // ---- mặc định
  {
    const env = { state: T.defaults() }, { page, calls } = await open(env);
    assert.equal(await page.locator('#tbPane').count(), 1, 'có khối «Thanh trên»'); assert.equal(await page.locator('#tbOpen [data-open]').count(), 3);
    assert.ok(await page.evaluate(() => document.getElementById('tbPane').compareDocumentPosition(document.getElementById('layPane')) & Node.DOCUMENT_POSITION_FOLLOWING), 'đặt trước khối Bố cục');
    assert.equal(await page.locator('#tbPane h2').innerText(), 'Thanh trên');
    let s = await st(page); assert.equal(s.labels, 'true:on'); assert.ok(s.labelsText.startsWith('✓ '), 'công tắc có dấu ✓'); assert.deepEqual(s.open, ['click:true:on', 'hover:false:on', 'context:false:on']);
    assert.ok(/chuột trái/i.test(s.hint), 'gợi ý của kiểu bấm'); assert.equal(s.msg, '');
    assert.ok(calls.some(c => c[0] === 'getUiTopbar'), 'đọc trạng thái hiện tại'); assert.deepEqual(act(calls), [], 'mở Cài đặt không ghi gì');
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth), true);
    await page.close();
  }

  // ---- đổi tuỳ chọn
  {
    const env = { state: T.defaults() }, { page, calls } = await open(env);
    await page.click('#tb-open-hover'); await wait(page, 150);
    assert.deepEqual(act(calls), [['setUiTopbar', { labels: true, openBy: 'hover' }]], 'gọi setUiTopbar với kiểu mới, giữ nguyên «labels»');
    let s = await st(page); assert.deepEqual(s.open, ['click:false:on', 'hover:true:on', 'context:false:on']); assert.ok(/di chuột/i.test(s.msg) && !s.bad, s.msg); assert.ok(/0,25 giây/.test(s.hint), 'gợi ý đổi theo kiểu');
    calls.length = 0; await page.click('#tb-labels'); await wait(page, 150);
    assert.deepEqual(act(calls), [['setUiTopbar', { labels: false, openBy: 'hover' }]], 'tắt chữ, giữ nguyên kiểu mở'); s = await st(page); assert.equal(s.labels, 'false:on'); assert.ok(!s.labelsText.startsWith('✓'), 'tắt: không còn ✓'); assert.ok(/tắt chữ/i.test(s.msg));
    calls.length = 0; await page.click('#tb-open-context'); await wait(page, 150); assert.deepEqual(act(calls), [['setUiTopbar', { labels: false, openBy: 'context' }]]); s = await st(page); assert.deepEqual(s.open, ['click:false:on', 'hover:false:on', 'context:true:on']); assert.ok(/Shift/.test(s.hint), 'gợi ý nhắc Shift+chuột phải để Ghim');
    calls.length = 0; await page.click('#tb-labels'); await wait(page, 150); assert.deepEqual(act(calls), [['setUiTopbar', { labels: true, openBy: 'context' }]], 'bật lại chữ');
    calls.length = 0; await page.click('#tb-open-click'); await wait(page, 150); assert.deepEqual(env.state, T.defaults(), 'về lại mặc định'); assert.ok(/chuột trái/i.test((await st(page)).msg));
    // bàn phím
    await page.focus('#tb-open-hover'); await page.keyboard.press('Enter'); await wait(page, 150); assert.equal(env.state.openBy, 'hover', 'Enter chọn được');
    await page.close();
  }

  // ---- đồng bộ từ cửa sổ khác
  {
    const env = { state: T.defaults() }, { page } = await open(env);
    await page.evaluate(() => (window.__h['ui-topbar'] || []).forEach(f => f({ labels: false, openBy: 'context' }))); await wait(page, 100);
    const s = await st(page); assert.equal(s.labels, 'false:on'); assert.deepEqual(s.open, ['click:false:on', 'hover:false:on', 'context:true:on'], 'cửa sổ khác đổi thì Cài đặt đổi theo');
    await page.evaluate(() => (window.__h['ui-topbar'] || []).forEach(f => f('rác'))); await wait(page, 100); assert.deepEqual((await st(page)).open, ['click:true:on', 'hover:false:on', 'context:false:on'], 'dữ liệu rác -> mặc định, không lỗi');
    await page.close();
  }

  // ---- chống bấm đúp
  {
    const env = { state: T.defaults(), delay: 300 }, { page, calls } = await open(env);
    await page.click('#tb-open-hover'); await page.click('#tb-open-context', { force: true }); await page.click('#tb-labels', { force: true }); await wait(page, 700);
    assert.equal(act(calls).length, 1, 'đang lưu thì bỏ qua cú bấm khác'); assert.equal(env.state.openBy, 'hover');
    await page.close();
  }

  // ---- lỗi lưu: báo, không đổi hiển thị
  {
    const env = { state: T.defaults(), fail: true }, { page } = await open(env);
    await page.click('#tb-open-hover'); await wait(page, 150); const s = await st(page);
    assert.ok(s.bad && /Không lưu được/.test(s.msg), s.msg); assert.deepEqual(s.open, ['click:true:on', 'hover:false:on', 'context:false:on'], 'lưu lỗi: giữ hiển thị cũ');
    env.fail = false; await page.click('#tb-open-hover'); await wait(page, 150); assert.deepEqual((await st(page)).open, ['click:false:on', 'hover:true:on', 'context:false:on'], 'sau lỗi vẫn bấm lại được');
    await page.close();
  }

  // ---- không có cầu nối
  {
    const env = { state: T.defaults(), nobridge: true }, { page } = await open(env);
    const s = await st(page); assert.equal(s.labels, 'true:off', 'không cầu nối: công tắc mờ'); assert.deepEqual(s.open.map(x => x.split(':')[2]), ['off', 'off', 'off'], 'không cầu nối: 3 lựa chọn mờ');
    await page.close();
  }

  // ---- cửa sổ nhỏ nhất: không tràn ngang
  {
    const env = { state: T.defaults() }, { page } = await open(env, { width: 720, height: 460 });
    assert.equal(await page.evaluate(() => { const p = document.getElementById('pane'); return p.scrollWidth <= p.clientWidth + 1; }), true, 'không tràn ngang ở 720×460');
    await page.close();
  }

  await browser.close();
  assert.deepEqual(errors, [], 'không lỗi JS: ' + errors.join(' | '));
  console.log('settings-topbar-ui-test: OK');
})().catch(e => { console.error(e); process.exit(1); });
