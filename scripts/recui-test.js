'use strict';
// GĐ21G.4 — renderer/recui.js (logic thuần của hộp thoại Ghi hình) + đối chiếu hằng số với main/recconf.js.
const assert = require('assert'), fs = require('fs'), path = require('path');
const U = require('../renderer/recui'), C = require('../main/recconf');

assert.equal(U.MBPS_MIN, C.MBPS_MIN); assert.equal(U.MBPS_MAX, C.MBPS_MAX); assert.equal(U.CUT_MAX, C.CUT_MAX);
// thời gian / dung lượng
assert.equal(U.fmtDuration(0), '0:00'); assert.equal(U.fmtDuration(65000), '1:05'); assert.equal(U.fmtDuration(3599999), '59:59'); assert.equal(U.fmtDuration(3600000), '1:00:00'); assert.equal(U.fmtDuration(7325000), '2:02:05');
for (const bad of [-5, NaN, null, undefined, 'x']) assert.equal(U.fmtDuration(bad), '0:00');
assert.equal(U.fmtBytes(0), '0 KB'); assert.equal(U.fmtBytes(512 * 1024), '512 KB'); assert.equal(U.fmtBytes(12.34 * 1048576), '12,3 MB'); assert.equal(U.fmtBytes(1.5 * 1073741824), '1,50 GB'); assert.equal(U.fmtBytes(-1), '0 KB'); assert.equal(U.fmtBytes('x'), '0 KB');
// ước tính: 8 Mbps ≈ 3,6 GB/giờ
assert.ok(Math.abs(U.perHourBytes(8) / 1073741824 - 3.4) < 0.1);
assert.equal(U.sizeHint(8, 30), '≈ 3,41 GB mỗi giờ · cắt mỗi 30 phút ≈ 1,70 GB một file');
assert.ok(/không tự cắt: cả buổi là MỘT file/.test(U.sizeHint(8, 0))); assert.ok(U.sizeHint(999, 9999).includes('cắt mỗi 240 phút')); assert.ok(U.sizeHint('x', 'y').startsWith('≈ '), 'số lạ về mặc định');
assert.equal(U.normNum('12,6', 1, 50, 8), 13); assert.equal(U.normNum('', 1, 50, 8), 8); assert.equal(U.normNum(true, 1, 50, 8), 8); assert.equal(U.normNum(0, 0, 240, 5), 0); assert.equal(U.normNum(-9, 0, 240, 5), 0); assert.equal(U.normNum(999, 1, 50, 8), 50); assert.equal(U.normNum([], 1, 50, 8), 8);
// nhãn trạng thái
assert.deepEqual(U.stateText({ running: false }, false), { text: 'Đang dừng', kind: 'idle' }); assert.deepEqual(U.stateText(null, false), { text: 'Đang dừng', kind: 'idle' }); assert.equal(U.stateText({ running: false }, true).kind, 'wait');
assert.deepEqual(U.stateText({ running: true, ms: 75000, total: 5 * 1048576, bytes: 5 * 1048576, segs: 1 }, false), { text: '● Đang ghi 1:15 · 5,0 MB', kind: 'run' });
assert.equal(U.stateText({ running: true, ms: 3661000, total: 2 * 1073741824, bytes: 1, segs: 3 }, false).text, '● Đang ghi 1:01:01 · 2,00 GB · file 3', 'tổng mọi file + số file khi đã cắt');
assert.equal(U.menuSub({ running: false }), 'Ghi màn LED kèm tiếng đang ra loa thành file video.'); assert.ok(/^● Đang ghi 0:05/.test(U.menuSub({ running: true, ms: 5000, total: 1048576 })));
// cảnh báo: cửa sổ lớn hơn canvas, tiếng hệ thống, không có loopback
{ const w = U.warnings({}); assert.equal(w.length, 2); assert.ok(/lớn hơn canvas/.test(w[0]) && /phần đen/.test(w[0])); assert.ok(/tiếng hệ thống Windows/.test(w[1]));
  const n = U.warnings({ noAudio: true }); assert.equal(n.length, 3); assert.ok(/KHÔNG có tiếng/.test(n[2]) && /loopback/.test(n[2])); assert.equal(U.warnings().length, 2); }
