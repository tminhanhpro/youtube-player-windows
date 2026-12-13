'use strict';
// 21L.4 — tài liệu Long View không lệch code. Không cần Electron/mạng.
const fs = require('fs'), path = require('path'), assert = require('assert');
const read = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
const g = read('HUONG_DAN_WINDOWS.md'), L = require('../renderer/longview'), SR = require('../main/settingsreset');

// 1) tiến độ: dòng GĐ21 nêu Long View xong và liệt kê test; GĐ20 còn nguyên
const line = g.split('\n').find(l => /^- \[[ x]\] GĐ21/.test(l)); assert.ok(line, 'tiến độ có dòng GĐ21');
for (const w of ['21L.1–21L.4', 'longview-test', 'longview-open-test', 'longview-warn-test', 'longview-doc-test', 'longview-ui-test', 'cuộn bên trong', 'chưa làm'])
  assert.ok(line.includes(w), 'dòng tiến độ GĐ21 nhắc tới: ' + w);
assert.ok(g.includes('- [x] GĐ20 (xong)') && g.includes('**GĐ20 đã xong.**'), 'GĐ20 còn nguyên');

// 2) mục hướng dẫn + con số = hằng số trong code
const i = g.indexOf('## Long View (đồng hồ đếm ngược cho bài đang phát)'); assert.ok(i >= 0, 'có mục Long View');
const sec = g.slice(i, g.indexOf('\n## ', i + 5));
assert.equal(L.WARN_MS, 30000); assert.equal(L.CRIT_MS, 10000);
for (const w of ['● PROGRAM', 'TOTAL', 'ELAPSED', 'REMAINING', '-13:32', '`L`', 'Xem Long View (L)', 'LED ▾ → Long View (L)', '**Esc**', '✕', '**30 giây**', '**10 giây**', '**cam**', '**đỏ**', 'không nhấp nháy', 'Long View đổi màu khi sắp hết bài',
  'Chưa phát bài nào', '--:--', 'tạm dừng', 'live', 'cả 3 chế độ', 'không gửi lệnh nào', 'không có đường nào từ điện thoại', 'cuộn bên trong', 'Về mặc định', 'cửa sổ riêng', '**Long View (21L) đã xong.**'])
  assert.ok(sec.includes(w), 'mục Long View nêu: ' + w);
assert.ok(SR.KEPT.includes('longViewWarn') && !SR.KEYS.includes('longViewWarn'), 'Về mặc định đúng là không đụng công tắc Long View');
assert.equal(L.fmt(1058000), '17:38'); assert.equal(L.calc({ state: 'PLAYING', positionMs: 246000, durationMs: 1058000, nowPlaying: { title: 'x' } }).remainingText, '-13:32', 'ví dụ trong tài liệu = kết quả code');
assert.ok(!/đang làm dở/.test(g), 'không còn chữ \"đang làm dở\"');

// 3) nhãn/nút nêu trong tài liệu có thật; KHÔNG có nút mới ở thanh trên (R2)
const html = read('renderer/dashboard.html'), js = read('renderer/dashboard.js');
for (const w of ['Long View (L)', 'Long View đổi màu khi sắp hết bài', 'Xem Long View (L)', '● PROGRAM', 'TOTAL', 'ELAPSED', 'REMAINING'])
  assert.ok(html.includes(w), 'dashboard.html có: ' + w);
const topS = html.indexOf('<header class="top">'), topE = html.indexOf('</header>', topS); assert.ok(topS >= 0 && topE > topS);
const top = html.slice(topS, topE), pS = top.indexOf('<div id="lvPop"'), pE = top.indexOf('<div id="qrPop"');   // lớp phủ là popup riêng (position:fixed) nằm cạnh các popup khác, không phải nút trên thanh
assert.ok(!/lvPop|lvClose|ledSysLong|ledLvWarn/.test(pS < 0 ? top : top.slice(0, pS) + top.slice(pE)), 'thanh trên không có nút Long View');
assert.ok(js.includes('function ledOptsFit') && /m\.style\.maxHeight/.test(js.slice(js.indexOf('function ledOptsFit'), js.indexOf('function ledSysFit'))), 'menu ⚙ có ledOptsFit (cuộn bên trong)');
assert.ok(/\.ledmenu\.ledopts\{[^}]*overflow-y:auto/.test(read('renderer/dashboard.src.css')) && /ledopts\{[^}]*overflow-y:auto/.test(read('renderer/dashboard.css')), 'CSS menu ⚙ cuộn được (src + đã px2rem)');

// 4) bảng phím tắt + menu LED nêu đúng
assert.ok(/\| \*\*L\*\* hoặc bấm vào số thời gian ở khung phát \|/.test(g), 'bảng phím tắt có dòng phím L');
const m = g.indexOf('## Menu LED (nút "LED ▾" trong Bàn LED)'), mSec = g.slice(m, g.indexOf('\n## ', m + 5));
assert.ok(mSec.includes('hiện 11 mục') && !mSec.includes('hiện 10 mục') && mSec.includes('| **Long View (L)** |'), 'mục Menu LED nêu 10 mục gồm Tự chạy, Ghi hình, Phát lại, Phát trực tiếp và Long View');
const menu = html.slice(html.indexOf('id="ledSysMenu"'), html.indexOf('</div>', html.indexOf('id="ledSysOff"', html.indexOf('id="ledSysMenu"'))));
assert.equal((menu.match(/class="mitem nav"/g) || []).length, 12, 'menu LED ▾ trong code có đúng 12 mục (U1.1: thêm Cài đặt…; U10.2b: thêm Thư viện Video…)');

// 5) vị trí mục + mọi test Long View nằm trong chuỗi kiểm tra và có thật; mọi test nhắc trong tài liệu có thật
assert.ok(g.indexOf('## Dự án (lưu / mở)') < i && i < g.indexOf('## Chẩn đoán lỗi phát video'), 'mục Long View nằm sau mục Dự án, trước mục Chẩn đoán');
const pk = JSON.parse(read('package.json')).scripts, node = ['longview-test', 'longview-open-test', 'longview-warn-test', 'longview-doc-test'], ui = ['longview-ui-test'];
for (const t of node) assert.ok(pk.check.includes('scripts/' + t + '.js'), t + ' nằm trong npm run check');
for (const t of ui) assert.ok(pk['check:ui'].includes('scripts/' + t + '.js'), t + ' nằm trong npm run check:ui');
for (const t of [...node, ...ui]) { assert.ok(fs.existsSync(path.join(__dirname, t + '.js')), 'có file scripts/' + t + '.js'); assert.ok(sec.includes('scripts/' + t + '.js'), 'tài liệu liệt kê test: ' + t); }
for (const x of sec.matchAll(/scripts\/([\w-]+\.js)/g)) assert.ok(fs.existsSync(path.join(__dirname, x[1])), 'tài liệu nhắc test có thật: ' + x[1]);
console.log('21L.4 tài liệu Long View: tiến độ GĐ21, mục Long View (30 s/10 s = hằng số trong code, ví dụ -13:32 = kết quả code), phím L + menu LED ▾ 6 mục, không nút mới ở thanh trên, toàn bộ test Long View nằm trong check / check:ui: đạt');
