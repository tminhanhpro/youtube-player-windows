'use strict';
// GĐ14.9 — Kịch Bản: thẻ "Clip LED" trong bảng chọn nguồn (Chromium thật; Decks + Clips + deckrun THẬT làm bộ não giả).
// Kiểm: thẻ liệt kê clip theo lưới (tên · tab · Video/Hình, clip hỏng khoá), thêm nhiều lá, gán vào ô trống, lá clip hiện "Clip LED"/"Bị mất",
// nút ▶ gọi đúng lệnh, KARAOKE báo cần đổi sang FULL, lưới đổi thì lá đổi theo, không tràn, không lỗi trang.
const path = require('path'), fs = require('fs'), os = require('os'), assert = require('assert');
const { chromium } = require('playwright');
const { Clips } = require('../main/clips');
const { Decks } = require('../main/decks');
const { runAndMark, makeEnv } = require('../main/deckrun');

(async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'deckclipui-'));
  const mk = n => { const p = path.join(dir, n); fs.writeFileSync(p, 'x'); return p; };
  const mem = () => { const m = {}; return { get: (k, d) => (m[k] === undefined ? d : m[k]), set: (k, v) => { m[k] = JSON.parse(JSON.stringify(v)); } }; };
  const clips = new Clips(mem());
  const tab = clips.list().tabs[0], tab2 = clips.list().tabs[1];
  const f = clips.clipFill(tab.id, 0, [mk('mo_man.mp4'), mk('logo.png'), mk('mat.mp4')]);
  const [idA, idB, idGone] = f.added.map(x => x.clip.id);
  const idFx = clips.clipSet(tab.id, 5, { type: 'fx', fxId: 'aurora' }).clip.id;
  const idC = clips.clipFill(tab2.id, 0, [mk('cat_banh.mp4')]).added[0].clip.id;
  fs.unlinkSync(path.join(dir, 'mat.mp4'));
  const playable = id => { const x = clips.find(id); return !!(x && x.clip.file && (x.clip.type === 'local' || x.clip.type === 'image') && !x.clip.missing); };
  const decks = new Decks(mem(), { clipOk: playable });
  const D = decks.createFromTemplate('wedding').deck.id;
  let uiMode = 'FULL'; const taken = [];
  const env = makeEnv({ ctl: {}, soundboard: { get: () => null }, banners: { show: () => true }, checkedLocal: () => null, playSfx: () => false, playClip: id => (uiMode === 'KARAOKE' ? 'nomode' : playable(id) ? (taken.push(id), 'ok') : 'missing') });

  const browser = await chromium.launch(), errors = [];
  const page = await browser.newPage({ viewport: { width: 1920, height: 1080 } });
  page.on('pageerror', e => errors.push(String(e)));
  const calls = [];
  const emitDecks = () => page.evaluate(d => window.__emit('decks-list', d), decks.list()).catch(() => {});
  await page.exposeFunction('__main', async (m, a) => {
    calls.push([m, a]);
    switch (m) {
      case 'decksList': return decks.list();
      case 'deckLive': return decks.getLive();
      case 'decksTemplates': return [];
      case 'clipsList': return clips.list();
      case 'deckAddCards': { const r = decks.addCards(a[0], a[1]); if (r.added.length) await emitDecks(); return r; }
      case 'cardAssign': { const r = decks.assignCard(a[0], a[1], a[2]); if (r) await emitDecks(); return r; }
      case 'deckRunCard': return runAndMark(decks, a[0], a[1], env);
      default: return null;
    }
  });
  await page.addInitScript(() => {
    const handlers = {}; window.__emit = (ch, d) => (handlers[ch] || []).forEach(x => x(d));
    const own = ['decksList', 'deckLive', 'decksTemplates', 'clipsList', 'deckAddCards', 'cardAssign', 'deckRunCard'];
    window.ytp = {
      on: (ch, cb) => { (handlers[ch] = handlers[ch] || []).push(cb); return () => {}; }, send: () => {}, pathFor: () => '',
      call: async (m, a) => {
        if (m === 'initial') return { cats: [], favs: [], search: { version: 1, query: '', source: 'tv', results: [], hasMore: false, page: 0, loading: false, error: null } };
        if (m === 'getMode') return 'FULL';
        if (m === 'bannerInit') return { list: [], cur: null, colors: ['#ffffff'] };
        if (m === 'sfxList' || m === 'dlIds') return [];
        if (own.includes(m)) return window.__main(m, a || []);
        return null;
      }
    };
  });
  await page.goto('file://' + path.join(__dirname, '..', 'renderer', 'dashboard.html')); await page.waitForTimeout(500);
  const wait = ms => page.waitForTimeout(ms || 200);
  const overflow = () => page.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1 || document.documentElement.scrollHeight > innerHeight + 1);
  const kinds = () => page.$$eval('.kcrow .kkind', els => els.map(e => e.textContent));
  const rows = () => page.$$eval('.kprow', els => els.map(e => ({ name: e.querySelector('.lnm').textContent, sub: e.querySelector('.lsb').textContent, miss: e.classList.contains('miss'), dis: e.querySelector('input').disabled })));

  await page.click('#cmdMore'); await page.click('#t-deck');   // S2.6: «Kịch Bản» nằm trong «Thêm»
  await wait(400);
  assert.equal(await page.locator('.kdlg').count(), 1);

  // 1) thẻ Clip LED nằm cuối hàng thẻ, liệt kê clip theo lưới
  await page.click('button[data-k="cpick"]'); await wait(300);
  assert.deepEqual(await page.$$eval('.ktab', els => els.map(e => e.textContent)), ['Hiệu ứng', 'Nhạc trong máy', 'Yêu thích', 'Chữ chào mừng', 'Clip LED', 'Mẫu Template']);
  await page.click('[data-k="tab-clip"]'); await wait(300);
  let list = await rows();
  assert.equal(list.length, 5, 'đủ 5 clip');
  assert.equal(list.length, 5);
  const by = n => list.find(x => x.name.includes(n));
  assert.ok(by('mo man').sub.startsWith(tab.name + ' · Video') && !by('mo man').miss, 'clip video dùng được: ' + by('mo man').sub);
  assert.ok(by('logo').sub.includes('Hình') && !by('logo').miss);
  assert.ok(by('mat').miss && by('mat').dis && by('mat').sub.includes('Bị mất'), 'clip mất file bị khoá');
  assert.ok(!by('Aurora').miss && by('Aurora').sub.includes('Nền động'), 'clip nền động (19.4) chọn được vào Kịch bản');
  assert.ok(by('cat banh').sub.startsWith(tab2.name), 'ghi rõ tab của clip');
  await page.click('.kprow.miss'); await wait(100);
  assert.ok(await page.locator('[data-k="pgo"]').isDisabled(), 'bấm dòng bị khoá không chọn được');
  assert.equal(await overflow(), false, 'bảng chọn không tràn');

  // 2) thêm nhiều lá
  await page.locator('.kprow', { hasText: 'mo man' }).click(); await page.locator('.kprow', { hasText: 'cat banh' }).click();
  assert.equal(await page.textContent('[data-k="pgo"]'), 'Thêm 2 lá');
  const before = decks.get(D).cards.length;
  await page.click('[data-k="pgo"]'); await wait(400);
  const d1 = decks.get(D); assert.equal(d1.cards.length, before + 2);
  assert.deepEqual(d1.cards.slice(-2).map(c => [c.type, c.clipId, c.label]), [['clip', idA, 'mo man'], ['clip', idC, 'cat banh']]);
  assert.deepEqual((await kinds()).slice(-2), ['Clip LED', 'Clip LED']);
  assert.ok((await page.getAttribute('.kcrow:nth-last-child(1) .kkind', 'title')).includes('FULL'), 'tooltip nói chạy ở FULL/SMIX');
  assert.equal(await page.locator('.kcrow:nth-last-child(1) .kmode:not(.none)').count(), 0, 'lá clip không có nút kiểu phát');

  // 3) gán vào ô trống (giữ tên ô)
  await page.locator('.kcrow').nth(0).locator('[data-k="assign"]').click(); await wait(300);
  assert.equal((await page.textContent('.kptitle')).includes('Đón khách'), true);
  await page.click('[data-k="tab-clip"]'); await wait(300);
  await page.locator('.kprow', { hasText: 'logo' }).click(); assert.equal(await page.textContent('[data-k="pgo"]'), 'Gán');
  await page.click('[data-k="pgo"]'); await wait(400);
  const g = decks.get(D).cards[0]; assert.deepEqual([g.type, g.clipId, g.label], ['clip', idB, 'Đón khách']);
  assert.equal((await kinds())[0], 'Clip LED');

  // 4) ▶ chạy lá clip
  const playBtn = i => page.locator('.kcrow').nth(i).locator('[data-k="play"]');
  assert.equal(await playBtn(0).isDisabled(), false);
  await playBtn(0).click(); await wait(300);
  assert.deepEqual(taken, [idB], 'đã đưa đúng clip lên LED'); assert.ok((await page.textContent('.kdlg .bstat')).includes('Đã đưa lên LED: Đón khách'), 'báo đã đưa lên LED: ' + await page.textContent('.kdlg .bstat'));
  uiMode = 'KARAOKE';
  await playBtn(0).click(); await wait(300);
  const last = calls.filter(c => c[0] === 'deckRunCard').pop(); assert.deepEqual(last, ['deckRunCard', [D, g.id]]);
  assert.equal(taken.length, 1, 'KARAOKE: không lên LED');
  assert.ok((await page.textContent('.kdlg .bstat')).includes('FULL'), 'KARAOKE báo cần đổi sang FULL: ' + await page.textContent('.kdlg .bstat'));
  uiMode = 'FULL';

  // 5) lưới đổi -> lá đổi theo ("Bị mất"), nút ▶ khoá
  clips.clipClear(tab.id, 1); await emitDecks(); await wait(300);
  assert.equal((await kinds())[0], 'Bị mất'); assert.equal(await playBtn(0).isDisabled(), true);
  assert.equal(await page.locator('.kcrow.miss').count(), 1);

  // 6) không tràn ở cỡ nhỏ + Escape đóng
  await page.setViewportSize({ width: 1280, height: 720 }); await wait(200);
  assert.equal(await overflow(), false, '1280×720 không tràn');
  await page.keyboard.press('Escape'); await wait(200);
  assert.equal(await page.locator('.kdlg').count(), 0);
  assert.deepEqual(errors, [], 'không lỗi trang: ' + errors.join('|'));
  await browser.close();
  console.log('deck-clip-ui-test: OK');
})().catch(e => { console.error(e); process.exit(1); });
