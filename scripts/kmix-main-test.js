'use strict';
// GĐ18.3 (node) — nối SMIX vào main: các lệnh kmix*, cửa sổ riêng một bản duy nhất, chỉ mở ở chế độ SMIX, đóng theo dashboard, đẩy kênh 'kmix';
// R11: các lệnh SMIX và openKmix không đụng nhạc/hàng đợi/Bàn LED/màn hình; HTML đủ phần tử mà kmix.js dùng; nút "Mở SMIX" ở dashboard là .kmix-only (KARAOKE/FULL không thấy, R1/R2).
const assert = require('assert'), fs = require('fs'), path = require('path');
const root = path.join(__dirname, '..');
const rd = f => fs.readFileSync(path.join(root, f), 'utf8');
const main = rd('main/main.js'), html = rd('renderer/kmix.html'), js = rd('renderer/kmix.js');

// 1) main: khởi tạo + lệnh
assert.ok(/const \{ Kmix \} = require\('\.\/kmix'\)/.test(main), 'main nạp Kmix');
assert.ok(/kmix = new Kmix\(store, \{ clipHas: id => !!clips\.find\(id\),/.test(main), 'Kmix nối với lưới clip (clip bị xoá thì ô trống)');
assert.ok(main.indexOf('kmix = new Kmix(') > main.indexOf('clips = new Clips('), 'dựng Kmix sau khi đã có lưới clip');
const cmds = { kmixOpen: 0, kmixGet: 0, kmixLayerSet: 0, kmixLayerAdd: 0, kmixLayerRemove: 0, kmixLayerMove: 0, kmixLayerDuplicate: 0, kmixCellSet: 0, kmixRunCell: 0, kmixRunCol: 0, kmixSetAb: 0, kmixStopLayer: 0, kmixStopAll: 0, kmixDeckUse: 0, kmixDeckAdd: 0, kmixColAdd: 0 };
const lines = main.split('\n');
for (const name of Object.keys(cmds)) {
  const l = lines.find(x => new RegExp('^\\s{2}' + name + ':').test(x)); assert.ok(l, 'methods.' + name);
  if (name !== 'kmixOpen') assert.ok(/kmix\.\w+\(|kmixDone\(|kmixClock\.\w+\(/.test(l), name + ' chỉ gọi Kmix (18.7: chạy ô/cột/dừng hết đi qua đồng hồ nhịp)');
  assert.ok(!/ctl\.|mixer\.|screen|player|tv\./.test(l), name + ' không đụng nhạc/hàng đợi/Bàn LED/màn hình (R11)');
}
assert.ok(/kmixOpen:\s*\(\)\s*=>\s*\(settings\.uiMode === 'SMIX' \? openKmix\(\) : false\)/.test(main), 'chỉ mở SMIX khi đang ở chế độ SMIX');
// lệnh ghi thì báo cửa sổ; lỗi (reason khác null) thì không báo
assert.ok(/function kmixDone\(res\) \{ if \(res && res\.reason === null\) kmixPush\(\); return res; \}/.test(main), 'ghi xong (reason null) thì đẩy kênh kmix');
assert.ok(/function kmixPush\(\) \{[^\n]*broadcast\('kmix', kmix\.view\(\)\)/.test(main), "kênh 'kmix' gửi kmix.view()");
assert.ok(/kmixPush\(\);\s+\/\/ GĐ18\.3/.test(main), 'lưới clip đổi thì SMIX cũng được báo (ô trỏ clip đã xoá được dọn)');
// 2) cửa sổ
const i = main.indexOf('function openKmix()'); assert.ok(i > 0, 'có openKmix');
const fn = main.slice(i, main.indexOf('function createDashboard()'));
assert.ok(/kmixWin && !kmixWin\.isDestroyed\(\)/.test(fn) && /kmixWin\.focus\(\)/.test(fn), 'mở lần nữa thì đưa cửa sổ cũ lên trước');
assert.ok(/\/ui\/kmix\.html/.test(fn), 'nạp kmix.html từ server cục bộ');
assert.ok(/nodeIntegration:\s*false/.test(fn) && /contextIsolation:\s*true/.test(fn) && /setWindowOpenHandler/.test(fn), 'cửa sổ an toàn');
assert.ok(!/ctl\.|mixer\.|screenApply|setScreen|tv\./.test(fn), 'openKmix không đụng nhạc/hàng đợi/Bàn LED/màn hình (R11)');
assert.ok(/win\.on\('closed'[^\n]*kmixWin\.close\(\)/.test(main), 'đóng dashboard thì đóng cả cửa sổ SMIX');
assert.ok(/createModeApi\(settings,\s*m\s*=>\s*\{\s*broadcast\('mode',\s*m\);\s*settingsSkinPush\(\);\s*\}\)/.test(main), 'onChange chế độ vẫn chỉ broadcast (cửa sổ SMIX tự đóng khi nhận kênh mode)');
// 3) cửa sổ chỉ gọi các lệnh đã có ở main
const calls = [...js.matchAll(/(?:bridge\.call|call)\('(\w+)'/g)].map(m => m[1]);
assert.deepEqual([...new Set(calls)].sort(), ['clipsList', 'getLedOutput', 'getMode', 'kmixAutoSet', 'kmixBeatGet', 'kmixBeatReset', 'kmixBeatRun', 'kmixBpmDouble', 'kmixBpmHalf', 'kmixBpmSet', 'kmixCellSet', 'kmixColAdd', 'kmixDeckAdd', 'kmixDeckUse', 'kmixEmptyModeSet', 'kmixFpsGet', 'kmixGet', 'kmixLayerAdd', 'kmixLayerDuplicate', 'kmixLayerMove', 'kmixLayerRemove', 'kmixLayerSet', 'kmixMasterSet', 'kmixPauseAll', 'kmixQuantSet', 'kmixRender', 'kmixResync', 'kmixRunCell', 'kmixRunCol', 'kmixSetAb', 'kmixStepClip', 'kmixStopAll', 'kmixStopLayer', 'kmixTap', 'kmixTransportCmd', 'kmixTransportSet', 'layerMapOpen', 'mlOpen', 'mlToCell', 'settingsOpen'], 'kmix.js chỉ gọi lệnh SMIX + đọc (U10.2c-3b: thêm mlToCell — thả mục thư viện vào ô, chỉ cửa sổ chủ gọi được, không có đường từ điện thoại; U10.2b: thêm mlOpen — chỉ mở cửa sổ Thư viện; U1.1: thêm settingsOpen — chỉ mở cửa sổ Cài đặt; 18.7: thêm 9 lệnh hàng BPM; 18.8: thêm kmixFpsGet, chỉ đọc; U4.2: thêm 4 lệnh quản lý lớp Add/Remove/Move/Duplicate; U4.3: thêm kmixColAdd; U4.5: thêm 4 lệnh giao diện điều khiển từng lớp kmixTransportSet/kmixTransportCmd/kmixStepClip/kmixEmptyModeSet — đều đã có ở main từ U4.4, chỉ cửa sổ chủ gọi được; U4.6: thêm 3 lệnh Composition kmixPauseAll/kmixMasterSet/kmixResync — chỉ cửa sổ chủ gọi được, không có đường từ điện thoại; U6.3: thêm layerMapOpen — chỉ mở hộp Mapping, chỉ cửa sổ chủ gọi được)');
for (const m of new Set(calls)) assert.ok(new RegExp('\\b' + m + ':').test(main), 'main có lệnh ' + m);
assert.deepEqual([...new Set([...js.matchAll(/bridge\.on\('([\w-]+)'/g)].map(m => m[1]))].sort(), ['clips-list', 'kmix', 'kmix-beat', 'kmix-fps', 'kmix-render', 'kmix-tp', 'led-output', 'mode'], 'chỉ nghe 8 kênh: kmix, kmix-beat (18.7, nhịp), kmix-fps (18.8, số FPS đã lọc ở main), kmix-render (18.4, chỉ lấy danh sách lớp vượt trần), kmix-tp (U4.4, giờ phát từng lớp đã lọc ở main), led-output (18.6, danh sách vùng), clips-list, mode');
assert.ok(/m !== 'SMIX'\) window\.close\(\)/.test(js), 'rời SMIX thì tự đóng');
// 4) HTML đủ phần tử, không tải gì từ mạng
const ids = new Set([...html.matchAll(/\bid="([^"]+)"/g)].map(m => m[1]));
for (const m of js.matchAll(/\$\('([A-Za-z]\w*)'\)/g)) assert.ok(ids.has(m[1]), 'kmix.html thiếu #' + m[1]);
assert.ok(!/<script[^>]*src="https?:/i.test(html) && !/<link[^>]*href="https?:/i.test(html), 'không tải gì từ mạng');
for (const c of ['nav']) assert.ok(html.includes('class="tbtn nav"') || html.includes('class="tbtn danger nav"'), 'nút có class nav (R7)');
assert.ok(/title="/.test(html.match(/<button id="bDeckAdd"[^>]*>/)[0]), 'nút có title tiếng Việt (R7)');
// 5) dashboard: đúng một nút mới, chỉ ở SMIX (R1/R2)
const dh = rd('renderer/dashboard.html'), dj = rd('renderer/dashboard.js');
assert.equal((dh.match(/id="kmixOpen"/g) || []).length, 1, 'đúng một nút Mở SMIX');
assert.ok(/<button id="kmixOpen" class="kmixbtn kmix-only nav" title="[^"]+">Mở SMIX<\/button>/.test(dh), 'nút là .kmix-only, có nav và title');
assert.ok(/\$\('kmixOpen'\)\.onclick[^\n]*bridge\.call\('kmixOpen'\)/.test(dj), 'bấm gọi kmixOpen');
assert.ok(rd('renderer/dashboard.src.css').includes('.top .kmixbtn') && rd('renderer/dashboard.css').includes('.top .kmixbtn'), 'CSS ở .src.css và đã chạy px2rem');
// 6) gói app + chuỗi test
const pkg = JSON.parse(rd('package.json')); assert.ok(pkg.build.files.includes('renderer/**/*'), 'renderer/** nằm trong gói');
assert.ok(pkg.scripts.check.includes('kmix-main-test.js') && pkg.scripts['check:ui'].includes('kmix-ui-test.js'), 'test mới nằm trong check / check:ui');
console.log('18.3 SMIX nối vào main (10 lệnh + U4.2: 4 lệnh quản lý lớp, một cửa sổ, chỉ mở ở SMIX, đóng theo dashboard, kênh kmix, HTML đủ phần tử, nút .kmix-only, R1/R11): đạt');
