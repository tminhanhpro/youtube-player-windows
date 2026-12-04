'use strict';
// GĐ20.2 (Chromium thật) — mục "Dự án" trong menu ⚙ của Bàn LED: bấm Lưu/Mở gọi đúng lệnh (projectSave / projectOpen), menu đóng lại,
// thông báo đúng cho mọi kết quả (đã lưu/mở, huỷ = im lặng, từng lý do lỗi), không phát sinh lệnh trình phát, mở xong thì dòng "Thông tin lễ cưới" đọc lại,
// KARAOKE không thấy (R1), không lỗi JS.
const path = require('path'), assert = require('assert');
const { chromium } = require('playwright');

(async () => {
  const browser = await chromium.launch(), errors = [], calls = [];
  const page = await browser.newPage({ viewport: { width: 1920, height: 1080 } });
  page.on('pageerror', e => errors.push(String(e))); page.on('dialog', d => { errors.push('dialog: ' + d.message()); d.dismiss(); });
  let next = null, event = {};
  await page.exposeFunction('__main', async (m, a) => {
    if (m !== 'projectRecent') calls.push(m);   // 20.5: danh sách gần đây hỏi thêm sau Lưu/Mở, không tính vào các lệnh được kiểm
    switch (m) {
      case 'projectSave': case 'projectOpen': { const r = next; if (r === 'THROW') throw new Error('x'); return r; }
      case 'tplEventGet': return { event };
      default: return null;
    }
  });
  await page.addInitScript(() => {
    const handlers = {}; window.__sends = [];
    window.__emit = (ch, d) => (handlers[ch] || []).forEach(h => h(d));
    window.ytp = {
      on: (ch, cb) => { (handlers[ch] = handlers[ch] || []).push(cb); return () => {}; }, send: (ch, d) => { window.__sends.push([ch, d]); },
      call: async (m, a) => {
        if (m === 'initial') return { cats: [], favs: [], search: { version: 1, query: '', source: 'tv', results: [], hasMore: false, page: 0, loading: false, error: null } };
        if (m === 'getMode') return 'FULL'; if (m === 'bannerInit') return { list: [], cur: null, colors: ['#ffffff'] }; if (m === 'sfxList' || m === 'dlIds') return [];
        if (m === 'getLedDrawer') return true;
        if (['projectSave', 'projectOpen', 'projectRecent', 'tplEventGet'].includes(m)) return window.__main(m, a || []);
        return null;
      }
    };
  });
  await page.goto('file://' + path.join(__dirname, '..', 'renderer', 'dashboard.html')); await page.waitForTimeout(500);
  const wait = ms => page.waitForTimeout(ms), vis = sel => page.locator(sel).isVisible();
  const toastText = async () => { const t = page.locator('#toast'); return (await t.isVisible()) ? await t.textContent() : ''; };
  async function run(btn, result) {   // mở ⚙, bấm nút, trả chữ thông báo
    next = result; calls.length = 0; await page.evaluate(() => { const t = document.getElementById('toast'); t.hidden = true; t.textContent = ''; });
    await page.click('#ledGear'); await wait(60); assert.equal(await vis('#ledOpts'), true);
    await page.click(btn); await wait(150); assert.equal(await vis('#ledOpts'), false, 'bấm xong thì menu ⚙ đóng');
    return toastText();
  }

  // 1) có 2 mục trong ⚙, nằm trong nhóm "Dự án", không thêm nút nào ra ngoài (R2)
  assert.equal(await page.locator('#ledOpts [role=group][aria-label="Dự án"] .mitem').count(), 4, 'Lưu, Mở, Hoàn tác (20.4, ẩn khi chưa có bản sao lưu) và công tắc "Lưu kèm file" (20.3)'); assert.equal(await page.locator('#ledProjSave').textContent(), 'Lưu dự án…'); assert.equal(await page.locator('#ledProjOpen').textContent(), 'Mở dự án…');
  assert.ok((await page.locator('#ledProjSave').getAttribute('title')).includes('.ytp.json') && (await page.locator('#ledProjOpen').getAttribute('title')).includes('hỏi xác nhận'), 'tooltip nói rõ việc sẽ làm');
  // 2) Lưu: gọi projectSave, báo tên + dung lượng (làm tròn lên ít nhất 1 KB)
  assert.equal(await run('#ledProjSave', { ok: true, path: 'C:\\a.ytp.json', name: 'Tiệc cưới', bytes: 20480, counts: {} }), 'Đã lưu dự án «Tiệc cưới» (20 KB)'); assert.deepEqual(calls, ['projectSave']);
  assert.equal(await run('#ledProjSave', { ok: true, path: 'C:\\a.ytp.json', name: 'Nhỏ', bytes: 90, counts: {} }), 'Đã lưu dự án «Nhỏ» (1 KB)');
  // 3) Mở: gọi projectOpen, báo tên (+ số mục sai nếu có)
  assert.equal(await run('#ledProjOpen', { ok: true, name: 'Tiệc cưới', droppedTotal: 0, counts: {} }), 'Đã mở dự án «Tiệc cưới»'); assert.deepEqual(calls, ['projectOpen']);
  assert.equal(await run('#ledProjOpen', { ok: true, name: 'X', droppedTotal: 3, counts: {} }), 'Đã mở dự án «X», bỏ 3 mục sai');
  // 4) huỷ = im lặng; từng lý do lỗi; lỗi gọi lệnh
  assert.equal(await run('#ledProjSave', { ok: false, reason: 'CANCEL' }), '', 'huỷ: không báo gì'); assert.equal(await run('#ledProjOpen', { ok: false, reason: 'CANCEL' }), '');
  const msgs = { BUSY: 'Đang lưu/mở dự án, đợi một chút', WRITE: 'Không ghi được file (kiểm tra thư mục, quyền ghi, ổ đĩa đầy)', READ: 'Không đọc được file', BAD_JSON: 'File hỏng, không đọc được', NOT_PROJECT: 'Đây không phải file dự án SLED Control Center', VERSION: 'File dự án của phiên bản khác, bản này chưa đọc được' };
  for (const k of Object.keys(msgs)) assert.equal(await run('#ledProjOpen', { ok: false, reason: k }), msgs[k], k);
  assert.equal(await run('#ledProjSave', { ok: false, reason: 'TOO_BIG' }), 'Dự án lớn hơn 5 MB, không lưu được'); assert.equal(await run('#ledProjOpen', { ok: false, reason: 'TOO_BIG' }), 'File lớn hơn 5 MB, không mở');
  assert.equal(await run('#ledProjOpen', { ok: false, reason: 'LA' }), 'Không thực hiện được, thử lại'); assert.equal(await run('#ledProjOpen', 'THROW'), 'Không thực hiện được, thử lại', 'lệnh ném lỗi: báo chung, không vỡ giao diện'); assert.equal(await run('#ledProjOpen', null), 'Không thực hiện được, thử lại');
  // 5) bàn phím: Enter trên nút chạy được; Escape trả focus
  next = { ok: true, path: 'x', name: 'K', bytes: 2048, counts: {} }; calls.length = 0; await page.click('#ledGear'); await page.focus('#ledProjSave'); await page.keyboard.press('Enter'); await wait(150); assert.deepEqual(calls, ['projectSave']);
  // 6) mở dự án xong (tiến trình chính báo project-applied): dòng phụ Thông tin lễ cưới đọc lại
  event = { chuRe: 'Nam', coDau: 'Lan', ngay: '2026-12-20' }; await page.evaluate(() => window.__emit('project-applied', { name: 'x' })); await wait(150);
  assert.equal(await page.locator('#ledTplEventSub').textContent(), 'Nam & Lan · 20/12/2026', 'dòng phụ cập nhật theo dự án vừa mở');
  event = {}; await page.evaluate(() => window.__emit('project-applied', { name: 'y' })); await wait(150); assert.ok((await page.locator('#ledTplEventSub').textContent()).startsWith('Nhập một lần'), 'dự án không có thông tin lễ: về dòng mặc định');
  // 7) không lệnh trình phát nào; KARAOKE không thấy menu (R1)
  assert.equal(await page.evaluate(() => window.__sends.filter(m => m[0] === 'player-event' && m[1].kind !== 'pos').length), 0, 'Lưu/Mở dự án không đụng nhạc');
  await page.evaluate(() => window.__emit('mode', 'KARAOKE')); await wait(200); assert.equal(await vis('#ledProjSave'), false); assert.equal(await vis('#ledDrawer'), false);
  assert.deepEqual(errors, [], 'không lỗi JS: ' + errors.join(' | '));
  await browser.close();
  console.log('20.2 giao diện Dự án (⚙: Lưu/Mở dự án gọi đúng lệnh, menu đóng, thông báo đủ mọi kết quả và lý do lỗi, huỷ im lặng, bàn phím, thông tin lễ đọc lại sau khi mở, không đụng nhạc, KARAOKE không thấy): đạt');
})().catch(e => { console.error(e); process.exit(1); });
