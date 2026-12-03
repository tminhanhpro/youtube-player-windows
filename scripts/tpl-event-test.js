'use strict';
// GĐ16.6 — Thông tin lễ cưới, phần không cần trình duyệt: main.js đã nối Templates + 4 lệnh, danh sách ô của hộp thoại (dashboard.js)
// khớp từng ô và từng giới hạn chữ với main/templates.js, dữ liệu lưu/xoá/làm sạch/âm lịch đúng, không đụng nhạc (R11).
const assert = require('assert'), fs = require('fs'), path = require('path');
const T = require('../main/templates'), lunar = require('../main/lunar');
const read = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
const mem = () => { const m = {}; return { get: (k, d) => (m[k] === undefined ? d : m[k]), set: (k, v) => { m[k] = JSON.parse(JSON.stringify(v)); }, raw: m }; };

// 1) main.js: dựng Templates sau khi có store, 4 lệnh, và hàm tplEvent* KHÔNG gọi controller/player/mixer/setScreen
const main = read('main/main.js');
assert.ok(/templates = new Templates\(store\)/.test(main), 'main.js phải dựng Templates');
for (const m of ['tplEventGet', 'tplEventSet', 'tplEventClear', 'tplDescribe']) assert.ok(new RegExp('\\n  ' + m + ':').test(main), 'thiếu methods.' + m);
for (const m of ['tplEventGet', 'tplEventSet', 'tplEventClear', 'tplDescribe']) {
  const line = main.split('\n').find(l => l.startsWith('  ' + m + ':'));
  assert.ok(!/ctl\.|mixer\.|tv\.|setScreen|broadcast\(/.test(line), m + ' không được đụng nhạc / cảnh đang chiếu (R11): ' + line.slice(0, 80));
}
console.log('16.6 main.js: dựng Templates + 4 lệnh, không đụng nhạc (R11): đạt');

// 2) hộp thoại: mỗi ô khớp EVENT_TEXT / EVENT_MULTI của main (thêm/bớt ô ở một bên là test này đỏ)
const dash = read('renderer/dashboard.js');
const m = /const TPL_EVENT_FIELDS = (\[[\s\S]*?\n\]);/.exec(dash); assert.ok(m, 'không thấy TPL_EVENT_FIELDS trong dashboard.js');
const F = new Function('return ' + m[1])();
const keys = F.map(f => f[0]);
assert.deepEqual([...keys].sort(), [...T.EVENT_KEYS].sort(), 'ô của hộp thoại phải đúng bằng EVENT_KEYS của main');
for (const [k, , max, , kind] of F) {
  if (k === 'ngay') { assert.equal(kind, 'date'); continue; }
  if (T.EVENT_MULTI[k]) { assert.equal(kind, 'multi', k); assert.equal(max, T.EVENT_MULTI[k].line, k + ': số chữ mỗi dòng'); assert.equal(T.EVENT_MULTI[k].lines, 3, 'hộp thoại nói tối đa 3 dòng'); continue; }
  assert.equal(max, T.EVENT_TEXT[k], k + ': giới hạn chữ');
}
assert.equal(new Set(keys).size, keys.length, 'không trùng ô');
const L = /const TPL_LOAI_LE = (\[[^\]]*\]);/.exec(dash); assert.ok(L, 'thiếu TPL_LOAI_LE'); assert.ok(new Function('return ' + L[1])().length >= 10, 'gợi ý đủ 10 loại lễ (8 mẫu cưới/sinh nhật/thôi nôi/cảm ơn)');
console.log('16.6 hộp thoại khớp main/templates.js (' + keys.length + ' ô, giới hạn chữ, 3 dòng): đạt');

// 3) lưu / gộp / làm sạch / âm lịch tự tính / xoá
const st = mem(), t = new T.Templates(st);
let r = t.getEvent();
assert.equal(r.derived, null); assert.equal(r.event.ngay, ''); assert.equal(r.fields.thu, '');
r = t.setEvent({ loaiLe: 'Lễ Vu Quy', chuRe: 'Nguyễn Minh Tuấn', coDau: 'Trần Thị Thu Hà', ngay: '2026-12-20', gio: '10:30', diaDiem: 'Hoa Sen' });
assert.equal(r.event.chuRe, 'Nguyễn Minh Tuấn'); assert.equal(r.fields.thu, 'Chủ Nhật');
assert.ok(/12 tháng 11 năm Bính Ngọ/.test(r.fields.amLich), r.fields.amLich); assert.equal(r.derived.canChi, 'Bính Ngọ');
const d = lunar.describeIso('2026-12-20'); assert.equal(d.thu, 'Chủ Nhật'); assert.equal(d.amLich, r.fields.amLich, 'tplDescribe (hộp thoại) và dữ liệu lưu ra cùng một chuỗi');
r = t.setEvent({ gio: '17h30' }); assert.equal(r.event.chuRe, 'Nguyễn Minh Tuấn', 'chỉ ghi ô có trong patch'); assert.equal(r.event.gio, '17h30');
r = t.setEvent({ ngay: '1800-01-01', chuRe: 'x'.repeat(100), loiChuc: 'a\nb\nc\nd\ne' });
assert.equal(r.event.ngay, '', 'ngày ngoài 1900–2199 bị bỏ'); assert.equal(r.event.chuRe.length, 40, 'cắt đúng 40 chữ'); assert.equal(r.event.loiChuc.split('\n').length, 3, 'tối đa 3 dòng');
assert.equal(lunar.describeIso('1800-01-01'), null); assert.equal(lunar.describeIso('2026-02-30'), null); assert.equal(lunar.describeIso(''), null);
r = t.setEvent({ loaiLe: 'Sinh nhật', ngay: '2026-12-20' });
assert.equal(t.resolved('sinh-nhat-hong-kem') === null, false, 'mẫu có sẵn điền được từ thông tin lễ đã lưu');
r = t.clearEvent(); assert.deepEqual(Object.values(r.event).filter(Boolean), []); assert.equal(r.derived, null);
assert.deepEqual(t.getEvent().event, T.sanitizeEvent({}), 'xoá hết -> về rỗng, đủ mọi ô');
console.log('16.6 lưu/gộp/làm sạch/âm lịch/xoá hết: đạt');
console.log('tpl-event-test: OK');
