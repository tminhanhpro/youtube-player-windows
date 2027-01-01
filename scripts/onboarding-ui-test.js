'use strict';
// UX.12b-2 (Chromium thật) — HƯỚNG DẪN LẦN ĐẦU, lớp giao diện: máy mới tự chạy 5 bước (khung sáng đè đúng nút, Lùi/Tiếp/Xong, Esc = bỏ qua) ·
// máy cũ được HỎI (Xem hướng dẫn / Để sau) · KARAOKE không dựng gì và không gọi IPC (R15) · ĐANG DIỄN không tự hiện · Enter không lọt xuống nút GO ·
// «Xem lại» bằng tay (ytpOnboardUI.start('replay')) không ghi «đã hiện» · đổi sang KARAOKE khi đang mở thì tự đóng · bước có nút bị ẩn thì bỏ qua.
// Chạy: node scripts/onboarding-ui-test.js
require('./_them-menu');
const path = require('path'), assert = require('assert');
const { chromium } = require('playwright');
const R = f => 'file://' + path.join(__dirname, '..', 'renderer', f);
(async () => {
  const browser = await chromium.launch(), errors = [];
  const wait = (p, ms) => p.waitForTimeout(ms);
  // saved: undefined = bản ghi trống (người dùng cũ → 'ask'); 'pending' = máy mới
  async function dash(mode, saved, opts) {
    const page = await browser.newPage({ viewport: { width: 1920, height: 1080 } });
    page.on('pageerror', e => errors.push(String(e)));
    await page.addInitScript(([mode, saved, live0]) => {
      let live = !!live0;
      let ob = saved === 'pending' ? { v: 1, status: 'pending', step: 0, at: null } : (saved || { v: 1, status: null, step: 0, at: null });
      window.__calls = []; window.__ob = [];
      const O = () => window.ytpOnboard;
      window.ytp = {
        on: () => () => {}, send: () => {},
        call: async (m, a) => {
          window.__calls.push(m);
          if (m === 'initial') return { cats: [], favs: [], search: { version: 1, query: '', source: 'tv', results: [], hasMore: false, page: 0, loading: false, error: null } };
          if (m === 'getMode') return mode;
          if (m === 'bannerInit') return { list: [], cur: null, colors: ['#ffffff'] };
          if (m === 'sfxList' || m === 'dlIds') return [];
          if (m === 'getLedDrawer') return false;
          if (m === 'showModeGet') return { live: live && mode !== 'KARAOKE', output: false, blocking: false };
          if (m === 'showModeSet') { live = a[0] === true && mode !== 'KARAOKE'; return { live, output: false, blocking: false }; }
          if (m === 'setScreen') return a[0];
          if (m === 'getSettings') return { tvOutput: 'AUTO' };
          if (m === 'onboardingGet') return { action: O().decide(ob, mode), state: ob };
          if (m === 'onboardingBegin') { ob = O().begin(ob, a[0]); window.__ob.push(['begin', a[0], ob.status]); return ob; }
          if (m === 'onboardingFinish') { ob = O().finish(ob, a[0], a[1]); window.__ob.push(['finish', a[0], a[1], ob.status]); return ob; }
          return null;
        }
      };
    }, [mode, saved, !!(opts && opts.live)]);
    await page.goto(R('dashboard.html')); await wait(page, (opts && opts.settle) || 1800);
    return page;
  }
  const st = page => page.evaluate(() => window.ytpOnboardUI.state());
  const info = page => page.evaluate(() => {
    const r = document.getElementById('obRoot'); if (!r) return null;
    const h = r.querySelector('.obhole'), c = r.querySelector('.obcard'), hr = h.getBoundingClientRect(), cr = c.getBoundingClientRect();
    return { title: r.querySelector('.obtitle').textContent, count: r.querySelector('.obcount').textContent, holeShown: !h.hidden, hole: { l: hr.left, t: hr.top, r: hr.right, b: hr.bottom },
      card: { l: cr.left, t: cr.top, r: cr.right, b: cr.bottom }, next: r.querySelector('#obNext').textContent, backDisabled: r.querySelector('#obBack').disabled, side: c.dataset.side,
      focus: document.activeElement && document.activeElement.id };
  });
  const rectOf = (page, sel) => page.evaluate(s => { const r = document.querySelector(s).getBoundingClientRect(); return { l: r.left, t: r.top, r: r.right, b: r.bottom }; }, sel);
  const obCalls = page => page.evaluate(() => window.__ob);
  const nonOb = page => page.evaluate(() => window.__calls.filter(m => !/^(onboarding|sysmon|kmixFpsGet|projectState|tv2State)/.test(m)).length);
  const inside = (inner, outer, tol) => inner.l >= outer.l - tol && inner.t >= outer.t - tol && inner.r <= outer.r + tol && inner.b <= outer.b + tol;
  const TARGETS = ['#modeBtn', '#cmdBar', '#cmdMore', '#prepBtn', null];   // S11.7e: khung Console chỉ vào chỗ thay thế của dải đã ẩn

  // ---- KARAOKE: không dựng node, không gọi IPC onboarding (R15) — kể cả máy mới
  {
    const page = await dash('KARAOKE', 'pending');
    assert.equal(await page.evaluate(() => !!document.getElementById('obRoot')), false, 'KARAOKE: không có lớp hướng dẫn');
    assert.equal(await page.evaluate(() => window.__calls.some(m => /^onboarding/.test(m))), false, 'KARAOKE: không gọi onboarding* nào');
    assert.equal(await page.evaluate(() => window.ytpOnboardUI.start('tour')), false, 'KARAOKE: start() từ chối');
    assert.equal(await page.evaluate(() => window.ytpOnboardUI.start('replay')), false, 'KARAOKE: xem lại cũng không mở');
    assert.equal(await page.evaluate(() => window.ytpOnboardUI.start('ask')), false, 'KARAOKE: câu hỏi cũng không mở');
    await page.close();
  }

  // ---- FULL, máy mới: tự chạy 5 bước, đi hết → 'finished'
  {
    const page = await dash('FULL', 'pending');
    assert.deepEqual(await obCalls(page), [['begin', 'tour', 'shown']], 'ghi «đã hiện» NGAY khi hiện, đúng một lần');
    assert.deepEqual(await st(page), { kind: 'tour', i: 0, n: 5, id: 'mode' }, 'đủ 5 bước, bắt đầu ở bước 1');
    for (let i = 0; i < 5; i++) {
      const s = await st(page), v = await info(page);
      assert.equal(s.i, i); assert.equal(v.count, 'Bước ' + (i + 1) + '/5');
      assert.equal(v.backDisabled, i === 0, 'Lùi tắt ở bước đầu');
      assert.equal(v.next, i === 4 ? 'Xong' : 'Tiếp', 'bước cuối đổi thành Xong');
      assert.equal(v.focus, 'obNext', 'tiêu điểm ở nút Tiếp');
      if (TARGETS[i]) {
        assert.equal(v.holeShown, true, 'bước ' + (i + 1) + ': có khung sáng');
        const t = await rectOf(page, TARGETS[i] === '#prepBtn' ? '#cmdMore' : TARGETS[i]);   // S2.6: CHUẨN BỊ nằm trong «Thêm»
        assert.ok(inside(t, v.hole, 2), 'bước ' + (i + 1) + ': khung sáng bao trọn ' + TARGETS[i] + ' ' + JSON.stringify([t, v.hole]));
        const overlap = !(v.card.r <= v.hole.l || v.card.l >= v.hole.r || v.card.b <= v.hole.t || v.card.t >= v.hole.b);
        assert.equal(overlap, false, 'bước ' + (i + 1) + ': thẻ chữ không che nút đang chỉ');
      } else { assert.equal(v.holeShown, false, 'bước cuối (Ctrl+Shift+P): không chỉ nút nào'); assert.equal(v.side, 'center'); }
      assert.ok(v.card.l >= 0 && v.card.t >= 0 && v.card.r <= 1920 && v.card.b <= 1080, 'thẻ nằm trong màn hình');
      if (i === 1) { await page.click('#obBack'); assert.equal((await st(page)).i, 0, 'Lùi về bước 1'); await page.click('#obNext'); assert.equal((await st(page)).i, 1); }
      if (i < 4) await page.click('#obNext');
    }
    assert.equal((await info(page)).title, 'Tìm lệnh nhanh');
    await page.click('#obNext');                                                       // Xong
    assert.equal(await page.evaluate(() => !!document.getElementById('obRoot')), false, 'xong → gỡ lớp hướng dẫn');
    const ob = await obCalls(page); assert.deepEqual(ob[ob.length - 1], ['finish', 'finished', 4, 'finished'], 'ghi kết cục «finished»');
    await wait(page, 1200);
    assert.equal((await obCalls(page)).filter(x => x[0] === 'begin').length, 1, 'không tự hiện lại');
    await page.close();
  }

  // ---- FULL, máy mới: Esc = bỏ qua giữa chừng; Enter đi tiếp mà KHÔNG chạy nút GO bên dưới
  {
    const page = await dash('FULL', 'pending');
    const before = await nonOb(page);
    await page.keyboard.press('Enter'); await wait(page, 150);
    assert.equal((await st(page)).i, 1, 'Enter = bước kế');
    await page.keyboard.press('ArrowRight'); await wait(page, 100); assert.equal((await st(page)).i, 2, '→ = bước kế');
    await page.keyboard.press('ArrowLeft'); await wait(page, 100); assert.equal((await st(page)).i, 1, '← = lùi');
    await page.keyboard.press('Control+Shift+P'); await wait(page, 150);
    assert.equal(await page.evaluate(() => { const p = document.getElementById('palBox') || document.getElementById('palRoot') || document.getElementById('palBack'); return !!(p && p.getClientRects().length); }), false, 'Ctrl+Shift+P không mở hộp tìm lệnh khi đang hướng dẫn');
    assert.equal(await nonOb(page), before, 'phím trong hướng dẫn không gọi lệnh nào của app (GO/…)');
    // Tab xoay vòng trong thẻ
    for (let i = 0; i < 6; i++) { await page.keyboard.press('Tab'); assert.ok(await page.evaluate(() => document.getElementById('obRoot').contains(document.activeElement)), 'Tab không rời khỏi thẻ'); }
    await page.keyboard.press('Escape'); await wait(page, 150);
    assert.equal(await page.evaluate(() => !!document.getElementById('obRoot')), false, 'Esc đóng');
    const ob = await obCalls(page); assert.deepEqual(ob[ob.length - 1], ['finish', 'skipped', 1, 'skipped'], 'Esc ghi «skipped» kèm bước đang xem');
    await page.close();
  }

  // ---- FULL, máy mới: nút «Bỏ qua»; nút gốc bên dưới không bấm được khi lớp đang mở
  {
    const page = await dash('FULL', 'pending');
    const hit = await page.evaluate(() => { const b = document.getElementById('modeBtn').getBoundingClientRect(); const e = document.elementFromPoint(b.left + b.width / 2, b.top + b.height / 2); return !!(e && e.closest('#obRoot')); });
    assert.equal(hit, true, 'lớp hướng dẫn chặn chuột xuống nút bên dưới');
    await page.click('#obSkip'); await wait(page, 100);
    assert.equal(await page.evaluate(() => !!document.getElementById('obRoot')), false);
    const ob = await obCalls(page); assert.equal(ob[ob.length - 1][1], 'skipped');
    await page.close();
  }

  // ---- SMIX cũng chạy
  {
    const page = await dash('SMIX', 'pending');
    assert.deepEqual(await st(page), { kind: 'tour', i: 0, n: 5, id: 'mode' }, 'SMIX: có hướng dẫn 5 bước');
    await page.close();
  }

  // ---- Người dùng cũ: được HỎI; «Để sau» → declined, không hỏi lại
  {
    const page = await dash('FULL', undefined);
    assert.deepEqual(await obCalls(page), [['begin', 'ask', 'asked']], 'ghi «đã hỏi» ngay khi hiện câu hỏi');
    assert.deepEqual(await st(page), { kind: 'ask', i: 0, n: 0, id: 'ask' });
    const v = await info(page); assert.equal(v.title, 'Xem hướng dẫn giao diện mới?'); assert.equal(v.holeShown, false, 'câu hỏi: không chỉ nút nào');
    assert.equal(await page.evaluate(() => document.getElementById('obNext').hidden), true, 'câu hỏi chỉ có 2 nút');
    await page.click('#obSkip'); await wait(page, 100);
    assert.equal(await page.evaluate(() => !!document.getElementById('obRoot')), false);
    const ob = await obCalls(page); assert.deepEqual(ob[ob.length - 1], ['finish', 'declined', 0, 'declined']);
    await page.close();
  }
  // ---- Người dùng cũ: Esc cũng = «Để sau»
  {
    const page = await dash('FULL', undefined);
    await page.keyboard.press('Escape'); await wait(page, 100);
    const ob = await obCalls(page); assert.equal(ob[ob.length - 1][1], 'declined', 'Esc ở câu hỏi = Để sau');
    await page.close();
  }
  // ---- Người dùng cũ: «Xem hướng dẫn» → chạy 5 bước → finished
  {
    const page = await dash('FULL', undefined);
    await page.click('#obBack'); await wait(page, 150);                                  // nút «Xem hướng dẫn» (ô Lùi dùng lại)
    assert.deepEqual(await st(page), { kind: 'tour', i: 0, n: 5, id: 'mode' }, 'đồng ý → vào hướng dẫn 5 bước');
    for (let i = 0; i < 5; i++) await page.click('#obNext');
    assert.equal(await page.evaluate(() => !!document.getElementById('obRoot')), false);
    const ob = await obCalls(page); assert.deepEqual(ob[ob.length - 1], ['finish', 'finished', 4, 'finished']);
    await page.close();
  }

  // ---- Đã xem rồi (finished): không tự hiện; «Xem lại» bằng tay mở được, KHÔNG ghi «đã hiện» mới, kết thúc vẫn 'finished'
  {
    const page = await dash('FULL', { v: 1, status: 'finished', step: 4, at: '2026-12-06T00:00:00.000Z' });
    assert.equal(await page.evaluate(() => !!document.getElementById('obRoot')), false, 'đã xem: không tự hiện');
    assert.equal(await page.evaluate(() => window.ytpOnboardUI.start('replay')), true, 'xem lại bằng tay mở được');
    assert.equal((await st(page)).n, 5);
    assert.equal((await obCalls(page)).filter(x => x[0] === 'begin').length, 0, 'xem lại không ghi «đã hiện»');
    await page.keyboard.press('Escape'); await wait(page, 100);
    const ob = await obCalls(page); assert.equal(ob[ob.length - 1][3], 'finished', 'bỏ qua khi xem lại không làm mất «đã xem xong»');
    await page.close();
  }

  // ---- Bước có nút bị ẩn thì bỏ qua (kế hoạch theo phần tử đang hiện)
  {
    const page = await dash('FULL', { v: 1, status: 'finished', step: 4, at: null });
    await page.evaluate(() => { document.getElementById('modeBtn').style.display = 'none'; });   // S11.7e: dải GO có chỗ thay thế nên thử bỏ qua bằng nút không có chỗ thay thế
    assert.equal(await page.evaluate(() => window.ytpOnboardUI.start('replay')), true);
    assert.deepEqual(await st(page), { kind: 'tour', i: 0, n: 4, id: 'show' }, 'ẩn nút chế độ → còn 4 bước, đánh số lại 1/4…');
    assert.equal((await info(page)).count, 'Bước 1/4');
    await page.close();
  }

  // ---- Đổi sang KARAOKE khi đang mở → tự đóng (ghi 'skipped'); vào ĐANG DIỄN cũng vậy
  {
    const page = await dash('FULL', 'pending');
    assert.equal((await st(page)).kind, 'tour');
    await page.evaluate(() => { document.body.classList.remove('m-full'); document.body.classList.add('m-karaoke'); }); await wait(page, 200);
    assert.equal(await page.evaluate(() => !!document.getElementById('obRoot')), false, 'sang KARAOKE: tự đóng');
    assert.equal((await obCalls(page)).slice(-1)[0][1], 'skipped');
    await page.close();
    const p2 = await dash('FULL', 'pending');
    assert.equal((await st(p2)).kind, 'tour');
    await p2.evaluate(() => document.getElementById('liveSw').click()); await wait(p2, 300);   // bấm công tắc CHUẨN BỊ → ĐANG DIỄN thật
    assert.equal(await p2.evaluate(() => document.body.classList.contains('m-live')), true, 'đã vào ĐANG DIỄN');
    assert.equal(await p2.evaluate(() => !!document.getElementById('obRoot')), false, 'vào ĐANG DIỄN: tự đóng');
    await p2.close();
  }

  // ---- ĐANG DIỄN: máy mới không tự hiện hướng dẫn
  {
    const page = await dash('FULL', 'pending', { live: true });
    assert.equal(await page.evaluate(() => document.body.classList.contains('m-live')), true, 'máy mở ra đã ở ĐANG DIỄN');
    await wait(page, 1200);
    assert.equal(await page.evaluate(() => !!document.getElementById('obRoot')), false, 'ĐANG DIỄN: không tự hiện');
    await page.close();
  }

  // ---- màn nhỏ 1366×768: thẻ vẫn nằm trong màn hình ở mọi bước
  {
    const page = await dash('FULL', { v: 1, status: 'finished', step: 4, at: null });
    await page.setViewportSize({ width: 1366, height: 768 }); await wait(page, 300);
    await page.evaluate(() => window.ytpOnboardUI.start('replay'));
    for (let i = 0; i < 5; i++) {
      const v = await info(page); assert.ok(v.card.l >= 0 && v.card.t >= 0 && v.card.r <= 1366 && v.card.b <= 768, '1366×768 bước ' + (i + 1) + ': thẻ trong màn hình ' + JSON.stringify(v.card));
      if (i < 4) await page.click('#obNext');
    }
    await page.close();
  }

  await browser.close();
  assert.deepEqual(errors, [], 'không lỗi JS trong trang: ' + errors.join(' | '));
  console.log('onboarding-ui-test: OK');
})().catch(e => { console.error(e); process.exit(1); });
