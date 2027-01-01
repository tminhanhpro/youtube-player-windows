'use strict';
// UX.3 (Chromium thật) — chip trạng thái đầu ra (CHƯA XUẤT / ĐANG XUẤT / MÀN CHỜ / BLACKOUT / KARAOKE), dải «Đang lên LED / Tiếp theo»,
// ô clip: LIVE (đỏ) · PREVIEW (xanh) · TIẾP (vàng); KARAOKE không đổi (R1); không tràn ngang; chữ ≥ 14 px.
require('./_them-menu');
const path = require('path'), assert = require('assert');
const { chromium } = require('playwright');
require('./lib-show-strips');
const CLIP = (id, name, extra) => Object.assign({ id, name, type: 'local', file: 'C:\\v\\' + id + '.mp4', missing: false, loop: true, audio: false }, extra || {});
const CLIPS = { tabs: [{ id: 'tab1', name: 'Cưới', color: '#e53935', count: 4, missingCount: 0, slots: [CLIP('kclip1', 'Hoa hồng rơi'), CLIP('kclip2', 'Nền sao'), CLIP('kclip3', 'Pháo hoa'), CLIP('kclip4', 'Trái tim'), null, null, null, null, null, null, null, null] }], max: { tabs: 8, slots: 12 } };
const OUT = on => ({ displays: [{ id: 1, n: 1, label: 'Màn 1', pw: 1920, ph: 1080, host: true, primary: true }, { id: 2, n: 2, label: 'Màn 2 · HDMI', pw: 1920, ph: 1080, host: false, primary: false }], mode: 'AUTO', fullscreen: false, pickId: null, lost: false, target: { n: 2, label: 'Màn 2 · HDMI', pw: 1920, ph: 1080 },
  chip: on ? { on: true, text: 'Đang xuất 1920×1080', tip: 'Đang xuất ra «Màn 2 · HDMI».' } : { on: false, text: 'Chưa xuất', tip: 'Chưa có màn ngoài.' } });
