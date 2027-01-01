'use strict';
// GĐ16.10e — Kịch Bản: thẻ "Mẫu Template" trong bảng chọn nguồn (Chromium thật; Decks + Templates + Mixer + deckrun THẬT làm bộ não giả).
// Kiểm: thẻ liệt kê mẫu có sẵn (theo nhóm) + Mẫu của tôi, thêm nhiều lá, gán vào ô trống (giữ tên ô), lá hiện "Template"/"Bị mất",
// nút ▶ đưa đúng mẫu lên LED với chữ điền LÚC CHẠY, KARAOKE báo cần FULL, mẫu bị xoá -> lá "Bị mất", không tràn, không lỗi trang.
const path = require('path'), assert = require('assert');
const { chromium } = require('playwright');
const { Decks } = require('../main/decks');
const { Templates } = require('../main/templates');
const { Mixer, tplClip } = require('../main/mixer');
const { runAndMark, makeEnv } = require('../main/deckrun');

(async () => {
  const mem = init => { const m = Object.assign({}, init); return { get: (k, d) => (m[k] === undefined ? d : m[k]), set: (k, v) => { m[k] = JSON.parse(JSON.stringify(v)); } }; };
  const templates = new Templates(mem({ tplEvent: { chuRe: 'Thành Đạt', coDau: 'Ngọc Quyên', gio: '10:30', ngay: '2026-12-20' } }));
  const base = templates.get('tan-hon-vang');
  const mine = templates.userSave({ id: base.id, name: 'Mẫu của Hoa', group: 'Của tôi', bg: base.bg, scenes: base.scenes }).template;
  const decks = new Decks(mem(), { tplOk: id => !!templates.get(id) });
  const D = decks.createFromTemplate('wedding').deck.id;
  let uiMode = 'FULL'; const sent = [];
  const mixer = new Mixer(c => sent.push(c), () => 1000);
  const playTpl = id => { if (uiMode === 'KARAOKE') return 'nomode'; const r = templates.resolved(id), c = r && tplClip(r); return c && mixer.take(c, null) ? 'ok' : 'missing'; };
  const env = makeEnv({ ctl: {}, soundboard: { get: () => null }, banners: { show: () => true }, checkedLocal: () => null, playSfx: () => false, playTpl });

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
      case 'clipsList': return { tabs: [] };
      case 'tplList': return templates.list();
      case 'deckAddCards': { const r = decks.addCards(a[0], a[1]); if (r.added.length) await emitDecks(); return r; }
      case 'cardAssign': { const r = decks.assignCard(a[0], a[1], a[2]); if (r) await emitDecks(); return r; }
      case 'deckRunCard': return runAndMark(decks, a[0], a[1], env);
      default: return null;
    }
  });
  await page.addInitScript(() => {
    const handlers = {}; window.__emit = (ch, d) => (handlers[ch] || []).forEach(x => x(d));
    const own = ['decksList', 'deckLive', 'decksTemplates', 'clipsList', 'tplList', 'deckAddCards', 'cardAssign', 'deckRunCard'];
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
  const rows = () => page.$$eval('.kprow', els => els.map(e => ({ name: e.querySelector('.lnm').textContent, sub: e.querySelector('.lsb').textContent, miss: e.classList.contains('miss') })));

  await page.click('#cmdMore'); await page.click('#t-deck');   // S2.6: «Kịch Bản» nằm trong «Thêm»
  await wait(400);
  assert.equal(await page.locator('.kdlg').count(), 1);

  // 1) thẻ "Mẫu Template": mẫu có sẵn (kèm nhóm) + Mẫu của tôi
  await page.click('button[data-k="cpick"]'); await wait(300);
  assert.equal((await page.$$eval('.ktab', els => els.map(e => e.textContent))).pop(), 'Mẫu Template');
  await page.click('[data-k="tab-tpl"]'); await wait(300);
  const list = await rows(); const L = templates.list();
  assert.equal(list.length, L.builtin.length + L.user.length, 'đủ mẫu có sẵn + mẫu của tôi');
  const by = n => list.find(x => x.name.replace(/^\S+\s/, '') === n);   // tên hàng có biểu tượng 💍 phía trước
  assert.ok(by('Mẫu của Hoa') && by('Mẫu của Hoa').sub === 'Mẫu của tôi', 'mẫu của tôi ghi rõ');
  const vq = L.builtin.find(t => t.id === 'vuquy-do-hy');
  assert.ok(by(vq.name) && by(vq.name).sub === vq.group && !by(vq.name).miss, 'mẫu có sẵn ghi nhóm: ' + JSON.stringify(by(vq.name)));
  await page.fill('[data-k="pfilter"]', 'của hoa'); await wait(150);   // U12.5: 'hoa' trùng tên hoạ tiết «Hoa Rơi» của mẫu sinh
  assert.deepEqual((await rows()).map(x => x.name.replace(/^\S+\s/, '')), ['Mẫu của Hoa'], 'gõ để lọc');
  await page.fill('[data-k="pfilter"]', ''); await wait(150);
  assert.equal(await overflow(), false, 'bảng chọn không tràn');

  // 2) thêm nhiều lá
  await page.locator('.kprow', { hasText: vq.name }).click(); await page.locator('.kprow', { hasText: 'Mẫu của Hoa' }).click();
  assert.equal(await page.textContent('[data-k="pgo"]'), 'Thêm 2 lá');
  const before = decks.get(D).cards.length;
  await page.click('[data-k="pgo"]'); await wait(400);
  const d1 = decks.get(D); assert.equal(d1.cards.length, before + 2);
  assert.deepEqual(d1.cards.slice(-2).map(c => [c.type, c.tplId, c.label]), [['tpl', 'vuquy-do-hy', vq.name], ['tpl', mine.id, 'Mẫu của Hoa']]);
  assert.deepEqual((await kinds()).slice(-2), ['Template', 'Template']);
  assert.ok((await page.getAttribute('.kcrow:nth-last-child(1) .kkind', 'title')).includes('FULL'), 'tooltip nói chạy ở FULL/SMIX');
  assert.equal(await page.locator('.kcrow:nth-last-child(1) .kmode:not(.none)').count(), 0, 'lá Template không có nút kiểu phát');

  // 3) gán vào ô trống (giữ tên ô)
  await page.locator('.kcrow').nth(0).locator('[data-k="assign"]').click(); await wait(300);
  await page.click('[data-k="tab-tpl"]'); await wait(300);
  await page.locator('.kprow', { hasText: 'Mẫu của Hoa' }).click(); assert.equal(await page.textContent('[data-k="pgo"]'), 'Gán');
  await page.click('[data-k="pgo"]'); await wait(400);
  const g = decks.get(D).cards[0]; assert.deepEqual([g.type, g.tplId, g.label], ['tpl', mine.id, 'Đón khách']);
  assert.equal((await kinds())[0], 'Template');

  // 4) ▶ chạy lá Template: chữ điền theo Thông tin lễ
  const playBtn = i => page.locator('.kcrow').nth(i).locator('[data-k="play"]');
  assert.equal(await playBtn(0).isDisabled(), false);
  await playBtn(0).click(); await wait(300);
  assert.deepEqual(sent.map(c => c.type), ['take']); assert.equal(sent[0].clip.kind, 'tpl');
  assert.ok(JSON.stringify(sent[0].clip.tpl).includes('Thành Đạt'), 'chữ đã điền theo Thông tin lễ');
  assert.ok((await page.textContent('.kdlg .bstat')).includes('Đã đưa mẫu lên LED: Đón khách'), 'báo đã lên LED: ' + await page.textContent('.kdlg .bstat'));
  uiMode = 'KARAOKE'; sent.length = 0;
  await playBtn(0).click(); await wait(300);
  assert.equal(sent.length, 0, 'KARAOKE: không lên LED');
  assert.ok((await page.textContent('.kdlg .bstat')).includes('FULL'), 'KARAOKE báo cần đổi sang FULL: ' + await page.textContent('.kdlg .bstat'));
  uiMode = 'FULL';

  // 5) mẫu của tôi bị xoá -> lá "Bị mất", nút ▶ khoá
  templates.userRemove(mine.id); await emitDecks(); await wait(300);
  assert.equal((await kinds())[0], 'Bị mất'); assert.equal(await playBtn(0).isDisabled(), true);
  assert.equal(await page.locator('.kcrow.miss').count(), 2, 'cả hai lá trỏ mẫu đã xoá đều Bị mất');

  // 6) không tràn ở cỡ nhỏ + Escape đóng
  await page.setViewportSize({ width: 1280, height: 720 }); await wait(200);
  assert.equal(await overflow(), false, '1280×720 không tràn');
  await page.keyboard.press('Escape'); await wait(200);
  assert.equal(await page.locator('.kdlg').count(), 0);
  assert.deepEqual(errors, [], 'không lỗi trang: ' + errors.join('|'));
  await browser.close();
  console.log('deck-tpl-ui-test: OK');
})().catch(e => { console.error(e); process.exit(1); });
