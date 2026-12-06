'use strict';
// UX.8 — tìm lệnh nhanh (renderer/palette.js, thuần): bỏ dấu, khớp không dấu / viết tắt / nhiều từ, xếp hạng, danh sách rỗng, lệnh ngữ cảnh bị ẩn,
// mọi lệnh trong sổ tìm lại được bằng chính nhãn của nó, và phần nối vào dashboard (phím, KARAOKE, không thêm id mới vào HTML).
const assert = require('assert'), fs = require('fs'), path = require('path');
const P = require('../renderer/palette.js'), C = require('../renderer/commands.js');
const read = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');

// 1) fold
assert.equal(P.fold('Tải Sẵn Về Máy'), 'tai san ve may'); assert.equal(P.fold('Đèn  ĐỎ'), 'den do'); assert.equal(P.fold('💍 Mẫu (đặt mẫu cưới)'), 'mau dat mau cuoi');
assert.equal(P.fold(null), ''); assert.equal(P.fold(undefined), ''); assert.equal(P.fold(42), '42'); assert.equal(P.fold('  '), '');

// 2) dữ liệu thật: sổ lệnh của app
const reg = C.create(); for (const d of C.DEFAULTS) assert.ok(reg.register(Object.assign({}, d, { run() {} })), 'đăng ký ' + d.id);
const all = reg.list(), ids = (q, o) => P.search(all, q, o).map(r => r.cmd.id);

assert.equal(ids('black')[0], 'blackout', '«black» → Blackout đứng đầu');
assert.equal(ids('blackout')[0], 'blackout');
assert.equal(ids('replay')[0], 'led-replay', '«replay» → Phát lại màn LED đứng đầu'); assert.ok(ids('replay').includes('song-replay'), '… và bài phát lại cũng có trong danh sách');
assert.equal(ids('tai san')[0], 'download', '«tai san» (không dấu) → Tải Sẵn Về Máy');
assert.deepEqual(ids('tải sẵn'), ids('tai san'), 'có dấu và không dấu ra cùng kết quả'); assert.deepEqual(ids('TAI SAN'), ids('tai san'), 'hoa/thường như nhau');
for (const q of ['mau cuoi', 'cuoi mau']) { const top = ids(q).slice(0, 5); for (const id of ['tpl-edit', 'tpl-event', 'tpl-add']) assert.ok(top.includes(id), '«' + q + '» → ' + id + ' nằm trong 5 đầu'); }
assert.equal(ids('kich ban')[0], 'deck'); assert.deepEqual(ids('chuan bi').slice(0, 2).sort(), ['prep', 'show-mode'], '«chuan bi» → ngăn Chuẩn bị + công tắc CHUẨN BỊ/ĐANG DIỄN'); assert.ok(ids('kiem tra truoc').slice(0, 3).includes('prep-check'));
assert.ok(ids('kttk').includes('prep-check'), 'viết tắt chữ đầu mỗi từ («Kiểm Tra Trước Khi…» → kttk)');
assert.ok(ids('blkout').includes('blackout'), 'gõ thiếu chữ vẫn thấy (≥ 3 ký tự)'); assert.deepEqual(ids('bk'), [], 'ngắn quá thì không đoán bừa');
assert.equal(ids('ftb')[0], 'ftb'); assert.equal(ids('ghi hinh')[0], 'record'); assert.equal(ids('truc tiep')[0], 'live'); assert.equal(ids('mac dinh')[0], 'reset-defaults');
assert.equal(ids('tat led')[0], 'led-close', 'lệnh nguy hiểm vẫn tìm thấy (hỏi lại khi chạy — UI test)'); assert.equal(ids('vol+')[0], 'vol+'); assert.equal(ids('vol-')[0], 'vol-');
assert.equal(ids('go')[0], 'go', '«go» → GO đứng đầu (khớp đúng id)');

// 3) không khớp / đầu vào xấu / giới hạn
assert.deepEqual(ids('zzzqqq'), []); assert.deepEqual(P.search(null, 'x'), []); assert.deepEqual(P.search([null, 5, {}], 'x'), []); assert.doesNotThrow(() => P.search(all, 12345)); assert.doesNotThrow(() => P.search(all, { a: 1 }));
assert.equal(P.search(all, 'a', { limit: 3 }).length, 3); assert.equal(P.search(all, '', { limit: 0 }).length, 12, 'limit lạ → mặc định 12'); assert.equal(P.search(all, '', { limit: 'x' }).length, 12); assert.ok(P.search(all, '', { limit: 500 }).length > 12);
const ex = ids('black', { exclude: new Set(['blackout']) }); assert.ok(!ex.includes('blackout'), 'exclude hoạt động');

