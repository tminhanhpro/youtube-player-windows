'use strict';
// U17.3c (Chromium thật) — Cài đặt → «Phím tắt»: mục có nội dung thật; ô Chức năng + ô số theo hành động (đúng khoảng); «Thêm phím» bắt tổ hợp phím
// (Esc huỷ mà KHÔNG đóng cửa sổ, chỉ bấm phím bổ trợ thì chờ tiếp, phím Windows bị từ chối); báo FIXED/DUP bằng lý do của main; danh sách + Xoá từng phím + Xoá hết (bấm 2 lần);
// công tắc «Phím toàn cục» (mặc định tắt) + trạng thái giữ/bị chiếm/không dùng được; cập nhật khi cửa sổ khác đổi (kênh hotkeys-conf); rời mục thì dọn; không tràn ngang; không cầu nối thì khoá nút.
// Logic phím dùng nguyên main/hotkeys.js + main/hotkeysglobal.js thật (chỉ globalShortcut là bản giả).
const path = require('path'), assert = require('assert');
const { chromium } = require('playwright');
const H = require('../main/hotkeys'), G = require('../main/hotkeysglobal');
const R = f => 'file://' + path.join(__dirname, '..', 'renderer', f);

/** «main» giả: cùng cách nối với main.js (hotkeysView / hotkeysAfter) nhưng globalShortcut là bản giả có thể báo «bị chiếm». */
function mkMain() {
  const st = { list: [], on: false, focused: true, taken: new Set(), calls: [] };
  const gs = { reg: new Map(), register(a, cb) { if (st.taken.has(a)) return false; this.reg.set(a, cb); return true; }, unregister(a) { this.reg.delete(a); } };
  const hk = G.createGlobal({ gs, fire() {} });
  const view = () => Object.assign(H.view(st.list), { global: Object.assign({}, hk.status(), { enabled: st.on }) });
  const after = r => { hk.sync(st.list, st.on, st.focused); const v = view(); const out = { ok: r.ok === true, view: v }; if (!r.ok) { out.why = r.why; if (r.with) out.with = r.with; if (r.text) out.text = r.text; } return out; };
  hk.sync(st.list, st.on, st.focused);
  const call = (m, a) => {
    st.calls.push([m].concat(a || []));
    if (m === 'hotkeysGet') return view();
    if (m === 'hotkeysAdd') { const r = H.add(st.list, a[0]); if (r.ok) st.list = r.list; return after(r); }
    if (m === 'hotkeysRemove') { const r = H.remove(st.list, a[0]); if (r.ok) st.list = r.list; return after(r); }
    if (m === 'hotkeysClear') { st.list = H.clear(); return after({ ok: true }); }
    if (m === 'hotkeysGlobalSet') { st.on = a[0] === true; return after({ ok: true }); }
    return null;
  };
  return { st, view, after, call, sync: () => hk.sync(st.list, st.on, st.focused) };
}

