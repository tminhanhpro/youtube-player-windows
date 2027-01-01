'use strict';
// UX.10b (Chromium thật) — NÚT ◀/▶ THU GỌN HÀNG ĐỢI + lệnh «Khoá kích thước» / «Về kích thước mặc định».
// KARAOKE: không có nút, Hàng đợi y như cũ (R15) · FULL: ◀ thu còn dải mỏng (có ▶ + số bài, danh sách ẩn, cột tìm bài rộng ra, thanh chia Hàng đợi ẩn), ▶ mở lại,
// nhớ trạng thái (lưu một lần, mở lại vẫn thu gọn) · khoá / ĐANG DIỄN chặn · hai lệnh ở ngăn CHUẨN BỊ chạy đúng qua sổ lệnh (và tìm được trong danh sách lệnh) · SMIX nhớ riêng.
// Chạy: node scripts/sidebar-collapse-ui-test.js
require('./_them-menu');
process.env.LAYOUT_OLD = '1';
const assert = require('assert');
const { chromium, open, probe } = require('./_layout-ui-helper');
(async () => {
  const browser = await chromium.launch(), errors = [], wait = (p, ms) => p.waitForTimeout(ms);
  const last = page => page.evaluate(() => window.__saved.slice(-1)[0] || null);
  const nSaved = page => page.evaluate(() => window.__saved.length);

  // ---- KARAOKE
  {
    const page = await open(browser, 'KARAOKE', { v: 1, FULL: { qc: true }, SMIX: { qc: true } }, null, errors);
    const p = await probe(page);
    assert.equal(p.btn.shown, false, 'KARAOKE: không thấy nút thu gọn'); assert.equal(p.qlist, true, 'KARAOKE: danh sách Hàng đợi hiện'); assert.deepEqual(p.cls, [], 'KARAOKE: không class lay-*');
    assert.ok(p.queue.w > 300, 'KARAOKE: Hàng đợi rộng như cũ (' + p.queue.w + ')');
    await page.evaluate(() => document.getElementById('qCollapse').click()); await wait(page, 100);
    assert.deepEqual((await probe(page)).cls, [], 'KARAOKE: bấm nút (nếu ai gọi) cũng không đổi'); assert.equal(await nSaved(page), 0, 'KARAOKE: không lưu');
    await page.close();
  }

  // ---- FULL
  {
    const page = await open(browser, 'FULL', null, null, errors);
    let p = await probe(page);
    assert.equal(p.btn.shown, true, 'FULL: thấy nút ◀'); assert.equal(p.ic, '◀'); assert.equal(p.exp, 'true'); assert.equal(p.qlist, true);
    assert.ok(p.btn.w >= 40 && p.btn.h >= 40, 'nút ≥ 40 px: ' + p.btn.w + '×' + p.btn.h);
    const rw0 = p.results.w, q0 = p.queue.w, right0 = p.right.w;
    await page.click('#qCollapse'); await wait(page, 150);
    p = await probe(page);
    assert.ok(p.cls.includes('lay-qc'), 'class lay-qc'); assert.equal(p.ic, '▶'); assert.equal(p.exp, 'false'); assert.equal(p.qlist, false, 'danh sách ẩn khi thu gọn');
    assert.ok(p.queue.w >= 90 && p.queue.w <= 100, 'dải mỏng ≈ 96 điểm: ' + p.queue.w); assert.ok(p.results.w > rw0 + (q0 - 110), 'cột tìm bài rộng ra: ' + rw0 + ' → ' + p.results.w);
    assert.equal(p.sepQ.shown, false, 'thanh chia Hàng đợi ẩn khi thu gọn'); assert.equal(p.right.w, right0, 'khối phải không đổi'); assert.equal(p.overflowX, false);
    assert.equal(p.btn.shown, true, 'nút ▶ vẫn thấy để mở lại'); assert.ok(p.btn.r <= p.queue.r + 1 && p.btn.x >= p.queue.x - 1, 'nút nằm trong dải mỏng');
    const cnt = await page.evaluate(() => { const e = document.getElementById('qcount'); const r = e.getBoundingClientRect(), q = document.querySelector('.queue').getBoundingClientRect(); return { shown: e.getClientRects().length > 0, inside: r.left >= q.left - 1 && r.right <= q.right + 1, txt: e.textContent }; });
    assert.equal(cnt.shown, true, 'số bài vẫn hiện'); assert.equal(cnt.inside, true, 'số bài nằm trong dải mỏng: ' + cnt.txt);
    assert.equal(await nSaved(page), 1, 'lưu một lần'); assert.equal((await last(page)).FULL.qc, true); assert.equal((await last(page)).SMIX.qc, false, 'SMIX không bị đổi');
    // mở lại
    await page.click('#qCollapse'); await wait(page, 150); p = await probe(page);
    assert.ok(!p.cls.includes('lay-qc')); assert.equal(p.ic, '◀'); assert.equal(p.qlist, true); assert.ok(Math.abs(p.queue.w - q0) <= 2, 'về đúng bề rộng cũ: ' + q0 + ' → ' + p.queue.w); assert.equal((await last(page)).FULL.qc, false);
    // thu gọn + khối phải: kéo/khối phải vẫn chỉnh được, thu gọn vẫn giữ
    await page.click('#qCollapse'); await wait(page, 100); await page.focus('#laySepR'); await page.keyboard.press('ArrowLeft'); await wait(page, 100);
    p = await probe(page); assert.equal(p.right.w, 536, 'thu gọn rồi chỉnh khối phải vẫn được'); assert.ok(p.cls.includes('lay-qc'), 'vẫn thu gọn');
    await page.click('#qCollapse'); await wait(page, 100);

    // ---- khoá bằng lệnh ở ngăn CHUẨN BỊ
    await page.click('#prepBtn'); await wait(page, 100);
    assert.equal(await page.locator('#prepSizeLock').isVisible(), true, 'CHUẨN BỊ: có «Khoá kích thước»'); assert.equal(await page.locator('#prepSizeReset').isVisible(), true, 'CHUẨN BỊ: có «Về kích thước mặc định»');
    assert.equal((await page.textContent('#prepSizeLockT')).trim(), 'Khoá kích thước');
    await page.click('#prepSizeLock'); await wait(page, 150);
    assert.equal(await page.evaluate(() => document.getElementById('prepPop').hidden), true, 'bấm xong ngăn đóng');
    assert.equal((await last(page)).FULL.lock, true, 'đã lưu khoá'); p = await probe(page); assert.equal(p.dis, 'true', 'nút ◀/▶ mờ khi khoá');
    const n1 = await nSaved(page), cls1 = (await probe(page)).cls.slice();
    await page.click('#qCollapse', { force: true }); await wait(page, 100); p = await probe(page); assert.deepEqual(p.cls, cls1, 'khoá: bấm ◀/▶ không đổi'); assert.equal(await nSaved(page), n1, 'khoá: không lưu');
    assert.ok(await page.evaluate(() => /khoá/i.test(document.getElementById('toast') ? document.getElementById('toast').textContent : document.body.innerText)), 'có báo lý do khoá');
    await page.click('#prepBtn'); await wait(page, 100); assert.equal((await page.textContent('#prepSizeLockT')).trim(), 'Mở khoá kích thước', 'chữ đổi thành «Mở khoá…»'); assert.equal(await page.getAttribute('#prepSizeLock', 'aria-pressed'), 'true');
    // khoá thì «Về mặc định» cũng không chạy (khỏi lỡ tay)
    const n2 = await nSaved(page); await page.click('#prepSizeReset'); await wait(page, 150); assert.equal(await nSaved(page), n2, 'khoá: Về mặc định không chạy');
    await page.click('#prepBtn'); await wait(page, 100); await page.click('#prepSizeLock'); await wait(page, 150); assert.equal((await last(page)).FULL.lock, false, 'mở khoá');
    // thu gọn + kéo rồi «Về kích thước mặc định»
    await page.click('#qCollapse'); await wait(page, 100); await page.focus('#laySepR'); await page.keyboard.press('Shift+ArrowLeft'); await wait(page, 100);
    await page.click('#prepBtn'); await wait(page, 100); await page.click('#prepSizeReset'); await wait(page, 150);
    p = await probe(page); assert.deepEqual(p.cls, [], 'về mặc định: gỡ lay-*'); assert.equal(p.right.w, 520); assert.equal(p.ic, '◀');
    const lastSlot = (await last(page)).FULL; assert.deepEqual([lastSlot.qc, lastSlot.rw, lastSlot.qw], [false, null, null], 'đã lưu mặc định'); assert.equal(lastSlot.lock, false);

    // ---- qua sổ lệnh + tìm lệnh
    const viaReg = await page.evaluate(() => { const r = window.ytpCmds; return { has: r.has('layout-lock') && r.has('layout-reset'), tiers: [r.get('layout-lock').tier, r.get('layout-reset').tier], modes: r.get('layout-lock').modes.join(), karaoke: r.run('layout-lock', { mode: 'KARAOKE' }).reason }; });
    assert.equal(viaReg.has, true); assert.deepEqual(viaReg.tiers, [2, 2]); assert.equal(viaReg.modes, 'FULL,SMIX'); assert.equal(viaReg.karaoke, 'mode', 'KARAOKE không chạy lệnh bố cục');
    await page.evaluate(() => window.ytpCmds.run('layout-lock', { mode: 'FULL' })); await wait(page, 150); assert.equal((await last(page)).FULL.lock, true, 'chạy qua sổ lệnh: khoá');
    await page.evaluate(() => window.ytpCmds.run('layout-lock', { mode: 'FULL' })); await wait(page, 150); assert.equal((await last(page)).FULL.lock, false, 'chạy lại: mở khoá');
    // Ctrl+Shift+P tìm được (không dấu)
    await page.keyboard.press('Control+Shift+P'); await wait(page, 200); await page.keyboard.type('khoa kich'); await wait(page, 200);
    const found = await page.evaluate(() => [...document.querySelectorAll('[role=dialog] *, .palette *, #palList *')].map(e => e.textContent).join(' ').includes('Khoá / mở khoá kích thước'));
    assert.equal(found, true, 'Ctrl+Shift+P gõ «khoa kich» thấy lệnh'); await page.keyboard.press('Escape'); await wait(page, 100);

    // ---- ĐANG DIỄN tự khoá (nút ◀/▶ mờ, bấm không đổi)
    await page.click('#liveSw'); await wait(page, 400); p = await probe(page); assert.equal(p.dis, 'true', 'ĐANG DIỄN: nút mờ'); const nl = await nSaved(page), cl = p.cls.slice();
    await page.click('#qCollapse', { force: true }); await wait(page, 100); p = await probe(page); assert.deepEqual(p.cls, cl, 'ĐANG DIỄN: bấm không đổi'); assert.equal(await nSaved(page), nl); assert.equal(p.btn.shown, true);
    await page.close();
  }

  // ---- mở lại: nhớ thu gọn (FULL) · SMIX nhớ riêng
  {
    const page = await open(browser, 'FULL', { v: 1, FULL: { qc: true }, SMIX: {} }, null, errors);
    let p = await probe(page); assert.ok(p.cls.includes('lay-qc'), 'mở lại: vẫn thu gọn'); assert.equal(p.ic, '▶'); assert.equal(p.qlist, false); await page.close();
    const page2 = await open(browser, 'SMIX', { v: 1, FULL: { qc: true }, SMIX: {} }, null, errors);
    p = await probe(page2); assert.deepEqual(p.cls, [], 'SMIX: không lấy thu gọn của FULL'); assert.equal(p.btn.shown, true, 'SMIX: có nút');
    await page2.click('#qCollapse'); await wait(page2, 120); assert.equal((await last(page2)).SMIX.qc, true, 'SMIX nhớ riêng'); assert.equal((await last(page2)).FULL.qc, true, 'FULL giữ nguyên');
    await page2.close();
  }

  // ---- 1366×768: thu gọn không tràn, không chồng
  {
    const page = await open(browser, 'FULL', { v: 1, FULL: { qc: true, rw: 600 }, SMIX: {} }, { width: 1366, height: 768 }, errors);
    const p = await probe(page); assert.equal(p.overflowX, false, '1366×768: không tràn ngang'); assert.equal(p.btn.shown, true); assert.ok(p.results.r <= p.queue.x + 1, 'cột tìm bài không chồng dải mỏng');
    await page.close();
  }

  await browser.close();
  assert.deepEqual(errors, [], 'không lỗi trang: ' + errors.join(' | '));
  console.log('sidebar-collapse-ui-test: OK');
})().catch(e => { console.error(e); process.exit(1); });
