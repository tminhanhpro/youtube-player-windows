'use strict';
// GĐ17.7 (node) — menu LED trong Bàn LED: đủ 5 mục đúng thứ tự, chỉ gọi lệnh có sẵn ở main, không đụng nhạc/hàng đợi/mixer (R11), KARAOKE không thấy gì mới (R1/R2).
const assert = require('assert'), fs = require('fs'), path = require('path');
const root = path.join(__dirname, '..');
const rd = f => fs.readFileSync(path.join(root, f), 'utf8');
const html = rd('renderer/dashboard.html'), js = rd('renderer/dashboard.js'), main = rd('main/main.js'), css = rd('renderer/dashboard.src.css');

// 1) HTML: nút "LED ▾" nằm TRONG ngăn Bàn LED (full-only), menu có đúng 5 mục theo thứ tự của đặc tả
const drawer = html.slice(html.indexOf('<section id="ledDrawer"'), html.indexOf('</section>', html.indexOf('<section id="ledDrawer"')));
assert.ok(/class="leddrawer full-only"/.test(drawer), 'Bàn LED vẫn chỉ ở FULL');
assert.ok(drawer.includes('id="ledSys"') && drawer.includes('id="ledSysMenu"'), 'nút LED ▾ + menu nằm trong Bàn LED');
assert.equal((html.match(/id="ledSys"/g) || []).length, 1, 'chỉ một nút LED ▾');
const menu = drawer.slice(drawer.indexOf('id="ledSysMenu"'), drawer.indexOf('</div></span>', drawer.indexOf('id="ledSysMenu"')));
const order = ['ledSysMap', 'ledSysLib', 'ledSysTest', 'ledSysAuto', 'ledSysRec', 'ledSysReplay', 'ledSysLive', 'ledSysLong', 'ledSysBlack', 'ledSysStandby', 'ledSysOff'];
const pos = order.map(id => menu.indexOf('id="' + id + '"')); assert.ok(pos.every(p => p > 0) && pos.every((p, i) => !i || p > pos[i - 1]), '11 mục: Mở Map LED · Cài đặt (U1.1) · Test pattern · Tự chạy (21A.3) · Ghi hình (21G.4) · Phát lại (21R.3) · Phát trực tiếp (21P.4) · Long View (21L.2) · Blackout · Màn chờ · Tắt LED');
assert.equal((menu.match(/class="mitem nav"/g) || []).length, 12, 'đúng 12 mục cấp một (U10.2b: thêm Thư viện Video…; U1.1: thêm Cài đặt… + 5 mục của GĐ17.7 + Long View của 21L.2 + Tự chạy của 21A.3 + Ghi hình của 21G.4 + Phát lại của 21R.3 + Phát trực tiếp của 21P.4)');
assert.ok(/hidden>/.test(drawer.slice(drawer.indexOf('id="ledSysMenu"'), drawer.indexOf('id="ledSysMenu"') + 200)), 'menu đóng sẵn');
for (const b of drawer.match(/<button [^>]*id="ledSys\w*"[^>]*>/g)) { assert.ok(/class="[^"]*\bnav\b/.test(b), 'có class nav (R7): ' + b.slice(0, 60)); assert.ok(/title="[^"]+"/.test(b), 'có title tiếng Việt (R7)'); }
// R2: thanh trên (header.top) không thêm nút nào
const hs = html.indexOf('<header class="top">'), top = html.slice(hs, html.indexOf('</header>', hs));
assert.ok(hs > 0 && !/ledSys/.test(top), 'thanh trên không có nút mới');

// 2) JS: mọi lệnh gọi lên main của khối menu LED đều có trong methods; không đụng nhạc/mixer
const i0 = js.indexOf('// MENU LED (GĐ17.7)'), i1 = js.indexOf('\n$(\'ledSysOff\').onclick'), blk = js.slice(i0, js.indexOf('};\n', i1) + 3);
assert.ok(i0 > 0 && i1 > i0, 'có khối MENU LED');
const calls = [...blk.matchAll(/(?:ledCall|bridge\.call)\('(\w+)'/g)].map(m => m[1]);
assert.deepEqual([...new Set(calls)].sort(), ['getLedTest', 'getSettings', 'ledMapOpen', 'mlOpen', 'setLedTestCab', 'setScreen', 'setSetting', 'settingsOpen'], 'khối menu LED chỉ gọi 6 lệnh có sẵn + settingsOpen (U1.1, chỉ mở cửa sổ Cài đặt) + mlOpen (U10.2b, chỉ mở cửa sổ Thư viện)');
for (const m of new Set(calls)) assert.ok(new RegExp('\\b' + m + ':').test(main), 'main có lệnh ' + m);
assert.ok(!/mixer(Take|Cut|ToK|Ftb|Preview)|\bplayNow|skip|setVolume|queue/i.test(blk), 'menu LED không đụng nhạc/hàng đợi/mixer (R11)');
assert.ok(/\$\('scrOff'\)\.click\(\)/.test(blk) && /\$\('scrStandby'\)\.click\(\)/.test(blk), 'Blackout/Màn chờ dùng lại đúng nút ở cột trái (R5, một chỗ xử lý)');
assert.ok(/setScreen', \['TEST', p\.id\]/.test(blk) && /setScreen', \['LIVE'\]/.test(blk), 'mẫu test đi qua setScreen TEST/LIVE đã có');
assert.ok(/setSetting', \['tvOutput', 'OFF'\]/.test(blk), 'Tắt LED = tvOutput OFF (đóng cửa sổ LED)');
assert.ok(/drawLedSys\(\);\s*\/\/ GĐ17\.7/.test(js), 'drawScreen cập nhật menu LED');
// danh sách mẫu lấy từ main (một nguồn sự thật), không chép tay trong giao diện
const out = require('../main/outputs');
for (const p of out.PATTERNS) assert.ok(!js.includes("'" + p.name + "'") || p.name.length < 2, 'tên mẫu không chép tay: ' + p.name);
// đóng khi bấm ra ngoài + Escape + mũi tên dùng chung với các menu Bàn LED khác
assert.ok(/\.ledfw, \.ledgw, \.ledtbs, \.ledsw/.test(js), 'bấm ra ngoài đóng menu LED');
assert.ok(/menu === \$\('ledSysMenu'\) \? \$\('ledSys'\)/.test(js), 'Escape trả focus về nút LED ▾');
assert.ok(/closeLedMenu\(\) \{[^\n]*ledSysMenu/.test(js), 'closeLedMenu đóng cả menu LED (không mở hai menu cùng lúc)');
// CSS: sửa ở .src.css và dashboard.css đã được chạy px2rem
assert.ok(/\.ledmenu\.ledsys/.test(css) && /\.ledmenu\.ledsys/.test(rd('renderer/dashboard.css')), 'CSS ở .src.css và đã sinh dashboard.css');
// package.json: test mới nằm trong chuỗi check
const pkg = JSON.parse(rd('package.json')); assert.ok(pkg.scripts.check.includes('led-sys-test.js') && pkg.scripts['check:ui'].includes('led-sys-ui-test.js'), 'test mới nằm trong check / check:ui');
console.log('17.7 menu LED (5 mục đúng thứ tự, nằm trong Bàn LED/FULL, 6 lệnh có sẵn, Blackout/Màn chờ dùng lại nút cũ, R2/R5/R7/R11): đạt');
