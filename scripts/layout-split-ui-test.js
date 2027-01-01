'use strict';
// UX.10b (Chromium thật) — HAI THANH CHIA kéo được + khoá + về mặc định. KARAOKE: không thấy thanh chia, không biến --lay-*, bề rộng y như cũ (R15) ·
// FULL: kéo thanh chia phải đổi bề rộng khối bên phải (ép khoảng 400–760), kéo thanh chia trái đổi bề rộng Hàng đợi (cột tìm bài còn ≥ 520), ←/→ ±16 · Shift ±64,
// nhấp đúp = mặc định, lưu qua setUiLayout MỘT lần khi thả chuột, khoá / ĐANG DIỄN chặn kéo, kéo không làm tràn ngang · SMIX có riêng bố cục · sự kiện ui-layout từ nơi khác được nhận.
// Chạy: node scripts/layout-split-ui-test.js
require('./_them-menu');
process.env.LAYOUT_OLD = '1';
const assert = require('assert');
const { chromium, open, probe } = require('./_layout-ui-helper');
(async () => {
  const browser = await chromium.launch(), errors = [], wait = (p, ms) => p.waitForTimeout(ms);
  const center = async (page, sel) => page.evaluate(s => { const r = document.querySelector(s).getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2, left: r.left }; }, sel);
  const dragTo = async (page, sel, x) => { const c = await center(page, sel); await page.mouse.move(c.x, c.y); await page.mouse.down(); await page.mouse.move((c.x + x) / 2, c.y, { steps: 3 }); await page.mouse.move(x, c.y, { steps: 3 }); await page.mouse.up(); await wait(page, 120); };
  const saved = page => page.evaluate(() => window.__saved.length);
  const dbl = async (page, sel) => { const c = await center(page, sel); await page.mouse.dblclick(c.x, c.y); await wait(page, 120); };   // thanh chia rộng 0 (vùng bấm là ::before 16px): bấm bằng toạ độ như người dùng

  // ---- KARAOKE (R15)
  {
    const page = await open(browser, 'KARAOKE', null, null, errors);
    const p = await probe(page);
    assert.equal(p.sepQ.shown, false, 'KARAOKE: không thấy thanh chia Hàng đợi'); assert.equal(p.sepR.shown, false, 'KARAOKE: không thấy thanh chia khối phải'); assert.equal(p.btn.shown, false, 'KARAOKE: không có nút thu gọn');
    assert.equal(p.right.w, 520, 'KARAOKE: khối phải 520 như cũ (' + p.right.w + ')'); assert.deepEqual(p.cls, [], 'KARAOKE: không class lay-*'); assert.deepEqual(p.vars, ['', ''], 'KARAOKE: không biến --lay-*');
    // dù máy có lưu sẵn bố cục FULL, KARAOKE vẫn không áp
    await page.evaluate(() => window.ytpLayoutCtl.set({ v: 1, FULL: { rw: 640, qc: true }, SMIX: {} })); await wait(page, 100);
    const q = await probe(page); assert.equal(q.right.w, 520, 'KARAOKE: bố cục đã lưu của FULL không đụng tới KARAOKE'); assert.deepEqual(q.cls, []);
    await page.keyboard.press('Tab'); await page.close();
  }

  // ---- FULL
  {
    const page = await open(browser, 'FULL', null, null, errors);
    let p = await probe(page);
    assert.equal(p.sepQ.shown && p.sepR.shown, true, 'FULL: thấy 2 thanh chia'); assert.equal(p.right.w, 520, 'mặc định 520'); assert.deepEqual(p.cls, []); assert.equal(p.overflowX, false);
    const rl0 = await page.evaluate(() => ({ role: [...document.querySelectorAll('.laysep')].map(e => e.getAttribute('role') + '/' + e.getAttribute('aria-orientation') + '/' + e.tabIndex) }));
    assert.deepEqual(rl0.role, ['separator/vertical/0', 'separator/vertical/0'], 'role=separator, tab được');
        assert.ok(p.queue.x - p.results.r >= 14 && p.queue.x - p.results.r <= 18, 'khoảng cách results–queue vẫn 16 (thanh chia không làm lệch bố cục): ' + (p.queue.x - p.results.r));
    assert.ok(p.right.x - (p.queue.r) >= 14 && p.right.x - p.queue.r <= 18, 'khoảng cách queue–right vẫn 16: ' + (p.right.x - p.queue.r));

    // kéo thanh chia phải sang trái 200 px (=> khối phải rộng thêm ~200 điểm)
    const cR = await center(page, '#laySepR'); await dragTo(page, '#laySepR', cR.x - 200);
    p = await probe(page); assert.ok(p.right.w >= 700 && p.right.w <= 730, 'kéo trái 200: khối phải ≈ 720 (' + p.right.w + ')'); assert.equal(p.overflowX, false, 'không tràn ngang');
    assert.equal(await saved(page), 1, 'chỉ lưu MỘT lần khi thả chuột'); { const sv = await page.evaluate(() => window.__saved[0].FULL.rw); assert.ok(Math.abs(sv - p.right.w) <= 2, 'giá trị lưu = bề rộng đang thấy: ' + sv + ' vs ' + p.right.w); }
    assert.ok(p.cls.length === 0 || !p.cls.includes('lay-qc'), 'chưa thu gọn'); assert.ok(p.vars[0].endsWith('rem'), 'biến --lay-rw: ' + p.vars[0]);
    // ép khoảng: kéo quá xa => 760
    const cR2 = await center(page, '#laySepR'); await dragTo(page, '#laySepR', cR2.x - 900); p = await probe(page); assert.equal(p.right.w, 760, 'trần 760 (' + p.right.w + ')');
    const cR3 = await center(page, '#laySepR'); await dragTo(page, '#laySepR', cR3.x + 900); p = await probe(page); assert.equal(p.right.w, 400, 'sàn 400 (' + p.right.w + ')');
    assert.ok(p.results.w >= 520 - 4, 'cột tìm bài vẫn ≥ 520: ' + p.results.w);

    // nhấp đúp = mặc định
    await dbl(page, '#laySepR'); p = await probe(page); assert.equal(p.right.w, 520, 'nhấp đúp: về 520'); assert.equal(p.vars[0], '', 'biến được gỡ');

    // bàn phím: ← = thanh chia sang trái = khối phải rộng thêm 16; Shift = 64; → ngược lại
    await page.focus('#laySepR'); await page.keyboard.press('ArrowLeft'); await wait(page, 100); p = await probe(page); assert.equal(p.right.w, 536, '← +16');
    await page.keyboard.press('Shift+ArrowLeft'); await wait(page, 100); p = await probe(page); assert.equal(p.right.w, 600, 'Shift+← +64');
    await page.keyboard.press('ArrowRight'); await wait(page, 100); p = await probe(page); assert.equal(p.right.w, 584, '→ −16');
    const nv = await page.evaluate(() => document.getElementById('laySepR').getAttribute('aria-valuenow')); assert.equal(nv, '584', 'aria-valuenow theo bề rộng');

    // thanh chia Hàng đợi: kéo sang trái 120 => Hàng đợi rộng thêm ~120
    const before = (await probe(page)).queue.w; const cQ = await center(page, '#laySepQ'); await dragTo(page, '#laySepQ', cQ.x - 120);
    p = await probe(page); assert.ok(p.queue.w >= before + 100 && p.queue.w <= before + 140, 'Hàng đợi rộng thêm ~120: ' + before + ' → ' + p.queue.w); assert.ok(p.cls.includes('lay-qw'), 'class lay-qw');
    assert.ok(p.results.w >= 516, 'cột tìm bài ≥ 520 (' + p.results.w + ')');
    const cQ2 = await center(page, '#laySepQ'); await dragTo(page, '#laySepQ', cQ2.x - 800); p = await probe(page); assert.ok(p.results.w >= 516, 'kéo quá tay: cột tìm bài vẫn ≥ 520 (' + p.results.w + ')'); assert.ok(p.queue.w <= 640, 'Hàng đợi ≤ 640');
    await dbl(page, '#laySepQ'); p = await probe(page); assert.ok(!p.cls.includes('lay-qw'), 'nhấp đúp Hàng đợi: về mặc định'); assert.equal(p.vars[1], '', 'biến --lay-qw được gỡ');

    // đổi khối phải làm trần Hàng đợi hạ xuống (kéo khối phải rộng khi Hàng đợi đang rộng)
    await page.evaluate(() => window.ytpLayoutCtl.set({ v: 1, FULL: { qw: 640, rw: null }, SMIX: {} })); await wait(page, 100);
    const cR4 = await center(page, '#laySepR'); await dragTo(page, '#laySepR', cR4.x - 150); p = await probe(page); assert.ok(p.results.w >= 516, 'kéo khối phải: cột tìm bài vẫn ≥ 520 (' + p.results.w + ')'); assert.equal(p.overflowX, false);
    await page.evaluate(() => window.ytpLayoutCtl.set({ v: 1, FULL: {}, SMIX: {} })); await wait(page, 100);

    // ---- khoá: không kéo được
    await page.evaluate(() => window.ytpLayoutCtl.toggleLock()); await wait(page, 150);
    p = await probe(page); assert.equal(p.sepRDis, 'true'); assert.equal(p.sepQDis, 'true');
    const n0 = await saved(page), w0 = p.right.w; const c5 = await center(page, '#laySepR'); await dragTo(page, '#laySepR', c5.x - 200); p = await probe(page);
    assert.equal(p.right.w, w0, 'khoá: kéo không đổi'); assert.equal(await saved(page), n0, 'khoá: không lưu thêm');
    await page.focus('#laySepR'); await page.keyboard.press('ArrowLeft'); await wait(page, 80); assert.equal((await probe(page)).right.w, w0, 'khoá: phím không đổi');
    await dbl(page, '#laySepR'); assert.equal((await probe(page)).right.w, w0, 'khoá: nhấp đúp không đổi');
    await page.evaluate(() => window.ytpLayoutCtl.toggleLock()); await wait(page, 150); p = await probe(page); assert.equal(p.sepRDis, 'false', 'mở khoá');
    const c6 = await center(page, '#laySepR'); await dragTo(page, '#laySepR', c6.x - 100); assert.ok((await probe(page)).right.w > w0 + 80, 'mở khoá: kéo lại được');

    // ---- ĐANG DIỄN tự khoá
    await page.click('#liveSw'); await wait(page, 400);
    assert.equal(await page.evaluate(() => document.body.classList.contains('m-live')), true); p = await probe(page); assert.equal(p.sepRDis, 'true', 'ĐANG DIỄN: thanh chia tự khoá');
    const wl = p.right.w, nl = await saved(page); const c7 = await center(page, '#laySepR'); await dragTo(page, '#laySepR', c7.x - 150); p = await probe(page); assert.equal(p.right.w, wl, 'ĐANG DIỄN: kéo không đổi'); assert.equal(await saved(page), nl);
    assert.ok(p.sepR.shown, 'thanh chia vẫn thấy (chỉ khoá)'); assert.equal(p.overflowX, false);
    await page.close();
  }

  // ---- ui-layout từ nơi khác (Cài đặt) + khôi phục khi mở lại + SMIX riêng
  {
    const page = await open(browser, 'FULL', { v: 1, FULL: { rw: 600, qw: 360 }, SMIX: { rw: 440 } }, null, errors);
    let p = await probe(page); assert.equal(p.right.w, 600, 'mở lại: nhớ bề rộng khối phải'); assert.ok(Math.abs(p.queue.w - 360) <= 2, 'mở lại: nhớ bề rộng Hàng đợi (' + p.queue.w + ')');
    await page.evaluate(() => (window.__on['ui-layout'] || []).forEach(f => f({ v: 1, FULL: { rw: 480 }, SMIX: {} }))); await wait(page, 120); p = await probe(page); assert.equal(p.right.w, 480, 'nhận ui-layout từ nơi khác');
    await page.close();
    const page2 = await open(browser, 'SMIX', { v: 1, FULL: { rw: 600 }, SMIX: { rw: 440 } }, null, errors);
    p = await probe(page2); assert.equal(p.right.w, 440, 'SMIX có bố cục riêng, không lấy của FULL'); assert.equal(p.sepR.shown, true);
    await page2.close();
  }

  // ---- 1366×768 không tràn ngang
  {
    const page = await open(browser, 'FULL', { v: 1, FULL: { rw: 760, qw: 640 }, SMIX: {} }, { width: 1366, height: 768 }, errors);
    const p = await probe(page); assert.equal(p.overflowX, false, '1366×768 với bố cục lớn nhất: không tràn ngang'); assert.ok(p.results.w >= 516, 'cột tìm bài ≥ 520 điểm thiết kế (' + p.results.w + ')');
    await page.close();
  }

  await browser.close();
  assert.deepEqual(errors, [], 'không lỗi trang: ' + errors.join(' | '));
  console.log('layout-split-ui-test: OK');
})().catch(e => { console.error(e); process.exit(1); });
