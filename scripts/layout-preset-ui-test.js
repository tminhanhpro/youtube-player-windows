'use strict';
// UX.10c (Chromium thật) — BỐ CỤC MẪU trên cửa sổ chính: Karaoke lớn · Cưới · Sân khấu, bấm ở ngăn CHUẨN BỊ hoặc chạy bằng lệnh `layout-preset-*`.
// KARAOKE: không có nút, lệnh không chạy, không lưu (R15) · FULL: áp đúng biến CSS/class, lưu MỘT lần, nhớ dấu ✓ (aria-pressed), Cưới/Sân khấu tự mở Bàn LED,
// chỉnh tay thì mất dấu · khoá / ĐANG DIỄN chặn · SMIX nhớ riêng · không tràn ngang / chồng cột ở 1920×1080 và 1366×768.
// Chạy: node scripts/layout-preset-ui-test.js
require('./_them-menu');
process.env.LAYOUT_OLD = '1';
const assert = require('assert');
const { chromium, open, probe } = require('./_layout-ui-helper');
(async () => {
  const browser = await chromium.launch(), errors = [], wait = (p, ms) => p.waitForTimeout(ms);
  const last = page => page.evaluate(() => window.__saved.slice(-1)[0] || null), nSaved = page => page.evaluate(() => window.__saved.length);
  const pressed = page => page.evaluate(() => [...document.querySelectorAll('#prepPop [data-preset]')].map(b => b.dataset.preset + ':' + b.getAttribute('aria-pressed')).join(','));
  const vars = page => page.evaluate(() => ['--lay-rw', '--lay-qw', '--lay-cr', '--lay-pw'].map(k => document.documentElement.style.getPropertyValue(k) || document.querySelector('.cbody').style.getPropertyValue(k) || ''));
  const rootVar = (page, k) => page.evaluate(k => getComputedStyle(document.documentElement).getPropertyValue(k).trim() || getComputedStyle(document.querySelector('.cbody')).getPropertyValue(k).trim(), k);
  const pick = async (page, id) => { await page.click('#prepBtn'); await wait(page, 100); await page.click('#prepPreset' + id); await wait(page, 200); };

  // ---- KARAOKE: không thấy gì, lệnh từ chối
  {
    const page = await open(browser, 'KARAOKE', null, null, errors);
    for (const k of ['KaraokeLon', 'Cuoi', 'SanKhau']) assert.equal(await page.locator('#prepPreset' + k).isVisible(), false, 'KARAOKE: không thấy nút ' + k);
    const r = await page.evaluate(() => window.ytpCmds.run('layout-preset-cuoi', { mode: 'KARAOKE' })); await wait(page, 100);
    assert.notEqual(r && r.ok, true, 'KARAOKE: lệnh không chạy'); assert.equal(await nSaved(page), 0, 'KARAOKE: không lưu'); assert.deepEqual((await probe(page)).cls, [], 'KARAOKE: không class lay-*');
    assert.equal(await page.evaluate(() => window.ytpLayoutCtl.applyPreset('cuoi')), false, 'KARAOKE: applyPreset trả false');
    await page.close();
  }

  // ---- FULL: áp từng bố cục
  {
    const page = await open(browser, 'FULL', null, null, errors);
    const base = await probe(page); const q0 = base.queue.w, res0 = base.results.w;
    await page.click('#prepBtn'); await wait(page, 100);
    for (const k of ['KaraokeLon', 'Cuoi', 'SanKhau']) assert.equal(await page.locator('#prepPreset' + k).isVisible(), true, 'CHUẨN BỊ có nút ' + k);
    assert.equal(await pressed(page), 'karaoke-lon:false,cuoi:false,san-khau:false', 'chưa có bố cục mẫu nào được ✓'); await page.keyboard.press('Escape'); await wait(page, 80);

    // Karaoke lớn: cột tìm bài rộng hơn, khối phải gọn
    await pick(page, 'KaraokeLon'); let p = await probe(page);
    assert.equal(await page.evaluate(() => document.getElementById('prepPop').hidden), true, 'bấm xong ngăn đóng');
    assert.equal(p.right.w, 440, 'Karaoke lớn: khối phải 440'); assert.equal(p.queue.w, 300, 'Hàng đợi 300'); assert.ok(p.results.w > res0, 'cột tìm bài rộng ra: ' + res0 + ' → ' + p.results.w);
    assert.equal(await nSaved(page), 1, 'lưu một lần'); assert.equal((await last(page)).FULL.preset, 'karaoke-lon'); assert.equal((await last(page)).SMIX.preset, null, 'SMIX không bị đụng');
    await page.click('#prepBtn'); await wait(page, 100); assert.equal(await pressed(page), 'karaoke-lon:true,cuoi:false,san-khau:false', 'dấu ✓ đúng bố cục'); await page.keyboard.press('Escape'); await wait(page, 80);

    // Cưới: Hàng đợi thu gọn, ô clip to hơn, tự mở Bàn LED
    await pick(page, 'Cuoi'); p = await probe(page);
    assert.ok(p.cls.includes('lay-qc'), 'Cưới: Hàng đợi thu gọn'); assert.equal(p.right.w, 560); assert.equal(await rootVar(page, '--lay-cr'), '4rem', 'ô clip 64 điểm = 4rem');
    assert.equal(await page.locator('#ledPanel').isVisible(), true, 'Cưới: Bàn LED đã mở'); assert.equal((await last(page)).FULL.preset, 'cuoi');
    // Sân khấu
    await pick(page, 'SanKhau'); p = await probe(page);
    assert.equal(p.right.w, 600); assert.equal(await rootVar(page, '--lay-cr'), '4.75rem'); assert.equal(await rootVar(page, '--lay-pw'), '14rem', 'Preview to hơn'); assert.equal((await last(page)).FULL.preset, 'san-khau');
    assert.equal(p.overflowX, false, 'không tràn ngang'); assert.ok(p.results.r <= p.queue.x + 1 && p.queue.r <= p.right.x + 1, 'các cột không chồng nhau'); assert.ok(p.results.w >= 520, 'cột tìm bài ≥ 520: ' + p.results.w);
    // áp lần nữa = không đổi gì, không lưu thêm cũng được; chỉ cần vẫn đúng trạng thái
    const n = await nSaved(page); await pick(page, 'SanKhau'); assert.equal((await last(page)).FULL.preset, 'san-khau'); assert.ok((await nSaved(page)) - n <= 1);

    // chỉnh tay → mất dấu ✓
    await page.focus('#laySepR'); await page.keyboard.press('ArrowLeft'); await wait(page, 150);
    assert.equal((await last(page)).FULL.preset, null, 'chỉnh tay xoá dấu bố cục mẫu'); await page.click('#prepBtn'); await wait(page, 100); assert.equal(await pressed(page), 'karaoke-lon:false,cuoi:false,san-khau:false'); await page.keyboard.press('Escape'); await wait(page, 80);

    // «Về kích thước mặc định» → bỏ hết
    await page.click('#prepBtn'); await wait(page, 100); await page.click('#prepSizeReset'); await wait(page, 200);
    p = await probe(page); assert.deepEqual(p.cls, [], 'về mặc định gỡ lay-*'); assert.equal(p.right.w, 520); assert.equal(await rootVar(page, '--lay-cr'), '', 'không còn biến ô clip');

    // qua sổ lệnh + tìm lệnh Ctrl+Shift+P (không dấu)
    const viaReg = await page.evaluate(() => { const r = window.ytpCmds; return ['karaoke-lon', 'cuoi', 'san-khau'].map(i => { const c = r.get('layout-preset-' + i); return c ? c.tier + ':' + c.modes.join('/') : null; }).join(' '); });
    assert.equal(viaReg, '2:FULL/SMIX 2:FULL/SMIX 2:FULL/SMIX', 'ba lệnh Tầng 2 chỉ FULL/SMIX');
    await page.evaluate(() => window.ytpCmds.run('layout-preset-karaoke-lon', { mode: 'FULL' })); await wait(page, 200); assert.equal((await last(page)).FULL.preset, 'karaoke-lon', 'chạy qua sổ lệnh');
    await page.keyboard.press('Control+Shift+P'); await wait(page, 200); await page.keyboard.type('bo cuc mau'); await wait(page, 200);
    const found = await page.evaluate(() => [...document.querySelectorAll('[role=dialog] *, .palette *, #palList *')].map(e => e.textContent).join(' '));
    assert.ok(found.includes('Bố cục mẫu: Cưới') && found.includes('Bố cục mẫu: Sân khấu'), 'Ctrl+Shift+P «bo cuc mau» thấy các bố cục'); await page.keyboard.press('Escape'); await wait(page, 100);

    // khoá: từ chối, không đổi, không lưu
    await page.click('#prepBtn'); await wait(page, 100); await page.click('#prepSizeLock'); await wait(page, 150);
    const nl = await nSaved(page), slot = JSON.stringify((await last(page)).FULL);
    await pick(page, 'Cuoi'); assert.equal(await nSaved(page), nl, 'khoá: không lưu'); assert.equal(JSON.stringify((await last(page)).FULL), slot, 'khoá: không đổi');
    assert.ok(await page.evaluate(() => /khoá/i.test(document.body.innerText)), 'có báo lý do khoá');
    await page.click('#prepBtn'); await wait(page, 100); await page.click('#prepSizeLock'); await wait(page, 150);

    // ĐANG DIỄN: tự khoá
    await page.click('#liveSw'); await wait(page, 400); const nd = await nSaved(page);
    await page.evaluate(() => window.ytpLayoutCtl.applyPreset('san-khau')); await wait(page, 150); assert.equal(await nSaved(page), nd, 'ĐANG DIỄN: không đổi bố cục mẫu');
    await page.close();
  }

  // ---- SMIX nhớ riêng; mở lại giữ nguyên
  {
    const page = await open(browser, 'SMIX', { v: 1, FULL: { preset: 'cuoi', qc: true, rw: 560, cr: 64 }, SMIX: {} }, null, errors);
    let p = await probe(page); assert.deepEqual(p.cls, [], 'SMIX: không lấy bố cục của FULL');
    await pick(page, 'KaraokeLon'); assert.equal((await last(page)).SMIX.preset, 'karaoke-lon', 'SMIX nhớ riêng'); assert.equal((await last(page)).FULL.preset, 'cuoi', 'FULL giữ nguyên');
    await page.close();
    const page2 = await open(browser, 'FULL', { v: 1, FULL: { preset: 'san-khau', qc: true, rw: 600, cr: 76, pw: 224 }, SMIX: {} }, null, errors);
    p = await probe(page2); assert.ok(p.cls.includes('lay-qc'), 'mở lại: vẫn đúng bố cục'); assert.equal(await rootVar(page2, '--lay-pw'), '14rem'); await page2.click('#prepBtn'); await wait(page2, 100); assert.equal(await pressed(page2), 'karaoke-lon:false,cuoi:false,san-khau:true', 'mở lại: dấu ✓ đúng');
    await page2.close();
  }

  // ---- 1366×768: không tràn, không chồng, cột tìm bài ≥ 520/(1366/1920)
  for (const [id, k] of [['karaoke-lon', 'KaraokeLon'], ['cuoi', 'Cuoi'], ['san-khau', 'SanKhau']]) {
    const page = await open(browser, 'FULL', null, { width: 1366, height: 768 }, errors);
    await pick(page, k); const p = await probe(page);
    assert.equal(p.overflowX, false, '1366×768 / ' + id + ': không tràn ngang'); assert.ok(p.results.r <= p.queue.x + 1 && p.queue.r <= p.right.x + 1, '1366×768 / ' + id + ': không chồng cột');
    assert.ok(p.results.w >= 520, '1366×768 / ' + id + ': cột tìm bài ≥ 520 (' + p.results.w + ')');
    await page.close();
  }

  await browser.close();
  assert.deepEqual(errors, [], 'không lỗi trang: ' + errors.join(' | '));
  console.log('layout-preset-ui-test: OK');
})().catch(e => { console.error(e); process.exit(1); });
