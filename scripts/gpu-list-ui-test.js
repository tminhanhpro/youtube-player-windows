'use strict';
// U18.1 (Chromium thật; U18.2 chỉ thêm lệnh đọc gpuPrefGet) — Cài đặt → Card đồ hoạ, main giả: 2 card với dung lượng + % tải, «—» khi chưa có số tải, «≥» cho card ≥ 4 GB, nút Làm mới,
// tự cập nhật % mỗi vài giây, lỗi đọc thì báo, tên card chứa HTML không bị chèn, chỉ gọi gpuList (chỉ đọc), không tràn ngang, không lỗi JS.
const path = require('path'), assert = require('assert');
const { chromium } = require('playwright');
(async () => {
  const browser = await chromium.launch(), errors = [];
  const p = await browser.newPage({ viewport: { width: 1100, height: 700 } });
  p.on('pageerror', e => errors.push(String(e)));
  const calls = []; let mode = 'ok', tick = 0;
  const view = pct => ({ ok: true, text: 'x', gpus: [
    { n: 1, name: 'Intel(R) HD Graphics 630', mb: 1024, capped: false, memText: '1.024 MB', pct: pct[0] },
    { n: 2, name: 'NVIDIA Quadro M1200 <img src=x onerror=window.__pwned=1>', mb: 4095, capped: true, memText: '≥ 4.095 MB', pct: pct[1] }] });
  await p.exposeFunction('__m', async m => {
    calls.push(m);
    if (m === 'gpuPrefGet') return { pref: { render: 'auto', decode: 'auto' }, startedWith: { render: 'auto', decode: 'auto' }, needsRestart: false, canRegistry: true, registry: 'none' };   // U18.2: ô ưu tiên (test riêng ở gpu-settings-ui-test)
    if (m !== 'gpuList') return null;
    tick++;
    if (mode === 'ok') return view([5, tick > 1 ? 63 : null]);
    if (mode === 'unreadable') return { ok: false, gpus: [], text: '', reason: 'UNREADABLE' };
    if (mode === 'platform') return { ok: false, gpus: [], text: '', reason: 'PLATFORM' };
    if (mode === 'throw') throw new Error('boom');
    return null;
  });
  await p.addInitScript(() => { window.ytp = { on: () => () => {}, send() {}, call: async (m, a) => window.__m(m, a || []) }; });
  await p.goto('file://' + path.join(__dirname, '..', 'renderer', 'settings.html') + '#gpu'); await p.waitForTimeout(300);
  assert.equal(await p.textContent('#pane h1'), 'Card đồ hoạ'); assert.equal(await p.locator('#soonBadge').count(), 0, 'mục có nội dung thật, không còn «Sắp có»');
  assert.equal(await p.locator('#tab-gpu .soon').count(), 0);
  assert.deepEqual(calls, ['gpuList', 'gpuPrefGet'], 'mở mục chỉ gọi hai lệnh ĐỌC: gpuList và gpuPrefGet');
  assert.equal(await p.locator('#gpuList .gpurow').count(), 2);
  assert.ok((await p.textContent('.gpurow[data-n="1"] .gpuname')).startsWith('GPU 1: Intel(R) HD Graphics 630'));
  assert.equal(await p.textContent('.gpurow[data-n="1"] [data-role=mem]'), 'Bộ nhớ: 1.024 MB');
  assert.equal(await p.textContent('.gpurow[data-n="2"] [data-role=mem]'), 'Bộ nhớ: ≥ 4.095 MB', 'card ≥ 4 GB ghi «≥»');
  assert.equal(await p.textContent('.gpurow[data-n="1"] [data-role=use]'), 'Mức tải: 5%');
  assert.equal(await p.textContent('.gpurow[data-n="2"] [data-role=use]'), 'Mức tải: —', 'chưa có số tải thì «—», không bịa 0%');
  assert.equal(await p.evaluate(() => window.__pwned === 1), false, 'tên card chứa HTML không được chạy');
  assert.ok((await p.textContent('.gpurow[data-n="2"] .gpuname')).includes('<img src=x'), 'hiện nguyên văn như chữ');
  // Làm mới bằng tay: gọi đúng một lần, số tải mới hiện ra, báo «Đã làm mới»
  let n0 = calls.length; await p.click('#gpuRefresh'); await p.waitForTimeout(150);
  assert.deepEqual(calls.slice(n0), ['gpuList'], 'một cú bấm gọi một lệnh');
  assert.equal(await p.textContent('.gpurow[data-n="2"] [data-role=use]'), 'Mức tải: 63%'); assert.ok((await p.textContent('#gpuMsg')).includes('Đã làm mới')); assert.equal(await p.locator('#gpuMsg.bad').count(), 0);
  // tự cập nhật theo thời gian (không cần bấm)
  n0 = calls.length; await p.waitForTimeout(4400); assert.ok(calls.length > n0, 'tự đọc lại số tải mỗi vài giây'); assert.ok(calls.slice(n0).every(m => m === 'gpuList'));
  // không đọc được → báo lời giải thích, danh sách trống
  mode = 'unreadable'; await p.click('#gpuRefresh'); await p.waitForTimeout(150);
  assert.equal(await p.locator('#gpuList .gpurow').count(), 0); assert.equal(await p.locator('#gpuMsg.bad').count(), 1); assert.ok((await p.textContent('#gpuMsg')).includes('Không đọc được danh sách card'));
  mode = 'platform'; await p.click('#gpuRefresh'); await p.waitForTimeout(150); assert.ok((await p.textContent('#gpuMsg')).includes('trên Windows'));
  mode = 'throw'; await p.click('#gpuRefresh'); await p.waitForTimeout(150); assert.equal(await p.locator('#gpuMsg.bad').count(), 1, 'lệnh ném lỗi → báo lỗi, không vỡ trang'); assert.equal(await p.isDisabled('#gpuRefresh'), false, 'nút không bị kẹt sau lỗi');
  mode = 'ok'; await p.click('#gpuRefresh'); await p.waitForTimeout(150); assert.equal(await p.locator('#gpuList .gpurow').count(), 2, 'đọc lại được sau lỗi'); assert.equal(await p.locator('#gpuMsg.bad').count(), 0);
  // rời mục: không còn tự đọc nữa
  await p.click('#tab-about'); await p.waitForTimeout(200); n0 = calls.length; await p.waitForTimeout(4400);
  assert.equal(calls.slice(n0).filter(m => m === 'gpuList').length, 0, 'rời mục thì dừng tự đọc');
  // không tràn ngang
  await p.click('#tab-gpu'); await p.waitForTimeout(300);
  assert.equal(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true, 'không tràn ngang');
  await p.setViewportSize({ width: 720, height: 460 }); await p.waitForTimeout(80); assert.equal(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true, 'không tràn ngang ở 720');
  // chỉ gọi lệnh đọc
  assert.deepEqual([...new Set(calls)].sort(), ['aboutInfo', 'gpuList', 'gpuPrefGet', 'supportGet', 'updateGet'], 'cả phiên chỉ gọi gpuList/gpuPrefGet (mục này) và aboutInfo (do bấm sang mục Thông tin) — toàn lệnh đọc, không ghi gì');
  await browser.close();
  assert.deepEqual(errors, [], errors.join(' | ')); console.log('gpu-list-ui-test: OK');
})().catch(e => { console.error(e); process.exit(1); });
