'use strict';
// GĐ20.6 (Chromium thật) — nút "Về mặc định" trong ⚙ Bàn LED: bấm 2 lần như xoá bộ bài (lần 1 chỉ đổi nút đỏ + chữ "Bấm lần nữa", 3 giây tự bỏ, đóng menu cũng bỏ),
// lần 2 mới gọi settingsReset (đúng 1 lần), thông báo đúng cho từng kết quả (đã đặt lại / không có gì / Huỷ im lặng / sao lưu lỗi / lỗi lạ), sự kiện settings-reset làm ⚙ đọc lại mặc định mới,
// bấm dồn không gọi hai lần, bàn phím (Escape đóng và bỏ), không đụng nhạc, không lỗi JS.
const path = require('path'), assert = require('assert');
const { chromium } = require('playwright');

(async () => {
  const browser = await chromium.launch(), errors = [], calls = [];
  const page = await browser.newPage({ viewport: { width: 1920, height: 1080 } });
  page.on('pageerror', e => errors.push(String(e))); page.on('dialog', d => { errors.push('dialog: ' + d.message()); d.dismiss(); });
  let next = null, autoK = false, pack = true, qfx = 'cut', resetGate = null;
  await page.exposeFunction('__main', async (m, a) => {
    calls.push(m);
    switch (m) {
      case 'settingsReset': { if (resetGate) await new Promise(r => setTimeout(r, resetGate)); if (next === 'THROW') throw new Error('x'); return next; }
      case 'getLedAutoK': return autoK;
      case 'getProjectPack': return pack;
      case 'getLedQuick': return { fx: qfx, sec: 1, ftb: 1 };
      case 'projectRecent': return []; case 'projectUndoInfo': return { has: false };
      default: return null;
    }
  });
  await page.addInitScript(() => {
    const handlers = {}; window.__sends = [];
    window.__emit = (ch, d) => (handlers[ch] || []).forEach(h => h(d));
    window.ytp = {
      on: (ch, cb) => { (handlers[ch] = handlers[ch] || []).push(cb); return () => {}; }, send: (ch, d) => { window.__sends.push([ch, d]); },
      call: async (m, a) => {
        if (m === 'initial') return { cats: [], favs: [], search: { version: 1, query: '', source: 'tv', results: [], hasMore: false, page: 0, loading: false, error: null } };
        if (m === 'getMode') return 'FULL'; if (m === 'bannerInit') return { list: [], cur: null, colors: ['#ffffff'] }; if (m === 'sfxList' || m === 'dlIds') return [];
        if (m === 'getLedDrawer') return true;
        if (['settingsReset', 'getLedAutoK', 'getProjectPack', 'getLedQuick', 'projectRecent', 'projectUndoInfo'].includes(m)) return window.__main(m, a || []);
        return null;
      }
    };
  });
  await page.goto('file://' + path.join(__dirname, '..', 'renderer', 'dashboard.html')); await page.waitForTimeout(500);
  const wait = ms => page.waitForTimeout(ms), vis = sel => page.locator(sel).isVisible();
  const gear = async () => { await page.click('#ledGear'); await wait(80); };
  const txt = () => page.locator('#ledReset b').textContent(), sub = () => page.locator('#ledResetSub').textContent(), warn = () => page.locator('#ledReset').evaluate(e => e.classList.contains('warn'));
  const resets = () => calls.filter(c => c === 'settingsReset').length;
  const toast = () => page.locator('#toast').textContent();

  // 1) trạng thái ban đầu
  await gear(); assert.equal(await vis('#ledReset'), true); assert.equal(await txt(), 'Về mặc định'); assert.equal(await warn(), false);
  assert.ok((await sub()).includes('Không đụng bộ bài'), 'dòng phụ nói rõ không đụng dữ liệu');
  assert.ok((await page.locator('#ledReset').getAttribute('title')).includes('hỏi xác nhận')); assert.ok((await page.locator('#ledReset').getAttribute('class')).includes('nav'), 'class nav để mũi tên di chuyển được');
  assert.equal(await page.locator('#ledReset').getAttribute('role'), 'menuitem');
  // 2) bấm lần 1: chỉ lên đỏ, KHÔNG gọi main, menu còn mở
  await page.click('#ledReset'); await wait(80); assert.equal(resets(), 0, 'lần 1 chưa gọi main'); assert.equal(await warn(), true); assert.equal(await txt(), 'Về mặc định? Bấm lần nữa'); assert.ok((await sub()).includes('xác nhận')); assert.equal(await vis('#ledOpts'), true);
  // 3) 3 giây không bấm: tự bỏ
  await wait(3200); assert.equal(await warn(), false, '3 giây tự bỏ'); assert.equal(await txt(), 'Về mặc định'); assert.equal(resets(), 0);
  // 4) lên đỏ rồi đóng menu bằng Escape: lần mở sau là nút thường (không bấm 1 lần mà dính luôn)
  await page.click('#ledReset'); await wait(60); assert.equal(await warn(), true); await page.keyboard.press('Escape'); await wait(80); assert.equal(await vis('#ledOpts'), false);
  await gear(); assert.equal(await warn(), false, 'đóng menu thì bỏ trạng thái đỏ'); assert.equal(await txt(), 'Về mặc định');
  await page.click('#ledReset'); await wait(60); await page.keyboard.press('Escape'); await wait(80); await gear(); await page.click('#ledReset'); await wait(150); assert.equal(resets(), 0, 'bấm 1 lần ở lần mở sau vẫn chỉ là lần 1');
  await page.keyboard.press('Escape'); await wait(80);
  // 5) bấm 2 lần: gọi đúng 1 lần, menu đóng, báo kết quả
  const before = await page.evaluate(() => window.__sends.length);
  next = { ok: true, changed: 6, backup: true }; calls.length = 0; await gear(); await page.click('#ledReset'); await wait(60); await page.click('#ledReset'); await wait(250);
  assert.equal(resets(), 1, 'lần 2 gọi settingsReset đúng 1 lần'); assert.equal(await vis('#ledOpts'), false, 'menu đóng'); assert.equal(await toast(), 'Đã đưa 6 cài đặt về mặc định (cài đặt cũ lưu ở settings.backup.json)');
  // 6) các kết quả khác
  const two = async () => { await gear(); await page.click('#ledReset'); await wait(60); await page.click('#ledReset'); await wait(250); };
  next = { ok: true, changed: 0, nothing: true }; await two(); assert.equal(await toast(), 'Cài đặt đang là mặc định, không có gì để đặt lại');
  await page.evaluate(() => { document.getElementById('toast').textContent = 'giữ'; });
  next = { ok: false, reason: 'CANCEL' }; await two(); assert.equal(await toast(), 'giữ', 'Huỷ ở hộp xác nhận: im lặng, không báo gì');
  next = { ok: false, reason: 'BACKUP' }; await two(); assert.equal(await toast(), 'Không tạo được bản sao lưu nên chưa đặt lại (kiểm tra quyền ghi, ổ đĩa đầy)');
  next = { ok: false, reason: 'BUSY' }; await two(); assert.equal(await toast(), 'Đang đặt lại, đợi một chút');
  next = 'THROW'; await two(); assert.equal(await toast(), 'Không thực hiện được, thử lại');
  next = { ok: true, changed: 2, backup: false }; await two(); assert.equal(await toast(), 'Đã đưa 2 cài đặt về mặc định');
  // 7) bấm dồn khi đang chạy: chỉ 1 lần gọi
  resetGate = 400; next = { ok: true, changed: 1, backup: true }; calls.length = 0; await gear(); await page.click('#ledReset'); await wait(60); await page.click('#ledReset'); await wait(60);
  await gear(); await page.click('#ledReset'); await wait(60); await page.click('#ledReset'); await wait(600); assert.equal(resets(), 1, 'đang đặt lại thì bấm tiếp bị bỏ'); resetGate = null;
  // 8) sự kiện settings-reset: ⚙ đọc lại giá trị mới (mặc định: Tự về Karaoke bật, Gói file tắt, Quick Play theo T-Bar)
  autoK = false; pack = true; await page.evaluate(() => window.__emit('settings-reset', {})); await wait(200); await gear();
  assert.equal(await page.locator('#ledAutoK').getAttribute('aria-checked'), 'false'); assert.equal(await page.locator('#ledProjPack').getAttribute('aria-checked'), 'true'); assert.equal(await page.locator('#ledOpts [data-qfx="cut"]').getAttribute('aria-checked'), 'true', 'trước khi đặt lại: Quick Play đang là Cut');
  await page.keyboard.press('Escape'); await wait(60);
  autoK = true; pack = false; qfx = 'tbar'; calls.length = 0; await page.evaluate(() => window.__emit('settings-reset', {})); await wait(250);
  for (const m of ['getLedAutoK', 'getProjectPack', 'getLedQuick']) assert.ok(calls.includes(m), 'đọc lại ' + m);
  await gear(); assert.equal(await page.locator('#ledAutoK').getAttribute('aria-checked'), 'true', 'Tự về Karaoke về BẬT'); assert.equal(await page.locator('#ledProjPack').getAttribute('aria-checked'), 'false', 'Gói file về TẮT');
  assert.equal(await page.locator('#ledOpts [data-qfx="tbar"]').getAttribute('aria-checked'), 'true', 'Quick Play về theo T-Bar'); assert.equal(await page.locator('#ledOpts [data-qfx="cut"]').getAttribute('aria-checked'), 'false');
  // 9) bàn phím: mũi tên tới được nút, Enter lần 1 lên đỏ
  await page.keyboard.press('Escape'); await wait(60); await gear(); await page.locator('#ledReset').focus(); await page.keyboard.press('Enter'); await wait(60); assert.equal(await warn(), true, 'Enter ở lần 1 cũng chỉ lên đỏ'); await page.keyboard.press('Escape'); await wait(60);
  // 10) không đụng nhạc, không lỗi JS
  assert.equal(await page.evaluate(() => window.__sends.filter(m => m[0] === 'player-event' && m[1].kind !== 'pos').length), 0, 'không phát lệnh nhạc');
  assert.ok(!calls.some(c => /^(next|pause|stop|setVolume|changeVolume|setScreen)/.test(c)), 'không gọi lệnh nhạc/âm lượng/màn hình');
  assert.deepEqual(errors, [], 'không lỗi JS: ' + errors.join(' | '));
  await browser.close();
  console.log('20.6 giao diện Về mặc định (bấm 2 lần, 3 giây tự bỏ, đóng menu thì bỏ, chỉ gọi 1 lần, thông báo từng kết quả, Huỷ im lặng, bấm dồn bị chặn, đọc lại ⚙ sau settings-reset, bàn phím, không đụng nhạc): đạt');
})().catch(e => { console.error(e); process.exit(1); });
