'use strict';
// 21A.3 (Chromium thật) — Tự chạy, hộp thoại. main/autorunctl.js + main/store.js THẬT làm bộ não giả (lưu/chuẩn hoá cấu hình, chạy mục, khoá MC, dừng), giao diện thật nói chuyện qua cầu giả.
// Kiểm: mục \"Tự chạy…\" chỉ có ở FULL (menu LED ▾) · hộp trống ghi \"Chưa có mục nào\" · Thêm ô / Thêm tất cả / Xoá danh sách / ▲▼✕ · số giây ép 0–600 · Chuyển cảnh + Lặp lại + Trộn lưu về main
// · Bắt đầu gửi danh sách TRƯỚC rồi mới chạy · nhãn trạng thái (đang chạy n/m + tên clip, chờ MC, chờ video, đã dừng + lý do) · Sang mục kế · Dừng · đóng hộp không dừng
// · đổi lưới clip lúc hộp mở · tối đa 50 mục · đang gõ số giây không bị vẽ lại · phím tắt không chạy khi hộp mở · báo mục bị bỏ qua · không lỗi JS.
const path = require('path'), fs = require('fs'), os = require('os'), assert = require('assert');
const { chromium } = require('playwright');
const { createAutoRunCtl } = require('../main/autorunctl');
const { Store, Settings, normQuickFx } = require('../main/store');

const mkClip = (id, name, type, o) => Object.assign({ id, name, type, loop: false, missing: false }, o || {});
const TAB = (id, name, slots) => ({ id, name, color: '#e53935', slots, count: slots.filter(Boolean).length, missingCount: slots.filter(c => c && c.missing).length });
let grid = { max: { tabs: 8, slots: 12 }, tabs: [
  TAB('t1', 'Mở màn', [mkClip('kAAAAA', 'Intro', 'local'), mkClip('kBBBBB', 'Ảnh cưới', 'image'), mkClip('kCCCCC', 'Nền sao', 'fx', { missing: true })]),
  TAB('t2', 'Tiệc', [mkClip('kDDDDD', 'Vòng lặp', 'local', { loop: true }), null, mkClip('kEEEEE', 'Mẫu cưới', 'tpl')])
] };

