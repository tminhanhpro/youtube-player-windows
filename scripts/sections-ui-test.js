'use strict';
// UX.2c (Chromium thật) — gợi ý theo đoạn: KARAOKE không thấy gì (R15); FULL: chọn Kịch Bản, chạy tới đoạn «Phát biểu» thì hiện đúng nút gợi ý (chỉ hiện, KHÔNG tự bấm);
// bấm nút gợi ý mới chạy lệnh (đúng nút gốc); chọn tay đoạn khác; lệnh không có ở SMIX (FTB) không hiện; «Tắt gợi ý» gọi setSections; hộp Kịch Bản có ô chọn đoạn cho từng lá.
// Phía "tiến trình chính" dùng đúng Decks + runNext thật (chỉ giả việc phát nhạc/chữ).
require('./_them-menu');
const path = require('path'), assert = require('assert');
const { chromium } = require('playwright');
require('./lib-show-strips');
const { Decks } = require('../main/decks');
const { runNext } = require('../main/deckrun');
const S = require('../renderer/sections');

const mem = () => { const m = {}; return { get: (k, d) => (m[k] === undefined ? d : m[k]), set: (k, v) => { m[k] = JSON.parse(JSON.stringify(v)); } }; };
const banner = (label, section) => ({ type: 'banner', label, banner: { text: label }, ...(section ? { section } : {}) });
(async () => {
  const browser = await chromium.launch(), errors = [];
  async function open(mode) {
    const decks = new Decks(mem(), { sfxHas: () => true }), calls = []; let cfg = S.defaults();
    const A = decks.create('Đám cưới').deck.id;
    for (const c of [banner('Đón khách', 'don-khach'), banner('Chào quan khách'), banner('Lời phát biểu', 'phat-bieu'), banner('Cắt bánh kem', 'cat-banh')]) decks.addCard(A, c);
    const env = { sfx: () => 'ok', localOk: () => true, local: { now: () => 0, queue: () => 1 }, yt: { now: () => 0, queue: () => 1 }, banner: () => true };
    const page = await browser.newPage({ viewport: { width: 1920, height: 1080 } });
    page.on('pageerror', e => errors.push(String(e))); page.on('dialog', d => { errors.push('dialog: ' + d.message()); d.dismiss(); });
    const emit = (c, d) => page.evaluate(([cc, x]) => window.__emit(cc, x), [c, d]);
    await page.exposeFunction('__ctl', async (m, a) => {
      calls.push([m, a]);
      switch (m) {
        case 'initial': return { cats: [], favs: [], search: { version: 1, query: '', source: 'tv', results: [], hasMore: false, page: 0, loading: false, error: null } };
        case 'getMode': return mode; case 'getScreen': return 'LIVE'; case 'setScreen': return a[0]; case 'getSettings': return { tvOutput: 'AUTO' };
        case 'decksList': return decks.list(); case 'deckLive': return decks.getLive();
        case 'getSections': return cfg; case 'setSections': cfg = S.normalize(a[0]); await emit('sections-conf', cfg); return cfg;
        case 'deckSetActive': { const ok = decks.setActive(a[0]); if (ok) await emit('decks-live', decks.getLive()); return ok; }
        case 'deckRunNext': { const r = runNext(decks, a[0], env); if (r.marked) await emit('decks-live', decks.getLive()); return r; }
        case 'cardUpdate': { const r = decks.updateCard(a[0], a[1], a[2]); await emit('decks-list', decks.list()); return r; }
        default: return null;
      }
    });
    await page.addInitScript(() => {
      const hd = {}; window.__emit = (c, d) => (hd[c] || []).forEach(f => f(d));
      window.ytp = { on: (c, cb) => { (hd[c] = hd[c] || []).push(cb); return () => {}; }, send() {}, call: (n, a) => window.__ctl(n, a) };
      try { localStorage.removeItem('goCooldown'); } catch (e) { /* bỏ qua */ }
      window.__clicked = []; document.addEventListener('click', e => { const b = e.target.closest && e.target.closest('button'); if (b && b.id) window.__clicked.push(b.id); }, true);
    });
    await page.goto('file://' + path.join(__dirname, '..', 'renderer', 'dashboard.html')); await page.waitForTimeout(500);
    await emit('state', { snap: { state: 'IDLE', nowPlaying: null, positionMs: 0, durationMs: 0, karaoke: true, netWait: false, dlVer: 0, queue: [], searchFilters: [] }, info: { ip: '1.2.3.4', port: 8080, qr: null, host: '', remoteConnected: false, who: null, token: 't', net: { text: 'Wi-Fi', icon: 'wifi' }, cfg: { gridCols: 3, fullscreenSec: 0, qrHidden: false, maxHeight: 720, backend: 'AUTO' } } });   // UX.4a: bổ sung net/cfg như các test UI khác (renderState đọc info.net)
    await page.waitForTimeout(250);
    return { page, calls, decks, A, emit, cfg: () => cfg };
  }
  const vis = (p, s) => p.locator(s).first().isVisible(), n = (calls, m) => calls.filter(x => x[0] === m).length;

  // ---------- KARAOKE: không thấy thanh gợi ý, không ô chọn đoạn (R15)
  const K = await open('KARAOKE');
  assert.equal(await vis(K.page, '#goHintBar'), false); assert.equal(await vis(K.page, '#goSec'), false);

  // ---------- FULL
  const F = await open('FULL'), p = F.page;
  assert.equal(await vis(p, '#goHintBar'), false, 'chưa chọn Kịch Bản: không có gợi ý');
  await p.selectOption('#goDeck', F.A); await p.waitForTimeout(250);
  assert.equal(await vis(p, '#goHintBar'), true, 'lá kế «Đón khách» có đoạn: hiện gợi ý theo lá kế');
  assert.match(await p.locator('#goHintName').textContent(), /Đón khách/);
  assert.deepEqual(await p.locator('#goHints button').allTextContents(), ['Chữ chào mừng', 'Phát / Dừng', 'Màn chờ'], 'nút gợi ý mẫu của «Đón khách»');
  assert.equal((await p.evaluate(() => window.__clicked)).filter(x => ['scrStandby', 't-bnr', 'b-play'].includes(x)).length, 0, 'CHỈ gợi ý: chưa tự bấm gì');
  await p.selectOption('#goCool', '0');
  for (let i = 0; i < 3; i++) { await p.locator('#goBtn').click(); await p.waitForTimeout(200); }   // chạy Đón khách, Chào quan khách, Lời phát biểu
  assert.match(await p.locator('#goHintName').textContent(), /Phát biểu/, 'đang chạy lá thuộc «Phát biểu»');
  assert.deepEqual(await p.locator('#goHints button').allTextContents(), ['MC nói', 'Chữ chào mừng', 'Màn chờ']);
  assert.equal(await p.evaluate(() => window.__clicked.includes('scrStandby')), false, 'vẫn chưa tự bấm');
  await p.locator('#goHints button[data-cmd="standby"]').click(); await p.waitForTimeout(100);
  assert.equal(await p.evaluate(() => window.__clicked.includes('scrStandby')), true, 'bấm nút gợi ý = chạy đúng lệnh gốc (nút Màn chờ)');
  // chọn tay đoạn khác (Cắt bánh): FTB có ở FULL
  await p.selectOption('#goSec', 'cat-banh'); await p.waitForTimeout(100);
  assert.deepEqual(await p.locator('#goHints button').allTextContents(), ['Replay', 'Cổ vũ', 'FTB']);
  await p.selectOption('#goSec', ''); await p.waitForTimeout(100); assert.match(await p.locator('#goHintName').textContent(), /Phát biểu/, 'về «tự theo kịch bản»');
  // hộp Kịch Bản: ô chọn đoạn từng lá (gọi cardUpdate)
  const D = await open('FULL'), dp = D.page;   // cửa sổ mới chưa «dùng» bộ nào: đã «dùng» một bộ thì hộp Kịch Bản mở ra màn hình chạy (.klive), không phải màn hình soạn (.kmanage)
  await dp.locator('#t-deck').click(); await dp.waitForTimeout(300);
  const sels = dp.locator('.kcrow select.ksec'); await sels.first().waitFor({ timeout: 3000 });
  assert.equal(await sels.count(), 4); assert.equal(await sels.nth(0).inputValue(), 'don-khach'); assert.equal(await sels.nth(1).inputValue(), '');
  await sels.nth(1).selectOption('khai-tiec'); await dp.waitForTimeout(200);
  assert.ok(D.calls.some(c => c[0] === 'cardUpdate' && c[1] && c[1][2] && c[1][2].section === 'khai-tiec'), 'đổi đoạn gửi cardUpdate'); assert.equal(D.decks.get(D.A).cards[1].section, 'khai-tiec');
  await dp.keyboard.press('Escape'); await dp.waitForTimeout(200);
  // Tắt gợi ý
  await p.locator('#goHintOff').click(); await p.waitForTimeout(200);
  assert.equal(n(F.calls, 'setSections'), 1); assert.equal(F.cfg().on, false); assert.equal(await vis(p, '#goHintBar'), false, 'đã tắt: thanh gợi ý ẩn');

  // ---------- SMIX: lệnh chỉ có ở FULL (FTB) không hiện
  const M = await open('SMIX'), q = M.page;
  await q.selectOption('#goDeck', M.A); await q.waitForTimeout(250); await q.selectOption('#goSec', 'cat-banh'); await q.waitForTimeout(100);
  assert.deepEqual(await q.locator('#goHints button').allTextContents(), ['Cổ vũ'], 'SMIX: FTB và Replay LED (chỉ FULL) không hiện, còn Cổ vũ');

  await browser.close();
  assert.deepEqual(errors, [], 'không có lỗi trang: ' + errors.join(' | '));
  console.log('sections-ui-test: OK');
})().catch(e => { console.error(e); process.exit(1); });
