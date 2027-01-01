'use strict';
// GĐ16.10b — đặt mẫu Template cưới vào lưới clip (Chromium thật + Clips/Templates THẬT làm bộ não giả):
// nút "💍 Mẫu" -> hộp chọn mẫu (nhóm + Mẫu của tôi) -> clipSetTpl vào ô trống đầu tiên; tab đầy báo rõ;
// menu ⋯ của clip tpl (không Lặp/Tiếng, có Đổi mẫu…, Cut dùng được); GO gửi clipTake; tô ô đang chiếu theo id mẫu; mẫu bị xoá -> Bị mất + báo.
const path = require('path'), assert = require('assert');
const { chromium } = require('playwright');
const { Clips } = require('../main/clips');
const { Templates } = require('../main/templates');

(async () => {
  const m = {}; const store = { get: (k, d) => (m[k] === undefined ? d : m[k]), set: (k, v) => { m[k] = JSON.parse(JSON.stringify(v)); } };
  const templates = new Templates(store);
  const clips = new Clips(store, { tplHas: id => !!templates.get(id) });
  const tab = clips.list().tabs[0].id, tab2 = clips.list().tabs[1].id;
  const base = templates.get('tan-hon-vang');
  const mine = templates.userSave({ id: base.id, name: 'Mẫu của Hoa', group: 'Của tôi', bg: base.bg, scenes: base.scenes }).template;
  const browser = await chromium.launch(), errors = [];
  const page = await browser.newPage({ viewport: { width: 1920, height: 1080 } });
  page.on('pageerror', e => errors.push(String(e)));
  const calls = [];
  const push = () => page.evaluate(d => window.__emit('clips-list', d), clips.list()).catch(() => {});
  await page.exposeFunction('__main', async (mm, a) => {
    calls.push([mm, a]);
    switch (mm) {
      case 'clipsList': return clips.list();
      case 'getLedDrawer': return true;
      case 'tplList': return templates.list();
      case 'tplGet': return templates.get(a[0]);
      case 'tplResolve': return a[0];
      case 'clipSetTpl': { const t = templates.get(a[2]); if (!t) return { clip: null, reason: 'NO_TPL' }; const r = clips.clipSet(a[0], a[1], { type: 'tpl', tplId: t.id, name: t.name }); if (r.reason === null) await push(); return r; }
      case 'clipTake': { const f = clips.find(a[0]); return f && !f.clip.missing ? { clip: { id: a[0] } } : null; }
      case 'clipUpdate': { const r = clips.clipUpdate(a[0], a[1], a[2]); if (r.clip) await push(); return r; }
      default: return null;
    }
  });
  await page.addInitScript(() => {
    const handlers = {}; window.__emit = (ch, d) => (handlers[ch] || []).forEach(x => x(d));
    const own = ['clipsList', 'getLedDrawer', 'tplList', 'tplGet', 'tplResolve', 'clipSetTpl', 'clipTake', 'clipUpdate'];
    window.ytp = {
      on: (ch, cb) => { (handlers[ch] = handlers[ch] || []).push(cb); return () => {}; }, send: () => {}, pathFor: () => '',
      call: async (mm, a) => {
        if (mm === 'initial') return { cats: [], favs: [], search: { version: 1, query: '', source: 'tv', results: [], hasMore: false, page: 0, loading: false, error: null } };
        if (mm === 'getMode') return 'FULL';
        if (mm === 'bannerInit') return { list: [], cur: null, colors: ['#ffffff'] };
        if (mm === 'sfxList' || mm === 'dlIds') return [];
        if (own.includes(mm)) return window.__main(mm, a || []);
        return null;
      }
    };
  });
  await page.goto('file://' + path.join(__dirname, '..', 'renderer', 'dashboard.html')); await page.waitForTimeout(500);
  const wait = ms => page.waitForTimeout(ms), vis = sel => page.locator(sel).isVisible();
  const cell = i => page.locator('#clipGrid [data-slot="' + i + '"]');
  const last = name => calls.filter(c => c[0] === name).pop();
  const toast = () => page.locator('#toast').textContent();
  const mixerCmd = c => page.evaluate(x => window.__emit('mixer', x), c);
  const overflow = () => page.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1 || document.documentElement.scrollHeight > innerHeight + 1);
  await wait(200);

  // 1) nút Mẫu có mặt, bấm mở hộp chọn: có nhóm, mẫu có sẵn và Mẫu của tôi; hộp nằm trọn trong màn hình
  assert.equal(await vis('#clipTplAdd'), true, 'nút 💍 Mẫu hiện trong lưới clip');
  assert.ok((await page.locator('#clipTplAdd').getAttribute('title')).includes('Thông tin lễ'), 'tooltip nói rõ chữ tự điền theo Thông tin lễ');
  await page.locator('#clipTplAdd').click(); await wait(150);
  assert.equal(await vis('#modal .dlg'), true, 'hộp chọn mẫu mở');
  const tpls = templates.list();
  assert.equal(await page.locator('#modal .dlist.tplpick button').count(), tpls.builtin.length + tpls.user.length, 'mỗi mẫu một nút');
  assert.ok(await page.locator('#modal .dlist .tg').count() >= 2, 'có đề mục nhóm');
  assert.equal(await page.locator('#modal .dlist .tg').last().textContent(), 'MẪU CỦA TÔI');
  assert.ok((await page.locator('#modal .dlist button', { hasText: 'Mẫu của Hoa' }).textContent()).includes('★'), 'mẫu của tôi có dấu ★');
  await page.waitForFunction(() => document.querySelector('#modal .tplth > *'), null, { timeout: 5000 });   // SA.2d: ô xem trước có nội dung
  assert.ok(await page.evaluate(() => document.querySelector('#modal .tplth').getBoundingClientRect().width > 40), 'ô xem trước đủ rộng');
  { const b = await page.locator('#modal .dlg').boundingBox(); assert.ok(b.y >= 0 && b.y + b.height <= 1080, 'hộp chọn mẫu nằm trong màn hình'); }
  assert.equal(await page.evaluate(() => document.activeElement.closest('.dlist') !== null), true, 'focus vào danh sách (↑/↓ chọn được)');
  if (process.env.SHOT) await page.screenshot({ path: process.env.SHOT + '-picker.png' });
  // 2) chọn mẫu -> vào ô trống đầu tiên (ô 0)
  await page.locator('#modal .dlist button', { hasText: 'Lễ Vu Quy' }).first().click(); await wait(200);
  assert.deepEqual(last('clipSetTpl')[1], [tab, 0, 'vuquy-do-hy'], 'gửi tab + ô trống đầu + id mẫu (không gửi nội dung)');
  assert.equal(await vis('#modal .dlg'), false, 'hộp đóng sau khi chọn');
  assert.equal(await cell(0).locator('.ci').textContent(), '💍'); assert.equal(await cell(0).locator('.cn').textContent(), 'Lễ Vu Quy · Đỏ hỷ');
  assert.ok(/Đã đặt mẫu/.test(await toast()), await toast());
  const idVq = clips.list().tabs[0].slots[0].id;
  // mẫu thứ hai vào ô kế tiếp (ô 1)
  await page.locator('#clipTplAdd').click(); await wait(150);
  await page.locator('#modal .dlist button', { hasText: 'Mẫu của Hoa' }).click(); await wait(200);
  assert.deepEqual(last('clipSetTpl')[1], [tab, 1, mine.id], 'mẫu sau vào ô trống kế tiếp');
  const idMine = clips.list().tabs[0].slots[1].id;
  // Escape đóng hộp không đặt gì
  const nSet = calls.filter(c => c[0] === 'clipSetTpl').length;
  await page.locator('#clipTplAdd').click(); await wait(120); await page.keyboard.press('Escape'); await wait(80);
  assert.equal(await vis('#modal .dlg'), false); assert.equal(calls.filter(c => c[0] === 'clipSetTpl').length, nSet, 'Escape: không đặt mẫu');
  assert.equal(await overflow(), false, '1920×1080 không tràn');

  // 3) GO / Cut / soi trước gửi clipTake với clipId; tô ô theo id mẫu (id mixer là tpl:<id mẫu>:<hash>)
  await cell(0).locator('.cgo').click(); await wait(100);
  assert.deepEqual(last('clipTake')[1], [idVq, 'take']);
  await mixerCmd({ type: 'take', clip: { id: 'tpl:vuquy-do-hy:0a1b2c3d', name: 'Lễ Vu Quy · Đỏ hỷ', kind: 'tpl' }, trans: { type: 'fade', ms: 800 } }); await wait(60);
  assert.equal(await cell(0).evaluate(e => e.classList.contains('live')), true, 'ô tpl đang chiếu tô đỏ theo id mẫu');
  assert.equal(await cell(1).evaluate(e => e.classList.contains('live')), false, 'mẫu khác không bị tô');
  const n0 = calls.filter(c => c[0] === 'clipTake').length;
  await cell(0).locator('.cgo').click(); await wait(100);
  assert.equal(calls.filter(c => c[0] === 'clipTake').length, n0 + 1, 'GO lại trên mẫu đang chiếu vẫn gửi (để lấy chữ mới nếu Thông tin lễ vừa đổi)');
  await mixerCmd({ type: 'take', clip: { id: 'tpl:vuquy-do-hy-khac:0a1b2c3d', name: 'x', kind: 'tpl' }, trans: { type: 'fade', ms: 800 } }); await wait(60);
  assert.equal(await cell(0).evaluate(e => e.classList.contains('live')), false, 'id mẫu chỉ giống phần đầu thì không tô nhầm');
  await mixerCmd({ type: 'preview', clip: { id: 'tpl:' + mine.id + ':ffffffff', name: 'Mẫu của Hoa', kind: 'tpl' } }); await wait(60);
  assert.equal(await cell(1).evaluate(e => e.classList.contains('prev')), true, 'ô tpl đang soi trước tô xanh');
  await mixerCmd({ type: 'toK', trans: { type: 'fade', ms: 800 } }); await wait(60);

  // 4) menu ⋯ của clip tpl: không Lặp/Tiếng, có Đổi mẫu…, Cut dùng được, focus vào Cut
  await cell(0).locator('.cmore').click(); await wait(100);
  if (process.env.SHOT) await page.screenshot({ path: process.env.SHOT + '-menu.png' });
  assert.deepEqual(await page.evaluate(() => [...document.querySelectorAll('#clipMenu > .mitem:not([hidden])')].map(b => b.querySelector('b').textContent)), ['Cut', 'Đổi mẫu…', 'Đổi tên', 'Xoá khỏi lưới']);
  assert.equal(await page.locator('#clipMCut').isDisabled(), false, 'Cut dùng được với mẫu'); assert.equal(await page.evaluate(() => document.activeElement.id), 'clipMCut');
  await page.locator('#clipMCut').click(); await wait(100);
  assert.deepEqual(last('clipTake')[1], [idVq, 'cut'], 'Cut gửi clipTake cut');
  // Đổi mẫu… -> hộp chọn đặt vào CHÍNH ô này (ô 0), thay mẫu
  await cell(0).locator('.cmore').click(); await wait(80); await page.locator('#clipMTpl').click(); await wait(150);
  assert.equal(await page.locator('#modal .dlg h2').textContent(), 'Đổi sang mẫu nào?');
  await page.locator('#modal .dlist button', { hasText: 'Chào mừng quý khách' }).first().click(); await wait(200);
  assert.deepEqual(last('clipSetTpl')[1], [tab, 0, 'chao-mung-quy-khach'], 'đổi mẫu thay đúng ô 0');
  assert.equal(await cell(0).locator('.cn').textContent(), templates.get('chao-mung-quy-khach').name);
  assert.equal(await page.locator('#clipGrid .ledcell.full').count(), 2, 'đổi mẫu không thêm ô');
  // clip ảnh/video: menu vẫn như cũ (Lặp/Tiếng có, Đổi mẫu… ẩn) — kiểm bằng clip local giả trong tab 2
  const fs = require('fs'), os = require('os'), dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cliptplui-')), A = path.join(dir, 'a.mp4'); fs.writeFileSync(A, 'x');
  clips.clipFill(tab2, 0, [A]); await push(); await wait(80);
  await page.locator('#clipTabs .cliptab').nth(1).click(); await wait(100);
  await cell(0).locator('.cmore').click(); await wait(100);
  assert.deepEqual(await page.evaluate(() => [...document.querySelectorAll('#clipMenu > .mitem:not([hidden])')].map(b => b.querySelector('b').textContent)), ['Cut', 'Lặp', 'Tiếng', 'Đổi tên', 'Xoá khỏi lưới'], 'clip video giữ menu cũ');
  await page.keyboard.press('Escape'); await wait(60);
  await page.locator('#clipTabs .cliptab').nth(0).click(); await wait(100);

  // 5) mẫu bị xoá -> Bị mất, báo rõ, không gửi clipTake
  templates.userRemove(mine.id); await push(); await wait(100);
  assert.equal(await cell(1).evaluate(e => e.classList.contains('miss')), true, 'mẫu đã xoá: ô Bị mất'); assert.equal(await cell(1).locator('.cm').textContent(), 'Bị mất');
  assert.ok((await cell(1).getAttribute('title')).includes('Mẫu đã bị xoá'), 'tooltip nói mẫu đã xoá');
  assert.ok((await cell(1).locator('.cface').getAttribute('aria-label')).includes('mẫu đã bị xoá'));
  const n1 = calls.filter(c => c[0] === 'clipTake').length;
  await cell(1).locator('.cgo').click(); await wait(100);
  assert.equal(calls.filter(c => c[0] === 'clipTake').length, n1, 'mẫu mất: không gửi'); assert.ok(/Mẫu của clip này đã bị xoá/.test(await toast()), await toast());
  // vẫn đổi mẫu khác được từ menu
  await cell(1).locator('.cmore').click(); await wait(80);
  assert.equal(await page.locator('#clipMCut').isDisabled(), true, 'mẫu mất: Cut tắt'); assert.equal(await page.evaluate(() => document.activeElement.id), 'clipMTpl', 'focus nhảy tới Đổi mẫu… (mục đầu dùng được)');
  await page.keyboard.press('Escape'); await wait(60);

  // 6) tab đầy -> báo, không mở hộp
  const t1 = clips.list().tabs[0]; for (let i = 0; i < 16; i++) if (!t1.slots[i]) clips.clipSet(tab, i, { type: 'tpl', tplId: 'vuquy-do-hy' }); await push(); await wait(100);
  await page.locator('#clipTplAdd').click(); await wait(120);
  assert.equal(await vis('#modal .dlg'), false, 'tab đầy: không mở hộp'); assert.ok(/đã đầy/.test(await toast()), await toast());

  assert.deepEqual(errors, [], 'không lỗi trang: ' + errors.join(' | '));
  await browser.close();
  console.log('16.10b giao diện: nút 💍 Mẫu, hộp chọn mẫu, đặt vào ô trống/đổi mẫu, GO/Cut, tô theo id mẫu, mẫu bị xoá → Bị mất, tab đầy: đạt');
})().catch(e => { console.error(e); process.exit(1); });
