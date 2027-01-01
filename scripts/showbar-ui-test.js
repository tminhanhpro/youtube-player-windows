'use strict';
// UX.2 (Chromium thật) — hàng ĐANG DIỄN: KARAOKE không đổi (R1, không thấy hàng, vẫn có 3 nút cũ ở khung phải); FULL: 9 nút, mỗi nút đúng 1 cú bấm,
// Blackout/Màn chờ bấm lại = về hình trước (không hộp xác nhận), khung phải hết nút trùng tên; SMIX: chỉ 3 nút hợp lệ; không tràn ngang; chữ ≥ 14 px, nút cao ≥ 40 px.
const path = require('path'), assert = require('assert');
const { chromium } = require('playwright');
require('./lib-show-strips');
(async () => {
  const browser = await chromium.launch(), errors = [];
  async function open(mode, w, h) {
    const page = await browser.newPage({ viewport: { width: w, height: h } }), calls = [];
    page.on('pageerror', e => errors.push(String(e))); page.on('dialog', d => { errors.push('dialog: ' + d.message()); d.dismiss(); });
    await page.exposeFunction('__rec', (m, a) => { calls.push([m, a]); });
    await page.addInitScript(m => {
      const hd = {}; window.__emit = (c, d) => (hd[c] || []).forEach(f => f(d));
      window.ytp = { on: (c, cb) => { (hd[c] = hd[c] || []).push(cb); return () => {}; }, send() {}, call: async (n, a) => { window.__rec(n, a); return n === 'initial' ? { cats: [], favs: [], search: { version: 1, query: '', source: 'tv', results: [], hasMore: false, page: 0, loading: false, error: null } } : n === 'getMode' ? m : n === 'setScreen' ? a[0] : n === 'getScreen' ? 'LIVE' : n === 'getSettings' ? { tvOutput: 'AUTO' } : null; } };
    }, mode);
    await page.goto('file://' + path.join(__dirname, '..', 'renderer', 'dashboard.html')); await page.waitForTimeout(500);
    await page.evaluate(() => window.__emit('state', { snap: { state: 'IDLE', nowPlaying: null, positionMs: 0, durationMs: 0, karaoke: true, netWait: false, dlVer: 0, queue: [], searchFilters: [] }, info: { ip: '1.2.3.4', port: 8080, qr: null, host: '', remoteConnected: false, who: null, net: { text: 'Wi-Fi', icon: 'wifi' }, cfg: { gridCols: 3, fullscreenSec: 0, qrHidden: false, maxHeight: 720, backend: 'AUTO' } }, ui: {} }));
    await page.waitForTimeout(200); return { page, calls };
  }
  const vis = (p, s) => p.locator(s).first().isVisible();
  const screens = c => c.filter(x => x[0] === 'setScreen').map(x => x[1][0]);

  // ---------- KARAOKE: y như cũ
  let { page: k } = await open('KARAOKE', 1920, 1080);
  assert.equal(await vis(k, '#showBar'), false, 'KARAOKE không thấy hàng ĐANG DIỄN');
  for (const id of ['scrOff', 'scrStandby', 'scrFx', 'scrOn']) assert.equal(await vis(k, '#' + id), true, 'KARAOKE vẫn thấy ' + id);
  assert.equal(await k.locator('#scrOff').innerText(), 'TẮT MÀN HÌNH'); await k.close();

  // ---------- FULL
  for (const [w, h] of [[1920, 1080], [1366, 768]]) {
    const { page: p, calls } = await open('FULL', w, h);
    assert.equal(await vis(p, '#showBar'), true); const btns = p.locator('#showBar > .sbtn');
    assert.equal(await btns.count(), 9, 'FULL: 9 nút'); for (let i = 0; i < 9; i++) assert.equal(await btns.nth(i).isVisible(), true, 'nút ' + i + ' thấy được');
    assert.deepEqual(await p.$$eval('#showBar > .sbtn b', e => e.map(x => x.textContent)), ['BLACKOUT', 'MÀN CHỜ', 'KARAOKE ↔ LED', 'FTB', 'REPLAY', 'CỔ VŨ', 'MẪU CƯỚI', 'MAP LED', '▶ TỰ CHẠY']);   // UX.4b: nút 9 thành công tắc ▶/⏸ (autoswitch-ui-test kiểm hành vi)
    const m = await p.evaluate(() => ({ ov: document.documentElement.scrollWidth - document.documentElement.clientWidth, btn: [...document.querySelectorAll('#showBar > .sbtn')].map(b => b.getBoundingClientRect().height), fs: [...document.querySelectorAll('#showBar > .sbtn b, #showBar > .sbtn small')].map(e => parseFloat(getComputedStyle(e).fontSize)), rootPx: parseFloat(getComputedStyle(document.documentElement).fontSize) }));
    assert.ok(m.ov <= 0, 'không tràn ngang ' + w); assert.ok(m.btn.every(x => x >= 40), 'nút cao ≥ 40 px: ' + m.btn.map(Math.round)); if (w === 1920) assert.ok(m.fs.every(x => x >= 14), 'chữ ≥ 14 px: ' + m.fs);
    for (const id of ['scrOff', 'scrStandby', 'scrFx']) assert.equal(await vis(p, '#' + id), false, id + ' nhường chỗ cho hàng ĐANG DIỄN');
    const txt = await p.evaluate(() => document.body.innerText); assert.ok(!/TẮT MÀN HÌNH/.test(txt), 'FULL không còn chữ TẮT MÀN HÌNH'); assert.equal(await vis(p, '#scrOn'), true, 'MỞ TV/LED vẫn còn');
    if (w !== 1920) { await p.close(); continue; }
    // Blackout: 1 cú bấm = 1 lệnh, bấm lại = về hình trước, không hộp thoại
    const bo = btns.nth(0), sb = btns.nth(1); calls.length = 0;
    await bo.click(); await p.waitForTimeout(100); assert.deepEqual(screens(calls), ['BLACK']); assert.ok(await bo.evaluate(e => e.classList.contains('on')), 'Blackout sáng');
    await bo.click(); await p.waitForTimeout(100); assert.deepEqual(screens(calls), ['BLACK', 'LIVE'], 'bấm lại về hình trước'); assert.ok(!(await bo.evaluate(e => e.classList.contains('on'))));
    await sb.click(); await p.waitForTimeout(100); await bo.click(); await p.waitForTimeout(100); await bo.click(); await p.waitForTimeout(100);
    assert.deepEqual(screens(calls), ['BLACK', 'LIVE', 'STANDBY', 'BLACK', 'STANDBY'], 'Màn chờ → Blackout → bấm lại = về Màn chờ');
    await sb.click(); await p.waitForTimeout(100); assert.equal(screens(calls).pop(), 'LIVE', 'bấm Màn chờ lần nữa = về hình trước');
    // các nút còn lại bấm đúng nút gốc 1 lần
    const hits = {}; await p.evaluate(() => { window.__h = {}; for (const id of ['ledK', 'ledFtb', 'ledSysReplay', 'scrFx', 'ledSysMap']) document.getElementById(id).addEventListener('click', () => { window.__h[id] = (window.__h[id] || 0) + 1; }, true); });
    await p.evaluate(() => { for (const id of ['ledK', 'ledFtb', 'ledSysReplay', 'scrFx', 'ledSysMap']) document.getElementById(id).disabled = false; }); await p.waitForTimeout(80);
    const want = [[2, 'ledK'], [3, 'ledFtb'], [4, 'ledSysReplay'], [5, 'scrFx'], [7, 'ledSysMap']];   // nút 8 (TỰ CHẠY) từ UX.4b là công tắc, không còn bấm hộ ledSysAuto
    for (const [i, id] of want) { await p.evaluate(() => { window.__h = {}; }); await btns.nth(i).click(); await p.waitForTimeout(120); assert.deepEqual(await p.evaluate(() => window.__h), { [id]: 1 }, 'nút ' + i + ' bấm đúng ' + id + ' một lần'); await p.keyboard.press('Escape'); await p.waitForTimeout(60); }
    // nút gốc bị khoá thì nút ngoài mặt mờ và không bấm hụt
    await p.evaluate(() => { document.getElementById('ledFtb').disabled = true; }); await p.waitForTimeout(80); assert.equal(await btns.nth(3).isDisabled(), true, 'FTB gốc khoá → nút ngoài mờ'); await p.evaluate(() => { document.getElementById('ledFtb').disabled = false; });
    // MẪU CƯỚI: menu 3 mục, Esc đóng, mục tpl-event bấm đúng ledTplEvent
    const menu = p.locator('#sbTplMenu'); await btns.nth(6).click(); assert.equal(await menu.isVisible(), true); assert.equal(await menu.locator('.mitem').count(), 3);
    await p.keyboard.press('Escape'); assert.equal(await menu.isVisible(), false);
    await btns.nth(6).click(); await p.evaluate(() => { window.__h = {}; document.getElementById('ledTplEvent').addEventListener('click', () => { window.__h.ev = (window.__h.ev || 0) + 1; }, true); });
    await menu.locator('[data-cmd="tpl-event"]').click(); await p.waitForTimeout(120); assert.equal((await p.evaluate(() => window.__h)).ev, 1); assert.equal(await menu.isVisible(), false, 'bấm một mục thì menu đóng');
    await p.close();
  }
  // ---------- SMIX: chỉ nút hợp lệ
  const { page: s } = await open('SMIX', 1920, 1080);
  assert.equal(await vis(s, '#showBar'), true); assert.deepEqual(await s.$$eval('#showBar > .sbtn', e => e.filter(b => b.offsetParent).map(b => b.querySelector('b').textContent)), ['BLACKOUT', 'MÀN CHỜ', 'CỔ VŨ'], 'SMIX: chỉ lệnh dùng được ở SMIX');
  for (const id of ['scrOff', 'scrStandby', 'scrFx']) assert.equal(await vis(s, '#' + id), false); await s.close();
  await browser.close(); assert.deepEqual(errors, [], 'không lỗi JS / hộp thoại'); console.log('showbar-ui-test: OK');
})().catch(e => { console.error(e); process.exit(1); });
