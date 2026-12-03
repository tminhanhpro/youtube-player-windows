'use strict';
// 21L.2 — cách mở Long View: phím L, bấm vào thời gian của khung phát, mục trong menu LED ▾ (kiểm tĩnh, không cần Electron/mạng).
const fs = require('fs'), path = require('path'), assert = require('assert');
const read = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
const html = read('renderer/dashboard.html'), js = read('renderer/dashboard.js');

// 1) phím L: một chỗ duy nhất, đặt sau các chốt chặn (đang gõ ô nhập, đang có hộp thoại), không bắt khi kèm Ctrl/Alt/Meta/Shift, bỏ qua lặp phím
const keyLines = js.split('\n').filter(l => /e\.key === 'l' \|\| e\.key === 'L'/.test(l)); assert.equal(keyLines.length, 1, 'đúng một chỗ xử lý phím L');
const kl = keyLines[0];
for (const w of ['!inInput', '!e.ctrlKey', '!e.altKey', '!e.metaKey', '!e.shiftKey', '!e.repeat', 'toggleLongView()', 'e.preventDefault()']) assert.ok(kl.includes(w), 'phím L có: ' + w);
const at = js.indexOf(kl), kd = js.lastIndexOf("document.addEventListener('keydown', e => {", at);
assert.ok(kd >= 0 && js.slice(kd, at).includes('if (dialogs > 0) return;'), 'phím L nằm sau chốt "đang có hộp thoại"');
assert.ok(js.slice(kd, at).includes("t instanceof HTMLTextAreaElement)) return;"), 'phím L nằm sau chốt "đang gõ vào ô nhập"');
assert.ok(!/m-full|m-kmix|m-karaoke|uiMode/.test(kl), 'phím L dùng được ở cả 3 chế độ (không phải chức năng LED)');
// không đụng phím nào đã dùng: không còn chỗ nào khác bắt 'l'/'L' làm việc khác
assert.equal((js.match(/e\.key === 'l'|e\.key === 'L'|e\.key\.toLowerCase\(\) === 'l'/g) || []).length, 2, "chỉ phím L này bắt 'l'/'L' (2 so sánh trong cùng một dòng)");

// 2) bấm vào thời gian ở khung phát (#tl, #tr), có title tiếng Việt, không phải thanh tua (#bar vẫn là chỗ tua)
for (const id of ['tl', 'tr']) assert.ok(new RegExp('<span id="' + id + '" class="lvlink" role="button" title="Xem Long View \\(L\\)">').test(html), '#' + id + ' bấm được, có title');
assert.ok(/for \(const id of \['tl', 'tr'\]\) \$\(id\)\.onclick = \(\) => openLongView\(\)/.test(js), 'bấm #tl/#tr mở Long View');
assert.ok(/\$\('bar'\)\.onclick = e => \{[\s\S]{0,160}seekTo/.test(js), 'thanh tua #bar vẫn tua như cũ');
assert.ok(html.indexOf('id="tl"') < html.indexOf('id="bar"') && html.indexOf('id="bar"') < html.indexOf('id="tr"') && !/id="bar"[^>]*>[^<]*<i id="barFill"><\/i><\/div><span id="tl"/.test(html), '#tl/#tr nằm ngoài thanh tua');

// 3) mục trong menu LED ▾ (menu chỉ có ở Bàn LED của FULL), đóng menu rồi mở
const m0 = html.indexOf('id="ledSysMenu"'), m1 = html.indexOf('</div>', html.indexOf('id="ledSysOff"', m0));
const menu = html.slice(m0, m1); assert.ok(menu.includes('id="ledSysLong"'), 'mục Long View nằm trong menu LED ▾');
assert.ok(/id="ledSysLong" class="mitem nav" role="menuitem" title="[^"]*phím L/.test(html), 'mục có class mitem nav, role, title tiếng Việt');
assert.ok(/\$\('ledSysLong'\)\.onclick = \(\) => \{ closeLedMenu\(\); openLongView\(\); \}/.test(js), 'bấm mục thì đóng menu rồi mở Long View');
assert.ok(menu.indexOf('id="ledSysLong"') < menu.indexOf('id="ledSysBlack"'), 'mục đặt trước Blackout/Màn chờ/Tắt LED');
// ngăn Bàn LED chỉ hiện ở FULL (CSS theo class body, R6): menu LED ▾ nằm trong ngăn đó
const css = read('renderer/dashboard.src.css'); assert.ok(/m-full/.test(css), 'có CSS theo class m-full cho ngăn Bàn LED');

// 4) Escape đóng + không lệnh lên main (như 21L.1), không thêm nút ở thanh trên
const topS = html.indexOf('<header class="top">'), topE = html.indexOf('</header>', topS), top = html.slice(topS, topE);
assert.ok(!/ledSysLong/.test(top) || top.indexOf('id="ledSysLong"') > top.indexOf('id="ledSysMenu"'), 'mục Long View chỉ nằm trong menu, không phải nút riêng');
assert.ok(js.includes("if (e.key === 'Escape' && !$('lvPop').hidden)"), 'Escape đóng Long View');
console.log('21L.2 mở Long View: phím L (cả 3 chế độ, sau chốt hộp thoại/ô nhập, không Ctrl/Alt/Shift, bỏ lặp), bấm vào thời gian (không lẫn thanh tua), mục menu LED ▾: đạt');
