'use strict';
// 21A.3 — Tự chạy, hộp thoại: logic thuần (renderer/autorunui.js) + đối chiếu với main (hằng số, danh sách chuyển cảnh, tên lệnh) + nối vào giao diện (kiểm tĩnh).
const fs = require('fs'), path = require('path'), assert = require('assert');
const read = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
const U = require('../renderer/autorunui'), A = require('../main/autorun'), S = require('../main/store');

// ---- khớp với main: hằng số và danh sách chuyển cảnh (Quick Play) dùng chung
assert.equal(U.MAX_ITEMS, A.MAX_ITEMS, 'MAX_ITEMS khớp main/autorun.js'); assert.equal(U.SEC_MAX, A.SEC_MAX, 'SEC_MAX khớp main/autorun.js');
assert.deepEqual(U.FX_OPTIONS.map(o => o[0]), S.QUICK_FX, 'danh sách chuyển cảnh = QUICK_FX của main (cùng thứ tự)');
assert.equal(U.FX_OPTIONS[0][1], 'Theo ô T-Bar', 'mặc định ghi \"Theo ô T-Bar\" như ảnh KLED');
for (const [id, label] of U.FX_OPTIONS) assert.ok(typeof label === 'string' && label.length > 0, 'có nhãn: ' + id);
// normSec giống main
for (const v of [0, 5, 5.55, -3, 9999, '12', '7,5', ' ', '', 'abc', NaN, null, undefined, {}, [], true]) {
  const a = U.normSec(v), b = A.normSec(typeof v === 'string' ? v.replace(',', '.') : v);
  assert.equal(a, b, 'normSec khớp main với ' + JSON.stringify(v));
}
assert.equal(U.normSec('7,5'), 7.5); assert.equal(U.normSec(-1), 0); assert.equal(U.normSec(601), 600); assert.equal(U.normSec('x'), 0);

// ---- clipsFlat: theo thứ tự lưới, bỏ ô trống và dữ liệu lạ
const grid = { tabs: [
  { name: 'Mở màn', slots: [{ id: 'kAAAAA', name: 'Intro', type: 'local', missing: false, loop: true }, null, { id: 'kBBBBB', name: 'Ảnh cưới', type: 'image' }] },
  { name: 'Tiệc', slots: [{ id: 'kCCCCC', name: 'Nền sao', type: 'fx', missing: true }, 7, { name: 'không id' }] },
  null, { name: 'Trống', slots: 'x' }
] };
const flat = U.clipsFlat(grid);
assert.deepEqual(flat.map(c => c.id), ['kAAAAA', 'kBBBBB', 'kCCCCC']); assert.deepEqual(flat.map(c => c.tab), ['Mở màn', 'Mở màn', 'Tiệc']);
assert.equal(flat[2].missing, true); assert.equal(flat[0].loop, true); assert.equal(flat[1].loop, false);
for (const bad of [null, undefined, 5, 'x', {}, { tabs: 5 }]) assert.deepEqual(U.clipsFlat(bad), [], 'dữ liệu lạ -> rỗng');

// ---- thêm / xoá / đổi chỗ / giây (không sửa mảng cũ)
let items = [];
let r = U.addOne(items, 'kAAAAA'); assert.equal(r.added, 1); assert.deepEqual(r.items, [{ clipId: 'kAAAAA', sec: 0 }]); assert.deepEqual(items, [], 'mảng cũ không bị sửa');
r = U.addOne(r.items, 'kAAAAA'); assert.equal(r.items.length, 2, 'cho thêm trùng clip');
assert.equal(U.addOne(r.items, '').added, 0); assert.equal(U.addOne(r.items, null).added, 0); assert.equal(U.addOne(null, 'kAAAAA').items.length, 1);
let full = Array.from({ length: 50 }, (_, i) => ({ clipId: 'kAAAA' + i, sec: 0 }));
assert.equal(U.addOne(full, 'kBBBBB').added, 0, 'đủ 50 thì không thêm'); assert.equal(U.addOne(full, 'kBBBBB').items.length, 50);
r = U.addAll([], flat); assert.deepEqual([r.added, r.left, r.items.map(x => x.clipId)], [3, 0, ['kAAAAA', 'kBBBBB', 'kCCCCC']]);
r = U.addAll(full.slice(0, 48), flat); assert.deepEqual([r.added, r.left, r.items.length], [2, 1, 50], 'chỉ thêm vừa đủ 50, báo số còn dư');
r = U.addAll(full, flat); assert.deepEqual([r.added, r.left, r.items.length], [0, 3, 50]);
const three = [{ clipId: 'kAAAAA', sec: 1 }, { clipId: 'kBBBBB', sec: 2 }, { clipId: 'kCCCCC', sec: 3 }];
assert.deepEqual(U.removeAt(three, 1).map(x => x.clipId), ['kAAAAA', 'kCCCCC']); assert.equal(three.length, 3); assert.equal(U.removeAt(three, 9).length, 3);
assert.deepEqual(U.moveItem(three, 0, 1).map(x => x.clipId), ['kBBBBB', 'kAAAAA', 'kCCCCC']); assert.deepEqual(U.moveItem(three, 2, -1).map(x => x.clipId), ['kAAAAA', 'kCCCCC', 'kBBBBB']);
assert.deepEqual(U.moveItem(three, 0, -1), three, 'đầu danh sách không lên được'); assert.deepEqual(U.moveItem(three, 2, 1), three, 'cuối danh sách không xuống được'); assert.deepEqual(U.moveItem(three, 7, 1), three);
assert.equal(three[0].clipId, 'kAAAAA', 'mảng cũ không bị sửa');
assert.deepEqual(U.setSec(three, 1, '45,5')[1], { clipId: 'kBBBBB', sec: 45.5 }); assert.equal(U.setSec(three, 0, 5000)[0].sec, 600); assert.equal(U.setSec(three, 0, -9)[0].sec, 0); assert.equal(three[0].sec, 1); assert.equal(U.setSec(three, 9, 5).length, 3);
assert.deepEqual(U.clearAll(), []);

