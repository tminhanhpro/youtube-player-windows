'use strict';
// U10.2c-3b (giao diện) — thả mục kéo từ «Thư viện Video & Nhóm» vào Ô SMIX (kmix.html trong Chromium thật; Kmix + Clips + MediaLibCtl THẬT, lệnh mlToCell giả đúng như main.js):
// ô nhận mục kéo (viền gợi ý) · dữ liệu kéo lạ không nhận · chỉ gửi ID (không đường dẫn) + đúng bộ/lớp/cột · clip mới được thêm vào lưới clip rồi gán vào ô · kéo lại mục đã dùng thì DÙNG LẠI clip (không tạo bản trùng) ·
// nhiều mục: ô đầu đúng chỗ thả, các mục sau vào ô trống kế tiếp của cùng lớp · lớp khoá không nhận (không viền, không gọi main) · mất file/màu/không còn thì báo · dữ liệu rác · bấm ô/chuột phải/F2 vẫn như cũ · không tràn.
const { chromium } = require('playwright');
const path = require('path'), fs = require('fs'), os = require('os'), assert = require('assert');
const { Kmix } = require('../main/kmix');
const { Clips } = require('../main/clips');
const { MediaLibCtl } = require('../main/medialibctl');

(async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'mlsmixui-'));
  const mk = n => { const p = path.join(dir, n); fs.writeFileSync(p, 'x'); return p; };
  const files = { a: mk('a.mp4'), b: mk('b.png'), c: mk('c.webm'), mat: mk('mat.mp4') };
  const mem = () => { const m = {}; return { get: (k, d) => (m[k] === undefined ? d : m[k]), set: (k, v) => { m[k] = JSON.parse(JSON.stringify(v)); } }; };
  const clips = new Clips(mem()), lib = new MediaLibCtl(mem(), {});
  lib.addPaths(Object.values(files)); lib.addSpec({ type: 'color', color: '#ff8800', name: 'Cam' });
  const idOf = q => lib.view({ q }).items[0].id;
  const ID = { a: idOf('a'), b: idOf('b'), c: idOf('c'), mat: idOf('mat'), cam: idOf('Cam') };
  fs.unlinkSync(files.mat);
  const km = new Kmix(mem(), { clipHas: id => !!clips.find(id) });
  const gridCount = () => clips.list().tabs.reduce((n, t) => n + t.count, 0);

  const browser = await chromium.launch(), errors = [], calls = [];
  const page = await browser.newPage({ viewport: { width: 1500, height: 900 } });
  page.on('pageerror', e => errors.push(String(e)));
  page.on('dialog', d => d.dismiss());
  const pushKm = () => page.evaluate(v => window.__emit('kmix', v), km.view());
  const pushClips = () => page.evaluate(v => window.__emit('clips-list', v), clips.list());
  await page.exposeFunction('__call', async (m, a) => {
    calls.push([m, a]);
    switch (m) {
      case 'getMode': return 'SMIX';
      case 'clipsList': return clips.list();
      case 'kmixGet': return km.view();
      case 'getLedOutput': return { effective: { canvas: { mode: 'auto' }, zones: [] } };
      case 'kmixBeatGet': case 'kmixFpsGet': case 'kmixRender': return null;
      case 'kmixLayerSet': { const r = km.layerSet(a[0], a[1]); if (!r.reason) await pushKm(); return r; }
      case 'kmixCellSet': { const r = km.cellSet(a[0], a[1], a[2], a[3]); if (!r.reason) await pushKm(); return r; }
      case 'kmixRunCell': return { reason: null };
      case 'mlToCell': {   // y như main.js: kiểm ô trước, id -> nguồn, dùng lại/tạo clip trong lưới, gán vào ô
        const [deckId, L, C, ids] = a, chk = km.cellCheck(deckId, L, C); if (chk.reason) return { reason: chk.reason };
        const m2 = lib.clipSrcs(ids), extra = { missing: m2.missing, unsupported: m2.unsupported, unknown: m2.unknown }, srcs = m2.srcs.slice(0, chk.room), over = m2.srcs.length - srcs.length;
        if (!srcs.length) return { reason: null, placed: [], created: 0, reused: 0, full: over, skipped: 0, ...extra };
        const e = clips.ensureSrcs(srcs), created = e.items.filter(x => x.created).length; if (created) await pushClips();
        const f = km.cellsFill(deckId, L, C, e.items.map(x => x.clipId)); if (f.reason === null && f.placed.length) await pushKm();
        return { reason: f.reason, placed: f.placed, created, reused: e.items.length - created, full: over + e.full + f.full, skipped: e.skipped + f.skipped, ...extra };
      }
    }
    throw new Error('lệnh không được gọi từ cửa sổ SMIX trong test này: ' + m);
  });
  await page.addInitScript(() => {
    const h = {}; window.close = () => {};
    window.__emit = (c, d) => (h[c] || []).forEach(f => f(d));
    window.ytp = { on: (c, f) => { (h[c] = h[c] || []).push(f); }, send: () => {}, call: (m, a) => window.__call(m, a || []) };
  });
  await page.goto('file://' + path.join(__dirname, '..', 'renderer', 'kmix.html'));
  await page.waitForFunction(() => window.__kmixReady === true);

  const deck = km.get().deck, layers = km.get().layers, nCols = km.get().decks[0].cols.length;
  const wait = ms => page.waitForTimeout(ms);
  const status = () => page.$eval('#stMain', e => ({ t: e.textContent, bad: e.classList.contains('bad') }));
  const cellTxt = (L, c) => page.$eval('#mx .cellbtn[data-l="' + L + '"][data-c="' + c + '"]', e => e.textContent);
  const dispatch = (L, c, raw, over, type) => page.evaluate(([L, c, raw, over, type]) => {
    const dt = new DataTransfer(); dt.setData(type || 'text/x-medialib', raw);
    const el = document.querySelector('#mx .cellbtn[data-l="' + L + '"][data-c="' + c + '"]');
    el.dispatchEvent(new DragEvent('dragenter', { bubbles: true, cancelable: true, dataTransfer: dt }));
    const ov = new DragEvent('dragover', { bubbles: true, cancelable: true, dataTransfer: dt }); el.dispatchEvent(ov);
    const hint = el.classList.contains('drop'), prevented = ov.defaultPrevented;
    if (over) return { hint, prevented };
    el.dispatchEvent(new DragEvent('drop', { bubbles: true, cancelable: true, dataTransfer: dt }));
    return { hint, prevented, droppedClass: el.classList.contains('drop') };
  }, [L, c, raw, over || false, type || null]);
  const toCellCalls = () => calls.filter(c => c[0] === 'mlToCell');
  await wait(150);
  assert.equal(gridCount(), 0, 'lưới clip trống lúc đầu'); assert.equal(await page.$$eval('#mx .cellbtn', e => e.length), layers.length * nCols);

  // 1) kéo ngang qua ô: ô nhận (viền gợi ý + cho thả); rời ô thì bỏ viền; dữ liệu kéo lạ thì không nhận
  let r = await dispatch(0, 2, JSON.stringify([ID.a]), true); assert.equal(r.hint, true, 'ô sáng viền gợi ý'); assert.equal(r.prevented, true, 'cho phép thả');
  await page.evaluate(() => document.querySelector('#mx .cellbtn[data-l="0"][data-c="2"]').dispatchEvent(new DragEvent('dragleave', { bubbles: true })));
  assert.equal(await page.$eval('#mx .cellbtn[data-l="0"][data-c="2"]', e => e.classList.contains('drop')), false, 'rời ô thì bỏ viền');
  r = await dispatch(0, 2, '1', true, 'text/x-khac'); assert.equal(r.hint, false, 'dữ liệu kéo lạ: không viền'); assert.equal(r.prevented, false, 'dữ liệu lạ: không cho thả');
  { const s0 = await status(), c0 = calls.length; r = await dispatch(0, 2, '1', false, 'text/x-khac'); await wait(120);
    assert.equal(calls.length, c0, 'thả dữ liệu lạ (vd. file từ Explorer) lên ô: không gọi main'); assert.deepEqual(await status(), s0, 'thả dữ liệu lạ: không báo gì, không đổi thanh trạng thái'); assert.equal(km.cellOf(deck, 0, 2), null, 'ô không đổi'); }

  // 2) thả một mục vào ô (lớp 0, cột 2): chỉ gửi ID + bộ/lớp/cột; clip mới vào lưới và được gán vào ô
  await dispatch(0, 2, JSON.stringify([ID.a])); await wait(250);
  const c1 = toCellCalls().pop(); assert.deepEqual(c1[1], [deck, 0, 2, [ID.a]], 'gửi bộ + lớp + cột + id mục (không đường dẫn)'); assert.ok(!JSON.stringify(c1).includes(dir), 'không gửi đường dẫn file');
  assert.equal(gridCount(), 1, 'một clip mới trong lưới clip'); const clipA = km.cellOf(deck, 0, 2); assert.ok(clipA && clips.find(clipA).clip.name === 'a', 'ô đã trỏ tới clip mới');
  assert.ok((await cellTxt(0, 2)).includes('a'), 'ô hiện tên clip: ' + await cellTxt(0, 2));
  let st = await status(); assert.ok(/Đã gán 1 clip từ thư viện vào ô/.test(st.t) && /1 clip mới thêm vào lưới clip/.test(st.t) && !st.bad, 'báo: ' + st.t);
  assert.ok(!calls.some(c => c[0] === 'kmixCellSet'), 'đi đường riêng mlToCell, không qua kmixCellSet từng ô');

  // 3) kéo LẠI cùng mục sang ô khác: dùng lại clip, không tạo bản trùng
  await dispatch(1, 4, JSON.stringify([ID.a])); await wait(250);
  assert.equal(gridCount(), 1, 'không tạo clip trùng'); assert.equal(km.cellOf(deck, 1, 4), clipA, 'cùng clip');
  st = await status(); assert.ok(/dùng lại clip đã có trong lưới/.test(st.t), 'báo dùng lại: ' + st.t);

  // 4) thả 3 mục (a, b, c) lên cột 4 của lớp 2: ô 4 nhận mục đầu, mục sau vào ô trống kế tiếp (5 rồi vòng về 0)
  await dispatch(2, 4, JSON.stringify([ID.a, ID.b, ID.c])); await wait(250);
  assert.equal(gridCount(), 3, 'thêm b và c (a dùng lại)'); const names = [4, 5, 0].map(c => clips.find(km.cellOf(deck, 2, c)).clip.name); assert.deepEqual(names, ['a', 'b', 'c'], 'ô đầu đúng chỗ thả, ô sau vào ô trống kế tiếp vòng quanh');
  st = await status(); assert.ok(/Đã gán 3 clip/.test(st.t) && /2 clip mới/.test(st.t) && /1 dùng lại/.test(st.t), 'báo 3 clip: ' + st.t);

  // 5) thả lên ô đã có clip: thay clip cũ
  await dispatch(2, 4, JSON.stringify([ID.c])); await wait(250);
  assert.equal(clips.find(km.cellOf(deck, 2, 4)).clip.name, 'c', 'ô 4 bị thay'); assert.equal(clips.find(km.cellOf(deck, 2, 5)).clip.name, 'b', 'ô kế không đổi');

  // 6) lớp đầy: chỉ ô thả đổi, phần còn lại báo hết ô trống và KHÔNG tạo clip thừa trong lưới
  for (let c = 0; c < nCols; c++) km.cellSet(deck, 3, c, clipA); await pushKm();
  const g0 = gridCount(); const mk2 = lib.addPaths([mk('d.mp4'), mk('e.mp4')]).ids;
  await dispatch(3, 1, JSON.stringify(mk2)); await wait(250);
  assert.equal(gridCount(), g0 + 1, 'lớp đầy: chỉ tạo 1 clip (đúng số ô nhận được)'); assert.equal(clips.find(km.cellOf(deck, 3, 1)).clip.name, 'd');
  st = await status(); assert.ok(/1 mục không còn ô trống trong lớp/.test(st.t), 'báo hết ô trống: ' + st.t);

  // 7) lớp khoá: không viền, không cho thả, không gọi main, không tạo clip
  assert.equal(km.layerLock(layers[0].id, true).reason, null); await pushKm(); await wait(100);
  const n0 = toCellCalls().length, g1 = gridCount();
  r = await dispatch(0, 3, JSON.stringify([ID.b]), true); assert.equal(r.hint, false, 'lớp khoá: không viền gợi ý'); assert.equal(r.prevented, false, 'lớp khoá: không cho thả');
  await dispatch(0, 3, JSON.stringify([ID.b])); await wait(150);
  assert.equal(toCellCalls().length, n0, 'lớp khoá không gọi main'); assert.equal(gridCount(), g1, 'không tạo clip'); assert.equal(km.cellOf(deck, 0, 3), null, 'ô không đổi');
  st = await status(); assert.ok(st.bad && /khoá/.test(st.t), 'báo lớp khoá: ' + st.t);
  km.layerLock(layers[0].id, false); await pushKm();

  // 8) mất file / màu đơn sắc / id không còn: báo đủ lý do; trộn với mục tốt thì chỉ gán mục tốt
  const g2 = gridCount(); await dispatch(1, 0, JSON.stringify([ID.mat, ID.cam, 'mkhongco'])); await wait(250);
  assert.equal(gridCount(), g2, 'không có mục dùng được: lưới không đổi'); st = await status();
  assert.ok(st.bad && /Chưa gán được clip nào/.test(st.t) && /1 mục mất file/.test(st.t) && /1 mục chưa dùng được trong ô/.test(st.t) && /1 mục không còn trong thư viện/.test(st.t), 'báo đủ lý do: ' + st.t);
  await dispatch(1, 0, JSON.stringify([ID.mat, ID.b])); await wait(250);
  assert.equal(clips.find(km.cellOf(deck, 1, 0)).clip.name, 'b'); st = await status(); assert.ok(/Đã gán 1 clip/.test(st.t) && /bỏ 1 mục mất file/.test(st.t), 'báo trộn: ' + st.t);

  // 9) dữ liệu kéo rác: không lỗi, báo, không gọi main; tối đa 12 id mỗi lần
  const n1 = toCellCalls().length;
  for (const raw of ['', 'khong-phai-json', '{"a":1}', '[1,2,{}]', 'null']) { await dispatch(1, 5, raw); await wait(60); }
  assert.equal(toCellCalls().length, n1, 'dữ liệu rác không gọi main'); st = await status(); assert.ok(st.bad && /Không đọc được mục vừa kéo/.test(st.t), 'báo: ' + st.t);
  await dispatch(1, 5, JSON.stringify(Array.from({ length: 30 }, (_, k) => 'x' + k))); await wait(150); assert.equal(toCellCalls().pop()[1][3].length, 12, 'tối đa 12 id mỗi lần');

  // 10) đường cũ vẫn chạy: bấm ô = chạy, chuột phải/Shift+bấm = hộp chọn clip, gán từ hộp qua kmixCellSet
  await page.click('#mx .cellbtn[data-l="2"][data-c="5"]'); await wait(100); assert.ok(calls.some(c => c[0] === 'kmixRunCell' && c[1][0] === 2 && c[1][1] === 5), 'bấm ô vẫn chạy ô');
  await page.click('#mx .cellbtn[data-l="1"][data-c="3"]', { button: 'right' }); await wait(100); assert.equal(await page.$eval('#pickWrap', e => e.hidden), false, 'chuột phải vẫn mở hộp chọn clip');
  await page.locator('#pgrid .pc').first().click(); await wait(200); assert.ok(calls.some(c => c[0] === 'kmixCellSet'), 'gán từ hộp chọn vẫn qua kmixCellSet'); assert.equal(await page.$eval('#pickWrap', e => e.hidden), true);

  // 11) không tràn + không lỗi JS
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1), false, 'cửa sổ không tràn ngang');
  assert.deepEqual(errors, [], 'không lỗi JS: ' + errors.join(' | '));
  await browser.close(); fs.rmSync(dir, { recursive: true, force: true });
  console.log('U10.2c-3b thả mục thư viện vào ô SMIX (ô nhận + viền gợi ý · chỉ gửi ID · tạo clip mới rồi gán · dùng lại clip đã có · ô đầu + ô trống kế tiếp cùng lớp · thay clip cũ · lớp đầy không tạo clip thừa · lớp khoá không nhận · mất file/màu/không còn thì báo · dữ liệu rác · bấm ô/chuột phải vẫn như cũ · không tràn): đạt');
})().catch(e => { console.error(e); process.exit(1); });
