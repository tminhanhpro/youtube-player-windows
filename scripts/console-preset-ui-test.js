'use strict';
// S11.7k (Chromium thật, main giả) — bố cục mẫu phải đổi được khung Console ở FULL; «Về mặc định» trả đúng cỡ cũ. Chạy: node scripts/console-preset-ui-test.js
const assert = require('assert');
const { chromium, open } = require('./_layout-ui-helper');
const measure = page => page.evaluate(() => {
  const r = s => document.querySelector(s).getBoundingClientRect(), g = getComputedStyle(document.querySelector('#clipBox .clipgrid'));
  return { search: Math.round(r('#cardSearch').width), prev: Math.round(r('#ledPrev').width), clip: Math.round(r('#clipBox').height), queue: Math.round(r('#cardSearch .queue').height),
    rows: g.gridAutoRows, master: r('#masterPop').right <= innerWidth + 1, overflow: document.documentElement.scrollWidth > innerWidth || document.documentElement.scrollHeight > innerHeight,
    scroll: (e => e.scrollHeight - e.clientHeight)(document.querySelector('.right .card.now')) };
});
(async () => {
  const browser = await chromium.launch(), errors = [];
  for (const [width, height] of [[1920, 1080], [1366, 768]]) {
    const page = await open(browser, 'FULL', null, { width, height }, errors), tag = width + ': ';
    const apply = async id => { await page.evaluate(i => (i ? window.ytpLayoutCtl.applyPreset(i) : window.ytpLayoutCtl.resetSize()), id); await page.waitForTimeout(350); return measure(page); };
    const d = await measure(page), k = await apply('karaoke-lon'), c = await apply('cuoi'), s = await apply('san-khau'), back = await apply(null);
    assert.ok(k.search > d.search * 1.25, tag + 'Karaoke lớn: cột tìm bài rộng hơn ' + d.search + ' → ' + k.search);
    assert.ok(c.clip > d.clip * 1.1 && c.queue < d.queue && c.rows !== d.rows, tag + 'Cưới: khu clip cao, ô to, Playlist nhỏ lại ' + JSON.stringify([d, c]));
    assert.ok(s.prev > d.prev * 1.08 && s.queue < d.queue && s.rows !== d.rows, tag + 'Sân khấu: Preview rộng ' + d.prev + ' → ' + s.prev);
    assert.deepEqual(back, d, tag + 'Về mặc định trả đúng cỡ cũ');
    for (const m of [k, c, s]) assert.ok(m.master && !m.overflow && m.scroll <= Math.max(d.scroll, 1), tag + 'không tràn trang, Program không thêm cuộn ' + JSON.stringify(m));
    for (const id of ['cuoi', 'san-khau']) {   // Playlist nhỏ lại nhưng còn tiêu đề, ô dán link nằm trong card, không bị kiểu thu gọn cũ đè
      await apply(id);
      assert.ok(await page.evaluate(() => { const q = document.querySelector('#cardSearch .queue').getBoundingClientRect(); return [...document.querySelectorAll('#cardSearch .queue .qf')].every(e => !e.getClientRects().length || e.getBoundingClientRect().bottom <= q.bottom + 1); }), tag + id + ': chân Playlist (Đã hát) không bị cắt');
      assert.deepEqual(await page.evaluate(() => { const q = document.querySelector('#cardSearch .queue').getBoundingClientRect(), l = document.querySelector('#plLink').getBoundingClientRect(), b = document.querySelector('#plAdd').getBoundingClientRect();
        return [l.width > 60, l.left >= q.left, b.right <= q.right + 1, document.querySelector('#cardSearch .queue .qh b').getClientRects().length > 0]; }), [true, true, true, true], tag + id + ': Playlist còn nguyên');
    }
    await page.close();
  }
  const kp = await open(browser, 'KARAOKE', null, null, errors);
  await kp.evaluate(() => window.ytpLayoutCtl.applyPreset('san-khau'));
  assert.equal(await kp.evaluate(() => document.body.dataset.preset || ''), '', 'KARAOKE không nhận bố cục mẫu (R15)');
  await browser.close();
  assert.deepEqual(errors, [], errors.join(' | '));
  console.log('console-preset-ui-test: OK');
})().catch(e => { console.error(e.message || e); process.exit(1); });