// ---- rowInfo: chữ giải thích thời gian giữ khớp holdMs của main
const by = {}; for (const c of flat) by[c.id] = c;
by.kVVVVV = { id: 'kVVVVV', name: 'Video', type: 'local', missing: false, loop: false };
assert.equal(U.rowInfo({ clipId: 'kVVVVV', sec: 0 }, by).hold, 'Chạy hết video'); assert.equal(A.holdMs({ sec: 0 }, { type: 'local', loop: false }), null);
assert.equal(U.rowInfo({ clipId: 'kAAAAA', sec: 0 }, by).hold, 'Giữ 10 giây', 'video lặp vòng không bao giờ ended nên giữ 10 giây'); assert.equal(A.holdMs({ sec: 0 }, { type: 'local', loop: true }), 10000);
assert.equal(U.rowInfo({ clipId: 'kBBBBB', sec: 0 }, by).hold, 'Giữ 10 giây'); assert.equal(U.rowInfo({ clipId: 'kBBBBB', sec: 7.5 }, by).hold, 'Giữ 7,5 giây'); assert.equal(U.rowInfo({ clipId: 'kVVVVV', sec: 30 }, by).hold, 'Giữ 30 giây');
let ri = U.rowInfo({ clipId: 'kCCCCC', sec: 0 }, by); assert.deepEqual([ri.name, ri.missing, ri.gone, ri.type], ['Nền sao', true, false, 'fx']);
ri = U.rowInfo({ clipId: 'kXXXXX', sec: 0 }, by); assert.deepEqual([ri.name, ri.gone, ri.missing], ['Clip đã bị xoá', true, false]);
assert.equal(U.rowInfo(null, by).gone, true); assert.equal(U.rowInfo({ clipId: 'kAAAAA' }, null).gone, true);

