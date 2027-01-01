'use strict';
// 21L.4 (Chromium thật) — Long View: mở/đóng bằng phím L, bấm vào thời gian, mục menu LED ▾, ✕ và Escape; số đếm ngược giảm theo position,
// tạm dừng thì đứng yên, đổi bài thì đổi tên, bài live chỉ có ELAPSED, không có bài thì ghi "Chưa phát bài nào", đổi màu cam/đỏ + công tắc,
// dùng được ở cả KARAOKE/FULL/SMIX, KHÔNG gửi lệnh nào lên main sau khi mở, không lỗi JS.
const path = require('path'), assert = require('assert');
const { chromium } = require('playwright');

async function run(browser, mode) {
  const errors = [], page = await browser.newPage({ viewport: { width: 1920, height: 1080 } });
  page.on('pageerror', e => errors.push(String(e))); page.on('dialog', d => { errors.push('dialog: ' + d.message()); d.dismiss(); });
  let warn = true; const calls = [];
  await page.exposeFunction('__main', async (m, a) => { calls.push(m); if (m === 'getLongViewWarn') return warn; if (m === 'setLongViewWarn') { warn = a[0] !== false; return warn; } return null; });
  await page.addInitScript(m => {
    const handlers = {}; window.__sends = []; window.__calls = [];
    window.__emit = (ch, d) => (handlers[ch] || []).forEach(h => h(d));
    window.__snap = (o) => window.__emit('state', { snap: Object.assign({ state: 'IDLE', nowPlaying: null, positionMs: 0, durationMs: 0, karaoke: false, netWait: false, dlVer: 0, queue: [] }, o),
      info: { ip: '1.1.1.1', port: 8080, qr: null, host: '', remoteConnected: false, who: null, net: { text: 'Wi-Fi', icon: 'wifi' }, cfg: { gridCols: 3, fullscreenSec: 0, qrHidden: false, maxHeight: 720, backend: 'AUTO' } }, ui: {} });
    window.ytp = {
      on: (ch, cb) => { (handlers[ch] = handlers[ch] || []).push(cb); return () => {}; }, send: (ch, d) => { window.__sends.push([ch, d]); },
      call: async (name, a) => {
        window.__calls.push(name);
        if (name === 'initial') return { cats: [], favs: [], search: { version: 1, query: '', source: 'tv', results: [], hasMore: false, page: 0, loading: false, error: null } };
        if (name === 'getMode') return m; if (name === 'bannerInit') return { list: [], cur: null, colors: ['#ffffff'] }; if (name === 'sfxList' || name === 'dlIds') return [];
        if (name === 'getLedDrawer') return true;
        if (name === 'getLongViewWarn' || name === 'setLongViewWarn') return window.__main(name, a || []);
        return null;
      }
    };
  }, mode);
  await page.goto('file://' + path.join(__dirname, '..', 'renderer', 'dashboard.html')); await page.waitForTimeout(500);
  const wait = ms => page.waitForTimeout(ms), open = () => page.locator('#lvPop').isVisible(), txt = id => page.locator('#' + id).textContent();
  const push = o => page.evaluate(o => window.__snap(o), o);
  const song = (pos, o) => Object.assign({ state: 'PLAYING', positionMs: pos, durationMs: 1058000, nowPlaying: { itemId: 'i0', videoId: 'aaaaaaaaaaa', title: 'Liên khúc Bolero', channel: 'C', thumbnailUrl: '', local: false, durationSec: 1058, addedBy: 'u', status: 'PLAYING', source: 'USER' } }, o || {});
  const level = () => page.locator('#lvPop').evaluate(e => e.dataset.level);

  // 1) mặc định ẨN, chưa có bài -> phím L mở, ghi "Chưa phát bài nào"
  await push({}); await wait(80);
  assert.equal(await open(), false, mode + ': mặc định ẩn');
  await page.keyboard.press('l'); await wait(80);
  assert.equal(await open(), true, mode + ': phím L mở'); assert.equal(await txt('lvTitle'), 'Chưa phát bài nào');
  assert.equal(await txt('lvRemain'), '--:--'); assert.equal(await txt('lvTotal'), '--:--'); assert.equal(await txt('lvElapsed'), '00:00');
  await page.keyboard.press('L'); await wait(60); assert.equal(await open(), false, mode + ': phím L bật/tắt');

  // 2) ví dụ trong ảnh KLED: 17:38, đã phát 4:06 -> còn -13:32; số giảm theo position; đổi bài thì đổi tên
  await push(song(246000)); await page.keyboard.press('l'); await wait(80);
  assert.deepEqual([await txt('lvTitle'), await txt('lvTotal'), await txt('lvElapsed'), await txt('lvRemain')], ['Liên khúc Bolero', '17:38', '04:06', '-13:32']);
  assert.equal(await level(), 'ok'); assert.ok(Math.abs(parseFloat(await page.locator('#lvFill').evaluate(e => e.style.width)) - 246000 * 100 / 1058000) < 0.001, 'thanh tiến trình đúng tỉ lệ');
  await push(song(247000)); await wait(50); assert.equal(await txt('lvRemain'), '-13:31'); assert.equal(await txt('lvElapsed'), '04:07');
  // tạm dừng: số đứng yên (main gửi lại cùng vị trí)
  await push(song(247000, { state: 'PAUSED' })); await wait(50); await push(song(247000, { state: 'PAUSED' })); await wait(50);
  assert.equal(await txt('lvRemain'), '-13:31'); assert.equal(await open(), true);
  await push(song(10000, { nowPlaying: { itemId: 'i1', videoId: 'bbbbbbbbbbb', title: 'Bài mới', channel: 'C', thumbnailUrl: '', local: false, durationSec: 1058, addedBy: 'u', status: 'PLAYING', source: 'USER' } })); await wait(50);
  assert.equal(await txt('lvTitle'), 'Bài mới');

  // 3) màu: còn 30 s cam, còn 10 s đỏ; công tắc tắt thì không đổi màu
  await push(song(1058000 - 30000)); await wait(50); assert.equal(await level(), 'warn');
  const col = id => page.locator(id).evaluate(e => getComputedStyle(e).color);
  assert.notEqual(await col('#lvRemain'), await page.evaluate(() => getComputedStyle(document.body).color), mode + ': số đổi màu khi warn');
  await push(song(1058000 - 10000)); await wait(50); assert.equal(await level(), 'crit'); assert.equal(await txt('lvRemain'), '-00:10');
  await push(song(1058000 - 9000)); await wait(50); assert.equal(await txt('lvRemain'), '-00:09', 'số vẫn đọc được ở mức đỏ');

  // 4) bài live (không biết thời lượng): chỉ ELAPSED, không đổi màu
  await push(song(65000, { durationMs: 0 })); await wait(50);
  assert.deepEqual([await txt('lvTotal'), await txt('lvElapsed'), await txt('lvRemain'), await level()], ['--:--', '01:05', '--:--', 'ok']);
  assert.equal(await page.locator('#lvPop').evaluate(e => e.classList.contains('live')), true);

  // 5) đóng: ✕, Escape (Escape KHÔNG làm gì khác); mở lại bằng bấm vào thời gian #tl và #tr
  await page.click('#lvClose'); await wait(60); assert.equal(await open(), false, mode + ': ✕ đóng');
  await push(song(100000)); await page.click('#tl'); await wait(60); assert.equal(await open(), true, mode + ': bấm thời gian bên trái mở');
  await page.keyboard.press('Escape'); await wait(60); assert.equal(await open(), false, mode + ': Escape đóng');
  await page.click('#tr'); await wait(60); assert.equal(await open(), true, mode + ': bấm thời gian bên phải mở');
  await page.keyboard.press('Escape'); await wait(60); assert.equal(await open(), false);

  // 6) đang gõ vào ô nhập thì phím L là chữ L, không mở
  const inp = page.locator('input[type=text], input:not([type]), textarea').first();
  if (await inp.count() && await inp.isVisible()) { await inp.focus(); await page.keyboard.press('l'); await wait(60); assert.equal(await open(), false, mode + ': gõ chữ l không mở Long View'); await inp.evaluate(e => e.blur()); }
  // Ctrl+L / Shift+L không mở
  await page.keyboard.press('Control+l'); await wait(40); assert.equal(await open(), false); await page.keyboard.press('Shift+L'); await wait(40); assert.equal(await open(), false);

  // 7) mục menu LED ▾ chỉ có ở FULL
  if (mode === 'FULL') {
    await page.click('#ledSys'); await wait(80); assert.equal(await page.locator('#ledSysLong').isVisible(), true);
    await page.click('#ledSysLong'); await wait(80); assert.equal(await open(), true, 'mục menu mở Long View'); assert.equal(await page.locator('#ledSysMenu').isVisible(), false, 'menu đóng lại');
    await page.keyboard.press('Escape'); await wait(60); assert.equal(await open(), false);
    // công tắc trong ⚙: tắt thì còn 5 giây vẫn không đổi màu
    await page.click('#ledGear'); await wait(80); assert.equal(await page.locator('#ledLvWarn').getAttribute('aria-checked'), 'true');
    // menu ⚙ không tràn khỏi cửa sổ (cuộn bên trong): đầu menu không âm, đáy không vượt nút ⚙; cửa sổ thấp hơn vẫn đạt
    for (const h of [1080, 768, 600]) {
      await page.setViewportSize({ width: 1920, height: h }); await wait(80);
      const g = await page.evaluate(() => { const m = document.getElementById('ledOpts').getBoundingClientRect(), b = document.getElementById('ledGear').getBoundingClientRect(); return { top: m.top, bottom: m.bottom, gear: b.top, ov: getComputedStyle(document.getElementById('ledOpts')).overflowY }; });
      assert.ok(g.top >= 0 && (g.bottom <= g.gear || (await page.evaluate(() => document.body.classList.contains('console')) && g.bottom <= h)),   // S11.7l: menu nổi bên trái cột
         'menu ⚙ nằm trong cửa sổ cao ' + h + ': ' + JSON.stringify(g)); assert.equal(g.ov, 'auto');
      await page.locator('#ledLvWarn').scrollIntoViewIfNeeded(); const t = await page.locator('#ledLvWarn').evaluate(e => e.getBoundingClientRect().top); assert.ok(t >= 0, 'công tắc Long View với tới được ở cửa sổ cao ' + h);
    }
    await page.setViewportSize({ width: 1920, height: 1080 }); await wait(80);
    await page.click('#ledLvWarn'); await wait(120); assert.equal(await page.locator('#ledLvWarn').getAttribute('aria-checked'), 'false'); assert.equal(warn, false);
    await page.keyboard.press('Escape'); await wait(60);
    await push(song(1058000 - 5000)); await page.keyboard.press('l'); await wait(80); assert.equal(await level(), 'ok', 'tắt công tắc: không đổi màu'); assert.equal(await txt('lvRemain'), '-00:05');
    await page.keyboard.press('Escape'); await wait(60);
  }

  // 8) KHÔNG gửi lệnh nào lên main khi mở/đóng/đếm (chỉ đọc snap): chụp số lệnh rồi thao tác lại
  await push(song(200000)); await wait(50);
  const c0 = await page.evaluate(() => [window.__calls.filter(c => !['setUiUsage', 'tv2State', 'sysmon', 'kmixFpsGet', 'projectState'].includes(Array.isArray(c) ? c[0] : c)).length, window.__sends.length]);
  await page.keyboard.press('l'); await wait(60);
  for (let p = 201000; p <= 205000; p += 1000) { await push(song(p)); await wait(20); }
  await page.keyboard.press('Escape'); await wait(60); await page.click('#tl'); await wait(60); await page.click('#lvClose'); await wait(60);
  const c1 = await page.evaluate(() => [window.__calls.filter(c => !['setUiUsage', 'tv2State', 'sysmon', 'kmixFpsGet', 'projectState'].includes(Array.isArray(c) ? c[0] : c)).length, window.__sends.length]);
  assert.deepEqual(c1, c0, mode + ': mở/đóng/đếm Long View không gọi bridge.call/send nào');

  // 9) thanh tua vẫn là chỗ tua (bấm #bar không mở Long View)
  await page.click('#bar', { position: { x: 20, y: 3 }, force: true }).catch(() => {}); await wait(60); assert.equal(await open(), false, mode + ': bấm thanh tua không mở Long View');
  assert.deepEqual(errors, [], mode + ': không lỗi JS: ' + errors.join(' | '));
  await page.close();
}

(async () => {
  const browser = await chromium.launch();
  try { for (const m of ['FULL', 'KARAOKE', 'SMIX']) await run(browser, m); } finally { await browser.close(); }
  console.log('21L.4 Long View (giao diện thật, cả 3 chế độ): phím L, bấm thời gian, menu LED ▾, ✕/Escape, đếm ngược giảm theo position, tạm dừng đứng yên, đổi bài, live, cam/đỏ + công tắc, không gửi lệnh lên main: đạt');
})().catch(e => { console.error(e); process.exit(1); });
