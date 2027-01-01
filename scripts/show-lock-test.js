'use strict';
// U7.8 (node) — Khóa show cho Map LED / Mapping: cùng cờ ĐANG DIỄN (không cơ chế thứ hai), chặn ở main (không chỉ giao diện),
// mở khoá bằng giữ nút 2 giây (không mật khẩu), Blackout + tắt ĐANG DIỄN không bao giờ bị chặn.
const assert = require('assert'), fs = require('fs'), path = require('path');
const L = require('../main/maplock.js'), SM = require('../renderer/showmode.js'), G = require('../main/showguard.js');
const root = path.join(__dirname, '..'), rd = f => fs.readFileSync(path.join(root, f), 'utf8');

// ---- 1) maplock.verdict: ma trận
{
  assert.deepEqual([...L.MAP_EDITS], ['ledMapSave', 'ledMapRemove', 'setLedMapActive', 'setLedFit', 'setLedSize', 'setLedOffset', 'ledFitDisplay']); assert.equal(L.HOLD_MS, 2000);
  assert.ok(Object.isFrozen(L.MAP_EDITS));
  const locked = { reason: 'SHOW_LOCK' };
  for (const m of L.MAP_EDITS) {
    assert.deepEqual(L.verdict(m, { live: true, from: 'map' }), locked, m + ' bị chặn khi ĐANG DIỄN (từ Map LED)');
    assert.equal(L.verdict(m, { live: false, from: 'map' }), null, m + ' chạy bình thường khi CHUẨN BỊ');
    assert.equal(L.verdict(m, { live: true, from: '' }), null, m + ' từ cửa sổ chính không bị chặn ở đây (đã có «giữ nút» UX.6)');
    assert.equal(L.verdict(m, { live: true, from: 'mapping' }), null);
  }
  // không bị chặn: xem / xuất / nhập (chỉ ra bản nháp) / Blackout / tắt ĐANG DIỄN / hiệu chuẩn (main có luật riêng)
  for (const m of ['getLedOutput', 'ledMapExportJson', 'ledMapExportPng', 'ledMapImportJson', 'setScreen', 'getScreen', 'showModeSet', 'showModeGet', 'getLedCalib', 'setLedCalib', 'ledCalibShow'])
    assert.equal(L.verdict(m, { live: true, from: 'map' }), null, m + ' luôn dùng được');
  // hộp Mapping: chỉ chặn ghi `map` của lớp
  assert.deepEqual(L.verdict('kmixLayerSet', { live: true, from: 'mapping', args: ['L1', { map: { x: 1 } }] }), locked);
  assert.deepEqual(L.verdict('kmixLayerSet', { live: true, from: 'mapping', args: ['L1', { map: null }] }), locked, 'bỏ Mapping (map:null) cũng là sửa');
  assert.equal(L.verdict('kmixLayerSet', { live: true, from: 'mapping', args: ['L1', { opacity: 50 }] }), null);
  assert.equal(L.verdict('kmixLayerSet', { live: false, from: 'mapping', args: ['L1', { map: {} }] }), null);
  assert.equal(L.verdict('kmixLayerSet', { live: true, from: 'mapping', args: [] }), null); assert.equal(L.verdict('kmixLayerSet', { live: true, from: 'mapping' }), null);
  assert.equal(L.verdict('kmixLayerSet', { live: true, from: '', args: ['L1', { map: {} }] }), null, 'cửa sổ SMIX/chính không bị chặn ở đây');
  assert.equal(L.verdict('layerMapGridSet', { live: true, from: 'mapping' }), null, 'bật lưới căn chỉnh chỉ để xem');
  // R4: chỉ `true` đúng nghĩa mới khoá
  for (const v of [undefined, null, 'true', 1, {}, [], 0, '']) assert.equal(L.verdict('ledMapSave', { live: v, from: 'map' }), null, 'live lạ = không khoá: ' + JSON.stringify(v));
  assert.equal(L.verdict('ledMapSave'), null); assert.equal(L.verdict('ledMapSave', null), null); assert.equal(L.verdict(undefined, { live: true, from: 'map' }), null);
  for (const m of ['__proto__', 'constructor', 'toString']) assert.equal(L.verdict(m, { live: true, from: 'map' }), null);
}

