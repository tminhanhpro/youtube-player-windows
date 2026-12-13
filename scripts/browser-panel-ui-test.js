'use strict';
// U10.6c (giao diện) — bảng Browser của cửa sổ SMIX: tab Generators · Colors (c-1) · Sources (camera giả của Chromium) · Files (Thư viện thật) (c-2). Chromium thật + Kmix + Clips THẬT, lệnh brwToCell / fxList giả ĐÚNG như main.js.
// 3 tab đổi qua lại · Generators: danh sách nền động, ô tìm không dấu, kéo thả vào Ô · Colors: 6 màu + ô chọn màu, kéo thả/nhấp đúp/Enter vào ô trống đầu tiên của lớp chọn
// clip màu mới vào lưới (dùng lại nếu đã có) · lớp khoá không nhận · lớp đầy ô thì báo · chỉ gửi mô tả ngắn (không đường dẫn) · Effects vẫn như cũ.
const { chromium } = require('playwright');
const path = require('path'), assert = require('assert');
const { Kmix } = require('../main/kmix');
const { Clips } = require('../main/clips');
const FXGEN = require('../renderer/fx-gen');
const fs = require('fs'), os = require('os');
const { MediaLibCtl } = require('../main/medialibctl');

(async () => {
  const mem = () => { const m = {}; return { get: (k, d) => (m[k] === undefined ? d : m[k]), set: (k, v) => { m[k] = JSON.parse(JSON.stringify(v)); } }; };
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'brwui-')), mkf = n => { const p = path.join(dir, n); fs.writeFileSync(p, 'x'); return p; };
  const clips = new Clips(mem()), lib = new MediaLibCtl(mem(), {});
  lib.addPaths([mkf('Biển xanh.mp4'), mkf('Hoa.png'), mkf('Mất.mp4')]); const libId = q => lib.view({ q }).items[0].id; fs.unlinkSync(path.join(dir, 'Mất.mp4'));
  const km = new Kmix(mem(), { clipHas: id => !!clips.find(id) });
  const gridCount = () => clips.list().tabs.reduce((n, t) => n + t.count, 0);
  const browser = await chromium.launch({ args: ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream'] }), errors = [], calls = [];
  const page = await browser.newPage({ viewport: { width: 1500, height: 900 } });
  page.on('pageerror', e => errors.push(String(e)));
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
      case 'fxList': return FXGEN.list().map(x => ({ ...x, color: FXGEN.get(x.id).color }));
      case 'mlView': return { reason: null, ...lib.view(a[0]) };
      case 'mlPick': { const r = lib.addPaths([mkf('Mới ' + (a[0] === 'folder' ? 'thumuc' : 'file') + '.webm')]); return { reason: null, ...r }; }
      case 'mlAddPaths': return { reason: null, ...lib.addPaths(a[0]) };
      case 'mlToCell': {   // y như main.js
        const [deckId, L, C, ids] = a, chk = km.cellCheck(deckId, L, C); if (chk.reason) return { reason: chk.reason };
        const m2 = lib.clipSrcs(ids), extra = { missing: m2.missing, unsupported: m2.unsupported, unknown: m2.unknown }, srcs = m2.srcs.slice(0, chk.room), over = m2.srcs.length - srcs.length;
        if (!srcs.length) return { reason: null, placed: [], created: 0, reused: 0, full: over, skipped: 0, ...extra };
        const e = clips.ensureSrcs(srcs), created = e.items.filter(x => x.created).length; if (created) await pushClips();
        const f = km.cellsFill(deckId, L, C, e.items.map(x => x.clipId)); if (f.reason === null && f.placed.length) await pushKm();
        return { reason: f.reason, placed: f.placed, created, reused: e.items.length - created, full: over + e.full + f.full, skipped: e.skipped + f.skipped, ...extra };
      }
      case 'kmixLayerSet': { const r = km.layerSet(a[0], a[1]); if (!r.reason) await pushKm(); return r; }
      case 'brwToCell': {   // y như main.js
        const [deckId, L, C, specs] = a, chk = km.cellCheck(deckId, L, C); if (chk.reason) return { reason: chk.reason };
        const srcs = []; let unknown = 0;
        for (const s of (Array.isArray(specs) ? specs : []).slice(0, 12)) {
          if (s && s.kind === 'fx' && typeof s.id === 'string') { const d = FXGEN.get(s.id); if (d) srcs.push({ type: 'fx', fxId: d.id, name: d.name }); else unknown++; }
          else if (s && s.kind === 'color' && typeof s.hex === 'string' && /^#[0-9a-fA-F]{6}$/.test(s.hex.trim())) srcs.push({ type: 'color', hex: s.hex.trim().toLowerCase() });
          else if (s && s.kind === 'cam' && typeof s.deviceId === 'string' && /^[A-Za-z0-9_\-:.{}@]{1,200}$/.test(s.deviceId)) { const lb = typeof s.label === 'string' ? s.label.trim().slice(0, 60) : ''; srcs.push({ type: 'cam', deviceId: s.deviceId, label: lb, name: lb || 'Camera' }); }
          else unknown++;
        }
        const use = srcs.slice(0, chk.room), over = srcs.length - use.length;
        if (!use.length) return { reason: null, placed: [], created: 0, reused: 0, full: over, skipped: 0, unknown };
        const e = clips.ensureSrcs(use), created = e.items.filter(x => x.created).length; if (created) await pushClips();
        const f = km.cellsFill(deckId, L, C, e.items.map(x => x.clipId)); if (f.reason === null && f.placed.length) await pushKm();
        return { reason: f.reason, placed: f.placed, created, reused: e.items.length - created, full: over + e.full + f.full, skipped: e.skipped + f.skipped, unknown };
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
  const brwCalls = () => calls.filter(c => c[0] === 'brwToCell');
  const tab = id => page.locator('#' + id);
  const items = () => page.$$eval('#brwSrcList .bi', es => es.map(e => ({ t: e.textContent, spec: JSON.parse(e.dataset.spec) })));
  const drag = (L, c, spec, over) => page.evaluate(([L, c, spec, over]) => {
    const dt = new DataTransfer(); dt.setData('application/x-sled-src', JSON.stringify(spec));
    const el = document.querySelector('#mx .cellbtn[data-l="' + L + '"][data-c="' + c + '"]');
    const ov = new DragEvent('dragover', { bubbles: true, cancelable: true, dataTransfer: dt }); el.dispatchEvent(ov);
    const hint = el.classList.contains('drop'), prevented = ov.defaultPrevented;
    if (over) return { hint, prevented };
    el.dispatchEvent(new DragEvent('drop', { bubbles: true, cancelable: true, dataTransfer: dt }));
    return { hint, prevented };
  }, [L, c, spec, over || false]);
  await wait(150);

  // 1) mở bảng: 3 tab, mặc định Effects (như cũ)
  await page.click('#bBrowser'); await wait(80);
  assert.deepEqual(await page.$$eval('#brw .bt [role=tab]', es => es.map(e => e.textContent)), ['Effects', 'Generators', 'Sources', 'Colors', 'Files'], '5 tab theo thứ tự plan');
  assert.equal(await tab('brwTabFx').getAttribute('aria-selected'), 'true'); assert.ok(await page.isVisible('#brwFx') && !(await page.isVisible('#brwSrc')), 'Effects hiện, Generators/Colors ẩn');
  assert.ok((await page.$$('#brwList .bi')).length > 5, 'Effects vẫn có danh sách');

  // 2) Generators: danh sách nền động từ app, ô tìm không dấu
  await tab('brwTabGen').click(); await wait(200);
  assert.ok(!(await page.isVisible('#brwFx')) && await page.isVisible('#brwSrc'), 'đổi sang panel nguồn'); assert.equal(await tab('brwTabGen').getAttribute('aria-selected'), 'true'); assert.equal(await tab('brwTabFx').getAttribute('aria-selected'), 'false');
  assert.ok(await page.isVisible('#brwSrcQ') && !(await page.isVisible('#brwColRow')), 'Generators có ô tìm, không có ô chọn màu');
  let it = await items(); assert.equal(it.length, FXGEN.list().length, 'đủ ' + FXGEN.list().length + ' nền động'); assert.ok(it.every(x => x.spec.kind === 'fx' && typeof x.spec.id === 'string'), 'mỗi mục là {kind:fx,id}');
  await page.fill('#brwSrcQ', 'luoi'); await wait(60); it = await items(); assert.ok(it.length >= 1 && it.every(x => /l[uư][oơ]i/i.test(x.t) || x.t.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').includes('luoi')), 'tìm «luoi» ra Lưới neon: ' + it.map(x => x.t));
  await page.fill('#brwSrcQ', 'zzzz'); await wait(60); assert.equal((await items()).length, 0); assert.ok(await page.isVisible('#brwEmpty'), 'không khớp thì báo');
  await page.focus('#brwSrcQ'); await page.keyboard.press('Escape'); await wait(60); assert.equal(await page.inputValue('#brwSrcQ'), '', 'Escape xoá chữ'); assert.ok((await items()).length > 5);

  // 3) kéo nền động vào Ô (lớp 0, cột 2): chỉ gửi mô tả ngắn; clip mới vào lưới; ô hiện tên
  const gen = (await items())[0].spec;
  let r = await drag(0, 2, gen, true); assert.equal(r.hint, true, 'ô sáng viền gợi ý'); assert.equal(r.prevented, true, 'cho phép thả');
  await drag(0, 2, gen); await wait(250);
  const c1 = brwCalls().pop(); assert.deepEqual(c1[1], [deck, 0, 2, [gen]], 'gửi bộ + lớp + cột + mô tả ngắn');
  assert.equal(gridCount(), 1, 'một clip mới trong lưới'); const clipG = km.cellOf(deck, 0, 2); assert.equal(clips.find(clipG).clip.type, 'fx', 'clip là nền động');
  let st = await status(); assert.ok(/Đã đưa vào/.test(st.t) && /clip mới/.test(st.t) && !st.bad, 'báo: ' + st.t);
  await drag(1, 3, gen); await wait(250); assert.equal(gridCount(), 1, 'cùng nền động: dùng lại clip, không tạo trùng'); assert.equal(km.cellOf(deck, 1, 3), clipG);
  st = await status(); assert.ok(/dùng lại/.test(st.t), 'báo dùng lại: ' + st.t);

  // 4) Colors: 6 màu + ô chọn màu; nhấp đúp = ô TRỐNG đầu tiên của lớp chọn
  await tab('brwTabCol').click(); await wait(120);
  assert.ok(!(await page.isVisible('#brwSrcQ')) && await page.isVisible('#brwColRow'), 'Colors có ô chọn màu, không có ô tìm');
  it = await items(); assert.deepEqual(it.map(x => x.t.replace(/#.*/, '')), ['Đen', 'Trắng', 'Cam', 'Đỏ', 'Xanh lá', 'Xanh dương'], '6 màu có sẵn'); assert.ok(it.every(x => x.spec.kind === 'color' && /^#[0-9a-f]{6}$/.test(x.spec.hex)));
  const top = [...km.get().layers].reverse()[0], topL = km.get().layers.findIndex(l => l.id === top.id);
  assert.equal(await page.$eval('#brwSrcTo', e => e.value), top.id, 'mặc định lớp trên cùng không khoá');
  km.cellSet(deck, topL, 0, clipG); await pushKm();   // ô 0 của lớp trên đã có clip -> ô trống đầu tiên là cột 1
  await page.dblclick('#brwSrcList .bi >> nth=2'); await wait(250);   // Cam
  const cam = km.cellOf(deck, topL, 1); assert.ok(cam && clips.find(cam).clip.type === 'color' && clips.find(cam).clip.hex === '#ff8800', 'màu Cam vào ô trống đầu tiên (cột 1), không ghi đè ô 0');
  assert.equal(km.cellOf(deck, topL, 0), clipG, 'ô đã có clip không bị ghi đè');
  st = await status(); assert.ok(/Đã đưa vào/.test(st.t) && !st.bad, 'báo: ' + st.t);
  await page.dblclick('#brwSrcList .bi >> nth=2'); await wait(250); assert.equal(gridCount(), 2, 'Cam lần nữa: dùng lại clip'); assert.equal(km.cellOf(deck, topL, 2), cam, 'vào ô trống kế tiếp (cột 2)');
  // Enter
  await page.focus('#brwSrcList .bi >> nth=0'); await page.keyboard.press('Enter'); await wait(250);
  const den = km.cellOf(deck, topL, 3); assert.ok(den && clips.find(den).clip.hex === '#000000', 'Enter đưa màu Đen vào ô trống kế tiếp');
  // ô chọn màu
  await page.$eval('#brwColPick', e => { e.value = '#12ab34'; e.dispatchEvent(new Event('input', { bubbles: true })); });
  await page.click('#brwColAdd'); await wait(250);
  const mau = km.cellOf(deck, topL, 4); assert.ok(mau && clips.find(mau).clip.hex === '#12ab34', 'Thêm màu này: màu tuỳ chọn vào ô trống kế tiếp');
  // kéo màu
  await drag(0, 5, it[3].spec); await wait(250); assert.equal(clips.find(km.cellOf(deck, 0, 5)).clip.hex, '#ff0000', 'kéo màu Đỏ vào ô (0,5)');

  // 4b) Sources: chưa quét thì hướng dẫn; quét bằng camera giả của Chromium; kéo camera vào ô -> clip cam
  await tab('brwTabSrc').click(); await wait(100);
  assert.ok(await page.isVisible('#brwCamRow') && !(await page.isVisible('#brwColRow')) && !(await page.isVisible('#brwSrcQ')), 'Sources chỉ có nút Quét camera');
  assert.ok(/Bấm «Quét camera»/.test(await page.textContent('#brwEmpty')), 'chưa quét: hướng dẫn');
  await page.click('#brwCamScan'); await page.waitForFunction(() => document.querySelectorAll('#brwSrcList .bi').length > 0, null, { timeout: 8000 });
  it = await items(); assert.ok(it.length >= 1 && it.every(x => x.spec.kind === 'cam' && /^[A-Za-z0-9_\-:.{}@]{1,200}$/.test(x.spec.deviceId) && x.spec.label), 'camera giả hiện ra: ' + JSON.stringify(it.map(x => x.t)));
  await drag(0, 4, it[0].spec); await wait(250);
  const camClip = km.cellOf(deck, 0, 4); assert.ok(camClip && clips.find(camClip).clip.type === 'cam' && clips.find(camClip).clip.deviceId === it[0].spec.deviceId, 'kéo camera vào ô -> clip cam');
  await drag(1, 1, { kind: 'cam', deviceId: 'a b/c' }); await wait(150); st = await status(); assert.ok(st.bad && km.cellOf(deck, 1, 1) == null, 'deviceId sai dạng bị từ chối: ' + st.t);

  // 4c) Files: video/hình trong Thư viện (mất file bị mờ), tìm không dấu, nạp file, kéo vào ô qua mlToCell, thả file Explorer
  await tab('brwTabFile').click(); await wait(250);
  assert.ok(await page.isVisible('#brwFileRow') && await page.isVisible('#brwSrcQ') && !(await page.isVisible('#brwCamRow')), 'Files có nút Nạp + ô tìm');
  const fl = () => page.$$eval('#brwSrcList .bi', es => es.map(e => ({ t: e.textContent, lost: e.classList.contains('lost'), drag: e.draggable, lib: e.dataset.lib })));
  let f = await fl(); assert.equal(f.length, 3, 'đủ 3 mục thư viện: ' + JSON.stringify(f.map(x => x.t)));
  const lostItem = f.find(x => /Mất/.test(x.t)); assert.ok(lostItem.lost && !lostItem.drag, 'mục mất file: mờ, không kéo được');
  await page.fill('#brwSrcQ', 'bien xanh'); await wait(60); f = await fl(); assert.equal(f.length, 1, 'tìm không dấu «bien xanh» ra Biển xanh'); const bien = f[0];
  await page.fill('#brwSrcQ', ''); await wait(60);
  // kéo mục Files vào ô: ô nhận kiểu text/x-medialib như kéo từ cửa sổ Thư viện
  const mlCalls = () => calls.filter(c => c[0] === 'mlToCell').length;
  await page.evaluate(([L, c, id]) => { const dt = new DataTransfer(); dt.setData('text/x-medialib', JSON.stringify([id])); const el = document.querySelector('#mx .cellbtn[data-l="' + L + '"][data-c="' + c + '"]'); el.dispatchEvent(new DragEvent('dragover', { bubbles: true, cancelable: true, dataTransfer: dt })); el.dispatchEvent(new DragEvent('drop', { bubbles: true, cancelable: true, dataTransfer: dt })); }, [0, 0, bien.lib]); await wait(250);
  assert.ok(km.cellOf(deck, 0, 0) && clips.find(km.cellOf(deck, 0, 0)).clip.type === 'local', 'mục Files kéo vào ô -> clip video'); assert.equal(mlCalls(), 1);
  // dragstart thật của mục Files mang text/x-medialib (không phải kiểu nguồn Browser)
  const types = await page.$eval('#brwSrcList .bi:not(.lost)', el => { const dt = new DataTransfer(); const ev = new DragEvent('dragstart', { bubbles: true, cancelable: true, dataTransfer: dt }); el.dispatchEvent(ev); return [...dt.types]; });
  assert.ok(types.includes('text/x-medialib') && !types.includes('application/x-sled-src'), 'dragstart Files mang id thư viện: ' + types);
  // nhấp đúp vào ô trống đầu tiên của lớp chọn; mục mất file không làm gì
  await page.selectOption('#brwSrcTo', top.id); const m0 = mlCalls();
  await page.dblclick('#brwSrcList .bi.lost'); await wait(200); assert.equal(mlCalls(), m0 + 1, 'nhấp đúp mục mất file vẫn hỏi main (main báo mất)'); st = await status(); assert.ok(st.bad && /mất/.test(st.t), 'báo mất file: ' + st.t);
  // nạp file / thư mục bằng hộp chọn của main; thả file Explorer
  await page.click('#brwFileAdd'); await wait(250); assert.equal((await fl()).length, 4, 'Nạp video/ảnh: danh sách tăng'); st = await status(); assert.ok(/Đã thêm 1 mục/.test(st.t), 'báo: ' + st.t);
  await page.click('#brwFolderAdd'); await wait(250); assert.equal((await fl()).length, 5, 'Thư mục: danh sách tăng');
  assert.ok(calls.some(c => c[0] === 'mlPick' && c[1][0] === 'files') && calls.some(c => c[0] === 'mlPick' && c[1][0] === 'folder'), 'gọi hộp chọn file và thư mục');
  assert.ok(!calls.some(c => c[0] === 'mlAddPaths'), 'chưa thả file Explorer thì chưa gọi mlAddPaths');
  await page.evaluate(() => { window.ytp.pathFor = f => (f && f.name ? 'X:/' + f.name : ''); });
  await page.evaluate(() => { const dt = new DataTransfer(); dt.items.add(new File(['x'], 'tha.mp4', { type: 'video/mp4' })); const sp = document.getElementById('brwSrc'); const ov = new DragEvent('dragover', { bubbles: true, cancelable: true, dataTransfer: dt }); sp.dispatchEvent(ov); window.__ov = [ov.defaultPrevented, sp.classList.contains('dropfile')]; sp.dispatchEvent(new DragEvent('drop', { bubbles: true, cancelable: true, dataTransfer: dt })); });
  await wait(200); assert.deepEqual(await page.evaluate(() => window.__ov), [true, true], 'thả file Explorer: panel Files nhận + viền gợi ý');
  assert.ok(calls.some(c => c[0] === 'mlAddPaths'), 'thả file Explorer -> mlAddPaths');
  // tab khác không nhận file Explorer
  await tab('brwTabGen').click(); await wait(100);
  const prevented = await page.evaluate(() => { const dt = new DataTransfer(); dt.items.add(new File(['x'], 'z.mp4')); const ov = new DragEvent('dragover', { bubbles: true, cancelable: true, dataTransfer: dt }); document.getElementById('brwSrc').dispatchEvent(ov); return ov.defaultPrevented; });
  assert.equal(prevented, false, 'tab Generators không nhận file Explorer');

  // 5) lớp khoá: không nhận (không viền), nhấp đúp vào lớp khoá báo lý do, không gọi main
  const lockedLayer = km.get().layers[1]; km.layerSet(lockedLayer.id, { locked: true }); await pushKm(); await wait(80);
  const n0 = brwCalls().length; r = await drag(1, 0, it[0].spec, true); assert.equal(r.prevented, false, 'lớp khoá: không cho thả');
  await page.selectOption('#brwSrcTo', lockedLayer.id); await page.dblclick('#brwSrcList .bi >> nth=0'); await wait(150);
  st = await status(); assert.ok(st.bad && /khoá/i.test(st.t), 'báo lớp khoá: ' + st.t); assert.equal(brwCalls().length, n0, 'lớp khoá không gọi main');
  km.layerSet(lockedLayer.id, { locked: false }); await pushKm();

  // 6) lớp đầy ô: nhấp đúp báo, không ghi đè, không tạo clip thừa
  const full = km.get().layers[2]; for (let c = 0; c < nCols; c++) km.cellSet(deck, 2, c, clipG); await pushKm(); await wait(80);
  await page.selectOption('#brwSrcTo', full.id); const g0 = gridCount(), b0 = brwCalls().length;
  await page.dblclick('#brwSrcList .bi >> nth=1'); await wait(150);
  st = await status(); assert.ok(st.bad && /không còn ô trống/.test(st.t), 'báo hết ô: ' + st.t); assert.equal(gridCount(), g0, 'không tạo clip thừa'); assert.equal(brwCalls().length, b0, 'không gọi main khi hết ô');

  // 7) mô tả bậy bị main từ chối, không tạo clip
  const bad = await page.evaluate(() => window.__call('brwToCell', ['x', 0, 0, []])).catch(() => null); void bad;
  await drag(0, 3, { kind: 'color', hex: 'javascript:alert(1)' }); await wait(150); st = await status(); assert.ok(st.bad, 'mã màu bậy bị từ chối: ' + st.t); assert.equal(km.cellOf(deck, 0, 3), null, 'ô không đổi');
  await drag(0, 3, { kind: 'fx', id: '../../etc' }); await wait(150); assert.equal(km.cellOf(deck, 0, 3), null, 'id nền động lạ bị từ chối');
  assert.ok(!brwCalls().some(c => JSON.stringify(c).includes('\\') || /[A-Za-z]:\//.test(JSON.stringify(c))), 'không gửi đường dẫn');

  // 8) quay lại Effects: vẫn dùng như cũ; đóng/mở bảng nhớ tab trong phiên
  await tab('brwTabFx').click(); await wait(80); assert.ok(await page.isVisible('#brwList') && !(await page.isVisible('#brwSrc')));
  await tab('brwTabCol').click(); await page.click('#bBrowser'); await page.click('#bBrowser'); await wait(80);
  assert.equal(await tab('brwTabCol').getAttribute('aria-selected'), 'true', 'đóng/mở lại vẫn ở tab Colors');
  assert.deepEqual(errors, [], 'không lỗi trang: ' + errors.join(' | '));
  await browser.close();
  console.log('browser-panel-ui-test (U10.6c): OK');
})().catch(e => { console.error(e); process.exit(1); });