async function run(browser, mode) {
  const errors = [], page = await browser.newPage({ viewport: { width: 1920, height: 1080 } });
  page.on('pageerror', e => errors.push(String(e))); page.on('dialog', d => { errors.push('dialog: ' + d.message()); d.dismiss(); });
  const settings = new Settings(new Store(fs.mkdtempSync(path.join(os.tmpdir(), 'ytp-ardlg-'))));
  const calls = [], played = []; let mcOn = false, curMode = mode;
  const byId = () => { const m = {}; for (const t of grid.tabs) for (const c of t.slots) if (c) m[c.id] = c; return m; };
  const emit = (ch, d) => page.evaluate(([c, x]) => window.__emit(c, x), [ch, d]).catch(() => {});
  const ctl = createAutoRunCtl({
    getConfig: () => settings.autoRun, setConfig: v => { settings.autoRun = v; return settings.autoRun; }, normFx: normQuickFx,
    resolve: id => { const c = byId()[id]; return c && !c.missing ? { type: c.type === 'local' ? 'local' : c.type, clip: c } : null; },
    onAir: () => '', toK: () => true, play: (clip, fx) => { played.push([clip.id, fx]); return true; },
    isMcOn: () => mcOn, getMode: () => curMode,
    onState: v => emit('autorun', v), onSkip: o => { const c = byId()[o.clipId]; emit('autorun-skip', { clipId: o.clipId, name: c ? c.name : '', why: o.why }); }
  });
  await page.exposeFunction('__main', async (m, a) => {
    calls.push([m, a]);
    switch (m) {
      case 'getAutoRun': return ctl.get();
      case 'setAutoRun': return ctl.set(a[0]);
      case 'autoRunStart': return ctl.start();
      case 'autoRunStop': return ctl.stop('stopped');
      case 'autoRunNext': return ctl.next();
      case 'clipsList': return grid;
      case 'clipThumbs': return {};
      case 'getMode': return mode;
      case 'getLedDrawer': return true;
      case 'getLedAutoK': return true;
      default: return null;
    }
  });
  await page.addInitScript(() => {
    const handlers = {}; window.__emit = (ch, d) => (handlers[ch] || []).forEach(h => h(d));
    window.ytp = {
      on: (ch, cb) => { (handlers[ch] = handlers[ch] || []).push(cb); return () => {}; }, send: () => {},
      call: async (name, a) => {
        if (name === 'initial') return { cats: [], favs: [], search: { version: 1, query: '', source: 'tv', results: [], hasMore: false, page: 0, loading: false, error: null } };
        if (name === 'bannerInit') return { list: [], cur: null, colors: ['#ffffff'] }; if (name === 'sfxList' || name === 'dlIds') return [];
        return window.__main(name, a || []);
      }
    };
  });
  await page.goto('file://' + path.join(__dirname, '..', 'renderer', 'dashboard.html')); await page.waitForTimeout(500);
  const wait = ms => page.waitForTimeout(ms), $ = s => page.locator(s);
  const dlgOpen = () => $('.ardlg').isVisible(), rows = () => $('.ardlg .arrow').count();
  const names = () => page.$$eval('.ardlg .arrow .arname b', els => els.map(e => e.textContent));
  const state = () => $('.ardlg [data-r=state]').textContent(), stat = () => $('.ardlg .arstat').textContent();
  const lastSet = () => { const s = calls.filter(c => c[0] === 'setAutoRun'); return s.length ? s[s.length - 1][1][0] : null; };
  const saved = () => settings.autoRun;
  const until = async (fn, ms, what) => { const t0 = Date.now(); while (Date.now() - t0 < (ms || 2500)) { if (await fn()) return; await wait(30); } throw new Error('hết giờ chờ: ' + (what || fn)); };
  const openFromMenu = async () => { await page.click('#ledSys'); await wait(80); await page.click('#ledSysAuto'); await wait(150); };

  // 0) chỉ FULL có mục menu; SMIX khoá cả cột chuyển cảnh chứa nút LED ▾ (S9.3)
  if (mode === 'SMIX') {
    const clickable = await page.evaluate(() => { const b = document.getElementById('ledSys'), r = b.getBoundingClientRect(), e = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2); return e === b || b.contains(e); });
    assert.equal(clickable, false, 'SMIX: LED ▾ nằm trong cột đã khoá'); assert.deepEqual(errors, [], mode + ': không lỗi JS'); await page.close(); return;
  }
  if (mode === 'KARAOKE') {
    assert.equal(await $('#ledSysAuto').isVisible(), false, mode + ': không có mục Tự chạy…');
    assert.equal(await $('#ledSys').isVisible(), false, mode + ': không có menu LED ▾');
    assert.deepEqual(errors, [], mode + ': không lỗi JS: ' + errors.join(' | ')); await page.close(); return;
  }

  // 1) mở từ menu LED ▾: hộp trống, nhãn \"Đang dừng\", ô chọn clip có nhóm theo tab, không có nút Tự chạy trên thanh trên
  await page.click('#ledSys'); await wait(80);
  assert.equal(await $('#ledSysAuto').isVisible(), true, 'mục Tự chạy… hiện trong menu LED ▾');
  assert.ok(/Tự chạy/.test(await $('#ledSysAuto').textContent())); assert.equal(await $('#ledSysAutoSub').textContent(), 'Cho các ô clip lần lượt lên LED, tự sang mục kế.');
  await page.click('#ledSysAuto'); await wait(150);
  assert.equal(await dlgOpen(), true, 'hộp mở'); assert.equal(await $('#ledSysMenu').isVisible(), false, 'menu LED đóng lại');
  assert.equal(await rows(), 0); assert.equal(await $('.ardlg .arempty').textContent(), 'Chưa có mục nào');
  assert.equal(await state(), 'Đang dừng'); assert.equal(await $('.ardlg [data-r=go]').textContent(), 'BẮT ĐẦU TỰ CHẠY'); assert.equal(await $('.ardlg [data-r=next]').isDisabled(), true, 'Sang mục kế mờ khi chưa chạy');
  assert.equal(await $('.ardlg [data-r=clear]').isDisabled(), true, 'Xoá danh sách mờ khi trống');
  assert.deepEqual(await page.$$eval('.ardlg [data-r=clip] optgroup', gs => gs.map(g => g.label + ':' + g.children.length)), ['Mở màn:3', 'Tiệc:2']);
  assert.deepEqual(await page.$$eval('.ardlg [data-r=clip] option', os => os.map(o => o.textContent)), ['Intro', 'Ảnh cưới', 'Nền sao (bị mất)', 'Vòng lặp', 'Mẫu cưới']);
  assert.deepEqual(await page.$$eval('.ardlg [data-r=fx] option', os => os.map(o => o.textContent)), ['Theo ô T-Bar', 'Cut', 'Fade', 'Merge', 'Wipe', 'CubeZoom', 'Stinger 1', 'Stinger 2']);
  assert.equal(await $('.ardlg [data-r=fx]').inputValue(), 'tbar', 'mặc định Theo ô T-Bar'); assert.equal(await $('.ardlg [data-r=loop]').isChecked(), false); assert.equal(await $('.ardlg [data-r=shuffle]').isChecked(), false);
  assert.equal(await stat(), '0 / 50 mục');
  assert.ok(calls.some(c => c[0] === 'getAutoRun'), 'hộp đọc cấu hình từ main khi mở');
  assert.equal(await $('.ardlg').getAttribute('aria-modal'), 'true');

  // 2) phím tắt không chạy khi hộp mở (L = Long View)
  await page.keyboard.press('l'); await wait(60); assert.equal(await $('#lvPop').isVisible(), false, 'hộp mở: phím L không mở Long View');

  // 3) Bắt đầu khi trống -> báo, không chạy
  await $('.ardlg [data-r=go]').click(); await wait(120);
  assert.equal(await stat(), 'Chưa có mục nào để chạy: thêm clip vào danh sách trước'); assert.equal(await state(), 'Đang dừng'); assert.equal(played.length, 0);
  assert.ok(await $('.ardlg .arstat').evaluate(e => e.classList.contains('lv-bad')), 'thông báo lỗi có màu');

  // 4) Thêm ô: chọn clip rồi Thêm; số giây ép 0–600, dấu phẩy; lưu về main (đã chuẩn hoá)
  await $('.ardlg [data-r=clip]').selectOption('kBBBBB'); await $('.ardlg [data-r=add]').click(); await wait(100);
  assert.deepEqual(await names(), ['Ảnh cưới']); assert.equal(await $('.ardlg .arrow .arsub').textContent(), 'Giữ 10 giây', 'ảnh để 0 thì 10 giây');
  assert.deepEqual(lastSet().items, [{ clipId: 'kBBBBB', sec: 0 }]); assert.deepEqual(saved().items, [{ clipId: 'kBBBBB', sec: 0 }]);
  await $('.ardlg [data-r=clip]').selectOption('kAAAAA'); await $('.ardlg [data-r=add]').click(); await wait(80);
  assert.equal(await $('.ardlg .arrow:nth-child(2) .arsub').textContent(), 'Chạy hết video', 'video không lặp để 0 thì chạy hết video');
  const sec0 = $('.ardlg .arrow:nth-child(1) .arsec');
  await sec0.fill('9999'); await sec0.evaluate(e => e.blur()); await wait(100);
  assert.equal(await sec0.inputValue(), '600', 'ép về 600'); assert.equal(saved().items[0].sec, 600); assert.equal(await $('.ardlg .arrow:nth-child(1) .arsub').textContent(), 'Giữ 600 giây');
  await sec0.fill('-5'); await sec0.evaluate(e => e.blur()); await wait(100); assert.equal(await sec0.inputValue(), '0'); assert.equal(saved().items[0].sec, 0);
  await sec0.fill('7.5'); await sec0.evaluate(e => e.blur()); await wait(100); assert.equal(saved().items[0].sec, 7.5); assert.equal(await $('.ardlg .arrow:nth-child(1) .arsub').textContent(), 'Giữ 7,5 giây');
  await sec0.fill('0.3'); await sec0.evaluate(e => e.blur()); await wait(100); assert.equal(saved().items[0].sec, 0.3);
  assert.equal(await stat(), 'Đã thêm 1 ô', 'thông báo vừa thêm (5 giây sau trở về "N / 50 mục")'); assert.equal(await rows(), 2);

  // 5) thêm tất cả (kể cả clip bị mất, đánh dấu đỏ), ▲▼ đổi chỗ, ✕ xoá, Xoá danh sách
  await $('.ardlg [data-r=addAll]').click(); await wait(100);
  assert.deepEqual(await names(), ['Ảnh cưới', 'Intro', 'Intro', 'Ảnh cưới', 'Nền sao', 'Vòng lặp', 'Mẫu cưới']);
  assert.equal(await $('.ardlg .arrow.miss').count(), 1, 'chỉ clip bị mất tô đỏ'); assert.ok(/File bị mất/.test(await $('.ardlg .arrow.miss .arsub').textContent()));
  assert.equal(saved().items.length, 7);
  if (process.env.AR_SHOT) {   // ảnh nghiệm thu: AR_SHOT=thư-mục node scripts/autorun-dlg-ui-test.js
    fs.mkdirSync(process.env.AR_SHOT, { recursive: true });
    for (const [w, h] of [[1920, 1080], [1280, 720]]) { await page.setViewportSize({ width: w, height: h }); await wait(150); await page.screenshot({ path: path.join(process.env.AR_SHOT, 'tuchay-hop-' + w + 'x' + h + '.png') }); }
    await page.setViewportSize({ width: 1920, height: 1080 }); await wait(100);
  }
  await $('.ardlg .arrow:nth-child(7) [data-k=up]').click(); await wait(80); assert.deepEqual((await names()).slice(4), ['Nền sao', 'Mẫu cưới', 'Vòng lặp']);
  assert.equal(await page.evaluate(() => document.activeElement && document.activeElement.dataset.k + '|' + document.activeElement.closest('.arrow').dataset.i), 'up|5', 'bấm ▲ xong con trỏ đi theo mục');
  await $('.ardlg .arrow:nth-child(6) [data-k=down]').click(); await wait(80); assert.deepEqual((await names()).slice(4), ['Nền sao', 'Vòng lặp', 'Mẫu cưới']);
  assert.equal(await $('.ardlg .arrow:nth-child(1) [data-k=up]').isDisabled(), true); assert.equal(await $('.ardlg .arrow:nth-child(7) [data-k=down]').isDisabled(), true);
  await $('.ardlg .arrow:nth-child(5) [data-k=del]').click(); await wait(80); assert.deepEqual(await names(), ['Ảnh cưới', 'Intro', 'Intro', 'Ảnh cưới', 'Vòng lặp', 'Mẫu cưới']);
  assert.deepEqual(saved().items.map(x => x.clipId), ['kBBBBB', 'kAAAAA', 'kAAAAA', 'kBBBBB', 'kDDDDD', 'kEEEEE']);
  await $('.ardlg [data-r=clear]').click(); await wait(80); assert.equal(await rows(), 0); assert.deepEqual(saved().items, []); assert.equal(await $('.ardlg .arempty').textContent(), 'Chưa có mục nào');

  // 6) Chuyển cảnh + Lặp lại + Trộn lưu về main
  await $('.ardlg [data-r=fx]').selectOption('cubezoom'); await $('.ardlg [data-r=loop]').check(); await $('.ardlg [data-r=shuffle]').check(); await wait(100);
  assert.deepEqual([saved().fx, saved().loop, saved().shuffle], ['cubezoom', true, true]);
  await $('.ardlg [data-r=shuffle]').uncheck(); await wait(80); assert.equal(saved().shuffle, false);

  // 7) tối đa 50 mục
  await $('.ardlg [data-r=clip]').selectOption('kAAAAA');
  for (let i = 0; i < 4; i++) { await $('.ardlg [data-r=addAll]').click(); await wait(40); }
  assert.equal(await rows(), 20); for (let i = 0; i < 4; i++) { await $('.ardlg [data-r=addAll]').click(); await wait(40); }
  assert.equal(await rows(), 40);
  for (let i = 0; i < 7; i++) { await $('.ardlg [data-r=add]').click(); await wait(30); } assert.equal(await rows(), 47);
  await $('.ardlg [data-r=addAll]').click(); await wait(80); assert.equal(await rows(), 50, 'dừng ở 50'); assert.ok(/Đã thêm 3 ô \(2 ô không vừa vì tối đa 50 mục\)/.test(await stat()), await stat());
  assert.equal(await $('.ardlg [data-r=add]').isDisabled(), true); assert.equal(await $('.ardlg [data-r=addAll]').isDisabled(), true); assert.equal(saved().items.length, 50);
  await $('.ardlg [data-r=clear]').click(); await wait(60);

  // 8) chạy thật qua bộ điều khiển thật: danh sách 3 mục (0,3 giây mỗi mục), Bắt đầu gửi danh sách trước rồi mới chạy
  await $('.ardlg [data-r=loop]').uncheck(); await wait(40);
  for (const id of ['kBBBBB', 'kDDDDD', 'kEEEEE']) { await $('.ardlg [data-r=clip]').selectOption(id); await $('.ardlg [data-r=add]').click(); await wait(40); }
  for (let i = 1; i <= 2; i++) { const s = $('.ardlg .arrow:nth-child(' + i + ') .arsec'); await s.fill('0.3'); await s.evaluate(e => e.blur()); await wait(40); }
  calls.length = 0; played.length = 0;
  // mục cuối: sửa số giây rồi bấm Bắt đầu NGAY (không chờ) — danh sách phải tới main trước lệnh Bắt đầu
  { const s = $('.ardlg .arrow:nth-child(3) .arsec'); await s.fill('0.3'); await s.evaluate(e => e.blur()); }
  await $('.ardlg [data-r=go]').click();
  await until(async () => (await state()).startsWith('Đang chạy'), 1500, 'đang chạy');
  const order = calls.map(c => c[0]);
  assert.ok(order.indexOf('setAutoRun') >= 0 && order.indexOf('setAutoRun') < order.indexOf('autoRunStart'), 'gửi danh sách TRƯỚC khi Bắt đầu: ' + order.join(','));
  assert.deepEqual(saved().items, [{ clipId: 'kBBBBB', sec: 0.3 }, { clipId: 'kDDDDD', sec: 0.3 }, { clipId: 'kEEEEE', sec: 0.3 }], 'main đã có số giây mục cuối lúc bắt đầu'); assert.equal(order.filter(m => m === 'autoRunStart').length, 1);
  assert.equal(played[0][0], 'kBBBBB'); assert.equal(played[0][1], 'cubezoom', 'dùng chuyển cảnh đã chọn trong hộp');
  assert.ok(/^Đang chạy \(1\/3\) · Ảnh cưới/.test(await state()), await state()); assert.equal(await $('.ardlg [data-r=go]').textContent(), 'DỪNG'); assert.equal(await $('.ardlg [data-r=next]').isDisabled(), false);
  assert.equal(await $('.ardlg .arrow.now').count(), 1, 'hàng đang lên sóng được đánh dấu'); assert.ok(/sẽ áp dụng từ lần chạy sau/.test(await stat()));
  assert.equal(await $('#ledSysAutoSub').textContent().then(t => /^Đang chạy/.test(t)), true, 'nhãn phụ của mục menu theo trạng thái');
  await until(async () => /\(2\/3\) · Vòng lặp/.test(await state()), 1500, 'sang mục 2 tự động'); assert.equal(played[1][0], 'kDDDDD');
  // Sang mục kế
  await $('.ardlg [data-r=next]').click(); await until(async () => /\(3\/3\)/.test(await state()), 1000, 'Sang mục kế -> 3/3'); assert.equal(played[2][0], 'kEEEEE');
  // hết danh sách (không lặp): tự dừng, báo lý do
  await until(async () => (await state()) === 'Đã chạy hết danh sách', 1500, 'hết danh sách'); assert.equal(await $('.ardlg [data-r=go]').textContent(), 'BẮT ĐẦU TỰ CHẠY'); assert.equal(await $('.ardlg [data-r=next]').isDisabled(), true);
  assert.equal(await $('.ardlg .arrow.now').count(), 0);

  // 9) khoá MC: đang bấm M thì Bắt đầu bị từ chối; đang chạy mà MC bấm thì đứng chờ; Dừng luôn được
  mcOn = true; await $('.ardlg [data-r=go]').click(); await wait(120); assert.equal(await stat(), 'MC đang bấm M: thả phím M rồi thử lại'); assert.equal(await state(), 'Đã chạy hết danh sách', 'trạng thái cũ giữ nguyên');
  mcOn = false; played.length = 0; await $('.ardlg [data-r=go]').click(); await until(async () => /^Đang chạy \(1\/3\)/.test(await state()), 1500, 'chạy lại');
  mcOn = true; await until(async () => /đang chờ MC thả phím M/.test(await state()), 1500, 'đứng chờ MC');
  await $('.ardlg [data-r=next]').click(); await wait(100); assert.equal(await stat(), 'MC đang bấm M: thả phím M rồi thử lại', 'Sang mục kế bị từ chối khi MC bấm');
  await $('.ardlg [data-r=go]').click(); await until(async () => (await state()) === 'Đã dừng', 1000, 'Dừng khi MC đang bấm'); mcOn = false;

  // 10) đóng hộp KHÔNG dừng Tự chạy; mở lại thấy đang chạy; Escape đóng
  played.length = 0; await $('.ardlg [data-r=go]').click(); await until(async () => /^Đang chạy/.test(await state()), 1500, 'chạy');
  calls.length = 0; await page.keyboard.press('Escape'); await wait(100);
  assert.equal(await dlgOpen(), false, 'Escape đóng hộp'); assert.ok(!calls.some(c => c[0] === 'autoRunStop'), 'đóng hộp không gửi Dừng'); assert.equal(ctl.view().running, true, 'main vẫn đang chạy');
  await openFromMenu(); assert.equal(await dlgOpen(), true); assert.equal(await $('.ardlg [data-r=go]').textContent(), 'DỪNG', 'mở lại thấy đang chạy'); assert.ok(/^Đang chạy/.test(await state()));
  assert.deepEqual(await names(), ['Ảnh cưới', 'Vòng lặp', 'Mẫu cưới'], 'danh sách đọc lại từ main');
  await $('.ardlg [data-r=close]').click(); await wait(80); assert.equal(await dlgOpen(), false, 'nút ĐÓNG'); assert.equal(ctl.view().running, true);

  // 11) lý do dừng do main báo: bài karaoke mới / đổi sang KARAOKE
  assert.equal(ctl.onNewSong('v1', false), false, 'tuỳ chọn Tự về Karaoke tắt: bài mới không dừng'); assert.equal(ctl.onNewSong('v1', true), false, 'cùng bài: không dừng'); assert.equal(ctl.onNewSong('v2', true), true, 'bài khác + tuỳ chọn bật: dừng'); await wait(100);
  await openFromMenu(); assert.equal(await state(), 'Đã dừng: có bài karaoke mới', await state()); assert.equal(await $('#ledSysAutoSub').textContent(), 'Cho các ô clip lần lượt lên LED, tự sang mục kế.');
  curMode = 'KARAOKE'; await $('.ardlg [data-r=go]').click(); await wait(120); assert.ok(/KARAOKE không có Bàn LED/.test(await stat()), await stat()); curMode = 'FULL';

  // 12) báo mục bị bỏ qua (clip mất file) bằng thông báo nổi; cả vòng hỏng thì dừng 'nothing'
  await $('.ardlg [data-r=clear]').click(); await wait(60);
  await $('.ardlg [data-r=clip]').selectOption('kCCCCC'); await $('.ardlg [data-r=add]').click(); await wait(60);
  await $('.ardlg [data-r=go]').click(); await until(async () => /không có mục nào chạy được/.test(await state()), 1500, 'cả vòng hỏng');
  assert.ok(/Tự chạy bỏ qua "Nền sao": file bị mất/.test(await $('#toast').textContent()), 'có thông báo bỏ qua'); assert.equal(await $('.ardlg .arstate').getAttribute('data-kind'), 'bad');

  // 13) đổi lưới clip lúc hộp mở: tên mục và ô chọn cập nhật; clip bị xoá thì ghi \"Clip đã bị xoá\"
  grid = { max: grid.max, tabs: [TAB('t1', 'Mở màn', [mkClip('kAAAAA', 'Intro MỚI', 'local')]), TAB('t3', 'Khác', [mkClip('kFFFFF', 'Clip F', 'image')])] };
  await emit('clips-list', grid); await wait(120);
  assert.deepEqual(await names(), ['Clip đã bị xoá'], 'clip Nền sao không còn trong lưới'); assert.ok(/sẽ bị bỏ qua/.test(await $('.ardlg .arrow .arsub').textContent())); assert.equal(await $('.ardlg .arrow.miss').count(), 1);
  assert.deepEqual(await page.$$eval('.ardlg [data-r=clip] option', os => os.map(o => o.textContent)), ['Intro MỚI', 'Clip F']);
  grid = { max: grid.max, tabs: [TAB('t1', 'Mở màn', [])] }; await emit('clips-list', grid); await wait(100);
  assert.equal(await $('.ardlg [data-r=clip]').isDisabled(), true, 'lưới trống: ô chọn bị khoá'); assert.equal(await $('.ardlg [data-r=add]').isDisabled(), true); assert.equal(await $('.ardlg [data-r=addAll]').isDisabled(), true);
  assert.equal(await $('.ardlg [data-r=clip] option').textContent(), 'Chưa có clip nào trong lưới Clip');
  grid = { max: grid.max, tabs: [TAB('t1', 'Mở màn', [mkClip('kAAAAA', 'Intro', 'local'), mkClip('kBBBBB', 'Ảnh cưới', 'image')])] }; await emit('clips-list', grid); await wait(100);

  // 14) đang gõ số giây thì sự kiện trạng thái không vẽ lại danh sách (không mất con trỏ / chữ đang gõ)
  await $('.ardlg [data-r=clear]').click(); await $('.ardlg [data-r=clip]').selectOption('kBBBBB'); await $('.ardlg [data-r=add]').click(); await wait(60);
  const sec = $('.ardlg .arrow .arsec'); await sec.focus(); await page.keyboard.type('12'); await emit('autorun', { running: false, total: 0, index: -1, clipId: '', waitingEnded: false, holding: false, mcLocked: false, cycle: 0, reason: 'done' }); await wait(80);
  assert.equal(await page.evaluate(() => document.activeElement && document.activeElement.classList.contains('arsec')), true, 'ô số giây vẫn giữ con trỏ');
  assert.ok((await sec.inputValue()).endsWith('12'), 'chữ đang gõ còn nguyên');
  assert.equal(await state(), 'Đã chạy hết danh sách', 'nhãn vẫn cập nhật'); await sec.evaluate(e => e.blur()); await wait(80); assert.equal(saved().items[0].sec, Number((await sec.inputValue())));

  // 15) đóng bằng Escape khi đang gõ dở thì số vẫn được chốt
  await sec.focus(); await sec.fill('25'); await page.keyboard.press('Escape'); await wait(120);
  assert.equal(await dlgOpen(), false); assert.equal(saved().items[0].sec, 25, 'Escape chốt số giây đang gõ dở');
  assert.ok(!calls.some(c => ['mixerCut', 'mixerTake', 'pause', 'resume', 'skip', 'changeVolume'].includes(c[0])), 'hộp không đụng nhạc / hàng đợi (R11)');
  assert.deepEqual(errors, [], mode + ': không lỗi JS: ' + errors.join(' | '));
  ctl.dispose(); await page.close();
}

(async () => {
  const browser = await chromium.launch();
  try { for (const m of ['FULL', 'KARAOKE', 'SMIX']) { grid = { max: { tabs: 8, slots: 12 }, tabs: [
    TAB('t1', 'Mở màn', [mkClip('kAAAAA', 'Intro', 'local'), mkClip('kBBBBB', 'Ảnh cưới', 'image'), mkClip('kCCCCC', 'Nền sao', 'fx', { missing: true })]),
    TAB('t2', 'Tiệc', [mkClip('kDDDDD', 'Vòng lặp', 'local', { loop: true }), null, mkClip('kEEEEE', 'Mẫu cưới', 'tpl')])] }; await run(browser, m); } } finally { await browser.close(); }
  console.log('21A.3 Tự chạy — hộp thoại (giao diện thật + bộ điều khiển thật): menu LED ▾ chỉ FULL, thêm/xoá/đổi chỗ, số giây 0–600, chuyển cảnh/lặp/trộn, bắt đầu/dừng/sang mục kế, nhãn trạng thái, khoá MC, đóng không dừng, đổi lưới clip, tối đa 50, không đụng nhạc: đạt');
})().catch(e => { console.error(e); process.exit(1); });
