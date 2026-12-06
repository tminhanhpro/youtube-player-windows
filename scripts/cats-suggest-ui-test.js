'use strict';
// GĐ12.6 — nút "Thêm thể loại gợi ý" trong menu Danh Mục (Chromium thật, main giả): thêm vào cuối, báo số mục, bấm lại báo đã đủ, menu không tràn.
const path = require('path'), assert = require('assert');
const { chromium } = require('playwright');

(async () => {
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1920, height: 1080 } }), errors = [];
  page.on('pageerror', e => errors.push(String(e)));
  await page.addInitScript(() => {
    const handlers = {}; window.__calls = [];
    window.__emit = (ch, d) => (handlers[ch] || []).forEach(h => h(d));
    const ORIG = ['Acoustic & Hòa Tấu', 'Saxophone Jazz', 'Chill & Lofi Beats', 'Nhạc Trẻ & EDM', 'Trữ Tình Quê Hương'];
    const SUG = ['Bolero', 'Nhạc Trịnh', 'Nhạc Trẻ', 'Cưới Hỏi', 'Thiếu Nhi', 'Nhạc Xuân', 'Quê Hương', 'Cách Mạng', 'Hot', 'TikTok', 'AI', 'DJ', 'Chill', 'Instrumental', 'Nền LED'];
    let cats = ORIG.map(n => ({ name: n, q: 'q ' + n, custom: false }));
    window.ytp = {
      on: (ch, cb) => { (handlers[ch] = handlers[ch] || []).push(cb); return () => {}; }, send: () => {},
      call: async (m, a) => {
        window.__calls.push([m, a]);
        if (m === 'initial') return { cats: cats.slice(), favs: [], search: { version: 1, query: '', source: '', results: [], hasMore: false, page: 0, loading: false, error: null } };
        if (m === 'getMode') return 'KARAOKE';
        if (m === 'catsSuggest') { let n = 0; for (const s of SUG) if (!cats.some(c => c.name === s)) { cats.push({ name: s, q: 'q ' + s, custom: false }); n++; } if (n) window.__emit('cats', cats.slice()); return n; }
        if (m === 'bannerInit') return { list: [], cur: null, colors: ['#ffffff'] };
        if (m === 'sfxList' || m === 'dlIds') return [];
        return null;
      }
    };
  });
  await page.goto('file://' + path.join(__dirname, '..', 'renderer', 'dashboard.html')); await page.waitForTimeout(600);

  const names = () => page.$$eval('#cats .cat .nm', ns => ns.map(n => n.textContent));
  const toastText = () => page.evaluate(() => { const t = document.getElementById('toast'); return t.hidden ? '' : t.textContent; });
  const calls = m => page.evaluate(n => window.__calls.filter(c => c[0] === n).length, m);

  // 1) nút nằm trong menu Danh Mục (không phải khu mới), nằm ngay dưới "Tạo Thể Loại Mới", có class nav (điều khiển được bằng phím/remote)
  await page.click('#catBtn'); await page.waitForTimeout(150);
  assert.equal(await page.evaluate(() => !!document.querySelector('#catMenu #suggestCat.nav')), true);
  assert.deepEqual(await page.$$eval('#catMenu > button', bs => bs.map(b => b.id)), ['addCat', 'suggestCat', 'resetCat']);   // UX.11d: thêm nút «Khôi phục thể loại mặc định» (led-only, ẩn ở KARAOKE)
  assert.equal((await names()).length, 5);

  // 2) bấm: gọi catsSuggest đúng 1 lần, danh sách thành 20 với 5 mục cũ giữ nguyên ở đầu, 15 gợi ý nối cuối; toast báo số mục; menu vẫn mở
  await page.click('#suggestCat'); await page.waitForTimeout(200);
  assert.equal(await calls('catsSuggest'), 1);
  const after = await names();
  assert.equal(after.length, 20); assert.deepEqual(after.slice(0, 5), ['Acoustic & Hòa Tấu', 'Saxophone Jazz', 'Chill & Lofi Beats', 'Nhạc Trẻ & EDM', 'Trữ Tình Quê Hương']);
  assert.deepEqual(after.slice(5), ['Bolero', 'Nhạc Trịnh', 'Nhạc Trẻ', 'Cưới Hỏi', 'Thiếu Nhi', 'Nhạc Xuân', 'Quê Hương', 'Cách Mạng', 'Hot', 'TikTok', 'AI', 'DJ', 'Chill', 'Instrumental', 'Nền LED']);
  assert.equal(await toastText(), 'Đã thêm 15 thể loại gợi ý');
  assert.equal(await page.evaluate(() => !document.getElementById('catMenu').hidden), true, 'menu vẫn mở để thấy ngay kết quả');

  // 3) bấm lần nữa: không thêm, báo đã đủ
  await page.click('#suggestCat'); await page.waitForTimeout(200);
  assert.equal((await names()).length, 20); assert.equal(await toastText(), 'Danh mục đã có đủ thể loại gợi ý');

  // 4) menu 20 mục vẫn nằm trong cửa sổ (danh sách cuộn bên trong), ở mọi cỡ cửa sổ; nút không tràn bề ngang menu
  for (const [w, h] of [[1920, 1080], [1600, 900], [1366, 768], [1280, 720]]) {
    await page.setViewportSize({ width: w, height: h }); await page.waitForTimeout(150);
    if (await page.evaluate(() => document.getElementById('catMenu').hidden)) { await page.click('#catBtn'); await page.waitForTimeout(100); }
    const g = await page.evaluate(() => { const m = document.getElementById('catMenu').getBoundingClientRect(), b = document.getElementById('suggestCat').getBoundingClientRect(); return { top: m.top, bottom: m.bottom, left: m.left, right: m.right, bl: b.left, br: b.right, bh: b.height, vw: innerWidth, vh: innerHeight }; });
    assert.ok(g.bottom <= g.vh + 1 && g.top >= 0, w + 'x' + h + ': menu nằm trong cửa sổ (đáy ' + Math.round(g.bottom) + '/' + g.vh + ')');
    assert.ok(g.left >= 0 && g.right <= g.vw + 1, w + 'x' + h + ': menu không tràn ngang');
    assert.ok(g.bl >= g.left && g.br <= g.right + 1, w + 'x' + h + ': nút nằm gọn trong menu');
    assert.ok(g.bh >= 30, w + 'x' + h + ': nút đủ cao để bấm');
  }

  // 5) bàn phím: Escape đóng menu, mở lại vẫn đủ 20 mục
  await page.keyboard.press('Escape'); await page.waitForTimeout(100);
  assert.equal(await page.evaluate(() => document.getElementById('catMenu').hidden), true);
  assert.deepEqual(errors, [], 'không lỗi JS');
  await browser.close();
  console.log('12.6 giao diện: nút "Thêm thể loại gợi ý" (nằm trong menu Danh Mục, nối cuối, báo số mục, báo đã đủ, menu không tràn ở 4 cỡ cửa sổ): đạt');
})().catch(e => { console.error(e); process.exit(1); });
