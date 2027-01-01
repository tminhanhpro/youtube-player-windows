'use strict';
// GĐ13.7 — giao diện Bàn LED: chọn kiểu Fade/Merge/Wipe(4 hướng) trong menu + thanh T-BAR kéo tay (Chromium thật + main/mixer.js THẬT làm bộ não giả).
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

  const mixer = new Mixer(cmd => { if (holder.page) holder.page.evaluate(c => window.__emit('mixer', c), cmd).catch(() => {}); });
  const holder = {}, calls = [];
  const page = await browser.newPage({ viewport: { width: 1920, height: 1080 } }); holder.page = page;
  page.on('pageerror', e => errors.push(String(e)));
  await page.exposeFunction('__main', async (m, a) => {
    calls.push([m, a, Date.now()]);
    switch (m) {
      case 'mixerSync': return mixer.syncCmd();
      case 'getLedDrawer': return true;
      case 'setLedDrawer': return a[0] === true;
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
        if (['mixerSync', 'getLedDrawer', 'setLedDrawer', 'ledPickClip', 'mixerCut', 'mixerTake', 'mixerToK', 'mixerFtb', 'mixerSetTrans', 'mixerTbar'].includes(m)) return window.__main(m, a || []);
        return null;
      }
    };
  });
  await page.goto('file://' + path.join(__dirname, '..', 'renderer', 'dashboard.html')); await page.waitForTimeout(600);
  const wait = ms => page.waitForTimeout(ms);
  const vis = sel => page.locator(sel).isVisible();
  const txt = sel => page.locator(sel).textContent();
  const tbCalls = () => calls.filter(c => c[0] === 'mixerTbar');
  const layers = () => page.evaluate(() => [...document.querySelectorAll('#mixbox .mx-layer')].map(l => { const cs = getComputedStyle(l); return { id: l.dataset.clip, op: Math.round(parseFloat(cs.opacity) * 100) / 100, clip: cs.clipPath }; }));
  const val = () => page.locator('#ledTbar').inputValue().then(Number);

  assert.equal(await vis('#ledPanel'), true, 'FULL: ngăn đang mở (nhớ từ lần trước)');
  // 1) chưa có clip: T-bar khoá; nút kiểu hiện FADE
  assert.equal(await page.locator('#ledTbar').isDisabled(), true, 'chưa có clip soi trước: T-bar khoá');
  assert.equal(await txt('#ledFade'), 'FADE');
  assert.ok(await vis('#ledTbar'), 'T-bar thấy được trong hàng nút');

  // 2) menu kiểu: chọn Wipe ← / Wipe ↓ / Merge, nút đổi nhãn, main nhớ kiểu + hướng; chọn thời gian giữ nguyên kiểu
  await page.click('#ledFadeMore'); await wait(60);
  assert.equal(await page.locator('#ledMenu .mitem[data-fx="fade"]').getAttribute('aria-checked'), 'true', 'mặc định Fade được đánh dấu');
  assert.equal(await page.locator('#ledMenu .mitem[aria-checked=true]').count(), 1, 'mặc định chỉ Fade được đánh dấu (0,8 s không có trong danh sách thời gian)');
  await page.click('#ledMenu .mitem[data-fx="wipe"][data-dir="left"]'); await wait(80);
  assert.equal(await vis('#ledMenu'), false, 'chọn xong thì đóng menu'); assert.deepEqual(mixer.trans, { type: 'wipe', ms: 800, dir: 'left' }, 'main nhớ Wipe ← giữ nguyên thời gian');
  assert.equal(await txt('#ledFade'), 'WIPE ←'); assert.ok((await page.locator('#ledFade').getAttribute('title')).includes('quét sang trái'), 'tooltip nói rõ hiệu ứng');
  await page.click('#ledFadeMore'); await page.click('#ledMenu .mitem[data-fx="wipe"][data-dir="down"]'); await wait(80);
  assert.deepEqual(mixer.trans, { type: 'wipe', ms: 800, dir: 'down' }); assert.equal(await txt('#ledFade'), 'WIPE ↓');
  await page.click('#ledFadeMore'); assert.equal(await page.locator('#ledMenu .mitem[data-fx="wipe"][data-dir="down"]').getAttribute('aria-checked'), 'true', 'đúng hướng được đánh dấu');
  assert.equal(await page.locator('#ledMenu .mitem[data-fx="wipe"][data-dir="left"]').getAttribute('aria-checked'), 'false', 'hướng khác không đánh dấu');
  await page.click('#ledMenu .mitem[data-ms="2000"]'); await wait(80);
  assert.deepEqual(mixer.trans, { type: 'wipe', ms: 2000, dir: 'down' }, 'đổi thời gian giữ nguyên kiểu + hướng'); assert.equal(await txt('#ledFade'), 'WIPE ↓'); assert.equal(await txt('#ledFadeSec'), '2 s');
  await page.click('#ledFadeMore'); await page.click('#ledMenu .mitem[data-fx="merge"]'); await wait(80);
  assert.deepEqual(mixer.trans, { type: 'merge', ms: 2000 }, 'Merge không mang hướng'); assert.equal(await txt('#ledFade'), 'MERGE');
  await page.click('#ledFadeMore'); await page.click('#ledMenu .mitem[data-ms="1000"]'); await wait(80);
  // bàn phím trong menu: mũi tên qua cả hai cột, Escape đóng và trả focus
  await page.click('#ledFadeMore'); await wait(60);
  assert.equal(await page.evaluate(() => document.activeElement.dataset.fx), 'merge', 'focus vào kiểu đang dùng');
  await page.keyboard.press('ArrowDown'); await page.keyboard.press('Enter'); await wait(80);
  assert.deepEqual(mixer.trans, { type: 'wipe', ms: 1000, dir: 'left' }, 'chọn bằng bàn phím: Wipe ←'); assert.equal(await vis('#ledMenu'), false);
  assert.equal(await page.evaluate(() => document.activeElement.id), 'ledFadeMore', 'trả focus về nút');

  // 3) chọn clip: T-bar mở khoá; FADE dùng ĐÚNG kiểu đã chọn (wipe ← 1 s)
  await page.click('#ledPick'); await wait(400);
  assert.equal(await page.locator('#ledTbar').isDisabled(), false, 'có clip soi trước: T-bar dùng được');
  const cmds = []; const origEmit = mixer.emit; mixer.emit = c => { cmds.push(c); origEmit(c); };
  await page.click('#ledFade'); await wait(300);
  assert.deepEqual(cmds.filter(c => c.type === 'take').map(c => c.trans), [{ type: 'wipe', ms: 1000, dir: 'left' }], 'nút FADE/WIPE gửi đúng kiểu đã chọn');
  await wait(1000); assert.deepEqual((await layers()).map(l => l.id), ['k_thu']); assert.equal(await page.locator('#ledTbar').isDisabled(), true, 'clip đã đang chiếu: T-bar khoá (không có gì để chuyển)');
  await page.click('#ledK'); await wait(1300); assert.equal(mixer.state().onAir, 'K');   // về Karaoke bằng Wipe ← (hướng đã chọn)
  assert.deepEqual(cmds.filter(c => c.type === 'toK').map(c => c.trans), [{ type: 'wipe', ms: 1000, dir: 'left' }], 'về Karaoke cũng dùng kiểu đã chọn');
  assert.deepEqual(await layers(), [], 'về Karaoke xong: sạch');
  mixer.emit = origEmit;
  assert.equal(await page.locator('#ledTbar').isDisabled(), false, 'đang Karaoke + có clip soi: T-bar dùng được');

  // 4) kéo bằng chuột: kiểu Wipe ← 1 s; giữa chừng giữ nguyên, hiện % trong thanh trạng thái, chưa lên sóng
  const box = await page.locator('#ledTbar').boundingBox();
  const at = f => [box.x + 8 + (box.width - 16) * f, box.y + box.height / 2];
  await page.mouse.move(...at(0)); await page.mouse.down(); await page.mouse.move(...at(0.5), { steps: 8 }); await wait(250);
  let v = await val(); assert.ok(v >= 40 && v <= 60, 'kéo tới giữa thanh (' + v + ')');
  assert.equal(mixer.state().onAir, 'K', 'đang kéo: chưa lên sóng'); assert.ok(mixer.tb && Math.abs(mixer.tb.p * 100 - v) <= 3, 'main nhận đúng tiến độ (' + (mixer.tb && mixer.tb.p) + ' vs ' + v + ')');
  assert.ok(/^T-BAR \d+%$/.test(await txt('#ledStat')), 'thanh trạng thái báo T-BAR % (' + await txt('#ledStat') + ')');
  let L = await layers(); assert.equal(L.length, 1); { const m = /inset\(([^)]*)\)/.exec(L[0].clip); assert.ok(m, 'Program đang quét dở (' + L[0].clip + ')'); }
  await page.mouse.up(); await wait(120);
  assert.equal(await val(), v, 'nhả giữa chừng: giữ nguyên chỗ (không tự hít)'); assert.ok(mixer.tb, 'T-bar vẫn dở'); assert.equal(mixer.state().onAir, 'K');
  // kéo tiếp tới hết cỡ: lên sóng hẳn, thanh tự về 0, trạng thái báo LED
  await page.mouse.move(...at(0.5)); await page.mouse.down(); await page.mouse.move(box.x + box.width + 40, box.y + box.height / 2, { steps: 8 }); await page.mouse.up(); await wait(300);
  assert.equal(mixer.state().onAir, 'CLIP', 'kéo hết cỡ: lên LED'); assert.equal(mixer.tb, null); assert.equal(await val(), 0, 'thanh về 0 sau khi lên sóng');
  assert.equal(await txt('#ledStat'), 'LED: Clip thử'); assert.deepEqual((await layers()).map(l => [l.id, l.op]), [['k_thu', 1]]);
  assert.equal(await page.locator('#ledTbar').isDisabled(), true, 'lên rồi: khoá');
  await page.click('#ledK'); await wait(1300); assert.equal(mixer.state().onAir, 'K');

  // 5) hít về hai đầu khi nhả: gần 100 → lên sóng; gần 0 → huỷ
  const setv = async n => page.evaluate(n => { const e = document.getElementById('ledTbar'); e.value = String(n); e.dispatchEvent(new Event('input', { bubbles: true })); }, n);
  const rel = () => page.evaluate(() => document.getElementById('ledTbar').dispatchEvent(new Event('change', { bubbles: true })));
  await setv(60); await wait(80); assert.ok(mixer.tb, 'đang kéo dở'); await setv(2); await rel(); await wait(120);
  assert.equal(await val(), 0, 'nhả gần 0: hít về 0'); assert.equal(mixer.tb, null, 'và huỷ T-bar'); assert.deepEqual(await layers(), [], 'Program sạch'); assert.equal(mixer.state().onAir, 'K');
  await setv(70); await wait(80); await setv(98); await rel(); await wait(300);
  assert.equal(mixer.state().onAir, 'CLIP', 'nhả gần 100: hít và lên sóng'); assert.equal(await val(), 0); await page.click('#ledK'); await wait(1300);

  // 6) bàn phím: ←/→ nhích 5% · PageUp +20 · Home huỷ · End lên LED · Escape huỷ · ↑/↓ vẫn đi sang nút khác
  await page.focus('#ledTbar'); await page.keyboard.press('ArrowRight'); await wait(100);
  assert.equal(await val(), 5); assert.ok(mixer.tb && Math.abs(mixer.tb.p - 0.05) < 1e-9, 'ArrowRight: +5%'); assert.equal(await page.evaluate(() => document.activeElement.id), 'ledTbar', 'mũi tên ngang không làm focus lạc đi');
  await page.keyboard.press('PageUp'); await wait(80); assert.equal(await val(), 25); await page.keyboard.press('ArrowLeft'); await wait(80); assert.equal(await val(), 20);
  await page.keyboard.press('Escape'); await wait(100); assert.equal(await val(), 0, 'Escape: huỷ'); assert.equal(mixer.tb, null);
  await page.keyboard.press('ArrowRight'); await page.keyboard.press('ArrowRight'); await wait(80); assert.equal(await val(), 10); await page.keyboard.press('Home'); await wait(80); assert.equal(await val(), 0, 'Home: huỷ'); assert.equal(mixer.tb, null);
  await page.keyboard.press('End'); await wait(300); assert.equal(mixer.state().onAir, 'CLIP', 'End: lên LED'); assert.equal(await val(), 0);
  await page.click('#ledK'); await wait(1300);
  await page.focus('#ledTbar'); await page.keyboard.press('ArrowUp'); assert.notEqual(await page.evaluate(() => document.activeElement.id), 'ledTbar', '↑ đi sang nút khác như các nút còn lại');
  assert.equal(mixer.tb, null, 'điều hướng không làm nhúc nhích T-bar');
  // Escape khi thanh đang ở 0 không bị nuốt (để các lớp ngoài xử lý)
  await page.focus('#ledTbar'); const esc = await page.evaluate(() => new Promise(res => { let seen = false; const f = () => { seen = true; }; document.addEventListener('keydown', f); const e = new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }); document.getElementById('ledTbar').dispatchEvent(e); document.removeEventListener('keydown', f); res(seen); }));
  assert.equal(esc, true, 'Escape ở 0 không bị chặn');

  // 7) giới hạn tốc độ: 100 lần "input" trong ~100 ms → không quá ~8 lệnh gửi lên main, và LUÔN gửi nốt giá trị cuối
  const n0 = tbCalls().length;
  await page.evaluate(() => { const e = document.getElementById('ledTbar'); for (let i = 1; i <= 100; i++) { e.value = String(i * 0.5); e.dispatchEvent(new Event('input', { bubbles: true })); } });
  await wait(200);
  const sent = tbCalls().slice(n0); assert.ok(sent.length >= 1 && sent.length <= 8, 'bóp tốc độ: ' + sent.length + ' lệnh cho 100 sự kiện'); assert.ok(Math.abs(sent[sent.length - 1][1][0] - 0.5) < 1e-9, 'giá trị cuối (50%) luôn được gửi (' + sent[sent.length - 1][1][0] + ')');
  assert.ok(Math.abs(mixer.tb.p - 0.5) < 1e-9, 'main thấy đúng 50%');

  // 8) lệnh khác chen vào giữa lúc T-bar dở: CUT thắng, thanh về 0, Program chỉ còn clip vừa cắt
  await page.click('#ledCut'); await wait(350);
  assert.equal(mixer.tb, null, 'CUT huỷ T-bar'); assert.equal(await val(), 0, 'thanh về 0'); assert.deepEqual((await layers()).map(l => [l.id, l.op]), [['k_thu', 1]]); assert.equal(mixer.state().onAir, 'CLIP');
  await page.click('#ledK'); await wait(1300);
  await setv(40); await wait(80); assert.ok(mixer.tb); await page.click('#ledK'); await wait(300);   // đang kéo từ Karaoke: bấm Karaoke↔LED = cắt lên LED (take), T-bar kết thúc
  assert.equal(mixer.tb, null, 'Karaoke↔LED giữa chừng huỷ T-bar'); assert.equal(await val(), 0);
  await page.click('#ledK'); await wait(1300);

  // 9) cửa sổ khác thao tác (main phát tbar): thanh trạng thái theo; lên sóng thì thanh về 0 dù đang không kéo
  await page.evaluate(img => window.__emit('mixer', { type: 'tbar', p: 0.35, clip: { id: 'k_thu', name: 'Clip thử', kind: 'image', path: 'x', loop: true, audio: false, url: img }, trans: { type: 'fade', ms: 800 } }), url);
  await wait(100); assert.equal(await txt('#ledStat'), 'T-BAR 35%'); await page.evaluate(() => window.__emit('mixer', { type: 'tbar', p: 0, clip: { id: 'k_thu', kind: 'image', url: 'x' }, trans: { type: 'fade', ms: 800 } })); await wait(60);
  assert.equal(await txt('#ledStat'), 'KARAOKE', 'huỷ: trạng thái về KARAOKE');

  // 10) KARAOKE: không thấy T-bar (R1); không tràn ở các cỡ cửa sổ khi mở ngăn (FULL), T-bar còn đủ rộng để kéo
  for (const [w, h] of [[1920, 1080], [1600, 900], [1366, 768], [1280, 720]]) {
    await page.setViewportSize({ width: w, height: h }); await wait(150);
    const m = await page.evaluate(() => { const p = document.getElementById('ledPanel'), t = document.getElementById('ledTbar').getBoundingClientRect(), kids = [...p.children].map(e => e.getBoundingClientRect()); return { sw: p.scrollWidth, cw: p.clientWidth, tw: t.width, tops: kids.map(k => Math.round(k.top)), docSw: document.documentElement.scrollWidth, vw: innerWidth }; });
    assert.ok(m.sw <= m.cw + 1, `${w}px: panel tràn ngang`); assert.ok(m.docSw <= m.vw + 1, `${w}px: trang cuộn ngang`); assert.ok(new Set(m.tops.map(t => Math.round(t / 40))).size <= 2, `${w}px: các nút xuống dòng (${m.tops})`);
    assert.ok(m.tw >= 90, `${w}px: T-bar quá hẹp để kéo (${m.tw}px)`);
    // menu kiểu không tràn ra ngoài cửa sổ
    await page.click('#ledFadeMore'); await wait(60);
    const mr = await page.evaluate(() => { const r = document.getElementById('ledMenu').getBoundingClientRect(); return { l: r.left, t: r.top, r: r.right, b: r.bottom, vw: innerWidth, vh: innerHeight }; });
    assert.ok(mr.l >= 0 && mr.t >= 0 && mr.r <= mr.vw && mr.b <= mr.vh, `${w}px: menu kiểu tràn ra ngoài (${JSON.stringify(mr)})`);
    if (shots && w === 1280) await page.screenshot({ path: path.join(shots, 'led-tbar-menu-1280x720.png') });
    await page.keyboard.press('Escape'); await wait(40);
    if (shots && w === 1920) await page.screenshot({ path: path.join(shots, 'led-tbar-open-1920x1080.png') });
  }
  await page.setViewportSize({ width: 1920, height: 1080 });
  await page.evaluate(() => window.__emit('mode', 'KARAOKE')); await wait(150);
  assert.equal(await vis('#ledTbar'), false, 'KARAOKE: không thấy T-bar'); assert.equal(await vis('#ledDrawer'), false);

  assert.deepEqual(errors, [], 'không lỗi JS: ' + errors.join(' | '));
  await browser.close(); srv.close();
  console.log('13.7 giao diện (menu Kiểu Fade/Merge/Wipe 4 hướng + thời gian, nút theo kiểu đã chọn, T-bar kéo chuột/bàn phím, hít 2 đầu, bóp 30 lần/giây, lệnh khác huỷ T-bar, không tràn 4 cỡ, KARAOKE y như cũ): đạt');
})().catch(e => { console.error('13.7 UI THẤT BẠI:', e.message); process.exit(1); });
