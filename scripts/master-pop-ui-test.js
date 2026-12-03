'use strict';
// GĐ15.2 — popup Master âm thanh (Chromium thật, main giả): mở bằng chuột phải / phím V, nút nhanh nối đúng lệnh có sẵn,
// Mute nhớ mức cũ, Dim = setDuck, Fade = fadeOut, khoá 🔒 vô hiệu fader, Escape + bấm ra ngoài đóng, KARAOKE không thêm nút nào.
const path = require('path'), fs = require('fs'), assert = require('assert');
const { chromium } = require('playwright');

(async () => {
  const html = fs.readFileSync(path.join(__dirname, '..', 'renderer', 'dashboard.html'), 'utf8');
  const head = html.slice(html.indexOf('<header class="top">'), html.indexOf('</header>'));

  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1920, height: 1080 } }), errors = [];
  page.on('pageerror', e => errors.push(String(e)));
  await page.addInitScript(() => {
    const handlers = {}; window.__calls = []; window.__vol = 80; window.__lock = false; window.__duck = false;
    window.__emit = (ch, d) => (handlers[ch] || []).forEach(h => h(d));
    window.__push = () => window.__emit('state', { snap: { state: 'PLAYING', nowPlaying: { itemId: 'i0', videoId: 'aaaaaaaaaaa', title: 'T', channel: 'C', thumbnailUrl: '', local: false, durationSec: 200, addedBy: 'u', status: 'PLAYING', source: 'USER' }, positionMs: 1000, durationMs: 200000, karaoke: false, netWait: false, dlVer: 0, queue: [], volume: window.__vol, masterLock: window.__lock, duck: window.__duck, fading: false },
      info: { ip: '1.1.1.1', port: 8080, qr: null, host: '', remoteConnected: false, who: null, net: { text: 'Wi-Fi', icon: 'wifi' }, cfg: { gridCols: 3, fullscreenSec: 0, qrHidden: false, maxHeight: 720, backend: 'AUTO' } }, ui: {} });
    window.ytp = {
      on: (ch, cb) => { (handlers[ch] = handlers[ch] || []).push(cb); return () => {}; }, send: () => {},
      call: async (m, a) => {
        window.__calls.push([m, a]);
        if (m === 'initial') return { cats: [], favs: [], search: { version: 1, query: '', source: 'tv', results: [], hasMore: false, page: 0, loading: false, error: null } };
        if (m === 'getMode') return 'KARAOKE';
        if (m === 'bannerInit') return { list: [], cur: null, colors: ['#ffffff'] };
        if (m === 'sfxList' || m === 'dlIds') return [];
        if (m === 'setVolume') { if (!window.__lock) window.__vol = Math.max(0, Math.min(100, a[0])); window.__push(); return window.__vol; }
        if (m === 'setDuck') { window.__duck = !!a[0]; window.__push(); return window.__duck; }
        if (m === 'setMasterLock') { window.__lock = !!a[0]; window.__push(); return window.__lock; }
        if (m === 'fadeOut') return 'start';
        return null;
      }
    };
  });
  await page.goto('file://' + path.join(__dirname, '..', 'renderer', 'dashboard.html')); await page.waitForTimeout(600);
  await page.evaluate(() => window.__push()); await page.waitForTimeout(100);
  const calls = m => page.evaluate(n => window.__calls.filter(c => c[0] === n).map(c => c[1]), m);
  const open = () => page.evaluate(() => !document.getElementById('masterPop').hidden);
  const txt = id => page.evaluate(i => document.getElementById(i).textContent, id);

  // KARAOKE y như cũ: popup ẩn, không có nút mới trên thanh trên / hàng âm lượng
  assert.equal(await open(), false, 'mới mở: popup đóng');
  assert.equal(await page.locator('#volRange ~ button, .volrow > button').count(), 2, 'hàng âm lượng vẫn chỉ 2 nút (giảm/tăng)');

  // mở bằng chuột phải, vị trí nằm gọn trong cửa sổ
  await page.click('#volRange', { button: 'right' }); await page.waitForTimeout(100);
  assert.equal(await open(), true, 'chuột phải mở popup'); assert.equal((await calls('setVolume')).length, 0, 'mở popup không đổi âm lượng');
  const box = await page.locator('#masterPop').boundingBox();
  assert.ok(box.x >= 0 && box.y >= 0 && box.x + box.width <= 1920 && box.y + box.height <= 1080, 'popup nằm trong cửa sổ: ' + JSON.stringify(box));
  assert.equal(await txt('mpVal'), '80%'); assert.equal(await page.inputValue('#mpRange'), '80', 'fader theo âm lượng hiện tại');
  const fader = await page.locator('#mpRange').boundingBox(); assert.ok(fader.height > fader.width * 3, 'fader dọc');

  // nút nhanh + fader nối đúng setVolume
  await page.click('#mpQuick .mpq[data-v="25"]'); await page.waitForTimeout(100);
  assert.deepEqual((await calls('setVolume')).pop(), [25]); assert.equal(await txt('mpVal'), '25%');
  assert.equal(await page.locator('#mpQuick .mpq.on').count(), 1, 'đúng 1 nút nhanh sáng');
  for (const v of [100, 75, 50, 0]) { await page.click('#mpQuick .mpq[data-v="' + v + '"]'); assert.deepEqual((await calls('setVolume')).pop(), [v]); }
  await page.fill('#mpRange', '60'); await page.waitForTimeout(100);
  assert.deepEqual((await calls('setVolume')).pop(), [60], 'kéo fader -> setVolume');

  // Mute nhớ mức cũ
  await page.click('#mpMute'); await page.waitForTimeout(100);
  assert.deepEqual((await calls('setVolume')).pop(), [0]); assert.ok(await page.locator('#mpMute.on').count(), 'Mute sáng');
  await page.click('#mpMute'); await page.waitForTimeout(100);
  assert.deepEqual((await calls('setVolume')).pop(), [60], 'bỏ Mute: về đúng 60%');

  // Dim = setDuck; Fade = fadeOut
  await page.click('#mpDim'); await page.waitForTimeout(100);
  assert.deepEqual((await calls('setDuck')).pop(), [true, false]); assert.ok(await page.locator('#mpDim.on').count(), 'Dim sáng khi đang hạ');
  await page.click('#mpDim'); await page.waitForTimeout(100); assert.deepEqual((await calls('setDuck')).pop(), [false, false]);
  const nf = (await calls('fadeOut')).length; await page.click('#mpFade'); await page.waitForTimeout(100);
  assert.equal((await calls('fadeOut')).length, nf + 1, 'Fade gọi fadeOut');

  // Khoá: fader + nút âm lượng bị vô hiệu, Dim/Fade vẫn dùng được
  await page.click('#mpLock'); await page.waitForTimeout(100);
  assert.deepEqual((await calls('setMasterLock')).pop(), [true]);
  assert.equal(await page.getAttribute('#mpLock', 'aria-pressed'), 'true'); assert.ok((await txt('mpLock')).includes('Đã khoá'));
  assert.equal(await page.locator('#mpRange').isDisabled(), true); assert.equal(await page.locator('#mpMute').isDisabled(), true);
  assert.equal(await page.locator('#mpQuick .mpq[data-v="50"]').isDisabled(), true); assert.equal(await page.locator('#mpDim').isDisabled(), false); assert.equal(await page.locator('#mpFade').isDisabled(), false);
  // thanh gạt chính khi khoá: không gọi setVolume, trả về đúng mức
  const nv = (await calls('setVolume')).length;
  await page.fill('#volRange', '10'); await page.waitForTimeout(100);
  assert.equal((await calls('setVolume')).length, nv, 'khoá: thanh gạt chính không gửi lệnh'); assert.equal(await page.inputValue('#volRange'), '60');
  await page.click('#mpLock'); await page.waitForTimeout(100);
  assert.deepEqual((await calls('setMasterLock')).pop(), [false]); assert.equal(await page.locator('#mpRange').isDisabled(), false, 'mở khoá: dùng lại được');

  // Escape đóng, trả focus về thanh âm lượng; mở lại bằng chuột phải; bấm ra ngoài đóng; phím V bật/tắt
  await page.keyboard.press('Escape'); await page.waitForTimeout(80);
  assert.equal(await open(), false, 'Escape đóng'); assert.equal(await page.evaluate(() => document.activeElement.id), 'volRange');
  await page.click('#volRange', { button: 'right' }); await page.waitForTimeout(80); assert.equal(await open(), true, 'chuột phải mở lại');
  await page.mouse.click(5, 540); await page.waitForTimeout(80); assert.equal(await open(), false, 'bấm ra ngoài đóng');
  await page.click('#volRange'); await page.keyboard.press('v'); await page.waitForTimeout(80); assert.equal(await open(), true, 'phím V mở');
  await page.keyboard.press('v'); await page.waitForTimeout(80); assert.equal(await open(), false, 'phím V lần nữa đóng');
  await page.click('#mpClose', { force: true, timeout: 500 }).catch(() => {});

  // ô tìm kiếm: gõ chữ v không mở popup
  await page.focus('#q'); await page.keyboard.type('v'); await page.waitForTimeout(80); assert.equal(await open(), false, 'gõ v trong ô tìm kiếm: không mở');

  assert.deepEqual(errors, [], 'không lỗi JS: ' + errors.join('|'));
  await browser.close();
  console.log('15.2 popup Master (mở/đóng, nút nhanh, Mute, Dim, Fade, khoá, phím, KARAOKE không thêm nút): giao diện đạt');
})().catch(e => { console.error(e); process.exit(1); });
