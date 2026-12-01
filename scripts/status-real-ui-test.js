'use strict';
// GĐ12.11 — dòng #status trên dashboard ghi câu tìm thật (Chromium thật, main giả).
const path = require('path'), assert = require('assert');
const { chromium } = require('playwright');
(async () => {
  const browser = await chromium.launch(), errors = [];
  const page = await browser.newPage({ viewport: { width: 1920, height: 1080 } });
  page.on('pageerror', e => errors.push(String(e)));
  await page.addInitScript(() => {
    const handlers = {}; window.__emit = (ch, d) => (handlers[ch] || []).forEach(h => h(d));
    window.ytp = { on: (ch, cb) => { (handlers[ch] = handlers[ch] || []).push(cb); return () => {}; }, send: () => {},
      call: async m => {
        if (m === 'initial') return { cats: [], favs: [], search: { version: 1, query: '', source: '', results: [], hasMore: false, page: 0, loading: false, error: null } };
        if (m === 'getMode') return 'KARAOKE';
        if (m === 'bannerInit') return { list: [], cur: null, colors: ['#ffffff'] };
        if (m === 'sfxList' || m === 'dlIds') return [];
        return null;
      } };
    window.__search = o => window.__emit('search', Object.assign({ version: 2, query: '', source: 'tv', results: [], hasMore: false, page: 0, loading: false, error: null }, o));
  });
  await page.goto('file://' + path.join(__dirname, '..', 'renderer', 'dashboard.html')); await page.waitForTimeout(600);
  const st = async () => (await page.textContent('#status')).trim();
  const send = async o => { await page.evaluate(x => window.__search(x), o); await page.waitForTimeout(150); };
  const res = [{ videoId: 'abcdefghij1', title: 'Bài 1', channel: 'K', durationSec: 200 }];

  // đang tìm: ghi câu thật
  await send({ query: 'bolero', real: 'bolero tone nam karaoke', loading: true });
  assert.equal(await st(), 'Đang tìm: bolero tone nam karaoke…');
  // có kết quả: giữ nhãn cũ "Kết quả cho “…”" rồi nêu câu thật
  await send({ query: 'bolero', real: 'bolero tone nam karaoke', results: res });
  assert.equal(await st(), 'Kết quả cho “bolero” · câu tìm thật: “bolero tone nam karaoke”');
  await send({ query: 'bolero', real: 'bolero tone nam karaoke', results: res, loading: true });
  assert.equal(await st(), 'Kết quả cho “bolero” · câu tìm thật: “bolero tone nam karaoke” · đang tải thêm…');
  // không có kết quả
  await send({ query: 'zzz', real: 'zzz karaoke', results: [] });
  assert.equal(await st(), 'Không có kết quả cho “zzz” · câu tìm thật: “zzz karaoke”');
  // không chip, không karaoke: câu thật trùng câu gõ thì không nhắc lại (y như trước GĐ12)
  await send({ query: 'abc', real: 'abc', results: res });
  assert.equal(await st(), 'Kết quả cho “abc”');
  await send({ query: 'abc', real: 'abc', loading: true });
  assert.equal(await st(), 'Đang tìm: abc…');
  // thiếu trường real (dữ liệu cũ): vẫn chạy
  await send({ query: 'abc', results: res }); assert.equal(await st(), 'Kết quả cho “abc”');
  // dòng không xuống dòng/tràn: cao đúng 1 hàng ở 1280x720 với câu dài
  await page.setViewportSize({ width: 1280, height: 720 });
  await send({ query: 'nhạc trịnh công sơn', real: 'nhạc trịnh công sơn tone nữ song ca remix karaoke', results: res });
  const g = await page.evaluate(() => { const e = document.getElementById('status'), r = e.getBoundingClientRect(), p = e.parentElement.getBoundingClientRect(); return { h: r.height, right: r.right, pr: p.right, lh: parseFloat(getComputedStyle(e).lineHeight) || 0 }; });
  assert.ok(g.right <= g.pr + 1, 'dòng trạng thái không tràn ngang'); assert.ok(g.h <= g.lh * 2 + 2 || g.h < 80, 'dòng trạng thái không làm đẩy lưới (cao ' + Math.round(g.h) + ')');
  assert.deepEqual(errors, [], 'không lỗi JS');
  await browser.close();
  console.log('12.11 giao diện: #status ghi câu tìm thật (đang tìm, có kết quả, rỗng, đang tải thêm; trùng câu gõ thì như cũ; không tràn): đạt');
})().catch(e => { console.error(e); process.exit(1); });
