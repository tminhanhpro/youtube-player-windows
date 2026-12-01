'use strict';
// GĐ12.10 — chọn thể loại có trường `kar` (Nền LED = 'off'): máy tính và điện thoại đặt Karaoke TRƯỚC khi tìm; thể loại thường giữ nguyên Karaoke.
const os = require('os'), path = require('path'), fs = require('fs'), assert = require('assert');
const { chromium } = require('playwright');
const { Store, Settings } = require('../main/store');
const { Controller } = require('../main/controller');
const { KaraokeServer } = require('../main/server');
const { Cats } = require('../main/data');
const S = require('../main/search');

(async () => {
  const browser = await chromium.launch(), errors = [];

  // ---------- A) cửa sổ máy tính (main giả)
  const page = await browser.newPage({ viewport: { width: 1920, height: 1080 } });
  page.on('pageerror', e => errors.push(String(e)));
  await page.addInitScript(() => {
    const handlers = {}; window.__calls = []; window.__kar = true;
    window.__emit = (ch, d) => (handlers[ch] || []).forEach(h => h(d));
    const cats = [{ name: 'Bolero', q: 'nhạc bolero', custom: false }, { name: 'Nền LED', q: 'visual led background màn hình led', custom: false, kar: 'off' }, { name: 'Karaoke Hay', q: 'nhạc hay', custom: true, kar: 'on' }];
    window.ytp = {
      on: (ch, cb) => { (handlers[ch] = handlers[ch] || []).push(cb); return () => {}; }, send: () => {},
      call: async (m, a) => {
        window.__calls.push([m, a, window.__kar]);
        if (m === 'initial') return { cats, favs: [], search: { version: 1, query: '', source: '', results: [], hasMore: false, page: 0, loading: false, error: null } };
        if (m === 'getMode') return 'KARAOKE';
        if (m === 'setKaraoke') { window.__kar = !!a[0]; return null; }
        if (m === 'bannerInit') return { list: [], cur: null, colors: ['#ffffff'] };
        if (m === 'sfxList' || m === 'dlIds') return [];
        return null;
      }
    };
    window.__push = () => window.__emit('state', { snap: { state: 'IDLE', nowPlaying: null, positionMs: 0, durationMs: 0, karaoke: window.__kar, netWait: false, dlVer: 0, queue: [], searchFilters: [] },
      info: { ip: '1.1.1.1', port: 8080, qr: null, host: '', remoteConnected: false, who: null, net: { text: 'Wi-Fi', icon: 'wifi' }, cfg: { gridCols: 3, fullscreenSec: 0, qrHidden: false, maxHeight: 720, backend: 'AUTO' } }, ui: {} });
  });
  await page.goto('file://' + path.join(__dirname, '..', 'renderer', 'dashboard.html')); await page.waitForTimeout(600);
  await page.evaluate(() => { window.__push(); window.__timer = setInterval(window.__push, 250); }); await page.waitForTimeout(200);
  const seq = () => page.evaluate(() => window.__calls.filter(c => c[0] === 'setKaraoke' || c[0] === 'tvSearch').map(c => c[0] + ':' + JSON.stringify(c[1])));
  const pick = async name => { await page.click('#catBtn'); await page.waitForTimeout(100); await page.click('#cats .cat:has-text("' + name + '")'); await page.waitForTimeout(350); };

  await page.evaluate(() => { window.__calls.length = 0; });   // bỏ lần tìm khởi động
  // A1) chọn Nền LED khi Karaoke đang BẬT: tắt Karaoke rồi mới tìm (đúng thứ tự), toast báo
  await pick('Nền LED');
  assert.deepEqual(await seq(), ['setKaraoke:[false]', 'tvSearch:["visual led background màn hình led"]']);
  assert.match(await page.evaluate(() => document.getElementById('toast').textContent), /TẮT Karaoke/);
  // A2) chọn lại Nền LED khi Karaoke đã tắt: không gọi setKaraoke thừa, vẫn tìm
  await page.evaluate(() => { window.__calls.length = 0; }); await pick('Nền LED');
  assert.deepEqual(await seq(), ['tvSearch:["visual led background màn hình led"]']);
  // A3) thể loại thường (không kar): giữ nguyên trạng thái Karaoke, chỉ tìm
  await page.evaluate(() => { window.__calls.length = 0; }); await pick('Bolero');
  assert.deepEqual(await seq(), ['tvSearch:["nhạc bolero"]']);
  assert.equal(await page.evaluate(() => window.__kar), false, 'Bolero không đụng Karaoke');
  // A4) thể loại kar:'on' khi đang tắt: bật rồi mới tìm
  await page.evaluate(() => { window.__calls.length = 0; }); await pick('Karaoke Hay');
  assert.deepEqual(await seq(), ['setKaraoke:[true]', 'tvSearch:["nhạc hay"]']);
  assert.equal(errors.length, 0, 'lỗi JS máy tính: ' + errors.join('|'));

  // ---------- B) điện thoại (server thật)
  const store = new Store(fs.mkdtempSync(path.join(os.tmpdir(), 'ckui-'))), settings = new Settings(store); settings.seedAutoplay = false;
  Cats.save(store, [{ name: 'Bolero', q: 'nhạc bolero', custom: false }, { name: 'Nền LED', q: 'visual led background', custom: false, kar: 'off' }, { name: 'Hay', q: 'nhạc hay', custom: true, kar: 'on' }]);
  const ctl = new Controller(settings, store, path.join(__dirname, '..', 'main', 'seed.json'));
  const srv = new KaraokeServer({ ctl, settings, store, webDir: path.join(__dirname, '..', 'web'), uiDir: path.join(__dirname, '..', 'renderer') });
  const port = await srv.listen(); ctl.start();
  const seen = [];
  S.search = async (q, page, karaoke) => { seen.push({ q, karaoke: !!karaoke, tvKaraoke: ctl.karaoke }); return { hits: [{ videoId: 'abcdefghij' + (seen.length % 10), title: 'Bài ' + q, channel: 'K', durationSec: 200 }], hasMore: false }; };
  ctl.setKaraoke(true);
  const ctx = await browser.newContext({ viewport: { width: 390, height: 780 }, isMobile: true, hasTouch: true, locale: 'vi-VN' });
  const ph = await ctx.newPage(); ph.on('pageerror', e => errors.push(String(e)));
  await ph.setExtraHTTPHeaders({ authorization: 'Bearer ' + settings.token });
  await ph.goto('http://127.0.0.1:' + port + '/'); await ph.waitForTimeout(900);
  const openCat = async name => { await ph.tap('#btn-menu'); await ph.waitForTimeout(150); await ph.tap('#d-cats'); await ph.waitForTimeout(500); await ph.tap('#c-list .cn:has-text("' + name + '")'); await ph.waitForTimeout(1500); };

  // B1) Nền LED khi Karaoke bật: máy chủ (TV) thành tắt, ô Karaoke trên điện thoại tắt, câu tìm không có chữ karaoke
  await openCat('Nền LED');
  assert.equal(ctl.karaoke, false, 'TV bị ép tắt Karaoke');
  assert.equal(await ph.evaluate(() => document.getElementById('d-karaoke').checked), false);
  const last = seen[seen.length - 1]; assert.equal(last.q, 'visual led background'); assert.equal(last.karaoke, false);
  // B2) thể loại thường: không đụng Karaoke
  seen.length = 0; await openCat('Bolero'); assert.equal(ctl.karaoke, false); assert.equal(seen[seen.length - 1].q, 'nhạc bolero');
  // B3) kar:'on': bật cả TV lẫn ô trên điện thoại
  seen.length = 0; await openCat('Hay');
  assert.equal(ctl.karaoke, true); assert.equal(await ph.evaluate(() => document.getElementById('d-karaoke').checked), true);
  assert.equal(seen[seen.length - 1].karaoke, true);
  assert.equal(errors.length, 0, 'lỗi JS điện thoại: ' + errors.join('|'));

  console.log('12.10 chọn thể loại có kar (máy tính + điện thoại: đặt Karaoke trước khi tìm, không gọi thừa, thể loại thường giữ nguyên): đạt');
  await browser.close(); process.exit(0);
})().catch(e => { console.error(e); process.exit(1); });
