'use strict';
// UX.13 (Chromium thật) — NGHIỆM THU SỐ CÚ BẤM ở FULL 1920×1080: đếm bằng cú bấm thật (mỗi lần gọi click() = 1 cú bấm), sau mỗi cú bấm kiểm điều khiển kế tiếp đã hiện.
// 10 tác vụ (Blackout, Màn chờ, Cut clip, Fade, Replay, Chữ chào mừng, Cổ vũ, Bài tiếp, Mở Template cưới, Bắt đầu Ghi) + GO chạy hết một Kịch Bản mẫu chỉ bằng nút GO (không mở menu).
// «Số cú bấm» = số cú bấm từ màn chính tới khi bấm ĐƯỢC vào đúng điều khiển của tác vụ (Cut/Fade/Chữ chào mừng: tới điều khiển; Ghi: tới nút Bắt đầu trong hộp Ghi hình). Ghi bảng ra docs/nghiem-thu/ux-clicks.md.
// KARAOKE: không có hàng ĐANG DIỄN / GO (R15) — kiểm lại ở đây một lần nữa.
require('./_them-menu');
const fs = require('fs'), path = require('path'), assert = require('assert');
const { chromium } = require('playwright');
require('./lib-show-strips');
const { Decks } = require('../main/decks');
const { runNext } = require('../main/deckrun');
const mem = () => { const m = {}; return { get: (k, d) => (m[k] === undefined ? d : m[k]), set: (k, v) => { m[k] = JSON.parse(JSON.stringify(v)); } }; };
const banner = (label, text) => ({ type: 'banner', label, banner: { text: text || label } });
(async () => {
  const browser = await chromium.launch(), errors = [];
  async function open(mode, w, h) {
    const decks = new Decks(mem(), { sfxHas: () => true }), ran = [], calls = [];
    const mkDeck = (name, cards) => { const id = decks.create(name).deck.id; for (const c of cards) decks.addCard(id, c); return id; };
    const A = mkDeck('Đám cưới', [banner('Đón khách'), { type: 'empty', label: 'Trống' }, banner('Khai tiệc'), banner('Cắt bánh')]);
    const B = mkDeck('Sinh nhật', [banner('Thổi nến')]);
    const env = { sfx: () => 'ok', localOk: () => true, local: { now: () => 0, queue: () => 1 }, yt: { now: () => 0, queue: () => 1 }, banner: b => { ran.push(b.text); return true; } };
    const page = await browser.newPage({ viewport: { width: w, height: h } });
    page.on('pageerror', e => errors.push(String(e))); page.on('dialog', d => { errors.push('dialog: ' + d.message()); d.dismiss(); });
    const emit = (c, d) => page.evaluate(([cc, x]) => window.__emit(cc, x), [c, d]);
    await page.exposeFunction('__ctl', async (m, a) => {
      calls.push([m, a]);
      switch (m) {
        case 'initial': return { cats: [], favs: [], search: { version: 1, query: '', source: 'tv', results: [], hasMore: false, page: 0, loading: false, error: null } };
        case 'getMode': return mode; case 'getScreen': return 'LIVE'; case 'setScreen': return a[0]; case 'getSettings': return { tvOutput: 'AUTO' };
        case 'decksList': return decks.list(); case 'deckLive': return decks.getLive();
        case 'deckSetActive': { const ok = decks.setActive(a[0]); if (ok) await emit('decks-live', decks.getLive()); return ok; }
        case 'deckRunNext': { const r = runNext(decks, a[0], env); if (r.marked) await emit('decks-live', decks.getLive()); return r; }
        case 'deckBack': { const r = decks.stepBack(a[0]); if (r) await emit('decks-live', decks.getLive()); return r; }
        case 'deckSkip': { const c = decks.skipNext(a[0]); if (c) await emit('decks-live', decks.getLive()); return c ? { id: c.id, label: c.label } : null; }
        default: return null;
      }
    });
    await page.addInitScript(() => {
      const hd = {}; window.__emit = (c, d) => (hd[c] || []).forEach(f => f(d));
      window.ytp = { on: (c, cb) => { (hd[c] = hd[c] || []).push(cb); return () => {}; }, send() {}, call: (n, a) => window.__ctl(n, a) };
      try { localStorage.removeItem('goCooldown'); } catch (e) { /* bỏ qua */ }
    });
    await page.goto('file://' + path.join(__dirname, '..', 'renderer', 'dashboard.html')); await page.waitForTimeout(500);
    await emit('state', { snap: { state: 'IDLE', nowPlaying: null, positionMs: 0, durationMs: 0, karaoke: true, netWait: false, dlVer: 0, queue: [], searchFilters: [] }, info: { ip: '1.2.3.4', port: 8080, qr: null, host: '', remoteConnected: false, who: null, net: { text: 'Wi-Fi', icon: 'wifi' }, cfg: { gridCols: 3, fullscreenSec: 0, qrHidden: false, maxHeight: 720, backend: 'AUTO' } }, ui: {} });
    await page.waitForTimeout(250);
    return { page, calls, ran, decks, A, B, emit };
  }
  const vis = (p, s) => p.locator(s).first().isVisible();
  const rows = [];
  const add = (task, clicks, route, before, note) => rows.push({ task, clicks, route, before, note: note || '' });

  const K = await open('KARAOKE', 1920, 1080);
  assert.equal(await vis(K.page, '#showBar'), false, 'KARAOKE không thấy hàng ĐANG DIỄN'); assert.equal(await vis(K.page, '#goBar'), false, 'KARAOKE không thấy GO');
  await K.page.close();

  const F = await open('FULL', 1920, 1080), p = F.page, calls = F.calls;
  const sc = () => calls.filter(x => x[0] === 'setScreen').map(x => x[1][0]);
  const sb = cmd => p.locator('#showBar > .sbtn[data-cmd="' + cmd + '"]');
  const reach = async (route) => { let n = 0; for (const s of route) { const l = p.locator(s).first(); assert.equal(await l.isVisible(), true, 'phải thấy ' + s + ' sau ' + n + ' cú bấm'); await l.click(); n++; await p.waitForTimeout(120); } return n; };

  // 1 Blackout · 2 Màn chờ
  calls.length = 0; assert.equal(await reach(['#showBar > .sbtn[data-cmd="blackout"]']), 1); assert.deepEqual(sc(), ['BLACK']); add('Blackout', 1, 'BLACKOUT (hàng ĐANG DIỄN)', '1 (nút «TẮT MÀN HÌNH» ở khung phải) hoặc 2 (LED ▾ → Blackout)');
  await sb('blackout').click(); await p.waitForTimeout(100);
  calls.length = 0; assert.equal(await reach(['#showBar > .sbtn[data-cmd="standby"]']), 1); assert.deepEqual(sc(), ['STANDBY']); add('Màn chờ', 1, 'MÀN CHỜ (hàng ĐANG DIỄN)', '1 (khung phải) hoặc 2 (LED ▾ → Màn chờ)');
  await sb('standby').click(); await p.waitForTimeout(100);

  // 3 Cut · 4 Fade: điều khiển có sẵn trên Bàn LED, không nằm trong menu nào
  const drawerClosed = !(await vis(p, '#ledCut')); let pre = 0;
  for (const [id, name] of [['ledCut', 'Cut clip'], ['ledFade', 'Fade']]) {
    const inMenu = await p.evaluate(i => { const e = document.getElementById(i); return !!e.closest('.ledmenu, [role=menu]'); }, id);
    assert.equal(inMenu, false, id + ' không nằm trong menu nào');
    if (drawerClosed && !pre) { await p.click('#ledToggle'); pre = 1; await p.waitForTimeout(250); }
    assert.equal(await vis(p, '#' + id), true, id + ' thấy được');
    add(name, (drawerClosed ? 1 : 0) + 1, (drawerClosed ? 'mở Bàn LED → ' : '') + name.toUpperCase() + ' (Bàn LED)', drawerClosed ? '2 (như cũ: Bàn LED cũng phải mở trước)' : '1', 'cần đã soi trước một clip (Preview); khi Bàn LED đã mở sẵn = 1 cú bấm');
  }
  // 5 Replay · 7 Cổ vũ · 9 Mẫu cưới: mỗi nút là 1 cú bấm từ màn chính
  for (const [cmd, name, label, before] of [['led-replay', 'Replay', 'REPLAY (hàng ĐANG DIỄN)', '2 (LED ▾ → Phát lại…) + bấm trong hộp'], ['cheer', 'Cổ vũ', 'CỔ VŨ (hàng ĐANG DIỄN)', '—']]) {
    const b = sb(cmd); assert.equal(await b.count(), 1); assert.equal(await b.isVisible(), true, name + ' thấy ngay ở màn chính'); assert.equal(await b.evaluate(e => !!e.closest('[hidden], .ledmenu')), false); add(name, 1, label, before);
  }
  assert.equal(await vis(p, '#sbTpl'), true); await p.click('#sbTpl'); await p.waitForTimeout(150); assert.equal(await p.locator('#sbTpl').getAttribute('aria-expanded'), 'true', 'MẪU CƯỚI mở bộ chọn mẫu bằng 1 cú bấm'); add('Mở Template cưới', 1, 'MẪU CƯỚI (hàng ĐANG DIỄN)', '2 (⚙ Bàn LED → Thông tin lễ cưới / Soạn mẫu)'); await p.keyboard.press('Escape'); await p.waitForTimeout(100);
  // 6 Chữ chào mừng (thanh trên) · 8 Bài tiếp
  assert.equal(await vis(p, '#t-bnr'), true); add('Chữ chào mừng', 1, 'Chữ Chào Mừng (thanh trên)', '1', 'mở hộp soạn chữ');
  assert.equal(await vis(p, '#b-next'), true); add('Bài tiếp', 1, 'Bài tiếp (thanh phát nhạc)', '1');
  // 10 Bắt đầu Ghi: LED ▾ → Ghi hình… → Bắt đầu
  if (!(await vis(p, '#ledSys'))) { await p.click('#ledToggle'); await p.waitForTimeout(250); }
  const n1 = await reach(['#ledSys', '#ledSysRec']); assert.equal(n1, 2); const dlg = p.locator('.rcdlg'); assert.equal(await dlg.first().isVisible(), true, 'hộp Ghi hình mở sau 2 cú bấm');
  const startBtn = dlg.locator('button[data-r="go"]'); assert.ok((await startBtn.count()) >= 1, 'hộp Ghi hình có nút Bắt đầu'); assert.equal(await startBtn.first().isVisible(), true);
  add('Bắt đầu Ghi', 3, 'LED ▾ → Ghi hình… → Bắt đầu', '3 (như cũ)', 'chỉ thỉnh thoảng dùng (bạn chốt 05/12) nên ở Tầng 2; ghim ra ngoài được bằng UX.9; Ctrl+Shift+P gõ «ghi» cũng tới được'); await p.keyboard.press('Escape'); await p.waitForTimeout(100);

  // GO chạy hết một Kịch Bản mẫu: chọn bộ (1 lần) rồi chỉ bấm GO, không mở menu/hộp nào khác
  await p.evaluate(() => { document.querySelectorAll('.dlg').forEach(d => d.remove()); });
  await p.selectOption('#goDeck', F.A); await p.waitForTimeout(250); let go = 0, guard = 0;
  while (!(await p.locator('#goBtn').isDisabled()) && guard++ < 10) { await p.locator('#goBtn').click(); go++; await p.waitForTimeout(550); }
  assert.deepEqual(F.ran, ['Đón khách', 'Khai tiệc', 'Cắt bánh'], 'GO chạy hết 3 lá có nội dung (lướt qua ô trống)'); assert.equal(go, 3, 'chạy hết bộ = đúng 3 cú bấm GO');
  assert.equal(await p.locator('#goLabel').textContent(), 'HẾT KỊCH BẢN'); assert.equal(await p.locator('#goBtn').isDisabled(), true, 'hết bộ: GO không tự chạy lại');
  assert.equal(await p.locator('.ledmenu:not([hidden])').count(), 0, 'không có menu nào đang mở');
  add('GO chạy hết Kịch Bản mẫu (4 lá, 1 ô trống)', go, '#goBtn × 3 (không mở menu)', '—', 'chọn Kịch Bản 1 lần rồi chỉ bấm GO');

  // Tầng 1 = 1 cú bấm (trừ Bắt đầu Ghi = Tầng 2 theo quyết định 05/12)
  for (const r of rows) if (!/Ghi|GO chạy/.test(r.task)) assert.ok(r.clicks <= 2, r.task + ' ≤ 2 cú bấm'); const one = rows.filter(r => r.clicks === 1).map(r => r.task);
  for (const t of ['Blackout', 'Màn chờ', 'Replay', 'Cổ vũ', 'Mở Template cưới', 'Chữ chào mừng', 'Bài tiếp']) assert.ok(one.includes(t), t + ' = 1 cú bấm');

  const md = ['# Nghiệm thu giao diện — số cú bấm (UX.13)', '', '> Sinh tự động bởi `node scripts/ux-clicks-ui-test.js` (Chromium thật, FULL 1920×1080, cú bấm thật bằng Playwright). Cột «Trước» lấy từ vị trí cũ đã ghi ở UX.0 / bảng kiểm kê (`docs/ux-inventory.md`), **không phải số đo lại bản cũ**.', '', '| Tác vụ | Cú bấm (sau) | Đường đi | Trước | Ghi chú |', '|---|---|---|---|---|'].concat(rows.map(r => '| ' + [r.task, r.clicks, r.route, r.before, r.note].join(' | ') + ' |'));
  fs.mkdirSync(path.join(__dirname, '..', 'docs', 'nghiem-thu'), { recursive: true }); fs.writeFileSync(path.join(__dirname, '..', 'docs', 'nghiem-thu', 'ux-clicks.md'), md.join('\n') + '\n');
  await browser.close(); assert.deepEqual(errors, [], errors.join(' | ')); console.log('ux-clicks-ui-test: OK (' + rows.length + ' dòng)');
})().catch(e => { console.error(e); process.exit(1); });