// ---- 2) cùng cờ với ĐANG DIỄN (showguard) — không làm cơ chế thứ hai
{
  const b = { n: 0, start() { return ++this.n; }, stop() {} };
  const g = G.createShowGuard({ blocker: b });
  assert.equal(L.verdict('ledMapSave', { live: g.state().live, from: 'map' }), null);
  g.setLive(true); assert.equal(g.state().live, true);
  assert.deepEqual(L.verdict('ledMapSave', { live: g.state().live, from: 'map' }), { reason: 'SHOW_LOCK' }, 'bật ĐANG DIỄN = khoá Map LED');
  g.setLive(false); assert.equal(L.verdict('ledMapSave', { live: g.state().live, from: 'map' }), null, 'tắt ĐANG DIỄN = mở khoá');
  assert.ok(!fs.existsSync(path.join(root, 'main', 'showlock.js')), 'không có file cơ chế khoá thứ hai');
}

// ---- 3) giữ nút 2 giây (cùng bộ đếm createHold của UX.6)
{
  const h = SM.createHold({ ms: L.HOLD_MS });
  assert.equal(h.ms, 2000);
  h.begin('unlock', 1000);
  assert.equal(h.tick(1000), false); assert.equal(h.tick(2999), false, 'chưa đủ 2 giây'); assert.ok(Math.abs(h.progress(2000) - 0.5) < 1e-9);
  assert.equal(h.tick(3000), true, 'đủ 2 giây'); assert.equal(h.tick(3500), false, 'chỉ báo một lần');
  h.begin('unlock', 5000); h.cancel(); assert.equal(h.tick(9000), false, 'thả sớm = huỷ'); assert.equal(h.active(), false);
}

