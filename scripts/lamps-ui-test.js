'use strict';
// UX.4a (Chromium thật) — đèn GHI / LIVE ngoài mặt: KARAOKE không thấy (R15); FULL: mặc định ẩn, chỉ hiện khi đang ghi / đang phát,
// đồng hồ chạy, LIVE đổi kiểu theo trạng thái (kết nối / đang phát / nối lại), bấm đèn = HỘP XÁC NHẬN (không window.confirm), nút an toàn lấy tiêu điểm,
// Esc / «Tiếp tục» không dừng, «Dừng» gọi đúng một lần hàm dừng; không tràn ngang, chữ ≥ 14 px, cao ≥ 40 px; «Tiếp theo» không bị che.
require('./lib-show-strips');
const path = require('path'), assert = require('assert');
const { chromium } = require('playwright');
(async () => {
  const browser = await chromium.launch(), errors = [];
  async function open(mode, w, h) {
    const page = await browser.newPage({ viewport: { width: w, height: h } });
    page.on('pageerror', e => errors.push(String(e))); page.on('dialog', d => { errors.push('dialog: ' + d.message()); d.dismiss(); });
    await page.addInitScript(m => {
      const hd = {}; window.__emit = (c, d) => (hd[c] || []).forEach(f => f(d));
      window.ytp = { on: (c, cb) => { (hd[c] = hd[c] || []).push(cb); return () => {}; }, send() {}, call: async (n, a) => n === 'initial' ? { cats: [], favs: [], search: { version: 1, query: '', source: 'tv', results: [], hasMore: false, page: 0, loading: false, error: null } } : n === 'getMode' ? m : n === 'setScreen' ? a[0] : n === 'getScreen' ? 'LIVE' : n === 'getSettings' ? { tvOutput: 'AUTO' } : null };
    }, mode);
    await page.goto('file://' + path.join(__dirname, '..', 'renderer', 'dashboard.html')); await page.waitForTimeout(500);
    await page.evaluate(() => window.__emit('state', { snap: { state: 'IDLE', nowPlaying: null, positionMs: 0, durationMs: 0, karaoke: true, netWait: false, dlVer: 0, queue: [], searchFilters: [] }, info: { ip: '1.2.3.4', port: 8080, qr: null, host: '', remoteConnected: false, who: null, net: { text: 'Wi-Fi', icon: 'wifi' }, cfg: { gridCols: 3, fullscreenSec: 0, qrHidden: false, maxHeight: 720, backend: 'AUTO' } }, ui: {} }));
    await page.waitForTimeout(200); return page;
  }
  const vis = (p, s) => p.locator(s).first().isVisible();
  const setRec = (p, on, ms) => p.evaluate(([on, ms]) => {
    window.__stops = window.__stops || []; window.__rs = on ? { running: true, ms } : { running: false };
    recInst = { state: () => window.__rs, stop: async () => { window.__stops.push('rec'); window.__rs = { running: false }; } }; recTick();
  }, [on, ms]);
  const setLive = (p, on, ms, st) => p.evaluate(([on, ms, st]) => {
    window.__stops = window.__stops || []; window.__ls = on ? { running: true, ms } : { running: false }; lvSt = st;
    lvInst = { state: () => window.__ls, stop: async () => { window.__stops.push('live'); window.__ls = { running: false }; } }; lvMenuSub();
  }, [on, ms, st]);
  const stops = p => p.evaluate(() => window.__stops || []);

  // ---------- KARAOKE: không thấy gì (R15)
  const k = await open('KARAOKE', 1920, 1080);
  await setRec(k, true, 5000); await setLive(k, true, 5000, { status: 'live', liveMs: 5000 });
  assert.equal(await vis(k, '#stateBar'), false, 'KARAOKE không thấy dải trạng thái'); assert.equal(await vis(k, '#lampRec'), false); assert.equal(await vis(k, '#lampLive'), false); await k.close();

  // ---------- FULL
  for (const [w, h] of [[1920, 1080], [1366, 768]]) {
    const p = await open('FULL', w, h);
    assert.equal(await vis(p, '#lampRec'), false, 'mặc định ẩn'); assert.equal(await vis(p, '#lampLive'), false);
    const nextW0 = await p.evaluate(() => document.getElementById('stNext').getBoundingClientRect().width);
    // đang ghi
    await setRec(p, true, 65000); assert.equal(await vis(p, '#lampRec'), true); assert.equal(await vis(p, '#lampLive'), false);
    assert.equal((await p.locator('#lampRec').innerText()).trim(), '●GHI 01:05', 'chữ đèn GHI (chấm nhấp nháy + chữ)');
    await setRec(p, true, 66000); assert.ok((await p.locator('#lampRec').innerText()).includes('01:06'), 'đồng hồ chạy');
    // đang phát: kết nối → đang phát → nối lại
    await setLive(p, true, 4000, null); assert.ok((await p.locator('#lampLive').innerText()).includes('KẾT NỐI')); assert.ok(await p.locator('#lampLive').evaluate(e => e.classList.contains('k-wait')));
    await setLive(p, true, 4000, { status: 'live', liveMs: 3723000 }); assert.ok((await p.locator('#lampLive').innerText()).includes('LIVE 1:02:03')); assert.ok(!(await p.locator('#lampLive').evaluate(e => e.classList.contains('k-wait') || e.classList.contains('k-hold'))));
    await setLive(p, true, 4000, { status: 'retrying', retries: 1 }); assert.ok((await p.locator('#lampLive').innerText()).includes('NỐI LẠI')); assert.ok(await p.locator('#lampLive').evaluate(e => e.classList.contains('k-hold')));
    await setLive(p, true, 4000, { status: 'live', liveMs: 3723000 });
    const m = await p.evaluate(() => ({ ov: document.documentElement.scrollWidth - document.documentElement.clientWidth, h: ['lampRec', 'lampLive'].map(i => document.getElementById(i).getBoundingClientRect().height), fs: ['lampRec', 'lampLive'].map(i => parseFloat(getComputedStyle(document.getElementById(i)).fontSize)), next: document.getElementById('stNext').getBoundingClientRect().width, nextVis: document.getElementById('stNext').offsetParent !== null, barOv: (b => b.scrollWidth - b.clientWidth)(document.getElementById('stateBar')) }));
    assert.ok(m.ov <= 0, 'không tràn ngang ' + w); if (w === 1920) { assert.ok(m.h.every(x => x >= 40), 'đèn cao ≥ 40 px: ' + m.h); assert.ok(m.fs.every(x => x >= 14), 'chữ ≥ 14 px: ' + m.fs); }   // 1920×1080 là máy chính; 1366 co theo rem (UX.12 kiểm riêng)
    assert.ok(m.nextVis && m.next >= nextW0 - 1 && m.barOv <= 0, '«Tiếp theo» không bị cắt và dải không tràn khi hiện cả hai đèn (' + w + ': ' + Math.round(m.next) + ' / ' + Math.round(nextW0) + ' px, tràn ' + m.barOv + ')');
    if (w !== 1920) { await p.close(); continue; }

    // bấm đèn GHI → hộp xác nhận, nút an toàn lấy tiêu điểm, chưa dừng
    await p.locator('#lampRec').click(); await p.waitForTimeout(150);
    const dlg = p.locator('#modal .dlg'); assert.equal(await dlg.isVisible(), true, 'có hộp xác nhận'); assert.ok((await dlg.locator('h2').innerText()).includes('Dừng ghi hình'));
    assert.deepEqual(await dlg.locator('.dbtn').allInnerTexts(), ['Dừng ghi', 'Tiếp tục ghi']); assert.equal(await p.evaluate(() => document.activeElement.textContent), 'Tiếp tục ghi', 'tiêu điểm ở nút an toàn');
    assert.deepEqual(await stops(p), [], 'chưa dừng khi chưa xác nhận');
    await p.keyboard.press('Enter'); await p.waitForTimeout(150); assert.deepEqual(await stops(p), [], 'Enter (nút an toàn) không dừng'); assert.equal(await vis(p, '#modal .dlg'), false);
    await p.locator('#lampRec').click(); await p.waitForTimeout(100); await p.keyboard.press('Escape'); await p.waitForTimeout(100); assert.deepEqual(await stops(p), [], 'Esc không dừng'); assert.equal(await vis(p, '#modal .dlg'), false);
    await p.locator('#lampRec').click(); await p.waitForTimeout(100); await dlg.locator('.dbtn', { hasText: 'Dừng ghi' }).click(); await p.waitForTimeout(150);
    assert.deepEqual(await stops(p), ['rec'], 'xác nhận → dừng đúng một lần'); await p.evaluate(() => recTick()); assert.equal(await vis(p, '#lampRec'), false, 'dừng xong đèn tắt'); assert.equal(await vis(p, '#lampLive'), true, 'đèn LIVE không bị ảnh hưởng');
    // bấm đèn LIVE
    await p.locator('#lampLive').click(); await p.waitForTimeout(150); assert.ok((await dlg.locator('h2').innerText()).includes('Dừng phát trực tiếp')); assert.ok(/YouTube/.test(await dlg.innerText()));
    assert.deepEqual(await dlg.locator('.dbtn').allInnerTexts(), ['Dừng phát', 'Tiếp tục phát']); await dlg.locator('.dbtn', { hasText: 'Tiếp tục phát' }).click(); await p.waitForTimeout(100); assert.deepEqual(await stops(p), ['rec']);
    await p.locator('#lampLive').click(); await p.waitForTimeout(100); await dlg.locator('.dbtn', { hasText: 'Dừng phát' }).click(); await p.waitForTimeout(150); assert.deepEqual(await stops(p), ['rec', 'live']);
    await p.evaluate(() => lvMenuSub()); assert.equal(await vis(p, '#lampLive'), false, 'dừng xong đèn tắt');
    const nextW1 = await p.evaluate(() => document.getElementById('stNext').getBoundingClientRect().width); assert.ok(Math.abs(nextW1 - nextW0) < 2, 'đèn tắt hết thì bố cục về như cũ (không chiếm chỗ cố định)');
    // đang có hộp khác mở thì bấm đèn không chồng hộp
    await setRec(p, true, 1000); await p.evaluate(() => modal({ title: 'Hộp khác', buttons: [{ label: 'OK' }] })); await p.waitForTimeout(80); await p.locator('#lampRec').click({ force: true }); await p.waitForTimeout(100);
    assert.equal(await p.locator('#modal .dlg h2').innerText(), 'Hộp khác', 'không chồng lên hộp đang mở');
    await p.close();
  }
  await browser.close(); assert.deepEqual(errors, [], 'không lỗi JS / window.confirm'); console.log('lamps-ui-test: OK');
})().catch(e => { console.error(e); process.exit(1); });
