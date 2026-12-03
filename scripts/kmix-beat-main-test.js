'use strict';
// GĐ18.7 (node) — hàng BPM nối vào main: 9 lệnh mới chỉ đi qua đồng hồ nhịp (main/kmixclock.js), kênh 'kmix-beat', đồng hồ chỉ chạy khi ở chế độ KMIX và dừng khi thoát app,
// R11 (không đụng nhạc/hàng đợi/Bàn LED/màn hình), kmix.html có đủ phần tử mới (đều có nav + title tiếng Việt, R7), khung không gánh thêm gì ở KARAOKE/FULL (R1/R2).
const assert = require('assert'), fs = require('fs'), path = require('path');
const root = path.join(__dirname, '..');
const rd = f => fs.readFileSync(path.join(root, f), 'utf8');
const main = rd('main/main.js'), html = rd('renderer/kmix.html'), js = rd('renderer/kmix.js');

// 1) khởi tạo: sau khi có Kmix, chỉ hoạt động ở chế độ KMIX, báo kênh kmix-beat
assert.ok(/const \{ createKmixClock \} = require\('\.\/kmixclock'\)/.test(main), 'main nạp createKmixClock');
const iK = main.indexOf('kmix = new Kmix('), iC = main.indexOf('kmixClock = createKmixClock(');
assert.ok(iK > 0 && iC > iK, 'dựng đồng hồ SAU khi có Kmix');
const ctor = main.slice(iC, main.indexOf('\n', iC));
assert.ok(/kmix,/.test(ctor) && /active:\s*\(\)\s*=>\s*settings\.uiMode === 'KMIX'/.test(ctor), 'đồng hồ chỉ hoạt động khi ở chế độ KMIX');
assert.ok(/onKmix:\s*kmixPush/.test(ctor) && /onBeat:\s*info\s*=>\s*broadcast\('kmix-beat',\s*info\)/.test(ctor), "ghi xong báo kênh 'kmix'; nhịp báo kênh 'kmix-beat'");
assert.ok(/let [^\n]*\bkmixClock\b/.test(main), 'khai báo biến kmixClock');
assert.ok(/before-quit[^\n]*kmixClock\.dispose\(\)/.test(main), 'thoát app thì dừng đồng hồ');

// 2) 12 lệnh liên quan đồng hồ: đúng một dòng mỗi lệnh, chỉ gọi kmixClock, không đụng nhạc/hàng đợi/Bàn LED/màn hình (R11)
const lines = main.split('\n');
const cmds = { kmixRunCell: 'runCell', kmixRunCol: 'runCol', kmixStopAll: 'stopAll', kmixBeatGet: 'info', kmixBpmSet: 'setBpm', kmixTap: 'tap', kmixBpmHalf: 'half', kmixBpmDouble: 'double', kmixBeatReset: 'resetTo1', kmixBeatRun: 'run', kmixAutoSet: 'setAuto', kmixQuantSet: 'setQuant' };
for (const [name, fn] of Object.entries(cmds)) {
  const ls = lines.filter(x => new RegExp('^\\s{2}' + name + ':').test(x)); assert.equal(ls.length, 1, 'đúng một methods.' + name);
  assert.ok(new RegExp('kmixClock\\.' + fn + '\\(').test(ls[0]), name + ' gọi kmixClock.' + fn);
  assert.ok(!/ctl\.|mixer\.|screen|player|tv\.|clips\.|decks\./.test(ls[0]), name + ' không đụng nhạc/hàng đợi/Bàn LED/màn hình (R11)');
}
assert.ok(!/kmix\.runCell\(|kmix\.runCol\(|kmix\.stopAll\(/.test(main.replace(/\/\/[^\n]*/g, '')), 'main không gọi thẳng runCell/runCol/stopAll nữa (phải qua đồng hồ để bám nhịp)');

// 3) module đồng hồ: logic thuần, không Electron
const clock = rd('main/kmixclock.js');
assert.ok(!/require\('electron'\)|ipcMain|BrowserWindow|broadcast/.test(clock), 'kmixclock.js không phụ thuộc Electron');
assert.ok(/require\('\.\/beat'\)/.test(clock), 'dùng main/beat.js');

// 4) cửa sổ: phần tử mới có đủ, nút có nav + title (R7)
const ids = new Set([...html.matchAll(/\bid="([^"]+)"/g)].map(m => m[1]));
for (const m of js.matchAll(/\$\('([A-Za-z]\w*)'\)/g)) assert.ok(ids.has(m[1]), 'kmix.html thiếu #' + m[1]);
for (const id of ['bpmIn', 'bTap', 'bHalf', 'bDouble', 'bRun', 'bBeat1', 'beatDots', 'beatTxt', 'autoSel', 'quantSel', 'beatRow']) assert.ok(ids.has(id), 'có #' + id);
for (const id of ['bpmIn', 'bTap', 'bHalf', 'bDouble', 'bRun', 'bBeat1', 'autoSel', 'quantSel']) {
  const tag = html.match(new RegExp('<(?:button|input|select)[^>]*\\bid="' + id + '"[^>]*>'))[0];
  assert.ok(/class="[^"]*\bnav\b/.test(tag), '#' + id + ' có class nav (R7)'); assert.ok(/title="[^"]{6,}"/.test(tag), '#' + id + ' có title tiếng Việt (R7)');
}
assert.deepEqual([...html.matchAll(/<option value="([^"]*)"/g)].map(m => m[1]).filter(v => ['0', '4', '8', '16', 'none', 'beat', 'bar'].includes(v)), ['0', '4', '8', '16', 'none', 'beat', 'bar'], 'tuỳ chọn tự chuyển cột 0/4/8/16 và bám nhịp none/beat/bar khớp main/kmix.js');
assert.ok(/Dừng hình/.test(js) && /Gõ nhịp/.test(html) && />\/2</.test(html) && />×2</.test(html) && /Về nhịp 1/.test(html), 'đủ nút theo spec: Gõ nhịp, /2, ×2, Về nhịp 1, Dừng hình');
assert.ok(!/<script[^>]*src="https?:/i.test(html), 'không tải gì từ mạng');

// 5) R1/R2: dashboard không thêm nút nào cho 18.7
const dh = rd('renderer/dashboard.html'); assert.equal((dh.match(/id="kmixOpen"/g) || []).length, 1, 'dashboard vẫn chỉ có đúng một nút KMIX');
assert.ok(!/bpmIn|kmix-beat|kmixTap/.test(dh + rd('renderer/dashboard.js')), 'dashboard không biết gì về nhịp KMIX');

// 6) chuỗi test
const pkg = JSON.parse(rd('package.json'));
assert.ok(pkg.scripts.check.includes('kmix-clock-test.js') && pkg.scripts.check.includes('kmix-beat-main-test.js'), 'test node nằm trong check');
assert.ok(pkg.scripts['check:ui'].includes('kmix-beat-ui-test.js'), 'test giao diện nằm trong check:ui');
console.log('18.7 hàng BPM nối vào main (12 lệnh chỉ qua đồng hồ nhịp, kênh kmix-beat, chỉ chạy ở KMIX, dừng khi thoát, R11, phần tử + nav + title, dashboard không thêm nút): đạt');
