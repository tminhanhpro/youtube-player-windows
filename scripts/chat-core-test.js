'use strict';
// U19.2a — lõi Chat: cắt độ dài (theo ký tự Unicode), lọc ký tự điều khiển/ẩn, giới hạn tốc độ, đếm chưa đọc, vòng đệm, xoá.
const assert = require('assert');
const C = require('../main/chatcore');
// ---- clean
assert.equal(C.clean('  xin   chào \n\t bạn  '), 'xin chào bạn');
assert.equal(C.clean('a\u0000b\u0007c\u001bd\u007fe\u0085f'), 'abcdef', 'bỏ ký tự điều khiển');
assert.equal(C.clean('a\u200Bb\u202Ec\u2066d\uFEFFe\u200Ef\u200Fg\u2069h'), 'abcdefgh', 'bỏ zero-width và ký tự đảo chiều văn bản');
assert.equal(C.clean('dòng1\r\ndòng2\u2028dòng3'), 'dòng1 dòng2 dòng3', 'xuống dòng thành dấu cách');
for (const bad of [null, undefined, 5, {}, [], true]) assert.equal(C.clean(bad), '', 'kiểu lạ → rỗng, không ném lỗi');
assert.equal(C.clean('x'.repeat(2000)).length, 500, 'cắt đúng 500 ký tự');
const emo = '😀'.repeat(600); assert.equal(Array.from(C.clean(emo)).length, 500, 'cắt theo ký tự Unicode, không chẻ đôi emoji'); assert.ok(!/[\uD800-\uDBFF](?![\uDC00-\uDFFF])/.test(C.clean(emo)), 'không còn nửa emoji');
assert.equal(C.clean('<img src=x onerror=alert(1)>'), '<img src=x onerror=alert(1)>', 'giữ nguyên chữ (nơi hiển thị dùng textContent)');
// ---- cleanName
assert.equal(C.cleanName('iPhone của Nam'), 'iPhone của Nam'); assert.equal(C.cleanName(''), 'Điện thoại'); assert.equal(C.cleanName(null), 'Điện thoại'); assert.equal(Array.from(C.cleanName('n'.repeat(100))).length, 24);
// ---- post / since / chưa đọc
let t = 1000; const chat = C.createChat({ now: () => t });
assert.deepEqual(chat.post('x', 'a'), { ok: false, why: 'BAD_FROM' }); assert.deepEqual(chat.post('phone', '  \n '), { ok: false, why: 'EMPTY' }); assert.equal(chat.size(), 0);
let r = chat.post('phone', 'Cho bài tiếp nhé', 'Máy của MC'); assert.equal(r.ok, true); assert.equal(r.msg.seq, 1); assert.equal(r.msg.name, 'Máy của MC'); assert.equal(r.msg.from, 'phone');
r = chat.post('host', 'OK', 'bất kỳ'); assert.equal(r.msg.name, 'Máy chủ', 'tin của máy chủ luôn tên «Máy chủ»'); assert.equal(r.msg.seq, 2);
assert.equal(chat.hostUnread(), 1); assert.deepEqual(chat.since(0).map(m => m.seq), [1, 2]); assert.deepEqual(chat.since(1).map(m => m.seq), [2]); assert.deepEqual(chat.since('abc').map(m => m.seq), [1, 2], 'since lạ → từ đầu'); assert.deepEqual(chat.since(99), []);
chat.markHostRead(); assert.equal(chat.hostUnread(), 0); t += 11000; chat.post('phone', 'một nữa', 'Máy của MC'); assert.equal(chat.hostUnread(), 1);
const copy = chat.since(0); copy[0].text = 'bị sửa'; assert.notEqual(chat.since(0)[0].text, 'bị sửa', 'since trả bản sao');
// tin điện thoại là tin CUỐI: đánh dấu đã đọc xong thì chưa đọc = 0, tin sau mới tính
const c1 = C.createChat({ now: () => 1 }); c1.post('phone', 'a', 'P'); c1.post('phone', 'b', 'Q'); assert.equal(c1.hostUnread(), 2); c1.markHostRead(); assert.equal(c1.hostUnread(), 0, 'tin cuối đã đọc không tính lại'); t = 50000; c1.post('phone', 'c', 'R'); assert.equal(c1.hostUnread(), 1);
// ---- giới hạn tốc độ: 5 tin/10 s mỗi điện thoại, riêng từng điện thoại, hết cửa sổ thì gửi lại được
const c2 = C.createChat({ now: () => t }); t = 5000;
for (let i = 0; i < 5; i++) assert.equal(c2.post('phone', 'm' + i, 'A').ok, true);
assert.deepEqual(c2.post('phone', 'm5', 'A'), { ok: false, why: 'RATE' }); assert.equal(c2.post('phone', 'm5', 'B').ok, true, 'điện thoại khác không bị ảnh hưởng'); assert.equal(c2.size(), 6, 'tin bị chặn không được lưu');
t += 9000; assert.equal(c2.post('phone', 'x', 'A').ok, false); t += 1500; assert.equal(c2.post('phone', 'x', 'A').ok, true, 'hết cửa sổ 10 giây thì gửi lại được');
for (let i = 0; i < 10; i++) assert.equal(c2.post('host', 'h' + i).ok, true); assert.equal(c2.post('host', 'h10').why, 'RATE', 'máy chủ 10 tin/10 s');
// khoá giới hạn tách khỏi tên hiển thị: đổi tên liên tục không né được giới hạn của cùng một địa chỉ; trần chung 15 tin/10 s cho mọi điện thoại
t = 300000; const c5 = C.createChat({ now: () => t });
for (let i = 0; i < 5; i++) assert.equal(c5.post('phone', 'm' + i, '192.168.1.5', 'Tên ' + i).ok, true); assert.equal(c5.post('phone', 'x', '192.168.1.5', 'Tên mới').why, 'RATE', 'đổi tên không né được giới hạn'); assert.equal(c5.since(0)[4].name, 'Tên 4', 'tên hiển thị lấy từ name');
for (const ip of ['10.0.0.1', '10.0.0.2']) for (let i = 0; i < 5; i++) assert.equal(c5.post('phone', 'y', ip, 'Máy ' + ip).ok, true);   // đã 15 tin
assert.equal(c5.post('phone', 'z', '10.0.0.3', 'Máy 3').why, 'RATE', 'trần chung 15 tin/10 s'); assert.equal(c5.post('host', 'máy chủ vẫn gửi được').ok, true, 'trần chung không chặn máy chủ'); assert.equal(c5.size(), 16, 'tin bị chặn không lưu');
t += 10500; assert.equal(c5.post('phone', 'z', '10.0.0.3', 'Máy 3').ok, true, 'hết cửa sổ thì gửi lại được');
// ---- vòng đệm 200 tin, seq vẫn tăng
t = 100000; const c3 = C.createChat({ now: () => t });
for (let i = 0; i < 230; i++) { t += 3000; assert.equal(c3.post('host', 'n' + i).ok, true); }
assert.equal(c3.size(), 200); assert.equal(c3.since(0)[0].seq, 31); assert.equal(c3.lastSeq(), 230);
// ---- chống phình RAM: nhiều khoá lạ → bảng giới hạn tốc độ không vượt 64 khoá nhưng vẫn chạy
let t4 = 1; const c4 = C.createChat({ now: () => t4 }); for (let i = 0; i < 500; i++) { t4 += 1000; assert.equal(c4.post('phone', 'hi', 'dev' + i).ok, true); } assert.equal(c4.size(), 200);
// ---- clear: xoá hết, seq không quay về 0, chưa đọc = 0
c3.clear(); assert.equal(c3.size(), 0); assert.equal(c3.hostUnread(), 0); t += 3000; assert.equal(c3.post('host', 'sau').msg.seq, 231, 'seq tiếp tục'); assert.deepEqual(c3.since(230).map(m => m.text), ['sau']);
// ---- không ghi đĩa / không log / không mạng
const src = require('fs').readFileSync(require('path').join(__dirname, '..', 'main', 'chatcore.js'), 'utf8').replace(/\/\/.*$/gm, '');
assert.ok(!/require\(\s*['"](fs|net|http|https|electron|child_process)['"]\s*\)/.test(src), 'lõi thuần: không nạp fs/mạng/electron'); assert.ok(!/console\./.test(src), 'không log nội dung');
console.log('chat-core-test: OK');
