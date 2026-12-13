'use strict';
// U3.3 (Chromium thật) — Cài đặt → Thông tin, main giả: bảng dòng đúng nhãn/giá trị, nút Mở thư mục nhật ký + Sao chép, báo kết quả, lỗi thì báo, không lỗi JS.
const path = require('path'), assert = require('assert');
const { chromium } = require('playwright');
(async () => {
  const browser = await chromium.launch(), errors = [];
  const p = await browser.newPage({ viewport: { width: 1100, height: 700 } });
  p.on('pageerror', e => errors.push(String(e)));
  const rows = [['app', 'Ứng dụng', 'SLED Control Center 1.0.0'], ['dev', 'Phát triển bởi', 'Savify'], ['ytdlp', 'yt-dlp', '2025.01.15 · bin'], ['deno', 'deno', 'THIẾU'], ['gpu', 'Card đồ hoạ', 'GPU 1: Intel(R) HD Graphics 630 · GPU 2: NVIDIA Quadro M1200']].map(([id, label, value]) => ({ id, label, value }));
  const calls = []; let openOk = true, copyOk = true, tourOk = true;
  await p.exposeFunction('__m', async m => { calls.push(m); if (m === 'aboutInfo') return { rows, text: 'x' }; if (m === 'uiOnboardReplay') return tourOk; if (m === 'aboutOpenLogDir') return openOk; if (m === 'aboutCopy') return copyOk ? { ok: true, chars: 321 } : null; return null; });
  await p.addInitScript(() => { window.ytp = { on: () => () => {}, send() {}, call: async (m, a) => window.__m(m, a || []) }; });
  await p.goto('file://' + path.join(__dirname, '..', 'renderer', 'settings.html') + '#about'); await p.waitForTimeout(300);
  assert.equal(await p.textContent('#pane h1'), 'Thông tin'); assert.equal(await p.locator('#soonBadge').count(), 0);
  assert.deepEqual(await p.$$eval('#aboutRows dt', ns => ns.map(n => n.textContent)), rows.map(r => r.label));
  assert.equal(await p.textContent('#aboutRows dd[data-row=dev]'), 'Savify'); assert.equal(await p.textContent('#aboutRows dd[data-row=deno]'), 'THIẾU');
  assert.ok((await p.textContent('#aboutRows dd[data-row=gpu]')).includes('NVIDIA Quadro M1200'));
  assert.deepEqual([...calls].sort(), ['aboutInfo', 'supportGet', 'updateGet'], 'mở mục chỉ gọi aboutInfo + supportGet (U19.3, chỉ đọc)');
  await p.click('#aboutOpenLog'); await p.waitForTimeout(80); assert.ok((await p.textContent('#aboutMsg')).includes('Đã mở thư mục nhật ký'));
  openOk = false; await p.click('#aboutOpenLog'); await p.waitForTimeout(80); assert.equal(await p.locator('#aboutMsg.bad').count(), 1, 'không mở được -> báo lỗi');
  await p.click('#aboutCopy'); await p.waitForTimeout(80); assert.ok((await p.textContent('#aboutMsg')).includes('321 ký tự')); assert.ok(calls.includes('aboutCopy'));
  copyOk = false; await p.click('#aboutCopy'); await p.waitForTimeout(80); assert.equal(await p.locator('#aboutMsg.bad').count(), 1, 'sao chép lỗi -> báo lỗi');
  // UX.12b-3: «Xem lại hướng dẫn»
  assert.equal(await p.textContent('#aboutTour'), 'Xem lại hướng dẫn');
  const n0 = calls.length; await p.click('#aboutTour'); await p.waitForTimeout(80);
  assert.deepEqual(calls.slice(n0), ['uiOnboardReplay'], 'bấm một lần gọi đúng một lệnh'); assert.equal(await p.locator('#aboutMsg.bad').count(), 0, 'main nhận (true) -> không báo lỗi');
  tourOk = false; await p.click('#aboutTour'); await p.waitForTimeout(80); assert.equal(await p.locator('#aboutMsg.bad').count(), 1, 'main không mở được -> báo lỗi'); assert.ok((await p.textContent('#aboutMsg')).includes('FULL'));
  assert.equal(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true, 'không tràn ngang');
  await p.setViewportSize({ width: 720, height: 460 }); await p.waitForTimeout(80); assert.equal(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true, 'không tràn ngang ở 720');
  await browser.close();
  assert.deepEqual(errors, [], errors.join(' | ')); console.log('about-ui-test: OK');
})().catch(e => { console.error(e); process.exit(1); });
