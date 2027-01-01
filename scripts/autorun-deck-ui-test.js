'use strict';
// 21A.4 (Chromium thật) — Tự chạy cả BỘ BÀI. Decks THẬT + main/autorunctl.js THẬT làm bộ não giả, giao diện renderer/dashboard.html thật.
// Kiểm: lá clip/tpl có ô "Giữ … giây" (lá nhạc/chữ/ô trống không có), gõ số thì gửi cardUpdate holdSec và ép 0–600, trống = tự động ·
// hộp Tự chạy có ô "Chạy theo" (danh sách ô clip / từng bộ bài), chọn bộ bài thì ẩn phần thêm clip + tắt Trộn + liệt kê lá (lá không tự chạy hiện mờ, chữ giải thích giữ bao lâu) ·
// Bắt đầu gửi đúng id bộ bài, nhãn trạng thái + hàng đang chạy theo lá, Sang mục kế, Dừng · bộ bài không có lá clip/tpl bị từ chối có lý do · đổi tên / xoá bộ bài lúc hộp mở ·
// quay về danh sách ô clip thì chạy như cũ · không đụng nhạc / hàng đợi · không lỗi JS.
const path = require('path'), fs = require('fs'), os = require('os'), assert = require('assert');
const { chromium } = require('playwright');
const { createAutoRunCtl } = require('../main/autorunctl');
const { Decks } = require('../main/decks');
const { Store, Settings, normQuickFx } = require('../main/store');

const mkClip = (id, name, type, o) => Object.assign({ id, name, type, loop: false, missing: false }, o || {});
const TAB = (id, name, slots) => ({ id, name, color: '#e53935', slots, count: slots.filter(Boolean).length, missingCount: slots.filter(c => c && c.missing).length });
const grid = { max: { tabs: 8, slots: 12 }, tabs: [TAB('t1', 'Mở màn', [mkClip('kAAAAA', 'Intro', 'local'), mkClip('kBBBBB', 'Ảnh cưới', 'image'), mkClip('kDDDDD', 'Vòng lặp', 'local', { loop: true })])] };

