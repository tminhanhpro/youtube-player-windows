'use strict';
// UX.4b (logic thuần) — công tắc TỰ CHẠY ▶/⏸: nhãn theo trạng thái, quyết định bấm (dừng / bắt đầu danh sách / bắt đầu bộ bài / mở hộp cấu hình),
// chữ báo lỗi, dữ liệu lạ không làm hỏng (R4), nối vào HTML / sổ lệnh / bảng kiểm kê / CSS đã px2rem.
const assert = require('assert'), fs = require('fs'), path = require('path');
const S = require('../renderer/autoswitch.js');
const read = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');

// 1) nhãn: dừng = ▶ "bấm = bắt đầu"; chạy = ⏸ kèm vị trí "3/12"
let v = S.view({ running: false });
assert.equal(v.on, false); assert.equal(v.icon, '▶'); assert.equal(v.label, 'TỰ CHẠY'); assert.equal(v.sub, 'bấm = bắt đầu'); assert.ok(/Chuột phải/.test(v.title), 'tooltip nhắc chuột phải mở hộp');
v = S.view({ running: true, index: 2, total: 12 });
assert.equal(v.on, true); assert.equal(v.icon, '⏸'); assert.equal(v.sub, '3/12 · bấm = dừng'); assert.ok(/dừng/.test(v.aria));
v = S.view({ running: true, index: -1, total: 5 }); assert.equal(v.sub, '0/5 · bấm = dừng', 'chưa vào mục nào thì 0/N');
v = S.view({ running: true, index: 0, total: 4, holding: true }); assert.equal(v.sub, '1/4 · chờ MC', 'MC đang giữ M thì báo chờ');
assert.notEqual(S.view({ running: true, index: 0, total: 4 }).key, S.view({ running: true, index: 1, total: 4 }).key, 'đổi mục thì key đổi (vẽ lại)');
assert.equal(S.view({ running: true, index: 0, total: 4 }).key, S.view({ running: true, index: 0, total: 4, cycle: 3 }).key, 'cùng nhãn thì khỏi vẽ lại');
for (const bad of [undefined, null, 5, 'x', [], true, { running: 'yes' }, { running: 1 }]) { const x = S.view(bad); assert.equal(x.on, false, 'giá trị lạ -> tắt: ' + JSON.stringify(bad)); assert.equal(x.icon, '▶'); }
v = S.view({ running: true, index: NaN, total: 'abc' }); assert.equal(v.sub, '0/0 · bấm = dừng', 'số lạ -> 0');

// 2) quyết định khi bấm
assert.deepEqual(S.plan({ running: true, items: 3, deckId: 'd1' }), { act: 'stop' }, 'đang chạy -> dừng');
assert.deepEqual(S.plan({ running: false, items: 3, deckId: '' }), { act: 'start', deckId: '' }, 'có danh sách -> bắt đầu danh sách');
assert.deepEqual(S.plan({ running: false, items: 0, deckId: 'd1' }), { act: 'start', deckId: 'd1' }, 'đã chọn bộ bài -> bắt đầu bộ bài dù danh sách rỗng');
assert.deepEqual(S.plan({ running: false, items: 3, deckId: 'd1' }), { act: 'start', deckId: 'd1' }, 'bộ bài đã chọn được ưu tiên');
assert.deepEqual(S.plan({ running: false, items: 0, deckId: '' }), { act: 'config', why: 'empty' }, 'rỗng -> mở hộp cấu hình');
for (const bad of [undefined, null, 'x', 7, [], { running: 'true', items: 'x', deckId: 5 }, { items: -4 }, { items: NaN }]) assert.deepEqual(S.plan(bad), { act: 'config', why: 'empty' }, 'dữ liệu lạ -> mở hộp (không bắt đầu bậy): ' + JSON.stringify(bad));
assert.equal(S.plan({ running: 'true' }).act, 'config', 'running phải đúng là true');

