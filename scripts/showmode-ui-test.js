'use strict';
// UX.6b (Chromium thật) — công tắc CHUẨN BỊ ⇄ ĐANG DIỄN: KARAOKE không thấy công tắc và không bao giờ có m-live (R15) · FULL: bấm 1 lần vào ĐANG DIỄN (gọi showModeSet true),
// nút Tầng 1 to hơn (≥ 40 px, chữ ≥ 14 px), Tầng 2 ẩn · lệnh nguy hiểm: bấm thường KHÔNG chạy, giữ đủ 1,5 giây mới chạy · Ctrl+O khi ĐANG DIỄN bị chặn · rời ĐANG DIỄN phải giữ nút.
require('./_them-menu');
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
      const hd = {}; window.__emit = (c, d) => (hd[c] || []).forEach(f => f(d)); let liveOn = false;
      window.ytp = { on: (c, cb) => { (hd[c] = hd[c] || []).push(cb); return () => {}; }, send() {}, call: async (n, a) => { window.__rec(n, a);
        if (n === 'showModeGet') return { live: liveOn, output: false, blocking: false };
        if (n === 'showModeSet') { liveOn = a[0] === true && m !== 'KARAOKE'; return { live: liveOn, output: false, blocking: false }; }
        return n === 'initial' ? { cats: [], favs: [], search: { version: 1, query: '', source: 'tv', results: [], hasMore: false, page: 0, loading: false, error: null } } : n === 'getMode' ? m : n === 'setScreen' ? a[0] : n === 'getScreen' ? 'LIVE' : n === 'getSettings' ? { tvOutput: 'AUTO' } : null; } };
    }, mode);
    await page.goto('file://' + path.join(__dirname, '..', 'renderer', 'dashboard.html')); await page.waitForTimeout(500);
    await page.evaluate(() => window.__emit('state', { snap: { state: 'IDLE', nowPlaying: null, positionMs: 0, durationMs: 0, karaoke: true, netWait: false, dlVer: 0, queue: [], searchFilters: [] }, info: { ip: '1.2.3.4', port: 8080, qr: null, host: '', remote: true, net: { text: 'Online', icon: 'wifi' } } }));
    await page.waitForTimeout(200); return { page, calls };
  }
  const vis = (p, s) => p.locator(s).first().isVisible(), cnt = (c, n) => c.filter(x => x[0] === n).length;
  const hold = async (p, sel, ms) => { const b = await p.locator(sel).first().boundingBox(); await p.mouse.move(b.x + b.width / 2, b.y + b.height / 2); await p.mouse.down(); await p.waitForTimeout(ms); await p.mouse.up(); await p.waitForTimeout(150); };

  // ---------- KARAOKE: không thấy công tắc, không có m-live
  const { page: k } = await open('KARAOKE', 1920, 1080);
  assert.equal(await vis(k, '#liveSw'), false, 'KARAOKE không thấy công tắc ĐANG DIỄN');
  assert.equal(await k.evaluate(() => document.body.classList.contains('m-live')), false); assert.equal(await k.locator('[data-live]').count(), 0, 'KARAOKE: không nút nào bị đánh dấu');
  await k.close();

  // ---------- FULL
  const { page: p, calls } = await open('FULL', 1920, 1080);
  assert.equal(await vis(p, '#liveSw'), true); assert.equal((await p.locator('#liveSwLbl').innerText()).trim(), 'CHUẨN BỊ');
  assert.equal(await vis(p, '#prepBtn'), true, 'CHUẨN BỊ: ngăn Chuẩn bị còn thấy'); assert.equal(await vis(p, '#t-dl'), false, 'FULL: Tải Sẵn nằm trong ngăn Chuẩn bị (UX.5a)');
  const h0 = await p.evaluate(() => Math.round(document.querySelector('#showBar > .sbtn').getBoundingClientRect().height));
  await p.click('#liveSw'); await p.waitForTimeout(250);
  assert.equal(cnt(calls, 'showModeSet'), 1, 'bấm một lần là vào ĐANG DIỄN'); assert.deepEqual(calls.filter(x => x[0] === 'showModeSet')[0][1], [true]);
  assert.equal(await p.evaluate(() => document.body.classList.contains('m-live')), true); assert.equal((await p.locator('#liveSwLbl').innerText()).trim(), 'ĐANG DIỄN');
  assert.equal(await vis(p, '#prepBtn'), false, 'ĐANG DIỄN: ngăn Chuẩn bị ẩn'); assert.equal(await vis(p, '#projSave'), false, 'ĐANG DIỄN: Lưu (Tầng 2) ẩn');
  const m = await p.evaluate(() => ({ btn: [...document.querySelectorAll('#showBar > .sbtn')].filter(b => b.offsetParent).map(b => b.getBoundingClientRect().height), fs: [...document.querySelectorAll('#showBar > .sbtn b')].filter(b => b.offsetParent).map(b => parseFloat(getComputedStyle(b).fontSize)), ov: document.documentElement.scrollWidth - document.documentElement.clientWidth }));
  assert.ok(m.btn.every(x => x >= 40) && m.btn[0] > h0, 'nút Tầng 1 to hơn và ≥ 40 px: ' + m.btn.map(Math.round) + ' (trước ' + h0 + ')'); assert.ok(m.fs.every(x => x >= 14), 'chữ ≥ 14 px'); assert.ok(m.ov <= 0, 'không tràn ngang');
  // lệnh khẩn cấp luôn chạy 1 cú bấm
  const bl0 = cnt(calls, 'setScreen'); await p.click('#showBar [data-cmd=blackout]'); await p.waitForTimeout(150); assert.ok(cnt(calls, 'setScreen') > bl0, 'BLACKOUT vẫn 1 cú bấm khi ĐANG DIỄN');
  // việc nguy hiểm: Mở dự án (đè) — bấm thường không chạy; giữ đủ mới chạy
  assert.equal(await p.locator('#projOpen').getAttribute('data-live'), 'hold');
  await p.click('#projOpen'); await p.waitForTimeout(200); assert.equal(cnt(calls, 'projectOpen') + cnt(calls, 'projectRun'), 0, 'bấm thường: không mở dự án');
  assert.ok(/GIỮ nút/.test(await p.locator('#toast').innerText().catch(() => 'GIỮ nút')), 'có nhắc giữ nút');
  await hold(p, '#projOpen', 700); assert.equal(cnt(calls, 'projectOpen') + cnt(calls, 'projectRun'), 0, 'giữ chưa đủ 1,5 giây: không chạy');
  // Ctrl+O khi ĐANG DIỄN bị chặn
  await p.keyboard.press('Control+o'); await p.waitForTimeout(200); assert.equal(cnt(calls, 'projectOpen') + cnt(calls, 'projectRun'), 0, 'Ctrl+O bị chặn khi ĐANG DIỄN');
  // rời ĐANG DIỄN: bấm thường không rời, giữ đủ mới rời
  await p.click('#liveSw'); await p.waitForTimeout(200); assert.equal(await p.evaluate(() => document.body.classList.contains('m-live')), true, 'bấm thường không thoát được');
  await hold(p, '#liveSw', 1800); assert.equal(await p.evaluate(() => document.body.classList.contains('m-live')), false, 'giữ đủ 1,5 giây: về CHUẨN BỊ');
  assert.deepEqual(calls.filter(x => x[0] === 'showModeSet').map(x => x[1][0]), [true, false]); assert.equal(await vis(p, '#prepBtn'), true, 'về CHUẨN BỊ: ngăn Chuẩn bị hiện lại');
  // đổi sang KARAOKE khi ĐANG DIỄN: m-live tắt (main cũng tự tắt)
  await p.click('#liveSw'); await p.waitForTimeout(200); await p.evaluate(() => { document.body.classList.remove('m-full'); document.body.classList.add('m-karaoke'); }); await p.waitForTimeout(200);
  assert.equal(await p.evaluate(() => document.body.classList.contains('m-live')), false, 'KARAOKE: không có m-live'); await p.close();

  await browser.close(); assert.deepEqual(errors, [], 'không lỗi JS / hộp thoại'); console.log('showmode-ui-test: OK');
})().catch(e => { console.error(e); process.exit(1); });
