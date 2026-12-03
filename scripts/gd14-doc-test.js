'use strict';
// 14.11 — tài liệu GĐ14 (lưới clip 12 ô) không lệch code. Không cần Electron/mạng.
const fs = require('fs'), path = require('path'), assert = require('assert');
const read = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
const g = read('HUONG_DAN_WINDOWS.md');
const { MAX_TABS, SLOTS, MAX_TAB_NAME, MAX_CLIP_NAME, DEFAULT_TAB_COUNT } = require('../main/clips');

// 1) tiến độ có dòng GĐ14 đã xong tới bước 11
const line = g.split('\n').find(l => /^- \[[ x]\] GĐ14/.test(l)); assert.ok(line, 'tiến độ có dòng GĐ14');
assert.ok(/^- \[x\] GĐ14 \(xong\)/.test(line), 'GĐ14 đã đánh dấu xong'); assert.ok(/bước 1–11/.test(line), 'tiến độ ghi bước 1–11');
for (const w of ['Alt+1', 'tải sẵn', 'nút LED trên điện thoại', 'Clip LED', 'Tải về làm clip LED', 'test nối cả chuỗi']) assert.ok(line.includes(w), 'dòng tiến độ nhắc tới: ' + w);

// 2) mục Lưới clip có đủ tính năng, nhãn khớp giao diện thật
const i = g.indexOf('## Lưới clip 12 ô'); assert.ok(i >= 0, 'có mục Lưới clip 12 ô');
const sec = g.slice(i, g.indexOf('\n## ', i + 5));
const html = read('renderer/dashboard.html');
for (const id of ['clipBox', 'clipTabs', 'clipTabAdd', 'clipTabMore', 'clipTabMenu', 'clipTabName', 'clipTabL', 'clipTabR', 'clipTabDel', 'clipGrid', 'clipMenu', 'clipMCut', 'clipMLoop', 'clipMAudio', 'clipMRename', 'clipMDel']) assert.ok(html.includes('id="' + id + '"'), 'giao diện có #' + id);
for (const w of ['Cut', 'Lặp', 'Tiếng', 'Đổi tên', 'Xoá khỏi lưới', '← Dời sang trái', 'Dời sang phải →', 'Xoá tab', 'Xoá? Bấm lần nữa', 'Bị mất', 'GO', 'Mặt ô', 'soi trước', 'Preview', 'FADE', 'Tab 1', 'tô **đỏ**', 'tô **xanh**', 'Về Karaoke', 'Escape']) assert.ok(sec.includes(w), 'mục lưới clip nhắc tới: ' + w);
// nhãn trong tài liệu = nhãn trong giao diện
const dj = read('renderer/dashboard.js');
for (const w of ['Bị mất', 'Xoá? Bấm lần nữa', 'Thả video / hình vào ô clip này', 'Tải về làm clip LED']) assert.ok(dj.includes(w), 'giao diện có câu: ' + w);
for (const w of ['Thả video / hình vào ô clip này', 'File của clip này bị mất']) assert.ok(sec.includes(w), 'tài liệu trích đúng câu: ' + w);
assert.ok(dj.includes('File của clip này bị mất'), 'giao diện có câu báo file mất');

// 3) con số trong tài liệu = hằng số trong code
assert.equal(MAX_TABS, 8); assert.equal(SLOTS, 12); assert.equal(DEFAULT_TAB_COUNT, 3); assert.equal(MAX_TAB_NAME, 20); assert.equal(MAX_CLIP_NAME, 40);
for (const w of ['12 ô (4 × 3)', 'tối đa **8 tab**', 'Tab 1, 2, 3', 'tối đa 20 ký tự', 'tối đa 40 ký tự', '160×90', '0,5', 'tối đa 4 video cùng lúc', 'ô kế tiếp']) assert.ok(sec.includes(w), 'tài liệu nêu: ' + w);
assert.ok(/const MAX_VIDEOS = 4;/.test(read('renderer/mixer.js')), 'code giải mã tối đa 4 video = tài liệu');
assert.ok(/cv\.width = 160; cv\.height = 90/.test(dj), 'ảnh thu nhỏ 160×90 = tài liệu');
assert.ok(/Math\.min\(0\.5, d \/ 2\)/.test(dj), 'tua tới 0,5 giây = tài liệu');
assert.ok(read('main/main.js').includes("'thumbs'") && sec.includes('`thumbs`'), 'ảnh nằm ở thư mục thumbs = tài liệu');
assert.ok(read('main/clips.js').includes("const KEY = 'clips'") || /KEY\s*=\s*'clips'/.test(read('main/clips.js')), 'khoá lưu là clips'); assert.ok(sec.includes('khoá `clips`'), 'tài liệu nêu khoá clips');

