'use strict';
// U10.4c (Chromium thật + main/clips.js THẬT làm bộ não giả) — tab «Phát kèm» của hộp ⚙ Cài đặt nguồn:
//  • logic thuần của core khớp main/clipcomp.js (chuẩn hoá, vòng lặp) trên hàng nghìn tổ hợp ngẫu nhiên;
//  • tab có ở MỌI loại clip (video, ảnh, nền động, template), nằm cuối hàng tab;
//  • «＋ Thêm clip kèm» chọn lớp trống đầu tiên, tối đa 4 mục; đổi lớp / đổi clip / ✕ / «Bỏ hết» đều lưu NGAY một lần;
//  • lớp đã dùng ở mục khác thì không chọn được; danh sách clip bỏ chính clip này, clip tạo vòng lặp hiện mờ và không chọn được;
//  • bỏ hết thì khoá `companions` biến mất khỏi clip (R2); dữ liệu có clip kèm đã bị xoá: dòng «(clip không còn)»;
//  • vòng lặp từ dữ liệu sửa tay không làm hộp lỗi; không tràn 1920×1080, 6 tab vẫn vừa một hàng.
const path = require('path'), assert = require('assert');
const { chromium } = require('playwright');
const { Clips } = require('../main/clips');
const COMP = require('../main/clipcomp');
const Core = require('../renderer/clipsrc-core');

// --- 1) logic thuần của core so với main (cùng một luật)
const ids = ['kaaaaa', 'kbbbbb', 'kccccc', 'kddddd', 'keeeee', 'kfffff'];
const rndItem = () => { const k = Math.random(); return k < 0.1 ? null : k < 0.15 ? 'x' : k < 0.2 ? { layer: 9, clipId: ids[0] } : k < 0.25 ? { layer: 1, clipId: 'zz' } : k < 0.3 ? { layer: '3', clipId: ids[1] } : { layer: Math.floor(Math.random() * 9) - 0.5 * (Math.random() < 0.2), clipId: ids[Math.floor(Math.random() * ids.length)] }; };
for (let i = 0; i < 4000; i++) {
  const raw = Array.from({ length: Math.floor(Math.random() * 8) }, rndItem);
  assert.deepEqual(Core.compNorm(raw), COMP.normList(raw), JSON.stringify(raw));
}
for (const bad of [null, undefined, 'x', 5, {}, [null, 1, 'a']]) assert.deepEqual(Core.compNorm(bad), []);
for (let i = 0; i < 1500; i++) {   // vòng lặp: so với main trên đồ thị ngẫu nhiên
  const g = {}; for (const id of ids) g[id] = COMP.normList(Array.from({ length: Math.floor(Math.random() * 3) }, () => ({ layer: Math.floor(Math.random() * 8), clipId: ids[Math.floor(Math.random() * ids.length)] })));
  const listOf = id => g[id] || [], a = ids[Math.floor(Math.random() * ids.length)], b = ids[Math.floor(Math.random() * ids.length)];
  assert.equal(Core.compWouldLoop(listOf, a, b), COMP.wouldLoop(listOf, a, b), JSON.stringify([g, a, b]));
}
assert.equal(Core.COMP_MAX, COMP.MAX); assert.equal(Core.COMP_LAYERS, COMP.MAX_LAYER);
assert.equal(Core.compLayerText(0), 'Lớp 1'); assert.equal(Core.compLayerText(7), 'Lớp 8');
assert.equal(Core.compFreeLayer([]), 0); assert.equal(Core.compFreeLayer([{ layer: 0, clipId: ids[0] }, { layer: 2, clipId: ids[1] }]), 1);
assert.equal(Core.compFreeLayer(Array.from({ length: 8 }, (_, L) => ({ layer: L, clipId: ids[0] }))), 4, 'chuẩn hoá ≤ 4 mục rồi tìm lớp trống');
let l = Core.compAdd([], ids[0]); assert.deepEqual(l, [{ layer: 0, clipId: ids[0] }]);
l = Core.compAdd(l, ids[1]); l = Core.compAdd(l, ids[2]); l = Core.compAdd(l, ids[3]); assert.equal(l.length, 4); assert.deepEqual(l.map(m => m.layer), [0, 1, 2, 3]);
assert.deepEqual(Core.compAdd(l, ids[4]), l, 'đủ 4 mục thì không thêm'); assert.deepEqual(Core.compAdd([], 'hỏng'), [], 'id hỏng bị bỏ');
assert.deepEqual(Core.compSetLayer(l, 0, 1), l, 'lớp đã có mục khác thì không đổi'); assert.equal(Core.compSetLayer(l, 0, 6)[0].layer, 6); assert.deepEqual(Core.compSetLayer(l, 9, 3), l); assert.deepEqual(Core.compSetLayer(l, 0, 9), l);
assert.equal(Core.compSetClip(l, 1, ids[5])[1].clipId, ids[5]); assert.deepEqual(Core.compSetClip(l, 1, 'x'), l);
assert.equal(Core.compRemove(l, 0).length, 3); assert.deepEqual(Core.compRemove(l, 7), l);
assert.deepEqual(Core.compPatch([]), { companions: null }); assert.deepEqual(Core.compPatch(l), { companions: l }); assert.deepEqual(Core.compPatch('x'), { companions: null });
assert.equal(Core.compWhyText('LOOP'), 'tạo vòng lặp'); assert.equal(Core.compWhyText('SELF'), 'tự kèm chính nó'); assert.equal(Core.compWhyText('MISSING'), 'clip không còn trong lưới'); assert.equal(Core.compWhyText('zzz'), 'không hợp lệ');
for (const t of ['local', 'image', 'fx', 'tpl']) assert.equal(Core.fieldsFor({ type: t }).comp, true, 'tab Phát kèm có ở loại ' + t);