(async () => {
  const browser = await chromium.launch(), errors = [];
  async function open(mode, w, h) {
    const page = await browser.newPage({ viewport: { width: w, height: h } });
    page.on('pageerror', e => errors.push(String(e))); page.on('dialog', d => { errors.push('dialog: ' + d.message()); d.dismiss(); });
    await page.addInitScript(([m, clips]) => {
      const hd = {}; window.__emit = (c, d) => (hd[c] || []).forEach(f => f(d));
      window.ytp = { on: (c, cb) => { (hd[c] = hd[c] || []).push(cb); return () => {}; }, send() {}, call: async (n, a) => n === 'initial' ? { cats: [], favs: [], search: { version: 1, query: '', source: 'tv', results: [], hasMore: false, page: 0, loading: false, error: null } } : n === 'getMode' ? m : n === 'setScreen' ? a[0] : n === 'getScreen' ? 'LIVE' : n === 'getSettings' ? { tvOutput: 'AUTO' } : n === 'getLedDrawer' ? true : n === 'clipsList' ? clips : null };
    }, [mode, CLIPS]);
    await page.goto('file://' + path.join(__dirname, '..', 'renderer', 'dashboard.html')); await page.waitForTimeout(500);
    await page.evaluate(q => window.__emit('state', { snap: { state: 'IDLE', nowPlaying: null, positionMs: 0, durationMs: 0, karaoke: true, netWait: false, dlVer: 0, queue: q, searchFilters: [] }, info: { ip: '1.2.3.4', port: 8080, qr: null, host: '', remoteConnected: false, who: null, net: { text: 'Wi-Fi', icon: 'wifi' }, cfg: { gridCols: 3, fullscreenSec: 0, qrHidden: false, maxHeight: 720, backend: 'AUTO' } }, ui: {} }), []);
    await page.evaluate(c => window.__emit('clips-list', c), CLIPS); await page.waitForTimeout(200);
    return page;
  }
  const txt = (p, s) => p.locator(s).first().innerText(), vis = (p, s) => p.locator(s).first().isVisible();
  const emit = async (p, ch, d) => { await p.evaluate(([c, x]) => window.__emit(c, x), [ch, d]); await p.waitForTimeout(80); };
  const mark = (p, i) => p.evaluate(n => { const el = document.querySelector('#clipGrid [data-slot="' + n + '"]'); const t = el && el.querySelector('.ctag'); return { mark: el ? el.dataset.mark : null, cls: el ? ['live', 'prev', 'next'].filter(c => el.classList.contains(c)) : [], tag: t ? t.textContent : null }; }, i);

  // ---------- FULL 1920×1080
  const p = await open('FULL', 1920, 1080);
  assert.equal(await vis(p, '#stateBar'), true, 'FULL thấy dải trạng thái');
  assert.equal(await txt(p, '#stBadge'), 'CHƯA XUẤT'); assert.equal(await vis(p, '#outState'), false, 'chưa xuất: chip U2.4 đã đủ, không nhãn thêm');
  assert.equal(await txt(p, '#stNow'), '—'); assert.equal(await txt(p, '#stNext'), 'Tiếp theo: —');
  // bật Output: đang ở Karaoke (chưa đưa clip nào lên LED) -> KARAOKE
  await emit(p, 'tv-output', OUT(true));
  assert.equal(await txt(p, '#stBadge'), 'KARAOKE'); assert.equal(await vis(p, '#outState'), true); assert.equal(await txt(p, '#outState'), 'KARAOKE'); assert.equal(await txt(p, '#stNow'), 'Karaoke');
  assert.equal(await txt(p, '#outChip'), '1920×1080', 'chip U2.4 giữ nguyên (một nguồn trạng thái)');
  for (let i = 0; i < 4; i++) assert.deepEqual(await mark(p, i), { mark: '', cls: [], tag: null }, 'chưa có ô nào được tô: ' + i);
  // clip 1 lên LED
  await emit(p, 'mixer', { type: 'take', clip: { id: 'kclip1', type: 'local', name: 'Hoa hồng rơi' }, trans: { type: 'cut', ms: 0 } });
  assert.equal(await txt(p, '#stBadge'), 'ĐANG XUẤT · MÀN A'); assert.equal(await vis(p, '#outState'), false, 'đang xuất bình thường: chip U2.4 là đủ'); assert.equal(await txt(p, '#stNow'), 'Hoa hồng rơi');
  assert.deepEqual(await mark(p, 0), { mark: 'live', cls: ['live'], tag: 'LIVE' });
  // clip 2 soi trước
  await emit(p, 'mixer', { type: 'preview', clip: { id: 'kclip2', type: 'local', name: 'Nền sao' } });
  assert.deepEqual(await mark(p, 1), { mark: 'prev', cls: ['prev'], tag: 'PREVIEW' }); assert.deepEqual(await mark(p, 0), { mark: 'live', cls: ['live'], tag: 'LIVE' }, 'LIVE giữ nguyên khi soi trước clip khác');
  // Tự chạy báo mục kế -> viền vàng + dòng Tiếp theo
  await emit(p, 'autorun', { running: true, total: 3, index: 0, clipId: 'kclip1', nextClipId: 'kclip3', waitingEnded: false, holding: false, mcLocked: false, cycle: 0, reason: '', source: 'list', deckId: '', deckName: '', cardId: '', ignored: 0 });
  assert.deepEqual(await mark(p, 2), { mark: 'next', cls: ['next'], tag: 'TIẾP' }); assert.equal(await txt(p, '#stNext'), 'Tiếp theo: Tự chạy: Pháo hoa');
  const col = await p.evaluate(() => { const g = i => getComputedStyle(document.querySelector('#clipGrid [data-slot="' + i + '"]')).borderTopColor; return [g(0), g(1), g(2)]; });
  assert.equal(new Set(col).size, 3, 'ba viền ba màu khác nhau (đỏ · xanh · vàng): ' + col);
  // hàng đợi: bài kế
  await p.evaluate(() => window.__emit('state', { snap: { state: 'PLAYING', nowPlaying: { itemId: 'n0', title: 'Đang hát', videoId: 'v0', durationSec: 200, local: true }, positionMs: 1000, durationMs: 200000, karaoke: true, netWait: false, dlVer: 0, queue: [{ itemId: 'q1', title: 'Xin Chào Việt Nam', videoId: 'v1', durationSec: 200, local: true }], searchFilters: [] }, info: { ip: '1.2.3.4', port: 8080, qr: null, host: '', remoteConnected: false, who: null, net: { text: 'Wi-Fi', icon: 'wifi' }, cfg: { gridCols: 3, fullscreenSec: 0, qrHidden: false, maxHeight: 720, backend: 'AUTO' } }, ui: {} })); await p.waitForTimeout(150);
  assert.equal(await txt(p, '#stNext'), 'Tiếp theo: Tự chạy: Pháo hoa · Bài kế: Xin Chào Việt Nam');
  // Tự chạy dừng -> hết viền vàng, còn bài kế
  await emit(p, 'autorun', { running: false, total: 3, index: -1, clipId: '', nextClipId: '', waitingEnded: false, holding: false, mcLocked: false, cycle: 0, reason: 'stopped', source: 'list', deckId: '', deckName: '', cardId: '', ignored: 0 });
  assert.deepEqual(await mark(p, 2), { mark: '', cls: [], tag: null }, 'dừng Tự chạy: hết «TIẾP»'); assert.equal(await txt(p, '#stNext'), 'Tiếp theo: Bài kế: Xin Chào Việt Nam');
  // Blackout / Màn chờ / trở về
  await emit(p, 'screen', 'BLACK'); assert.equal(await txt(p, '#stBadge'), 'BLACKOUT'); assert.equal(await txt(p, '#outState'), 'BLACKOUT'); assert.equal(await vis(p, '#outState'), true); assert.equal(await txt(p, '#stNow'), 'Đen (Blackout)');
  await emit(p, 'screen', 'STANDBY'); assert.equal(await txt(p, '#stBadge'), 'MÀN CHỜ'); assert.equal(await txt(p, '#outState'), 'MÀN CHỜ');
  await emit(p, 'screen', 'LIVE'); assert.equal(await txt(p, '#stBadge'), 'ĐANG XUẤT · MÀN A'); assert.equal(await vis(p, '#outState'), false);
  assert.equal(await p.locator('#stBadge').getAttribute('title') !== '', true, 'chip có lời giải thích khi rê chuột');
  // FTB
  await emit(p, 'mixer', { type: 'ftb', on: true }); assert.equal(await p.locator('#stBadge').getAttribute('data-state'), 'ftb'); await emit(p, 'mixer', { type: 'ftb', on: false });
  // về Karaoke
  await emit(p, 'mixer', { type: 'toK' }); assert.equal(await txt(p, '#stBadge'), 'KARAOKE'); assert.deepEqual(await mark(p, 0), { mark: '', cls: [], tag: null }, 'về Karaoke: không ô nào LIVE');
  // rút cáp / tắt Output -> CHƯA XUẤT dù đang Blackout
  await emit(p, 'screen', 'BLACK'); await emit(p, 'tv-output', OUT(false)); assert.equal(await txt(p, '#stBadge'), 'CHƯA XUẤT'); assert.equal(await vis(p, '#outState'), false);
  // kích thước / chữ / tràn ngang
  await emit(p, 'tv-output', OUT(true)); await emit(p, 'screen', 'LIVE'); await emit(p, 'mixer', { type: 'take', clip: { id: 'kclip1', type: 'local', name: 'Hoa hồng rơi' } });
  await emit(p, 'autorun', { running: true, total: 3, index: 0, clipId: 'kclip1', nextClipId: 'kclip3', source: 'list', deckId: '', deckName: '', cardId: '', ignored: 0 });
  const m = await p.evaluate(() => { const fs = s => parseFloat(getComputedStyle(document.querySelector(s)).fontSize), r = s => document.querySelector(s).getBoundingClientRect(), c = document.querySelector('#clipGrid [data-slot="0"]').getBoundingClientRect(), t = document.querySelector('#clipGrid [data-slot="0"] .ctag').getBoundingClientRect(), t3 = document.querySelector('#clipGrid [data-slot="2"] .ctag');
    return { ov: document.documentElement.scrollWidth - document.documentElement.clientWidth, badge: fs('#stBadge'), now: fs('#stNow'), next: fs('#stNext'), tag: fs('.sttag'), ctag: fs('#clipGrid .ctag'), bh: r('#stBadge').height, inside: t.left >= c.left && t.right <= c.right && t.top >= c.top && t.bottom <= c.bottom, over: (() => { const q = document.querySelector('#clipGrid [data-slot="0"] .cgo').getBoundingClientRect(), z = document.querySelector('#clipGrid [data-slot="0"] .cmore').getBoundingClientRect(); const hit = b => !(t.right <= b.left || t.left >= b.right || t.bottom <= b.top || t.top >= b.bottom); return hit(q) || hit(z); })(), clipped: (() => { const tg = document.querySelector('#clipGrid [data-slot="0"] .ctag'); for (let a = tg.parentElement; a && a !== document.body; a = a.parentElement) { const st = getComputedStyle(a); if ((st.overflow !== 'visible' || st.overflowX !== 'visible' || st.overflowY !== 'visible') && a.id !== 'ledCol') { const r = a.getBoundingClientRect(); if (t.top < r.top - 0.5 || t.left < r.left - 0.5 || t.right > r.right + 0.5 || t.bottom > r.bottom + 0.5) return true; } } return false; })(), sbw: r('#stateBar').width, vw: window.innerWidth }; });
  assert.ok(m.ov <= 0, 'không tràn ngang'); assert.ok(m.badge >= 14 && m.now >= 14 && m.next >= 14 && m.tag >= 14, 'chữ dải trạng thái ≥ 14 px: ' + JSON.stringify(m)); assert.ok(m.ctag >= 12, 'nhãn ô ≥ 12 px'); assert.ok(m.bh >= 36, 'chip cao ≥ 36 px'); assert.equal(m.inside, true, 'nhãn nằm gọn trong ô'); assert.equal(m.over, false, 'nhãn không đè nút GO / ⋯'); assert.equal(m.clipped, false, 'nhãn không bị cắt mất bởi khung cha (overflow)');
  assert.ok(m.sbw <= m.vw, 'dải trạng thái không rộng hơn cửa sổ');
  // các nút Tầng 1 của UX.2 vẫn đủ (không bị dải mới đẩy mất)
  assert.equal(await p.locator('#showBar > .sbtn').count(), 9); for (let i = 0; i < 9; i++) assert.equal(await p.locator('#showBar > .sbtn').nth(i).isVisible(), true);
  await p.close();

  // ---------- 1366×768: không tràn ngang
  const q = await open('FULL', 1366, 768); await emit(q, 'tv-output', OUT(true)); await emit(q, 'screen', 'STANDBY');
  assert.ok(await q.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth) <= 0, '1366: không tràn ngang'); assert.equal(await txt(q, '#stBadge'), 'MÀN CHỜ'); await q.close();

  // ---------- SMIX: có dải trạng thái
  const sm = await open('SMIX', 1920, 1080); assert.equal(await vis(sm, '#stateBar'), true, 'SMIX thấy dải trạng thái'); await sm.close();

  // ---------- KARAOKE: y như cũ (R1) — không dải, không nhãn thêm, không nhãn ô
  const k = await open('KARAOKE', 1920, 1080); await emit(k, 'tv-output', OUT(true)); await emit(k, 'screen', 'BLACK'); await emit(k, 'autorun', { running: true, total: 3, index: 0, clipId: 'kclip1', nextClipId: 'kclip3', source: 'list', deckId: '', deckName: '', cardId: '', ignored: 0 });
  assert.equal(await vis(k, '#stateBar'), false, 'KARAOKE không thấy dải'); assert.equal(await vis(k, '#outState'), false, 'KARAOKE không thấy nhãn thêm'); assert.equal(await vis(k, '#outBar'), false, 'KARAOKE không thấy thanh Output (như cũ)');
  assert.equal(await vis(k, '#scrOff'), true, 'KARAOKE vẫn có nút TẮT MÀN HÌNH cũ'); await k.close();

  assert.deepEqual(errors, [], 'không lỗi trang: ' + errors.join(' | '));
  await browser.close(); console.log('outstate-ui-test: OK');
})().catch(e => { console.error(e); process.exit(1); });
