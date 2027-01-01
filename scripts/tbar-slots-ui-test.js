'use strict';
require('./lib-console-led');
// GĐ13.16 — giao diện 4 ô T-Bar (Chromium thật + Settings/Mixer THẬT làm bộ não): nút "T-BAR n · kiểu ▾" chọn ô trong Bàn LED, 4 ô cấu hình (kiểu + thời gian) trong ⚙,
// cần T-Bar kéo tay và Quick Play "Theo T-Bar" dùng đúng ô đang chọn, nhớ lại khi mở cửa sổ mới, bàn phím, không tràn ở 4 cỡ, KARAOKE không thấy.
require('./_them-menu');
const path = require('path'), fs = require('fs'), os = require('os'), http = require('http'), assert = require('assert');
const { chromium } = require('playwright');
const { Mixer, normClip } = require('../main/mixer'); const { Store, Settings, tbarIndex } = require('../main/store');
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8DwHwAFBQIAX8jx0gAAAABJRU5ErkJggg==', 'base64');

(async () => {
  const srv = http.createServer((q, r) => { r.writeHead(200, { 'content-type': 'image/png' }); r.end(PNG); });
  await new Promise(r => srv.listen(0, '127.0.0.1', r)); const base = 'http://127.0.0.1:' + srv.address().port;
  const browser = await chromium.launch(), errors = [], shots = process.env.LED_SHOT ? path.join(__dirname, '..', 'docs', 'nghiem-thu') : null; if (shots) fs.mkdirSync(shots, { recursive: true });
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ytp-tbui-')); let store = new Store(dir), settings = new Settings(store);
  const emitted = [], pages = []; const mixer = new Mixer(cmd => { emitted.push(cmd); for (const p of pages) p.evaluate(c => window.__emit('mixer', c), cmd).catch(() => {}); });
  const clips = { a: { id: 'k_a', name: 'Clip A', kind: 'image', path: 'x', url: base + '/a.png' }, b: { id: 'k_b', name: 'Clip B', kind: 'image', path: 'x', url: base + '/b.png' } };
  let nextClip = 'a'; const calls = [];
  const activeSlot = () => settings.tbarSlots[settings.tbarActive], info = () => ({ active: settings.tbarActive, slots: settings.tbarSlots });
  async function openDash(w = 1920, h = 1080) {
    const page = await browser.newPage({ viewport: { width: w, height: h } });
    page.on('pageerror', e => errors.push(String(e)));
    await page.exposeFunction('__main', async (m, a) => {
      calls.push(m);
      switch (m) {
        case 'mixerSync': return mixer.syncCmd();
        case 'getLedDrawer': return true; case 'getLedAutoK': return true;
        case 'getLedQuick': return { fx: settings.quickPlayFx, sec: settings.quickPlaySec, ftb: settings.ftbSec };
        case 'setLedQuick': { const o = a[0] || {}; if (o.fx !== undefined) settings.quickPlayFx = o.fx; if (o.sec !== undefined) settings.quickPlaySec = o.sec; return { fx: settings.quickPlayFx, sec: settings.quickPlaySec, ftb: settings.ftbSec }; }
        case 'getTbarSlots': return info(); case 'setTbarActive': settings.tbarActive = a[0]; return info();
        case 'setTbarSlot': { const i = tbarIndex(a[0]); if (i < 0) return info(); const arr = settings.tbarSlots, cur = arr[i], o = a[1] || {}; arr[i] = { fx: o.fx !== undefined ? o.fx : cur.fx, ms: o.ms !== undefined ? o.ms : cur.ms, dir: o.dir !== undefined ? o.dir : cur.dir }; settings.tbarSlots = arr; return info(); }
        case 'ledPickClip': return mixer.doPreview(normClip(clips[nextClip]));
        case 'mixerQuickPlay': return mixer.quickPlay(a[0] == null ? null : normClip(a[0]), settings.quickPlayFx, settings.quickPlaySec, null, activeSlot());   // = methods.mixerQuickPlay
        case 'mixerTbar': return mixer.tbar(a[0], a[1] == null ? null : normClip(a[1]), activeSlot());                                                                   // = methods.mixerTbar
        case 'mixerCut': return mixer.cut(a[0]); case 'mixerTake': return mixer.take(a[0], a[1]); case 'mixerToK': return mixer.toK(a[0]);
        case 'mixerFtb': return mixer.ftb(a[0], a[1]); case 'mixerSetTrans': return mixer.setTrans(a[0]);
        default: return null;
      }
    });
    await page.addInitScript(() => {
      const handlers = {}; window.__emit = (ch, d) => (handlers[ch] || []).forEach(h => h(d));
      window.ytp = { on: (ch, cb) => { (handlers[ch] = handlers[ch] || []).push(cb); return () => {}; }, send: () => {}, call: async (m, a) => {
        if (m === 'initial') return { cats: [], favs: [], search: { version: 1, query: '', source: 'tv', results: [], hasMore: false, page: 0, loading: false, error: null } };
        if (m === 'getMode') return window.__mode || 'FULL'; if (m === 'bannerInit') return { list: [], cur: null, colors: ['#ffffff'] }; if (m === 'sfxList' || m === 'dlIds') return [];
        if (['mixerSync', 'getLedDrawer', 'getLedAutoK', 'getLedQuick', 'setLedQuick', 'getTbarSlots', 'setTbarActive', 'setTbarSlot', 'ledPickClip', 'mixerQuickPlay', 'mixerTbar', 'mixerCut', 'mixerTake', 'mixerToK', 'mixerFtb', 'mixerSetTrans'].includes(m)) return window.__main(m, a || []);
        return null; } };
    });
    await page.goto('file://' + path.join(__dirname, '..', 'renderer', 'dashboard.html')); await page.waitForTimeout(500);
    pages.push(page); return page;
  }
  const page = await openDash(); const wait = ms => page.waitForTimeout(ms);
  const txt = s => page.locator(s).first().textContent(), vis = async s => !(await page.locator(s).first().evaluate(e => e.hidden));
  const checked = s => page.evaluate(q => [...document.querySelectorAll(q)].filter(b => b.getAttribute('aria-checked') === 'true').map(b => b.dataset.tbslot), s);
  const lastTake = t => [...emitted].reverse().find(c => c.type === t);
  const drag = v => page.evaluate(x => { const el = document.getElementById('ledTbar'); el.value = String(x); el.dispatchEvent(new Event('input', { bubbles: true })); }, v);
  const release = () => page.evaluate(() => document.getElementById('ledTbar').dispatchEvent(new Event('change', { bubbles: true })));
  const openGear = async () => { await page.click('#ledGear'); await wait(80); };
  const closeAll = async () => { await page.keyboard.press('Escape'); await wait(60); };

  // 1) mặc định: nút nói ô 1 · Fade; menu 4 ô; ô 1 được đánh dấu
  assert.equal((await txt('#ledTbSlot')).trim(), 'T-BAR 1 · Fade', 'mặc định ô 1 · Fade'); assert.equal(await vis('#ledTbMenu'), false, 'menu chọn ô đóng sẵn');
  await page.click('#ledTbSlot'); await wait(80);
  assert.equal(await vis('#ledTbMenu'), true); assert.equal(await page.locator('#ledTbSlot').getAttribute('aria-expanded'), 'true'); assert.equal(await page.locator('#ledTbMenu .mitem').count(), 4);
  assert.deepEqual(await page.locator('#ledTbMenu .mitem b').allTextContents(), ['1 · Fade · 0,8 s', '2 · Merge · 0,8 s', '3 · Wipe ← · 0,8 s', '4 · Wipe → · 0,8 s'], 'mỗi ô nêu kiểu + thời gian');
  assert.deepEqual(await checked('#ledTbMenu .mitem'), ['0']); assert.equal(await page.evaluate(() => document.activeElement.dataset.tbslot), '0', 'focus vào ô đang chọn');
  if (shots) await page.screenshot({ path: path.join(shots, 'led-tbar-slots-menu-1920x1080.png') });
  // bàn phím: ↓ chạy vòng, Escape đóng và trả focus về nút
  await page.keyboard.press('ArrowDown'); assert.equal(await page.evaluate(() => document.activeElement.dataset.tbslot), '1'); await page.keyboard.press('End'); assert.equal(await page.evaluate(() => document.activeElement.dataset.tbslot), '3'); await page.keyboard.press('ArrowDown'); assert.equal(await page.evaluate(() => document.activeElement.dataset.tbslot), '0', 'chạy vòng');
  await page.keyboard.press('Escape'); await wait(60); assert.equal(await vis('#ledTbMenu'), false, 'Escape đóng'); assert.equal(await page.evaluate(() => document.activeElement.id), 'ledTbSlot', 'trả focus về nút');
  // bấm ra ngoài thì đóng
  await page.click('#ledTbSlot'); await wait(60); await page.mouse.click(400, 300); await wait(60); assert.equal(await vis('#ledTbMenu'), false, 'bấm ra ngoài đóng menu');
  // mở menu này thì đóng menu kia (không bao giờ mở hai cái)
  await openGear(); assert.equal(await vis('#ledOpts'), true); await page.click('#ledTbSlot'); await wait(60); assert.equal(await vis('#ledOpts'), false, 'mở menu ô T-Bar thì ⚙ đóng'); assert.equal(await vis('#ledTbMenu'), true); await closeAll();

  // 2) chọn ô 3 → nút đổi, main ghi lại, menu đóng
  await page.click('#ledTbSlot'); await wait(60); await page.click('#ledTbMenu [data-tbslot="2"]'); await wait(150);
  assert.equal(settings.tbarActive, 2, 'main nhận ô 3'); assert.equal((await txt('#ledTbSlot')).trim(), 'T-BAR 3 · Wipe ←'); assert.equal(await vis('#ledTbMenu'), false);
  assert.ok((await page.locator('#ledTbSlot').getAttribute('title')).includes('3 · Wipe ←') && (await page.locator('#ledTbar').getAttribute('title')).includes('ô 3 · Wipe ←'), 'tooltip nút + thanh nói đúng ô');
  assert.ok(!calls.some(m => /^(pause|resume|skip|playNow|setDuck|fadeOut)/i.test(m)), 'giao diện không gọi lệnh nhạc');

  // 3) ⚙: 4 hàng ô T-Bar; ô 3 sáng; bấm nút kiểu = đổi kiểu theo vòng; thời gian ép khoảng
  await page.click('#prepBtn'); await wait(80);   // UX.5a: 4 ô T-Bar nằm ở ngăn CHUẨN BỊ
  assert.equal(await page.locator('#prepPop .tsrow').count(), 4); assert.deepEqual(await page.locator('#prepPop .tsfx').allTextContents(), ['Fade', 'Merge', 'Wipe ←', 'Wipe →']);
  assert.deepEqual(await page.evaluate(() => [...document.querySelectorAll('#prepPop .tsrow')].map(r => r.classList.contains('on'))), [false, false, true, false], 'hàng của ô đang dùng sáng lên');
  assert.deepEqual(await page.locator('#prepPop [data-tsms]').evaluateAll(a => a.map(i => i.value)), ['0.8', '0.8', '0.8', '0.8']);
  await page.click('#prepPop [data-tsfx="0"]'); await wait(120); assert.deepEqual(settings.tbarSlots[0], { fx: 'merge', ms: 800, dir: 'left' }, 'Fade → Merge, giữ thời gian'); assert.equal((await txt('#prepPop [data-tsfx="0"]')).trim(), 'Merge');
  for (const [want, fx, dir] of [['Wipe ←', 'wipe', 'left'], ['Wipe →', 'wipe', 'right'], ['Wipe ↑', 'wipe', 'up'], ['Wipe ↓', 'wipe', 'down'], ['CubeZoom', 'cubezoom', 'left'], ['Fade', 'fade', 'left'], ['Merge', 'merge', 'left']]) {
    await page.click('#prepPop [data-tsfx="0"]'); await wait(100); assert.equal((await txt('#prepPop [data-tsfx="0"]')).trim(), want, 'vòng kiểu: ' + want); assert.equal(settings.tbarSlots[0].fx, fx); if (fx === 'wipe') assert.equal(settings.tbarSlots[0].dir, dir, 'hướng wipe');   // Fade/Merge không dùng hướng
  }
  await page.fill('#prepPop [data-tsms="1"]', '1.5'); await page.keyboard.press('Tab'); await wait(120); assert.equal(settings.tbarSlots[1].ms, 1500, 'gõ 1,5 giây = 1500 ms'); assert.equal(settings.tbarSlots[1].fx, 'merge', 'đổi thời gian giữ kiểu');
  await page.fill('#prepPop [data-tsms="1"]', '99'); await page.keyboard.press('Tab'); await wait(120); assert.equal(settings.tbarSlots[1].ms, 5000, 'gõ 99 -> ép 5 giây'); assert.equal(await page.locator('#prepPop [data-tsms="1"]').inputValue(), '5', 'ô hiện lại số đã ép');
  await page.fill('#prepPop [data-tsms="1"]', '0.01'); await page.keyboard.press('Tab'); await wait(120); assert.equal(settings.tbarSlots[1].ms, 200, 'quá nhỏ -> 0,2 giây');
  await page.fill('#prepPop [data-tsms="1"]', ''); await page.keyboard.press('Tab'); await wait(120); assert.equal(settings.tbarSlots[1].ms, 200, 'để trống: không đổi'); assert.equal(await page.locator('#prepPop [data-tsms="1"]').inputValue(), '0.2');
  await page.fill('#prepPop [data-tsms="3"]', '2.5'); await page.keyboard.press('Tab'); await wait(120); assert.equal(settings.tbarSlots[3].ms, 2500, 'ô 4: 2,5 giây');
  await page.fill('#prepPop [data-tsms="1"]', '0.8'); await page.keyboard.press('Tab'); await wait(100); await page.fill('#prepPop [data-tsms="3"]', '0.8'); await page.keyboard.press('Tab'); await wait(100);
  // gõ số vào ô không kích hoạt phím tắt của app
  assert.ok(!calls.some(m => /^(pause|resume|skip|playNow)/i.test(m)), 'gõ số trong ⚙ không đụng nhạc');
  if (shots) await page.screenshot({ path: path.join(shots, 'led-tbar-slots-gear-1920x1080.png') });
  await closeAll();
  // đặt lại ô 1 = Fade 0,8 và ô 3 = Wipe ← 0,8 cho các bước sau
  settings.tbarSlots = [{ fx: 'wipe', ms: 700, dir: 'up' }, { fx: 'merge', ms: 800, dir: 'left' }, { fx: 'wipe', ms: 1200, dir: 'down' }, { fx: 'wipe', ms: 800, dir: 'right' }]; settings.tbarActive = 0;
  await page.reload(); await wait(600); assert.equal((await txt('#ledTbSlot')).trim(), 'T-BAR 1 · Wipe ↑', 'mở lại cửa sổ: đọc đúng ô đang chọn + kiểu từ main');

  // 4) T-Bar kéo tay dùng ô đang chọn (không dùng kiểu của nút FADE); đổi ô giữa chừng không đổi kiểu đang kéo
  await page.click('#ledPick'); await wait(300); mixer.setTrans({ type: 'merge', ms: 2000 });
  await drag(30); await wait(120);
  assert.deepEqual(lastTake('tbar').trans, { type: 'wipe', ms: 700, dir: 'up' }, 'T-Bar chạy kiểu ô 1 (Wipe ↑ 0,7 s), không phải Merge của nút FADE');
  await page.click('#ledTbSlot'); await wait(60); await page.click('#ledTbMenu [data-tbslot="1"]'); await wait(150);
  await drag(60); await wait(120); assert.deepEqual(lastTake('tbar').trans, { type: 'wipe', ms: 700, dir: 'up' }, 'đổi ô giữa lúc kéo: giữ kiểu đã chốt');
  await drag(100); await release(); await wait(250);
  assert.equal(mixer.state().onAir, 'CLIP'); assert.deepEqual(emitted.filter(c => c.type === 'tbar').pop().trans, { type: 'wipe', ms: 700, dir: 'up' }, 'lên sóng bằng kiểu đã chốt');
  // lần kéo sau (clip khác) dùng ô mới = ô 2 (Merge 0,8 s)
  nextClip = 'b'; await page.click('#ledPick'); await wait(300); await drag(40); await wait(120); assert.deepEqual(lastTake('tbar').trans, { type: 'merge', ms: 800 }, 'lần kéo mới dùng ô 2'); await drag(0); await release(); await wait(150);

  // 5) Quick Play "Theo T-Bar" = ô đang chọn, thời gian của ô (không phải 1 giây của Quick Play)
  assert.equal(settings.quickPlayFx, 'tbar'); assert.equal(settings.quickPlaySec, 1);
  await page.click('#ledTbSlot'); await wait(60); await page.click('#ledTbMenu [data-tbslot="2"]'); await wait(150);
  assert.ok((await page.locator('#ledQuick').getAttribute('title')).includes('theo T-Bar 3 · Wipe ↓, 1,2 giây'), 'tooltip Quick Play nói theo ô 3: ' + await page.locator('#ledQuick').getAttribute('title'));
  await page.click('#ledQuick'); await wait(200);
  assert.deepEqual(lastTake('take').trans, { type: 'wipe', ms: 1200, dir: 'down' }, 'Quick Play theo ô 3: Wipe ↓ 1,2 giây'); assert.equal(mixer.state().program.clipId, 'k_b');
  assert.deepEqual(mixer.state().trans, { type: 'merge', ms: 2000 }, 'kiểu mặc định của nút FADE không bị ô T-Bar đổi');
  // kiểu Quick Play cố định thì KHÔNG theo ô
  await openGear(); await page.click('#ledOpts [data-qfx="fade"]'); await wait(100); await closeAll(); nextClip = 'a'; await page.click('#ledPick'); await wait(300); await page.click('#ledQuick'); await wait(200);
  assert.deepEqual(lastTake('take').trans, { type: 'fade', ms: 1000 }, 'Quick Play Fade cố định: bỏ qua ô T-Bar'); 

  mixer.setTrans({ type: 'cubezoom', ms: 800 });   // 13.17: nhãn nút FADE dài nhất (CUBEZOOM) — vẫn không được làm tràn hàng nút ở 4 cỡ
  // 6) không tràn ở 4 cỡ cửa sổ; menu ô T-Bar và ⚙ nằm trọn trong màn hình; nút T-BAR không đẩy hàng nút
  for (const [w, h] of [[1920, 1080], [1366, 768], [1280, 720], [1024, 600]]) {
    const pg = await openDash(w, h);
    for (const which of ['tb', 'gear']) {
      await pg.click(which === 'tb' ? '#ledTbSlot' : '#ledGear'); await pg.waitForTimeout(100);
      const g = await pg.evaluate(id => { const m = document.getElementById(id), r = m.getBoundingClientRect(); return { l: r.left, t: r.top, r: r.right, b: r.bottom, vw: innerWidth, vh: innerHeight, docSw: document.documentElement.scrollWidth }; }, which === 'tb' ? 'ledTbMenu' : 'ledOpts');
      assert.ok(g.l >= -0.5 && g.t >= -0.5 && g.r <= g.vw + 0.5 && g.b <= g.vh + 0.5, `${w}px: menu ${which} nằm trọn trong cửa sổ ${JSON.stringify(g)}`); assert.ok(g.docSw <= g.vw + 1, `${w}px: không cuộn ngang`);
      await pg.keyboard.press('Escape'); await pg.waitForTimeout(60);
    }
    assert.equal((await pg.locator('#ledFade').textContent()).trim(), 'CUBEZOOM', 'nút FADE ghi kiểu đang chọn');
    const row = await pg.evaluate(() => { const p = document.getElementById('ledPanel').getBoundingClientRect(), tb = document.querySelector('.ledtbw').getBoundingClientRect(), b = document.getElementById('ledTbSlot'); return { pr: p.right, tr: tb.right, bt: tb.bottom, pb: p.bottom, over: b.scrollWidth - b.clientWidth, h: p.height }; });
    const con = await pg.evaluate(() => document.body.classList.contains('console'));   // S11.7x: Console xếp T-BAR theo cột
    if (!con) assert.ok(row.tr <= row.pr + 0.5, `${w}px: khối T-BAR không tràn khỏi ngăn`); if (!con) assert.ok(row.bt <= row.pb + 0.5, `${w}px: không xuống dòng`);
    if (!con && w === 1920) assert.ok(row.h < 140, 'ngăn Bàn LED vẫn một hàng (cao ' + Math.round(row.h) + ')');
    if (shots && w === 1280) await pg.screenshot({ path: path.join(shots, 'led-tbar-slots-1280x720.png') });
    await pg.close(); pages.pop();
  }

  // 7) KARAOKE không thấy ngăn Bàn LED (nên cũng không thấy nút ô T-Bar)
  { const pg = await openDash(); await pg.evaluate(() => window.__emit('mode', 'KARAOKE')); await pg.waitForTimeout(300); const shown = await pg.evaluate(() => { const e = document.getElementById('ledTbSlot'); return !!(e.offsetWidth || e.offsetHeight); }); assert.equal(shown, false, 'KARAOKE: không thấy nút ô T-Bar'); await pg.close(); pages.pop(); }
  assert.deepEqual(errors, [], 'không lỗi JS: ' + errors.join(' | '));
  await browser.close(); srv.close();
  console.log('13.16 giao diện 4 ô T-Bar (nút chọn ô + menu 4 ô + bàn phím, 4 ô cấu hình trong ⚙: kiểu theo vòng + thời gian ép khoảng, T-Bar kéo tay và Quick Play "Theo T-Bar" dùng đúng ô, đổi ô giữa lúc kéo giữ kiểu đã chốt, mở lại cửa sổ đọc đúng, không tràn 4 cỡ, KARAOKE không thấy): đạt');
})().catch(e => { console.error(e); process.exit(1); });
