'use strict';
// U2.2 (Chromium thật) — thanh "Dự án: tên *" + nút Mới / Lưu / Mở trên thanh trên (FULL/SMIX), main giả.
// Kiểm: KARAOKE không thấy thanh (R1) và không hỏi projectState định kỳ; FULL/SMIX thấy; tên + dấu * theo projectState; sự kiện project-state cập nhật ngay;
// Mới/Lưu/Mở gọi đúng projectNew/projectSave/projectOpen (không tham số), dùng state main trả kèm để đổi dấu * ngay; thông báo đúng (Đã tạo dự án mới…, huỷ = im lặng);
// bấm dồn khi đang chạy chỉ gọi một lệnh; Ctrl+S/Ctrl+O vẫn chạy; tên dài bị cắt mà không đẩy nút ra ngoài; không lỗi JS.
require('./_them-menu');
const path = require('path'), assert = require('assert');
const { chromium } = require('playwright');

(async () => {
  const browser = await chromium.launch(), errors = [], calls = [];
  const page = await browser.newPage({ viewport: { width: 1920, height: 1080 } });
  page.on('pageerror', e => errors.push(String(e))); page.on('dialog', d => { errors.push('dialog: ' + d.message()); d.dismiss(); });
  let mode = 'KARAOKE', st = { name: 'Dự án mới', dirty: false }, next = null, delay = 0, stateCalls = 0;
  await page.exposeFunction('__main', async (m, a) => {
    if (m === 'projectState') { stateCalls++; return st; }
    if (['projectNew', 'projectSave', 'projectOpen'].includes(m)) { calls.push([m, a]); if (delay) await new Promise(r => setTimeout(r, delay)); const r = next; if (r && r.state) st = r.state; return r; }
    return null;
  });
  await page.addInitScript(() => {
    const handlers = {}; window.__sends = [];
    window.__emit = (ch, d) => (handlers[ch] || []).forEach(h => h(d));
    window.ytp = {
      on: (ch, cb) => { (handlers[ch] = handlers[ch] || []).push(cb); return () => {}; }, send: (ch, d) => { window.__sends.push([ch, d]); },
      call: async (m, a) => {
        if (m === 'initial') return { cats: [], favs: [], search: { version: 1, query: '', source: 'tv', results: [], hasMore: false, page: 0, loading: false, error: null } };
        if (m === 'getMode') return window.__mode || 'KARAOKE'; if (m === 'bannerInit') return { list: [], cur: null, colors: ['#ffffff'] }; if (m === 'sfxList' || m === 'dlIds') return [];
        if (m === 'getLedDrawer') return true;
        if (['projectNew', 'projectSave', 'projectOpen', 'projectRecent', 'projectState'].includes(m)) return window.__main(m, a || []);
        return null;
      }
    };
  });
  await page.goto('file://' + path.join(__dirname, '..', 'renderer', 'dashboard.html')); await page.waitForTimeout(500);
  const wait = ms => page.waitForTimeout(ms), vis = sel => page.locator(sel).isVisible();
  const toastText = async () => { const t = page.locator('#toast'); return (await t.isVisible()) ? await t.textContent() : ''; };
  const clearToast = () => page.evaluate(() => { const t = document.getElementById('toast'); t.hidden = true; t.textContent = ''; });
  const setMode = async m => { mode = m; await page.evaluate(x => { window.__mode = x; window.__emit('mode', x); }, m); await wait(150); };

  // 1) KARAOKE: không thấy thanh, không hỏi projectState định kỳ
  assert.equal(await vis('#projBar'), false, 'KARAOKE: không có thanh dự án (R1)');
  stateCalls = 0; await wait(3000); assert.equal(stateCalls, 0, 'KARAOKE: không hỏi projectState');

  // 2) FULL: thấy thanh, tên mặc định, chưa có dấu *
  await setMode('FULL'); assert.equal(await vis('#projBar'), true, 'FULL thấy thanh dự án');
  assert.equal(await page.locator('#projNameTxt').textContent(), 'Dự án mới'); assert.equal(await vis('#projStar'), false, 'đang sạch: không có dấu *');
  for (const id of ['projNew', 'projSave', 'projOpen']) assert.equal(await vis('#' + id), true, id);
  assert.deepEqual(await page.$$eval('#projBar .dpbtn', ns => ns.map(n => n.textContent)), ['Mới', 'Lưu', 'Mở']);
  assert.ok((await page.locator('#projName').getAttribute('title')).includes('đã lưu'));

  // 3) main đổi trạng thái: hỏi định kỳ (≤ 2.5 s) hoặc nhận sự kiện project-state
  st = { name: 'Tiệc cưới', dirty: true }; await wait(3000);
  assert.equal(await page.locator('#projNameTxt').textContent(), 'Tiệc cưới'); assert.equal(await vis('#projStar'), true, 'dirty: có dấu *');
  assert.ok((await page.locator('#projName').getAttribute('title')).includes('chưa lưu'));
  await page.evaluate(() => window.__emit('project-state', { name: 'Đã lưu rồi', dirty: false })); await wait(80);
  assert.equal(await page.locator('#projNameTxt').textContent(), 'Đã lưu rồi'); assert.equal(await vis('#projStar'), false, 'sự kiện project-state cập nhật ngay');
  await page.evaluate(() => window.__emit('project-state', { name: 5, dirty: 'x' })); await wait(50); assert.equal(await page.locator('#projNameTxt').textContent(), 'Đã lưu rồi', 'dữ liệu lạ bị bỏ');

  // 4) Mới: gọi projectNew không tham số, thông báo, dấu * đổi theo state trả kèm
  st = { name: 'A', dirty: true }; await page.evaluate(() => window.__emit('project-state', { name: 'A', dirty: true }));
  calls.length = 0; next = { ok: true, name: 'Dự án mới', isNew: true, undo: true, counts: {}, state: { name: 'Dự án mới', dirty: false } }; await clearToast();
  await page.click('#projNew'); await wait(200);
  assert.deepEqual(calls, [['projectNew', []]]); assert.equal(await toastText(), 'Đã tạo dự án mới (trống). Hoàn tác được trong Cài đặt → Dự án');
  assert.equal(await page.locator('#projNameTxt').textContent(), 'Dự án mới'); assert.equal(await vis('#projStar'), false);
  // Mới bị Cancel ở hộp hỏi (main): im lặng, giữ nguyên dấu *
  st = { name: 'B', dirty: true }; await page.evaluate(() => window.__emit('project-state', { name: 'B', dirty: true }));
  calls.length = 0; next = { ok: false, reason: 'CANCEL', state: { name: 'B', dirty: true } }; await clearToast();
  await page.click('#projNew'); await wait(200); assert.equal(await toastText(), '', 'Cancel: không báo gì'); assert.equal(await vis('#projStar'), true, 'vẫn chưa lưu');
  // Yes nhưng lưu lỗi: báo lỗi ghi file
  calls.length = 0; next = { ok: false, reason: 'WRITE', stage: 'save', state: { name: 'B', dirty: true } }; await clearToast();
  await page.click('#projNew'); await wait(200); assert.equal(await toastText(), 'Không ghi được file (kiểm tra thư mục, quyền ghi, ổ đĩa đầy)');

  // 5) Lưu / Mở
  calls.length = 0; next = { ok: true, path: 'C:\\a.ytp.json', name: 'Tiệc cưới', bytes: 20480, counts: {}, state: { name: 'Tiệc cưới', dirty: false } }; await clearToast();
  await page.click('#projSave'); await wait(200);
  assert.deepEqual(calls, [['projectSave', []]]); assert.equal(await toastText(), 'Đã lưu dự án «Tiệc cưới» (20 KB)'); assert.equal(await page.locator('#projNameTxt').textContent(), 'Tiệc cưới'); assert.equal(await vis('#projStar'), false);
  calls.length = 0; next = { ok: true, name: 'B', droppedTotal: 0, counts: {}, state: { name: 'B', dirty: false } }; await clearToast();
  await page.click('#projOpen'); await wait(200); assert.deepEqual(calls, [['projectOpen', []]]); assert.equal(await toastText(), 'Đã mở dự án «B»'); assert.equal(await page.locator('#projNameTxt').textContent(), 'B');

  // 6) bấm dồn khi lệnh đang chạy: chỉ một lệnh
  calls.length = 0; delay = 400; next = { ok: false, reason: 'CANCEL', state: { name: 'B', dirty: false } };
  await page.click('#projNew'); await page.click('#projOpen', { force: true }); await page.click('#projSave', { force: true }); await wait(700); delay = 0;
  assert.equal(calls.length, 1, 'bấm dồn: chỉ một lệnh được gọi'); assert.equal(calls[0][0], 'projectNew');

  // 7) Ctrl+S / Ctrl+O vẫn chạy (FULL) — dùng cùng đường projectRun
  calls.length = 0; next = { ok: false, reason: 'CANCEL', state: { name: 'B', dirty: false } };
  await page.keyboard.press('Control+s'); await wait(150); await page.keyboard.press('Control+o'); await wait(150);
  assert.deepEqual(calls.map(c => c[0]), ['projectSave', 'projectOpen']);

  // 8) SMIX cũng thấy; tên dài bị cắt, 3 nút vẫn nằm trong khung 1920
  await setMode('SMIX'); assert.equal(await vis('#projBar'), true, 'SMIX thấy thanh dự án');
  await page.evaluate(() => window.__emit('project-state', { name: 'Tên dự án rất rất dài ' + 'x'.repeat(80), dirty: true })); await wait(80);
  const box = await page.locator('#projOpen').boundingBox(); assert.ok(box && box.x + box.width <= 1920, 'nút Mở không bị đẩy ra ngoài màn');
  const nb = await page.locator('#projName').boundingBox(); assert.ok(nb.width <= 260, 'tên dài bị giới hạn bề rộng: ' + nb.width);
  assert.equal(await vis('#projStar'), true, 'dấu * vẫn thấy khi tên dài');

  // 9) quay về KARAOKE: ẩn lại (R1)
  await setMode('KARAOKE'); assert.equal(await vis('#projBar'), false);

  assert.deepEqual(errors, [], 'không lỗi JS: ' + errors.join(' | '));
  await browser.close(); void mode;
  console.log('project-dirty-ui-test: OK');
})().catch(e => { console.error('THẤT BẠI:', e); process.exit(1); });
