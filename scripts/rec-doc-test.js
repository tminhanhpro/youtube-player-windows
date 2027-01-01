'use strict';
// 21G.5 — test tổng Ghi hình (node, không cần Electron/mạng): tài liệu không lệch code, hằng số khớp giữa main / giao diện / hướng dẫn,
// đủ test Ghi hình nằm trong chuỗi check / check:ui, không có nút mới ở thanh trên (R2), điện thoại không có đường vào,
// Về mặc định và file Dự án không đụng Ghi hình, Replay/Phát trực tiếp vẫn ghi là chưa làm.
const fs = require('fs'), path = require('path'), assert = require('assert');
const read = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
const g = read('HUONG_DAN_WINDOWS.md'), pkg = JSON.parse(read('package.json'));
const RC = require('../main/recconf'), UI = require('../renderer/recui'), REC = require('../main/recorder'), CAP = require('../main/capture'), SR = require('../main/settingsreset');

// 1) tiến độ: GĐ21G đã xong, nêu đủ 21G.1–21G.5 và các quyết định chính; dòng GĐ21 / GĐ21A / GĐ20 còn nguyên
const lines = g.split('\n');
const line = lines.find(l => /^- \[x\] GĐ21G \(xong\)/.test(l)); assert.ok(line, 'tiến độ có dòng GĐ21G đã đánh dấu xong');
for (const w of ['21G.1', '21G.2', '21G.3', '21G.4', '21G.5', '**1–50**', '**8**', '**0–240**', '**30**', '10 giây', '**1 giây**', '**15 giây**', 'WebM', 'mục lục tua', 'giữ phần đã ghi',
  'Về mặc định', 'Dự án', 'điện thoại không có đường vào', 'LED ▾ → Ghi hình…', 'Replay', 'tự cắt',
  'capture-test', 'capture-src-test', 'recorder-test', 'recorder-src-test', 'recconf-test', 'reccut-test', 'recui-test', 'rec-doc-test',
  'capture-ui-test', 'recorder-ui-test', 'reccut-ui-test', 'recui-dlg-ui-test'])
  assert.ok(line.includes(w), 'dòng tiến độ GĐ21G nhắc tới: ' + w);
