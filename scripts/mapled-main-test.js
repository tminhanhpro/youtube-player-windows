'use strict';
// GĐ17.6 (node) — nối Map LED vào main: lệnh `ledMapOpen`, cửa sổ riêng một bản duy nhất, hỏi khi đóng lúc chưa lưu, đóng theo dashboard; HTML đủ phần tử mà mapled.js dùng;
// dashboard/KARAOKE không bị đụng (R1): nút mở nằm trong menu LED của Bàn LED (17.7), chỉ thấy ở FULL.
const assert = require('assert'), fs = require('fs'), path = require('path');
const root = path.join(__dirname, '..');
const rd = f => fs.readFileSync(path.join(root, f), 'utf8');
const main = rd('main/main.js'), html = rd('renderer/mapled.html'), js = rd('renderer/mapled.js');

// main: lệnh + hàm mở cửa sổ
assert.ok(/ledMapOpen:\s*\(\)\s*=>\s*openMapLed\(\)/.test(main), 'methods.ledMapOpen');
const i = main.indexOf('function openMapLed()'); assert.ok(i > 0, 'có openMapLed');
const fn = main.slice(i, main.indexOf('function createDashboard()'));
assert.ok(/mapWin && !mapWin\.isDestroyed\(\)/.test(fn) && /mapWin\.focus\(\)/.test(fn), 'mở lần nữa thì đưa cửa sổ cũ lên trước (một cửa sổ duy nhất)');
assert.ok(/\/ui\/mapled\.html/.test(fn), 'nạp mapled.html từ server cục bộ');
assert.ok(/nodeIntegration:\s*false/.test(fn) && /contextIsolation:\s*true/.test(fn) && /setWindowOpenHandler/.test(fn), 'cửa sổ an toàn (không nodeIntegration, chặn mở cửa sổ lạ)');
assert.ok(/will-prevent-unload/.test(fn) && /showMessageBoxSync/.test(fn) && /mapForce/.test(fn), 'hỏi khi đóng lúc chưa lưu, trừ khi app đang thoát');
assert.ok(!/controller|ctl\.|player|mixer|screenApply|setScreen/.test(fn), 'openMapLed không đụng nhạc/hàng đợi/Bàn LED/màn hình (R11)');
assert.ok(/win\.on\('closed'[^\n]*mapForce = true;[^\n]*mapWin\.close\(\)/.test(main), 'đóng dashboard thì đóng cả cửa sổ Map LED (không chặn app thoát)');
// 4 lệnh Map LED có sẵn từ 17.2 + 3 lệnh hiệu chuẩn của U7.6 (getLedCalib / setLedCalib / ledCalibShow) + 3 lệnh xuất/nhập (U7.7) + 2 lệnh U7.9 (setLedFit, ledPreflight) + 4 lệnh U7.8 (setScreen/getScreen cho Blackout; showModeSet/showModeGet cho Khóa show) — đều là lệnh có sẵn, không đụng nhạc/hàng đợi
const calls = [...js.matchAll(/bridge\.call\('(\w+)'/g)].map(m => m[1]);
assert.deepEqual([...new Set(calls)].sort(), ['getLedCalib', 'getLedOutput', 'getScreen', 'ledCalibShow', 'ledMapExportJson', 'ledMapExportPng', 'ledMapImportJson', 'ledMapRemove', 'ledMapSave', 'ledPreflight', 'setLedCalib', 'setLedFit', 'setLedMapActive', 'setScreen', 'showModeGet', 'showModeSet', 'tv2Get', 'tv2Set'], 'mapled.js chỉ gọi 4 lệnh Map LED + 3 lệnh hiệu chuẩn (U7.6) + 3 lệnh xuất/nhập sơ đồ (U7.7) + 4 lệnh Blackout/Khóa show (U7.8: setScreen, getScreen, showModeSet, showModeGet — dùng lại lệnh có sẵn của cửa sổ chính, không thêm kênh mới)');
for (const m of new Set(calls)) assert.ok(new RegExp('\\b' + m + ':').test(main), 'main có lệnh ' + m);
// HTML: có mọi id mà mapled.js tra bằng $('...'), nạp đúng 2 script, đúng thứ tự
const ids = new Set([...html.matchAll(/\bid="([^"]+)"/g)].map(m => m[1]));
for (const m of js.matchAll(/\$\('([A-Za-z]\w*)'\)/g)) assert.ok(ids.has(m[1]), 'mapled.html thiếu #' + m[1]);
assert.ok(html.indexOf('mapled-core.js') > 0 && html.indexOf('mapled-core.js') < html.indexOf('mapled.js"'), 'nạp mapled-core.js trước mapled.js');
assert.ok(!/<script[^>]*src="https?:/i.test(html) && !/<link[^>]*href="https?:/i.test(html), 'không tải gì từ mạng');
// R1: dashboard chưa thêm gì ở bước này
assert.ok(/id="ledSysMap"/.test(rd('renderer/dashboard.html')) && /bridge\.call\('ledMapOpen'\)/.test(rd('renderer/dashboard.js')), 'từ 17.7: nút "Mở Map LED…" trong menu LED của Bàn LED gọi ledMapOpen');
// gói app có đủ file
const pkg = JSON.parse(rd('package.json')); assert.ok(pkg.build.files.includes('renderer/**/*'), 'renderer/** nằm trong gói');
assert.ok(pkg.scripts.check.includes('mapled-core-test.js') && pkg.scripts.check.includes('mapled-main-test.js') && pkg['scripts']['check:ui'].includes('mapled-ui-test.js'), 'test mới nằm trong check / check:ui');
console.log('17.6 Map LED nối vào main (ledMapOpen, một cửa sổ, hỏi khi đóng, theo dashboard, 4 lệnh, HTML đủ phần tử, R1/R11): đạt');
