'use strict';
// U19.2c — hàm thuần của hộp Chat bên máy chủ (renderer/chatui.js): giờ, huy hiệu chưa đọc, rút gọn không chẻ emoji, ép tin về dạng an toàn,
// thêm tin chống trùng/chống cũ, trần 200 tin. Không cần Electron/Chromium.
const assert = require('assert'), fs = require('fs'), path = require('path');
const C = require('../renderer/chatui.js');

// giờ «HH:MM» theo giờ máy; giá trị lạ → ''
assert.equal(C.fmtTime(new Date(2026, 11, 13, 9, 5).getTime()), '09:05');
assert.equal(C.fmtTime(new Date(2026, 11, 13, 23, 59).getTime()), '23:59');
assert.equal(C.fmtTime('abc'), ''); assert.equal(C.fmtTime(undefined), ''); assert.equal(C.fmtTime(NaN), '');

// huy hiệu: 0/âm/lạ → rỗng; 1..9 → số; ≥10 → 9+
for (const v of [0, -3, NaN, null, undefined, 'x']) assert.equal(C.badgeText(v), '', 'rỗng: ' + v);
assert.equal(C.badgeText(1), '1'); assert.equal(C.badgeText(9), '9'); assert.equal(C.badgeText(10), '9+'); assert.equal(C.badgeText(250), '9+'); assert.equal(C.badgeText('3'), '3');

// rút gọn: ngắn giữ nguyên; dài cắt đúng số ký tự + «…»; emoji không bị chẻ đôi
assert.equal(C.snippet('xin chào', 40), 'xin chào');
const long = 'a'.repeat(100), s = C.snippet(long, 40); assert.equal(Array.from(s).length, 40); assert.ok(s.endsWith('…'));
const em = C.snippet('😀'.repeat(60), 10); assert.equal(Array.from(em).length, 10); assert.ok(!/[\ud800-\udbff](?![\udc00-\udfff])/.test(em), 'không chẻ cặp thay thế');
assert.equal(C.snippet(null, 5), ''); assert.equal(C.snippet('abcdef', 0), 'abcdef', 'max không hợp lệ → mặc định 40');

// ép tin: sai dạng → null; tên/chữ bị cắt; chữ giữ NGUYÊN (không escape — nơi hiển thị dùng textContent)
assert.equal(C.normMsg(null), null); assert.equal(C.normMsg('x'), null);
assert.equal(C.normMsg({ seq: 0, from: 'phone', text: 'a' }), null, 'seq phải > 0');
assert.equal(C.normMsg({ seq: 1, from: 'ai-do', text: 'a' }), null, 'from lạ');
assert.equal(C.normMsg({ seq: 1, from: 'phone', text: '' }), null, 'chữ rỗng');
assert.equal(C.normMsg({ seq: 1, from: 'phone', text: 123 }), null, 'chữ không phải chuỗi');
const n = C.normMsg({ seq: 3.9, from: 'phone', name: 'N'.repeat(40), text: '<img src=x onerror=alert(1)>', at: 'x' });
assert.equal(n.seq, 3); assert.equal(Array.from(n.name).length, 24); assert.equal(n.text, '<img src=x onerror=alert(1)>', 'giữ nguyên chữ'); assert.equal(n.at, 0);
assert.equal(C.normMsg({ seq: 1, from: 'phone', text: 'a' }).name, 'Điện thoại'); assert.equal(C.normMsg({ seq: 1, from: 'host', text: 'a' }).name, 'Máy chủ');
assert.equal(Array.from(C.normMsg({ seq: 1, from: 'host', text: 'x'.repeat(900) }).text).length, 500, 'cắt 500 ký tự');

// thêm tin: tin mới hơn mới vào; trùng/cũ → trả đúng danh sách cũ (cùng tham chiếu)
let l = []; const m = (seq, from) => ({ seq, from: from || 'phone', text: 't' + seq, at: 1 });
l = C.addMsg(l, m(1)); l = C.addMsg(l, m(2, 'host')); assert.deepEqual(l.map(x => x.seq), [1, 2]);
assert.strictEqual(C.addMsg(l, m(2)), l, 'trùng seq'); assert.strictEqual(C.addMsg(l, m(1)), l, 'seq cũ'); assert.strictEqual(C.addMsg(l, { seq: 'x' }), l, 'tin hỏng');
// trần 200 tin: giữ các tin MỚI nhất
let big = []; for (let i = 1; i <= 230; i++) big = C.addMsg(big, m(i)); assert.equal(big.length, C.KEEP); assert.equal(big[0].seq, 31); assert.equal(big[big.length - 1].seq, 230);

// hộp Chat không ghi đĩa/localStorage và không dùng innerHTML (đọc mã)
const src = fs.readFileSync(path.join(__dirname, '..', 'renderer', 'chatui.js'), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');
assert.ok(!/innerHTML|outerHTML|insertAdjacentHTML|document\.write/.test(src), 'chatui.js không được dùng innerHTML/HTML thô');
assert.ok(!/localStorage|sessionStorage|indexedDB|console\.(log|info|warn|error)/.test(src), 'chatui.js không lưu/ghi log nội dung tin');
console.log('chat-view-test: OK');
