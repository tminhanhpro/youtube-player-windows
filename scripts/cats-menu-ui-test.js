'use strict';
// UX.11d (Chromium thật, main giả) — menu «Danh Mục» có đủ Thêm · Sửa · Xoá · Khôi phục ở FULL/SMIX; KARAOKE giữ NGUYÊN (R15: không có «Sửa», không có «Khôi phục» thấy được).
// Chạy: node scripts/cats-menu-ui-test.js
const path = require('path'), assert = require('assert');
const { chromium } = require('playwright');
const R = f => 'file://' + path.join(__dirname, '..', 'renderer', f);
(async () => {
  const browser = await chromium.launch(), errors = [];
  async function dash(mode) {
    const page = await browser.newPage({ viewport: { width: 1920, height: 1080 } });
    page.on('pageerror', e => errors.push(String(e)));
    await page.addInitScript(mode => {
      const handlers = {}; window.__calls = [];
      window.__emit = (ch, d) => (handlers[ch] || []).forEach(h => h(d));
      const DEF = ['Acoustic', 'Jazz', 'Lofi'];
      let cats = [{ name: 'Acoustic', q: 'nhạc acoustic', custom: false }, { name: 'Jazz', q: 'saxophone jazz', custom: false }, { name: 'Rap Việt', q: 'Rap Việt', custom: true }];
      window.ytp = {
        on: (ch, cb) => { (handlers[ch] = handlers[ch] || []).push(cb); return () => {}; }, send: () => {},
        call: async (m, a) => {
          window.__calls.push([m, a]);
          if (m === 'initial') return { cats: cats.slice(), favs: [], search: { version: 1, query: '', source: 'tv', results: [], hasMore: false, page: 0, loading: false, error: null } };
          if (m === 'getMode') return mode;
          if (m === 'bannerInit') return { list: [], cur: null, colors: ['#ffffff'] };
          if (m === 'sfxList' || m === 'dlIds') return [];
          if (m === 'getLedDrawer') return false;
          if (m === 'showModeGet') return { live: false, output: false, blocking: false };
          if (m === 'catRename') {
            const [i, old, nn] = a, n = String(nn || '').replace(/\s+/g, ' ').trim();
            if (!cats[i] || cats[i].name !== old) return { ok: false, changed: false, reason: 'stale' };
            if (!n) return { ok: false, changed: false, reason: 'empty' };
            if (n === old) return { ok: true, changed: false, reason: null };
            if (cats.some((c, j) => j !== i && c.name.toLowerCase() === n.toLowerCase())) return { ok: false, changed: false, reason: 'dup' };
            cats[i] = Object.assign({}, cats[i], { name: n }); window.__emit('cats', cats.slice()); return { ok: true, changed: true, reason: null };
          }
          if (m === 'catsReset') { const miss = DEF.filter(n => !cats.some(c => c.name === n)); miss.slice().reverse().forEach(n => cats.unshift({ name: n, q: 'q ' + n, custom: false })); if (miss.length) window.__emit('cats', cats.slice()); return miss.length; }
          if (m === 'catDelete') { cats.splice(a[0], 1); window.__emit('cats', cats.slice()); return true; }
          return null;
        }
      };
    }, mode);
    await page.goto(R('dashboard.html')); await page.waitForTimeout(700);
    return page;
  }
  const names = p => p.$$eval('#cats .cat .nm', ns => ns.map(n => n.textContent));
  const toast = p => p.evaluate(() => { const t = document.getElementById('toast'); return t.hidden ? '' : t.textContent; });
  const calls = (p, m) => p.evaluate(n => window.__calls.filter(c => c[0] === n), m);
  const shown = (p, sel) => p.evaluate(s => [...document.querySelectorAll(s)].some(e => e.getClientRects().length > 0 && getComputedStyle(e).visibility !== 'hidden'), sel);

  // ---------- FULL
  {
    const p = await dash('FULL');
    await p.click('#catBtn'); await p.waitForTimeout(150);
    // 1) đủ 4 việc ngay trong menu: Thêm (addCat), Khôi phục (resetCat), mỗi dòng có Sửa + Xoá
    assert.deepEqual(await p.$$eval('#catMenu > button', bs => bs.map(b => b.id)), ['addCat', 'suggestCat', 'resetCat']);
    assert.equal(await shown(p, '#resetCat'), true, 'FULL thấy nút Khôi phục');
    assert.equal(await p.$$eval('#cats .cat .edt', e => e.length), 3); assert.equal(await p.$$eval('#cats .cat .del', e => e.length), 3);
    assert.equal(await p.$$eval('#cats .cat .edt', es => es.every(e => e.getClientRects().length > 0 && e.classList.contains('nav'))), true, 'nút Sửa thấy được + điều khiển được bằng phím (nav)');

    // 2) Sửa: hộp có sẵn tên cũ → đổi → gọi catRename đúng tham số, toast, danh sách cập nhật, menu vẫn mở
    await p.click('#cats .cat:nth-child(3) .edt'); await p.waitForTimeout(150);
    assert.equal(await p.inputValue('#catRenameInput'), 'Rap Việt', 'hộp nhập có sẵn tên cũ');
    assert.equal(await p.evaluate(() => document.activeElement && document.activeElement.id), 'catRenameInput', 'tiêu điểm ở ô nhập');
    await p.fill('#catRenameInput', '  Rap   2000 '); await p.keyboard.press('Enter'); await p.waitForTimeout(200);
    let c = await calls(p, 'catRename'); assert.equal(c.length, 1); assert.deepEqual(c[0][1], [2, 'Rap Việt', '  Rap   2000 ']);
    assert.deepEqual(await names(p), ['Acoustic', 'Jazz', 'Rap 2000']); assert.equal(await toast(p), 'Đã đổi tên thành “Rap 2000”');
    assert.equal(await p.evaluate(() => !document.getElementById('catMenu').hidden), true, 'menu vẫn mở');
    assert.equal(await calls(p, 'tvSearch').then(x => x.length), 0, 'bấm Sửa không kích hoạt tìm kiếm / chọn thể loại');

    // 3) trùng tên → báo, danh sách giữ nguyên; để trống → báo; Hủy / Esc → không gọi gì thêm
    await p.click('#cats .cat:nth-child(1) .edt'); await p.waitForTimeout(100); await p.fill('#catRenameInput', 'jazz'); await p.keyboard.press('Enter'); await p.waitForTimeout(200);
    assert.equal(await toast(p), 'Đã có thể loại tên này'); assert.deepEqual(await names(p), ['Acoustic', 'Jazz', 'Rap 2000']);
    await p.click('#cats .cat:nth-child(1) .edt'); await p.waitForTimeout(100); await p.fill('#catRenameInput', '   '); await p.keyboard.press('Enter'); await p.waitForTimeout(200);
    assert.equal(await toast(p), 'Tên thể loại đang để trống');
    const n0 = (await calls(p, 'catRename')).length;
    await p.click('#cats .cat:nth-child(1) .edt'); await p.waitForTimeout(100); await p.keyboard.press('Escape'); await p.waitForTimeout(100);
    assert.equal((await calls(p, 'catRename')).length, n0, 'Esc = không gọi'); assert.equal(await p.evaluate(() => document.getElementById('modal').hidden), true);
    // (Esc cũng đóng menu Danh Mục theo hành vi sẵn có → mở lại)
    if (await p.evaluate(() => document.getElementById('catMenu').hidden)) { await p.click('#catBtn'); await p.waitForTimeout(100); }
    // giữ nguyên tên → báo «không đổi»
    await p.click('#cats .cat:nth-child(2) .edt'); await p.waitForTimeout(100); await p.keyboard.press('Enter'); await p.waitForTimeout(200);
    assert.equal(await toast(p), 'Tên không đổi');

    // 4) Khôi phục: thiếu Lofi → thêm lại 1 mục, báo số; bấm lần nữa → báo đã đủ
    await p.click('#resetCat'); await p.waitForTimeout(200);
    assert.deepEqual(await names(p), ['Lofi', 'Acoustic', 'Jazz', 'Rap 2000']); assert.equal(await toast(p), 'Đã khôi phục 1 thể loại mặc định');
    await p.click('#resetCat'); await p.waitForTimeout(200);
    assert.equal(await toast(p), 'Danh mục đã có đủ thể loại mặc định'); assert.equal((await names(p)).length, 4);
    assert.equal(await p.evaluate(() => !document.getElementById('catMenu').hidden), true, 'menu vẫn mở sau Khôi phục');

    // 5) Xoá vẫn như cũ (hộp xác nhận, mặc định «GIỮ LẠI»)
    await p.click('#cats .cat:nth-child(1) .del'); await p.waitForTimeout(150);
    assert.equal(await p.evaluate(() => document.querySelector('#modal .dlg h2').textContent), 'Xoá thể loại này?');
    await p.keyboard.press('Escape'); await p.waitForTimeout(100);

    // 6) menu không tràn ở 4 cỡ cửa sổ, hàng «Sửa» + «Xoá» nằm gọn trong dòng
    for (const [w, h] of [[1920, 1080], [1600, 900], [1366, 768], [1280, 720]]) {
      await p.setViewportSize({ width: w, height: h }); await p.waitForTimeout(150);
      if (await p.evaluate(() => document.getElementById('catMenu').hidden)) { await p.click('#catBtn'); await p.waitForTimeout(100); }
      const g = await p.evaluate(() => { const m = document.getElementById('catMenu').getBoundingClientRect(), r = document.querySelector('#cats .cat').getBoundingClientRect(), e = document.querySelector('#cats .cat .edt').getBoundingClientRect(), d = document.querySelector('#cats .cat .del').getBoundingClientRect(), nm = document.querySelector('#cats .cat .nm').getBoundingClientRect(); return { mb: m.bottom, mt: m.top, ml: m.left, mr: m.right, rl: r.left, rr: r.right, er: e.right, el: e.left, dl: d.left, dr: d.right, nmr: nm.right, vw: innerWidth, vh: innerHeight, eh: e.height, dh: d.height, sw: document.getElementById('cats').scrollWidth, cw: document.getElementById('cats').clientWidth }; });
      assert.ok(g.mb <= g.vh + 1 && g.mt >= 0 && g.ml >= 0 && g.mr <= g.vw + 1, w + 'x' + h + ': menu trong cửa sổ');
      assert.ok(g.el >= g.nmr - 1 && g.er <= g.dl + 1 && g.dr <= g.rr + 1, w + 'x' + h + ': Sửa/Xoá không chồng nhau và không tràn dòng');
      assert.ok(g.sw <= g.cw + 1, w + 'x' + h + ': danh sách không tràn ngang');
      assert.ok(g.eh >= g.dh - 2, w + 'x' + h + ': nút Sửa cao ngang nút Xoá cũ');
    }
    await p.close();
  }

  // ---------- SMIX: card Tìm bài ẩn (S9.3) nên thể loại mở bằng nút «Hot» trên thanh (S2.4), như FULL
  {
    const p = await dash('SMIX'); await p.click('#hotBtn'); await p.waitForTimeout(150);
    for (const s of ['#hotAdd', '#hotEdit', '#hotReset']) assert.equal(await shown(p, s), true, 'SMIX: bảng Hot có ' + s);
    await p.click('#hotEdit'); await p.waitForTimeout(100);
    assert.equal(await p.locator('.hot-cell .hot-op.edt').count(), await p.locator('.hot-cell').count(), 'mỗi thể loại có nút Đổi tên');
    assert.equal(await p.locator('.hot-cell .hot-op.del').count(), await p.locator('.hot-cell').count(), 'mỗi thể loại có nút Xoá');
    await p.close();
  }

  // ---------- KARAOKE: giữ nguyên như cũ (R15) — không «Sửa», không «Khôi phục»
  {
    const p = await dash('KARAOKE'); await p.click('#catBtn'); await p.waitForTimeout(150);
    assert.equal(await shown(p, '#catMenu'), true, 'menu vẫn mở được như cũ');
    assert.equal(await shown(p, '#addCat'), true); assert.equal(await shown(p, '#suggestCat'), true);
    assert.equal(await shown(p, '#resetCat'), false, 'KARAOKE không thấy nút Khôi phục');
    assert.equal(await shown(p, '#cats .cat .edt'), false, 'KARAOKE không thấy nút Sửa');
    assert.equal(await shown(p, '#cats .cat .del'), true, 'nút Xoá cũ vẫn còn');
    // chuột phải vẫn là «Xoá» như trước (không đổi hành vi cũ)
    await p.click('#cats .cat:nth-child(3)', { button: 'right' }); await p.waitForTimeout(150);
    assert.equal(await p.evaluate(() => document.querySelector('#modal .dlg h2').textContent), 'Xoá thể loại này?');
    await p.close();
  }

  assert.deepEqual(errors, [], 'không lỗi JS');
  await browser.close();
  console.log('cats-menu-ui-test: OK (FULL/SMIX có Sửa + Khôi phục + Thêm + Xoá, KARAOKE giữ nguyên)');
})().catch(e => { console.error(e); process.exit(1); });
