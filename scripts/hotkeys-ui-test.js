'use strict';
// U17.2 (Chromium thật + main/clips.js và main/hotkeys.js THẬT làm bộ não giả) — phím tắt tuỳ chỉnh ở cửa sổ chủ:
// danh sách rỗng = app y như cũ (kể cả KARAOKE, R15) · FULL: Cut/Fade/Long View/clip lưới số N/Tự chạy chạy ĐÚNG lệnh có sẵn · SMIX: ô/cột/ẩn lớp/Master qua kênh kmix*
// · bỏ qua khi đang gõ chữ hoặc có hộp thoại · giữ phím không bắn lặp (trừ Master) · đổi danh sách báo qua 'hotkeys-conf' có hiệu lực ngay · phím cố định (Alt+1…) vẫn như cũ.
const path = require('path'), fs = require('fs'), os = require('os'), assert = require('assert');
const { chromium } = require('playwright');
const { Clips } = require('../main/clips');
const H = require('../main/hotkeys');

(async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'hkui-'));
  const mkf = n => { const p = path.join(dir, n); fs.writeFileSync(p, 'x'); return p; };
  const m = {}; const clips = new Clips({ get: (k, d) => (m[k] === undefined ? d : m[k]), set: (k, v) => { m[k] = JSON.parse(JSON.stringify(v)); } });
  const tab = clips.list().tabs[0].id;
  clips.clipFill(tab, 0, [mkf('a.mp4')]); const idA = clips.list().tabs[0].slots[0].id;
  clips.clipFill(tab, 2, [mkf('c.mp4')]); const idC = clips.list().tabs[0].slots[2].id;

  const browser = await chromium.launch(), errors = [];
  async function open(mode) {
    const page = await browser.newPage({ viewport: { width: 1920, height: 1080 } });
    page.on('pageerror', e => errors.push(String(e))); page.on('dialog', d => { errors.push('dialog: ' + d.message()); d.dismiss(); });
    const calls = []; let list = [], master = 0.6, hidden = false;
    const kview = () => ({ layers: [{ id: 'L1', name: 'Lớp 1', hidden }, { id: 'L2', name: 'Lớp 2', hidden: false }], running: [{ layerId: 'L2', index: 1, clipId: 'c', col: 0 }], transport: {}, master });
    const emit = (c, d) => page.evaluate(([cc, x]) => window.__emit(cc, x), [c, d]);
    await page.exposeFunction('__main', async (mm, a) => {
      calls.push([mm, a]);
      switch (mm) {
        case 'initial': return { cats: [], favs: [], search: { version: 1, query: '', source: 'tv', results: [], hasMore: false, page: 0, loading: false, error: null } };
        case 'getMode': return mode;
        case 'getLedDrawer': return true;
        case 'clipsList': return clips.list();
        case 'clipTake': return { clip: { id: a[0] } };
        case 'hotkeysGet': return H.view(list);
        case 'kmixGet': return kview();
        case 'kmixRunCell': case 'kmixRunCol': return { reason: null };
        case 'kmixLayerSet': hidden = a[1].hidden; return { reason: null, layer: {} };
        case 'kmixMasterSet': master = a[0]; return { reason: null, master };
        case 'kmixTransportSet': return { reason: null };
        case 'autoRunNext': case 'autoRunStop': return { ok: true };
        case 'bannerInit': return { list: [], cur: null, colors: ['#ffffff'] };
        case 'sfxList': case 'dlIds': return [];
        default: return null;
      }
    });
    await page.addInitScript(() => {
      const hd = {}; window.__emit = (c, d) => (hd[c] || []).forEach(f => f(d));
      window.ytp = { on: (c, cb) => { (hd[c] = hd[c] || []).push(cb); return () => {}; }, send() {}, pathFor: () => '', call: (n, a) => window.__main(n, a || []) };
    });
    await page.goto('file://' + path.join(__dirname, '..', 'renderer', 'dashboard.html')); await page.waitForTimeout(500);
    // đếm số lần bấm vào các nút mà lệnh trong sổ lệnh sẽ bấm (không phụ thuộc việc nút làm gì tiếp theo)
    await page.evaluate(() => { window.__clicks = {}; for (const id of ['ledCut', 'ledFade', 'ledQuick', 'ledFtb', 'scrOff', 'scrStandby']) { const b = document.getElementById(id); if (!b) continue; b.disabled = false; b.addEventListener('click', () => { window.__clicks[id] = (window.__clicks[id] || 0) + 1; }, true); } });
    const set = async l => { list = l; await emit('hotkeys-conf', H.view(l)); await page.waitForTimeout(60); };
    return { page, calls, set, clicks: () => page.evaluate(() => Object.assign({}, window.__clicks)), count: mm => calls.filter(c => c[0] === mm).length, last: mm => calls.filter(c => c[0] === mm).pop(), master: () => master };
  }
  const wait = (p, ms) => p.waitForTimeout(ms);

  // ================= FULL
  const F = await open('FULL'), p = F.page, toast = () => p.locator('#toast').textContent();
  assert.equal(await p.evaluate(() => document.body.classList.contains('m-full')), true, 'đang ở FULL');
  assert.equal(await F.count('hotkeysGet'), 1, 'lúc mở hỏi main danh sách phím tắt đúng một lần');
  // 1) danh sách rỗng: các phím tự do không làm gì
  for (const k of ['F9', 'Control+Alt+Digit1', 'Control+Shift+KeyL']) { await p.keyboard.press(k); await wait(p, 60); }
  assert.deepEqual(await F.clicks(), {}); assert.equal(F.count('clipTake'), 0); assert.equal(await p.evaluate(() => document.getElementById('lvPop').hidden), true, 'chưa gán: không mở Long View');
  // 2) gán phím cho các hành động của FULL
  await F.set([{ action: 'cut', accel: 'F9' }, { action: 'fade', accel: 'Ctrl+F9' }, { action: 'clip-play', arg: { n: 1 }, accel: 'Ctrl+Alt+1' }, { action: 'clip-play', arg: { n: 9 }, accel: 'Ctrl+Alt+9' },
    { action: 'longview', accel: 'Ctrl+Shift+L' }, { action: 'auto-next', accel: 'F7' }, { action: 'auto-stop', accel: 'F8' }, { action: 'blackout', accel: 'F10' }, { action: 'standby', accel: 'F11' },
    { action: 'smix-col', arg: { col: 2 }, accel: 'F6' }, { action: 'cut', accel: 'M' }]);   // dòng cuối trùng phím cố định M: không có hiệu lực
  assert.equal(await p.evaluate(() => window.__hotkeys.active.length), 10, 'mục trùng phím cố định bị loại khỏi phần có hiệu lực');
  await p.keyboard.press('F9'); await wait(p, 80); assert.equal((await F.clicks()).ledCut, 1, 'F9 = bấm đúng nút CUT');
  await p.keyboard.press('Control+F9'); await wait(p, 80); assert.equal((await F.clicks()).ledFade, 1, 'Ctrl+F9 = FADE');
  await p.keyboard.press('F10'); await wait(p, 80); assert.equal((await F.clicks()).scrOff, 1, 'F10 = Blackout (không hỏi xác nhận)');
  await p.keyboard.press('F11'); await wait(p, 80); assert.equal((await F.clicks()).scrStandby, 1, 'F11 = Màn chờ');
  await p.keyboard.press('Control+Alt+Digit1'); await wait(p, 100); assert.deepEqual(F.last('clipTake'), ['clipTake', [idA, 'preview']], 'Ctrl+Alt+1 = ô 1 (như Alt+1, theo lựa chọn của ô)');
  const takes = F.count('clipTake');
  await p.keyboard.press('Control+Alt+Digit9'); await wait(p, 100); assert.equal(F.count('clipTake'), takes, 'ô 9 trống: không phát'); assert.match(await toast(), /Ô 9 còn trống/);
  await p.keyboard.press('Alt+Digit3'); await wait(p, 100); assert.deepEqual(F.last('clipTake'), ['clipTake', [idC, 'preview']], 'phím cố định Alt+3 vẫn như cũ khi đã có phím tuỳ chỉnh');
  await p.keyboard.press('Control+Shift+KeyL'); await wait(p, 80); assert.equal(await p.evaluate(() => document.getElementById('lvPop').hidden), false, 'mở Long View'); await p.keyboard.press('Control+Shift+KeyL'); await wait(p, 80); assert.equal(await p.evaluate(() => document.getElementById('lvPop').hidden), true, 'bấm lại thì đóng');
  await p.keyboard.press('F7'); await wait(p, 80); assert.equal(F.count('autoRunNext'), 1); await p.keyboard.press('F8'); await wait(p, 80); assert.equal(F.count('autoRunStop'), 1);
  await p.keyboard.press('F6'); await wait(p, 80); assert.equal(F.count('kmixRunCol'), 0, 'hành động của SMIX không chạy ở FULL');
  await p.keyboard.press('KeyM'); await wait(p, 80); assert.equal((await F.clicks()).ledCut, 1, 'M vẫn là phím cố định (MC), không thành Cut');
  // 3) giữ phím: không bắn lặp
  await p.keyboard.down('F9'); await p.keyboard.down('F9'); await p.keyboard.down('F9'); await p.keyboard.up('F9'); await wait(p, 100);
  assert.equal((await F.clicks()).ledCut, 2, 'giữ F9 chỉ chạy một lần (thêm 1 so với trước)');
  // 4) đang gõ vào ô tìm kiếm: bỏ qua
  await p.locator('#q').focus(); await p.keyboard.press('F9'); await wait(p, 80); assert.equal((await F.clicks()).ledCut, 2, 'đang gõ trong ô tìm: không chạy'); await p.locator('#q').blur();
  // 5) có hộp thoại (bảng tìm lệnh Ctrl+Shift+P): bỏ qua, đóng rồi chạy lại được
  await p.keyboard.press('Control+Shift+KeyP'); await wait(p, 150); await p.locator('body').press('F9'); await wait(p, 80); assert.equal((await F.clicks()).ledCut, 2, 'đang mở hộp thoại: không chạy');
  await p.keyboard.press('Escape'); await wait(p, 150); await p.keyboard.press('F9'); await wait(p, 80); assert.equal((await F.clicks()).ledCut, 3, 'đóng hộp thoại rồi chạy lại được');
  // 6) đổi danh sách qua kênh 'hotkeys-conf' có hiệu lực ngay; xoá hết thì hết
  await F.set([{ action: 'fade', accel: 'F9' }]); await p.keyboard.press('F9'); await wait(p, 80); const c2 = await F.clicks(); assert.equal(c2.ledCut, 3, 'F9 không còn là Cut'); assert.equal(c2.ledFade, 2, 'F9 giờ là Fade');
  await F.set([]); await p.keyboard.press('F9'); await wait(p, 80); assert.equal((await F.clicks()).ledFade, 2, 'xoá hết: F9 không làm gì');

  // 7) U17.3b — phím TOÀN CỤC: main gửi 'hotkeys-fire' {accel}; cửa sổ chủ tra theo chế độ hiện tại và chạy ĐÚNG lệnh như phím thường; phím lạ / hộp thoại: bỏ qua
  const fire = (pg, a) => pg.evaluate(x => window.__emit('hotkeys-fire', x), a);
  await F.set([{ action: 'cut', accel: 'Ctrl+Alt+X' }, { action: 'smix-col', arg: { col: 1 }, accel: 'Ctrl+Alt+X' }, { action: 'blackout', accel: 'F10' }]);
  const b0 = await F.clicks(), col0 = F.count('kmixRunCol');
  await fire(p, { accel: 'Ctrl+Alt+X' }); await wait(p, 100);
  assert.equal((await F.clicks()).ledCut, (b0.ledCut || 0) + 1, 'phím toàn cục Ctrl+Alt+X ở FULL = Cut'); assert.equal(F.count('kmixRunCol'), col0, 'cùng phím nhưng hành động của SMIX không chạy ở FULL');
  await fire(p, { accel: 'F10' }); await wait(p, 100); assert.equal((await F.clicks()).scrOff, (b0.scrOff || 0) + 1, 'F10 toàn cục = Blackout');
  const b1 = await F.clicks();
  for (const bad of [{ accel: 'F5' }, { accel: '' }, { accel: 5 }, {}, null, undefined, 'F10']) { await fire(p, bad); await wait(p, 30); }
  assert.deepEqual(await F.clicks(), b1, 'phím chưa gán / dữ liệu lạ: không làm gì');
  await p.keyboard.press('Control+Shift+KeyP'); await wait(p, 150); await fire(p, { accel: 'F10' }); await wait(p, 80); assert.deepEqual(await F.clicks(), b1, 'đang mở hộp thoại: phím toàn cục bị bỏ qua');
  await p.keyboard.press('Escape'); await wait(p, 150); await fire(p, { accel: 'F10' }); await wait(p, 80); assert.equal((await F.clicks()).scrOff, b1.scrOff + 1, 'đóng hộp thoại rồi chạy lại được');
  await F.set([]); await fire(p, { accel: 'F10' }); await wait(p, 80); assert.equal((await F.clicks()).scrOff, b1.scrOff + 1, 'xoá hết phím: phím toàn cục cũng không chạy');

  // ================= SMIX
  const S = await open('SMIX'), q = S.page;
  assert.equal(await q.evaluate(() => document.body.classList.contains('m-kmix')), true, 'đang ở SMIX');
  await S.set([{ action: 'smix-cell', arg: { layer: 2, col: 3 }, accel: 'Ctrl+Shift+F2' }, { action: 'smix-col', arg: { col: 4 }, accel: 'F6' }, { action: 'layer-hide', arg: { layer: 1 }, accel: 'F7' },
    { action: 'layer-play', arg: { layer: 2 }, accel: 'F8' }, { action: 'master-up', arg: { step: 10 }, accel: 'Ctrl+Up' }, { action: 'master-down', arg: { step: 10 }, accel: 'Ctrl+Down' },
    { action: 'cut', accel: 'F9' }, { action: 'blackout', accel: 'F10' }]);
  await q.keyboard.press('Control+Shift+F2'); await wait(q, 100); assert.deepEqual(S.last('kmixRunCell'), ['kmixRunCell', [1, 2]], 'lớp 2, cột 3 -> (1, 2)');
  await q.keyboard.press('F6'); await wait(q, 100); assert.deepEqual(S.last('kmixRunCol'), ['kmixRunCol', [3]]);
  await q.keyboard.press('F7'); await wait(q, 100); assert.deepEqual(S.last('kmixLayerSet'), ['kmixLayerSet', ['L1', { hidden: true }]]);
  await q.keyboard.press('F7'); await wait(q, 100); assert.deepEqual(S.last('kmixLayerSet'), ['kmixLayerSet', ['L1', { hidden: false }]], 'bấm lại thì hiện lại');
  await q.keyboard.press('F8'); await wait(q, 100); assert.deepEqual(S.last('kmixTransportSet'), ['kmixTransportSet', ['L2', { paused: true }]]);
  await q.keyboard.press('Control+ArrowUp'); await wait(q, 120); assert.equal(S.master(), 0.7, 'Master +10%');
  await q.keyboard.press('Control+ArrowDown'); await wait(q, 120); await q.keyboard.press('Control+ArrowDown'); await wait(q, 120); assert.equal(S.master(), 0.5, 'Master −10% hai lần');
  await q.keyboard.down('Control'); for (let i = 0; i < 3; i++) { await q.keyboard.down('ArrowUp'); await wait(q, 120); } await q.keyboard.up('ArrowUp'); await q.keyboard.up('Control'); await wait(q, 100);
  assert.ok(S.master() >= 0.7 && S.master() <= 0.8, 'giữ Ctrl+↑ thì Master tăng từng nấc (lặp): ' + S.master());
  await q.keyboard.press('F9'); await wait(q, 80); assert.deepEqual(await S.clicks(), {}, 'Cut chỉ ở FULL: SMIX không chạy');
  await q.keyboard.press('F10'); await wait(q, 80); assert.equal((await S.clicks()).scrOff, 1, 'Blackout dùng được ở SMIX');
  await S.set([{ action: 'cut', accel: 'Ctrl+Alt+X' }, { action: 'smix-col', arg: { col: 1 }, accel: 'Ctrl+Alt+X' }]);   // 17.3b: cùng tổ hợp, khác chế độ -> ở SMIX chạy hành động của SMIX
  const c0 = S.count('kmixRunCol'); await fire(q, { accel: 'Ctrl+Alt+X' }); await wait(q, 100);
  assert.equal(S.count('kmixRunCol'), c0 + 1, 'phím toàn cục ở SMIX = chạy cột'); assert.deepEqual(S.last('kmixRunCol'), ['kmixRunCol', [0]]); assert.deepEqual(await S.clicks(), { scrOff: 1 }, 'không bấm Cut ở SMIX');

  // ================= KARAOKE: R15
  const K = await open('KARAOKE'), r = K.page;
  assert.equal(await r.evaluate(() => document.body.classList.contains('m-karaoke')), true, 'đang ở KARAOKE');
  await K.set([]); for (const k of ['F9', 'F10', 'Control+Alt+Digit1', 'F6']) { await r.keyboard.press(k); await wait(r, 60); }
  assert.deepEqual(await K.clicks(), {}, 'danh sách rỗng: KARAOKE y như cũ');
  await K.set([{ action: 'cut', accel: 'F9' }, { action: 'clip-play', arg: { n: 1 }, accel: 'Ctrl+Alt+1' }, { action: 'smix-col', arg: { col: 1 }, accel: 'F6' }, { action: 'blackout', accel: 'F10' }]);
  for (const k of ['F9', 'Control+Alt+Digit1', 'F6']) { await r.keyboard.press(k); await wait(r, 60); }
  assert.deepEqual(await K.clicks(), {}, 'KARAOKE: Cut / clip lưới / SMIX không có'); assert.equal(K.count('clipTake') + K.count('kmixRunCol'), 0);
  await r.keyboard.press('F10'); await wait(r, 80); assert.equal((await K.clicks()).scrOff, 1, 'chỉ Blackout/Màn chờ/Long View dùng được ở KARAOKE (người dùng tự gán)');

  assert.deepEqual(errors, [], 'không lỗi trang / hộp thoại lạ: ' + errors.join(' | '));
  await browser.close();
  console.log('hotkeys-ui-test: OK (FULL: Cut/Fade/Blackout/Màn chờ/clip lưới/Long View/Tự chạy · SMIX: ô/cột/ẩn lớp/phát lớp/Master · bỏ qua khi gõ chữ/hộp thoại/giữ phím · đổi danh sách có hiệu lực ngay · phím toàn cục (hotkeys-fire) · KARAOKE y như cũ)');
})().catch(e => { console.error(e); process.exit(1); });
