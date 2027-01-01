'use strict';
// UX.11e (Chromium thật, main giả) — mở menu ở thanh trên bằng DI CHUỘT / CHUỘT PHẢI (CHUẨN BỊ, LED ▾, Chế độ, Danh Mục, «… Thêm»).
// Kiểm: kiểu «bấm» không đổi gì · «di chuột» mở sau ~0,25 s và đóng sau ~0,4 s, lướt qua nhanh không mở, mở menu này thì đóng menu kia, đang gõ chữ không mở, bấm trái ngay sau khi tự mở KHÔNG đóng lại
// · «chuột phải» mở/đóng, Shift+chuột phải không bị chiếm · đổi kiểu từ Cài đặt có hiệu lực ngay ('ui-topbar') · KARAOKE: không mở, không chặn chuột phải (R15). Chạy: node scripts/topbar-open-ui-test.js
require('./_them-menu');
const path = require('path'), assert = require('assert');
const { chromium } = require('playwright');
const R = f => 'file://' + path.join(__dirname, '..', 'renderer', f);
(async () => {
  const browser = await chromium.launch(), errors = [], wait = (p, ms) => p.waitForTimeout(ms);
  async function dash(mode, openBy, size) {
    const page = await browser.newPage({ viewport: size || { width: 1920, height: 1080 } });
    page.on('pageerror', e => errors.push(String(e)));
    await page.addInitScript(([mode, openBy]) => {
      window.__on = {}; window.__ctx = [];
      window.ytp = {
        on: (n, f) => { (window.__on[n] = window.__on[n] || []).push(f); return () => {}; }, send: () => {},
        call: async (m, a) => {
          if (m === 'initial') return { cats: [{ name: 'Acoustic', q: 'a', custom: false }], favs: [], search: { version: 1, query: '', source: 'tv', results: [], hasMore: false, page: 0, loading: false, error: null } };
          if (m === 'getMode') return mode;
          if (m === 'bannerInit') return { list: [], cur: null, colors: ['#ffffff'] };
          if (m === 'sfxList' || m === 'dlIds') return [];
          if (m === 'getLedDrawer') return false;
          if (m === 'getUiTopbar') return { labels: true, openBy };
          if (m === 'showModeGet' || m === 'showModeSet') return { live: false, output: false, blocking: false };
          if (m === 'dlState') return { jobs: [], counts: {}, running: false, mode: 'off', dir: '', defaultDir: '', custom: false };
          if (m === 'setScreen') return a[0];
          if (m === 'getSettings') return { tvOutput: 'AUTO' };
          return null;
        }
      };
      window.addEventListener('contextmenu', e => window.__ctx.push({ id: e.target.closest('button') && e.target.closest('button').id, prevented: e.defaultPrevented }));
    }, [mode, openBy]);
    await page.goto(R('dashboard.html')); await wait(page, 700);
    return page;
  }
  const MENU = { prepBtn: 'prepPop', ledSys: 'ledSysMenu', modeBtn: 'modeMenu', catBtn: 'catMenu' };
  const isOpen = (page, btn) => page.evaluate(([b, p]) => { const pop = document.getElementById(p); return document.getElementById(b).getAttribute('aria-expanded') === 'true' && !pop.hidden; }, [btn, MENU[btn]]);
  const openSet = page => page.evaluate(m => Object.entries(m).filter(([b, p]) => document.getElementById(b).getAttribute('aria-expanded') === 'true' && !document.getElementById(p).hidden).map(x => x[0]), MENU);
  const center = async (page, id) => { const r = await page.locator('#' + id).boundingBox(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; };
  const hoverOn = async (page, id) => { const c = await center(page, id); await page.mouse.move(c.x, c.y, { steps: 4 }); };
  const away = async page => { await page.mouse.move(900, 700, { steps: 4 }); };

  // ---- 0) tĩnh: đủ nút, đủ khung
  { const page = await dash('FULL', 'click'); for (const [b, p] of Object.entries(MENU)) { assert.equal(await page.locator('#' + b).count(), 1, b); assert.equal(await page.locator('#' + p).count(), 1, p); } assert.equal(await page.evaluate(() => typeof window.ytpTopbarOpen), 'object', 'có window.ytpTopbarOpen'); await page.close(); }

  // ---- 1) FULL, kiểu «bấm»: rê chuột / chuột phải không làm gì; bấm trái vẫn mở/đóng
  {
    const page = await dash('FULL', 'click');
    await hoverOn(page, 'prepBtn'); await wait(page, 600); assert.deepEqual(await openSet(page), [], 'kiểu bấm: rê chuột không mở');
    await page.click('#prepBtn', { button: 'right' }); await wait(page, 200); assert.deepEqual(await openSet(page), [], 'kiểu bấm: chuột phải không mở');
    assert.equal(await page.locator('.ctxm').count(), 1, 'kiểu bấm: chuột phải vẫn ra menu «Ghim ra ngoài» như cũ (UX.9)'); await page.keyboard.press('Escape'); await wait(page, 150);
    await page.click('#prepBtn'); await wait(page, 200); assert.ok(await isOpen(page, 'prepBtn'), 'bấm trái mở'); await page.click('#prepBtn'); await wait(page, 200); assert.ok(!(await isOpen(page, 'prepBtn')), 'bấm trái đóng');
    await page.close();
  }

  // ---- 2) FULL, kiểu «di chuột»
  {
    const page = await dash('FULL', 'hover');
    await hoverOn(page, 'prepBtn'); await wait(page, 100); assert.ok(!(await isOpen(page, 'prepBtn')), 'chưa đủ 0,25 s: chưa mở');
    await wait(page, 450); assert.ok(await isOpen(page, 'prepBtn'), 'quá 0,25 s: mở');
    await away(page); await wait(page, 150); assert.ok(await isOpen(page, 'prepBtn'), 'rời chưa tới 0,4 s: còn mở'); await wait(page, 600); assert.ok(!(await isOpen(page, 'prepBtn')), 'rời quá 0,4 s: đóng');
    // lướt qua nhanh: không mở
    await hoverOn(page, 'modeBtn'); await wait(page, 80); await away(page); await wait(page, 700); assert.deepEqual(await openSet(page), [], 'lướt qua nhanh: không mở');
    // đi từ nút vào khung menu: không đóng
    await hoverOn(page, 'catBtn'); await wait(page, 500); assert.ok(await isOpen(page, 'catBtn'), 'Danh Mục mở');
    const pb = await page.locator('#catMenu').boundingBox(); await page.mouse.move(pb.x + pb.width / 2, pb.y + Math.min(30, pb.height / 2), { steps: 8 }); await wait(page, 900); assert.ok(await isOpen(page, 'catBtn'), 'chuột nằm trong khung menu: không đóng');
    // mở menu này thì đóng menu kia
    await hoverOn(page, 'modeBtn'); await wait(page, 600); assert.deepEqual(await openSet(page), ['modeBtn'], 'chỉ một menu mở: Chế độ (Danh Mục đã đóng)');
    await away(page); await wait(page, 800); assert.deepEqual(await openSet(page), []);
    // bấm trái ngay sau khi tự mở: KHÔNG đóng lại
    await hoverOn(page, 'prepBtn'); await wait(page, 400); assert.ok(await isOpen(page, 'prepBtn'), 'đã tự mở'); await page.mouse.down(); await page.mouse.up(); await wait(page, 150);
    assert.ok(await isOpen(page, 'prepBtn'), 'bấm trái ngay sau khi tự mở: vẫn mở');
    await wait(page, 900); await page.mouse.down(); await page.mouse.up(); await wait(page, 150); assert.ok(!(await isOpen(page, 'prepBtn')), 'bấm trái lúc sau (quá 0,8 s): đóng như thường');
    await away(page); await wait(page, 700);
    // đang gõ chữ: không tự mở
    await page.evaluate(() => { const i = document.querySelector('input[type=text],input[type=search],input:not([type])'); i.focus(); }); assert.ok(await page.evaluate(() => /INPUT/.test(document.activeElement.tagName)), 'có ô nhập đang focus');
    await hoverOn(page, 'catBtn'); await wait(page, 700); assert.deepEqual(await openSet(page), [], 'đang gõ chữ: không tự mở');
    // Esc đóng như cũ
    await page.evaluate(() => document.activeElement.blur()); await away(page); await wait(page, 200); await hoverOn(page, 'modeBtn'); await wait(page, 500); assert.ok(await isOpen(page, 'modeBtn')); await page.keyboard.press('Escape'); await wait(page, 150); assert.ok(!(await isOpen(page, 'modeBtn')), 'Esc đóng');
    assert.equal(await page.evaluate(() => window.ytpTopbarOpen.pending()) <= 1, true, 'không để hẹn giờ rác');
    await page.close();
  }

  // ---- 3) FULL, kiểu «chuột phải»
  {
    const page = await dash('FULL', 'context');
    await hoverOn(page, 'prepBtn'); await wait(page, 600); assert.deepEqual(await openSet(page), [], 'kiểu chuột phải: rê chuột không mở');
    await page.click('#prepBtn', { button: 'right' }); await wait(page, 200); assert.ok(await isOpen(page, 'prepBtn'), 'chuột phải mở');
    let ctx = await page.evaluate(() => window.__ctx.slice(-1)[0]); assert.equal(ctx.id, 'prepBtn'); assert.equal(ctx.prevented, true, 'chuột phải trên nút đã bị lấy cho việc mở menu');
    assert.equal(await page.locator('.ctxm').count(), 0, 'menu «Ghim» không hiện cùng lúc');
    await page.click('#prepBtn', { button: 'right' }); await wait(page, 200); assert.ok(!(await isOpen(page, 'prepBtn')), 'chuột phải lần nữa = đóng');
    await page.click('#catBtn', { button: 'right' }); await wait(page, 200); assert.deepEqual(await openSet(page), ['catBtn']); await page.click('#modeBtn', { button: 'right' }); await wait(page, 200); assert.deepEqual(await openSet(page), ['modeBtn'], 'mở menu khác thì đóng menu đang mở');
    await page.keyboard.press('Escape'); await wait(page, 100);
    // Shift+chuột phải: không bị chiếm
    await page.click('#prepBtn', { button: 'right', modifiers: ['Shift'] }); await wait(page, 200); assert.ok(!(await isOpen(page, 'prepBtn')), 'Shift+chuột phải: KHÔNG mở menu (nhường cho «Ghim ra ngoài»)');
    assert.equal(await page.locator('.ctxm').count(), 1, 'Shift+chuột phải: ra menu «Ghim ra ngoài»'); await page.keyboard.press('Escape'); await wait(page, 150);
    // bấm trái vẫn như cũ
    await page.click('#prepBtn'); await wait(page, 200); assert.ok(await isOpen(page, 'prepBtn'), 'bấm trái vẫn mở'); await page.close();
  }

  // ---- 4) đổi kiểu từ Cài đặt có hiệu lực ngay (sự kiện 'ui-topbar')
  {
    const page = await dash('FULL', 'click');
    await hoverOn(page, 'modeBtn'); await wait(page, 500); assert.deepEqual(await openSet(page), []);
    await page.evaluate(() => (window.__on['ui-topbar'] || []).forEach(f => f({ labels: true, openBy: 'hover' }))); assert.equal(await page.evaluate(() => window.ytpTopbarOpen.state().openBy), 'hover');
    await away(page); await wait(page, 200); await hoverOn(page, 'modeBtn'); await wait(page, 550); assert.deepEqual(await openSet(page), ['modeBtn'], 'đổi sang di chuột: có hiệu lực ngay');
    await page.evaluate(() => (window.__on['ui-topbar'] || []).forEach(f => f({ labels: true, openBy: 'click' }))); await page.keyboard.press('Escape'); await away(page); await wait(page, 700); await hoverOn(page, 'modeBtn'); await wait(page, 550); assert.deepEqual(await openSet(page), [], 'đổi lại kiểu bấm: ngừng mở khi rê chuột');
    await page.close();
  }

  // ---- 5) «… Thêm» (cửa sổ hẹp) mở được bằng di chuột
  {
    const page = await dash('SMIX', 'hover', { width: 1920, height: 1080 });
    await page.evaluate(() => { document.getElementById('clock').textContent = '21:34'; document.getElementById('netText').textContent = 'Wi-Fi 192.168.100.25'; document.getElementById('remote').textContent = 'Chờ điện thoại kết nối'; window.ytpTopbarUi.fit(); }); await wait(page, 200); const more = await page.evaluate(() => document.getElementById('tMore').getClientRects().length > 0);
    if (more) { await hoverOn(page, 'tMore'); await wait(page, 600); assert.equal(await page.evaluate(() => !document.getElementById('tMorePop').hidden), true, '«… Thêm» mở bằng di chuột'); await away(page); await wait(page, 800); assert.equal(await page.evaluate(() => document.getElementById('tMorePop').hidden), true, '«… Thêm» đóng khi rời'); }
    // S2.3: nút gọn lại nên có thể đủ chỗ, khi đó không cần «… Thêm» nhưng không được mất nút nào (R18).
    await page.evaluate(() => window.ytpCmdBar.open()); assert.ok(more || await page.evaluate(() => [...document.querySelectorAll('.tools .tbtn:not(.tmore):not(#t-dl)')].every(b => b.getBoundingClientRect().width > 0)), 'SMIX 1920: có «… Thêm» hoặc mọi nút công cụ đều hiện');
    await page.close();
  }

  // ---- 6) KARAOKE: không mở, không chặn chuột phải (R15)
  for (const openBy of ['hover', 'context']) {
    const page = await dash('KARAOKE', openBy);
    for (const b of ['catBtn', 'modeBtn']) {
      await hoverOn(page, b); await wait(page, 600); assert.deepEqual(await openSet(page), [], 'KARAOKE ' + openBy + ': rê chuột không mở ' + b); await away(page);
      await page.click('#' + b, { button: 'right' }); await wait(page, 200); assert.deepEqual(await openSet(page), [], 'KARAOKE ' + openBy + ': chuột phải không mở ' + b);
      const ctx = await page.evaluate(() => window.__ctx.slice(-1)[0]); assert.equal(ctx.id, b); assert.equal(ctx.prevented, false, 'KARAOKE: không chặn chuột phải của ' + b);
      await page.click('#' + b); await wait(page, 200); assert.ok(await isOpen(page, b), 'KARAOKE: bấm trái vẫn mở ' + b); await page.click('#' + b); await wait(page, 150);
    }
    await page.close();
  }

  await browser.close();
  assert.deepEqual(errors, [], 'không lỗi JS: ' + errors.join(' | '));
  console.log('topbar-open-ui-test: OK');
})().catch(e => { console.error(e); process.exit(1); });