// 3) chữ báo + khi nào mở hộp
for (const r of ['empty', 'nodeck', 'nocards', 'nomode', 'mc', 'running', 'idle', 'lạ', undefined]) { const t = S.failText(r); assert.ok(typeof t === 'string' && t.length > 8, 'có chữ báo cho ' + r); }
assert.ok(/KARAOKE/.test(S.failText('nomode')) && /phím M/.test(S.failText('mc')));
for (const r of ['empty', 'nodeck', 'nocards']) assert.equal(S.opensDialog(r), true, r + ' -> mở hộp');
for (const r of ['nomode', 'mc', 'running', 'idle', 'x', undefined]) assert.equal(S.opensDialog(r), false, r + ' -> chỉ báo');
assert.equal(S.startedText({ ok: true }, ''), 'Tự chạy bắt đầu'); assert.ok(/bộ bài/.test(S.startedText({ ok: true }, 'd1'))); assert.ok(/bỏ qua 2 lá/.test(S.startedText({ ok: true, ignored: 2 }, 'd1')));
assert.equal(S.startedText(null, ''), 'Tự chạy bắt đầu');

// 4) nối vào chương trình
const html = read('renderer/dashboard.html'), js = read('renderer/dashboard.js'), src = read('renderer/dashboard.src.css'), rem = read('renderer/dashboard.css');
assert.ok(html.includes('<script src="autoswitch.js">'), 'autoswitch.js nạp trong HTML'); assert.ok(html.indexOf('autoswitch.js') < html.indexOf('dashboard.js'), 'nạp trước dashboard.js');
const btn = html.match(/<button id="sbAuto"[^>]*>/); assert.ok(btn, 'có nút #sbAuto'); assert.ok(/full-only/.test(btn[0]), 'chỉ FULL (KARAOKE không thấy, R15)'); assert.ok(/data-cmd="autorun-toggle"/.test(btn[0]));
assert.ok(/<section id="showBar" class="showbar led-only"/.test(html) && html.indexOf('id="showBar"') < html.indexOf('id="sbAuto"') && html.indexOf('id="sbAuto"') < html.indexOf('id="sbTplMenu"'), 'nút nằm trong hàng ĐANG DIỄN (led-only)');
assert.ok(!/data-cmd="autorun"/.test(html), 'không còn nút ngoài mặt mở thẳng hộp (hộp mở bằng chuột phải / LED ▾)');
assert.ok(html.includes('id="ledSysAuto"'), 'mục LED ▾ → Tự chạy… vẫn còn');
assert.ok(/id: 'autorun-toggle'[^}]*tier: 1[^}]*modes: \['FULL'\]/.test(js), 'lệnh autorun-toggle ở Tầng 1, FULL'); assert.ok(!/id: 'autorun-toggle'[^}]*danger/.test(js), 'không phải việc nguy hiểm');
assert.ok(js.includes("bridge.call('autoRunStop')") && js.includes("'autoRunStart'") && js.includes("bridge.call('getAutoRun')"), 'dùng đúng các lệnh main có sẵn');
assert.ok(/btn\.addEventListener\('contextmenu', e => \{[^}]*openAutoRunDialog\(\)/.test(js), 'chuột phải mở hộp Tự chạy');
assert.ok(src.includes('.sbtn.sbauto.on') && rem.includes('.sbtn.sbauto.on'), 'CSS ở .src.css và đã chạy px2rem (R7)');
const inv = JSON.parse(read('docs/ux-inventory.json')).rows, row = inv.find(r => r.scope === 'dash' && r.id === 'sbAuto');
assert.ok(row && row.cmd === 'autorun-toggle' && row.tier === 1 && JSON.stringify(row.modes) === '["FULL"]', 'bảng kiểm kê có sbAuto'); assert.ok(read('docs/ux-inventory.md').includes('`sbAuto`'), 'bảng .md khớp');
const dash = read('main/main.js'); assert.ok(/autoRunStop: \(\) => autorunCtl\.stop\('stopped'\)/.test(dash), 'main dừng bằng stop(\'stopped\') như hộp Tự chạy');
console.log('autoswitch-test: OK');
