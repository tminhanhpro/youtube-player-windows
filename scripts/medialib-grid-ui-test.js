'use strict';
// U10.2c-3a — thả mục kéo từ «Thư viện Video & Nhóm» vào ô lưới clip (dashboard.html trong Chromium thật; Clips + MediaLibCtl THẬT, lệnh mlToClip giả đúng như main.js):
// ô nhận mục kéo (viền gợi ý), chỉ gửi ID (không đường dẫn), ô đầu nhận mục đầu + các mục sau vào ô trống kế tiếp, thả lên ô có clip thì thay, mục mất/màu/không còn thì báo mà không thêm,
// KHÔNG đi vào hàng đợi nhạc (không localDrop), thả file Explorer + kéo đổi chỗ ô vẫn chạy như cũ, thả dữ liệu rác không lỗi, không tràn.
const path = require('path'), fs = require('fs'), os = require('os'), assert = require('assert');
const { chromium } = require('playwright');
const { Clips } = require('../main/clips');
const { MediaLibCtl } = require('../main/medialibctl');

(async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'mlgrid-'));
  const mk = n => { const p = path.join(dir, n); fs.writeFileSync(p, 'x'); return p; };
  const files = { 'a.mp4': mk('a.mp4'), 'b.png': mk('b.png'), 'c.webm': mk('c.webm'), 'mat.mp4': mk('mat.mp4') };
  const mem = () => { const m = {}; return { get: (k, d) => (m[k] === undefined ? d : m[k]), set: (k, v) => { m[k] = JSON.parse(JSON.stringify(v)); } }; };
  const clips = new Clips(mem()), lib = new MediaLibCtl(mem(), {});
  lib.addPaths(Object.values(files)); lib.addSpec({ type: 'color', color: '#ff8800', name: 'Cam' });
  const idOf = q => lib.view({ q }).items[0].id;
  const ID = { a: idOf('a'), b: idOf('b'), c: idOf('c'), mat: idOf('mat'), cam: idOf('Cam') };
  fs.unlinkSync(files['mat.mp4']);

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
      case 'clipFill': { const r = clips.clipFill(a[0], a[1], a[2]); if (r.added.length) await push(); return r; }
      case 'clipMove': { const r = clips.clipMove(a[0], a[1], a[2], a[3]); if (r.ok) await push(); return r; }
      case 'mlToClip': {   // y như main.js: id -> nguồn do main đổi, rồi đặt vào lưới
        const m = lib.clipSrcs(a[2]), extra = { missing: m.missing, unsupported: m.unsupported, unknown: m.unknown };
        if (!m.srcs.length) return { reason: null, added: [], skipped: 0, full: 0, ...extra };
        const r = clips.clipFillSrcs(a[0], a[1], m.srcs); if (r.reason === null && r.added.length) await push(); return { ...r, ...extra };
      }
      default: return null;
    }
  });
  await page.addInitScript(() => {
    const handlers = {}; window.__emit = (ch, d) => (handlers[ch] || []).forEach(h => h(d));
    const own = ['clipsList', 'getLedDrawer', 'setLedDrawer', 'clipFill', 'clipMove', 'mlToClip'];
    window.__names = {};
    window.ytp = {
      on: (ch, cb) => { (handlers[ch] = handlers[ch] || []).push(cb); return () => {}; }, send: () => {}, pathFor: f => window.__names[f.name] || '',
      call: async (mm, a) => {
        if (mm === 'initial') return { cats: [], favs: [], search: { version: 1, query: '', source: 'tv', results: [], hasMore: false, page: 0, loading: false, error: null } };
        if (mm === 'getMode') return 'FULL'; if (mm === 'bannerInit') return { list: [], cur: null, colors: ['#ffffff'] };
        if (mm === 'sfxList' || mm === 'dlIds') return [];
        if (own.includes(mm)) return window.__main(mm, a || []);
        return null;
      }
    };
  });
  await page.goto('file://' + path.join(__dirname, '..', 'renderer', 'dashboard.html')); await page.waitForTimeout(500);
  await page.evaluate(n => { window.__names = n; }, files);
  const wait = ms => page.waitForTimeout(ms);
  const cell = i => page.locator('#clipGrid [data-slot="' + i + '"]');
  const T = clips.list().tabs[0].id;
  const dropLib = (i, raw, over) => page.evaluate(([i, raw, over]) => {
    const dt = new DataTransfer(); dt.setData('text/x-medialib', raw);
    const el = document.querySelector('#clipGrid [data-slot="' + i + '"]');
    el.dispatchEvent(new DragEvent('dragenter', { bubbles: true, cancelable: true, dataTransfer: dt }));
    const ov = new DragEvent('dragover', { bubbles: true, cancelable: true, dataTransfer: dt }); el.dispatchEvent(ov);
    const hint = el.classList.contains('drop'), prevented = ov.defaultPrevented;
    if (over) return { hint, prevented };
    el.dispatchEvent(new DragEvent('drop', { bubbles: true, cancelable: true, dataTransfer: dt }));
    return { hint, prevented, droppedClass: el.classList.contains('drop') };
  }, [i, raw, over || false]);
  const toast = () => page.locator('#toast').textContent();
  await wait(200);
  assert.equal(await page.locator('#clipGrid .ledcell.empty').count(), 12, 'lưới trống lúc đầu');

  // 1) kéo ngang qua ô: ô nhận (viền gợi ý + cho thả); mục kéo không phải của app thì không nhận
  let r = await dropLib(2, JSON.stringify([ID.a]), true); assert.equal(r.hint, true, 'ô sáng viền gợi ý khi mục thư viện bay qua'); assert.equal(r.prevented, true, 'cho phép thả');
  await page.evaluate(() => { const el = document.querySelector('#clipGrid [data-slot="2"]'); el.dispatchEvent(new DragEvent('dragleave', { bubbles: true })); });
  assert.equal(await cell(2).evaluate(e => e.classList.contains('drop')), false, 'rời ô thì bỏ viền gợi ý');
  const none = await page.evaluate(() => { const dt = new DataTransfer(); dt.setData('text/x-khac', '1'); const el = document.querySelector('#clipGrid [data-slot="2"]'); const ev = new DragEvent('dragover', { bubbles: true, cancelable: true, dataTransfer: dt }); el.dispatchEvent(ev); return { drop: el.classList.contains('drop') }; });
  assert.equal(none.drop, false, 'dữ liệu kéo lạ: ô không nhận');

  // 2) thả một mục vào ô 2: chỉ gửi ID + đúng tab/ô; clip hiện ở ô, không đụng hàng đợi nhạc
  await dropLib(2, JSON.stringify([ID.a])); await wait(250);
  const c1 = calls.filter(c => c[0] === 'mlToClip').pop(); assert.deepEqual(c1[1], [T, 2, [ID.a]], 'gửi tab + chỉ số ô + id mục (không đường dẫn)');
  assert.ok(!JSON.stringify(c1).includes(dir), 'không gửi đường dẫn file');
  assert.equal(await cell(2).locator('.cn').textContent(), 'a', 'ô 2 có clip từ thư viện'); assert.equal(await cell(2).locator('.ci').textContent(), '🎞');
  assert.ok(/Đã thêm 1 clip từ thư viện/.test(await toast()), 'báo: ' + await toast());
  assert.ok(!calls.some(c => c[0] === 'localDrop' || c[0] === 'clipFill'), 'không vào hàng đợi nhạc, không đi đường thả file');

  // 3) thả 2 mục lên ô 5: ô 5 nhận mục đầu, mục sau vào ô trống kế tiếp (6)
  await dropLib(5, JSON.stringify([ID.b, ID.c])); await wait(250);
  assert.equal(await cell(5).locator('.cn').textContent(), 'b'); assert.equal(await cell(5).locator('.ci').textContent(), '🖼'); assert.equal(await cell(6).locator('.cn').textContent(), 'c');
  assert.ok(/Đã thêm 2 clip từ thư viện/.test(await toast()), 'báo 2 clip: ' + await toast());

  // 4) thả lên ô đã có clip: thay clip cũ
  await dropLib(2, JSON.stringify([ID.c])); await wait(250);
  assert.equal(await cell(2).locator('.cn').textContent(), 'c', 'ô 2 bị thay bằng mục thả sau');

  // 5) mục mất file / màu đơn sắc / id không còn: không thêm, báo lý do; trộn với mục tốt thì chỉ thêm mục tốt
  const before = await page.locator('#clipGrid .ledcell.full').count();
  await dropLib(9, JSON.stringify([ID.mat, ID.cam, 'mkhongco'])); await wait(250);
  assert.equal(await page.locator('#clipGrid .ledcell.full').count(), before, 'không có mục dùng được: lưới không đổi');
  let t = await toast(); assert.ok(/Chưa thêm được clip nào/.test(t) && /1 mục mất file/.test(t) && /1 mục chưa dùng được trong lưới/.test(t) && /1 mục không còn trong thư viện/.test(t), 'báo đủ lý do: ' + t);
  await dropLib(9, JSON.stringify([ID.mat, ID.a])); await wait(250);
  assert.equal(await cell(9).locator('.cn').textContent(), 'a'); t = await toast(); assert.ok(/Đã thêm 1 clip từ thư viện · bỏ 1 mục mất file/.test(t), 'báo trộn: ' + t);

  // 6) dữ liệu kéo rác: không lỗi, báo, không gọi main
  const n0 = calls.filter(c => c[0] === 'mlToClip').length;
  for (const raw of ['', 'khong-phai-json', '{"a":1}', '[1,2,{}]', 'null']) { await dropLib(10, raw); await wait(80); }
  assert.equal(calls.filter(c => c[0] === 'mlToClip').length, n0, 'dữ liệu rác không gọi main'); assert.ok(/Không đọc được mục vừa kéo/.test(await toast()));
  assert.equal(await cell(10).evaluate(e => e.classList.contains('empty')), true);
  const many = Array.from({ length: 30 }, (_, k) => 'x' + k);   // 30 id: chỉ 12 đầu được gửi
  await dropLib(10, JSON.stringify(many)); await wait(150); assert.equal(calls.filter(c => c[0] === 'mlToClip').pop()[1][2].length, 12, 'tối đa 12 id mỗi lần');

  // 7) đường cũ vẫn chạy: thả file Explorer vào ô + kéo đổi chỗ giữa hai ô
  await page.evaluate(() => {
    const dt = new DataTransfer(); dt.items.add(new File(['x'], 'c.webm')); const el = document.querySelector('#clipGrid [data-slot="11"]');
    el.dispatchEvent(new DragEvent('dragenter', { bubbles: true, cancelable: true, dataTransfer: dt })); el.dispatchEvent(new DragEvent('dragover', { bubbles: true, cancelable: true, dataTransfer: dt })); el.dispatchEvent(new DragEvent('drop', { bubbles: true, cancelable: true, dataTransfer: dt }));
  }); await wait(250);
  assert.equal(await cell(11).locator('.cn').textContent(), 'c', 'thả file Explorer vào ô vẫn như cũ'); assert.ok(calls.some(c => c[0] === 'clipFill'));
  await page.evaluate(() => { const a = document.querySelector('#clipGrid [data-slot="5"]'), b = document.querySelector('#clipGrid [data-slot="0"]'); const dt = new DataTransfer(); a.dispatchEvent(new DragEvent('dragstart', { bubbles: true, dataTransfer: dt })); b.dispatchEvent(new DragEvent('dragover', { bubbles: true, cancelable: true, dataTransfer: dt })); b.dispatchEvent(new DragEvent('drop', { bubbles: true, cancelable: true, dataTransfer: dt })); a.dispatchEvent(new DragEvent('dragend', { bubbles: true })); }); await wait(250);
  assert.equal(await cell(0).locator('.cn').textContent(), 'b', 'kéo ô đổi chỗ vẫn như cũ'); assert.deepEqual(calls.filter(c => c[0] === 'clipMove').pop()[1], [T, 5, T, 0]);

  // 8) không tràn
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1 || document.documentElement.scrollHeight > innerHeight + 1), false, 'không tràn 1920×1080');
  assert.deepEqual(errors, [], 'không lỗi JS: ' + errors.join(' | '));
  await browser.close(); fs.rmSync(dir, { recursive: true, force: true });
  console.log('U10.2c-3a thả mục thư viện vào ô lưới clip (ô nhận + viền gợi ý · chỉ gửi ID · ô đầu + ô trống kế tiếp · thay clip cũ · mất file/màu/không còn thì báo · dữ liệu rác · không vào hàng đợi nhạc · thả file Explorer và kéo đổi chỗ vẫn như cũ · không tràn): đạt');
})().catch(e => { console.error(e); process.exit(1); });
