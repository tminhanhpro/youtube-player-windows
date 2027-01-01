'use strict';
// U8.2 (Chromium thật + main/clips.js THẬT làm bộ não giả) — hộp «⚙ Cài đặt nguồn», tab Chung:
// nút ⚙ trên ô · nhãn loại · tên · nhóm màu (chấm trên ô) · «bấm chuột vào ô thì» (Preview/Lên LED/Cut) · phím tắt giữ GO trừ khi chọn Lên LED/Cut ·
// khung hình · âm lượng riêng (gửi giá trị cuối) · Lặp/Tiếng · mẫu/nền động không có ô thừa · Esc/Xong · tự lưu · không tràn 1920×1080.
const path = require('path'), fs = require('fs'), os = require('os'), assert = require('assert');
const { chromium } = require('playwright');
const { Clips } = require('../main/clips');

(async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'clipsrcui-'));
  const mk = n => { const p = path.join(dir, n); fs.writeFileSync(p, 'x'); return p; };
  const files = { vid: mk('a.mp4'), img: mk('b.png') };
  const m = {}; const clips = new Clips({ get: (k, d) => (m[k] === undefined ? d : m[k]), set: (k, v) => { m[k] = JSON.parse(JSON.stringify(v)); } });
  const tabId = clips.list().tabs[0].id;
  clips.clipSet(tabId, 0, { type: 'local', file: files.vid, name: 'Clip video' });
  clips.clipSet(tabId, 1, { type: 'image', file: files.img, name: 'Clip ảnh' });
  clips.clipSet(tabId, 2, { type: 'fx', fxId: 'wave', name: 'Nền sóng' });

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
      case 'clipTake': return true;
      default: return null;
    }
  });
  await page.addInitScript(() => {
    const handlers = {};
    window.__emit = (ch, d) => (handlers[ch] || []).forEach(h => h(d));
    const own = ['clipsList', 'getLedDrawer', 'setLedDrawer', 'clipUpdate', 'clipTake'];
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
  const vis = sel => page.locator(sel).isVisible();
  const clipNow = i => clips.list().tabs[0].slots[i];
  const takes = () => calls.filter(c => c[0] === 'clipTake').map(c => c[1][1]);
  const updates = () => calls.filter(c => c[0] === 'clipUpdate').map(c => c[1][2]);
  const overflow = () => page.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1 || document.documentElement.scrollHeight > innerHeight + 1);

  // 1) mỗi ô có clip có nút ⚙ (ô trống thì không); mặt ô vẫn là «soi trước» như cũ
  await wait(200);
  assert.equal(await page.locator('#clipGrid .ledcell.full').count(), 3);
  assert.equal(await page.locator('#clipGrid .ledcell.full .csrc').count(), 3, 'mỗi ô clip có nút ⚙');
  assert.equal(await page.locator('#clipGrid .ledcell.empty .csrc').count(), 0);
  const sb = await cell(0).locator('.csrc').boundingBox(); assert.ok(sb && sb.width >= 24 && sb.height >= 24, 'nút ⚙ đủ lớn để bấm (' + JSON.stringify(sb) + ')');
  await cell(0).locator('.cface').click(); await wait(80);
  assert.deepEqual(takes(), ['preview'], 'chưa chỉnh gì: bấm mặt ô = soi trước (như cũ)');

  // 2) mở hộp: nhãn loại + đủ ô cho Video
  await cell(0).locator('.csrc').click(); await wait(150);
  assert.equal(await vis('.dlg.clipsrc'), true, 'hộp mở'); assert.equal(await page.locator('.clipsrc .cs-type').textContent(), 'Video');
  assert.equal(await page.locator('.clipsrc .cs-tab').count(), 6, 'U8.5/U10.3c/U10.4c: tab Chung + Màu sắc + Vị trí & cắt + Tách phông + Cắt đầu–cuối + Phát kèm (clip Video)'); assert.equal(await page.locator('.clipsrc .cs-tab').first().textContent(), 'Chung');
  assert.equal(await page.locator('#csName').inputValue(), 'Clip video');
  for (const sel of ['#csVol', '#csLoop', '#csAudio', '.cs-tags', '[aria-label="Khung hình"]', '[aria-label="Bấm chuột / phím tắt vào ô thì"]']) assert.equal(await page.locator('.clipsrc ' + sel).count(), 1, 'có ' + sel);
  assert.equal(await page.locator('.cs-tag').count(), 8, 'không nhóm + 7 màu');
  assert.equal(await overflow(), false, 'hộp mở không tràn 1920×1080');
  assert.equal(await page.evaluate(() => document.getElementById('modal').getBoundingClientRect().width >= innerWidth - 2), true);
  assert.equal(await page.evaluate(() => { const b = document.querySelector('.dlg.clipsrc').getBoundingClientRect(); return b.top >= 0 && b.bottom <= innerHeight; }), true, 'hộp nằm gọn trong màn hình');

  // 3) tên: lưu khi Enter; trống thì giữ tên cũ và báo
  await page.fill('#csName', 'Video mở màn'); await page.press('#csName', 'Enter'); await wait(200);
  assert.equal(clipNow(0).name, 'Video mở màn', 'tên đã lưu'); assert.equal(await cell(0).locator('.cn').textContent(), 'Video mở màn', 'ô cập nhật tên');
  assert.equal(await vis('.dlg.clipsrc'), true, 'Enter ở ô tên không đóng hộp');
  await page.fill('#csName', '   '); await page.press('#csName', 'Enter'); await wait(150);
  assert.equal(clipNow(0).name, 'Video mở màn', 'tên trống không được lưu'); assert.equal(await page.locator('#csName').inputValue(), 'Video mở màn');

  // 4) nhóm màu: chọn → lưu + chấm màu trên ô; chọn «không nhóm» → khoá bị gỡ khỏi dữ liệu
  await page.click('.cs-tag[data-n="5"]'); await wait(200);
  assert.equal(clipNow(0).tag, 5); assert.equal(await page.locator('.cs-tag[data-n="5"]').getAttribute('aria-checked'), 'true');
  assert.equal(await page.locator('.cs-tag[aria-checked=true]').count(), 1);
  assert.equal(await cell(0).locator('.ctg').count(), 1, 'ô có chấm nhóm màu'); assert.equal(await cell(0).locator('.ctg').evaluate(e => getComputedStyle(e).backgroundColor), 'rgb(30, 136, 229)');
  await page.click('.cs-tag[data-n="0"]'); await wait(200);
  assert.equal('tag' in clipNow(0), false, 'không nhóm = không ghi khoá (clip y như cũ)'); assert.equal(await cell(0).locator('.ctg').count(), 0);

  // 5) khung hình: 3 kiểu, lưu; về «Lấp đầy» thì gỡ khoá
  await page.click('[aria-label="Khung hình"] [data-v="contain"]'); await wait(150); assert.equal(clipNow(0).fit, 'contain');
  await page.click('[aria-label="Khung hình"] [data-v="stretch"]'); await wait(150); assert.equal(clipNow(0).fit, 'stretch');
  assert.equal(await page.locator('[aria-label="Khung hình"] [aria-checked=true]').getAttribute('data-v'), 'stretch');
  await page.click('[aria-label="Khung hình"] [data-v="cover"]'); await wait(150); assert.equal('fit' in clipNow(0), false);

  // 6) âm lượng riêng: kéo nhiều bước chỉ gửi giá trị cuối (một lần)
  const before = updates().length;
  await page.evaluate(() => { const r = document.getElementById('csVol'); for (const v of [90, 70, 50, 30]) { r.value = String(v); r.dispatchEvent(new Event('input', { bubbles: true })); } });
  assert.equal(await page.locator('.cs-vo').textContent(), '30%', 'số hiện ngay'); await wait(500);
  const vu = updates().slice(before).filter(p => 'vol' in p); assert.deepEqual(vu, [{ vol: 30 }], 'chỉ gửi giá trị cuối');
  assert.equal(clipNow(0).vol, 30);
  // kéo rồi đóng ngay: không mất (gửi nốt khi đóng)
  await page.evaluate(() => { const r = document.getElementById('csVol'); r.value = '60'; r.dispatchEvent(new Event('input', { bubbles: true })); });
  await page.keyboard.press('Escape'); await wait(300);
  assert.equal(clipNow(0).vol, 60, 'đóng hộp khi đang kéo vẫn lưu');
  assert.equal(await vis('.dlg.clipsrc'), false, 'Esc đóng hộp');

  // 7) Lặp / Tiếng
  await cell(0).locator('.csrc').click(); await wait(150);
  assert.equal(await page.locator('#csLoop').getAttribute('aria-checked'), 'true'); assert.equal(await page.locator('#csAudio').getAttribute('aria-checked'), 'false');
  await page.click('#csLoop'); await wait(150); assert.equal(clipNow(0).loop, false); assert.equal(await page.locator('#csLoop').getAttribute('aria-checked'), 'false');
  await page.click('#csAudio'); await wait(150); assert.equal(clipNow(0).audio, true);
  await page.click('#csLoop'); await page.click('#csAudio'); await wait(200);
  assert.equal(clipNow(0).loop, true); assert.equal(clipNow(0).audio, false);

  // 8) «bấm chuột / phím tắt vào ô thì»
  await page.click('[aria-label="Bấm chuột / phím tắt vào ô thì"] [data-v="live"]'); await wait(150); assert.equal(clipNow(0).onClick, 'live');
  await page.click('#csDone'); await wait(150); assert.equal(await vis('.dlg.clipsrc'), false, 'Xong đóng hộp');
  calls.length = 0;
  await cell(0).locator('.cface').click(); await wait(100); assert.deepEqual(takes(), ['live'], 'Lên LED: bấm mặt ô = Quick Play');
  await page.mouse.move(2, 2); await wait(60);
  assert.ok((await cell(0).locator('.cface').getAttribute('title') || '').includes('Quick Play'), 'tooltip nói rõ');
  calls.length = 0; await page.keyboard.press('Alt+Digit1'); await wait(100); assert.deepEqual(takes(), ['live'], 'phím tắt: Lên LED');
  await cell(0).locator('.csrc').click(); await wait(150);
  await page.click('[aria-label="Bấm chuột / phím tắt vào ô thì"] [data-v="cut"]'); await wait(150); await page.click('#csDone'); await wait(100);
  calls.length = 0; await cell(0).locator('.cface').click(); await page.keyboard.press('Alt+Digit1'); await wait(100); assert.deepEqual(takes(), ['cut', 'cut'], 'Cut: chuột + phím');
  await cell(0).locator('.csrc').click(); await wait(150);
  await page.click('[aria-label="Bấm chuột / phím tắt vào ô thì"] [data-v="preview"]'); await wait(150); await page.click('#csDone'); await wait(100);
  assert.equal('onClick' in clipNow(0), false, 'về mặc định = gỡ khoá');
  calls.length = 0; await cell(0).locator('.cface').click(); await page.keyboard.press('Alt+Digit1'); await wait(100);
  assert.deepEqual(takes(), ['preview', 'preview'], 'mặc định: chuột và phím tắt đều đưa lên Preview (S4.6)');

  // 9) ảnh: chỉ khung hình; nền động: không có khung hình/âm lượng/lặp/tiếng
  await cell(1).locator('.csrc').click(); await wait(150);
  assert.equal(await page.locator('.clipsrc .cs-type').textContent(), 'Ảnh');
  assert.equal(await page.locator('[aria-label="Khung hình"]').count(), 1); assert.equal(await page.locator('#csVol, #csLoop, #csAudio').count(), 0, 'ảnh không có âm lượng/lặp/tiếng');
  await page.keyboard.press('Escape'); await wait(100);
  await cell(2).locator('.csrc').click(); await wait(150);
  assert.equal(await page.locator('.clipsrc .cs-type').textContent(), 'Nền động');
  assert.equal(await page.locator('[aria-label="Khung hình"], #csVol, #csLoop, #csAudio').count(), 0, 'nền động không có ô thừa');
  assert.equal(await page.locator('#csName').count(), 1); assert.equal(await page.locator('.cs-tag').count(), 8); assert.equal(await page.locator('[aria-label="Bấm chuột / phím tắt vào ô thì"]').count(), 1);
  await page.keyboard.press('Escape'); await wait(100);

  // 10) đang mở hộp: phím tắt Alt+số bị chặn (không GO nhầm); đóng xong chạy lại bình thường; focus về nút ⚙
  await cell(0).locator('.csrc').click(); await wait(150); calls.length = 0;
  await page.keyboard.press('Alt+Digit1'); await wait(100); assert.deepEqual(takes(), [], 'hộp mở: Alt+số không chạy clip');
  await page.keyboard.press('Escape'); await wait(150);
  assert.equal(await page.evaluate(() => document.activeElement && document.activeElement.className), 'csrc nav', 'đóng xong focus về nút ⚙');
  await page.keyboard.press('Alt+Digit1'); await wait(100); assert.deepEqual(takes(), ['preview'], 'đóng hộp: Alt+số chạy lại');

  // 11) nạp lại dữ liệu cũ (không có khoá mới): hộp hiện mặc định
  const old = clips.list().tabs[0].slots[1]; assert.equal(['fit', 'vol', 'tag', 'onClick'].some(k => k in old), false, 'clip chưa chỉnh không có khoá mới');
  assert.deepEqual(errors, [], 'không lỗi trang: ' + errors.join(' | '));
  await browser.close();
  console.log('clipsrc-ui-test OK');
})().catch(e => { console.error(e); process.exit(1); });
