'use strict';
// U10.5c-2 (giao diện) — clip camera trên LƯỚI CLIP (Chromium thật + camera giả --use-fake-device-for-media-stream + Clips THẬT làm bộ não giả):
// ô 📷 · thiết bị không còn trong enumerateDevices → «Mất camera» (viền đỏ, có lời giải thích, VẪN bấm GO được) · onCam của khung Preview báo mất/có lại ·
// menu ⋯ của clip camera: không Lặp/Tiếng, có «Đổi camera…» · hộp liệt kê camera (✓ đang dùng) · chọn camera khác = clipUpdate {deviceId,label} giữ tên · chọn lại cái đang dùng không gửi lệnh ·
// xoá clip thì cờ mất biến mất · không tràn màn hình · không lỗi JS.
const path = require('path'), assert = require('assert');
const { chromium } = require('playwright');
const { Clips } = require('../main/clips');
const { camClip } = require('../main/mixer');

(async () => {
  const m = {}; const store = { get: (k, d) => (m[k] === undefined ? d : m[k]), set: (k, v) => { m[k] = JSON.parse(JSON.stringify(v)); } };
  const clips = new Clips(store), tab = clips.list().tabs[0].id;
  const browser = await chromium.launch({ args: ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream'] }), errors = [];
  const page = await browser.newPage({ viewport: { width: 1920, height: 1080 } });
  page.on('pageerror', e => errors.push(String(e)));
  const calls = [];
  const push = () => page.evaluate(d => window.__emit('clips-list', d), clips.list()).catch(() => {});
  await page.exposeFunction('__main', async (mm, a) => {
    calls.push([mm, a]);
    switch (mm) {
      case 'clipsList': return clips.list();
      case 'getLedDrawer': return true;
      case 'fxList': return [];
      case 'clipTake': { const f = clips.find(a[0]); return f && !f.clip.missing ? { clip: { id: a[0] } } : null; }
      case 'clipUpdate': { const r = clips.clipUpdate(a[0], a[1], a[2]); if (r.clip) await push(); return r; }
      case 'clipClear': { const r = clips.clipClear(a[0], a[1]); await push(); return r; }
      default: return null;
    }
  });
  await page.addInitScript(() => {
    const handlers = {}; window.__emit = (ch, d) => (handlers[ch] || []).forEach(x => x(d));
    const own = ['clipsList', 'getLedDrawer', 'fxList', 'clipTake', 'clipUpdate', 'clipClear'];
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
  const overflow = () => page.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1 || document.documentElement.scrollHeight > innerHeight + 1);

  // thiết bị giả thật: xin quyền một lần (như cửa sổ Output/Thư viện làm) để deviceId không rỗng
  const real = await page.evaluate(async () => { const s = await navigator.mediaDevices.getUserMedia({ video: true }); s.getTracks().forEach(t => t.stop()); return (await navigator.mediaDevices.enumerateDevices()).filter(d => d.kind === 'videoinput').map(d => ({ deviceId: d.deviceId, label: d.label })); });
  assert.ok(real.length >= 1 && real[0].deviceId, 'camera giả có mặt');
  const DEV = real[0], GHOST = 'ghost-device-0001';
  clips.clipSet(tab, 0, { type: 'cam', deviceId: DEV.deviceId, label: DEV.label, name: 'Cam sân khấu' });
  clips.clipSet(tab, 1, { type: 'cam', deviceId: GHOST, label: 'Camera đã rút', name: 'Cam rút' });
  await push(); await wait(500);
  const idA = clips.list().tabs[0].slots[0].id, idB = clips.list().tabs[0].slots[1].id;

  // 1) ô camera: biểu tượng 📷, tên; thiết bị có thật = không mất; thiết bị không còn = «Mất camera»
  assert.equal(await cell(0).locator('.ci').textContent(), '📷'); assert.equal(await cell(0).locator('.cn').textContent(), 'Cam sân khấu');
  assert.equal(await cell(0).evaluate(e => e.classList.contains('camlost')), false, 'camera còn cắm: không báo mất'); assert.equal(await cell(0).locator('.cm').count(), 0);
  assert.equal(await cell(1).evaluate(e => e.classList.contains('camlost')), true, 'thiết bị không còn trong enumerateDevices: «Mất camera»');
  assert.equal(await cell(1).locator('.cm').textContent(), 'Mất camera');
  assert.equal(await cell(1).evaluate(e => e.classList.contains('miss')), false, 'không phải «Bị mất» (không gạch tên, GO vẫn bấm được)');
  assert.ok(/Mất camera/.test(await cell(1).getAttribute('title')) && /Đổi camera/.test(await cell(1).getAttribute('title')), 'có lời giải thích');
  assert.ok(/mất camera/.test(await cell(1).locator('.cface').getAttribute('aria-label')), 'đọc màn hình biết mất camera');
  assert.equal(await cell(1).locator('.cgo').isDisabled(), false, 'GO vẫn bấm được (cửa sổ vẽ thử lại khi cắm lại)');
  assert.equal(await overflow(), false, 'không tràn màn hình');

  // 2) GO ô mất camera vẫn gửi clipTake (không chặn như file mất)
  await cell(1).locator('.cgo').click(); await wait(150);
  assert.deepEqual(last('clipTake')[1], [idB, 'take'], 'GO ô «Mất camera» gửi clipTake');

  // 3) onCam của khung Preview: clip Bàn LED của camera B mở thật bằng thiết bị giả -> thiết bị không có = mất
  await page.evaluate(id => camSeen({ id }, false), camClip({ id: idB, name: 'x', deviceId: GHOST }).id); await wait(100);
  assert.equal(await cell(1).evaluate(e => e.classList.contains('camlost')), false, 'camSeen(false) gỡ cờ');
  await page.evaluate(c => window.__emit('mixer', { type: 'preview', clip: c }), camClip({ id: idB, name: 'Cam rút', deviceId: GHOST }));
  for (let i = 0; i < 30 && !(await cell(1).evaluate(e => e.classList.contains('camlost'))); i++) await wait(100);
  assert.equal(await cell(1).evaluate(e => e.classList.contains('camlost')), true, 'khung Preview không mở được camera -> onCam báo mất -> ô «Mất camera»');
  await page.evaluate(c => window.__emit('mixer', { type: 'preview', clip: c }), camClip({ id: idA, name: 'Cam sân khấu', deviceId: DEV.deviceId })); await wait(800);
  assert.equal(await cell(0).evaluate(e => e.classList.contains('camlost')), false, 'camera mở được: không báo mất');
  await page.evaluate(() => camSeen({ id: 'cam:khongco:1' }, true)); await page.evaluate(() => camSeen(null, true)); await page.evaluate(() => camSeen({ id: 5 }, true));
  assert.equal(await page.locator('#clipGrid .camlost').count(), 1, 'id lạ/hỏng không làm sai cờ ô nào');

  // 4) menu ⋯ của clip camera: không Lặp/Tiếng/Đổi mẫu/Đổi hiệu ứng; có Cut + Đổi camera…
  await cell(0).locator('.cmore').click(); await wait(80);
  assert.equal(await vis('#clipMLoop'), false, 'camera không có Lặp'); assert.equal(await vis('#clipMAudio'), false, 'camera không có Tiếng');
  assert.equal(await vis('#clipMTpl'), false); assert.equal(await vis('#clipMFx'), false); assert.equal(await vis('#clipMFxOpt'), false);
  assert.equal(await vis('#clipMCam'), true, 'có «Đổi camera…»'); assert.equal(await vis('#clipMCut'), true);
  assert.equal(await page.evaluate(() => document.activeElement.id), 'clipMCut', 'focus vào Cut (mục đầu)');

  // 5) «Đổi camera…» ở ô A: hộp liệt kê camera, ✓ camera đang dùng; chọn lại cái đang dùng = báo, không gửi lệnh
  const nUpd = () => calls.filter(c => c[0] === 'clipUpdate').length, n0 = nUpd();
  await page.locator('#clipMCam').click(); await wait(400);
  assert.equal(await vis('#modal .dlg'), true, 'hộp mở'); assert.equal(await vis('#clipMenu'), false, 'menu đóng');
  assert.equal(await page.locator('#modal .dlist button').count(), real.length, 'mỗi camera một nút');
  assert.ok((await page.locator('#modal .dlist button').first().textContent()).startsWith('✓ 📷'), 'camera đang dùng có dấu ✓');
  { const b = await page.locator('#modal .dlg').boundingBox(); assert.ok(b.y >= 0 && b.y + b.height <= 1080, 'hộp nằm trong màn hình'); }
  await page.locator('#modal .dlist button').first().click(); await wait(200);
  assert.ok(/đang dùng camera này rồi/.test(await toast()), await toast()); assert.equal(nUpd(), n0, 'không gửi clipUpdate khi chọn lại cái đang dùng');

  // 6) «Đổi camera…» ở ô B (đang mất): chọn camera thật -> clipUpdate {deviceId,label}, giữ id + tên, hết «Mất camera»
  await cell(1).locator('.cmore').click(); await wait(80); await page.locator('#clipMCam').click(); await wait(400);
  await page.locator('#modal .dlist button').first().click(); await wait(400);
  assert.deepEqual(last('clipUpdate')[1][0], tab); assert.equal(last('clipUpdate')[1][1], 1);
  assert.equal(last('clipUpdate')[1][2].deviceId, DEV.deviceId); assert.ok(typeof last('clipUpdate')[1][2].label === 'string' && last('clipUpdate')[1][2].label.length > 0, 'gửi nhãn thiết bị');
  assert.deepEqual(Object.keys(last('clipUpdate')[1][2]).sort(), ['deviceId', 'label'], 'chỉ gửi thiết bị + nhãn');
  const sB = clips.list().tabs[0].slots[1]; assert.equal(sB.id, idB, 'giữ id clip'); assert.equal(sB.name, 'Cam rút', 'giữ tên clip'); assert.equal(sB.deviceId, DEV.deviceId);
  assert.ok(/Đã đổi ô 2 sang camera/.test(await toast()), await toast());
  assert.equal(await cell(1).evaluate(e => e.classList.contains('camlost')), false, 'đổi sang camera thật: hết «Mất camera»'); assert.equal(await cell(1).locator('.cm').count(), 0);

  // 7) không có camera nào: báo rõ, không mở hộp
  await page.evaluate(() => { navigator.mediaDevices.getUserMedia = async () => { throw new Error('none'); }; navigator.mediaDevices.enumerateDevices = async () => []; });
  await cell(0).locator('.cmore').click(); await wait(80); await page.locator('#clipMCam').click(); await wait(300);
  assert.equal(await vis('#modal .dlg'), false, 'không camera: không mở hộp'); assert.ok(/Không thấy camera nào/.test(await toast()), await toast());

  // 8) xoá clip: cờ mất của ô đó không còn dính sang clip mới đặt vào cùng ô
  await page.evaluate(() => camSeen({ id: 'cam:' + clipsData.tabs[0].slots[0].id.replace(/[^A-Za-z0-9_-]/g, '').slice(0, 20) + ':1' }, true)); await wait(80);
  assert.equal(await cell(0).evaluate(e => e.classList.contains('camlost')), true);
  clips.clipClear(tab, 0); await push(); await wait(150);
  clips.clipSet(tab, 0, { type: 'cam', deviceId: DEV.deviceId, label: DEV.label, name: 'Cam mới' }); await push(); await wait(400);
  assert.equal(await cell(0).evaluate(e => e.classList.contains('camlost')), false, 'clip mới ở cùng ô không dính cờ cũ');
  assert.equal(await overflow(), false, 'không tràn màn hình'); assert.deepEqual(errors, [], 'không lỗi JS: ' + errors.join(' | '));
  await browser.close();
  console.log('U10.5c-2 lưới clip: ô 📷 · «Mất camera» (enumerateDevices + onCam của Preview, vẫn GO được) · menu ⋯ không Lặp/Tiếng · «Đổi camera…» (✓ đang dùng, giữ tên/id, không camera thì báo) · xoá clip gỡ cờ · không lỗi JS: đạt');
})().catch(e => { console.error(e); process.exit(1); });
