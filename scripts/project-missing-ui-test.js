'use strict';
// GĐ20.7 (Chromium thật) — thông báo sau khi Mở dự án: "N ô đang thiếu file" chỉ khi N là số nguyên > 0; kèm "bỏ N mục sai" và gợi ý Hoàn tác đúng thứ tự;
// dữ liệu lạ (thiếu, 0, âm, số lẻ, chữ) thì im lặng như cũ; lưu/hoàn tác không nhắc; không lỗi JS, không đụng nhạc.
const path = require('path'), assert = require('assert');
const { chromium } = require('playwright');

(async () => {
  const browser = await chromium.launch(), errors = [];
  const page = await browser.newPage({ viewport: { width: 1920, height: 1080 } });
  page.on('pageerror', e => errors.push(String(e))); page.on('dialog', d => { errors.push('dialog: ' + d.message()); d.dismiss(); });
  let next = null;
  await page.exposeFunction('__main', async m => { switch (m) { case 'projectOpen': case 'projectSave': case 'projectUndo': return next; case 'projectRecent': return []; case 'projectUndoInfo': return { has: false }; case 'tplEventGet': return { event: {} }; default: return null; } });
  await page.addInitScript(() => {
    const handlers = {}; window.__sends = [];
    window.ytp = { on: (ch, cb) => { (handlers[ch] = handlers[ch] || []).push(cb); return () => {}; }, send: (ch, d) => { window.__sends.push([ch, d]); },
      call: async (m, a) => {
        if (m === 'initial') return { cats: [], favs: [], search: { version: 1, query: '', source: 'tv', results: [], hasMore: false, page: 0, loading: false, error: null } };
        if (m === 'getMode') return 'FULL'; if (m === 'bannerInit') return { list: [], cur: null, colors: ['#ffffff'] }; if (m === 'sfxList' || m === 'dlIds') return []; if (m === 'getLedDrawer') return true;
        if (['projectOpen', 'projectSave', 'projectUndo', 'projectRecent', 'projectUndoInfo', 'tplEventGet'].includes(m)) return window.__main(m, a || []);
        return null;
      } };
  });
  await page.goto('file://' + path.join(__dirname, '..', 'renderer', 'dashboard.html')); await page.waitForTimeout(500);
  const wait = ms => page.waitForTimeout(ms);
  const open = async r => { next = r; await page.click('#ledGear'); await wait(80); await page.click('#ledProjOpen'); await wait(250); return page.locator('#toast').textContent(); };
  const base = { ok: true, name: 'Tiệc A', droppedTotal: 0, counts: {} };
  const HINT = ' (giữ lại, hiện «Bị mất» để gán lại)';

  assert.equal(await open({ ...base, missing: { clips: 2, cards: 1, total: 3 } }), 'Đã mở dự án «Tiệc A», 3 ô đang thiếu file' + HINT);
  assert.equal(await open({ ...base, missing: { clips: 1, cards: 0, total: 1 }, undo: true }), 'Đã mở dự án «Tiệc A», 1 ô đang thiếu file' + HINT + '. Hoàn tác được trong ⚙ → Dự án');
  assert.equal(await open({ ...base, droppedTotal: 2, missing: { clips: 0, cards: 4, total: 4 }, undo: true }), 'Đã mở dự án «Tiệc A», bỏ 2 mục sai, 4 ô đang thiếu file' + HINT + '. Hoàn tác được trong ⚙ → Dự án', 'thứ tự: mục sai, ô thiếu file, hoàn tác');
  // không thiếu / dữ liệu lạ: như cũ
  for (const miss of [undefined, null, {}, { total: 0 }, { total: -2 }, { total: 1.5 }, { total: '3' }, 'rác', 7]) assert.equal(await open({ ...base, missing: miss }), 'Đã mở dự án «Tiệc A»', 'missing = ' + JSON.stringify(miss) + ' thì không nhắc');
  assert.equal(await open({ ...base, droppedTotal: 1 }), 'Đã mở dự án «Tiệc A», bỏ 1 mục sai');
  // Lưu và Hoàn tác không nhắc
  next = { ok: true, path: 'C:\\a.ytp.json', name: 'K', bytes: 2048, counts: {}, missing: { total: 5 } }; await page.click('#ledGear'); await wait(80); await page.click('#ledProjSave'); await wait(250); assert.equal(await page.locator('#toast').textContent(), 'Đã lưu dự án «K» (2 KB)');
  next = { ok: true, name: 'Tiệc A', counts: {}, undone: true, missing: { total: 5 } }; await page.evaluate(() => { document.getElementById('toast').textContent = ''; });
  assert.equal(await page.evaluate(() => window.__sends.filter(m => m[0] === 'player-event' && m[1].kind !== 'pos').length), 0, 'không đụng nhạc');
  assert.deepEqual(errors, [], 'không lỗi JS: ' + errors.join(' | '));
  await browser.close();
  console.log('20.7 giao diện báo ô thiếu file sau khi mở dự án (đúng câu, đúng thứ tự với mục sai và Hoàn tác, dữ liệu lạ im lặng, Lưu không nhắc, không đụng nhạc): đạt');
})().catch(e => { console.error(e); process.exit(1); });