// ---- 4) nối ở main: kiểm ở main, không chỉ giao diện
{
  const m = rd('main/main.js');
  assert.ok(/ipcMain\.handle\('ctl', async \(e, method, args\) =>/.test(m));
  assert.ok(/require\('\.\/maplock'\)\.verdict\(method, \{ live: showGuard\(\)\.state\(\)\.live === true, from, args: a \}\)/.test(m), 'ctl hỏi maplock với cờ ĐANG DIỄN thật');
  assert.ok(/wc === mapWin\.webContents \? 'map'/.test(m) && /wc === lmWin\.webContents \? 'mapping'/.test(m), 'phân biệt đúng cửa sổ gửi lệnh');
  assert.ok(/from === 'map' \? \{ \.\.\.ledOutputInfo\(\), error: g\.reason \} : \{ reason: g\.reason \}/.test(m), 'Map LED nhận gói cấu hình + error (absorb được), Mapping nhận reason');
  assert.ok(m.indexOf('maplock') < m.indexOf('return fn(...a)'), 'kiểm TRƯỚC khi chạy lệnh');
}

// ---- 5) giao diện Map LED: phần tử bị vô hiệu / không bao giờ bị vô hiệu
{
  const html = rd('renderer/mapled.html'), js = rd('renderer/mapled.js');
  const sel = /const LOCK_SEL = \[([^\]]+)\]/.exec(js); assert.ok(sel, 'có LOCK_SEL');
  const ids = sel[1].split(',').map(x => x.trim().replace(/['#]/g, '')).filter(Boolean);
  for (const id of ids) assert.ok(html.includes('id="' + id + '"'), 'LOCK_SEL trỏ tới phần tử không có: #' + id);
  for (const must of ['sizebar', 'alignBtns', 'splitBtns', 'gridRow', 'cabForm', 'cmBtns', 'zform', 'zAdd', 'cvs', 'bSave', 'bSaveAs', 'bDel', 'bUse', 'bNew', 'bUndo', 'bRedo', 'nameIn']) assert.ok(ids.includes(must), '#' + must + ' phải bị khoá khi ĐANG DIỄN');
  for (const never of ['bBlack', 'bLock', 'xpPng', 'xpJson', 'xpImp', 'vFit', 'vIn', 'vOut', 'calShow', 'mapSel']) assert.ok(!ids.includes(never), '#' + never + ' KHÔNG được bị khoá (khẩn cấp / chỉ xem / xuất)');
  assert.ok(/toggleAttribute\('inert', S\.live\)/.test(js));
  assert.ok(/createHold\(\{ ms: 2000 \}\)/.test(js), 'giữ đúng 2 giây');
  assert.ok(/bridge\.call\('showModeSet', \[on\]\)/.test(js) && /bridge\.on\('show-mode'/.test(js), 'cùng công tắc ĐANG DIỄN của cửa sổ chính');
  assert.ok(!/password|mật khẩu|prompt\(/i.test(js.replace(/không hỏi mật khẩu/gi, '')), 'không hỏi mật khẩu');
  assert.ok(/if \(S\.live\) return;   \/\/ U7\.8/.test(js), 'phím sửa bị bỏ khi khoá');
  assert.ok(/if \(S\.live\) \{ say\(LOCK_MSG, true\); return; \}/.test(js), 'Ctrl+S khi khoá có báo');
  assert.ok(/e\.preventDefault\(\); lockPress\(\)/.test(js) && /addEventListener\('pointerdown'/.test(js), 'giữ bằng chuột và bằng phím Enter/Space');
  assert.ok(/addEventListener\('click', e => e\.preventDefault\(\)\)/.test(js), 'không dùng click (mở khoá xong không bị khoá lại)');
  const bl = /async function blackoutToggle\(\) \{([\s\S]*?)\n\}/.exec(js); assert.ok(bl, 'có blackoutToggle');
  assert.ok(!/confirm|guard\(|askClose|S\.live/.test(bl[1]), 'Blackout không hỏi lại, không phụ thuộc khoá (R13)');
  assert.ok(/'BLACK'/.test(bl[1]) && /'LIVE'/.test(bl[1]), 'bấm lại = về hình đang phát');
  for (const m of ['ledMapSave', 'ledMapRemove', 'setLedMapActive']) assert.ok(js.includes("'" + m + "'"), 'mapled.js vẫn gọi ' + m);
  assert.equal((js.match(/LOCK_MSG/g) || []).length >= 6, true, 'cả Lưu / Xoá / Dùng / Ctrl+S đều báo khi bị khoá từ main');
  assert.ok(html.includes('id="liveNote"') && html.includes('id="bBlack"') && html.includes('id="bLock"') && html.includes('<script src="showmode.js"></script>'));
  assert.ok(html.indexOf('showmode.js') < html.indexOf('mapled.js"'), 'showmode.js nạp trước mapled.js');
}

// ---- 6) hộp Mapping
{
  const js = rd('renderer/layermap.js');
  assert.ok(/SHOW_LOCK: 'Đang KHÓA SHOW/.test(js) && /const lk = l =>/.test(js));
  assert.equal((js.match(/l\.locked/g) || []).length, 1, 'chỉ còn một chỗ đọc l.locked (trong lk), mọi nơi khác đi qua lk()');
  assert.ok(/bridge\.on\('show-mode'/.test(js) && /call\('showModeGet'\)/.test(js));
}
// ---- 7) tài liệu
{
  const doc = rd('HUONG_DAN_WINDOWS.md'), i = doc.indexOf('## Nội dung chiếu «Trải dài / Theo vùng», Khóa show, Blackout (U7.8)');
  assert.ok(i >= 0, 'thiếu mục tài liệu U7.8');
  const sec = doc.slice(i);
  for (const k of ['NỘI DUNG CHIẾU', 'Theo vùng', 'Trải dài', 'content:"span"', 'Khóa show', 'giữ', '2 giây', 'Không hỏi mật khẩu', 'main/maplock.js', 'Blackout', 'Lưu và dùng bộ này', 'R13', 'mask-image', 'mapled-content-mode-test', 'show-lock-test', 'Chưa chạy']) assert.ok(sec.includes(k), 'mục U7.8 thiếu: ' + k);
}
console.log('show-lock-test: OK');
