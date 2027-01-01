'use strict';
// GĐ13.6 — ngăn kéo "Bàn LED" trong dashboard (Chromium thật + main/mixer.js THẬT làm bộ não giả): chỉ ở FULL, đóng sẵn = một thanh mỏng, mở nhớ lại,
// Preview nhỏ, CUT / FADE / FTB / Karaoke ↔ LED, menu thời gian, bàn phím, về KARAOKE khi đang chiếu clip, mở cửa sổ giữa chừng, không tràn ở nhiều cỡ.
const path = require('path'), http = require('http'), fs = require('fs'), assert = require('assert');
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

  /** Mở một cửa sổ dashboard nói chuyện với một Mixer thật. init: { drawer, mode } */
  async function open(w, h, mixer, init) {
    const page = await browser.newPage({ viewport: { width: w, height: h } });
    page.on('pageerror', e => errors.push(String(e)));
    const store = { drawer: !!(init && init.drawer), calls: [] };
    await page.exposeFunction('__main', async (m, a) => {
      store.calls.push([m, a]);
      switch (m) {
        case 'mixerSync': return mixer.syncCmd();
        case 'getLedDrawer': return store.drawer;
        case 'setLedDrawer': store.drawer = a[0] === true; return store.drawer;
        case 'ledPickClip': return mixer.doPreview(normClip({ id: 'k_thu', name: 'Clip thử', kind: 'image', path: 'x', url }));
        case 'mixerCut': return mixer.cut(a[0]);
        case 'mixerTake': return mixer.take(a[0], a[1]);
        case 'mixerToK': return mixer.toK(a[0]);
        case 'mixerFtb': return mixer.ftb(a[0], a[1]);
        case 'mixerSetTrans': return mixer.setTrans(a[0]);
        case 'mixerTbar': return mixer.tbar(a[0], a[1]);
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
          if (['mixerSync', 'getLedDrawer', 'setLedDrawer', 'ledPickClip', 'mixerCut', 'mixerTake', 'mixerToK', 'mixerFtb', 'mixerSetTrans', 'mixerTbar'].includes(m)) return window.__main(m, a || []);
          return null;
        }
      };
    }, (init && init.mode) || 'KARAOKE');
    await page.goto('file://' + path.join(__dirname, '..', 'renderer', 'dashboard.html')); await page.waitForTimeout(500);
    return { page, store };
  }
  const mk = () => { const holder = {}; const m = new Mixer(cmd => { if (holder.page) holder.page.evaluate(c => window.__emit('mixer', c), cmd).catch(() => {}); }); m.holder = holder; return m; };

  const mixer = mk();
  const { page, store } = await open(1920, 1080, mixer, {}); mixer.holder.page = page;
  const wait = ms => page.waitForTimeout(ms);
  const vis = sel => page.locator(sel).isVisible();
  const ids = sel => page.evaluate(s => [...document.querySelectorAll(s + ' .mx-layer')].map(l => l.dataset.clip), sel);

  // 1) KARAOKE: không thấy gì mới (R1/R4/R9)
  assert.equal(await vis('#ledDrawer'), false, 'KARAOKE: không có ngăn Bàn LED');
  // 2) FULL: có thanh mỏng, panel đóng sẵn
  await page.evaluate(() => window.__emit('mode', 'FULL')); await wait(100);
  assert.equal(await vis('#ledDrawer'), true, 'FULL: có ngăn Bàn LED'); assert.equal(await vis('#ledPanel'), false, 'đóng sẵn');
  const bar = await page.locator('#ledToggle').boundingBox(); assert.ok(bar.height <= 48, 'thanh mỏng (' + bar.height + 'px)');
  assert.equal(await page.locator('#ledToggle').getAttribute('aria-expanded'), 'false');
  assert.equal(await page.locator('#ledStat').textContent(), 'KARAOKE');
  // 3) mở ngăn: lưu trạng thái, nút chưa có clip thì khoá
  await page.click('#ledToggle'); await wait(80);
  assert.equal(await vis('#ledPanel'), true); assert.equal(await page.locator('#ledToggle').getAttribute('aria-expanded'), 'true');
  assert.deepEqual(store.calls.filter(c => c[0] === 'setLedDrawer'), [['setLedDrawer', [true]]], 'nhớ ngăn đang mở');
  for (const id of ['ledCut', 'ledFade', 'ledK']) assert.equal(await page.locator('#' + id).isDisabled(), true, id + ' khoá khi chưa có clip');
  assert.equal(await page.locator('#ledFtb').isDisabled(), false, 'FTB dùng được dù chưa có clip');
  assert.equal(await page.locator('#ledPrevName').textContent(), 'Chưa có clip');
  // 4) chọn clip: Preview hiện, Program KHÔNG đổi
  await page.click('#ledPick'); await wait(400);
  assert.deepEqual(await ids('#ledPrev'), ['k_thu'], 'Preview hiện clip'); assert.deepEqual(await ids('#mixbox'), [], 'Preview chưa lên LED');
  assert.equal(await page.locator('#ledPrevName').textContent(), 'Clip thử');
  for (const id of ['ledCut', 'ledFade', 'ledK']) assert.equal(await page.locator('#' + id).isDisabled(), false, id + ' mở khoá');
  // 5) CUT: lên LED ngay, ngăn báo đang chiếu
  await page.click('#ledCut'); await wait(300);
  assert.deepEqual(await ids('#mixbox'), ['k_thu'], 'CUT: clip lên khung Program'); assert.equal(mixer.state().onAir, 'CLIP');
  assert.equal(await page.locator('#ledStat').textContent(), 'LED: Clip thử'); assert.equal(await page.locator('#ledDrawer').evaluate(e => e.classList.contains('onair')), true);
  assert.equal(await page.locator('#ledK').getAttribute('aria-pressed'), 'true');
  // 6) Karaoke ↔ LED: đang LED thì về Karaoke (có Fade 0,8 s), rồi lại lên LED
  await page.click('#ledK'); await wait(1100);
  assert.equal(mixer.state().onAir, 'K'); assert.deepEqual(await ids('#mixbox'), [], 'về Karaoke: hộp clip sạch'); assert.equal(await page.locator('#ledStat').textContent(), 'KARAOKE');
  await page.click('#ledK'); await wait(1200);
  assert.equal(mixer.state().onAir, 'CLIP'); assert.deepEqual(await ids('#mixbox'), ['k_thu'], 'Karaoke ↔ LED: lên LED bằng clip đang soi');
  // 7) FTB: tối + trạng thái; bấm lại sáng
  await page.click('#ledFtb'); await wait(1300);
  const op = () => page.evaluate(() => Math.round(parseFloat(getComputedStyle(document.getElementById('ftb')).opacity) * 100) / 100);
  assert.equal(await op(), 1, 'FTB: màn tối hẳn'); assert.equal(await page.locator('#ledFtb').getAttribute('aria-pressed'), 'true'); assert.equal(await page.locator('#ledStat').textContent(), 'ĐEN (FTB)');
  await page.click('#ledFtb'); await wait(1300);
  assert.equal(await op(), 0, 'FTB tắt: sáng lại'); assert.equal(await page.locator('#ledFtb').getAttribute('aria-pressed'), 'false');
  // 8) menu thời gian: mở, bàn phím, Escape, chọn, bấm ra ngoài
  await page.click('#ledFadeMore'); await wait(80);
  assert.equal(await vis('#ledMenu'), true); assert.equal(await page.locator('#ledMenu .mitem').count(), 12, '7 kiểu (13.17: có CubeZoom) + 5 thời gian (13.7)'); assert.equal(await page.locator('#ledMenu .mitem[data-ms]').count(), 5);
  assert.equal(await page.evaluate(() => document.activeElement.dataset.fx), 'fade', 'focus vào mục đang dùng (kiểu Fade)');
  await page.keyboard.press('ArrowDown'); assert.equal(await page.evaluate(() => document.activeElement.dataset.fx), 'merge');
  await page.keyboard.press('End'); assert.equal(await page.evaluate(() => document.activeElement.dataset.ms), '3000');
  await page.keyboard.press('ArrowDown'); assert.equal(await page.evaluate(() => document.activeElement.dataset.fx), 'fade', 'chạy vòng');
  await page.keyboard.press('Escape'); assert.equal(await vis('#ledMenu'), false, 'Escape đóng menu'); assert.equal(await page.evaluate(() => document.activeElement.id), 'ledFadeMore', 'trả focus');
  assert.equal(await vis('#ledPanel'), true, 'Escape chỉ đóng menu, không đóng ngăn');
  await page.click('#ledFadeMore'); await page.click('#ledMenu .mitem[data-ms="2000"]'); await wait(80);
  assert.equal(await vis('#ledMenu'), false); assert.deepEqual(mixer.trans, { type: 'fade', ms: 2000 }, 'chọn 2 giây → main nhớ'); assert.equal(await page.locator('#ledFadeSec').textContent(), '2 s');
  await page.click('#ledFadeMore'); assert.equal(await page.locator('#ledMenu .mitem[data-ms="2000"]').getAttribute('aria-checked'), 'true', 'mục đang dùng được đánh dấu');
  await page.mouse.click(300, 300); await wait(60); assert.equal(await vis('#ledMenu'), false, 'bấm ra ngoài đóng menu');
  // FADE dùng thời gian đã chọn: về Karaoke rồi FADE preview lên
  await page.click('#ledK'); await wait(2300); assert.equal(mixer.state().onAir, 'K');
  const cmds = []; const origEmit = mixer.emit; mixer.emit = c => { cmds.push(c); origEmit(c); };
  await page.click('#ledFade'); await wait(300);
  assert.deepEqual(cmds.filter(c => c.type === 'take').map(c => c.trans), [{ type: 'fade', ms: 2000 }], 'FADE dùng thời gian vừa chọn'); mixer.emit = origEmit;
  await wait(2000);

  // 9) tầng lớp trong khung phát nhỏ: mixbox 3 < ftb 4 < fxl 6, nằm trong #vbox
  const z = await page.evaluate(() => { const g = id => getComputedStyle(document.getElementById(id)).zIndex; return [g('mixbox'), g('ftb'), g('fxl'), document.getElementById('mixbox').parentElement.id]; });
  assert.deepEqual(z, ['3', '4', '6', 'vbox']);
  // 10) tiếng: cửa sổ này chỉ có tiếng khi KHÔNG có màn hình lớn
  await page.evaluate(() => window.__emit('tv-state', { active: true })); // clip hiện tại tắt tiếng (hình) nên chỉ kiểm không lỗi; kiểm sâu ở mixer-render-test
  // 11) chế độ: sang SMIX ẩn ngăn (nhưng clip vẫn chiếu); về KARAOKE khi đang chiếu clip -> tự cắt về Karaoke + toast, nhạc không bị đụng
  await page.evaluate(() => window.__emit('mode', 'SMIX')); await wait(100);
  assert.equal(await vis('#ledDrawer'), false, 'SMIX: ngăn Bàn LED ẩn'); assert.equal(mixer.state().onAir, 'CLIP', 'đổi sang SMIX không đụng cảnh LED');
  const sendsBefore = await page.evaluate(() => window.__sends.length);
  await page.evaluate(() => window.__emit('mode', 'KARAOKE')); await wait(300);
  assert.equal(mixer.state().onAir, 'K', 'về KARAOKE: tự cắt về Karaoke'); assert.deepEqual(await ids('#mixbox'), [], 'hộp clip sạch ngay (Cut)');
  assert.ok((await page.locator('#toast').textContent()).includes('Đã về Karaoke'), 'toast Đã về Karaoke');
  assert.equal((await page.evaluate(() => window.__sends.slice(0)).then(s => s.slice(sendsBefore))).filter(m => m[0] === 'player-event' && m[1].kind !== 'pos').length, 0, 'không có lệnh nào tới trình phát/nhạc');
  await page.evaluate(() => window.__emit('mode', 'FULL')); await wait(100);
  assert.equal(await vis('#ledPanel'), true, 'ngăn nhớ trạng thái mở khi quay lại FULL');
  // đã ở KARAOKE (không có clip) rồi đổi chế độ: không gọi toK thừa
  const toKs = () => store.calls.filter(c => c[0] === 'mixerToK').length; const n0 = toKs();
  await page.evaluate(() => window.__emit('mode', 'KARAOKE')); await wait(150); assert.equal(toKs(), n0, 'đang Karaoke thì không gọi mixerToK');

  // 12) không tràn ở các cỡ cửa sổ khi mở ngăn (FULL)
  await page.evaluate(() => window.__emit('mode', 'FULL')); await wait(100);
  for (const [w, h] of [[1920, 1080], [1600, 900], [1366, 768], [1280, 720]]) {
    await page.setViewportSize({ width: w, height: h }); await wait(150);
    const m = await page.evaluate(() => { const p = document.getElementById('ledPanel'), d = document.getElementById('ledDrawer'), r = d.getBoundingClientRect(), kids = [...p.children].map(e => e.getBoundingClientRect()); return { sw: p.scrollWidth, cw: p.clientWidth, bottom: r.bottom, right: r.right, vh: innerHeight, vw: innerWidth, docSw: document.documentElement.scrollWidth, tops: kids.map(k => Math.round(k.top)), bodyBottom: document.querySelector('.body').getBoundingClientRect().bottom, drawerTop: r.top }; });
    assert.ok(m.sw <= m.cw + 1, `${w}px: panel tràn ngang`); assert.ok(m.bottom <= m.vh + 1 && m.right <= m.vw + 1, `${w}px: ngăn nằm ngoài cửa sổ`); assert.ok(m.docSw <= m.vw + 1, `${w}px: trang cuộn ngang`);
    assert.ok(new Set(m.tops.map(t => Math.round(t / 40))).size <= 2, `${w}px: các nút xuống dòng (${m.tops})`); assert.ok(m.bodyBottom <= m.drawerTop + 1, `${w}px: ngăn đè lên nội dung`);
    if (shots && w === 1920) await page.screenshot({ path: path.join(shots, 'led-drawer-open-1920x1080.png') });
  }
  await page.setViewportSize({ width: 1920, height: 1080 }); await wait(100);
  await page.click('#ledToggle'); await wait(80);
  assert.equal(await vis('#ledPanel'), false, 'bấm lại: đóng ngăn'); assert.deepEqual(store.calls.filter(c => c[0] === 'setLedDrawer').pop(), ['setLedDrawer', [false]]);
  if (shots) await page.screenshot({ path: path.join(shots, 'led-drawer-closed-1920x1080.png') });
  await page.close();

  // 13) cửa sổ mở giữa chừng (đang chiếu clip + đang soi clip + ngăn đang mở): dựng lại đúng cảnh, không cần ai bấm gì
  const mixer2 = mk(); mixer2.doPreview(normClip({ id: 'k_prev', name: 'Đang soi', kind: 'image', path: 'x', url })); mixer2.take(normClip({ id: 'k_air', name: 'Đang chiếu', kind: 'image', path: 'x', url }), { type: 'cut' }); mixer2.ftb(true, 0);
  const o = await open(1600, 900, mixer2, { drawer: true, mode: 'FULL' }); mixer2.holder.page = o.page; await o.page.waitForTimeout(500);
  assert.equal(await o.page.locator('#ledPanel').isVisible(), true, 'mở lại: ngăn đang mở như lần trước');
  assert.equal(await o.page.locator('#ledStat').textContent(), 'ĐEN (FTB)'); assert.equal(await o.page.locator('#ledPrevName').textContent(), 'Đang soi');
  assert.deepEqual(await o.page.evaluate(() => [...document.querySelectorAll('#mixbox .mx-layer')].map(l => l.dataset.clip)), ['k_air']); assert.deepEqual(await o.page.evaluate(() => [...document.querySelectorAll('#ledPrev .mx-layer')].map(l => l.dataset.clip)), ['k_prev']);
  assert.equal(await o.page.evaluate(() => getComputedStyle(document.getElementById('ftb')).opacity), '1', 'FTB đang bật: màn tối ngay khi mở');
  await o.page.close();

  // 14) KARAOKE mở ra: HTML có ngăn nhưng không chiếm chỗ (R1): .body cao đúng bằng khi không có ngăn
  const mixer3 = mk(); const k = await open(1920, 1080, mixer3, {}); mixer3.holder.page = k.page;
  const withDrawer = await k.page.evaluate(() => document.querySelector('.body').getBoundingClientRect().height);
  await k.page.evaluate(() => { document.getElementById('ledDrawer').remove(); });
  const without = await k.page.evaluate(() => document.querySelector('.body').getBoundingClientRect().height);
  assert.equal(Math.round(withDrawer), Math.round(without), 'KARAOKE: ngăn Bàn LED không làm đổi chiều cao nội dung (R1)');
  await k.page.close();

  assert.deepEqual(errors, [], 'không lỗi JS: ' + errors.join(' | '));
  await browser.close(); srv.close();
  console.log('13.6 ngăn Bàn LED (chỉ FULL, đóng sẵn mỏng, nhớ mở/đóng, Preview, CUT/FADE/FTB/Karaoke↔LED, menu thời gian + bàn phím, về KARAOKE tự cắt, mở giữa chừng, không tràn 4 cỡ, KARAOKE y như cũ): đạt');
})().catch(e => { console.error('13.6 THẤT BẠI:', e.message); process.exit(1); });
