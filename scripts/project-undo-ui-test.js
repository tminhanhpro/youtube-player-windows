'use strict';
// GĐ20.4 (Chromium thật) — nút "Hoàn tác mở dự án" trong nhóm Dự án của ⚙ Bàn LED: ẩn khi main không có bản sao lưu; hiện (kèm tên dự án và giờ mở) khi có;
// bấm gọi đúng lệnh projectUndo, báo đúng mọi kết quả (đã hoàn tác, huỷ = im lặng, từng lý do lỗi), xong thì hỏi lại main để ẩn/hiện; Mở dự án báo "hoàn tác được"
// và cũng hỏi lại; bàn phím; KARAOKE không thấy (R1); không lệnh trình phát nào; không lỗi JS.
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
  async function run(btn, result) {   // mở ⚙, bấm nút, trả chữ thông báo
    next = result; calls.length = 0; await page.evaluate(() => { const t = document.getElementById('toast'); t.hidden = true; t.textContent = ''; });
    await page.click('#ledGear'); await wait(60); assert.equal(await vis('#ledOpts'), true);
    await page.click(btn); await wait(200); assert.equal(await vis('#ledOpts'), false, 'bấm xong thì menu ⚙ đóng');
    return toastText();
  }
  const emitApplied = async () => { await page.evaluate(() => window.__emit('project-applied', { name: 'x' })); await wait(150); };
  const gearVis = async sel => { await page.click('#ledGear'); await wait(60); const v = await vis(sel); await page.keyboard.press('Escape'); await wait(60); return v; };

  // 1) chưa có bản sao lưu: nút ẩn (không chiếm chỗ), nhóm vẫn đủ nút đã có
  assert.equal(await page.locator('#ledProjUndo').isHidden(), true); assert.equal(await gearVis('#ledProjUndo'), false, 'chưa có bản sao lưu: không hiện nút');
  assert.equal(await gearVis('#ledProjOpen'), true, 'Mở dự án vẫn hiện');
  assert.ok(calls.includes('projectUndoInfo'), 'lúc khởi động đã hỏi main có bản sao lưu không');
  // 2) có bản sao lưu: hiện, kèm tên + giờ mở; tooltip nói rõ việc sẽ làm
  const iso = '2026-12-03T10:05:00.000Z', d = new Date(iso), z = n => String(n).padStart(2, '0'), when = z(d.getDate()) + '/' + z(d.getMonth() + 1) + ' ' + z(d.getHours()) + ':' + z(d.getMinutes());
  undoInfo = { has: true, name: 'Dự án B', savedAt: iso, counts: {} }; await emitApplied();
  assert.equal(await gearVis('#ledProjUndo'), true, 'có bản sao lưu: hiện nút'); assert.equal(await page.locator('#ledProjUndo b').textContent(), 'Hoàn tác mở dự án'); assert.equal(await page.locator('#ledProjUndoSub').textContent(), '«Dự án B» · mở lúc ' + when);
  { const t = await page.locator('#ledProjUndo').getAttribute('title'); assert.ok(t.includes('hỏi xác nhận') && t.includes('mất'), 'tooltip: hỏi xác nhận, thay đổi sau đó sẽ mất'); }
  undoInfo = { has: true, name: 'Không giờ', savedAt: '', counts: {} }; await emitApplied(); assert.equal(await page.locator('#ledProjUndoSub').textContent(), '«Không giờ»', 'thiếu giờ thì chỉ hiện tên');
  undoInfo = { has: true, name: 'Dự án B', savedAt: iso, counts: {} }; await emitApplied();
  undoInfo = { has: true }; await emitApplied(); assert.equal(await gearVis('#ledProjUndo'), false, 'dữ liệu lạ từ main (thiếu tên): ẩn, không vỡ'); undoInfo = { has: true, name: 'Dự án B', savedAt: iso, counts: {} }; await emitApplied();
  // 3) bấm: gọi projectUndo, báo đã hoàn tác, rồi hỏi lại main (không còn bản sao lưu -> ẩn)
  undoInfo = { has: true, name: 'Dự án B', savedAt: iso, counts: {} };
  { next = { ok: true, name: 'Dự án B', counts: {}, undone: true }; calls.length = 0; await page.evaluate(() => { const t = document.getElementById('toast'); t.hidden = true; t.textContent = ''; });
    await page.click('#ledGear'); await wait(60); undoInfo = { has: false, reason: 'NO_BACKUP' }; await page.click('#ledProjUndo'); await wait(250); assert.equal(await vis('#ledOpts'), false);
    assert.equal(await toastText(), 'Đã hoàn tác: về như trước khi mở dự án «Dự án B»'); assert.deepEqual(calls.filter(c => c !== 'tplEventGet'), ['projectUndo', 'projectUndoInfo'], 'hoàn tác rồi hỏi lại main'); assert.equal(await gearVis('#ledProjUndo'), false, 'xong thì nút ẩn'); }
  // 4) huỷ = im lặng (nút còn); từng lý do lỗi
  undoInfo = { has: true, name: 'Dự án B', savedAt: iso, counts: {} }; await emitApplied();
  assert.equal(await run('#ledProjUndo', { ok: false, reason: 'CANCEL' }), '', 'huỷ: không báo gì'); assert.equal(await gearVis('#ledProjUndo'), true, 'huỷ: nút còn');
  assert.equal(await run('#ledProjUndo', { ok: false, reason: 'BUSY' }), 'Đang lưu/mở dự án, đợi một chút');
  assert.equal(await run('#ledProjUndo', { ok: false, reason: 'BAD_BACKUP' }), 'Bản sao lưu bị hỏng, không hoàn tác được');
  assert.equal(await run('#ledProjUndo', { ok: false, reason: 'READ' }), 'Không đọc được file');
  assert.equal(await run('#ledProjUndo', { ok: false, reason: 'LA' }), 'Không thực hiện được, thử lại'); assert.equal(await run('#ledProjUndo', 'THROW'), 'Không thực hiện được, thử lại', 'lệnh ném lỗi: báo chung, không vỡ giao diện'); assert.equal(await run('#ledProjUndo', null), 'Không thực hiện được, thử lại');
  undoInfo = { has: false, reason: 'NO_BACKUP' }; assert.equal(await run('#ledProjUndo', { ok: false, reason: 'NO_BACKUP' }), 'Không có gì để hoàn tác'); assert.equal(await gearVis('#ledProjUndo'), false, 'main nói không có: nút ẩn');
  // 5) Mở dự án: lý do mới BACKUP; thành công kèm undo thì nhắc cách hoàn tác và hỏi lại main
  assert.equal(await run('#ledProjOpen', { ok: false, reason: 'BACKUP' }), 'Không tạo được bản sao lưu để hoàn tác nên chưa mở dự án (kiểm tra quyền ghi, ổ đĩa đầy)');
  undoInfo = { has: true, name: 'Tiệc', savedAt: iso, counts: {} };
  assert.equal(await run('#ledProjOpen', { ok: true, name: 'Tiệc', droppedTotal: 0, counts: {}, undo: true }), 'Đã mở dự án «Tiệc». Hoàn tác được trong ⚙ → Dự án'); assert.ok(calls.includes('projectUndoInfo'), 'mở xong thì hỏi lại main'); assert.equal(await gearVis('#ledProjUndo'), true, 'mở xong: nút Hoàn tác hiện');
  assert.equal(await run('#ledProjOpen', { ok: true, name: 'X', droppedTotal: 2, counts: {}, undo: true }), 'Đã mở dự án «X», bỏ 2 mục sai. Hoàn tác được trong ⚙ → Dự án');
  assert.equal(await run('#ledProjOpen', { ok: true, name: 'Y', droppedTotal: 0, counts: {} }), 'Đã mở dự án «Y»', 'không có bản sao lưu (undo false) thì không nhắc');
  // Lưu không hỏi lại bản sao lưu (không liên quan)
  assert.equal((await run('#ledProjSave', { ok: true, path: 'C:\\a.ytp.json', name: 'K', bytes: 2048, counts: {} })), 'Đã lưu dự án «K» (2 KB)'); assert.ok(!calls.includes('projectUndoInfo'), 'Lưu không đụng bản sao lưu');
  // 6) bàn phím: Enter trên nút chạy được
  undoInfo = { has: true, name: 'Tiệc', savedAt: iso, counts: {} }; await emitApplied(); next = { ok: false, reason: 'CANCEL' }; calls.length = 0; await page.click('#ledGear'); await page.focus('#ledProjUndo'); await page.keyboard.press('Enter'); await wait(200); assert.ok(calls.includes('projectUndo'));
  // 7) không lệnh trình phát nào; KARAOKE không thấy menu (R1)
  assert.equal(await page.evaluate(() => window.__sends.filter(m => m[0] === 'player-event' && m[1].kind !== 'pos').length), 0, 'Hoàn tác không đụng nhạc');
  await page.evaluate(() => window.__emit('mode', 'KARAOKE')); await wait(200); assert.equal(await vis('#ledProjUndo'), false); assert.equal(await vis('#ledDrawer'), false);
  assert.deepEqual(errors, [], 'không lỗi JS: ' + errors.join(' | '));
  await browser.close();
  console.log('20.4 giao diện Hoàn tác mở dự án (⚙ → Dự án: ẩn khi không có bản sao lưu, hiện kèm tên + giờ, bấm gọi projectUndo rồi hỏi lại main, thông báo đủ mọi kết quả và lý do lỗi, Mở dự án nhắc cách hoàn tác, bàn phím, không đụng nhạc, KARAOKE không thấy): đạt');
})().catch(e => { console.error(e); process.exit(1); });
