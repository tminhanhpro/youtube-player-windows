'use strict';
// 15.9 — tài liệu GĐ15 (Master âm thanh, Loa ra, nghe trước, hiện tên thiết bị) không lệch code. Không cần Electron/mạng.
const fs = require('fs'), path = require('path'), assert = require('assert');
const read = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
const g = read('HUONG_DAN_WINDOWS.md');

// 1) tiến độ
const line = g.split('\n').find(l => /^- \[[ x]\] GĐ15/.test(l)); assert.ok(line, 'tiến độ có dòng GĐ15');
assert.ok(/^- \[x\] GĐ15 \(xong\)/.test(line), 'GĐ15 đã đánh dấu xong'); assert.ok(/bước 1–9/.test(line), 'tiến độ ghi bước 1–9');
for (const w of ['popup fader', 'phím V', 'đồng hồ mức', 'Loa ra', 'tai nghe nghe trước', 'Hiện tên thiết bị âm thanh']) assert.ok(line.includes(w), 'dòng tiến độ nhắc tới: ' + w);

// 2) mục riêng + trích đúng câu của giao diện
const i = g.indexOf('## Master âm thanh, Loa ra và nghe trước'); assert.ok(i >= 0, 'có mục Master âm thanh, Loa ra và nghe trước');
const sec = g.slice(i, g.indexOf('\n## ', i + 5));
const dj = read('renderer/dashboard.js'), html = read('renderer/dashboard.html');
for (const w of ['Âm lượng đang khoá 🔒', 'Thiết bị âm thanh đã bị rút, về Tự động', 'Chưa chọn tai nghe', 'Tai nghe trùng loa ra', 'Quyền bị từ chối', 'Máy không có micro', 'Đang dùng khung YouTube nhúng', 'Tai nghe nghe trước (Preview): ', 'Thiết bị tai nghe: ', 'Hiện tên thiết bị âm thanh', 'Không đo được tiếng']) {
  assert.ok(sec.includes(w), 'tài liệu nêu: ' + w);
  assert.ok(dj.includes(w) || html.includes(w) || read('renderer/sinks.js').includes(w), 'giao diện có câu: ' + w);
}
for (const w of ['Thiết bị âm thanh 1', 'Tự động', 'Mute', 'Dim', 'Fade', 'Khoá']) assert.ok(sec.includes(w), 'tài liệu nêu: ' + w);
for (const id of ['masterPop', 'mpRange', 'mpQuick', 'mpMute', 'mpDim', 'mpFade', 'mpLock', 'mpMeter', 'mpLive', 'mpPeak', 'mpClose']) assert.ok(html.includes('id="' + id + '"'), 'giao diện có #' + id);
for (const v of ['100', '75', '50', '25', '0']) assert.ok(html.includes('data-v="' + v + '"'), 'nút nhanh ' + v + '%');

