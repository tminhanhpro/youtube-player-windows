'use strict';
// GĐ11.6 — trang remote trên điện thoại theo chế độ giao diện (server thật + trang web thật trong Chromium).
const os = require('os'), path = require('path'), fs = require('fs'), assert = require('assert');
const { chromium } = require('playwright');
const { Store, Settings } = require('../main/store');
const { Controller } = require('../main/controller');
const { KaraokeServer } = require('../main/server');
const { createModeApi } = require('../main/modes');

(async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'moder-'));
  const store = new Store(dir), settings = new Settings(store);
  settings.seedAutoplay = false;
  const ctl = new Controller(settings, store, path.join(__dirname, '..', 'main', 'seed.json'));
  const sent = [], modeApi = createModeApi(settings, m => sent.push(m));
  const srv = new KaraokeServer({ ctl, settings, store, modeApi, webDir: path.join(__dirname, '..', 'web'), uiDir: path.join(__dirname, '..', 'renderer') });
  const port = await srv.listen(); ctl.start();
  ctl.add('aaaaaaaaaaa', 'A', '', 100, 'u', 'end', false); ctl.add('bbbbbbbbbbb', 'B', '', 100, 'u', 'end', false);
  const base = 'http://127.0.0.1:' + port;

  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 390, height: 780 }, isMobile: true, hasTouch: true }), errors = [];
  page.on('pageerror', e => errors.push(String(e)));
  await page.setExtraHTTPHeaders({ authorization: 'Bearer ' + settings.token });
  await page.goto(base + '/'); await page.waitForTimeout(900);

  const st = () => page.evaluate(() => ({
    cls: [...document.body.classList].filter(c => c.startsWith('m-')), data: document.body.getAttribute('data-mode'),
    vis: ['led-only', 'full-only', 'kmix-only'].map(c => { const e = document.getElementById('t-' + c); return !!e && e.getBoundingClientRect().width > 0 && getComputedStyle(e).display !== 'none'; })
  }));
  // phần tử thử (giống test của dashboard): hiện được khi không bị CSS chế độ ẩn
  await page.evaluate(() => {
    for (const c of ['led-only', 'full-only', 'kmix-only']) { const d = document.createElement('div'); d.id = 't-' + c; d.className = c; d.style.cssText = 'position:fixed;left:10px;bottom:10px;width:40px;height:20px;display:block'; d.textContent = c; document.body.appendChild(d); }
  });
  let s = await st();
  assert.deepEqual(s, { cls: ['m-karaoke'], data: 'KARAOKE', vis: [false, false, false] }, 'mở trang: KARAOKE, không thấy gì của LED');

  const wait = async (fn, ms = 2500) => { const t0 = Date.now(); while (Date.now() - t0 < ms) { s = await st(); if (fn(s)) return s; await page.waitForTimeout(100); } return s; };
  const nodes = () => page.evaluate(() => [...document.querySelectorAll('*')].filter(e => !e.id.startsWith('t-')).length);
  await page.waitForTimeout(1500);   // đợi trang vẽ xong danh sách lần đầu rồi mới đếm
  const n0 = await nodes();

  // đổi chế độ ở "máy tính": điện thoại theo sau trong lần hỏi trạng thái kế tiếp (~1 giây)
  modeApi.set('FULL'); s = await wait(x => x.data === 'FULL');
  assert.deepEqual(s, { cls: ['m-full'], data: 'FULL', vis: [true, true, false] }, 'FULL: thấy .led-only và .full-only');
  modeApi.set('SMIX'); s = await wait(x => x.data === 'SMIX');
  assert.deepEqual(s, { cls: ['m-kmix'], data: 'SMIX', vis: [true, false, true] }, 'SMIX: thấy .led-only và .kmix-only');
  modeApi.set('KARAOKE'); s = await wait(x => x.data === 'KARAOKE');
  assert.deepEqual(s, { cls: ['m-karaoke'], data: 'KARAOKE', vis: [false, false, false] }, 'về KARAOKE: ẩn hết');
  assert.equal(await nodes(), n0, 'đổi chế độ không thêm/xoá phần tử nào của trang');

  // đổi từ chính điện thoại qua POST /api/mode: máy tính được báo, trang cập nhật
  const before = JSON.stringify(ctl.snapshot().queue.map(i => i.itemId));
  const r = await page.evaluate(async () => (await fetch('/api/mode', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ mode: 'FULL' }) })).json());
  assert.deepEqual(r, { mode: 'FULL' });
  s = await wait(x => x.data === 'FULL'); assert.deepEqual(s.cls, ['m-full']);
  assert.equal(sent.pop(), 'FULL', 'máy tính được báo qua modeApi (broadcast kênh mode)');
  assert.equal(JSON.stringify(ctl.snapshot().queue.map(i => i.itemId)), before, 'R11: hàng đợi không đổi');

  // trang vẫn đủ tab/nút cũ ở mọi chế độ
  for (const m of ['KARAOKE', 'FULL', 'SMIX']) {
    modeApi.set(m); await wait(x => x.data === m);
    for (const id of ['tab-search', 'tab-queue', 'tab-favs', 'btn-menu']) assert.equal(await page.locator('#' + id).isVisible(), true, id + ' vẫn hiện ở ' + m);
  }

  // mở trang khi cài đặt đã là SMIX: không chớp KARAOKE quá lâu (đọc /api/mode ngay lúc khởi động)
  modeApi.set('SMIX');
  const p2 = await browser.newPage({ viewport: { width: 390, height: 780 }, isMobile: true });
  await p2.setExtraHTTPHeaders({ authorization: 'Bearer ' + settings.token });
  await p2.goto(base + '/'); await p2.waitForFunction(() => document.body.getAttribute('data-mode') === 'SMIX', null, { timeout: 2500 });
  assert.deepEqual(await p2.evaluate(() => [...document.body.classList].filter(c => c.startsWith('m-'))), ['m-kmix']);

  assert.deepEqual(errors, [], errors.join('|'));
  await browser.close(); srv.close();
  console.log('Remote điện thoại theo chế độ giao diện (đọc, đổi từ hai phía, không đụng hàng đợi): giao diện đạt');
  process.exit(0);
})().catch(e => { console.error(e); process.exit(1); });
