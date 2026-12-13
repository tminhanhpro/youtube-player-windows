'use strict';
// U17.3b (node) — nối main: kiểm mã nguồn main.js/dashboard.js đúng chỗ + mô phỏng chuỗi focus/blur bằng globalShortcut giả
// (không mở Electron). Điện thoại KHÔNG có đường tới phím tắt (R3).
const assert = require('assert'), fs = require('fs'), path = require('path');
const G = require('../main/hotkeysglobal'), H = require('../main/hotkeys');
const root = path.join(__dirname, '..');
const rd = f => fs.readFileSync(path.join(root, f), 'utf8');
let n = 0; const ok = (c, m) => { n++; assert.ok(c, m); }, eq = (a, b, m) => { n++; assert.deepStrictEqual(a, b, m); };
const main = rd('main/main.js'), dash = rd('renderer/dashboard.js'), server = rd('main/server.js');

// ---- main.js: các mối nối
ok(/globalShortcut \} = require\('electron'\)/.test(main), 'main.js lấy globalShortcut của Electron');
ok(main.includes("const HKGLOBAL = require('./hotkeysglobal');"));
ok(/hkGlobal = HKGLOBAL\.createGlobal\(\{ gs: globalShortcut, fire: hotkeysGlobalFire \}\);/.test(main), 'tạo bộ phím toàn cục với globalShortcut thật');
ok(/createDashboard\(\);\s*\n\s*\/\/ U17\.3b[^\n]*\n\s*hkGlobal = /.test(main), 'tạo SAU cửa sổ chủ (win đã có)');
ok(main.includes("app.on('browser-window-focus', () => hotkeysGlobalSync());"), 'đồng bộ khi một cửa sổ được chọn');
ok(/app\.on\('browser-window-blur', \(\) => \{ const t = setTimeout\(hotkeysGlobalSync, 80\)/.test(main), 'đồng bộ (chậm 80 ms) khi mất chọn');
ok(/app\.on\('will-quit', \(\) => \{ try \{ if \(hkGlobal\) hkGlobal\.release\(\); globalShortcut\.unregisterAll\(\);/.test(main), 'thoát thật thì gỡ hết (will-quit, không phải before-quit: đang hỏi lưu thì app còn sống)');
ok(/hotkeysGet: \(\) => hotkeysView\(\),/.test(main), 'hotkeysGet kèm trạng thái toàn cục');
ok(/hotkeysGlobalSet: on => \{ settings\.hotkeysGlobal = on === true; return hotkeysAfter\(\{ ok: true \}\); \},/.test(main), 'chỉ đúng true mới bật');
ok(/function hotkeysAfter\(r\) \{\s*\n\s*hotkeysGlobalSync\(\);/.test(main), 'đổi danh sách (thêm/xoá/xoá hết) cũng đồng bộ lại phím toàn cục');
ok(/win\.webContents\.send\('hotkeys-fire', \{ accel \}\)/.test(main), 'bấm phím toàn cục -> chỉ gửi tổ hợp phím cho cửa sổ chủ');
ok(/HKGLOBAL\.isAppFocused\(f, win, f \? f\.webContents\.getURL\(\) : ''\)/.test(main));
ok(/hkGlobal \? hkGlobal\.status\(\) : HK_GLOBAL_EMPTY, \{ enabled: settings\.hotkeysGlobal === true \}/.test(main), 'công tắc luôn lấy từ cài đặt');
// phím toàn cục không có đường nào khác ngoài các chỗ trên
ok(main.split('globalShortcut').length - 1 === 4, 'globalShortcut chỉ xuất hiện ở: require · tạo · unregisterAll (kèm chú thích) — không rải rác');
// ---- điện thoại (server.js) không chạm được
for (const k of ['hotkeys', 'globalShortcut', 'hotkeysGlobalSet']) ok(!server.includes(k), 'server.js (điện thoại) không có ' + k);
// ---- cửa sổ chủ
ok(dash.includes("bridge.on('hotkeys-fire', d => {"), 'cửa sổ chủ nhận hotkeys-fire');
ok(/HR\.find\(active, accel, mode\(\)\)/.test(dash) && /dialogs > 0\) return;/.test(dash), 'tra theo chế độ hiện tại, bỏ qua khi có hộp thoại');
ok(/runner\.run\(en\)/.test(dash.slice(dash.indexOf("bridge.on('hotkeys-fire'"))), 'chạy qua đúng bộ chạy lệnh của phím thường');
// ---- preload: kênh chung, không cần danh sách trắng; không lộ globalShortcut cho trang
ok(!rd('main/preload.js').includes('globalShortcut'));

// ---- mô phỏng: cửa sổ chủ / Cài đặt / TV chuyển focus, công tắc bật tắt
function fakeGs() { const reg = new Map(); return { reg, register(a, cb) { reg.set(a, cb); return true; }, unregister(a) { reg.delete(a); } }; }
{
  const gs = fakeGs(), sent = [], g = G.createGlobal({ gs, fire: a => sent.push(a) });
  const mainW = { id: 'main' }, tvW = { id: 'tv' }, setW = { id: 'set' }, url = { main: 'http://127.0.0.1:9/ui/dashboard.html', tv: 'http://127.0.0.1:9/ui/tv.html', set: 'http://127.0.0.1:9/ui/settings.html#hotkeys' };
  let list = [{ action: 'cut', accel: 'Ctrl+Alt+X' }, { action: 'blackout', accel: 'F10' }, { action: 'fade', accel: 'Q' }], enabled = false;
  const sync = (w, key) => g.sync(list, enabled, G.isAppFocused(w, mainW, w ? url[key] : ''));
  eq(sync(mainW, 'main').active, false, 'công tắc TẮT: không đăng ký'); eq(gs.reg.size, 0);
  enabled = true;
  eq(sync(mainW, 'main').active, false, 'bật nhưng đang trong cửa sổ chủ: chưa đăng ký (phím đi đường thường)'); eq(gs.reg.size, 0);
  eq(sync(setW, 'set').active, false, 'đang trong Cài đặt: chưa đăng ký (để bấm gán phím không bị nuốt)');
  eq(sync(tvW, 'tv').registered, ['Ctrl+Alt+X', 'F10'], 'đứng ở cửa sổ Output: phím toàn cục chạy'); eq(g.status().skipped.map(s => s.accel), ['Q']);
  eq(sync(null, '').registered, ['Ctrl+Alt+X', 'F10'], 'đứng ở app khác (không cửa sổ nào của ta được chọn): chạy');
  gs.reg.get('F10')(); eq(sent, ['F10']);
  eq(sync(mainW, 'main').active, false, 'quay lại cửa sổ chủ: gỡ hết'); eq(gs.reg.size, 0);
  enabled = false; eq(sync(null, '').active, false, 'tắt công tắc: gỡ/không đăng ký'); eq(gs.reg.size, 0);
  // đổi danh sách khi đang bật và đứng ngoài app -> áp dụng ngay
  enabled = true; sync(null, ''); list = list.concat([{ action: 'standby', accel: 'F11' }]); eq(sync(null, '').registered.includes('F11'), true, 'thêm phím mới được đăng ký ngay'); list = []; eq(sync(null, '').registered, [], 'Xoá hết: gỡ hết');
}
console.log('hotkeys-global-main-test: OK (' + n + ' phép kiểm)');
