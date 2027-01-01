'use strict';
// UX.2b (Chromium thật) — nút GO: KARAOKE không đổi (R15: không thấy hàng GO, Enter không chạy gì); FULL/SMIX: chọn Kịch Bản → GO chạy đúng lá kế qua `deckRunNext`,
// hiện "đang chạy / tiếp theo", Lùi / Bỏ qua / Dừng, khoảng nghỉ chống bấm đúp, Enter = GO (không khi đang gõ chữ, không khi ở nút), Space vẫn là Phát/Dừng, hết bộ → "HẾT KỊCH BẢN".
// Phía "tiến trình chính" dùng đúng Decks + runNext thật (chỉ giả việc phát nhạc/chữ).
const path = require('path'), assert = require('assert');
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
  const n = (calls, m) => calls.filter(x => x[0] === m).length;
  const txt = (p, s) => p.locator(s).first().textContent();

  // ---------- KARAOKE: y như cũ
  const K = await open('KARAOKE', 1920, 1080);
  assert.equal(await vis(K.page, '#goBar'), false, 'KARAOKE không thấy hàng GO');
  await K.page.keyboard.press('Enter'); await K.page.waitForTimeout(150);
  assert.equal(n(K.calls, 'deckRunNext'), 0, 'KARAOKE: Enter không chạy lá bài');

  // ---------- FULL
  const F = await open('FULL', 1920, 1080), p = F.page;
  assert.equal(await vis(p, '#goBar'), true, 'FULL thấy hàng GO');
  assert.equal(await p.locator('#goBtn').isDisabled(), true, 'chưa chọn Kịch Bản: GO không bấm được');
  assert.equal(await txt(p, '#goLabel'), 'CHỌN KỊCH BẢN');
  assert.equal(await p.locator('#goDeck option').count(), 3, 'ô chọn có placeholder + 2 Kịch Bản');
  await p.keyboard.press('Enter'); await p.waitForTimeout(150); assert.equal(n(F.calls, 'deckRunNext'), 0, 'chưa chọn bộ: Enter không chạy');

  // chọn Kịch Bản
  await p.selectOption('#goDeck', F.A); await p.waitForTimeout(250);
  assert.equal(n(F.calls, 'deckSetActive'), 1);
  assert.equal(await txt(p, '#goLabel'), 'GO'); assert.equal(await p.locator('#goBtn').isDisabled(), false);
  assert.match(await txt(p, '#goNext'), /Đón khách/); assert.equal((await txt(p, '#goCur')).trim(), '—');
  assert.equal(await p.locator('#goBack').isDisabled(), true, 'chưa chạy lá nào: không lùi được'); assert.equal(await p.locator('#goSkip').isDisabled(), false);

  // đặt khoảng nghỉ 800 ms để kiểm chống bấm đúp
  await p.selectOption('#goCool', '800');
  await p.locator('#goBtn').click(); await p.waitForTimeout(200);
  assert.deepEqual(F.ran, ['Đón khách'], 'GO chạy lá đầu'); assert.equal(n(F.calls, 'deckRunNext'), 1);
  assert.match(await txt(p, '#goCur'), /Đón khách/); assert.match(await txt(p, '#goNext'), /Khai tiệc/, 'lướt qua ô trống');
  await p.locator('#goBtn').click({ force: true }); await p.waitForTimeout(100);
  assert.equal(n(F.calls, 'deckRunNext'), 1, 'bấm đúp trong khoảng nghỉ: bị chặn');
  await p.waitForTimeout(800);
  await p.locator('#goBtn').click(); await p.waitForTimeout(200);
  assert.deepEqual(F.ran, ['Đón khách', 'Khai tiệc'], 'hết khoảng nghỉ: GO chạy lá kế');

  // Enter = GO (khi không gõ chữ)
  await p.waitForTimeout(850); await p.evaluate(() => document.activeElement && document.activeElement.blur());
  await p.keyboard.press('Enter'); await p.waitForTimeout(200);
  assert.deepEqual(F.ran, ['Đón khách', 'Khai tiệc', 'Cắt bánh'], 'Enter chạy lá kế');
  assert.equal(await txt(p, '#goLabel'), 'HẾT KỊCH BẢN'); assert.equal(await p.locator('#goBtn').isDisabled(), true, 'hết bộ bài: GO tắt');
  assert.equal((await txt(p, '#goNext')).trim(), 'HẾT KỊCH BẢN');
  await p.waitForTimeout(850); await p.keyboard.press('Enter'); await p.waitForTimeout(150);
  assert.equal(F.ran.length, 3, 'hết bộ: Enter không chạy lại'); assert.equal(n(F.calls, 'deckRunNext'), 3);

  // Lùi một lá: không phát gì, GO chạy lại lá đó
  await p.locator('#goBack').click(); await p.waitForTimeout(200);
  assert.equal(F.ran.length, 3, 'lùi không phát gì'); assert.equal(n(F.calls, 'deckBack'), 1);
  assert.match(await txt(p, '#goNext'), /Cắt bánh/); assert.equal(await txt(p, '#goLabel'), 'GO');
  // Bỏ qua: không chạy
  await p.locator('#goSkip').click(); await p.waitForTimeout(200);
  assert.equal(F.ran.length, 3, 'bỏ qua không chạy'); assert.equal(n(F.calls, 'deckSkip'), 1); assert.equal(await txt(p, '#goLabel'), 'HẾT KỊCH BẢN');
  // Dừng
  await p.locator('#goStop').click(); await p.waitForTimeout(150); assert.equal(n(F.calls, 'sfxStopAll'), 1, 'Dừng tắt hiệu ứng');

  // Enter KHÔNG là GO khi đang gõ chữ / đang ở nút; Space vẫn là Phát/Dừng
  await p.locator('#goBack').click(); await p.waitForTimeout(200); await p.waitForTimeout(850);
  const base = n(F.calls, 'deckRunNext');
  await p.locator('#q').focus(); await p.keyboard.press('Enter'); await p.waitForTimeout(150);
  assert.equal(n(F.calls, 'deckRunNext'), base, 'đang gõ ở ô tìm: Enter không phải GO');
  await p.locator('#goSkip').focus(); await p.keyboard.press('Enter'); await p.waitForTimeout(150);
  assert.equal(n(F.calls, 'deckRunNext'), base, 'đang ở nút khác: Enter bấm nút đó, không phải GO');
  await p.evaluate(() => document.activeElement && document.activeElement.blur());
  await p.keyboard.press('Space'); await p.waitForTimeout(150);
  assert.equal(n(F.calls, 'deckRunNext'), base, 'Space không chạy GO'); assert.ok(n(F.calls, 'pause') + n(F.calls, 'resume') >= 1, 'Space vẫn là Phát/Dừng như cũ');

  // khoảng nghỉ được nhớ + đọc lại
  assert.equal(await p.evaluate(() => localStorage.getItem('goCooldown')), '800');

  // kích thước: chữ ≥ 14 px, nút ≥ 40 px, không tràn ngang
  for (const [w, h] of [[1920, 1080], [1366, 768]]) {
    await p.setViewportSize({ width: w, height: h }); await p.waitForTimeout(200);
    const m = await p.evaluate(() => ({ ov: document.documentElement.scrollWidth - document.documentElement.clientWidth, btn: [...document.querySelectorAll('#goBar button')].map(b => b.getBoundingClientRect().height), fs: [...document.querySelectorAll('#goBar button, #goBar .gotag, #goBar b, #goBar select')].map(e => parseFloat(getComputedStyle(e).fontSize)), bar: document.getElementById('goBar').getBoundingClientRect().right <= innerWidth + 1 }));
    assert.ok(m.ov <= 0, 'không tràn ngang ở ' + w + '×' + h + ' (' + m.ov + ')'); if (w === 1920) { assert.ok(m.btn.every(x => x >= 40), 'nút cao ≥ 40 px: ' + m.btn); assert.ok(m.fs.every(x => x >= 14), 'chữ ≥ 14 px: ' + m.fs); }   // máy chính 1920×1080; cỡ nhỏ hơn co theo rem (UX.12 kiểm riêng)
    assert.ok(m.bar, 'hàng GO nằm gọn trong cửa sổ ở ' + w);
  }

  // ---------- SMIX: cũng thấy hàng GO
  const S = await open('SMIX', 1920, 1080);
  assert.equal(await vis(S.page, '#goBar'), true, 'SMIX thấy hàng GO');
  await S.page.selectOption('#goDeck', S.B); await S.page.waitForTimeout(200);
  await S.page.keyboard.press('Enter'); await S.page.waitForTimeout(200);
  assert.deepEqual(S.ran, ['Thổi nến'], 'SMIX: Enter chạy lá kế'); assert.equal(await txt(S.page, '#goLabel'), 'HẾT KỊCH BẢN');

  assert.deepEqual(errors, [], 'không lỗi trang: ' + errors.join(' | '));
  await browser.close();
  console.log('go-ui-test: OK');
})().catch(e => { console.error(e); process.exit(1); });
