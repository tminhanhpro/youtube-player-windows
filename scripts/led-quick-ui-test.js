'use strict';
require('./lib-console-led');
// GĐ13.12 — nút QUICK PLAY trong ngăn Bàn LED + mục "Quick Play" trong ⚙ (Chromium thật; main/mixer.js và main/store.js THẬT làm bộ não giả):
// khoá khi chưa có clip, lên LED theo kiểu/thời gian đã đặt, cùng clip thì khoá, menu ⚙ (đánh dấu, chọn, nhớ, bàn phím), không tràn 4 cỡ, KARAOKE không thấy.
const path = require('path'), http = require('http'), fs = require('fs'), os = require('os'), assert = require('assert');
const { chromium } = require('playwright');
const { Mixer, normClip } = require('../main/mixer');
const { Store, Settings } = require('../main/store');

const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8DwHwAFBQIAX8jx0gAAAABJRU5ErkJggg==', 'base64');

(async () => {
  const srv = http.createServer((q, r) => { r.writeHead(200, { 'content-type': 'image/png' }); r.end(PNG); });
  await new Promise(r => srv.listen(0, '127.0.0.1', r));
  const url = 'http://127.0.0.1:' + srv.address().port + '/c.png';
  const browser = await chromium.launch(), errors = [];
  const shots = process.env.LED_SHOT ? path.join(__dirname, '..', 'docs', 'nghiem-thu') : null; if (shots) fs.mkdirSync(shots, { recursive: true });
  const settings = new Settings(new Store(fs.mkdtempSync(path.join(os.tmpdir(), 'ytp-qui-'))));
  const holder = {}; const cmds = [];
  const mixer = new Mixer(cmd => { cmds.push(cmd); if (holder.page) holder.page.evaluate(c => window.__emit('mixer', c), cmd).catch(() => {}); });
  const calls = []; let pickN = 0;

  async function open(w, h) {
    const page = await browser.newPage({ viewport: { width: w, height: h } });
    page.on('pageerror', e => errors.push(String(e)));
    await page.exposeFunction('__main', async (m, a) => {
      calls.push([m, a]);
      switch (m) {
        case 'mixerSync': return mixer.syncCmd();
        case 'getLedDrawer': return true;
        case 'getLedAutoK': return true;
        case 'getLedQuick': return { fx: settings.quickPlayFx, sec: settings.quickPlaySec, ftb: settings.ftbSec };
        case 'setLedQuick': { const o = a[0] || {}; if (o.fx !== undefined) settings.quickPlayFx = o.fx; if (o.sec !== undefined) settings.quickPlaySec = o.sec; if (o.ftb !== undefined) settings.ftbSec = o.ftb; return { fx: settings.quickPlayFx, sec: settings.quickPlaySec, ftb: settings.ftbSec }; }
        case 'ledPickClip': { pickN++; return mixer.doPreview(normClip({ id: 'k_' + pickN, name: 'Clip ' + pickN, kind: 'image', path: 'x', url })); }
        case 'mixerQuickPlay': return mixer.quickPlay(a[0], settings.quickPlayFx, settings.quickPlaySec);
        case 'mixerCut': return mixer.cut(a[0]);
        case 'mixerToK': return mixer.toK(a[0]);
        case 'mixerSetTrans': return mixer.setTrans(a[0]);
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
          if (m === 'getMode') return 'FULL';
          if (m === 'bannerInit') return { list: [], cur: null, colors: ['#ffffff'] };
          if (m === 'sfxList' || m === 'dlIds') return [];
          if (['mixerSync', 'getLedDrawer', 'getLedAutoK', 'getLedQuick', 'setLedQuick', 'ledPickClip', 'mixerQuickPlay', 'mixerCut', 'mixerToK', 'mixerSetTrans'].includes(m)) return window.__main(m, a || []);
          return null;
        }
      };
    });
    await page.goto('file://' + path.join(__dirname, '..', 'renderer', 'dashboard.html')); await page.waitForTimeout(500);
    return page;
  }
  const page = await open(1920, 1080); holder.page = page;
  const wait = ms => page.waitForTimeout(ms);
  const vis = sel => page.locator(sel).isVisible();
  const ids = sel => page.evaluate(s => [...document.querySelectorAll(s + ' .mx-layer')].map(l => l.dataset.clip), sel);
  const checked = sel => page.evaluate(s => [...document.querySelectorAll(s)].filter(b => b.getAttribute('aria-checked') === 'true').map(b => b.dataset.qfx || b.dataset.qsec), sel);
  const lastCmd = t => cmds.filter(c => c.type === t).pop();

  // 1) FULL, ngăn mở: có nút QUICK PLAY, khoá khi chưa có clip, mở khoá khi soi trước; tooltip nói rõ cách chạy
  assert.equal(await vis('#ledQuick'), true, 'FULL: có nút Quick Play'); assert.equal(await page.locator('#ledQuick').textContent(), 'QUICK PLAY');
  assert.equal(await page.locator('#ledQuick').isDisabled(), true, 'chưa có clip: khoá');
  await page.click('#ledPick'); await wait(300);
  assert.equal(await page.locator('#ledQuick').isDisabled(), false, 'có clip soi trước: mở khoá');
  const tip = await page.locator('#ledQuick').getAttribute('title'); assert.ok(tip.includes('theo T-Bar') && tip.includes('0,8 giây'), 'tooltip nêu cách chạy hiện tại (13.16: theo ô T-Bar 1 = Fade 0,8 giây, không phải thời gian Quick Play): ' + tip);
  assert.deepEqual(await ids('#mixbox'), [], 'soi trước chưa lên LED');

  // 2) bấm: mặc định "theo T-Bar" = kiểu đang chọn (Fade) với thời gian Quick Play 1 giây; nút FADE vẫn 0,8 s
  await page.click('#ledQuick'); await wait(1300);
  assert.equal(mixer.state().onAir, 'CLIP'); assert.deepEqual(lastCmd('take').trans, { type: 'fade', ms: 1000 }, 'Quick Play: Fade 1 giây');
  assert.deepEqual(await ids('#mixbox'), ['k_1'], 'clip lên khung Program');
  assert.deepEqual(mixer.trans, { type: 'fade', ms: 800 }, 'không đổi kiểu mặc định của nút FADE'); assert.equal(await page.locator('#ledFadeSec').textContent(), '0,8 s');
  assert.equal(await page.locator('#ledQuick').isDisabled(), true, 'clip đang chiếu rồi: Quick Play khoá');

  // 3) menu ⚙: 11 mục, đánh dấu đúng cài đặt, bàn phím chạy vòng, Escape trả focus
  await page.click('#ledGear'); await wait(60);
  assert.equal(await page.locator('#ledOpts .mitem').count(), 24, '(UX.5d: nhóm Dự án (Lưu, Mở, Hoàn tác, Lưu kèm file) đã rời ⚙, 28 → 24) (UX.5b: «Về mặc định» đã dời sang Cài đặt → Dự án, 29 → 28) (UX.5a: 4 nút kiểu ô T-Bar + 2 chọn file + 2 bỏ file Stinger đã dời sang ngăn CHUẨN BỊ, 37 → 29) 1 công tắc + 8 kiểu (6 + Stinger 1/2, 13.14; CubeZoom 13.17) + 5 thời gian + 6 thời gian FTB + 4 nút kiểu ô T-Bar (13.16) + 2 chọn file Stinger + 2 bỏ file Stinger + 1 Thông tin lễ cưới (16.6) + 1 Soạn mẫu Template (16.7a) + 2 Lưu/Mở dự án (20.2, cuối cột trái, sau thời gian FTB) + 3 mục thêm ở GĐ20 (Hoàn tác mở dự án 20.4, Gói file 20.3, Về mặc định 20.6) + 1 công tắc Long View đổi màu (21L.3) + 1 Cài đặt… (U1.1, ngay trước nhóm Template)'); assert.deepEqual(await checked('#ledOpts [data-qfx]'), ['tbar']); assert.deepEqual(await checked('#ledOpts [data-qsec]'), ['1']);
  const focusKey = () => page.evaluate(() => { const e = document.activeElement; return e.id || e.dataset.qfx || (e.dataset.qsec ? 's' + e.dataset.qsec : 'f' + e.dataset.ftbsec); });
  assert.equal(await focusKey(), 'ledAutoK'); await page.keyboard.press('ArrowDown'); assert.equal(await focusKey(), 'ledLvWarn', 'mục thứ hai: công tắc Long View đổi màu (21L.3)'); await page.keyboard.press('ArrowDown'); assert.equal(await focusKey(), 'tbar'); await page.keyboard.press('End'); assert.equal(await focusKey(), 'ledTplEdit', 'End -> mục cuối của menu (Soạn mẫu Template, 16.7a)'); await page.keyboard.press('ArrowUp'); assert.equal(await focusKey(), 'ledTplEvent', 'ArrowUp -> Thông tin lễ cưới (16.6)'); await page.keyboard.press('ArrowUp'); assert.equal(await focusKey(), 'ledSettings', 'ArrowUp -> Cài đặt… (U1.1, nhóm đứng trước Template)'); await page.keyboard.press('ArrowUp'); assert.equal(await focusKey(), 'f10', 'ArrowUp từ Cài đặt… -> thời gian FTB 10 s, mục cuối cột trái (UX.5d: nhóm Dự án đã rời ⚙; UX.5b: «Về mặc định» đã dời sang Cài đặt → Dự án; UX.5a: khối T-Bar/Stinger đã dời sang ngăn CHUẨN BỊ)'); await page.keyboard.press('ArrowDown');
  await page.keyboard.press('ArrowDown');   // U1.1: Cài đặt… nằm giữa Stinger và Thông tin lễ cưới
  await page.keyboard.press('ArrowDown'); assert.equal(await focusKey(), 'ledTplEdit', 'ArrowDown -> mục cuối (16.7a)'); await page.keyboard.press('ArrowDown'); assert.equal(await focusKey(), 'ledAutoK', 'chạy vòng'); await page.keyboard.press('ArrowUp'); assert.equal(await focusKey(), 'ledTplEdit', 'ArrowUp từ mục đầu chạy vòng về mục cuối');
  await page.keyboard.press('Home'); await page.keyboard.press('ArrowDown'); await page.keyboard.press('ArrowDown'); await page.keyboard.press('ArrowDown'); assert.equal(await focusKey(), 'cut');
  const sendsPlay = () => page.evaluate(() => window.__sends.filter(m => m[0] === 'player-event' && m[1].kind !== 'pos').length);
  await page.keyboard.press('Space'); await wait(120);   // Space chọn mục, KHÔNG làm nhạc tạm dừng
  assert.equal(settings.quickPlayFx, 'cut', 'chọn Cut bằng Space'); assert.deepEqual(await checked('#ledOpts [data-qfx]'), ['cut']); assert.equal(await vis('#ledOpts'), true, 'chọn xong menu vẫn mở (chọn tiếp thời gian)');
  assert.ok((await page.locator('#ledQuick').getAttribute('title')).includes('Cut') && !(await page.locator('#ledQuick').getAttribute('title')).includes('giây'), 'tooltip theo Cut, không nói giây');
  await page.click('#ledOpts [data-qsec="3"]'); await wait(80); assert.equal(settings.quickPlaySec, 3); assert.deepEqual(await checked('#ledOpts [data-qsec]'), ['3']);
  assert.equal(await sendsPlay(), 0, 'chọn mục không phát sinh lệnh trình phát');
  await page.keyboard.press('Escape'); await wait(60); assert.equal(await vis('#ledOpts'), false); assert.equal(await page.evaluate(() => document.activeElement.id), 'ledGear', 'trả focus ⚙'); assert.equal(await vis('#ledPanel'), true);

  // 4) clip mới + Cut: đi đường lệnh `cut`, lên ngay
  await page.click('#ledPick'); await wait(300); assert.equal(await page.locator('#ledQuick').isDisabled(), false, 'clip khác đang soi trước: Quick Play mở khoá lại');
  await page.click('#ledQuick'); await wait(300);
  assert.equal(lastCmd('cut').clip.id, 'k_2', 'Cut: lệnh cut'); assert.deepEqual(await ids('#mixbox'), ['k_2']);

  // 5) Wipe lấy hướng từ kiểu đang chọn ở nút FADE (Wipe ↑); thời gian 3 giây → ghi nhận lệnh
  await page.click('#ledFadeMore'); await page.click('#ledMenu [data-fx="wipe"][data-dir="up"]'); await wait(80);
  await page.click('#ledGear'); await page.click('#ledOpts [data-qfx="wipe"]'); await page.click('#ledOpts [data-qsec="0.5"]'); await page.keyboard.press('Escape'); await wait(60);
  await page.click('#ledPick'); await wait(300); await page.click('#ledQuick'); await wait(700);
  assert.deepEqual(lastCmd('take').trans, { type: 'wipe', ms: 500, dir: 'up' }, 'Wipe ↑, 0,5 giây'); assert.deepEqual(await ids('#mixbox'), ['k_3']);
  // theo T-Bar cũng lấy kiểu Wipe ↑ đang chọn
  await page.click('#ledGear'); await page.click('#ledOpts [data-qfx="tbar"]'); await page.keyboard.press('Escape'); await wait(60);
  await page.click('#ledPick'); await wait(300); await page.click('#ledQuick'); await wait(700);
  assert.deepEqual(lastCmd('take').trans, { type: 'wipe', ms: 500, dir: 'up' }, 'theo T-Bar: kiểu Wipe ↑ đang chọn');

  // 6) mở cửa sổ mới: đọc đúng cài đặt đã lưu (đánh dấu trong ⚙)
  const p2 = await open(1920, 1080);
  await p2.click('#ledGear'); await p2.waitForTimeout(60);
  assert.deepEqual(await p2.evaluate(() => [...document.querySelectorAll('#ledOpts [aria-checked=true]')].map(b => b.dataset.qfx || b.dataset.qsec || b.dataset.ftbsec || b.id)), ['ledAutoK', 'ledLvWarn', 'tbar', '0.5', '1'], 'cửa sổ mở sau đọc đúng cài đặt (ledLvWarn: công tắc Long View mặc định BẬT, 21L.3)');
  await p2.close();

  // 7) không tràn ở 4 cỡ (hàng nút + menu ⚙ hai cột nằm trong cửa sổ)
  for (const [w, h] of [[1920, 1080], [1600, 900], [1366, 768], [1280, 720]]) {
    await page.setViewportSize({ width: w, height: h }); await wait(150);
    const m = await page.evaluate(() => { const p = document.getElementById('ledPanel'), q = document.getElementById('ledQuick').getBoundingClientRect(), g = document.getElementById('ledGear').getBoundingClientRect(), t = document.getElementById('ledTbar').getBoundingClientRect(), kids = [...p.children].map(e => e.getBoundingClientRect()); return { sw: p.scrollWidth, cw: p.clientWidth, qw: q.width, gr: g.right, pr: p.getBoundingClientRect().right, tw: t.width, tops: kids.map(k => Math.round(k.top)), docSw: document.documentElement.scrollWidth, vw: innerWidth }; });
    assert.ok(m.sw <= m.cw + 1, `${w}px: panel tràn ngang`); assert.ok(m.docSw <= m.vw + 1, `${w}px: trang cuộn ngang`); assert.ok(new Set(m.tops.map(t => Math.round(t / 40))).size <= 2, `${w}px: nút xuống dòng (${m.tops})`);
    const con = await page.evaluate(() => document.body.classList.contains('console'));   // S11.7x: Console dùng T-bar dọc trong cột chuyển cảnh
    if (!con) assert.ok(m.tw >= 90, `${w}px: T-bar còn đủ rộng (${m.tw}px)`); if (!con) assert.ok(m.gr <= m.pr + 1 && m.pr - m.gr < 40, `${w}px: ⚙ sát mép phải`);
    await page.click('#ledGear'); await wait(60);
    const mr = await page.evaluate(() => { const r = document.getElementById('ledOpts').getBoundingClientRect(); return { l: r.left, t: r.top, r: r.right, b: r.bottom, vw: innerWidth, vh: innerHeight }; });
    assert.ok(mr.l >= 0 && mr.t >= 0 && mr.r <= mr.vw && mr.b <= mr.vh, `${w}px: menu ⚙ tràn ra ngoài (${JSON.stringify(mr)})`);
    if (shots && (w === 1920 || w === 1280)) await page.screenshot({ path: path.join(shots, `led-quick-menu-${w}x${h}.png`) });
    await page.keyboard.press('Escape'); await wait(40);
  }
  await page.setViewportSize({ width: 1920, height: 1080 });

  // 8) KARAOKE: không thấy nút (R1)
  await page.evaluate(() => window.__emit('mode', 'KARAOKE')); await wait(200);
  assert.equal(await vis('#ledQuick'), false, 'KARAOKE: không thấy Quick Play'); assert.equal(await vis('#ledDrawer'), false);
  assert.equal(await sendsPlay(), 0, 'suốt bài: không có lệnh trình phát');
  assert.deepEqual(errors, [], 'không lỗi JS: ' + errors.join(' | '));
  await browser.close(); srv.close();
  console.log('13.12 giao diện Quick Play (nút khoá/mở, lên LED theo kiểu + thời gian đặt, cùng clip thì khoá, Cut đi lệnh cut, Wipe theo hướng đang chọn, ⚙ 11 mục đánh dấu/bàn phím/nhớ, cửa sổ mở sau đọc đúng, không tràn 4 cỡ, KARAOKE không thấy): đạt');
})().catch(e => { console.error(e); process.exit(1); });