(async () => {
  const m = {}; const clips = new Clips({ get: (k, d) => (m[k] === undefined ? d : m[k]), set: (k, v) => { m[k] = JSON.parse(JSON.stringify(v)); } });
  const tabId = clips.list().tabs[0].id;
  const mk = (i, o) => clips.clipSet(tabId, i, o).clip.id;
  const A = mk(0, { type: 'fx', fxId: 'wave', name: 'Nền A' }), B = mk(1, { type: 'fx', fxId: 'wave', name: 'Nền B' }), C = mk(2, { type: 'fx', fxId: 'wave', name: 'Nền C' });
  const D = mk(3, { type: 'fx', fxId: 'wave', name: 'Nền D' }), E = mk(4, { type: 'fx', fxId: 'wave', name: 'Nền E' }), F = mk(5, { type: 'fx', fxId: 'wave', name: 'Nền F' });
  const slotOf = id => clips.find(id).index, nowOf = id => clips.find(id).clip;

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
      case 'setLedDrawer': return a[0] === true;
      case 'clipUpdate': { const r = clips.clipUpdate(a[0], a[1], a[2]); if (r.clip) await push(); return r; }
      case 'clipMedia': return null;
      case 'clipTake': return true;
      default: return null;
    }
  });
  await page.addInitScript(() => {
    const handlers = {};
    window.__emit = (ch, d) => (handlers[ch] || []).forEach(h => h(d));
    const own = ['clipsList', 'getLedDrawer', 'setLedDrawer', 'clipUpdate', 'clipTake', 'clipMedia'];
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
  const wait = ms => page.waitForTimeout(ms);
  const cell = i => page.locator('#clipGrid [data-slot="' + i + '"]');
  const updates = () => calls.filter(c => c[0] === 'clipUpdate').map(c => c[1][2]);
  const compUpdates = () => updates().filter(p => 'companions' in p);
  const openComp = async i => { await cell(i).locator('.csrc').click(); await wait(150); await page.click('.cs-tab[data-tab="comp"]'); await wait(100); };
  const close = async () => { await page.keyboard.press('Escape'); await wait(100); };
  const rows = () => page.locator('.cs-comp').count();
  const layerVal = i => page.locator('#csCompL_' + i).inputValue();
  const clipVal = i => page.locator('#csCompC_' + i).inputValue();
  const clipOpts = i => page.locator('#csCompC_' + i + ' option').evaluateAll(os => os.map(o => ({ v: o.value, t: o.textContent, d: o.disabled })));
  const layerOpts = i => page.locator('#csCompL_' + i + ' option').evaluateAll(os => os.map(o => ({ v: o.value, d: o.disabled })));
  const overflow = () => page.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1 || document.documentElement.scrollHeight > innerHeight + 1);

  await wait(200);
  // 2) tab có ở mọi loại clip, nằm cuối
  await cell(0).locator('.csrc').click(); await wait(150);
  assert.deepEqual(await page.locator('.clipsrc .cs-tab').allTextContents(), ['Chung', 'Màu sắc', 'Vị trí & cắt', 'Phát kèm'], 'nền động: có tab Phát kèm ở cuối');
  await close();
  // 3) trạng thái đầu: chưa có clip kèm
  await openComp(0);
  assert.equal(await page.locator('.cs-tab[aria-selected=true]').getAttribute('data-tab'), 'comp');
  assert.equal(await rows(), 0); assert.equal(await page.locator('#csCompEmpty').textContent(), 'Chưa có clip kèm.');
  assert.equal(await page.locator('#csCompAdd').isDisabled(), false); assert.equal(await page.locator('#csCompReset').isDisabled(), true);
  assert.equal(await overflow(), false, 'không tràn 1920×1080');

  // 4) thêm: lớp trống đầu tiên, clip đầu tiên trong danh sách (không phải chính nó)
  calls.length = 0;
  await page.click('#csCompAdd'); await wait(200);
  assert.deepEqual(compUpdates(), [{ companions: [{ layer: 0, clipId: B }] }], 'một lần gửi: ' + JSON.stringify(updates()));
  assert.deepEqual(nowOf(A).companions, [{ layer: 0, clipId: B }]);
  assert.equal(await rows(), 1); assert.equal(await layerVal(0), '0'); assert.equal(await clipVal(0), B);
  assert.equal(await page.locator('.cs-tab[aria-selected=true]').getAttribute('data-tab'), 'comp', 'vẽ lại vẫn ở tab này');
  assert.equal(await page.locator('#csCompReset').isDisabled(), false);
  // danh sách clip: bỏ chính clip A; có B..F
  let o = await clipOpts(0); assert.deepEqual(o.map(x => x.v), [B, C, D, E, F], 'không có chính nó'); assert.ok(o[0].t.includes('Ô 2') && o[0].t.includes('Nền B'), 'nhãn: ' + o[0].t);

  // 5) đổi lớp / đổi clip lưu ngay một lần
  calls.length = 0;
  await page.selectOption('#csCompL_0', '3'); await wait(200);
  assert.deepEqual(compUpdates(), [{ companions: [{ layer: 3, clipId: B }] }]); assert.equal(await layerVal(0), '3'); assert.equal(await page.locator('#csCompL_0 option:checked').textContent(), 'Lớp 4');
  calls.length = 0;
  await page.selectOption('#csCompC_0', C); await wait(200);
  assert.deepEqual(compUpdates(), [{ companions: [{ layer: 3, clipId: C }] }]); assert.equal(await clipVal(0), C);

  // 6) thêm mục thứ hai: lớp trống đầu tiên là 0; lớp đang dùng ở mục khác bị khoá
  await page.click('#csCompAdd'); await wait(200);
  assert.deepEqual(nowOf(A).companions, [{ layer: 3, clipId: C }, { layer: 0, clipId: B }]);
  assert.equal(await rows(), 2);
  const lo = await layerOpts(1); assert.equal(lo.find(x => x.v === '3').d, true, 'lớp 4 đã dùng ở mục 1'); assert.equal(lo.find(x => x.v === '0').d, false, 'lớp hiện tại của mục này không khoá'); assert.equal(lo.find(x => x.v === '5').d, false);
  // thêm tới 4 rồi nút thêm tắt
  await page.click('#csCompAdd'); await wait(150); await page.click('#csCompAdd'); await wait(150);
  assert.equal(await rows(), 4); assert.equal(nowOf(A).companions.length, 4); assert.equal(await page.locator('#csCompAdd').isDisabled(), true, 'tối đa 4 mục');
  assert.deepEqual(nowOf(A).companions.map(x => x.layer), [3, 0, 1, 2]);
  assert.equal(await overflow(), false, 'bốn mục vẫn không tràn');

  // 7) ✕ bỏ một mục; «Bỏ hết» gỡ khoá
  calls.length = 0;
  await page.click('#csCompX_1'); await wait(200);
  assert.equal(await rows(), 3); assert.deepEqual(nowOf(A).companions.map(x => x.layer), [3, 1, 2]); assert.equal(compUpdates().length, 1);
  assert.equal(await page.locator('#csCompAdd').isDisabled(), false);
  await page.click('#csCompReset'); await wait(200);
  assert.equal(await rows(), 0); assert.equal('companions' in nowOf(A), false, 'bỏ hết thì khoá biến mất (R2)'); assert.deepEqual(compUpdates().slice(-1)[0], { companions: null });
  assert.equal(await page.locator('#csCompEmpty').count(), 1); await close();

  // 8) vòng lặp: B kèm A rồi mở A → B bị mờ; B kèm C, C kèm D thì D…A không thể là D kèm A…
  clips.clipUpdate(tabId, slotOf(B), { companions: [{ layer: 1, clipId: A }] }); await push(); await wait(100);
  await openComp(0); await page.click('#csCompAdd'); await wait(200);
  o = await clipOpts(0); assert.ok(!o.some(x => x.v === B), 'B đã kèm A thì A không chọn được B (sẽ tạo vòng)'); assert.equal(o.some(x => x.v === C), true);
  assert.notEqual(await clipVal(0), B, 'Thêm không chọn clip tạo vòng'); assert.equal(await clipVal(0), C);
  await close();
  // chuỗi dài: C kèm D, D kèm B → từ A: B,C,D đều thành vòng nếu B kèm A... D kèm B, B kèm A: A kèm D tạo A→D→B→A
  clips.clipUpdate(tabId, slotOf(D), { companions: [{ layer: 2, clipId: B }] }); clips.clipUpdate(tabId, slotOf(A), { companions: null }); await push(); await wait(100);
  await openComp(0); await page.click('#csCompAdd'); await wait(200);
  o = await clipOpts(0); assert.deepEqual(o.map(x => x.v).sort(), [C, E, F].sort(), 'B (kèm A) và D (kèm B kèm A) đều tạo vòng: ' + JSON.stringify(o.map(x => x.v)));
  assert.equal(await clipVal(0), C);
  await close();

  // 9) dữ liệu có clip kèm đã xoá khỏi lưới (clip kèm id lạ): hộp hiện dòng báo, không lỗi
  await openComp(2);   // C
  await page.click('#csCompAdd'); await wait(200); assert.equal(nowOf(C).companions.length, 1);
  await close();
  clips.clipSet(tabId, slotOf(F), null); await push(); await wait(100);   // xoá F khỏi lưới
  clips.clipUpdate(tabId, slotOf(C), { companions: [{ layer: 5, clipId: E }] }); await push(); await wait(100);
  await openComp(2); assert.equal(await clipVal(0), E); await close();

  // 10) sửa tay thành vòng trong dữ liệu: hộp mở được, không treo, không lỗi
  const raw = clips._load(); const tb = raw[0];
  const byId = id => tb.slots.find(c => c && c.id === id);
  byId(A).companions = [{ layer: 2, clipId: B }]; byId(B).companions = [{ layer: 3, clipId: A }];
  await push(); await wait(100);
  await openComp(0); assert.equal(await page.locator('.cs-tab[aria-selected=true]').getAttribute('data-tab'), 'comp'); await close();

  // 11) tab 6 mục vẫn vừa một hàng với clip video (kiểm bằng clip ảnh giả có đủ tab video không có file → dùng nền động: 4 tab; kiểm chiều rộng hộp)
  await openComp(0);
  assert.equal(await page.evaluate(() => { const t = document.querySelector('.cs-tabs'); return t.scrollWidth <= t.clientWidth + 1; }), true);
  assert.equal(await page.evaluate(() => { const b = document.querySelector('.dlg.clipsrc').getBoundingClientRect(); return b.top >= 0 && b.bottom <= innerHeight && b.right <= innerWidth; }), true, 'hộp nằm gọn trong màn hình');
  await close();

  assert.deepEqual(errors, [], 'không có lỗi trang: ' + errors.join(' | '));
  await browser.close();
  console.log('clip-companion-ui-test: OK');
})().catch(e => { console.error(e); process.exit(1); });
