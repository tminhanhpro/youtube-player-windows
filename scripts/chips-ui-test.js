'use strict';
// GĐ12.4 — dải chip lọc Karaoke trong dashboard (Chromium thật, main giả): đúng 6 chip, bật/tắt, tối đa 3, "Bỏ lọc", tìm lại câu đang xem,
// đồng bộ khi điện thoại đổi chip, bàn phím, và dải chỉ cao 1 hàng (không đẩy lưới xuống quá một hàng).
const path = require('path'), assert = require('assert');
const { chromium } = require('playwright');
const { FILTER_CHIPS } = require('../main/search');

(async () => {
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1920, height: 1080 } }), errors = [];
  page.on('pageerror', e => errors.push(String(e)));
  await page.addInitScript(() => {
    const handlers = {}; window.__calls = []; window.__filters = [];
    window.__emit = (ch, d) => (handlers[ch] || []).forEach(h => h(d));
    const IDS = ['tone_nam', 'tone_nu', 'song_ca', 'beat', 'live', 'remix'];
    window.ytp = {
      on: (ch, cb) => { (handlers[ch] = handlers[ch] || []).push(cb); return () => {}; }, send: () => {},
      call: async (m, a) => {
        window.__calls.push([m, a]);
        if (m === 'initial') return { cats: [], favs: [], search: { version: 1, query: '', source: 'tv', results: [], hasMore: false, page: 0, loading: false, error: null } };
        if (m === 'getMode') return 'KARAOKE';
        if (m === 'setSearchFilters') { const out = []; for (const x of a[0]) if (IDS.includes(x) && !out.includes(x) && out.length < 3) out.push(x); window.__filters = out; return out.slice(); }
        if (m === 'bannerInit') return { list: [], cur: null, colors: ['#ffffff'] };
        if (m === 'sfxList' || m === 'dlIds') return [];
        return null;
      }
    };
    // main giả đẩy trạng thái xuống như app thật (mỗi 250 ms); chip lấy từ window.__filters
    window.__push = () => window.__emit('state', { snap: { state: 'IDLE', nowPlaying: null, positionMs: 0, durationMs: 0, karaoke: false, netWait: false, dlVer: 0, queue: [], searchFilters: window.__filters.slice() },
      info: { ip: '1.1.1.1', port: 8080, qr: null, host: '', remoteConnected: false, who: null, net: { text: 'Wi-Fi', icon: 'wifi' }, cfg: { gridCols: 3, fullscreenSec: 0, qrHidden: false, maxHeight: 720, backend: 'AUTO' } }, ui: {} });
    window.__search = (q, extra) => window.__emit('search', Object.assign({ version: 2, query: q, source: 'tv', results: [], hasMore: false, page: 0, loading: false, error: null }, extra || {}));
  });
  await page.goto('file://' + path.join(__dirname, '..', 'renderer', 'dashboard.html')); await page.waitForTimeout(600);
  await page.evaluate(() => { window.__push(); window.__timer = setInterval(window.__push, 250); });
  await page.waitForTimeout(150);

  const calls = m => page.evaluate(n => window.__calls.filter(c => c[0] === n).map(c => c[1]), m);
  const chips = () => page.$$eval('#chips .fchip', bs => bs.map(b => ({ id: b.dataset.chip, on: b.getAttribute('aria-pressed') === 'true' })));
  const onIds = async () => (await chips()).filter(c => c.on).map(c => c.id);
  const clearHidden = () => page.evaluate(() => document.getElementById('chipClear').hidden);
  const toastText = () => page.evaluate(() => { const t = document.getElementById('toast'); return t.hidden ? '' : t.textContent; });
  const click = id => page.click('#chips .fchip[data-chip=' + id + ']').then(() => page.waitForTimeout(120));

  // 1) đúng 6 chip theo bảng của main; có title tiếng Việt; có class nav; mặc định không chip nào bật, "Bỏ lọc" ẩn
  const meta = await page.$$eval('#chips .fchip', bs => bs.map(b => ({ id: b.dataset.chip, label: b.textContent.trim(), title: b.title, nav: b.classList.contains('nav') })));
  assert.deepEqual(meta.map(m => [m.id, m.label]), FILTER_CHIPS.map(c => [c.id, c.label]), 'chip trên giao diện khớp bảng ở main/search.js');
  for (const m of meta) { assert.ok(m.nav, m.id + ' có class nav'); assert.ok(m.title.length > 10, m.id + ' có title'); assert.ok(m.title.includes(FILTER_CHIPS.find(c => c.id === m.id).kw), m.id + ': title nói rõ từ khoá thêm vào câu tìm'); }
  assert.deepEqual(await onIds(), []); assert.equal(await clearHidden(), true, 'chưa bật chip nào: ẩn "Bỏ lọc"');

  // 2) bố cục: chỉ 1 hàng cao ~46px; chip nằm cùng một hàng ở cả cửa sổ rộng lẫn hẹp (hẹp thì cuộn ngang, không xuống dòng)
  const geo = () => page.evaluate(() => {
    const r = id => document.getElementById(id).getBoundingClientRect(), bar = r('chipbar'), cs = [...document.querySelectorAll('#chips .fchip')].map(b => Math.round(b.getBoundingClientRect().top));
    return { barH: Math.round(bar.height), tops: cs, gridTop: Math.round(r('grid').top), queueTop: Math.round(document.querySelector('.card.queue').getBoundingClientRect().top), chipsScroll: document.getElementById('chips').scrollWidth > document.getElementById('chips').clientWidth };
  });
  let g = await geo();
  assert.ok(g.barH >= 42 && g.barH <= 48, 'dải chip cao khoảng 44px, có ' + g.barH);
  assert.equal(new Set(g.tops).size, 1, 'mọi chip cùng một hàng: ' + g.tops);
  // so với khi không có dải: lưới chỉ xuống thêm đúng 1 hàng chip (dưới 80px), cột hàng đợi không dịch
  await page.addStyleTag({ content: '#chipbar{display:none!important}' }); await page.waitForTimeout(60);
  const g0 = await geo();
  assert.ok(g.gridTop - g0.gridTop > 0 && g.gridTop - g0.gridTop < 80, 'lưới chỉ xuống thêm một hàng chip: ' + (g.gridTop - g0.gridTop) + 'px');
  assert.equal(g.queueTop, g0.queueTop, 'cột hàng đợi không bị đẩy');
  await page.evaluate(() => { for (const s of document.querySelectorAll('style')) if (s.textContent.includes('#chipbar{display:none!important}')) s.remove(); });
  for (const [w, h] of [[1366, 768], [1280, 720]]) {
    await page.setViewportSize({ width: w, height: h }); await page.waitForTimeout(150);
    const gg = await geo(); assert.equal(new Set(gg.tops).size, 1, w + 'x' + h + ': chip vẫn một hàng (cuộn ngang khi chật)');
    assert.ok(gg.barH <= 50, w + 'x' + h + ': dải vẫn cao 1 hàng, có ' + gg.barH);
  }
  await page.setViewportSize({ width: 1920, height: 1080 }); await page.waitForTimeout(150);

  // 3) bật chip: gọi setSearchFilters, chip đổi màu, hiện "Bỏ lọc", tìm lại câu đang xem
  await page.evaluate(() => window.__search('bolero'));
  await click('tone_nam');
  assert.deepEqual((await calls('setSearchFilters')).pop(), [['tone_nam']]);
  assert.deepEqual(await onIds(), ['tone_nam']); assert.equal(await clearHidden(), false, 'có chip bật: hiện "Bỏ lọc"');
  assert.deepEqual(await calls('tvSearch'), [['bolero']], 'bật chip: tìm lại câu đang xem');
  const colors = await page.$$eval('#chips .fchip', bs => bs.slice(0, 2).map(b => getComputedStyle(b).backgroundColor));
  assert.notEqual(colors[0], colors[1], 'chip đang bật đổi màu');

  // 3b) bật 3 chip + hiện "Bỏ lọc": cả 6 chip và nút vẫn vừa dải ở cửa sổ thường, không bị cắt hay phải cuộn (kiểm ở 1920x1080 và 1366x768)
  await click('song_ca'); await click('remix');
  for (const [w, h] of [[1920, 1080], [1366, 768]]) {
    await page.setViewportSize({ width: w, height: h }); await page.waitForTimeout(150);
    const fit = await page.evaluate(() => { const c = document.getElementById('chips'), last = [...c.querySelectorAll('.fchip')].pop().getBoundingClientRect(), box = c.getBoundingClientRect();
      return { scroll: c.scrollWidth - c.clientWidth, clearVisible: !document.getElementById('chipClear').hidden, lastRight: Math.round(last.right), boxRight: Math.round(box.right) }; });
    assert.ok(fit.clearVisible && fit.scroll <= 0 && fit.lastRight <= fit.boxRight, w + 'x' + h + ': 6 chip + Bỏ lọc vừa một hàng không cắt: ' + JSON.stringify(fit));
  }
  await page.setViewportSize({ width: 1920, height: 1080 }); await page.waitForTimeout(150);
  await click('song_ca'); await click('remix');   // trở lại chỉ còn Tone nam bật cho các bước sau

  // 4) tối đa 3: chip thứ 4 bị từ chối, có báo, không gọi main
  await click('song_ca'); await click('remix');
  assert.deepEqual(await onIds(), ['tone_nam', 'song_ca', 'remix']);
  const n = (await calls('setSearchFilters')).length;
  await click('beat');
  assert.equal((await calls('setSearchFilters')).length, n, 'chip thứ 4: không gọi main');
  assert.ok((await toastText()).includes('Tối đa 3'), 'báo tối đa 3 bộ lọc: ' + (await toastText()));
  assert.deepEqual(await onIds(), ['tone_nam', 'song_ca', 'remix']);

  // 5) tắt một chip: chỉ gửi các chip còn lại
  await click('song_ca');
  assert.deepEqual((await calls('setSearchFilters')).pop(), [['tone_nam', 'remix']]); assert.deepEqual(await onIds(), ['tone_nam', 'remix']);
  await click('beat');   // giờ mới còn 2 chip nên bật được thêm
  assert.deepEqual(await onIds(), ['tone_nam', 'beat', 'remix'], 'bật thêm Beat chuẩn (onIds liệt kê theo thứ tự chip trên màn hình)');

  // 6) "Bỏ lọc": tắt hết, ẩn nút, focus về chip đầu, tìm lại
  const t0 = (await calls('tvSearch')).length;
  await page.click('#chipClear'); await page.waitForTimeout(150);
  assert.deepEqual((await calls('setSearchFilters')).pop(), [[]]); assert.deepEqual(await onIds(), []); assert.equal(await clearHidden(), true);
  assert.equal(await page.evaluate(() => document.activeElement.dataset.chip), 'tone_nam', 'Bỏ lọc: focus về chip đầu (nút vừa ẩn)');
  assert.equal((await calls('tvSearch')).length, t0 + 1, 'bỏ lọc: tìm lại không chip');

  // 7) điện thoại đổi chip (main đẩy trạng thái): giao diện theo, và KHÔNG tự tìm lại
  const t1 = (await calls('tvSearch')).length;
  await page.evaluate(() => { window.__filters = ['live', 'remix']; }); await page.waitForTimeout(400);
  assert.deepEqual(await onIds(), ['live', 'remix'], 'chip đổi từ điện thoại hiện lên máy tính'); assert.equal(await clearHidden(), false);
  assert.equal((await calls('tvSearch')).length, t1, 'điện thoại đổi chip: máy tính không tự tìm lại');
  await page.evaluate(() => { window.__filters = []; }); await page.waitForTimeout(400); assert.deepEqual(await onIds(), []);

  // 8) đang xem bài của một kênh: chip vẫn ghi nhận nhưng không đá người dùng ra khỏi danh sách kênh
  await page.evaluate(() => window.__search('Thúy Nga', { channel: 'Thúy Nga' }));
  const t2 = (await calls('tvSearch')).length;
  await click('beat');
  assert.deepEqual(await onIds(), ['beat']); assert.equal((await calls('tvSearch')).length, t2, 'xem kênh: không tìm lại');
  assert.ok((await toastText()).includes('lần tìm tiếp theo'), 'báo chip áp dụng cho lần tìm sau: ' + (await toastText()));
  await click('beat');
  await page.evaluate(() => window.__search('bolero'));

  // 9) chỉ dùng bàn phím: → sang chip kế, Enter bật/tắt
  await page.focus('#chips .fchip[data-chip=tone_nam]');
  await page.keyboard.press('ArrowRight'); await page.waitForTimeout(60);
  assert.equal(await page.evaluate(() => document.activeElement.dataset.chip), 'tone_nu', '→ chuyển sang chip kế bên');
  await page.keyboard.press('Enter'); await page.waitForTimeout(150);
  assert.deepEqual(await onIds(), ['tone_nu'], 'Enter bật chip đang focus');
  await page.keyboard.press(' '); await page.waitForTimeout(150);
  assert.deepEqual(await onIds(), [], 'Space tắt chip đang focus');

  // 10) chip hiện ở KARAOKE và FULL; SMIX (S9.3) không có card Tìm bài nên chip ẩn theo
  for (const m of ['KARAOKE', 'FULL', 'SMIX']) { await page.evaluate(x => window.__emit('mode', x), m); await page.waitForTimeout(60); assert.equal(await page.locator('#chipbar').isVisible(), m !== 'SMIX', (m === 'SMIX' ? 'chip ẩn ở ' : 'chip hiện ở ') + m); }

  assert.deepEqual(errors, [], errors.join('|'));
  await browser.close();
  console.log('12.4 dải chip lọc Karaoke (6 chip, bật/tắt, tối đa 3, Bỏ lọc, tìm lại, điện thoại đổi, bàn phím, 1 hàng): giao diện đạt');
  process.exit(0);
})().catch(e => { console.error(e); process.exit(1); });