// 3) con số trong tài liệu = hằng số trong code
const mt = read('renderer/meter.js'); assert.ok(/FLOOR = -60, HOLD_MS = 1500, FALL_DB_S = 24/.test(mt), 'meter: −60 dB, giữ 1,5 giây, rơi 24 dB/giây');
for (const w of ['−60 … 0 dB', '1,5 giây', '24 dB', '−∞', 'sau thanh gạt']) assert.ok(sec.includes(w), 'tài liệu đồng hồ: ' + w);
assert.ok(/e\.key === 'v' \|\| e\.key === 'V'/.test(dj), 'code mở popup bằng phím V'); assert.ok(/\$\('volRange'\)\.addEventListener\('contextmenu'/.test(dj), 'code mở popup bằng chuột phải thanh âm lượng');
for (const w of ['chuột phải', '**V**', 'Escape']) assert.ok(sec.includes(w), 'tài liệu cách mở/đóng: ' + w);
assert.ok(g.includes('| **V** hoặc **chuột phải** vào thanh âm lượng |'), 'bảng phím tắt có V');

// 4) khoá và khoá lưu trong settings
const st = read('main/store.js'), ctl = read('main/controller.js'), sv = read('main/server.js');
assert.ok(/get masterLock\(\)/.test(st) || st.includes('masterLock'), 'store có masterLock'); assert.ok(ctl.includes("new ApiError(423, 'LOCKED'"), 'controller trả 423 LOCKED');
for (const w of ['masterLock', '423', '`LOCKED`', 'mặc định **mở**']) assert.ok(sec.includes(w), 'tài liệu khoá: ' + w);
for (const k of ['audioSink', 'previewSink', 'previewMonitor']) { assert.ok(st.includes(k), 'store có ' + k); assert.ok(sec.includes('`' + k + '`'), 'tài liệu nêu khoá ' + k); }
const S = require('../main/store'); assert.equal(S.SINK_DEFAULT, 'default');

// 5) Loa ra ẩn ở KARAOKE (R6/R9), nút xin quyền chỉ hiện khi thiếu tên, quyền micro chỉ cho trang của app
assert.ok(/\.\.\.\(!inKaraoke\(\) \? \[\{ label: 'Loa ra: ' \+ sinkLbl, run: showAudioOut \}\] : \[\]\)/.test(dj), 'mục Loa ra chỉ có ở FULL/KMIX');
assert.ok(/if \(needNames\) list\.push\(\{ label: 'Hiện tên thiết bị âm thanh'/.test(dj), 'nút chỉ hiện khi còn thiếu tên');
assert.ok(read('main/main.js').includes("require('./perm').install(session.defaultSession)"), 'main gắn quyền micro');
assert.ok(/media.*isLocal|isLocal.*media/s.test(read('main/perm.js')), 'perm: media chỉ cho trang cục bộ');
for (const w of ['FULL/KMIX', '**Tự động**', 'HDMI', 'deviceId', 'đúng một lần', 'dừng micro ngay', 'trang của chính app', 'khung YouTube nhúng bị từ chối', 'không ghi âm', 'IFRAME', 'STREAM']) assert.ok(sec.includes(w), 'tài liệu Loa ra/quyền: ' + w);
for (const w of ['Chỉ nghe **clip trong Preview**', '**không** phải tiếng karaoke', '**trùng loa ra**', 'tự **tắt** nghe trước']) assert.ok(sec.includes(w), 'tài liệu nghe trước: ' + w);
assert.ok(sec.includes('**GĐ15 đã xong.**'), 'mục ghi GĐ15 đã xong');
assert.ok(g.includes('**GĐ14 đã xong.**'), 'GĐ14 vẫn ghi đã xong');

// 6) mọi test GĐ15 nằm trong chuỗi kiểm tra
const pk = JSON.parse(read('package.json')).scripts;
for (const t of ['master-lock-test', 'meter-test', 'sinks-test', 'perm-test', 'gd15-doc-test']) assert.ok(pk.check.includes('scripts/' + t + '.js'), t + ' nằm trong npm run check');
for (const t of ['master-pop-ui-test', 'master-meter-ui-test', 'level-test', 'master-level-e2e-test', 'audio-sink-ui-test', 'preview-monitor-ui-test']) assert.ok(pk['check:ui'].includes('scripts/' + t + '.js'), t + ' nằm trong npm run check:ui');
for (const t of ['master-lock-test', 'meter-test', 'sinks-test', 'perm-test', 'gd15-doc-test', 'master-pop-ui-test', 'master-meter-ui-test', 'level-test', 'master-level-e2e-test', 'audio-sink-ui-test', 'preview-monitor-ui-test']) assert.ok(fs.existsSync(path.join(__dirname, t + '.js')), 'có file scripts/' + t + '.js');

// 7) mục Micro nhắc quyền micro của app
assert.ok(g.includes('Quyền micro của app chỉ dành cho trang của chính app'), 'mục Micro nhắc quyền micro');

// 8) ảnh nghiệm thu giao diện (R10): popup Master + KARAOKE vẫn như cũ
for (const f of ['gd15-master-1920x1080.png', 'gd15-master-1280x720.png', 'karaoke-1920x1080.png', 'karaoke-1280x720.png']) assert.ok(process.env.CI || fs.existsSync(path.join(__dirname, '..', 'docs', 'nghiem-thu', f)), 'có ảnh nghiệm thu ' + f);
console.log('15.9 tài liệu GĐ15 (tiến độ, mục Master/Loa ra/nghe trước khớp giao diện + hằng số + khoá cài đặt + quyền micro, test nằm trong chuỗi, ảnh nghiệm thu): đạt');