(async () => {
  const browser = await chromium.launch(), errors = [];
  const wait = (p, ms) => p.waitForTimeout(ms);
  const INIT = () => {
    const hs = {};
    window.__closed = 0; window.close = () => { window.__closed++; };
    window.ytp = { on: (ch, cb) => { (hs[ch] = hs[ch] || []).push(cb); return () => { hs[ch] = (hs[ch] || []).filter(f => f !== cb); }; }, send() {}, call: async (m, a) => window.__m(m, a || []) };
    window.__push = (ch, v) => (hs[ch] || []).forEach(f => f(v));
    window.__subs = ch => (hs[ch] || []).length;
  };
  const open = async (M, opts) => {
    const page = await browser.newPage({ viewport: { width: (opts && opts.w) || 980, height: 760 } });
    page.on('pageerror', e => errors.push(String(e)));
    await page.exposeFunction('__m', async (m, a) => M.call(m, a));
    await page.addInitScript(INIT);
    await page.goto(R('settings.html') + '#hotkeys'); await wait(page, 250);
    return page;
  };
  const names = page => page.$$eval('#hkList .hkname', es => es.map(e => e.textContent));
  const keys = page => page.$$eval('#hkList .hkkey', es => es.map(e => e.textContent));
  const setArg = async (page, k, v) => { await page.fill('#hkArg-' + k, String(v)); };
  const addKey = async (page, action, args, key) => {
    await page.selectOption('#hkAction', action);
    for (const k of Object.keys(args || {})) await setArg(page, k, args[k]);
    await page.click('#hkCapture'); await page.keyboard.press(key); await wait(page, 80);
  };

  // ---------------------------------------------------------------- 1) mở mục: nội dung thật, danh sách hành động, ô số theo hành động
  {
    const M = mkMain(), page = await open(M);
    assert.equal(await page.textContent('#pane h1'), 'Phím tắt');
    assert.equal(await page.locator('#soonBadge').count(), 0, 'có nội dung thật'); assert.equal(await page.locator('#tab-hotkeys .soon').count(), 0);
    assert.equal(await page.getAttribute('#tab-hotkeys', 'aria-selected'), 'true');
    assert.deepEqual(M.st.calls.map(c => c[0]), ['hotkeysGet'], 'mở mục chỉ đọc danh sách');
    assert.ok((await page.textContent('#hkIntro')).startsWith('Không có phím gán sẵn'), 'câu hướng dẫn');
    assert.deepEqual(await page.$$eval('#hkAction option', os => os.map(o => o.value)), H.ACTION_IDS, 'đủ 18 hành động, đúng thứ tự');
    const opt = await page.$$eval('#hkAction option', os => os.map(o => o.textContent));
    assert.ok(opt[H.ACTION_IDS.indexOf('cut')].includes('FULL') && opt[H.ACTION_IDS.indexOf('blackout')].includes('mọi chế độ') && opt[H.ACTION_IDS.indexOf('smix-cell')].includes('SMIX'), 'mỗi hành động ghi chế độ dùng được');
    assert.equal(await page.textContent('#hkCount'), '0 / ' + H.MAX + ' phím — chưa có phím nào.'); assert.equal(await page.locator('#hkList .hkrow').count(), 0);
    assert.equal(await page.evaluate(() => document.getElementById('hkClear').disabled), true, 'chưa có phím thì «Xoá hết» khoá');
    assert.equal(await page.getAttribute('#hkGlobalOn', 'aria-checked'), 'false'); assert.ok((await page.textContent('#hkGlobalOn')).includes('Tắt'), 'phím toàn cục mặc định TẮT');
    assert.ok((await page.textContent('#hkGlobalStatus')).startsWith('Đang tắt'));
    // ô số hiện đúng theo kiểu số của hành động, đúng khoảng với main
    const want = { clip: ['n'], cell: ['layer', 'col'], col: ['col'], layer: ['layer'], step: ['step'] };
    for (const id of H.ACTION_IDS) {
      await page.selectOption('#hkAction', id);
      const vis = await page.$$eval('#hkArgs input', es => es.filter(e => !e.parentElement.hidden).map(e => e.id.replace('hkArg-', '')));
      assert.deepEqual(vis, want[H.ACTIONS[id].arg] || [], 'ô số của ' + id);
    }
    const lab = k => page.evaluate(k => document.getElementById('hkArg-' + k).parentElement.textContent, k);
    assert.ok((await lab('n')).includes('1–' + H.MAX_CLIP) && (await lab('layer')).includes('1–' + H.MAX_LAYER) && (await lab('col')).includes('1–' + H.MAX_COL) && (await lab('step')).includes('1–25'), 'khoảng số khớp main/hotkeys.js');
    await page.selectOption('#hkAction', 'master-up'); assert.equal(await page.inputValue('#hkArg-step'), '5', 'bước Master mặc định 5%');
    await page.close();
  }

  // ---------------------------------------------------------------- 2) thêm phím: bắt phím, kiểm số, Esc huỷ không đóng cửa sổ, phím bổ trợ chờ tiếp
  {
    const M = mkMain(), page = await open(M);
    await page.selectOption('#hkAction', 'clip-play');
    for (const bad of ['', '0', '17', 'abc', '1.5']) {
      await page.fill('#hkArg-n', bad); await page.click('#hkCapture');
      assert.equal(await page.textContent('#hkMsg'), 'Số clip phải là số từ 1 đến ' + H.MAX_CLIP + '.', 'báo số sai: «' + bad + '»');
      assert.equal(await page.getAttribute('#hkCapture', 'aria-pressed'), null, 'số sai thì không vào chế độ bắt phím'); assert.equal(await page.evaluate(() => document.getElementById('hkCapHint').hidden), true);
    }
    assert.equal(M.st.calls.filter(c => c[0] === 'hotkeysAdd').length, 0);
    await page.fill('#hkArg-n', '3'); await page.click('#hkCapture');
    assert.equal(await page.getAttribute('#hkCapture', 'aria-pressed'), 'true'); assert.ok((await page.textContent('#hkCapture')).includes('Esc')); assert.equal(await page.evaluate(() => document.getElementById('hkCapHint').hidden), false);
    assert.ok((await page.textContent('#hkCapHint')).includes('Phát clip lưới số 3'), 'nhắc rõ đang gán cho chức năng nào');
    await page.keyboard.press('Shift'); await page.keyboard.press('Control'); await wait(page, 50);
    assert.equal(await page.getAttribute('#hkCapture', 'aria-pressed'), 'true', 'chỉ bấm phím bổ trợ thì chờ tiếp'); assert.equal(M.st.calls.filter(c => c[0] === 'hotkeysAdd').length, 0);
    await page.keyboard.press('Meta+K'); await wait(page, 50);
    assert.equal(await page.getAttribute('#hkCapture', 'aria-pressed'), 'true', 'phím Windows bị từ chối, vẫn chờ'); assert.ok((await page.textContent('#hkCapHint')).includes('không dùng được'));
    await page.keyboard.press('Escape'); await wait(page, 50);
    assert.equal(await page.evaluate(() => window.__closed), 0, 'Esc lúc bắt phím KHÔNG đóng cửa sổ Cài đặt'); assert.equal(await page.textContent('#hkMsg'), 'Đã huỷ.'); assert.equal(await page.textContent('#hkCapture'), 'Thêm phím');
    assert.equal(M.st.calls.filter(c => c[0] === 'hotkeysAdd').length, 0, 'huỷ thì không ghi gì');
    await page.keyboard.press('Escape'); assert.equal(await page.evaluate(() => window.__closed), 1, 'ngoài chế độ bắt phím Esc vẫn đóng cửa sổ như cũ');
    // bấm nút lần nữa lúc đang bắt = huỷ
    await page.click('#hkCapture'); await page.click('#hkCapture'); assert.equal(await page.textContent('#hkCapture'), 'Thêm phím');
    // thêm thật
    await page.click('#hkCapture'); await page.keyboard.press('Alt+F5'); await wait(page, 100);
    assert.deepEqual(M.st.calls.filter(c => c[0] === 'hotkeysAdd'), [['hotkeysAdd', { action: 'clip-play', arg: { n: 3 }, accel: 'Alt+F5' }]], 'gửi đúng chức năng + số + phím');
    assert.deepEqual(await names(page), ['Phát clip lưới số 3']); assert.deepEqual(await keys(page), ['Alt+F5']);
    assert.equal(await page.textContent('#hkMsg'), 'Đã thêm Alt+F5 → Phát clip lưới số 3.'); assert.equal(await page.textContent('#hkCount'), '1 / ' + H.MAX + ' phím');
    assert.equal(await page.textContent('#hkCapture'), 'Thêm phím'); assert.equal(await page.evaluate(() => document.getElementById('hkCapHint').hidden), true, 'xong thì thoát chế độ bắt phím');
    assert.equal(await page.evaluate(() => document.getElementById('hkClear').disabled), false);
    assert.ok((await page.textContent('#hkList .hkmeta')).includes('FULL'));
    await page.close();
  }

  // ---------------------------------------------------------------- 3) xung đột: FIXED / DUP lấy lý do từ main; cùng phím khác chế độ thì được
  {
    const M = mkMain(), page = await open(M);
    await addKey(page, 'clip-play', { n: 3 }, 'Alt+F5');
    const reserved = H.add(M.st.list, { action: 'cut', accel: 'M' });
    await addKey(page, 'cut', {}, 'm');
    assert.equal(reserved.why, 'FIXED'); assert.equal(await page.textContent('#hkMsg'), 'Không thêm được: ' + reserved.text + '. Hãy chọn phím khác.', 'lý do phím cố định'); assert.equal(await page.locator('#hkList .hkrow').count(), 1, 'không thêm');
    assert.ok(await page.evaluate(() => document.getElementById('hkMsg').className.includes('bad')));
    const dup = H.add(M.st.list, { action: 'cut', accel: 'Alt+F5' });
    await addKey(page, 'cut', {}, 'Alt+F5');
    assert.equal(dup.why, 'DUP'); assert.equal(await page.textContent('#hkMsg'), 'Không thêm được: ' + dup.text + '. Hãy chọn phím khác.', 'lý do trùng phím'); assert.ok(dup.text.includes('Phát clip lưới số 3')); assert.equal(await page.locator('#hkList .hkrow').count(), 1);
    await addKey(page, 'smix-col', { col: 2 }, 'Alt+F5');
    assert.deepEqual(await names(page), ['Phát clip lưới số 3', 'Chạy cột SMIX 2'], 'cùng phím nhưng khác chế độ (FULL / SMIX) thì được'); assert.deepEqual(await keys(page), ['Alt+F5', 'Alt+F5']);
    assert.equal(await page.locator('#hkList .hkrow.bad').count(), 0);
    // mục cũ đã bị trùng (dữ liệu có từ trước): hiện «Không có hiệu lực» kèm lý do, vẫn xoá được
    const v = H.view([{ id: 'hk1', action: 'cut', arg: null, accel: 'M' }, { id: 'hk2', action: 'fade', arg: null, accel: 'Ctrl+F9' }, { id: 'hk3', action: 'ftb', arg: null, accel: 'Ctrl+F9' }]);
    await page.evaluate(v => window.__push('hotkeys-conf', Object.assign(v, { global: { enabled: false, focused: false, active: false, registered: [], failed: [], skipped: [] } })), v);
    assert.equal(await page.locator('#hkList .hkrow.bad').count(), 2); const why = await page.$$eval('#hkList .hkwhy', es => es.map(e => e.textContent));
    assert.equal(why.length, 2); assert.ok(why[0].startsWith('Không có hiệu lực: ') && why[0].includes(v.conflicts[0].why) && why[1].includes(v.conflicts[1].why), 'lý do từng mục');
    assert.equal(await page.locator('#hkList .hkrow:not(.bad)').count(), 1);
    await page.close();
  }

  // ---------------------------------------------------------------- 4) tên hiển thị khớp main/hotkeys.js describe cho đủ 16 hành động (đẩy qua kênh hotkeys-conf)
  {
    const M = mkMain(), page = await open(M);
    const arg = { 'clip-play': { n: 7 }, 'smix-cell': { layer: 2, col: 4 }, 'smix-col': { col: 9 }, 'layer-hide': { layer: 3 }, 'layer-play': { layer: 5 }, 'master-up': { step: 10 }, 'master-down': { step: 2 } };
    const raw = H.ACTION_IDS.map((a, i) => ({ id: 'hk' + (i + 1), action: a, arg: arg[a] || null, accel: 'Ctrl+F' + (i + 1) }));
    const v = H.view(raw); assert.equal(v.list.length, 18);
    await page.evaluate(v => window.__push('hotkeys-conf', Object.assign(v, { global: { enabled: false, focused: false, active: false, registered: [], failed: [], skipped: [] } })), v);
    assert.deepEqual(await names(page), v.list.map(e => H.describe(e)), 'tên khớp describe của main'); assert.deepEqual(await keys(page), v.list.map(e => e.accel));
    assert.equal(await page.textContent('#hkCount'), '18 / ' + H.MAX + ' phím');
    const labels = await page.$$eval('#hkList .hkdel', es => es.map(e => e.getAttribute('aria-label'))); assert.ok(labels.every(l => l.startsWith('Xoá phím Ctrl+F')), 'nút Xoá có nhãn đọc được');
    await page.close();
  }

  // ---------------------------------------------------------------- 5) xoá từng phím, Xoá hết (bấm lần nữa trong 3 giây)
  {
    const M = mkMain(), page = await open(M);
    await addKey(page, 'blackout', {}, 'Alt+F6'); await addKey(page, 'standby', {}, 'Alt+F7'); await addKey(page, 'longview', {}, 'Alt+F8');
    assert.deepEqual(await keys(page), ['Alt+F6', 'Alt+F7', 'Alt+F8']);
    const id = await page.getAttribute('#hkList .hkrow:nth-child(2)', 'data-id');
    await page.click('#hkList .hkrow:nth-child(2) .hkdel'); await wait(page, 80);
    assert.deepEqual(M.st.calls.filter(c => c[0] === 'hotkeysRemove'), [['hotkeysRemove', id]]); assert.deepEqual(await keys(page), ['Alt+F6', 'Alt+F8']); assert.equal(await page.textContent('#hkMsg'), 'Đã xoá phím.');
    await page.click('#hkClear'); assert.equal(await page.textContent('#hkClear'), 'Bấm lần nữa để xoá hết'); assert.equal(M.st.calls.filter(c => c[0] === 'hotkeysClear').length, 0, 'bấm lần đầu chưa xoá');
    await wait(page, 3300); assert.equal(await page.textContent('#hkClear'), 'Xoá hết', 'hết 3 giây thì trở lại'); assert.equal(await page.locator('#hkList .hkrow').count(), 2);
    await page.click('#hkClear'); await page.click('#hkClear'); await wait(page, 80);
    assert.equal(M.st.calls.filter(c => c[0] === 'hotkeysClear').length, 1); assert.equal(await page.locator('#hkList .hkrow').count(), 0); assert.equal(await page.textContent('#hkMsg'), 'Đã xoá hết phím tắt.');
    assert.equal(await page.evaluate(() => document.getElementById('hkClear').disabled), true); assert.equal(await page.textContent('#hkClear'), 'Xoá hết');
    await page.close();
  }

  // ---------------------------------------------------------------- 6) phím toàn cục: công tắc, đang chờ (đang ở Cài đặt) / đang giữ / bị chiếm / không dùng được
  {
    const M = mkMain(); M.st.taken.add('Alt+F6');
    const page = await open(M);
    await addKey(page, 'cut', {}, 'Alt+F5'); await addKey(page, 'blackout', {}, 'Alt+F6'); await addKey(page, 'standby', {}, 'q');
    assert.ok(!(await page.textContent('#hkList')).includes('toàn cục'), 'công tắc tắt thì dòng phím không nói gì về toàn cục');
    await page.click('#hkGlobalOn'); await wait(page, 80);
    assert.deepEqual(M.st.calls.filter(c => c[0] === 'hotkeysGlobalSet'), [['hotkeysGlobalSet', true]]);
    assert.equal(await page.getAttribute('#hkGlobalOn', 'aria-checked'), 'true'); assert.ok((await page.textContent('#hkGlobalOn')).includes('Bật')); assert.equal(await page.textContent('#hkMsg'), 'Đã bật phím toàn cục.');
    let st = await page.textContent('#hkGlobalStatus');
    assert.ok(st.startsWith('Bật, đang chờ'), 'đang ở Cài đặt nên phím toàn cục tạm gỡ: ' + st); assert.ok(st.includes('1 phím không dùng làm toàn cục được'), 'Q trơn không dùng làm toàn cục được');
    // rời sang chương trình khác (main báo không còn cửa sổ app nào được chọn) → đăng ký thật
    M.st.focused = false; M.sync(); await page.evaluate(v => window.__push('hotkeys-conf', v), M.view()); await wait(page, 50);
    st = await page.textContent('#hkGlobalStatus');
    assert.ok(st.startsWith('Đang giữ 1 phím trên toàn máy.'), st); assert.ok(st.includes('Alt+F6 đang bị chương trình khác giữ.'), 'phím bị chiếm'); assert.ok(await page.evaluate(() => document.getElementById('hkGlobalStatus').className.includes('warn')));
    const metas = await page.$$eval('#hkList .hkrow', rs => rs.map(r => r.querySelector('.hkmeta').textContent));
    assert.ok(metas[0].includes('toàn cục: đang giữ') && metas[1].includes('chương trình khác đang giữ') && metas[2].includes('không dùng được (cần Ctrl/Alt hoặc F1–F24)'), JSON.stringify(metas));
    await page.click('#hkGlobalOn'); await wait(page, 80);
    assert.deepEqual(M.st.calls.filter(c => c[0] === 'hotkeysGlobalSet').pop(), ['hotkeysGlobalSet', false]); assert.equal(await page.getAttribute('#hkGlobalOn', 'aria-checked'), 'false'); assert.ok((await page.textContent('#hkGlobalStatus')).startsWith('Đang tắt'));
    assert.ok(!(await page.textContent('#hkList')).includes('toàn cục'));
    await page.close();
  }

  // ---------------------------------------------------------------- 7) cửa sổ khác đổi danh sách → tự cập nhật; rời mục thì dọn (không còn bắt phím / nghe kênh); không bấm đúp
  {
    const M = mkMain(), page = await open(M);
    assert.equal(await page.evaluate(() => window.__subs('hotkeys-conf')), 1, 'nghe kênh hotkeys-conf');
    M.st.list = H.add(M.st.list, { action: 'fade', accel: 'Ctrl+F2' }).list; await page.evaluate(v => window.__push('hotkeys-conf', v), M.view()); await wait(page, 50);
    assert.deepEqual(await names(page), ['Fade']); assert.deepEqual(await keys(page), ['Ctrl+F2']);
    await page.selectOption('#hkAction', 'cut'); await page.click('#hkCapture');
    await page.click('#tab-ui'); await wait(page, 80);
    assert.equal(await page.evaluate(() => window.__subs('hotkeys-conf')), 0, 'rời mục thì huỷ nghe kênh');
    const before = M.st.calls.length; await page.keyboard.press('Alt+F9'); await wait(page, 80);
    assert.equal(M.st.calls.length, before, 'rời mục giữa lúc bắt phím: phím không bị nuốt, không ghi gì');
    await page.click('#tab-hotkeys'); await wait(page, 150);
    assert.equal(await page.getAttribute('#hkCapture', 'aria-pressed'), null, 'vào lại mục thì không còn chế độ bắt phím'); assert.deepEqual(await keys(page), ['Ctrl+F2']);
    assert.equal(await page.evaluate(() => window.__subs('hotkeys-conf')), 1);
    await page.close();
  }

  // ---------------------------------------------------------------- 8) không tràn ngang (cửa sổ rộng và hẹp, danh sách dài); không cầu nối thì khoá nút
  for (const w of [980, 640]) {
    const M = mkMain(), page = await open(M, { w });
    const raw = H.ACTION_IDS.map((a, i) => ({ id: 'hk' + (i + 1), action: a, arg: a === 'smix-cell' ? { layer: 8, col: 16 } : a === 'clip-play' ? { n: 12 } : a === 'master-up' || a === 'master-down' ? { step: 25 } : a === 'smix-col' ? { col: 16 } : a === 'layer-hide' || a === 'layer-play' ? { layer: 8 } : null, accel: 'Ctrl+Alt+Shift+F' + (i + 1) }));
    await page.evaluate(v => window.__push('hotkeys-conf', Object.assign(v, { global: { enabled: false, focused: false, active: false, registered: [], failed: [], skipped: [] } })), H.view(raw));
    const over = await page.evaluate(() => { const p = document.getElementById('pane'); return p.scrollWidth - p.clientWidth; });
    assert.ok(over <= 1, 'không tràn ngang ở ' + w + 'px (lệch ' + over + ')'); assert.equal(await page.locator('#hkList .hkrow').count(), H.ACTION_IDS.length);
    await page.close();
  }
  {
    const page = await browser.newPage({ viewport: { width: 980, height: 760 } }); page.on('pageerror', e => errors.push(String(e)));
    await page.goto(R('settings.html') + '#hotkeys'); await wait(page, 250);
    assert.equal(await page.textContent('#hkMsg'), 'Không kết nối được với ứng dụng.');
    assert.equal(await page.evaluate(() => Array.from(document.querySelectorAll('#hkPane button, #hkPane input, #hkPane select')).every(e => e.disabled)), true, 'không cầu nối thì khoá mọi nút');
    await page.close();
  }
  assert.deepEqual(errors, [], 'không lỗi trang: ' + errors.join(' | '));
  await browser.close();
  console.log('hotkeys-settings-ui-test: OK');
})().catch(e => { console.error(e); process.exit(1); });
