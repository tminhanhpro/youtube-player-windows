'use strict';
// GĐ21R.4 — đối chiếu mã nguồn: lệnh Phát lại chỉ đi từ bảng điều khiển -> main -> ĐÚNG cửa sổ TV; tv.html/tv.js nối đúng; điện thoại không có đường vào; không đụng Bàn LED/nhạc (R11).
const fs = require('fs'), path = require('path'), assert = require('assert');
const read = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
const main = read('main/main.js'), tvhtml = read('renderer/tv.html'), tvjs = read('renderer/tv.js'), layer = read('renderer/replaylayer.js'), cmd = read('main/replaycmd.js');

// main: hai lệnh + gửi riêng cho cửa sổ TV bằng kênh `mixer`, KHÔNG broadcast
assert.ok(/replayPlay: o => replayPlayer\.play\(o\)/.test(main) && /replayStop: \(\) => replayPlayer\.stop\(\)/.test(main), 'methods.replayPlay / replayStop');
const blk = main.slice(main.indexOf('replayPlayer = replaycmdMod.createReplayPlay'), main.indexOf('});', main.indexOf('replayPlayer = replaycmdMod.createReplayPlay')) + 3);
assert.ok(/hasTv: \(\) => !!\(tv && tv\.active\(\)\)/.test(blk) && /mode: \(\) => settings\.uiMode/.test(blk), 'chỉ khi màn LED đang mở, theo chế độ giao diện');
assert.ok(/tv\.tv/.test(blk) && /webContents\.send\('mixer', c\)/.test(blk) && !/broadcast/.test(blk), 'gửi RIÊNG cho cửa sổ TV, không broadcast (dữ liệu video lớn)');
assert.ok(/require\('\.\/replaycmd'\)/.test(main));
assert.ok(!/replay/i.test(read('main/mixer.js')), 'main/mixer.js (trạng thái Bàn LED) không biết gì về Phát lại (R11)');
// tv.html: tầng + thứ tự DOM + nạp script trước tv.js
assert.ok(/<div id="replaybox" hidden><\/div>/.test(tvhtml) && /#replaybox\{[^}]*z-index:3/.test(tvhtml), '#replaybox z3, ẩn sẵn');
assert.ok(tvhtml.indexOf('id="kmixbox"') < tvhtml.indexOf('id="replaybox"') && tvhtml.indexOf('id="replaybox"') < tvhtml.indexOf('id="ftb"'), 'sau #kmixbox, trước #ftb');
assert.ok(tvhtml.indexOf('replaylayer.js') > tvhtml.indexOf('kmixlayers.js') && tvhtml.indexOf('replaylayer.js') < tvhtml.indexOf('tv.js'), 'replaylayer.js nạp trước tv.js');
// tv.js: lệnh replay đi vào lớp riêng, các lệnh khác vẫn vào Bàn LED; màn đen/chờ/TEST che lớp
assert.ok(/createReplayLayer\(\{ box: \$\('replaybox'\) \}\)/.test(tvjs) && /c\.type === 'replay'\) replay\.handle\(c\); else led\.onMixer\(c\)/.test(tvjs), 'định tuyến lệnh replay');
assert.ok(/replay\.setScreenHidden\(c\.mode === 'BLACK' \|\| c\.mode === 'STANDBY' \|\| c\.mode === 'TEST'\)/.test(tvjs));
assert.ok(!/bridge\.send/.test(layer) && !/ytp/.test(layer), 'lớp phát lại không gửi gì lên main');
assert.ok(/object-fit', 'fill', 'important'/.test(layer), 'thắng `#vbox video{object-fit:cover!important}`');
// hằng số khớp bộ đệm (bufSec tối đa 60 / đoạn 2 giây) và trần RAM
const buf = read('renderer/replaybuf.js'); assert.ok(/256 \* 1024 \* 1024/.test(buf) && /256 \* 1024 \* 1024/.test(cmd), 'cùng trần 256 MB');
// điện thoại không có đường vào
for (const f of ['main/server.js', 'web/app.js']) assert.ok(!/replayPlay|replayStop|replaycmd|replaylayer/.test(read(f)), f + ': điện thoại không có đường vào');
// check / check:ui có đủ
const pkg = JSON.parse(read('package.json')).scripts;
for (const t of ['replaycmd-test', 'replaylayer-src-test']) assert.ok(pkg.check.includes('scripts/' + t + '.js'), t + ' trong check');
assert.ok(pkg['check:ui'].includes('scripts/replaylayer-ui-test.js'), 'replaylayer-ui-test trong check:ui');
console.log('replaylayer-src-test: ĐẠT');
