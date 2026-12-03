'use strict';
// GĐ20.5 (Chromium thật) — "Dự án gần đây" trong ⚙ → Dự án (ẩn khi trống, tối đa 5, tên + đường dẫn, bấm mở đúng đường dẫn, tên lạ không chèn HTML, dữ liệu lạ từ main không làm vỡ) và phím Ctrl+S / Ctrl+O
// (Lưu / Mở dự án, CHỈ ở FULL/KMIX; KARAOKE không bắt phím; không bắt khi đang gõ ô nhập, khi có hộp thoại; không đụng nhạc; không lỗi JS).
const path = require('path'), assert = require('assert');
const { chromium } = require('playwright');

(async () => {
  const browser = await chromium.launch(), errors = [], calls = [];
  const page = await browser.newPage({ viewport: { width: 1920, height: 1080 } });
  page.on('pageerror', e => errors.push(String(e))); page.on('dialog', d => { errors.push('dialog: ' + d.message()); d.dismiss(); });
  let next = null, recent = [];
  await page.exposeFunction('__main', async (m, a) => {
    calls.push([m, a && a[0]]);
    switch (m) {
      case 'projectSave': case 'projectOpen': case 'projectUndo': { const r = next; if (r === 'THROW') throw new Error('x'); return r; }
      case 'projectRecent': return recent;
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
        if (m === 'getMode') return window.__mode || 'FULL'; if (m === 'bannerInit') return { list: [], cur: null, colors: ['#ffffff'] }; if (m === 'sfxList' || m === 'dlIds') return [];
        if (m === 'getLedDrawer') return true;
        if (['projectSave', 'projectOpen', 'projectUndo', 'projectUndoInfo', 'projectRecent', 'tplEventGet'].includes(m)) return window.__main(m, a || []);
        return null;
      }
    };
  });
  await page.goto('file://' + path.join(__dirname, '..', 'renderer', 'dashboard.html')); await page.waitForTimeout(500);
  const wait = ms => page.waitForTimeout(ms), vis = sel => page.locator(sel).isVisible();
  const names = () => calls.filter(c => c[0] !== 'projectRecent' && c[0] !== 'tplEventGet' && c[0] !== 'projectUndoInfo').map(c => c[0]);
  const emitApplied = async () => { await page.evaluate(() => window.__emit('project-applied', { name: 'x' })); await wait(150); };
  const gear = async () => { await page.click('#ledGear'); await wait(80); };

  // 1) trống: ẩn cả nhóm
  await gear(); assert.equal(await vis('#ledProjRecent'), false, 'chưa có dự án gần đây: ẩn'); await page.keyboard.press('Escape'); await wait(60);
  // 2) có 3 mục: hiện đúng thứ tự, tên + đường dẫn; tên lạ không thành HTML
  recent = [{ path: 'D:\\Tiec\\Cuoi.ytp.json', name: 'Cuoi' }, { path: 'D:\\Tiec\\<b>x</b>.ytp.json', name: '<img src=x onerror=window.__pwn=1>' }, { path: 'E:\\Khac\\SN.ytp.json', name: 'SN' }];
  await emitApplied(); await gear(); assert.equal(await vis('#ledProjRecent'), true);
  assert.equal(await page.locator('#ledProjRecent button').count(), 3); assert.equal(await page.locator('#ledProjRecent button').nth(0).locator('b').textContent(), 'Cuoi'); assert.equal(await page.locator('#ledProjRecent button').nth(0).locator('span').textContent(), 'D:\\Tiec\\Cuoi.ytp.json');
  assert.equal(await page.locator('#ledProjRecent .mhead').textContent(), 'DỰ ÁN GẦN ĐÂY'); assert.equal(await page.locator('#ledProjRecent img').count(), 0, 'tên lạ không thành thẻ HTML'); assert.equal(await page.evaluate(() => window.__pwn), undefined);
  assert.equal(await page.locator('#ledProjRecent button').nth(1).locator('b').textContent(), '<img src=x onerror=window.__pwn=1>', 'hiện nguyên chữ');
  assert.ok((await page.locator('#ledProjRecent button').nth(0).getAttribute('title')).includes('hỏi xác nhận'));
  await page.keyboard.press('Escape'); await wait(60);
  // 3) bấm một mục: gọi projectOpen đúng đường dẫn, menu đóng, báo kết quả, rồi hỏi lại danh sách
  next = { ok: true, name: 'SN', droppedTotal: 0, counts: {} }; calls.length = 0; await gear(); await page.locator('#ledProjRecent button').nth(2).click(); await wait(250);
  assert.deepEqual(calls.filter(c => c[0] === 'projectOpen'), [['projectOpen', 'E:\\Khac\\SN.ytp.json']]); assert.equal(await vis('#ledOpts'), false); assert.ok(calls.some(c => c[0] === 'projectRecent'), 'xong thì hỏi lại danh sách');
  assert.equal(await page.locator('#toast').textContent(), 'Đã mở dự án «SN»');
  // Mở dự án… (hộp chọn file) không gửi đường dẫn
  calls.length = 0; await gear(); await page.click('#ledProjOpen'); await wait(200); assert.deepEqual(calls.filter(c => c[0] === 'projectOpen'), [['projectOpen', undefined]]);
  // 4) lý do lỗi của mục gần đây
  for (const [reason, msg] of [['MISSING', 'File dự án không còn ở chỗ cũ, đã bỏ khỏi danh sách gần đây'], ['NOT_RECENT', 'Dự án này không còn trong danh sách gần đây']]) {
    next = { ok: false, reason }; await gear(); await page.locator('#ledProjRecent button').nth(0).click(); await wait(200); assert.equal(await page.locator('#toast').textContent(), msg, reason); }
  // 5) dữ liệu lạ từ main: không vỡ, tối đa 5
  recent = [{ path: 1 }, null, 'x', { path: 'a', name: 'A' }, { path: 'b', name: 'B' }, { path: 'c', name: 'C' }, { path: 'd', name: 'D' }, { path: 'e', name: 'E' }, { path: 'f', name: 'F' }]; await emitApplied(); await gear(); assert.equal(await page.locator('#ledProjRecent button').count(), 5, 'tối đa 5, bỏ mục lạ'); await page.keyboard.press('Escape'); await wait(60);
  recent = 'rác'; await emitApplied(); await gear(); assert.equal(await vis('#ledProjRecent'), false); await page.keyboard.press('Escape'); await wait(60);

  // 6) Ctrl+S / Ctrl+O ở FULL
  next = { ok: true, path: 'C:\\a.ytp.json', name: 'K', bytes: 2048, counts: {} }; calls.length = 0; await page.keyboard.press('Control+s'); await wait(250); assert.deepEqual(names(), ['projectSave'], 'Ctrl+S ở FULL = Lưu dự án'); assert.equal(await page.locator('#toast').textContent(), 'Đã lưu dự án «K» (2 KB)');
  next = { ok: false, reason: 'CANCEL' }; calls.length = 0; await page.keyboard.press('Control+o'); await wait(250); assert.deepEqual(names(), ['projectOpen'], 'Ctrl+O ở FULL = Mở dự án');
  calls.length = 0; await page.keyboard.press('Control+Shift+s'); await page.keyboard.press('Control+Alt+o'); await page.keyboard.press('s'); await page.keyboard.press('o'); await wait(200); assert.deepEqual(names(), [], 'Ctrl+Shift/Alt hay phím trơn không kích hoạt');
  assert.equal(await page.evaluate(() => window.__sends.filter(m => m[0] === 'player-event' && m[1].kind !== 'pos').length), 0, 'không đụng nhạc (phím O trơn vẫn là Fade Out riêng, không tính ở đây)');
  // không bắt phím khi đang gõ ô tìm kiếm khác? Ctrl+S trong ô nhập chữ khác bị bỏ qua
  await page.evaluate(() => { const i = document.createElement('input'); i.type = 'text'; i.id = 'tmpIn'; document.body.appendChild(i); i.focus(); });
  calls.length = 0; await page.keyboard.press('Control+s'); await wait(200); assert.deepEqual(names(), [], 'đang gõ ô nhập khác thì không bắt'); await page.evaluate(() => document.getElementById('tmpIn').remove());
  // 7) KARAOKE: không bắt phím; KMIX: có
  await page.evaluate(() => window.__emit('mode', 'KARAOKE')); await wait(250); calls.length = 0; await page.keyboard.press('Control+s'); await page.keyboard.press('Control+o'); await wait(250); assert.deepEqual(names(), [], 'KARAOKE: không bắt Ctrl+S/Ctrl+O');
  await page.evaluate(() => window.__emit('mode', 'KMIX')); await wait(250); next = { ok: false, reason: 'CANCEL' }; calls.length = 0; await page.keyboard.press('Control+s'); await wait(250); assert.deepEqual(names(), ['projectSave'], 'KMIX: Ctrl+S = Lưu dự án');
  assert.deepEqual(errors, [], 'không lỗi JS: ' + errors.join(' | '));
  await browser.close();
  console.log('20.5 giao diện Dự án gần đây + Ctrl+S/Ctrl+O (ẩn khi trống, tối đa 5, tên lạ không chèn HTML, bấm mở đúng đường dẫn, lý do lỗi, Ctrl+S/Ctrl+O chỉ ở FULL/KMIX, không bắt khi gõ ô nhập/Shift/Alt, KARAOKE không bắt, không đụng nhạc): đạt');
})().catch(e => { console.error(e); process.exit(1); });
