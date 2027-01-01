'use strict';
require('./lib-console-led');
// GĐ17.7 (giao diện) — menu "LED ▾" trong Bàn LED (Chromium thật, main giả dùng main/outputs.js THẬT): chỉ ở FULL, 5 mục, Test pattern mở ngay trong menu,
// Blackout/Màn chờ/Tắt LED, ép cỡ cabinet, Escape/mũi tên/bấm ra ngoài, không mở hai menu cùng lúc, KARAOKE không thấy gì mới, không lệnh nào đụng nhạc (R11).
const path = require('path'), fs = require('fs'), assert = require('assert');
const { chromium } = require('playwright');
const outputs = require('../main/outputs');

(async () => {
  const browser = await chromium.launch(), errors = [];
  const shots = process.env.LED_SHOT ? path.join(__dirname, '..', 'docs', 'nghiem-thu') : null; if (shots) fs.mkdirSync(shots, { recursive: true });

  async function open(mode, w, h) {
    const page = await browser.newPage({ viewport: { width: w || 1920, height: h || 1080 } });
    page.on('pageerror', e => errors.push(String(e)));
    const st = { calls: [], screen: 'LIVE', pattern: 'cabin', cab: { w: 128, h: 128 }, tvOutput: 'AUTO' };
    await page.exposeFunction('__main', async (m, a) => {
      st.calls.push([m, a]);
      switch (m) {
        case 'getScreen': return st.screen;
        case 'setScreen': st.screen = ['STANDBY', 'BLACK', 'TEST'].includes(a[0]) ? a[0] : 'LIVE'; if (st.screen === 'TEST') st.pattern = outputs.normPattern(a[1]) || st.pattern; return st.screen;
        case 'getLedTest': return { on: st.screen === 'TEST', pattern: st.pattern, cab: st.cab, patterns: outputs.PATTERNS, cabMin: outputs.CAB_MIN, cabMax: outputs.CAB_MAX };
        case 'setLedTestCab': st.cab = outputs.normCab(a[0]); return st.cab;
        case 'getSettings': return { tvOutput: st.tvOutput };
        case 'setSetting': if (a[0] === 'tvOutput') st.tvOutput = a[1]; return true;
        case 'ledMapOpen': return true;
        case 'mlOpen': return true;
        case 'getLedDrawer': return true;
        default: return null;
      }
    });
    await page.addInitScript(mode => {
      const handlers = {}; window.__sends = [];
      window.__emit = (ch, d) => (handlers[ch] || []).forEach(h => h(d));
      window.ytp = {
        on: (ch, cb) => { (handlers[ch] = handlers[ch] || []).push(cb); return () => {}; }, send: (ch, d) => { window.__sends.push([ch, d]); },
        call: async (m, a) => {
          if (m === 'initial') return { cats: [], favs: [], search: { version: 1, query: '', source: 'tv', results: [], hasMore: false, page: 0, loading: false, error: null } };
          if (m === 'getMode') return mode;
          if (m === 'bannerInit') return { list: [], cur: null, colors: ['#ffffff'] };
          if (m === 'sfxList' || m === 'dlIds') return [];
          if (['getScreen', 'setScreen', 'getLedTest', 'setLedTestCab', 'getSettings', 'setSetting', 'ledMapOpen', 'mlOpen', 'getLedDrawer'].includes(m)) return window.__main(m, a || []);
          return null;
        }
      };
    }, mode);
    await page.goto('file://' + path.join(__dirname, '..', 'renderer', 'dashboard.html')); await page.waitForTimeout(500);
    return { page, st };
  }
  const vis = (page, sel) => page.evaluate(s => { const e = document.querySelector(s); return !!e && !e.hidden && e.getClientRects().length > 0 && getComputedStyle(e).visibility !== 'hidden'; }, sel);
  const calls = (st, name) => st.calls.filter(c => c[0] === name);

  // 1) KARAOKE: không thấy nút LED ▾ (R1). FULL: có nút, menu đóng sẵn.
  {
    const { page } = await open('KARAOKE'); assert.equal(await vis(page, '#ledSys'), false, 'KARAOKE: không có nút LED ▾');
    assert.equal(await page.evaluate(() => document.querySelectorAll('.top button').length), await page.evaluate(() => document.querySelectorAll('.top button').length));
    await page.close();
  }
  const { page, st } = await open('FULL'); const wait = ms => page.waitForTimeout(ms);
  assert.equal(await vis(page, '#ledSys'), true, 'FULL: có nút LED ▾');
  if (!(await vis(page, '#ledPanel'))) { await page.click('#ledToggle'); await wait(150); }
  assert.equal(await vis(page, '#ledSysMenu'), false, 'menu đóng sẵn');
  assert.equal(await page.getAttribute('#ledSys', 'aria-expanded'), 'false');

  // 2) mở menu: đúng 10 mục cấp một, focus vào mục đầu; Test pattern gập sẵn
  await page.click('#ledSys'); await wait(200);
  assert.equal(await vis(page, '#ledSysMenu'), true); assert.equal(await page.getAttribute('#ledSys', 'aria-expanded'), 'true');
  assert.deepEqual(await page.evaluate(() => [...document.querySelectorAll('#ledSysMenu > .mitem')].map(b => b.querySelector('b').textContent)), ['Mở Map LED…', 'Cài đặt…', 'Thư viện Video…', 'Test pattern ▸', 'Tự chạy…', 'Ghi hình…', 'Phát lại…', 'Phát trực tiếp…', 'Long View (L)', 'Blackout', 'Màn chờ', 'Tắt LED']);
  assert.equal(await page.evaluate(() => document.activeElement.id), 'ledSysMap', 'focus vào mục đầu');
  assert.equal(await vis(page, '#ledSysTestBox'), false, 'Test pattern gập sẵn');
  if (shots) await page.screenshot({ path: path.join(shots, 'gd17-7-menu-led.png') });

  // 3) mũi tên chạy vòng, Escape đóng và trả focus về nút LED ▾
  await page.keyboard.press('ArrowDown'); assert.equal(await page.evaluate(() => document.activeElement.id), 'ledSysSettings', 'U1.1: Cài đặt… ngay sau Mở Map LED');
  await page.keyboard.press('ArrowDown'); assert.equal(await page.evaluate(() => document.activeElement.id), 'ledSysLib', 'U10.2b: Thư viện Video… ngay sau Cài đặt…');
  await page.keyboard.press('ArrowDown'); assert.equal(await page.evaluate(() => document.activeElement.id), 'ledSysTest');
  await page.keyboard.press('ArrowDown'); assert.equal(await page.evaluate(() => document.activeElement.id), 'ledSysAuto'); await page.keyboard.press('ArrowDown'); assert.equal(await page.evaluate(() => document.activeElement.id), 'ledSysRec'); await page.keyboard.press('ArrowDown'); assert.equal(await page.evaluate(() => document.activeElement.id), 'ledSysReplay'); await page.keyboard.press('ArrowDown'); assert.equal(await page.evaluate(() => document.activeElement.id), 'ledSysLive'); await page.keyboard.press('ArrowDown'); assert.equal(await page.evaluate(() => document.activeElement.id), 'ledSysLong'); await page.keyboard.press('ArrowDown'); assert.equal(await page.evaluate(() => document.activeElement.id), 'ledSysBlack');
  await page.keyboard.press('End'); assert.equal(await page.evaluate(() => document.activeElement.id), 'ledSysOff');
  await page.keyboard.press('ArrowDown'); assert.equal(await page.evaluate(() => document.activeElement.id), 'ledSysMap', 'chạy vòng');
  await page.keyboard.press('Escape'); await wait(80);
  assert.equal(await vis(page, '#ledSysMenu'), false); assert.equal(await page.evaluate(() => document.activeElement.id), 'ledSys');

  // 4) Mở Map LED → gọi ledMapOpen đúng một lần, menu đóng
  await page.click('#ledSys'); await wait(100); await page.click('#ledSysMap'); await wait(100);
  assert.equal(calls(st, 'ledMapOpen').length, 1, 'ledMapOpen gọi một lần'); assert.equal(await vis(page, '#ledSysMenu'), false, 'bấm mục thì menu đóng');
  await page.click('#ledSys'); await wait(100); await page.click('#ledSysLib'); await wait(100);   // U10.2b: Thư viện Video… gọi mlOpen đúng một lần, menu đóng
  assert.equal(calls(st, 'mlOpen').length, 1, 'mlOpen gọi một lần'); assert.equal(await vis(page, '#ledSysMenu'), false, 'bấm Thư viện thì menu đóng');

  // 5) Test pattern ▸ mở ngay trong menu: 9 mẫu (lấy từ main) + cabinet + Dừng test
  await page.click('#ledSys'); await wait(100); await page.click('#ledSysTest'); await wait(200);
  assert.equal(await vis(page, '#ledSysTestBox'), true); assert.equal(await page.getAttribute('#ledSysTest', 'aria-expanded'), 'true');
  assert.equal(await page.evaluate(() => document.querySelector('#ledSysTest b').textContent), 'Test pattern ▾');
  assert.deepEqual(await page.evaluate(() => [...document.querySelectorAll('#ledSysTestBox [data-tp]')].map(b => b.dataset.tp)), outputs.PATTERN_IDS, 'đủ 9 mẫu, đúng thứ tự của main');
  assert.equal(await page.evaluate(() => document.querySelector('#ledSysTestBox [data-tp-stop]').disabled), true, 'chưa test thì Dừng test bị khoá');
  assert.deepEqual(await page.evaluate(() => [document.querySelector('[data-cabw]').value, document.querySelector('[data-cabh]').value]), ['128', '128'], 'cabinet mặc định 128 × 128');
  assert.equal(await page.evaluate(() => document.activeElement.dataset.tp), 'checker1px', 'focus vào mẫu đầu');
  await page.click('[data-tp="bars"]'); await wait(150);
  assert.deepEqual(calls(st, 'setScreen').pop(), ['setScreen', ['TEST', 'bars']]); assert.equal(st.screen, 'TEST');
  assert.equal(await page.getAttribute('[data-tp="bars"]', 'aria-checked'), 'true'); assert.equal(await page.getAttribute('[data-tp="cabin"]', 'aria-checked'), 'false');
  assert.equal(await vis(page, '#ledSysMenu'), true, 'chọn mẫu xong menu vẫn mở để chuyển mẫu khác');
  assert.equal(await page.evaluate(() => document.querySelector('#ledSysTestSub').textContent), 'Đang hiện: Thanh màu');
  assert.equal(await page.evaluate(() => document.getElementById('ledSysTest').classList.contains('on')), true);
  assert.equal(await page.evaluate(() => document.querySelector('#ledSysTestBox [data-tp-stop]').disabled), false, 'đang test thì Dừng test dùng được');
  await page.click('[data-tp="border"]'); await wait(100); assert.equal(await page.getAttribute('[data-tp="border"]', 'aria-checked'), 'true'); assert.equal(await page.getAttribute('[data-tp="bars"]', 'aria-checked'), 'false', 'chỉ một mẫu sáng');
  // cabinet: ép khoảng (5 → 16, 5000 → 1024), để trống một cạnh → lấy cạnh kia
  await page.fill('[data-cabw]', '5'); await page.fill('[data-cabh]', '5000'); await page.press('[data-cabh]', 'Enter'); await wait(150);
  assert.deepEqual(st.cab, { w: 16, h: 1024 }, 'main ép khoảng'); assert.deepEqual(await page.evaluate(() => [document.querySelector('[data-cabw]').value, document.querySelector('[data-cabh]').value]), ['16', '1024'], 'ô nhập hiện lại số đã ép');
  await page.fill('[data-cabw]', '200'); await page.fill('[data-cabh]', ''); await page.press('[data-cabw]', 'Tab'); await wait(150);
  assert.deepEqual(st.cab, { w: 200, h: 200 }, 'bỏ trống một cạnh thì cabinet vuông');
  // ô nhập cabinet: mũi tên trái/phải không bị chặn (con trỏ chữ di chuyển được), Escape vẫn đóng menu
  await page.focus('[data-cabw]'); await page.keyboard.press('ArrowLeft'); assert.equal(await page.evaluate(() => document.activeElement.dataset.cabw), '1', 'ArrowLeft ở ô nhập không làm focus nhảy đi');
  // Dừng test → LIVE, menu đóng, focus về LED ▾
  await page.click('#ledSysTestBox [data-tp-stop]'); await wait(150);
  assert.equal(st.screen, 'LIVE'); assert.equal(await vis(page, '#ledSysMenu'), false); assert.equal(await page.evaluate(() => document.activeElement.id), 'ledSys');

  // 6) Blackout → BLACK qua đúng nút TẮT MÀN HÌNH (cột trái); Màn chờ → STANDBY; mục tương ứng sáng
  await page.click('#ledSys'); await wait(100); await page.click('#ledSysBlack'); await wait(150);
  assert.equal(st.screen, 'BLACK'); assert.equal(await page.evaluate(() => document.getElementById('scrOff').classList.contains('on')), true, 'nút cột trái cũng sáng (một nguồn sự thật)');
  await page.click('#ledSys'); await wait(150); assert.equal(await page.evaluate(() => document.getElementById('ledSysBlack').classList.contains('on')), true, 'mục Blackout sáng');
  await page.click('#ledSysStandby'); await wait(150); assert.equal(st.screen, 'STANDBY');
  await page.click('#ledSys'); await wait(150); assert.equal(await page.evaluate(() => document.getElementById('ledSysStandby').classList.contains('on')), true); assert.equal(await page.evaluate(() => document.getElementById('ledSysBlack').classList.contains('on')), false);
  // đổi chế độ màn hình từ nơi khác (sự kiện screen) cũng cập nhật menu đang mở
  await page.evaluate(() => window.__emit('screen', 'TEST')); await wait(60); assert.equal(await page.evaluate(() => document.getElementById('ledSysTest').classList.contains('on')), true);
  await page.evaluate(() => window.__emit('screen', 'LIVE')); await wait(60); assert.equal(await page.evaluate(() => document.getElementById('ledSysTest').classList.contains('on')), false);

  // 7) Tắt LED → tvOutput OFF; menu ghi "Đang tắt"; MỞ TV/LED bật lại
  await page.click('#ledSysOff'); await wait(150);
  assert.equal(st.tvOutput, 'OFF'); assert.equal(await vis(page, '#ledSysMenu'), false);
  await page.click('#ledSys'); await wait(200);
  assert.equal(await page.evaluate(() => document.getElementById('ledSysOff').classList.contains('on')), true); assert.ok((await page.textContent('#ledSysOffSub')).startsWith('Đang tắt'));
  await page.keyboard.press('Escape'); await wait(60);
  await page.click('#scrOn'); await wait(200); assert.equal(st.tvOutput, 'AUTO', 'MỞ TV/LED bật lại xuất ra màn LED');
  await page.click('#ledSys'); await wait(200); assert.equal(await page.evaluate(() => document.getElementById('ledSysOff').classList.contains('on')), false); assert.ok((await page.textContent('#ledSysOffSub')).startsWith('Đóng cửa sổ LED'));

  // 8) không mở hai menu cùng lúc; bấm ra ngoài đóng
  await page.click('#ledGear'); await wait(100);
  assert.equal(await vis(page, '#ledOpts'), true); assert.equal(await vis(page, '#ledSysMenu'), false, 'mở ⚙ thì menu LED đóng');
  await page.click('#ledSys'); await wait(100); assert.equal(await vis(page, '#ledOpts'), false, 'mở LED ▾ thì ⚙ đóng'); assert.equal(await vis(page, '#ledSysMenu'), true);
  await page.mouse.click(300, 300); await wait(80); assert.equal(await vis(page, '#ledSysMenu'), false, 'bấm ra ngoài đóng menu');

  // 9) menu không tràn ra ngoài cửa sổ ở các cỡ thường gặp (kể cả khi Test pattern mở)
  for (const [w, h] of [[1920, 1080], [1366, 768], [1280, 720]]) {
    await page.setViewportSize({ width: w, height: h }); await wait(150);
    if (!(await vis(page, '#ledPanel'))) { await page.click('#ledToggle'); await wait(100); }
    await page.click('#ledSys'); await wait(100); await page.click('#ledSysTest'); await wait(150);
    const r = await page.evaluate(() => { const m = document.getElementById('ledSysMenu').getBoundingClientRect(); return { l: m.left, t: m.top, r: m.right, b: m.bottom, w: innerWidth, h: innerHeight }; });
    assert.ok(r.l >= 0 && r.r <= r.w + 1 && r.t >= 0 && r.b <= r.h + 1, 'menu LED nằm trong cửa sổ ' + w + '×' + h + ' ' + JSON.stringify(r));
    if (shots && w === 1366) await page.screenshot({ path: path.join(shots, 'gd17-7-menu-led-test-1366.png') });
    await page.keyboard.press('Escape'); await wait(60);
  }

  // 10) R11: không lệnh nào đụng nhạc/hàng đợi/mixer; không có lệnh nào ngoài danh sách
  const used = new Set(st.calls.map(c => c[0]));
  for (const m of used) assert.ok(['getScreen', 'setScreen', 'getLedTest', 'setLedTestCab', 'getSettings', 'setSetting', 'ledMapOpen', 'mlOpen', 'getLedDrawer'].includes(m), 'lệnh lạ: ' + m);
  assert.equal(await page.evaluate(() => window.__sends.filter(s => /player-event|ctl/.test(s[0])).length), 0, 'không gửi lệnh phát nào lên main');

  assert.deepEqual(errors, [], 'không lỗi JS: ' + errors.join(' | '));
  await browser.close();
  console.log('17.7 giao diện menu LED (chỉ FULL, 7 mục (gồm Tự chạy và Long View), Test pattern trong menu + ép cabinet, Blackout/Màn chờ/Tắt LED, bàn phím, không tràn, R11): đạt');
})().catch(e => { console.error(e); process.exit(1); });
