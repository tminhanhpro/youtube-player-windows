'use strict';
// GĐ13.8 — nút ⚙ trong ngăn Bàn LED: menu "Tự về Karaoke khi có bài mới" (đọc/ghi tuỳ chọn, bàn phím, Escape, bấm ra ngoài, không nuốt phím Space của nhạc, không tràn) + bài mới thật sự đưa LED về Karaoke.
const path = require('path'), http = require('http'), assert = require('assert'), fs = require('fs');
require('./lib-old-layout');
const { chromium } = require('playwright');
const { Mixer, normClip } = require('../main/mixer');

const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8DwHwAFBQIAX8jx0gAAAABJRU5ErkJggg==', 'base64');

(async () => {
  const srv = http.createServer((q, r) => { r.writeHead(200, { 'content-type': 'image/png' }); r.end(PNG); });
  await new Promise(r => srv.listen(0, '127.0.0.1', r));
  const url = 'http://127.0.0.1:' + srv.address().port + '/c.png';
  const browser = await chromium.launch(), errors = [];
  const shots = process.env.LED_SHOT ? path.join(__dirname, '..', 'docs', 'nghiem-thu') : null; if (shots) fs.mkdirSync(shots, { recursive: true });
  const holder = {}, calls = []; let autoK = true;
  const mixer = new Mixer(cmd => { if (holder.page) holder.page.evaluate(c => window.__emit('mixer', c), cmd).catch(() => {}); });
  const page = await browser.newPage({ viewport: { width: 1920, height: 1080 } }); holder.page = page;
  page.on('pageerror', e => errors.push(String(e)));
  await page.exposeFunction('__main', async (m, a) => {
    calls.push([m, a]);
    switch (m) {
      case 'mixerSync': return mixer.syncCmd();
      case 'getLedDrawer': return true;
      case 'getLedAutoK': return autoK;
      case 'setLedAutoK': autoK = a[0] !== false; return autoK;
      case 'ledPickClip': return mixer.doPreview(normClip({ id: 'k_thu', name: 'Clip thử', kind: 'image', path: 'x', url }));
      case 'mixerCut': return mixer.cut(a[0]);
      case 'mixerTake': return mixer.take(a[0], a[1]);
      case 'mixerToK': return mixer.toK(a[0]);
      case 'mixerSetTrans': return mixer.setTrans(a[0]);
      default: return null;
    }
  });
  await page.addInitScript(() => {
    const handlers = {};
    window.__emit = (ch, d) => (handlers[ch] || []).forEach(h => h(d));
    window.ytp = {
      on: (ch, cb) => { (handlers[ch] = handlers[ch] || []).push(cb); return () => {}; }, send: () => {},
      call: async (m, a) => {
        if (m === 'initial') return { cats: [], favs: [], search: { version: 1, query: '', source: 'tv', results: [], hasMore: false, page: 0, loading: false, error: null } };
        if (m === 'getMode') return 'FULL';
        if (m === 'bannerInit') return { list: [], cur: null, colors: ['#ffffff'] };
        if (m === 'sfxList' || m === 'dlIds') return [];
        if (['mixerSync', 'getLedDrawer', 'getLedAutoK', 'setLedAutoK', 'ledPickClip', 'mixerCut', 'mixerTake', 'mixerToK', 'mixerFtb', 'mixerSetTrans', 'mixerTbar'].includes(m)) return window.__main(m, a || []);
        window.__other = (window.__other || []).concat([m]);   // mọi lệnh khác (pause, resume...) để kiểm không bị gọi nhầm
        return null;
      }
    };
  });
  await page.goto('file://' + path.join(__dirname, '..', 'renderer', 'dashboard.html')); await page.waitForTimeout(600);
  const wait = ms => page.waitForTimeout(ms);
  const vis = sel => page.locator(sel).isVisible();
  const chk = () => page.locator('#ledAutoK').getAttribute('aria-checked');
  const focusId = () => page.evaluate(() => document.activeElement.id);

  // 1) ⚙ có mặt trong hàng nút, menu đóng sẵn, mục đang BẬT (mặc định, đọc từ main)
  assert.equal(await vis('#ledGear'), true); assert.equal(await vis('#ledOpts'), false); assert.equal(await page.locator('#ledGear').getAttribute('aria-expanded'), 'false');
  assert.ok((await page.locator('#ledGear').getAttribute('title')).includes('Tuỳ chọn'));
  assert.ok(calls.some(c => c[0] === 'getLedAutoK'), 'mở cửa sổ: hỏi main tuỳ chọn hiện tại');
  // 2) mở: focus vào mục, hiện mô tả, đánh dấu ✓
  await page.click('#ledGear'); await wait(60);
  assert.equal(await vis('#ledOpts'), true); assert.equal(await page.locator('#ledGear').getAttribute('aria-expanded'), 'true'); assert.equal(await focusId(), 'ledAutoK'); assert.equal(await chk(), 'true', 'mặc định bật');
  assert.ok((await page.locator('#ledAutoK').textContent()).includes('Tự về Karaoke khi có bài mới'));
  // 3) bấm: tắt, main nhớ, menu còn mở; bấm lại: bật
  await page.click('#ledAutoK'); await wait(80);
  assert.equal(await chk(), 'false'); assert.equal(autoK, false, 'main ghi nhận tắt'); assert.deepEqual(calls.filter(c => c[0] === 'setLedAutoK').pop(), ['setLedAutoK', [false]]); assert.equal(await vis('#ledOpts'), true, 'bấm xong menu vẫn mở (thấy dấu ✓ đổi)');
  await page.click('#ledAutoK'); await wait(80); assert.equal(await chk(), 'true'); assert.equal(autoK, true);
  // 4) bàn phím: Space và Enter bật/tắt mà KHÔNG làm nhạc tạm dừng/phát (phím Space chung của dashboard); Escape đóng + trả focus ⚙
  const other0 = await page.evaluate(() => (window.__other || []).length);
  await page.focus('#ledAutoK'); await page.keyboard.press('Space'); await wait(80); assert.equal(await chk(), 'false', 'Space bật/tắt');
  await page.keyboard.press('Enter'); await wait(80); assert.equal(await chk(), 'true', 'Enter bật/tắt');
  assert.equal(await page.evaluate(() => (window.__other || []).filter(m => ['pause', 'resume'].includes(m)).length), 0, 'Space trong menu không gọi pause/resume nhạc'); void other0;
  await page.keyboard.press('ArrowLeft'); assert.equal(await focusId(), 'ledAutoK', 'mũi tên ngang không làm focus lạc ra ngoài menu');
  await page.keyboard.press('ArrowDown'); assert.notEqual(await focusId(), 'ledAutoK', 'ArrowDown đi sang mục kế (từ 13.12 menu có thêm mục Quick Play)'); await page.keyboard.press('ArrowUp'); assert.equal(await focusId(), 'ledAutoK', 'ArrowUp quay về mục đầu');
  await page.keyboard.press('Escape'); await wait(60); assert.equal(await vis('#ledOpts'), false, 'Escape đóng menu'); assert.equal(await focusId(), 'ledGear', 'trả focus về ⚙'); assert.equal(await vis('#ledPanel'), true, 'Escape chỉ đóng menu, không đóng ngăn');
  // 5) bấm ra ngoài đóng; ⚙ bấm lần nữa đóng; hai menu không bao giờ cùng mở
  await page.click('#ledGear'); await wait(40); await page.mouse.click(300, 300); await wait(60); assert.equal(await vis('#ledOpts'), false, 'bấm ra ngoài đóng');
  await page.click('#ledGear'); await page.click('#ledGear'); await wait(40); assert.equal(await vis('#ledOpts'), false, 'bấm ⚙ lần nữa: đóng');
  await page.click('#ledGear'); await wait(40); await page.click('#ledFadeMore'); await wait(60);
  assert.deepEqual([await vis('#ledOpts'), await vis('#ledMenu')], [false, true], 'mở menu Kiểu: menu ⚙ tự đóng');
  await page.click('#ledGear'); await wait(60); assert.deepEqual([await vis('#ledOpts'), await vis('#ledMenu')], [true, false], 'mở menu ⚙: menu Kiểu tự đóng');
  await page.keyboard.press('Escape'); await wait(40);
  // 6) tuỳ chọn tắt rồi mở lại cửa sổ: hiện đúng (đọc lại từ main)
  await page.click('#ledGear'); await page.click('#ledAutoK'); await wait(60); assert.equal(await chk(), 'false'); await page.keyboard.press('Escape');
  const p2 = await browser.newPage({ viewport: { width: 1600, height: 900 } }); p2.on('pageerror', e => errors.push(String(e)));
  await p2.exposeFunction('__main', async (m, a) => (m === 'getLedAutoK' ? autoK : m === 'getLedDrawer' ? true : m === 'mixerSync' ? mixer.syncCmd() : null));
  await p2.addInitScript(() => { const h = {}; window.__emit = (c, d) => (h[c] || []).forEach(f => f(d)); window.ytp = { on: (c, f) => { (h[c] = h[c] || []).push(f); return () => {}; }, send: () => {}, call: async (m, a) => { if (m === 'initial') return { cats: [], favs: [], search: { version: 1, query: '', source: 'tv', results: [], hasMore: false, page: 0, loading: false, error: null } }; if (m === 'getMode') return 'FULL'; if (m === 'bannerInit') return { list: [], cur: null, colors: ['#fff'] }; if (m === 'sfxList' || m === 'dlIds') return []; return ['mixerSync', 'getLedDrawer', 'getLedAutoK'].includes(m) ? window.__main(m, a || []) : null; } }; });
  await p2.goto('file://' + path.join(__dirname, '..', 'renderer', 'dashboard.html')); await p2.waitForTimeout(500);
  await p2.click('#ledGear'); await p2.waitForTimeout(60); assert.equal(await p2.locator('#ledAutoK').getAttribute('aria-checked'), 'false', 'cửa sổ mở sau: hiện đúng trạng thái tắt'); await p2.close();
  await page.click('#ledGear'); await page.click('#ledAutoK'); await wait(60); assert.equal(await chk(), 'true'); await page.keyboard.press('Escape');

  // 7) bài mới thật sự đưa LED về Karaoke (qua Mixer thật + cửa sổ thật), bật/tắt theo tuỳ chọn
  await page.click('#ledPick'); await wait(400); await page.click('#ledCut'); await wait(300);
  assert.equal(await page.locator('#ledStat').textContent(), 'LED: Clip thử');
  mixer.onNewSong('b1', autoK); await wait(1200);   // bài đầu ghi nhận khoá + về Karaoke (đang chiếu clip) bằng Fade 0,8 s
  assert.equal(mixer.state().onAir, 'K'); assert.equal(await page.locator('#ledStat').textContent(), 'KARAOKE', 'bài mới: thanh trạng thái về KARAOKE'); assert.equal(await page.evaluate(() => document.querySelectorAll('#mixbox .mx-layer').length), 0, 'hộp clip sạch');
  await page.click('#ledCut'); await wait(300); await page.click('#ledGear'); await page.click('#ledAutoK'); await wait(60); await page.keyboard.press('Escape'); assert.equal(autoK, false);
  mixer.onNewSong('b2', autoK); await wait(300); assert.equal(mixer.state().onAir, 'CLIP', 'tắt tuỳ chọn: bài mới giữ nguyên hình LED'); assert.equal(await page.locator('#ledStat').textContent(), 'LED: Clip thử');
  await page.click('#ledGear'); await page.click('#ledAutoK'); await wait(60); await page.keyboard.press('Escape'); assert.equal(autoK, true);

  // 8) không tràn ở các cỡ cửa sổ: hàng nút không xuống dòng, menu ⚙ nằm trong cửa sổ, ⚙ ở mép phải
  for (const [w, h] of [[1920, 1080], [1600, 900], [1366, 768], [1280, 720]]) {
    await page.setViewportSize({ width: w, height: h }); await wait(150);
    const m = await page.evaluate(() => { const p = document.getElementById('ledPanel'), g = document.getElementById('ledGear').getBoundingClientRect(), pr = p.getBoundingClientRect(), t = document.getElementById('ledTbar').getBoundingClientRect(), kids = [...p.children].map(e => e.getBoundingClientRect()); return { sw: p.scrollWidth, cw: p.clientWidth, gr: g.right, pr: pr.right, tw: t.width, tops: kids.map(k => Math.round(k.top)), docSw: document.documentElement.scrollWidth, vw: innerWidth }; });
    assert.ok(m.sw <= m.cw + 1, `${w}px: panel tràn ngang`); assert.ok(m.docSw <= m.vw + 1, `${w}px: trang cuộn ngang`); assert.ok(new Set(m.tops.map(t => Math.round(t / 40))).size <= 2, `${w}px: các nút xuống dòng (${m.tops})`);
    assert.ok(m.gr <= m.pr + 1 && m.pr - m.gr < 40, `${w}px: ⚙ nằm sát mép phải hàng (${m.gr} / ${m.pr})`); assert.ok(m.tw >= 90, `${w}px: T-bar còn đủ rộng (${m.tw}px)`);
    await page.click('#ledGear'); await wait(60);
    const mr = await page.evaluate(() => { const r = document.getElementById('ledOpts').getBoundingClientRect(); return { l: r.left, t: r.top, r: r.right, b: r.bottom, vw: innerWidth, vh: innerHeight }; });
    assert.ok(mr.l >= 0 && mr.t >= 0 && mr.r <= mr.vw && mr.b <= mr.vh, `${w}px: menu ⚙ tràn ra ngoài (${JSON.stringify(mr)})`);
    if (shots && w === 1280) await page.screenshot({ path: path.join(shots, 'led-gear-menu-1280x720.png') });
    await page.keyboard.press('Escape'); await wait(40);
  }
  await page.setViewportSize({ width: 1920, height: 1080 });
  // 9) KARAOKE: không thấy ⚙ (R1/R9)
  await page.evaluate(() => window.__emit('mode', 'KARAOKE')); await wait(150); assert.equal(await vis('#ledGear'), false, 'KARAOKE: không thấy ⚙'); assert.equal(await vis('#ledDrawer'), false);

  assert.deepEqual(errors, [], 'không lỗi JS: ' + errors.join(' | '));
  await browser.close(); srv.close();
  console.log('13.8 giao diện (⚙ trong Bàn LED: menu tuỳ chọn, bật/tắt bằng chuột + Space/Enter không làm nhạc tạm dừng, Escape/bấm ngoài, hai menu loại trừ nhau, mở cửa sổ sau đọc đúng, bài mới đưa LED về Karaoke, không tràn 4 cỡ, KARAOKE y như cũ): đạt');
})().catch(e => { console.error('13.8 UI THẤT BẠI:', e.message); process.exit(1); });
