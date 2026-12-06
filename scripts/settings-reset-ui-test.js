'use strict';
// UX.5b (Chromium thật) — «Về mặc định» đã chuyển từ ⚙ Bàn LED sang Cài đặt → Dự án (Tầng 3):
// (A) trang Cài đặt mục project: nút bấm 2 lần (lần 1 đỏ + «Bấm lần nữa», 3 giây tự bỏ, rời mục cũng bỏ), lần 2 mới gọi settingsReset đúng 1 lần,
//     thông báo đúng từng kết quả (đã đặt lại / không có gì / Huỷ im lặng / bận / sao lưu lỗi / lỗi lạ), bấm dồn không gọi hai lần, bàn phím, không tràn ngang;
// (B) cửa sổ chính: #ledReset không còn, ⚙ Bàn LED không có chữ «Về mặc định», lệnh «reset-defaults» mở thẳng Cài đặt → Dự án, event 'settings-reset' vẫn làm ⚙ đọc lại.
const path = require('path'), assert = require('assert');
const { chromium } = require('playwright');
const R = f => 'file://' + path.join(__dirname, '..', 'renderer', f);
(async () => {
  const browser = await chromium.launch(), errors = [];
  const wait = (p, ms) => p.waitForTimeout(ms);
  const vis = (page, sel) => page.evaluate(s => { const e = document.querySelector(s); return !!e && !e.hidden && e.getClientRects().length > 0 && getComputedStyle(e).visibility !== 'hidden'; }, sel);

  // ---- A) trang Cài đặt, mục project
  {
    const page = await browser.newPage({ viewport: { width: 980, height: 640 } });
    page.on('pageerror', e => errors.push(String(e))); page.on('dialog', d => { errors.push('dialog: ' + d.message()); d.dismiss(); });
    const calls = []; let next = null, gate = 0;
    await page.exposeFunction('__m', async (m, a) => { calls.push([m, ...(a || [])]); if (m === 'settingsReset') { if (gate) await new Promise(r => setTimeout(r, gate)); if (next === 'THROW') throw new Error('x'); return next; } return null; });
    await page.addInitScript(() => { window.ytp = { on: () => () => {}, send() {}, call: async (m, a) => window.__m(m, a || []) }; });
    await page.goto(R('settings.html') + '#project'); await wait(page, 200);
    const resets = () => calls.filter(c => c[0] === 'settingsReset').length;
    const txt = () => page.textContent('#projReset'), sub = () => page.textContent('#projResetSub'), msg = () => page.textContent('#projMsg');
    const warn = () => page.locator('#projReset').evaluate(e => e.classList.contains('warn'));
    const two = async () => { await page.click('#projReset'); await wait(page, 50); await page.click('#projReset'); await wait(page, 200); };

    assert.equal(await page.textContent('#pane h1'), 'Dự án'); assert.equal(await page.locator('#soonBadge').count(), 0, 'có nội dung thật');
    assert.equal(await page.locator('#tab-project .soon').count(), 0); assert.equal(await page.getAttribute('#tab-project', 'aria-selected'), 'true');
    assert.equal(await txt(), 'Về mặc định'); assert.equal(await warn(), false); assert.deepEqual(calls.filter(c => c[0] === 'settingsReset'), [], 'mở mục không tự đặt lại'); assert.ok(calls.every(c => ['projectUndoInfo', 'projectRecent', 'getProjectPack'].includes(c[0])), 'mở mục chỉ ĐỌC trạng thái (UX.5c), không ghi gì');
    assert.ok((await sub()).includes('hỏi xác nhận') && (await sub()).includes('Map LED'), 'chú thích nói rõ việc gì được/không được đụng');
    // lần 1: chỉ lên đỏ
    await page.click('#projReset'); await wait(page, 80);
    assert.equal(resets(), 0, 'lần 1 chưa gọi main'); assert.equal(await warn(), true); assert.equal(await txt(), 'Về mặc định? Bấm lần nữa'); assert.ok((await sub()).includes('Bấm lần nữa'));
    // 3 giây tự bỏ
    await wait(page, 3150); assert.equal(await warn(), false); assert.equal(await txt(), 'Về mặc định'); assert.equal(resets(), 0);
    // lần 1 rồi đổi mục rồi quay lại: không còn đỏ
    await page.click('#projReset'); await wait(page, 60); assert.equal(await warn(), true);
    await page.click('#tab-about'); await wait(page, 100); await page.click('#tab-project'); await wait(page, 100);
    assert.equal(await warn(), false, 'rời mục là bỏ'); await page.click('#projReset'); await wait(page, 150); assert.equal(resets(), 0, 'bấm 1 lần ở lần vào sau vẫn chưa gọi main'); await wait(page, 3150);
    // lần 2: gọi main đúng 1 lần, báo từng kết quả
    next = { ok: true, changed: 6, backup: true }; calls.length = 0; await two();
    assert.equal(resets(), 1); assert.equal(await msg(), 'Đã đưa 6 cài đặt về mặc định (cài đặt cũ lưu ở settings.backup.json)'); assert.equal(await warn(), false, 'xong thì nút về bình thường'); assert.equal(await page.locator('#projMsg.bad').count(), 0);
    next = { ok: true, changed: 0, nothing: true }; await two(); assert.equal(await msg(), 'Cài đặt đang là mặc định, không có gì để đặt lại');
    next = { ok: false, reason: 'CANCEL' }; await two(); assert.equal(await msg(), '', 'Huỷ: im lặng'); assert.equal(await page.locator('#projMsg.bad').count(), 0);
    next = { ok: false, reason: 'BUSY' }; await two(); assert.equal(await msg(), 'Đang đặt lại, đợi một chút'); assert.equal(await page.locator('#projMsg.bad').count(), 1);
    next = { ok: false, reason: 'BACKUP' }; await two(); assert.ok((await msg()).includes('sao lưu')); assert.equal(await page.locator('#projMsg.bad').count(), 1);
    next = 'THROW'; await two(); assert.equal(await msg(), 'Không thực hiện được, thử lại');
    next = null; await two(); assert.equal(await msg(), 'Không thực hiện được, thử lại');
    // bấm dồn khi đang đặt lại: chỉ 1 lần
    next = { ok: true, changed: 1, backup: true }; gate = 400; calls.length = 0;
    await page.click('#projReset'); await wait(page, 40); await page.click('#projReset'); await wait(page, 40);
    await page.click('#projReset'); await wait(page, 40); await page.click('#projReset'); await wait(page, 700);
    assert.equal(resets(), 1, 'đang đặt lại thì bấm tiếp bị bỏ'); gate = 0;
    // bàn phím: Enter lần 1 cũng chỉ lên đỏ, lần 2 mới gọi
    calls.length = 0; await page.locator('#projReset').focus(); await page.keyboard.press('Enter'); await wait(page, 60);
    assert.equal(await warn(), true); assert.equal(resets(), 0); await page.keyboard.press('Enter'); await wait(page, 200); assert.equal(resets(), 1);
    // không tràn ngang ở 720×460
    await page.setViewportSize({ width: 720, height: 460 }); await wait(page, 100);
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1), true, 'không tràn ngang');
    await page.close();
  }

  // ---- B) cửa sổ chính
  {
    const page = await browser.newPage({ viewport: { width: 1920, height: 1080 } });
    page.on('pageerror', e => errors.push(String(e))); page.on('dialog', d => { errors.push('dialog: ' + d.message()); d.dismiss(); });
    const calls = [];
    await page.exposeFunction('__m', async (m, a) => { calls.push([m, ...(a || [])]); switch (m) { case 'getLedAutoK': return false; case 'getProjectPack': return true; case 'getLedQuick': return { fx: 'cut', sec: 1, ftb: 1 }; case 'projectRecent': return []; case 'projectUndoInfo': return { has: false }; default: return null; } });
    await page.addInitScript(() => {
      const handlers = {}; window.__emit = (ch, d) => (handlers[ch] || []).forEach(h => h(d));
      window.ytp = { on: (ch, cb) => { (handlers[ch] = handlers[ch] || []).push(cb); return () => {}; }, send() {},
        call: async (m, a) => {
          if (m === 'initial') return { cats: [], favs: [], search: { version: 1, query: '', source: 'tv', results: [], hasMore: false, page: 0, loading: false, error: null } };
          if (m === 'getMode') return 'FULL'; if (m === 'bannerInit') return { list: [], cur: null, colors: ['#ffffff'] }; if (m === 'sfxList' || m === 'dlIds') return [];
          if (m === 'getLedDrawer') return true;
          return window.__m(m, a || []);
        } };
    });
    await page.goto(R('dashboard.html')); await wait(page, 500);
    assert.equal(await page.locator('#ledReset').count(), 0, 'nút Về mặc định đã rời ⚙ Bàn LED');
    await page.click('#ledGear'); await wait(page, 100);
    assert.equal(await vis(page, '#ledOpts'), true); assert.ok(!(await page.textContent('#ledOpts')).includes('Về mặc định'), '⚙ Bàn LED không còn chữ «Về mặc định»');
    for (const id of ['ledProjSave', 'ledProjOpen', 'ledProjUndo', 'ledProjPack']) assert.equal(await page.locator('#' + id).count(), 0, 'UX.5d: #' + id + ' đã rời ⚙ Bàn LED');
    await page.keyboard.press('Escape'); await wait(page, 80);
    // lệnh reset-defaults: mở thẳng Cài đặt → Dự án
    calls.length = 0;
    const ran = await page.evaluate(() => { const c = window.ytpCmds; if (!c) return 'no-registry'; const cmd = c.get ? c.get('reset-defaults') : null; if (!cmd) return 'no-cmd'; cmd.run({ mode: 'FULL' }); return 'ok'; });
    assert.equal(ran, 'ok'); await wait(page, 100);
    assert.deepEqual(calls.filter(c => c[0] === 'settingsOpen'), [['settingsOpen', 'project']], 'lệnh mở Cài đặt đúng mục Dự án, đúng một lần');
    assert.equal(calls.filter(c => c[0] === 'settingsReset').length, 0, 'mở Cài đặt không tự đặt lại');
    // event settings-reset vẫn làm ⚙ đọc lại
    calls.length = 0; await page.evaluate(() => window.__emit('settings-reset', {})); await wait(page, 150);
    assert.ok(calls.some(c => c[0] === 'getLedQuick'), 'settings-reset: ⚙ đọc lại mặc định mới');
    await page.close();
  }

  await browser.close();
  assert.deepEqual(errors, [], 'không lỗi JS / hộp thoại lạ: ' + errors.join(' | '));
  console.log('settings-reset-ui-test: OK (UX.5b: Về mặc định ở Cài đặt → Dự án)');
})().catch(e => { console.error(e); process.exit(1); });
