'use strict';
// UX.5c (Chromium thật) — Cài đặt → Dự án có thêm «Lưu & mở lại»: Hoàn tác mở dự án (ẩn khi không có bản sao lưu), công tắc «Lưu kèm file», danh sách «Dự án gần đây».
// (A) trang Cài đặt: ẩn/hiện đúng, tên lạ không chèn HTML, số thứ tự gửi đúng (bỏ qua mục hỏng nhưng KHÔNG xê dịch số), không gửi đường dẫn, bấm dồn một lần, lỗi/false báo rõ.
// (B) cửa sổ chính: sự kiện 'project-run' chạy đúng projectRun (undo / open + đường dẫn), bỏ qua ở KARAOKE, bỏ qua dữ liệu lạ.
const path = require('path'), assert = require('assert');
const { chromium } = require('playwright');
const R = f => 'file://' + path.join(__dirname, '..', 'renderer', f);
(async () => {
  const browser = await chromium.launch(), errors = [];
  const wait = (p, ms) => p.waitForTimeout(ms);
  const vis = (page, sel) => page.evaluate(s => { const e = document.querySelector(s); return !!e && !e.hidden && e.getClientRects().length > 0 && getComputedStyle(e).visibility !== 'hidden'; }, sel);

  // ---------------- A) trang Cài đặt
  {
    const page = await browser.newPage({ viewport: { width: 980, height: 760 } });
    page.on('pageerror', e => errors.push(String(e))); page.on('dialog', d => { errors.push('dialog: ' + d.message()); d.dismiss(); });
    const calls = []; const st = { undo: { has: false }, pack: false, recent: [], run: true, gate: 0 };
    await page.exposeFunction('__m', async (m, a) => {
      calls.push([m, ...(a || [])]);
      switch (m) {
        case 'projectUndoInfo': return st.undo; case 'getProjectPack': return st.pack; case 'projectRecent': return st.recent;
        case 'setProjectPack': st.pack = a[0] === true; return st.pack;
        case 'uiProjectRun': { if (st.gate) await new Promise(r => setTimeout(r, st.gate)); if (st.run === 'THROW') throw new Error('x'); return st.run; }
        default: return null;
      }
    });
    await page.addInitScript(() => { window.ytp = { on: () => () => {}, send() {}, call: async (m, a) => window.__m(m, a || []) }; });
    const open = async () => { await page.goto('about:blank'); calls.length = 0; await page.goto(R('settings.html') + '#project'); await wait(page, 250); };   // về trang trống trước: goto cùng địa chỉ chỉ đổi #hash, không nạp lại trang

    // 1) trống: chỉ còn «Về mặc định»
    await open();
    assert.equal(await page.textContent('#pane h1'), 'Dự án'); assert.equal(await vis(page, '#projUndoRow'), false, 'chưa có bản sao lưu: ẩn Hoàn tác');
    assert.equal(await vis(page, '#projRecent'), false); assert.equal(await vis(page, '#projRecentHead'), false, 'chưa có dự án gần đây: ẩn cả tiêu đề');
    assert.equal(await vis(page, '#projPack'), true); assert.equal(await page.getAttribute('#projPack', 'aria-checked'), 'false'); assert.equal(await page.getAttribute('#projPack', 'role'), 'switch');
    assert.equal(await vis(page, '#projReset'), true, '«Về mặc định» vẫn ở đúng chỗ (UX.5b)');
    assert.deepEqual(calls.map(c => c[0]).sort(), ['getProjectPack', 'projectRecent', 'projectUndoInfo'], 'mở mục chỉ ĐỌC, không chạy gì');

    // 2) có dữ liệu
    st.undo = { has: true, name: 'Tiệc Hoa', savedAt: new Date(2026, 11, 5, 9, 7).toISOString(), counts: {} }; st.pack = true;
    st.recent = [{ path: 'C:\\a.ytp.json', name: 'Cuoi A' }, null, { path: 5, name: 'hỏng' }, { path: 'C:\\c.ytp.json', name: '<img src=x onerror=window.__pwn=1>' }, { path: 'C:\\d.ytp.json', name: 'D' }, { path: 'C:\\e.ytp.json', name: 'E (mục thứ 6, bị cắt)' }];
    await open();
    assert.equal(await vis(page, '#projUndoRow'), true); assert.equal(await page.textContent('#projUndo'), 'Hoàn tác mở dự án');
    assert.equal(await page.textContent('#projUndoSub'), '«Tiệc Hoa» · mở lúc 05/12 09:07');
    assert.equal(await page.getAttribute('#projPack', 'aria-checked'), 'true', 'đọc đúng giá trị đã lưu'); assert.equal(await page.locator('#projPack').evaluate(e => e.classList.contains('on')), true);
    assert.equal(await vis(page, '#projRecentHead'), true); assert.equal(await page.textContent('#projRecentHead'), 'Dự án gần đây');
    const items = page.locator('#projRecent button');
    assert.equal(await items.count(), 3, 'bỏ mục hỏng (null / đường dẫn không phải chữ) và mục thứ 6; còn 3');
    assert.deepEqual(await items.evaluateAll(bs => bs.map(b => b.dataset.index)), ['0', '3', '4'], 'số thứ tự là vị trí THẬT trong danh sách của main, không đánh số lại sau khi lọc');
    assert.equal(await page.locator('#projRecent img').count(), 0, 'tên lạ không chèn được HTML'); assert.equal(await page.evaluate(() => window.__pwn), undefined);
    assert.equal(await items.nth(1).locator('b').textContent(), '<img src=x onerror=window.__pwn=1>', 'hiện nguyên chữ'); assert.equal(await items.nth(1).locator('span').textContent(), 'C:\\c.ytp.json');
    assert.ok((await items.nth(0).getAttribute('title')).includes('hỏi xác nhận'));
    // giờ lạ / thiếu giờ: vẫn hiện tên, không vỡ
    st.undo = { has: true, name: 'Không giờ', savedAt: 'rác' }; await open(); assert.equal(await page.textContent('#projUndoSub'), '«Không giờ»');
    st.undo = { has: true }; await open(); assert.equal(await vis(page, '#projUndoRow'), false, 'dữ liệu lạ (thiếu tên): ẩn, không vỡ');
    st.undo = 'rác'; st.recent = 'rác'; await open(); assert.equal(await vis(page, '#projUndoRow'), false); assert.equal(await vis(page, '#projRecent'), false);

    // 3) công tắc «Lưu kèm file»
    st.undo = { has: false }; st.recent = []; st.pack = false; await open();
    calls.length = 0; await page.click('#projPack'); await wait(page, 120);
    assert.deepEqual(calls.filter(c => c[0] === 'setProjectPack'), [['setProjectPack', true]]); assert.equal(await page.getAttribute('#projPack', 'aria-checked'), 'true');
    await page.click('#projPack'); await wait(page, 120); assert.equal(await page.getAttribute('#projPack', 'aria-checked'), 'false'); assert.deepEqual(calls.filter(c => c[0] === 'setProjectPack').pop(), ['setProjectPack', false]);
    await page.focus('#projPack'); await page.keyboard.press('Enter'); await wait(page, 120); assert.equal(await page.getAttribute('#projPack', 'aria-checked'), 'true', 'Enter bật/tắt được');
    await page.keyboard.press('Space'); await wait(page, 120); assert.equal(await page.getAttribute('#projPack', 'aria-checked'), 'false', 'Space bật/tắt được');

    // 4) chạy: Hoàn tác / mở lại → uiProjectRun đúng tham số
    st.undo = { has: true, name: 'X', savedAt: '' }; st.recent = [{ path: 'C:\\a', name: 'A' }, { path: 'C:\\b', name: 'B' }]; await open();
    calls.length = 0; await page.click('#projUndo'); await wait(page, 100);
    assert.deepEqual(calls.filter(c => c[0] === 'uiProjectRun'), [['uiProjectRun', 'undo']]);
    calls.length = 0; await page.locator('#projRecent button').nth(1).click(); await wait(page, 100);
    assert.deepEqual(calls.filter(c => c[0] === 'uiProjectRun'), [['uiProjectRun', 'open', 1]], 'chỉ gửi SỐ THỨ TỰ, không gửi đường dẫn');
    assert.equal(await page.textContent('#projFileMsg'), '', 'chạy được thì không báo lỗi (cửa sổ này sẽ đóng)');
    // false (KARAOKE/không tìm thấy) và lỗi
    st.run = false; await page.click('#projUndo'); await wait(page, 100); assert.ok((await page.textContent('#projFileMsg')).includes('FULL hoặc SMIX')); assert.equal(await page.locator('#projFileMsg').evaluate(e => e.classList.contains('bad')), true);
    st.run = 'THROW'; await page.evaluate(() => { document.getElementById('projFileMsg').textContent = ''; }); await page.click('#projUndo'); await wait(page, 100); assert.ok((await page.textContent('#projFileMsg')).length > 0, 'lỗi lạ: vẫn báo, không vỡ');
    // bấm dồn: một lần
    st.run = true; st.gate = 300; calls.length = 0; await page.click('#projUndo'); await page.click('#projUndo'); await page.locator('#projRecent button').first().click(); await wait(page, 450);
    assert.equal(calls.filter(c => c[0] === 'uiProjectRun').length, 1, 'bấm dồn khi đang chạy chỉ gọi một lần'); st.gate = 0;

    // 5) «Về mặc định» vẫn là việc 2 bước (không bị đụng)
    calls.length = 0; await page.click('#projReset'); await wait(page, 60); assert.equal(calls.filter(c => c[0] === 'settingsReset').length, 0, 'bấm lần 1 chưa đặt lại');
    // 6) không tràn ngang, không mất nút Đóng
    assert.equal(await page.evaluate(() => document.getElementById('pane').scrollWidth <= document.getElementById('pane').clientWidth + 1), true, 'không tràn ngang');
    assert.equal(await vis(page, '#close'), true);
    await page.close();
  }

  // ---------------- B) cửa sổ chính nhận 'project-run'
  for (const mode of ['FULL', 'KARAOKE']) {
    const page = await browser.newPage({ viewport: { width: 1920, height: 1080 } });
    page.on('pageerror', e => errors.push(String(e))); page.on('dialog', d => { errors.push('dialog: ' + d.message()); d.dismiss(); });
    const calls = [];
    await page.exposeFunction('__main', async (m, a) => {
      if (!['projectRecent', 'projectUndoInfo', 'tplEventGet'].includes(m)) calls.push([m, ...(a || [])]);
      switch (m) { case 'projectUndo': return { ok: false, reason: 'CANCEL' }; case 'projectOpen': return { ok: false, reason: 'CANCEL' }; case 'projectUndoInfo': return { has: false }; case 'tplEventGet': return { event: {} }; default: return null; }
    });
    await page.addInitScript(m => {
      const handlers = {}; window.__emit = (ch, d) => (handlers[ch] || []).forEach(h => h(d));
      window.ytp = {
        on: (ch, cb) => { (handlers[ch] = handlers[ch] || []).push(cb); return () => {}; }, send() {},
        call: async (name, a) => {
          if (name === 'initial') return { cats: [], favs: [], search: { version: 1, query: '', source: 'tv', results: [], hasMore: false, page: 0, loading: false, error: null } };
          if (name === 'getMode') return m; if (name === 'bannerInit') return { list: [], cur: null, colors: ['#ffffff'] }; if (name === 'sfxList' || name === 'dlIds') return [];
          if (name === 'getLedDrawer') return true;
          if (['projectUndo', 'projectOpen', 'projectSave', 'projectUndoInfo', 'projectRecent', 'tplEventGet'].includes(name)) return window.__main(name, a || []);
          return null;
        }
      };
    }, mode);
    await page.goto(R('dashboard.html')); await wait(page, 500);
    const emit = async d => { calls.length = 0; await page.evaluate(x => window.__emit('project-run', x), d); await wait(page, 250); };
    if (mode === 'FULL') {
      await emit({ kind: 'undo' }); assert.deepEqual(calls, [['projectUndo']], 'undo → projectUndo');
      await emit({ kind: 'open', path: 'C:\\a.ytp.json' }); assert.deepEqual(calls, [['projectOpen', 'C:\\a.ytp.json']], 'open → projectOpen(đường dẫn do main gửi)');
      for (const bad of [null, 'x', 5, {}, { kind: 'open' }, { kind: 'open', path: '' }, { kind: 'open', path: 7 }, { kind: 'save' }, { kind: 'new' }, { kind: 'reset' }]) { await emit(bad); assert.deepEqual(calls, [], 'dữ liệu lạ bị bỏ qua: ' + JSON.stringify(bad)); }
    } else {
      await emit({ kind: 'undo' }); assert.deepEqual(calls, [], 'KARAOKE: bỏ qua (R15)'); await emit({ kind: 'open', path: 'C:\\a.ytp.json' }); assert.deepEqual(calls, []);
    }
    await page.close();
  }
  await browser.close();
  assert.deepEqual(errors, [], 'không lỗi JS / không hộp thoại lạ');
  console.log('settings-proj-ui-test: OK (UX.5c: Hoàn tác / Lưu kèm file / Dự án gần đây ở Cài đặt → Dự án + cửa sổ chính nhận project-run)');
})().catch(e => { console.error(e); process.exit(1); });