(async () => {
  const errors = [], browser = await chromium.launch(), page = await browser.newPage({ viewport: { width: 1920, height: 1080 } });
  page.on('pageerror', e => errors.push(String(e))); page.on('dialog', d => { errors.push('dialog: ' + d.message()); d.dismiss(); });
  const mem = () => { const m = {}; return { get: (k, d) => (m[k] === undefined ? d : m[k]), set: (k, v) => { m[k] = JSON.parse(JSON.stringify(v)); } }; };
  const settings = new Settings(new Store(fs.mkdtempSync(path.join(os.tmpdir(), 'ytp-ardeck-'))));
  const decks = new Decks(mem(), { clipOk: () => true, tplOk: () => true });
  const D = decks.create('Cưới').deck.id;
  const add = (src) => decks.addCard(D, src).card;
  const cBanner = add({ type: 'banner', banner: { text: 'Chào mừng' }, label: 'Chào mừng' });
  const cVid = add({ type: 'clip', clipId: 'kAAAAA', label: 'Mở màn' });
  const cMusic = add({ type: 'local', file: process.platform === 'win32' ? 'C:\\nhac.mp3' : '/nhac.mp3', label: 'Nhạc nền' });
  const cTpl = add({ type: 'tpl', tplId: 'wedding1', label: 'Mẫu cưới' });
  const cEmpty = decks.addCard(D, { type: 'empty', label: 'Ô trống' }).card;
  const D2 = decks.create('Chỉ chữ').deck.id; decks.addCard(D2, { type: 'banner', banner: { text: 'Hi' }, label: 'Chữ' });

  const calls = [], played = []; let curMode = 'FULL';
  const byId = () => { const m = {}; for (const t of grid.tabs) for (const c of t.slots) if (c) m[c.id] = c; return m; };
  const emit = (ch, d) => page.evaluate(([c, x]) => window.__emit(c, x), [ch, d]).catch(() => {});
  const emitDecks = () => emit('decks-list', decks.list());
  const ctl = createAutoRunCtl({
    getConfig: () => settings.autoRun, setConfig: v => { settings.autoRun = v; return settings.autoRun; }, normFx: normQuickFx,
    resolve: id => { const c = byId()[id]; return c && !c.missing ? { type: c.type, clip: c } : null; },
    getDeck: id => decks.get(id),
    resolveCard: c => (c.type === 'clip' ? (byId()[c.clipId] ? { type: byId()[c.clipId].type, clip: byId()[c.clipId] } : null) : c.type === 'tpl' ? { type: 'tpl', clip: { id: 'tpl:' + c.tplId, loop: true, name: c.tplId } } : null),
    onCard: (d, k) => decks.markPlayed(d, k),
    onAir: () => '', toK: () => true, play: (clip, fx) => { played.push([clip.id, fx]); return true; },
    isMcOn: () => false, getMode: () => curMode,
    onState: v => emit('autorun', v), onSkip: o => emit('autorun-skip', { clipId: o.clipId, cardId: o.cardId || '', name: o.name || '', why: o.why })
  });
  await page.exposeFunction('__main', async (m, a) => {
    calls.push([m, a]);
    switch (m) {
      case 'getAutoRun': return ctl.get();
      case 'setAutoRun': return ctl.set(a[0]);
      case 'autoRunStart': return ctl.start ? (a && a[0] ? ctl.startDeck(a[0]) : ctl.start()) : null;
      case 'autoRunStop': return ctl.stop('stopped');
      case 'autoRunNext': return ctl.next();
      case 'decksList': return decks.list();
      case 'deckLive': return decks.getLive();
      case 'decksTemplates': return [];
      case 'cardUpdate': { const r = decks.updateCard(a[0], a[1], a[2]); if (r) await emitDecks(); return r; }
      case 'clipsList': return grid;
      case 'clipThumbs': return {};
      case 'getMode': return curMode;
      case 'getLedDrawer': return true;
      case 'getLedAutoK': return true;
      default: return null;
    }
  });
  await page.addInitScript(() => {
    const handlers = {}; window.__emit = (ch, d) => (handlers[ch] || []).forEach(h => h(d));
    window.ytp = {
      on: (ch, cb) => { (handlers[ch] = handlers[ch] || []).push(cb); return () => {}; }, send: () => {}, pathFor: () => '',
      call: async (name, a) => {
        if (name === 'initial') return { cats: [], favs: [], search: { version: 1, query: '', source: 'tv', results: [], hasMore: false, page: 0, loading: false, error: null } };
        if (name === 'bannerInit') return { list: [], cur: null, colors: ['#ffffff'] }; if (name === 'sfxList' || name === 'dlIds') return [];
        return window.__main(name, a || []);
      }
    };
  });
  await page.goto('file://' + path.join(__dirname, '..', 'renderer', 'dashboard.html')); await page.waitForTimeout(500);
  const wait = ms => page.waitForTimeout(ms || 150), $ = s => page.locator(s);
  const until = async (fn, ms, what) => { const t0 = Date.now(); while (Date.now() - t0 < (ms || 2500)) { if (await fn()) return; await wait(30); } throw new Error('hết giờ chờ: ' + (what || fn)); };
  const arOpen = () => $('.ardlg').isVisible();
  const arRows = () => page.$$eval('.ardlg .arrow', els => els.map(e => ({ name: e.querySelector('.arname b').textContent, sub: e.querySelector('.arname small').textContent, skip: e.classList.contains('skip'), now: e.classList.contains('now'), miss: e.classList.contains('miss') })));
  const state = () => $('.ardlg [data-r=state]').textContent(), stat = () => $('.ardlg .arstat').textContent();
  const openAr = async () => { await page.click('#ledSys'); await wait(80); await page.click('#ledSysAuto'); await wait(250); };

  // 1) Kịch Bản: ô "Giữ … giây" chỉ ở lá clip / tpl
  await page.click('#cmdMore'); await page.click('#t-deck');   // S2.6: «Kịch Bản» nằm trong «Thêm»
  await wait(400);
  assert.equal(await $('.kdlg').count(), 1); await page.locator('.ktab, .krow', { hasText: 'Cưới' }).first().click().catch(() => {}); await wait(250);
  const rowOf = id => $('.kcrow[data-id="' + id + '"]');
  assert.equal(await $('.kcrow').count(), 5, 'bộ Cưới có 5 lá');
  for (const [c, has] of [[cBanner, false], [cVid, true], [cMusic, false], [cTpl, true], [cEmpty, false]]) assert.equal(await rowOf(c.id).locator('input.khold').count(), has ? 1 : 0, c.type + (has ? ' có' : ' không có') + ' ô giây');
  const hv = rowOf(cVid.id).locator('input.khold');
  assert.equal(await hv.inputValue(), ''); assert.equal(await hv.getAttribute('placeholder'), 'Tự'); assert.ok(/Số giây giữ trên LED/.test(await hv.getAttribute('aria-label')));
  assert.ok(/video chạy hết/.test(await hv.getAttribute('title')), 'tooltip giải thích 0 = tự động');
  await hv.fill('12'); await hv.press('Enter'); await wait(250);
  assert.deepEqual(calls.filter(c => c[0] === 'cardUpdate').pop()[1], [D, cVid.id, { holdSec: 12 }]); assert.equal(decks.get(D).cards.find(c => c.id === cVid.id).holdSec, 12, 'holdSec đã lưu');
  assert.equal(await rowOf(cVid.id).locator('input.khold').inputValue(), '12', 'ô vẽ lại đúng số đã lưu');
  await rowOf(cVid.id).locator('input.khold').fill('9999'); await rowOf(cVid.id).locator('input.khold').press('Enter'); await wait(250);
  assert.equal(decks.get(D).cards.find(c => c.id === cVid.id).holdSec, 600, 'ép trần 600'); assert.equal(await rowOf(cVid.id).locator('input.khold').inputValue(), '600');
  await rowOf(cVid.id).locator('input.khold').fill('abc').catch(() => {});   // ô số không nhận chữ: coi như trống
  await rowOf(cVid.id).locator('input.khold').fill(''); await rowOf(cVid.id).locator('input.khold').press('Enter'); await wait(250);
  assert.equal(decks.get(D).cards.find(c => c.id === cVid.id).holdSec, undefined, 'trống = bỏ (tự động)'); assert.equal(await rowOf(cVid.id).locator('input.khold').inputValue(), '');
  await rowOf(cTpl.id).locator('input.khold').fill('7.5'); await rowOf(cTpl.id).locator('input.khold').press('Enter'); await wait(250);
  assert.equal(decks.get(D).cards.find(c => c.id === cTpl.id).holdSec, 7.5);
  await rowOf(cVid.id).locator('input.khold').fill('4'); await rowOf(cVid.id).locator('input.khold').press('Enter'); await wait(250);
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1), false, 'cột mới không làm tràn ngang');
  const colX = await page.$$eval('.kcrow .khold, .kcrow .kmode', els => els.map(e => Math.round(e.getBoundingClientRect().left))), colW = await page.$$eval('.kcrow .khold, .kcrow .kmode', els => els.map(e => Math.round(e.getBoundingClientRect().width)));
  assert.equal(colX.length, 5); assert.equal(new Set(colX).size, 1, 'cột ô giây / kiểu phát thẳng hàng: ' + colX); assert.equal(new Set(colW).size, 1, 'ô giây rộng bằng cột kiểu phát: ' + colW);
  assert.equal(new Set(await page.$$eval('.kcrow [data-k=play]', els => els.map(e => Math.round(e.getBoundingClientRect().left)))).size, 1, 'các nút ▶ vẫn thẳng hàng');
  await page.keyboard.press('Escape'); await wait(200); if (await $('.kdlg').count()) await page.click('.kdlg [data-k=close], .kdlg .dbtn:has-text("ĐÓNG")').catch(() => {});
  await until(async () => (await $('.kdlg').count()) === 0, 2000, 'đóng Kịch Bản');

  // 2) hộp Tự chạy: ô "Chạy theo"
  await openAr(); assert.equal(await arOpen(), true);
  assert.deepEqual(await page.$$eval('.ardlg [data-r=src] option', os => os.map(o => o.textContent)), ['Danh sách ô clip (bên dưới)', 'Bộ bài: Cưới (2 lá chạy được)', 'Bộ bài: Chỉ chữ (0 lá chạy được)']);
  assert.equal(await $('.ardlg [data-r=src]').inputValue(), '', 'mặc định: danh sách ô clip'); assert.equal(await $('.ardlg .arpick').isVisible(), true);
  await $('.ardlg [data-r=src]').selectOption(D); await wait(150);
  assert.equal(await $('.ardlg .arpick').isVisible(), false, 'chọn bộ bài: ẩn phần thêm clip'); assert.equal(await $('.ardlg [data-r=shuffle]').isDisabled(), true, 'Trộn bị tắt (kịch bản giữ thứ tự)');
  let rows = await arRows(); assert.equal(rows.length, 5, 'liệt kê đủ 5 lá, đúng thứ tự');
  assert.deepEqual(rows.map(r => r.name), ['Chào mừng', 'Mở màn', 'Nhạc nền', 'Mẫu cưới', 'Ô trống']);
  assert.deepEqual(rows.map(r => r.skip), [true, false, true, false, true], 'lá không tự chạy hiện mờ');
  assert.deepEqual(rows.map(r => r.sub), ['Không tự chạy (chữ chào mừng)', 'Giữ 4 giây', 'Không tự chạy (nhạc)', 'Giữ 7,5 giây', 'Không tự chạy (ô trống)']);
  assert.ok(/2 lá sẽ chạy · 3 lá không tự chạy/.test(await stat()), 'dòng tóm tắt: ' + await stat()); assert.ok(/Kịch Bản/.test(await stat()), 'nhắc sửa số giây ở cửa sổ Kịch Bản');
  assert.equal(await $('.ardlg [data-r=go]').isDisabled(), false);

  // 3) Bắt đầu: gửi đúng id bộ bài; nhãn + hàng đang chạy theo lá
  calls.length = 0; played.length = 0;
  await $('.ardlg [data-r=go]').click(); await until(async () => /Đang chạy bộ "Cưới" \(1\/2\)/.test(await state()), 2500, 'nhãn đang chạy bộ bài');
  assert.deepEqual(calls.find(c => c[0] === 'autoRunStart')[1], [D], 'autoRunStart gửi id bộ bài'); assert.ok(/ · Mở màn$/.test(await state()), 'nhãn có tên lá đang chạy: ' + await state());
  assert.deepEqual(played.map(p => p[0]), ['kAAAAA']); rows = await arRows(); assert.deepEqual(rows.map(r => r.now), [false, true, false, false, false], 'hàng đang chạy đánh dấu theo lá');
  assert.equal(await $('.ardlg [data-r=go]').textContent(), 'DỪNG'); assert.equal(await $('.ardlg [data-r=next]').isDisabled(), false);
  assert.ok(decks.liveOf(D).played.includes(cVid.id), 'lá đã lên LED được đánh dấu "đã chạy" trong Kịch Bản');
  await $('.ardlg [data-r=next]').click(); await until(async () => /\(2\/2\)/.test(await state()), 2500, 'sang lá kế'); assert.deepEqual(played.map(p => p[0]), ['kAAAAA', 'tpl:wedding1']); assert.ok(/ · Mẫu cưới$/.test(await state()));
  assert.deepEqual((await arRows()).map(r => r.now), [false, false, false, true, false]);
  assert.equal(await $('.ardlg [data-r=src]').inputValue(), D, 'hộp giữ nguồn đã chọn');
  await $('.ardlg [data-r=go]').click(); await until(async () => /Đã dừng/.test(await state()), 2500, 'dừng'); assert.equal(await $('.ardlg [data-r=go]').textContent(), 'BẮT ĐẦU TỰ CHẠY');
  // đóng rồi mở lại: nhớ bộ bài đã chọn
  await page.keyboard.press('Escape'); await wait(150); assert.equal(await arOpen(), false); await openAr(); assert.equal(await $('.ardlg [data-r=src]').inputValue(), D, 'mở lại hộp vẫn nhớ bộ bài');

  // 4) bộ bài không có lá clip/tpl: bị từ chối, nói rõ lý do
  await $('.ardlg [data-r=src]').selectOption(D2); await wait(150);
  assert.ok(/0 lá sẽ chạy/.test(await stat())); await $('.ardlg [data-r=go]').click(); await wait(300);
  assert.ok(/chưa có lá clip hoặc mẫu nào/.test(await stat()), 'báo lý do: ' + await stat()); assert.equal(ctl.view().running, false);

  // 5) đổi tên / xoá bộ bài lúc hộp mở
  decks.updateDeck(D, { name: 'Cưới 2026' }); await emitDecks(); await wait(200);
  assert.ok((await page.$$eval('.ardlg [data-r=src] option', os => os.map(o => o.textContent))).includes('Bộ bài: Cưới 2026 (2 lá chạy được)'), 'tên bộ bài đổi thì ô chọn vẽ lại');
  await $('.ardlg [data-r=src]').selectOption(D); await wait(150);
  decks.removeDeck(D); await emitDecks(); await wait(200);
  assert.ok((await page.$$eval('.ardlg [data-r=src] option', os => os.map(o => o.textContent))).includes('Bộ bài đã bị xoá')); assert.equal(await $('.ardlg .arempty').textContent(), 'Bộ bài này không còn');
  await $('.ardlg [data-r=go]').click(); await wait(300); assert.ok(/Bộ bài này không còn/.test(await stat()), 'bắt đầu bộ đã xoá: ' + await stat()); assert.equal(ctl.view().running, false);

  // 6) quay về danh sách ô clip: như cũ
  await $('.ardlg [data-r=src]').selectOption(''); await wait(150);
  assert.equal(await $('.ardlg .arpick').isVisible(), true); assert.equal(await $('.ardlg [data-r=shuffle]').isDisabled(), false); assert.equal(await $('.ardlg .arempty').textContent(), 'Chưa có mục nào');
  await $('.ardlg [data-r=clip]').selectOption('kBBBBB'); await $('.ardlg [data-r=add]').click(); await wait(100);
  calls.length = 0; await $('.ardlg [data-r=go]').click(); await until(async () => /^Đang chạy \(1\/1\)/.test(await state()), 2500, 'chạy danh sách');
  assert.deepEqual(calls.find(c => c[0] === 'autoRunStart')[1], [], 'danh sách: autoRunStart không gửi id bộ bài'); assert.equal(ctl.view().source, 'list');
  await $('.ardlg [data-r=go]').click(); await wait(200);

  assert.ok(!calls.some(c => ['mixerCut', 'mixerTake', 'pause', 'resume', 'skip', 'changeVolume', 'deckRunCard', 'deckQueueAll'].includes(c[0])), 'không đụng nhạc / hàng đợi / chạy lá bài (R11)');
  assert.deepEqual(errors, [], 'không lỗi JS: ' + errors.join(' | '));
  ctl.dispose(); await browser.close();
  console.log('21A.4 Tự chạy cả bộ bài — giao diện thật: ô "Giữ … giây" chỉ ở lá clip/tpl (0–600, trống = tự động), hộp có ô "Chạy theo", liệt kê lá + lá không tự chạy mờ, Bắt đầu gửi id bộ bài, nhãn/hàng đang chạy theo lá, Sang mục kế/Dừng, bộ không có lá LED bị từ chối, đổi tên/xoá bộ lúc hộp mở, quay về danh sách như cũ, không đụng nhạc: đạt');
})().catch(e => { console.error(e); process.exit(1); });
