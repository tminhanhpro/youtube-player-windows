'use strict';
// GĐ20.4 → UX.5d (Chromium thật) — Hoàn tác mở dự án: nút đã rời ⚙ Bàn LED sang Cài đặt → Dự án (UX.5c/5d). Ở cửa sổ chính chỉ còn đường chạy: sự kiện «project-run»
// {kind:'undo'} từ Cài đặt gọi đúng projectUndo (hộp xác nhận ở main), báo đúng mọi kết quả (đã hoàn tác, huỷ = im lặng, từng lý do lỗi); Mở dự án báo «hoàn tác được trong Cài đặt → Dự án»;
// ⚙ không còn nút Hoàn tác; cửa sổ chính không tự hỏi projectUndoInfo nữa (Cài đặt tự hỏi); KARAOKE bỏ qua (R15); không lệnh trình phát nào; không lỗi JS.
require('./_them-menu');
const path = require('path'), assert = require('assert');
const { chromium } = require('playwright');

(async () => {
  const browser = await chromium.launch(), errors = [], calls = [];
  const page = await browser.newPage({ viewport: { width: 1920, height: 1080 } });
  page.on('pageerror', e => errors.push(String(e))); page.on('dialog', d => { errors.push('dialog: ' + d.message()); d.dismiss(); });
  let next = null, undoInfo = { has: false };
  await page.exposeFunction('__main', async (m, a) => {
    if (m !== 'projectRecent') calls.push(m);   // 20.5: danh sách gần đây hỏi thêm sau Lưu/Mở, không tính vào các lệnh được kiểm
    switch (m) {
      case 'projectSave': case 'projectOpen': case 'projectUndo': { const r = next; if (r === 'THROW') throw new Error('x'); return r; }
      case 'projectUndoInfo': return undoInfo;
      case 'tplEventGet': return { event: {} };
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
        if (['projectSave', 'projectOpen', 'projectUndo', 'projectUndoInfo', 'projectRecent', 'tplEventGet'].includes(m)) return window.__main(m, a || []);
        return null;
      }
    };
  });
  await page.goto('file://' + path.join(__dirname, '..', 'renderer', 'dashboard.html')); await page.waitForTimeout(500);
  const wait = ms => page.waitForTimeout(ms), vis = sel => page.locator(sel).isVisible();
  const toastText = async () => { const t = page.locator('#toast'); return (await t.isVisible()) ? await t.textContent() : ''; };
  const clear = () => page.evaluate(() => { const t = document.getElementById('toast'); t.hidden = true; t.textContent = ''; });
  async function runUndo(result) { next = result; calls.length = 0; await clear(); await page.evaluate(() => window.__emit('project-run', { kind: 'undo' })); await wait(250); return toastText(); }
  async function runBtn(btn, result) { next = result; calls.length = 0; await clear(); await page.click(btn); await wait(200); return toastText(); }

  // 1) UX.5d: ⚙ không còn nút Hoàn tác / công tắc Lưu kèm file / Dự án gần đây; cửa sổ chính không tự hỏi bản sao lưu
  for (const id of ['ledProjUndo', 'ledProjPack', 'ledProjRecent', 'ledProjSave', 'ledProjOpen']) assert.equal(await page.locator('#' + id).count(), 0, id + ' đã rời ⚙ Bàn LED');
  assert.ok(!calls.includes('projectUndoInfo'), 'cửa sổ chính không hỏi projectUndoInfo (Cài đặt → Dự án tự hỏi)');
  // 2) Cài đặt gửi project-run undo: gọi projectUndo, báo đã hoàn tác
  assert.equal(await runUndo({ ok: true, name: 'Dự án B', counts: {}, undone: true }), 'Đã hoàn tác: về như trước khi mở dự án «Dự án B»'); assert.ok(calls.includes('projectUndo'), 'gọi projectUndo');
  // 3) huỷ = im lặng; từng lý do lỗi
  assert.equal(await runUndo({ ok: false, reason: 'CANCEL' }), '', 'huỷ: không báo gì');
  assert.equal(await runUndo({ ok: false, reason: 'BUSY' }), 'Đang lưu/mở dự án, đợi một chút');
  assert.equal(await runUndo({ ok: false, reason: 'BAD_BACKUP' }), 'Bản sao lưu bị hỏng, không hoàn tác được');
  assert.equal(await runUndo({ ok: false, reason: 'READ' }), 'Không đọc được file');
  assert.equal(await runUndo({ ok: false, reason: 'LA' }), 'Không thực hiện được, thử lại'); assert.equal(await runUndo('THROW'), 'Không thực hiện được, thử lại', 'lệnh ném lỗi: báo chung, không vỡ giao diện'); assert.equal(await runUndo(null), 'Không thực hiện được, thử lại');
  assert.equal(await runUndo({ ok: false, reason: 'NO_BACKUP' }), 'Không có gì để hoàn tác');
  // 4) Mở dự án (thanh Dự án): lý do mới BACKUP; thành công kèm undo thì nhắc đúng nơi hoàn tác
  assert.equal(await runBtn('#projOpen', { ok: false, reason: 'BACKUP' }), 'Không tạo được bản sao lưu để hoàn tác nên chưa mở dự án (kiểm tra quyền ghi, ổ đĩa đầy)');
  assert.equal(await runBtn('#projOpen', { ok: true, name: 'Tiệc', droppedTotal: 0, counts: {}, undo: true }), 'Đã mở dự án «Tiệc». Hoàn tác được trong Cài đặt → Dự án');
  assert.equal(await runBtn('#projOpen', { ok: true, name: 'X', droppedTotal: 2, counts: {}, undo: true }), 'Đã mở dự án «X», bỏ 2 mục sai. Hoàn tác được trong Cài đặt → Dự án');
  assert.equal(await runBtn('#projOpen', { ok: true, name: 'Y', droppedTotal: 0, counts: {} }), 'Đã mở dự án «Y»', 'không có bản sao lưu (undo false) thì không nhắc');
  assert.equal(await runBtn('#projSave', { ok: true, path: 'C:\\a.ytp.json', name: 'K', bytes: 2048, counts: {} }), 'Đã lưu dự án «K» (2 KB)'); assert.ok(!calls.includes('projectUndo'), 'Lưu không đụng bản sao lưu');
  // 5) không lệnh trình phát nào; KARAOKE bỏ qua project-run (R15)
  assert.equal(await page.evaluate(() => window.__sends.filter(m => m[0] === 'player-event' && m[1].kind !== 'pos').length), 0, 'Hoàn tác không đụng nhạc');
  await page.evaluate(() => window.__emit('mode', 'KARAOKE')); await wait(200); assert.equal(await runUndo({ ok: true, name: 'Z', counts: {}, undone: true }), '', 'KARAOKE: bỏ qua'); assert.ok(!calls.includes('projectUndo'), 'KARAOKE không gọi projectUndo'); assert.equal(await vis('#ledDrawer'), false);
  assert.deepEqual(errors, [], 'không lỗi JS: ' + errors.join(' | '));
  await browser.close();
  console.log('20.4/UX.5d hoàn tác mở dự án ở cửa sổ chính (project-run undo từ Cài đặt gọi projectUndo, thông báo đủ mọi kết quả và lý do lỗi, Mở dự án nhắc «Cài đặt → Dự án», ⚙ không còn nút, KARAOKE bỏ qua, không đụng nhạc): đạt');
})().catch(e => { console.error(e); process.exit(1); });