// 4) lệnh ngữ cảnh bị ẩn
for (const id of ['clip-del', 'clip-loop', 'clip-rename', 'search-go', 'search-clear', 'search-more', 'chip-clear', 'tbar-slot', 'fade-opts']) { assert.ok(P.hidden(id), id + ' bị ẩn'); assert.ok(!ids(reg.get(id).label, { limit: 99 }).includes(id), id + ' không xuất hiện'); }
assert.equal(P.hidden('blackout'), false);

// 5) danh sách rỗng (chưa gõ): gần đây trước, rồi lệnh Tầng 2/3; không có lệnh ẩn; không trùng
const e0 = P.search(all, ''), e1 = P.search(all, '   ', { recent: ['blackout', 'nope', 'go', 'blackout'] });
assert.ok(e0.length === 12 && e0.every(r => r.cmd.tier >= 2), 'rỗng: chỉ việc nằm sâu (Tầng 2/3)'); assert.ok(e0.every(r => !P.hidden(r.cmd.id)));
assert.deepEqual(e1.slice(0, 2).map(r => r.cmd.id), ['blackout', 'go'], 'gần đây lên đầu, bỏ id lạ, bỏ trùng'); assert.equal(new Set(e1.map(r => r.cmd.id)).size, e1.length);
assert.deepEqual(P.search([], ''), []); assert.ok(e0[0].score > e0[1].score, 'điểm giảm dần');

// 6) mỗi lệnh trong sổ (trừ lệnh ẩn) tìm lại được bằng nhãn của chính nó, nằm trong 8 đầu
for (const c of all) { if (P.hidden(c.id)) continue; const top = P.search(all, c.label, { limit: 8 }).map(r => r.cmd.id); assert.ok(top.includes(c.id), 'nhãn «' + c.label + '» phải tìm ra ' + c.id + ' (có: ' + top.join(',') + ')'); }

// 7) thứ tự ổn định: điểm bằng nhau thì Tầng nhỏ trước, rồi thứ tự đăng ký
const mk = (id, tier) => ({ id, label: 'Lệnh chung', tier, group: 'G', modes: ['FULL'] }), tie = P.search([mk('c', 3), mk('a', 1), mk('b', 1)], 'lenh chung').map(r => r.cmd.id);
assert.deepEqual(tie, ['a', 'b', 'c']);

// 8) nối vào giao diện (đọc mã)
const html = read('renderer/dashboard.html'), js = read('renderer/dashboard.js'), src = read('renderer/dashboard.src.css'), rem = read('renderer/dashboard.css');
assert.ok(html.indexOf('<script src="palette.js"></script>') > html.indexOf('<script src="commands.js">') && html.indexOf('<script src="palette.js"></script>') < html.indexOf('<script src="dashboard.js">'), 'palette.js nạp sau commands.js, trước dashboard.js');
assert.ok(!/id="cpal|class="cpal/.test(html), 'KARAOKE (R15): hộp tìm lệnh dựng lúc mở, không có sẵn trong HTML');
assert.ok(/ytpPalette\.create\(/.test(js) && /ctrlKey[^\n]*shiftKey[^\n]*['"]p['"]|shiftKey[^\n]*ctrlKey[^\n]*['"]p['"]/i.test(js), 'dashboard.js bắt Ctrl+Shift+P');
assert.ok(!/ctrlKey[^\n]*['"]k['"]\s*\)\s*\{[^\n]*palette/i.test(js), 'không dùng Ctrl+K');
assert.ok(/getMode: \(\) => window\.ytpCommands\.curMode\(document\)/.test(js), 'chế độ lấy từ curMode (KARAOKE bị chặn trong palette.open)');
assert.ok(/run: \(id, ctx\) => window\.ytpCmds\.run\(id, ctx\)/.test(js), 'chạy qua sổ lệnh (luật ĐANG DIỄN áp dụng)');
assert.ok(src.includes('.cpal-ov') && rem.includes('.cpal-ov'), 'CSS ở .src.css và đã chạy px2rem (R7)');
const pk = JSON.parse(read('package.json')); assert.ok(pk.scripts.check.includes('palette-test.js') && pk.scripts.check.includes('ui-inventory-test.js'), 'palette-test nằm trong check'); assert.ok(pk.scripts['check:ui'].includes('palette-ui-test.js'), 'palette-ui-test nằm trong check:ui');
console.log('palette-test OK (' + all.length + ' lệnh)');
