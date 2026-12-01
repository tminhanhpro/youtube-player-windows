'use strict';
// GĐ12.7 — dải chip lọc Karaoke trên remote điện thoại (server thật + trang web thật trong Chromium cỡ điện thoại; chỉ giả phần tìm YouTube).
const os = require('os'), path = require('path'), fs = require('fs'), assert = require('assert');
const { chromium } = require('playwright');
const { Store, Settings } = require('../main/store');
const { Controller } = require('../main/controller');
const { KaraokeServer } = require('../main/server');
const S = require('../main/search');

(async () => {
  const store = new Store(fs.mkdtempSync(path.join(os.tmpdir(), 'chr-'))), settings = new Settings(store);
  settings.seedAutoplay = false;
  const ctl = new Controller(settings, store, path.join(__dirname, '..', 'main', 'seed.json'));
  const srv = new KaraokeServer({ ctl, settings, store, webDir: path.join(__dirname, '..', 'web'), uiDir: path.join(__dirname, '..', 'renderer') });
  const port = await srv.listen(); ctl.start();
  const base = 'http://127.0.0.1:' + port;

  const seen = [];   // mọi lần tìm đi qua search.search: câu, chip lúc tìm
  S.search = async (q, page, karaoke, filters) => { seen.push({ q, page, filters: (filters || []).slice() }); return { hits: [{ videoId: 'abcdefghij' + (seen.length % 10), title: 'Bài ' + q, channel: 'K', durationSec: 200 }], hasMore: false }; };

  const browser = await chromium.launch(), errors = [];
  const open = async (locale, w = 390, h = 780) => {
    const ctx = await browser.newContext({ viewport: { width: w, height: h }, isMobile: true, hasTouch: true, locale });
    const page = await ctx.newPage(); page.on('pageerror', e => errors.push(String(e)));
    await page.setExtraHTTPHeaders({ authorization: 'Bearer ' + settings.token });
    await page.goto(base + '/'); await page.waitForTimeout(900);
    return page;
  };
  const page = await open('vi-VN');
  const chips = () => page.$$eval('#kchips button[data-chip]', bs => bs.map(b => ({ id: b.dataset.chip, text: b.textContent.trim(), on: b.getAttribute('aria-pressed') === 'true' })));
  const onIds = async () => (await chips()).filter(c => c.id && c.on).map(c => c.id);
  const tap = id => page.tap('#kchips button[data-chip="' + id + '"]');
  const toastText = () => page.evaluate(() => { const t = document.getElementById('toast'); return t && !t.hidden ? t.textContent : ''; });
  const settle = ms => page.waitForTimeout(ms);

  // 1) đúng 6 chip, cùng id và thứ tự với máy tính; nhãn tiếng Việt; chưa bật chip nào và chưa có nút "Bỏ lọc"
  let c = await chips();
  assert.deepEqual(c.map(x => x.id), S.FILTER_CHIPS.map(x => x.id), 'chip điện thoại khớp bảng ở main/search.js');
  assert.deepEqual(c.map(x => x.text), S.FILTER_CHIPS.map(x => x.label), 'nhãn tiếng Việt khớp nhãn máy tính');
  assert.deepEqual(await onIds(), []); assert.equal(await page.$('#kchips .kclear'), null, 'chưa bật chip: chưa có Bỏ lọc');
  assert.equal(await page.evaluate(() => !document.getElementById('kchips').hidden), true);

  // 2) gõ câu tìm, rồi bật Tone nam: gửi lên máy chủ, chip đổi màu, tự tìm lại câu đó với đúng chip (chip đã đặt xong TRƯỚC khi tìm)
  await page.fill('#q', 'bolero'); await settle(1500);
  assert.deepEqual(seen.pop(), { q: 'bolero', page: 0, filters: [] }, 'tìm lần đầu chưa có chip'); seen.length = 0;
  await tap('tone_nam'); await settle(1200);
  assert.deepEqual(ctl.searchFilters, ['tone_nam'], 'máy tính nhận chip');
  assert.deepEqual(await onIds(), ['tone_nam']); assert.notEqual(await page.$('#kchips .kclear'), null, 'có chip bật: hiện Bỏ lọc');
  assert.deepEqual(seen, [{ q: 'bolero', page: 0, filters: ['tone_nam'] }], 'tìm lại đúng 1 lần, kèm chip vừa bật');
  const col = await page.$$eval('#kchips button[data-chip]', bs => bs.slice(0, 2).map(b => getComputedStyle(b).backgroundColor));
  assert.notEqual(col[0], col[1], 'chip đang bật đổi màu');

  // 3) bấm nhanh 2 chip liên tiếp: chỉ tìm lại 1 lần với cả hai chip
  seen.length = 0;
  await tap('song_ca'); await tap('remix'); await settle(1400);
  assert.deepEqual(ctl.searchFilters, ['tone_nam', 'song_ca', 'remix']);
  assert.deepEqual(seen, [{ q: 'bolero', page: 0, filters: ['tone_nam', 'song_ca', 'remix'] }], 'gộp các lần bấm liên tiếp thành 1 lần tìm');

  // 4) đã đủ 3 chip: bấm chip thứ 4 thì báo, không đổi, không tìm lại
  seen.length = 0;
  await tap('live'); await settle(900);
  assert.match(await toastText(), /Tối đa 3/); assert.deepEqual(await onIds(), ['tone_nam', 'song_ca', 'remix']); assert.deepEqual(ctl.searchFilters, ['tone_nam', 'song_ca', 'remix']); assert.equal(seen.length, 0);

  // 5) tắt một chip: bỏ khỏi danh sách, tìm lại
  await tap('song_ca'); await settle(1200);
  assert.deepEqual(ctl.searchFilters, ['tone_nam', 'remix']); assert.deepEqual(seen.pop(), { q: 'bolero', page: 0, filters: ['tone_nam', 'remix'] });

  // 6) máy tính (hoặc điện thoại khác) đổi chip: điện thoại này đổi theo trong khoảng vài giây, và KHÔNG tự tìm lại
  seen.length = 0; await settle(3300);   // qua khoảng "vừa tự bấm" để không bị bỏ qua
  ctl.setSearchFilters(['beat']); await settle(2600);
  assert.deepEqual(await onIds(), ['beat'], 'đồng bộ từ máy tính'); assert.equal(seen.length, 0, 'điện thoại không tự tìm lại khi máy kia đổi');

  // 7) Bỏ lọc: xoá hết, nút biến mất, tìm lại không chip
  await page.tap('#kchips .kclear'); await settle(1200);
  assert.deepEqual(ctl.searchFilters, []); assert.deepEqual(await onIds(), []); assert.equal(await page.$('#kchips .kclear'), null);
  assert.deepEqual(seen.pop(), { q: 'bolero', page: 0, filters: [] });

  // 8) chưa gõ gì: bật chip chỉ đặt bộ lọc (không xoá màn hình, không tìm), áp dụng cho lần tìm sau
  await page.fill('#q', ''); await settle(600); seen.length = 0;
  await tap('beat'); await settle(1000);
  assert.deepEqual(ctl.searchFilters, ['beat']); assert.equal(seen.length, 0, 'không có câu tìm: không tìm');
  await page.fill('#q', 'nhạc xuân'); await settle(1500);
  assert.deepEqual(seen.pop(), { q: 'nhạc xuân', page: 0, filters: ['beat'] }, 'lần tìm sau dùng chip đã bật');
  await tap('beat'); await settle(900);

  // 9) bố cục điện thoại: một hàng, cuộn ngang trong dải, trang không bị tràn ngang — ở 390px và cả máy nhỏ 320px
  for (const [w, h] of [[390, 780], [320, 640]]) {
    const pg = await open('vi-VN', w, h);
    const g = await pg.evaluate(() => { const b = document.getElementById('kchips'), bs = [...b.querySelectorAll('button')]; return { tops: [...new Set(bs.map(x => Math.round(x.getBoundingClientRect().top)))], minH: Math.min(...bs.map(x => x.getBoundingClientRect().height)), scroll: b.scrollWidth > b.clientWidth, pageW: document.documentElement.scrollWidth, vw: innerWidth }; });
    assert.equal(g.tops.length, 1, w + 'px: mọi chip cùng một hàng'); assert.ok(g.minH >= 36, w + 'px: chip đủ cao để chạm (' + g.minH + 'px)');
    assert.ok(g.pageW <= g.vw, w + 'px: trang không tràn ngang (' + g.pageW + '/' + g.vw + ')');
    await pg.context().close();
  }

  // 10) tìm theo kênh thì ẩn dải chip (kênh không ghép chip), về lại "Tên bài" thì hiện lại
  await page.tap('#btn-yt'); await settle(300);
  await page.tap('#y-modes button:nth-child(2)'); await settle(300);
  assert.equal(await page.evaluate(() => document.getElementById('kchips').hidden), true, 'chế độ Kênh: ẩn chip');
  await page.tap('#y-modes button:nth-child(1)'); await settle(300);
  assert.equal(await page.evaluate(() => document.getElementById('kchips').hidden), false, 'chế độ Tên bài: hiện chip');

  // 11) tiếng Anh: nhãn đổi theo ngôn ngữ, id giữ nguyên
  const en = await open('en-US');
  const ec = await en.$$eval('#kchips button[data-chip]', bs => bs.map(b => [b.dataset.chip, b.textContent.trim()]));
  assert.deepEqual(ec.map(x => x[0]), S.FILTER_CHIPS.map(x => x.id)); assert.deepEqual(ec.map(x => x[1]), ['Male key', 'Female key', 'Duet', 'Backing track', 'Live band', 'Remix']);

  assert.deepEqual(errors, [], 'không lỗi JS điện thoại');
  await browser.close();
  console.log('12.7 chip lọc Karaoke trên điện thoại (6 chip khớp máy tính, bật/tắt, tối đa 3, gộp lần bấm, tìm lại, đồng bộ từ máy tính, Bỏ lọc, ẩn ở chế độ Kênh, 1 hàng ở 390/320px, Việt/Anh): giao diện đạt');
  process.exit(0);
})().catch(e => { console.error(e); process.exit(1); });