// 4) phím tắt trong tài liệu = phím trong code
const m = dj.match(/const CLIP_KEYS = \[([^\]]*)\]/); assert.ok(m, 'code có CLIP_KEYS');
const keys = m[1].split(',').map(x => x.trim().replace(/'/g, '')); assert.deepEqual(keys, ['1', '2', '3', '4', '5', '6', '7', '8', '9', '0', 'Q', 'W'], 'đúng 12 phím');
for (const w of ['Alt+1 … Alt+9, Alt+0, Alt+Q, Alt+W', 'ô 1 … 12', 'Ô … còn trống']) assert.ok(sec.includes(w), 'tài liệu phím tắt: ' + w);
assert.ok(dj.includes("'Ô ' + CLIP_KEYS[idx] + ' còn trống'"), 'code báo ô còn trống');

// 5) điện thoại: route + mã lỗi + giới hạn trong tài liệu = trong server
const sv = read('main/server.js');
for (const w of ["p0 === 'mixer'", "'NOT_LED_MODE'", "'CLIP_MISSING'", "this.ledTimes.length >= 5", "p1 === 'take' || p1 === 'tok'"]) assert.ok(sv.includes(w), 'server có: ' + w);
for (const w of ['GET /api/mixer', 'POST /api/mixer/take', 'POST /api/mixer/tok', '409', 'NOT_LED_MODE', 'CLIP_MISSING', '5 lần', '3 giây', 'viền đỏ', 'không** thấy đường dẫn file', 'Bấm quá nhanh, thử lại']) assert.ok(sec.includes(w), 'tài liệu điện thoại: ' + w);
const web = read('web/app.js'), wi = read('web/index.html');
assert.ok(web.includes("'Bấm quá nhanh, thử lại'") || web.includes('Bấm quá nhanh, thử lại'), 'điện thoại có câu bấm quá nhanh'); assert.ok(wi.includes('id="sheet-led"') && /class="sheet led-only"/.test(wi), 'trang điện thoại có bảng LED chỉ hiện ở FULL/KMIX');
assert.ok(read('web/styles.css').includes('.lslot.live{border-color:#d32f2f'), 'ô đang chiếu trên điện thoại viền đỏ');

// 6) Kịch bản: 5 loại lá bài, có Clip LED; câu "4 loại" cũ đã bỏ
const kb = g.slice(g.indexOf('## Kịch bản (bộ bài'), g.indexOf('\n## ', g.indexOf('## Kịch bản (bộ bài') + 5));
assert.ok(kb.includes('một trong 5 loại') && kb.includes('**Clip LED**'), 'Kịch bản nêu 5 loại, có Clip LED'); assert.ok(!kb.includes('một trong 4 loại'), 'đã bỏ câu 4 loại');
assert.ok(/clip: 'Clip LED'/.test(dj), 'giao diện Kịch bản có loại Clip LED');
for (const w of ['Ở chế độ KARAOKE không có Bàn LED', 'đổi sang FULL', 'không bị đánh dấu', 'Bị mất', 'Nạp cả bộ vào hàng đợi']) assert.ok(sec.includes(w), 'mục lưới clip nhắc Kịch bản: ' + w);
assert.ok(read('main/deckrun.js').includes('Chế độ KARAOKE không có Bàn LED: đổi sang FULL'), 'deckrun báo đúng câu');

// 7) tải về làm clip LED: tài liệu = code (menu chỉ ở FULL/KMIX, ô trống đầu tiên của tab đang mở, các lý do)
assert.ok(/uiMode !== 'KARAOKE' \? \[\{ icon: 'download', label: 'Tải về làm clip LED'/.test(dj), 'menu chỉ có ở FULL/KMIX');
for (const w of ['chuột phải', 'ô trống đầu tiên của tab đang mở', 'Nền LED', 'Thêm thể loại gợi ý', 'hàng tải', '403', 'đã đầy 12 ô', 'chỉ có tiếng']) assert.ok(sec.includes(w), 'tài liệu tải clip: ' + w);
const dc = read('main/data.js'); assert.ok(dc.includes("name: 'Nền LED'"), 'có thể loại Nền LED');
for (const w of ['FULL', 'NO_TAB', 'AUDIO']) assert.ok(read('main/clipdl.js').includes(w), 'clipdl có lý do ' + w);
assert.ok(dj.includes('chỉ có tiếng, không dùng làm clip LED được'), 'code báo bài chỉ có tiếng');

// 8) mục Chế độ không còn câu cũ về điện thoại
assert.ok(!g.includes('Hiện chưa có nút mới nào trên điện thoại'), 'đã bỏ câu cũ'); assert.ok(g.includes('nút **LED** (lưới clip) chỉ hiện ở FULL/KMIX'), 'mục Chế độ nhắc nút LED trên điện thoại');
assert.ok(g.includes('Lưới 12 clip nằm ngay dưới ngăn này'), 'mục Bàn LED trỏ tới lưới clip'); assert.ok(g.includes('**GĐ13 đã xong.**'), 'GĐ13 vẫn ghi đã xong');
assert.ok(sec.includes('**GĐ14 đã xong.**'), 'mục lưới clip ghi GĐ14 đã xong');

// 9) mọi test GĐ14 nằm trong chuỗi kiểm tra
const pk = JSON.parse(read('package.json')).scripts;
for (const t of ['clips-test', 'clipdl-test', 'clips-main-test', 'thumbs-test', 'clips-take-test', 'clips-preload-test', 'mixer-remote-test', 'deck-clip-test', 'gd14-doc-test']) assert.ok(pk.check.includes('scripts/' + t + '.js'), t + ' nằm trong npm run check');
for (const t of ['clips-ui-test', 'clips-go-ui-test', 'clips-keys-ui-test', 'clips-preload-ui-test', 'mixer-remote-ui-test', 'deck-clip-ui-test', 'clipdl-ui-test', 'clips-chain-ui-test']) assert.ok(pk['check:ui'].includes('scripts/' + t + '.js'), t + ' nằm trong npm run check:ui');
for (const t of ['clips-test', 'clipdl-test', 'clips-main-test', 'thumbs-test', 'clips-take-test', 'clips-preload-test', 'mixer-remote-test', 'deck-clip-test', 'gd14-doc-test', 'clips-ui-test', 'clips-go-ui-test', 'clips-keys-ui-test', 'clips-preload-ui-test', 'mixer-remote-ui-test', 'deck-clip-ui-test', 'clipdl-ui-test', 'clips-chain-ui-test']) assert.ok(fs.existsSync(path.join(__dirname, t + '.js')), 'có file scripts/' + t + '.js');

// 10) ảnh nghiệm thu giao diện (R10): lưới clip + KARAOKE vẫn y như cũ
for (const f of ['gd14-luoi-clip-1920x1080.png', 'gd14-luoi-clip-1280x720.png', 'karaoke-1920x1080.png', 'karaoke-1280x720.png', 'led-drawer-closed-1920x1080.png']) assert.ok(process.env.CI || fs.existsSync(path.join(__dirname, '..', 'docs', 'nghiem-thu', f)), 'có ảnh nghiệm thu ' + f);
console.log('14.11 tài liệu GĐ14 (tiến độ, mục lưới clip khớp giao diện + hằng số + phím + API điện thoại, Kịch bản 5 loại, tải về làm clip, test nằm trong chuỗi, ảnh nghiệm thu): đạt');