assert.ok(!lines.some(l => /^- \[ \] GĐ21G/.test(l)), 'không còn dòng GĐ21G chưa xong');
const l21 = lines.find(l => /^- \[[ x]\] GĐ21 \(/.test(l));
assert.ok(l21 && l21.includes('21L.1–21L.4') && l21.includes('Tự chạy đã xong') && l21.includes('Ghi hình đã xong') && l21.includes('chưa làm'), 'dòng GĐ21 nói Long View, Tự chạy, Ghi hình xong, mục khác chưa làm');
assert.ok(/Các mục khác của GĐ21 \(((Replay, )?Phát trực tiếp|phím tắt MIDI)/.test(l21) && !/Các mục khác của GĐ21 \(Ghi hình/.test(g), 'danh sách mục chưa làm không còn Ghi hình');
assert.ok(lines.some(l => /^- \[x\] GĐ21A \(xong\)/.test(l)) && g.includes('**Tự chạy (21A) đã xong.**') && g.includes('**Long View (21L) đã xong.**') && g.includes('- [x] GĐ20 (xong)'), 'GĐ21A, Long View, GĐ20 còn nguyên');
assert.ok(!/Còn lại: 21G/.test(g) && !/21G\.[345] chưa/.test(g) && !/đang làm dở/.test(g), 'không còn chữ nói Ghi hình dang dở');

// 2) mục hướng dẫn + con số = hằng số trong code
const i = g.indexOf('## Ghi hình (ghi màn LED thành file video)'); assert.ok(i >= 0, 'có mục Ghi hình');
const sec = g.slice(i, g.indexOf('\n## ', i + 5));
assert.equal(RC.MBPS_MIN, 1); assert.equal(RC.MBPS_MAX, 50); assert.equal(RC.MBPS_DEF, 8); assert.equal(RC.CUT_MIN, 0); assert.equal(RC.CUT_MAX, 240); assert.equal(RC.CUT_DEF, 30);
assert.equal(UI.MBPS_MIN, RC.MBPS_MIN, 'giao diện khớp main (Mbps nhỏ nhất)'); assert.equal(UI.MBPS_MAX, RC.MBPS_MAX, 'giao diện khớp main (Mbps lớn nhất)'); assert.equal(UI.CUT_MAX, RC.CUT_MAX, 'giao diện khớp main (số phút cắt)');
assert.equal(CAP.ARM_MS, 10000, 'cổng capture mở 10 giây'); assert.equal(REC.IDLE_MS, 15000, 'bộ ghi tự đóng file sau 15 giây không có mảnh');
assert.deepEqual([...REC.EXTS], ['mp4', 'webm'], 'chỉ hai đuôi mp4 / webm');
assert.ok(/SLICE_MS = 1000\b/.test(read('renderer/recorder.js')), 'cắt mảnh 1 giây (đúng như hướng dẫn)');
assert.ok(/mp4/.test(read('renderer/recorder.js')) && /avc1/.test(read('renderer/recorder.js')), 'ưu tiên MP4 avc1');
assert.ok(/'Ghi-hinh_'/.test(read('main/recorder.js')) && /\bwx\b/.test(read('main/recorder.js')), 'tên Ghi-hinh_… và mở file bằng cờ wx (không ghi đè)');
for (const w of ['LED ▾ → Ghi hình…', '**Esc**', '**ĐÓNG**', 'không dừng ghi', '**BẮT ĐẦU GHI**', '**DỪNG GHI**', 'Đang dừng', '● Đang ghi', 'Đang ghi vào', '**một bản ghi một lúc**',
  '**Chất lượng … Mbps**', '**1 đến 50**', '**8**', '**Tự cắt file mỗi … phút**', '**0 đến 240**', '**30**', '**0 = không cắt**', 'hụt vài khung hình',
  '**Thư mục lưu:**', 'Videos\\SLED Control Center', '**Đổi…**', '**Mặc định**', '**Mở thư mục**', 'không âm thầm ghi sang chỗ khác',
  'Ghi-hinh_', '`-2`', 'không bao giờ ghi đè', 'khoá đổi thư mục', 'chỉ áp dụng từ lần ghi sau', '**MP4**', '**WebM**', 'mục lục tua',
  'phần đen', 'tiếng hệ thống Windows', 'loopback', 'không có tiếng', 'KARAOKE', 'SMIX', 'chuyển sang KARAOKE', 'giữ phần đã ghi', '15 giây', 'xoá file rỗng',
  'nặng máy', 'không có đường nào từ điện thoại', 'không đụng nhạc và hàng đợi', 'không đi theo file Dự án', 'Về mặc định', '**Ghi hình (21G) đã xong.**'])
  assert.ok(sec.includes(w), 'mục Ghi hình nêu: ' + w);
for (const w of ['capture-test', 'capture-src-test', 'recorder-test', 'recorder-src-test', 'recconf-test', 'reccut-test', 'recui-test', 'rec-doc-test', 'capture-ui-test', 'recorder-ui-test', 'reccut-ui-test', 'recui-dlg-ui-test'])
  assert.ok(sec.includes(w), 'mục Ghi hình liệt kê test: ' + w);
// các cảnh báo trong hộp phải được hướng dẫn nhắc đúng ý
const warns = UI.warnings({ noAudio: true }); assert.equal(warns.length, 3, '3 cảnh báo (2 cố định + 1 khi không có tiếng loopback)'); assert.equal(UI.warnings({}).length, 2);
assert.ok(/phần đen/.test(warns[0]) && /tiếng hệ thống Windows/.test(warns[1]) && /loopback/.test(warns[2]), 'chữ cảnh báo trong hộp khớp các ý trong hướng dẫn');
// ví dụ ước tính dung lượng trong hướng dẫn đúng với công thức (8 Mbps ≈ 3,6 GB / giờ)
assert.ok(UI.sizeHint(8, 30).startsWith('≈ 3,41 GB mỗi giờ'), 'ví dụ \"≈ 3,41 GB mỗi giờ\" đúng với 8 Mbps'); assert.ok(sec.includes('≈ 3,41 GB mỗi giờ'));
assert.equal(UI.stopText({ why: 'mode', parts: [{ file: 'a', bytes: 1 }], total: 1, ms: 1000 }, 'D:\\x').text.slice(0, 40), 'Đã dừng ghi hình vì chuyển sang KARAOKE. Đã lư'.slice(0, 40), 'chữ rời FULL khớp hướng dẫn');
assert.ok(sec.includes('Đã dừng ghi hình vì chuyển sang KARAOKE') && sec.includes('Đã lưu 3 file'), 'hướng dẫn trích đúng thông báo');

// 3) Về mặc định và Dự án không đụng Ghi hình
assert.ok(SR.KEPT.includes('rec') && !SR.KEYS.includes('rec'), 'Về mặc định không đụng cài đặt Ghi hình');
assert.ok(!/\brec\b/.test(read('main/project.js')) && !/\brec\b/.test(read('main/projectio.js')), 'file Dự án không chứa cài đặt Ghi hình (đúng như hướng dẫn)');
// chuẩn hoá: dữ liệu lạ về mặc định, số ngoài khoảng bị ép (đúng như hướng dẫn)
assert.deepEqual(RC.normRec(null), { mbps: 8, cutMin: 30, dir: '' }); assert.equal(RC.normRec({ mbps: 999 }).mbps, 50); assert.equal(RC.normRec({ mbps: 0 }).mbps, 1); assert.equal(RC.normRec({ cutMin: 999 }).cutMin, 240); assert.equal(RC.normRec({ cutMin: 0 }).cutMin, 0);

// 4) menu LED nêu Ghi hình…; nhãn/nút nêu trong tài liệu có thật; KHÔNG nút mới ở thanh trên (R2); điện thoại không có đường vào
assert.ok(/\| \*\*Ghi hình…\*\* \|/.test(g), 'bảng menu LED có dòng Ghi hình…');
const html = read('renderer/dashboard.html'), js = read('renderer/dashboard.js'), srv = read('main/server.js'), mainJs = read('main/main.js');
assert.ok(html.includes('id="ledSysRec"') && html.includes('<b>Ghi hình…</b>') && html.includes('<script src="recui.js">') && html.includes('<script src="recorder.js">') && html.includes('<script src="capture.js">'), 'menu LED có mục Ghi hình… và nạp capture/recorder/recui');
const topS = html.indexOf('<header class="top">'), topE = html.indexOf('</header>', topS); assert.ok(topS >= 0 && topE > topS);
assert.ok((html.slice(topS, topE).match(/<button /g) || []).length > 0);
assert.ok(!/id="(recBtn|recordBtn|ledRec|btnRec)"/.test(html), 'không có nút Ghi hình riêng ở thanh trên (R2)');
for (const w of ['BẮT ĐẦU GHI', 'DỪNG GHI', "'ĐÓNG'", 'Đang ghi vào: ', 'Chất lượng mới áp dụng từ lần ghi sau', 'Số phút mới áp dụng từ lần ghi sau', 'Đang ghi: dừng ghi rồi mới đổi thư mục', 'Không ghi được vào thư mục này, chọn thư mục khác', 'Đã về thư mục mặc định'])
  assert.ok(js.includes(w), 'giao diện có: ' + w);
for (const w of ['Chất lượng <input', 'Tự cắt file mỗi <input', '> Mbps<', '> phút<', 'Thư mục lưu', 'Đổi…', 'Mở thư mục', 'Mặc định']) assert.ok(js.includes(w), 'hộp có nhãn: ' + w);
assert.ok(js.includes("recOnMode(UI_MODES.includes(m) ? m : 'KARAOKE')") && js.includes("info.why === 'user'") && js.includes("'mode'"), 'rời FULL thì Ghi hình tự dừng và báo why=mode');
assert.ok(!/rec(Start|Chunk|Stop|State)|getRec|setRec|recPickDir|recResetDir|recOpenFolder|capture(Open|State)/.test(srv), 'điện thoại (server.js) không có đường vào Ghi hình');
assert.ok(!/recStart|recChunk|recStop|getRec|setRec|captureOpen|Ghi hình/.test(read('web/app.js')), 'điện thoại (web/app.js) không có đường vào Ghi hình');
for (const m of ['recStart', 'recChunk', 'recStop', 'recState', 'getRec', 'setRec', 'recPickDir', 'recResetDir', 'recOpenFolder', 'captureOpen', 'captureState']) assert.ok(mainJs.includes(m + ':'), 'main có lệnh ' + m);

// 5) chuỗi check đủ test Ghi hình (node + giao diện) và các file test có thật; test tài liệu chạy sau các test logic
const chk = pkg.scripts.check.split(' && '), ui = pkg.scripts['check:ui'].split(' && ');
const NODE_T = ['capture-test', 'capture-src-test', 'recorder-test', 'recorder-src-test', 'recconf-test', 'reccut-test', 'recui-test', 'rec-doc-test'];
const UI_T = ['capture-ui-test', 'recorder-ui-test', 'reccut-ui-test', 'recui-dlg-ui-test'];
for (const t of NODE_T) { assert.ok(chk.includes('node scripts/' + t + '.js'), 'npm run check có ' + t); assert.ok(fs.existsSync(path.join(__dirname, t + '.js')), t + ' có file'); }
for (const t of UI_T) { assert.ok(ui.includes('node scripts/' + t + '.js'), 'npm run check:ui có ' + t); assert.ok(fs.existsSync(path.join(__dirname, t + '.js')), t + ' có file'); }
for (const t of NODE_T.slice(0, -1)) assert.ok(chk.indexOf('node scripts/rec-doc-test.js') > chk.indexOf('node scripts/' + t + '.js'), 'test tài liệu chạy sau ' + t);
assert.ok(chk.indexOf('node scripts/capture-test.js') > chk.indexOf('node scripts/autorun-doc-test.js'), 'chuỗi Ghi hình nằm sau chuỗi Tự chạy');
assert.equal(new Set(chk).size, chk.length, 'chuỗi check không có test trùng'); assert.equal(new Set(ui).size, ui.length, 'chuỗi check:ui không có test trùng');

console.log('21G.5 Ghi hình (test tổng): tiến độ GĐ21G xong + hướng dẫn khớp hằng số code (1–50 Mbps mặc định 8, cắt 0–240 phút mặc định 30, mảnh 1 giây, cổng 10 giây, tự đóng file 15 giây, MP4/WebM), 3 cảnh báo khớp, Về mặc định và file Dự án không đụng Ghi hình, không nút mới ở thanh trên, điện thoại không có đường vào, đủ 8 test trong check + 4 trong check:ui: đạt');