// ---- statusText: nhãn trạng thái
const st = o => U.statusText(o);
assert.deepEqual(st(null), { text: 'Đang dừng', kind: 'idle' }); assert.deepEqual(st({ running: false, reason: '' }), { text: 'Đang dừng', kind: 'idle' });
assert.deepEqual(st({ running: true, index: 1, total: 5, cycle: 0 }), { text: 'Đang chạy (2/5)', kind: 'run' });
assert.equal(st({ running: true, index: 0, total: 3, cycle: 2 }).text, 'Đang chạy (1/3) · vòng 3');
assert.equal(st({ running: true, index: 0, total: 3, waitingEnded: true }).kind, 'wait'); assert.ok(/chờ video chạy hết/.test(st({ running: true, index: 0, total: 3, waitingEnded: true }).text));
assert.equal(st({ running: true, index: 0, total: 3, holding: true }).kind, 'hold'); assert.ok(/MC/.test(st({ running: true, index: 0, total: 3, holding: true }).text), 'khoá MC có giải thích');
assert.equal(st({ running: true, index: 0, total: 3, holding: true, waitingEnded: true }).kind, 'hold', 'đang chờ MC ưu tiên hơn chờ video');
assert.deepEqual([st({ reason: 'done' }).kind, st({ reason: 'nothing' }).kind, st({ reason: 'karaoke' }).kind, st({ reason: 'nomode' }).kind, st({ reason: 'stopped' }).kind], ['info', 'bad', 'info', 'info', 'idle']);
assert.ok(/karaoke mới/.test(st({ reason: 'karaoke' }).text)); assert.ok(/KARAOKE/.test(st({ reason: 'nomode' }).text)); assert.ok(/chạy hết danh sách/.test(st({ reason: 'done' }).text));
assert.equal(st({ running: true, reason: 'done', index: 0, total: 1 }).kind, 'run', 'đang chạy thì bỏ qua lý do cũ');
// mọi lý do main có thể trả đều có chữ (đối chiếu với autorun/autorunctl)
for (const why of ['done', 'nothing', 'karaoke', 'nomode', 'stopped']) assert.notEqual(st({ reason: why }).text, 'Đang dừng', 'có chữ riêng cho lý do ' + why);
for (const why of ['empty', 'nomode', 'mc', 'running', 'idle']) assert.notEqual(U.startFailText(why), 'Không bắt đầu được', 'có chữ riêng cho lỗi ' + why);
assert.equal(U.startFailText('lạ'), 'Không bắt đầu được'); assert.equal(U.startFailText(undefined), 'Không bắt đầu được');
assert.equal(U.skipText('Intro', 'missing'), 'Tự chạy bỏ qua "Intro": file bị mất'); assert.equal(U.skipText('Intro', 'take'), 'Tự chạy bỏ qua "Intro": không đưa lên LED được'); assert.equal(U.skipText('', 'missing'), 'Tự chạy bỏ qua "clip không còn": file bị mất');
// các lý do mà autorunctl thực sự dùng đều đã được xử lý
const ctl = read('main/autorunctl.js'); for (const why of ['nomode', 'mc', 'running', 'idle', 'empty', 'karaoke']) assert.ok(ctl.includes("'" + why + "'") || read('main/autorun.js').includes("'" + why + "'"), 'main có lý do ' + why);

// ---- nối vào giao diện (kiểm tĩnh)
const html = read('renderer/dashboard.html'), js = read('renderer/dashboard.js'), main = read('main/main.js'), css = read('renderer/dashboard.src.css');
assert.ok(html.indexOf('autorunui.js') > 0 && html.indexOf('autorunui.js') < html.indexOf('dashboard.js'), 'autorunui.js nạp trước dashboard.js');
const menu = html.slice(html.indexOf('id="ledSysMenu"'), html.indexOf('id="ledOpts"'));
assert.ok(menu.includes('id="ledSysAuto"') && menu.includes('id="ledSysAutoSub"'), 'mục Tự chạy… nằm trong menu LED ▾ (R3: không thêm nút lên thanh trên)');
assert.ok(!/id="(autoRunBtn|arBtn|ledAuto)"/.test(html), 'không thêm nút Tự chạy lên thanh trên');
for (const m of ['getAutoRun', 'setAutoRun', 'autoRunStart', 'autoRunStop', 'autoRunNext']) { assert.ok(main.includes('  ' + m + ':'), 'main có lệnh ' + m); assert.ok(js.includes("'" + m + "'"), 'giao diện gọi ' + m); }
for (const ch of ['autorun', 'autorun-skip']) assert.ok(js.includes("bridge.on('" + ch + "'"), 'giao diện nghe kênh ' + ch);
assert.ok(js.includes('function openAutoRunDialog') && js.includes("$('ledSysAuto').onclick"), 'có hộp thoại + mở từ menu');
assert.ok(/clipsNew[\s\S]{0,400}arDlg\.setClips\(\)/.test(js), 'đổi lưới clip thì hộp đang mở vẽ lại');
for (const cls of ['.ardlg', '.arlist', '.arrow', '.arsec', '.arempty', '.arstate']) assert.ok(css.includes(cls), 'CSS có ' + cls);
assert.ok(!/localStorage|sessionStorage/.test(read('renderer/autorunui.js')), 'không đụng bộ nhớ trình duyệt');
// hộp không gọi lệnh nào ngoài 5 lệnh Tự chạy + `decksList` chỉ ĐỌC danh sách bộ bài cho ô \"Chạy theo\" (21A.4) (R11: không đụng nhạc / hàng đợi)
const blk = js.slice(js.indexOf('function openAutoRunDialog'), js.indexOf("$('ledSysAuto').onclick"));
const used = [...blk.matchAll(/bridge\.call\('(\w+)'/g)].map(m => m[1]); assert.deepEqual([...new Set(used)].sort(), ['autoRunNext', 'autoRunStart', 'autoRunStop', 'decksList', 'getAutoRun', 'setAutoRun'], 'chỉ 5 lệnh Tự chạy + decksList (chỉ đọc): ' + used);
console.log('21A.3 Tự chạy — hộp thoại (logic thuần + khớp main + nối giao diện): đạt');