// thông báo kết thúc
{ const P = [{ file: 'a', bytes: 1048576 }, { file: 'b', bytes: 2097152 }], base = { ms: 90000, bytes: 2097152, total: 3145728, parts: P };
  let t = U.stopText(Object.assign({ why: 'user' }, base), 'D:\\Quay'); assert.deepEqual(t, { text: 'Đã lưu 2 file (3,0 MB, 1:30) trong D:\\Quay', kind: 'ok' });
  t = U.stopText({ why: 'user', ms: 9000, bytes: 1048576, total: 1048576, parts: [P[0]] }); assert.equal(t.text, 'Đã lưu 1 file (1,0 MB, 0:09)');
  t = U.stopText({ why: 'user', ms: 100, bytes: 0, total: 0, parts: [] }); assert.equal(t.kind, 'bad'); assert.ok(/quá ngắn/.test(t.text));
  for (const [why, re] of [['lost', /Màn LED đã đóng/], ['write', /đầy ổ đĩa/], ['recorder', /Bộ ghi hình gặp lỗi/], ['cut', /tự cắt file/], ['lạ', /đã dừng/]]) { t = U.stopText(Object.assign({ why }, base)); assert.equal(t.kind, 'bad', why); assert.ok(re.test(t.text), why + ': ' + t.text); assert.ok(/Đã lưu 2 file/.test(t.text), 'báo cả phần đã giữ: ' + why); }
  t = U.stopText(Object.assign({ why: 'mode' }, base)); assert.equal(t.kind, 'ok'); assert.ok(/chuyển sang KARAOKE/.test(t.text));
  assert.ok(U.stopText(null).text.length > 5); assert.equal(U.cutText({ index: 3, bytes: 5242880 }), 'Đã cắt file 2 (5,0 MB), đang ghi file 3'); assert.ok(U.cutText(null).length > 5); }
// nối dây: menu LED ▾ (không nút mới ở thanh trên), hộp thoại, tự dừng khi rời FULL, không đụng nhạc
{ const html = fs.readFileSync(path.join(__dirname, '..', 'renderer', 'dashboard.html'), 'utf8'), js = fs.readFileSync(path.join(__dirname, '..', 'renderer', 'dashboard.js'), 'utf8');
  const menu = html.slice(html.indexOf('id="ledSysMenu"'), html.indexOf('id="ledGear"'));
  assert.ok(menu.includes('id="ledSysRec"') && menu.includes('<b>Ghi hình…</b>') && menu.includes('id="ledSysRecSub"'), 'mục Ghi hình… nằm trong menu LED ▾');
  assert.ok(html.indexOf('recui.js') > html.indexOf('recorder.js') && html.indexOf('recui.js') < html.indexOf('dashboard.js'), 'recui.js nạp trước dashboard.js');
  assert.equal((html.match(/ledSysRec"/g) || []).length, 1); assert.ok(!/id="b-rec|id="recBtn|Ghi hình<\/em>/.test(html), 'không thêm nút Ghi hình lên thanh trên (R2)');
  assert.ok(js.includes('function openRecDialog') && js.includes("$('ledSysRec').onclick") && js.includes('recOnMode(UI_MODES.includes(m)'), 'có hộp thoại + hook chế độ');
  const blk = js.slice(js.indexOf('function openRecDialog'), js.indexOf("$('ledSysRec').onclick"));
  for (const m of ['getRec', 'setRec', 'recPickDir', 'recResetDir', 'recOpenFolder']) assert.ok(blk.includes("'" + m + "'"), 'hộp gọi ' + m);
  for (const bad of ['mixerCut', 'mixerTake', 'pause', 'resume', 'skip', 'changeVolume', 'enqueue']) assert.ok(!blk.includes("'" + bad + "'"), 'hộp Ghi hình không đụng nhạc/hàng đợi: ' + bad);
  assert.ok(/recOnMode\(m\) \{ if \(m === 'KARAOKE'/.test(js), 'sang KARAOKE thì tự dừng');
  const css = fs.readFileSync(path.join(__dirname, '..', 'renderer', 'dashboard.css'), 'utf8'); assert.ok(css.includes('.rcdlg') && css.includes('.rcnum'), 'dashboard.css có kiểu hộp Ghi hình (đã chạy px2rem)'); }
console.log('recui-test: ĐẠT');
