'use strict';
// UX.2c — bảng «đoạn → lệnh gợi ý» (thuần): lọc theo lệnh có thật/chạy được ở chế độ hiện tại, lệnh không tồn tại bị bỏ qua, bỏ trùng, trần số nút;
// mọi gợi ý mẫu là lệnh CÓ trong sổ lệnh, không nguy hiểm/không cần xác nhận (chỉ gợi ý, không tự bấm gì), khớp ví dụ trong plan (Phát biểu, Cắt bánh).
const assert = require('assert'), fs = require('fs'), path = require('path');
const S = require('../renderer/sections'), C = require('../renderer/commands');
const read = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
const D = S.defaults();

// 1) lọc theo `available` (mảng hoặc Set); thứ tự theo cấu hình; mã không có/không chạy được bị bỏ qua
assert.deepEqual(S.hintsFor(D, 'phat-bieu', ['mc', 'banner', 'standby']), ['mc', 'banner', 'standby'], 'Phát biểu: MC nhỏ nhạc, Chữ chào mừng, Màn chờ');
assert.deepEqual(S.hintsFor(D, 'cat-banh', new Set(['led-replay', 'cheer', 'ftb'])), ['led-replay', 'cheer', 'ftb'], 'Cắt bánh: Replay, Cổ vũ, FTB');
assert.deepEqual(S.hintsFor(D, 'cat-banh', ['cheer']), ['cheer'], 'lệnh không có ở chế độ này (vd FTB chỉ FULL) bị bỏ qua');
assert.deepEqual(S.hintsFor(D, 'cat-banh', []), []); assert.deepEqual(S.hintsFor(D, 'cat-banh', undefined), []); assert.deepEqual(S.hintsFor(D, 'cat-banh', 'ftb'), [], 'available không phải mảng/Set = rỗng');
assert.deepEqual(S.hintsFor(D, 'khong-co', ['mc']), []); assert.deepEqual(S.hintsFor(null, 'cat-banh', ['mc']), []); assert.deepEqual(S.hintsFor(undefined, undefined, undefined), []);
const cfg = S.setHints(D, 'phat-bieu', ['zzz', 'mc', 'mc', 'standby']);
assert.deepEqual(S.hintsFor(cfg, 'phat-bieu', ['mc', 'standby']), ['mc', 'standby'], 'lệnh không tồn tại (zzz) bị bỏ qua, không lỗi');
assert.ok(S.hintsFor(S.setHints(D, 'phat-bieu', Array.from({ length: 12 }, (_, i) => 'c' + i)), 'phat-bieu', Array.from({ length: 12 }, (_, i) => 'c' + i)).length <= S.MAX_HINTS, 'trần số nút');

// 2) gợi ý mẫu: lệnh CÓ trong sổ lệnh, không nguy hiểm, không cần xác nhận, chạy được ở FULL hoặc SMIX
const reg = C.create(); for (const d of C.DEFAULTS) reg.register(Object.assign({}, d, { run() {} }));
for (const s of D.sections) {
  assert.ok(s.hints.length >= 1 && s.hints.length <= S.MAX_HINTS, s.id + ': 1–' + S.MAX_HINTS + ' gợi ý');
  for (const h of s.hints) {
    const c = reg.get(h); assert.ok(c, s.id + ': gợi ý ' + h + ' phải có trong sổ lệnh');
    assert.ok(!c.danger && !c.confirm, h + ': không gợi ý lệnh nguy hiểm/cần xác nhận');
    assert.ok(c.modes.includes('FULL') || c.modes.includes('SMIX'), h + ': chạy được ở FULL/SMIX');
    assert.ok(S.HINT_LABELS[h], h + ': có nhãn ngắn');
  }
}
for (const [id, cmd] of Object.entries(S.HINT_LABELS)) { const c = reg.get(id); assert.ok(c && !c.danger && !c.confirm, 'lựa chọn ở Cài đặt ' + id + ' phải là lệnh thường có thật'); assert.equal(typeof cmd, 'string'); }
assert.equal(S.labelOf('cheer', 'HIỆU ỨNG (cổ vũ)'), 'Cổ vũ'); assert.equal(S.labelOf('khong-co', 'Nhãn dự phòng'), 'Nhãn dự phòng'); assert.equal(S.labelOf('abc'), 'abc');
// Blackout/Màn chờ: lệnh khẩn cấp có thể gợi ý (không bị confirm)
assert.ok(reg.get('blackout') && !reg.get('blackout').confirm && D.sections.some(s => s.hints.includes('blackout')));

// 3) chỉ gợi ý — mã nguồn không có đường tự bấm: bộ chọn đoạn / gợi ý chỉ chạy lệnh trong onclick của nút
const dash = read('renderer/dashboard.js'), i = dash.indexOf('function drawHints()'), blk = dash.slice(i, dash.indexOf("bridge.on('decks-list'", i));
assert.ok(i > 0 && /b\.onclick = \(\) => \{[^}]*reg\.run\(/.test(blk), 'reg.run chỉ nằm trong onclick của nút gợi ý');
assert.equal((blk.match(/reg\.run\(/g) || []).length, 1, 'đúng một chỗ chạy lệnh'); assert.ok(!/setTimeout|setInterval|\.click\(\)/.test(blk), 'không tự bấm / hẹn giờ');
assert.ok(/!c\.danger && !c\.confirm/.test(blk), 'lọc bỏ lệnh nguy hiểm/cần xác nhận lúc hiện');
// 4) KARAOKE giữ nguyên (R15): thanh gợi ý và ô chọn đoạn nằm trong khối .led-only; không có phím tắt mới
const html = read('renderer/dashboard.html');
assert.ok(/<section id="goHintBar" class="gohints led-only" hidden/.test(html), 'thanh gợi ý: led-only, mặc định ẩn'); assert.ok(/id="goSec"/.test(html) && html.indexOf('id="goSec"') > html.indexOf('id="goBar"') && html.indexOf('id="goSec"') < html.indexOf('id="goHintBar"'), 'goSec nằm trong hàng GO (led-only)');
assert.ok(!/hotkey: 'Ctrl\+Shift/.test(read('renderer/commands.js').split("'go-hints-off'")[1].split('\n')[0]), 'lệnh tắt gợi ý không gán phím tắt');
console.log('sections-hint-test: OK');
