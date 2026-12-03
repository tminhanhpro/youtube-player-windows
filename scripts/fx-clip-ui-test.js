'use strict';
// GĐ19.4 (giao diện) — nền động LED FX trong lưới clip (Chromium thật + Clips THẬT làm bộ não giả):
// nút ✨ -> hộp chọn có hình xem trước CHẠY THẬT (tối đa 6) -> clipSetFx vào ô trống đầu; menu ⋯ (không Lặp/Tiếng, có Đổi hiệu ứng…);
// GO gửi clipTake; tô ô theo id mixer 'fx:<id clip>:<hash>'; hiệu ứng không còn -> Bị mất + báo, không gửi; tab đầy báo rõ; đóng hộp gỡ sạch canvas.
const path = require('path'), assert = require('assert');
const { chromium } = require('playwright');
const { Clips } = require('../main/clips');
const FX = require('../renderer/fx-gen');

(async () => {
  const m = {}; const store = { get: (k, d) => (m[k] === undefined ? d : m[k]), set: (k, v) => { m[k] = JSON.parse(JSON.stringify(v)); } };
  const clips = new Clips(store);
  const tab = clips.list().tabs[0].id;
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
      case 'fxList': return FX.list().map(x => ({ ...x, color: FX.get(x.id).color }));
      case 'clipSetFx': { const d = FX.get(typeof a[2] === 'string' ? a[2] : ''); if (!d) return { clip: null, reason: 'NO_FX' }; const r = clips.clipSet(a[0], a[1], { type: 'fx', fxId: d.id, name: d.name, params: a[3] }); if (r.reason === null) await push(); return r; }
      case 'clipTake': { const f = clips.find(a[0]); return f && !f.clip.missing ? { clip: { id: a[0] } } : null; }
      case 'clipUpdate': { const r = clips.clipUpdate(a[0], a[1], a[2]); if (r.clip) await push(); return r; }
      default: return null;
    }
  });
  await page.addInitScript(() => {
    const handlers = {}; window.__emit = (ch, d) => (handlers[ch] || []).forEach(x => x(d));
    const own = ['clipsList', 'getLedDrawer', 'fxList', 'clipSetFx', 'clipTake', 'clipUpdate'];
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
  const canvases = () => page.locator('#modal .fxth canvas').count();
  await wait(200);

  // 1) nút ✨ có mặt; hộp chọn: 8 hiệu ứng, 2 nhóm, hộp nằm trọn màn hình, focus vào danh sách
  assert.equal(await vis('#clipFxAdd'), true, 'nút nền động hiện trong lưới clip');
  await page.locator('#clipFxAdd').click(); await wait(300);
  assert.equal(await vis('#modal .dlg'), true, 'hộp chọn mở');
  assert.equal(await page.locator('#modal .dlist.fxpick button').count(), 8, 'mỗi hiệu ứng một nút');
  assert.deepEqual(await page.locator('#modal .dlist .tg').allTextContents(), ['NỀN', 'CƯỚI'], 'hai nhóm');
  { const b = await page.locator('#modal .dlg').boundingBox(); assert.ok(b.y >= 0 && b.y + b.height <= 1080, 'hộp nằm trong màn hình'); }
  assert.equal(await page.evaluate(() => document.activeElement.closest('.dlist') !== null), true, 'focus vào danh sách (↑/↓ chọn được)');
  // hình xem trước chạy thật, tối đa 6 cái cùng lúc
  const nc = await canvases(); assert.ok(nc >= 1 && nc <= 6, 'hình xem trước chạy thật, tối đa 6: ' + nc);
  const px = () => page.evaluate(() => { const c = document.querySelector('#modal .fxth canvas'); const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; let s = 0; for (let i = 0; i < d.length; i += 4) s += d[i] + d[i + 1] + d[i + 2]; return s; });
  const p1 = await px(); await wait(500); const p2 = await px(); assert.notEqual(p1, p2, 'hình xem trước ĐỔI theo thời gian (chạy thật)');

  // 2) chọn hiệu ứng -> vào ô trống đầu (ô 0); hộp đóng và gỡ sạch canvas
  await page.locator('#modal .dlist button[data-fx="wave"]').click(); await wait(250);
  assert.deepEqual(last('clipSetFx')[1], [tab, 0, 'wave'], 'gửi tab + ô trống đầu + id hiệu ứng (không gửi mã vẽ)');
  assert.equal(await vis('#modal .dlg'), false, 'hộp đóng sau khi chọn'); assert.equal(await page.locator('.fxth canvas').count(), 0, 'đóng hộp gỡ hết canvas xem trước');
  assert.equal(await cell(0).locator('.ci').textContent(), '✨'); assert.equal(await cell(0).locator('.cn').textContent(), 'Sóng màu');
  assert.ok(/Đã đặt nền động/.test(await toast()), await toast());
  const idWave = clips.list().tabs[0].slots[0].id;
  await page.locator('#clipFxAdd').click(); await wait(250);
  await page.locator('#modal .dlist button[data-fx="hearts"]').click(); await wait(250);
  assert.deepEqual(last('clipSetFx')[1], [tab, 1, 'hearts'], 'hiệu ứng sau vào ô trống kế tiếp');
  const nSet = calls.filter(c => c[0] === 'clipSetFx').length;
  await page.locator('#clipFxAdd').click(); await wait(200); await page.keyboard.press('Escape'); await wait(100);
  assert.equal(await vis('#modal .dlg'), false); assert.equal(calls.filter(c => c[0] === 'clipSetFx').length, nSet, 'Escape: không đặt gì'); assert.equal(await page.locator('.fxth canvas').count(), 0, 'Escape cũng gỡ canvas');
  assert.equal(await overflow(), false, '1920×1080 không tràn');

  if (process.env.SHOT) await page.screenshot({ path: process.env.SHOT + '-grid.png' });
  // 3) GO gửi clipTake; tô ô theo id mixer fx:<id clip>:<hash>
  await cell(0).locator('.cgo').click(); await wait(100);
  assert.deepEqual(last('clipTake')[1], [idWave, 'take']);
  await mixerCmd({ type: 'take', clip: { id: 'fx:' + idWave + ':0a1b2c3d', name: 'Sóng màu', kind: 'fx' }, trans: { type: 'fade', ms: 800 } }); await wait(60);
  assert.equal(await cell(0).evaluate(e => e.classList.contains('live')), true, 'ô fx đang chiếu tô đỏ'); assert.equal(await cell(1).evaluate(e => e.classList.contains('live')), false, 'ô khác không bị tô');
  await mixerCmd({ type: 'take', clip: { id: 'fx:' + idWave + 'x:0a1b2c3d', name: 'x', kind: 'fx' }, trans: { type: 'fade', ms: 800 } }); await wait(60);
  assert.equal(await cell(0).evaluate(e => e.classList.contains('live')), false, 'id chỉ giống phần đầu thì không tô nhầm');
  await mixerCmd({ type: 'preview', clip: { id: 'fx:' + clips.list().tabs[0].slots[1].id + ':ffffffff', name: 'Trái tim bay', kind: 'fx' } }); await wait(60);
  assert.equal(await cell(1).evaluate(e => e.classList.contains('prev')), true, 'ô fx đang soi trước tô xanh');
  await mixerCmd({ type: 'toK', trans: { type: 'fade', ms: 800 } }); await wait(60);

  // 4) menu ⋯: không Lặp/Tiếng, có Đổi hiệu ứng…, Cut dùng được; Đổi hiệu ứng… thay đúng ô
  await cell(0).locator('.cmore').click(); await wait(100);
  assert.deepEqual(await page.evaluate(() => [...document.querySelectorAll('#clipMenu > .mitem:not([hidden])')].map(b => b.querySelector('b').textContent)), ['Cut', 'Đổi hiệu ứng…', '⚙ Tuỳ chọn…', 'Đổi tên', 'Xoá khỏi lưới']);
  assert.equal(await page.locator('#clipMCut').isDisabled(), false, 'Cut dùng được'); assert.equal(await page.evaluate(() => document.activeElement.id), 'clipMCut');
  await page.locator('#clipMCut').click(); await wait(100); assert.deepEqual(last('clipTake')[1], [idWave, 'cut']);
  await cell(0).locator('.cmore').click(); await wait(80); await page.locator('#clipMFx').click(); await wait(250);
  assert.equal(await page.locator('#modal .dlg h2').textContent(), 'Đổi sang nền động nào?');
  await page.locator('#modal .dlist button[data-fx="aurora"]').click(); await wait(250);
  assert.deepEqual(last('clipSetFx')[1], [tab, 0, 'aurora'], 'đổi hiệu ứng thay đúng ô 0'); assert.equal(await cell(0).locator('.cn').textContent(), 'Aurora');
  assert.equal(await page.locator('#clipGrid .ledcell.full').count(), 2, 'đổi hiệu ứng không thêm ô');

  // 5) hiệu ứng không còn -> Bị mất, báo rõ, không gửi clipTake; vẫn đổi được từ menu
  clips.clipSet(tab, 2, { type: 'fx', fxId: 'da_xoa' }); await push(); await wait(100);
  assert.equal(await cell(2).evaluate(e => e.classList.contains('miss')), true, 'ô Bị mất'); assert.equal(await cell(2).locator('.cm').textContent(), 'Bị mất');
  const n1 = calls.filter(c => c[0] === 'clipTake').length;
  await cell(2).locator('.cgo').click(); await wait(100);
  assert.equal(calls.filter(c => c[0] === 'clipTake').length, n1, 'hiệu ứng mất: không gửi'); assert.ok(/Hiệu ứng này không còn trong app/.test(await toast()), await toast());
  await cell(2).locator('.cmore').click(); await wait(80);
  assert.equal(await page.locator('#clipMCut').isDisabled(), true, 'Cut tắt'); assert.equal(await page.evaluate(() => document.activeElement.id), 'clipMFx', 'focus nhảy tới Đổi hiệu ứng…');
  await page.keyboard.press('Escape'); await wait(60);

  // 6) tab đầy -> báo, không mở hộp
  for (let i = 0; i < 12; i++) if (!clips.list().tabs[0].slots[i]) clips.clipSet(tab, i, { type: 'fx', fxId: 'grid' }); await push(); await wait(100);
  await page.locator('#clipFxAdd').click(); await wait(150);
  assert.equal(await vis('#modal .dlg'), false, 'tab đầy: không mở hộp'); assert.ok(/đã đầy/.test(await toast()), await toast());

  assert.deepEqual(errors, [], 'không lỗi trang: ' + errors.join(' | '));
  await browser.close();
  console.log('19.4 giao diện: nút ✨, hộp chọn có hình xem trước chạy thật (≤ 6, gỡ sạch khi đóng), đặt vào ô trống/đổi hiệu ứng, GO/Cut, tô theo id mixer, hiệu ứng mất → Bị mất, tab đầy: đạt');
})().catch(e => { console.error(e); process.exit(1); });
