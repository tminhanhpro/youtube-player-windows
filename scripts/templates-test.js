'use strict';
// GĐ16.2 — main/templates.js (không cần Electron/mạng): kiểm tra dữ liệu mẫu, thông tin lễ, điền chỗ trống + hideIfEmpty, Mẫu của tôi, nạp mẫu có sẵn.
const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const T = require('../main/templates');
const { Clips } = require('../main/clips');

const mem = () => { const m = {}; return { get: (k, d) => (m[k] === undefined ? d : m[k]), set: (k, v) => { m[k] = JSON.parse(JSON.stringify(v)); }, raw: m }; };
// mẫu ví dụ nguyên văn từ kế hoạch (mục GĐ16), thêm lớp chữ l5 để thử hideIfEmpty nhiều chỗ trống
const SAMPLE = () => ({
  id: 'vuquy-do-hy', name: 'Lễ Vu Quy · Đỏ hỷ', group: 'Vu Quy',
  bg: { type: 'gradient', colors: ['#8e0b13', '#c01822'], pattern: 'dots', overlay: 'sparkle-gold' },
  scenes: [{ ms: 8000, layers: [
    { id: 'l1', type: 'text', text: 'LỄ VU QUY', font: 'Cormorant', size: 5.2, color: '#e6c675', x: 50, y: 20, w: 80, align: 'center', spacing: 0.12 },
    { id: 'l2', type: 'text', text: '{chuRe} & {coDau}', font: 'GreatVibes', size: 11, x: 50, y: 46, w: 90, hideIfEmpty: true },
    { id: 'l3', type: 'text', text: '{gio} · {ngayDL}', size: 3.2, x: 50, y: 72 },
    { id: 'l4', type: 'shape', shape: 'frame', stroke: '#e6c675', x: 50, y: 50, w: 94, h: 90 }
  ] }]
});

// 1) hằng số theo kế hoạch
assert.deepEqual(T.PLACEHOLDERS, ['chuRe', 'coDau', 'loaiLe', 'ngayDL', 'thu', 'gio', 'amLich', 'diaDiem', 'nhaTrai', 'nhaGai', 'boNhaTrai', 'meNhaTrai', 'boNhaGai', 'meNhaGai', 'loiChuc'], '15 chỗ trống đúng kế hoạch');
assert.equal(T.MAX_USER, 30, 'Mẫu của tôi ≤ 30'); assert.equal(T.MAX_LAYERS, 40, 'số lớp ≤ 40');
assert.ok(T.FONTS.includes('Cormorant') && T.FONTS.includes('GreatVibes') && T.FONTS.includes(T.DEFAULT_FONT), 'font trong mẫu ví dụ nằm trong danh sách');
console.log('16.2 hằng số (15 chỗ trống, ≤30 mẫu của tôi, ≤40 lớp): đạt');

// 2) mẫu ví dụ của kế hoạch sạch và giữ nguyên giá trị hợp lệ
assert.deepEqual(T.problems(SAMPLE()), [], 'mẫu ví dụ không có lỗi');
const S = T.sanitizeTemplate(SAMPLE());
assert.equal(S.id, 'vuquy-do-hy'); assert.equal(S.name, 'Lễ Vu Quy · Đỏ hỷ'); assert.equal(S.group, 'Vu Quy');
assert.deepEqual(S.bg, { type: 'gradient', colors: ['#8e0b13', '#c01822'], angle: 160, pattern: 'dots', overlay: 'sparkle-gold' });
const L = S.scenes[0].layers;
assert.equal(L.length, 4); assert.equal(S.scenes[0].ms, 8000);
assert.deepEqual([L[0].font, L[0].size, L[0].color, L[0].x, L[0].y, L[0].w, L[0].align, L[0].spacing], ['Cormorant', 5.2, '#e6c675', 50, 20, 80, 'center', 0.12]);
assert.equal(L[1].hideIfEmpty, true); assert.equal(L[2].hideIfEmpty, false); assert.equal(L[2].font, T.DEFAULT_FONT, 'thiếu font -> font mặc định');
assert.deepEqual([L[3].shape, L[3].stroke, L[3].fill, L[3].w, L[3].h], ['frame', '#e6c675', null, 94, 90]);
assert.deepEqual(T.sanitizeTemplate(S), S, 'làm sạch hai lần ra cùng kết quả');
console.log('16.2 mẫu ví dụ của kế hoạch: đạt');

// 3) dữ liệu sai: về mặc định, không văng lỗi
{
  const bad = SAMPLE();
  bad.scenes[0].layers = [
    { id: 'a', type: 'text', text: 'Xin chào', font: 'ComicSans', color: 'red', size: 999, x: -5, y: 'abc', w: 0, align: 'justify', opacity: 7, rotate: 9999 },
    { id: 'a', type: 'text', text: 'Trùng id' },
    { id: 'b', type: 'text', text: '   ' }, { id: 'c', type: 'text' }, { id: 'd', type: 'video', text: 'x' }, { id: 'e', type: 'shape', shape: 'star' }, null, 5, 'x',
    { id: 'f', type: 'shape', shape: 'rect' }, { id: 'g', type: 'shape', shape: 'line' }, { id: 'h bad id!', type: 'text', text: 'Id xấu' }
  ];
  assert.ok(T.problems(bad).length >= 8, 'kiểm tra nghiêm báo nhiều lỗi');
  const s = T.sanitizeTemplate(bad), l = s.scenes[0].layers;
  assert.deepEqual(l.map(x => x.text || x.shape), ['Xin chào', 'Trùng id', 'rect', 'line', 'Id xấu'], 'chỉ giữ lớp hợp lệ (chữ trống, loại lạ, hình lạ, rác bị bỏ)');
  assert.equal(new Set(l.map(x => x.id)).size, l.length, 'id lớp không trùng'); assert.ok(l.every(x => /^[A-Za-z0-9_-]{1,20}$/.test(x.id)));
  assert.deepEqual([l[0].font, l[0].color, l[0].size, l[0].x, l[0].y, l[0].w, l[0].align, l[0].opacity, l[0].rotate], [T.DEFAULT_FONT, '#ffffff', 40, 0, 50, 1, 'center', 1, 180], 'giá trị sai về mặc định hoặc ép vào khoảng');
  assert.deepEqual([l[2].fill, l[2].stroke], ['#ffffff', null], 'hình rect không màu -> tô trắng'); assert.deepEqual([l[3].fill, l[3].stroke], [null, '#ffffff'], 'đường line không màu -> viền trắng');
  const t = T.problems(Object.assign(SAMPLE(), { id: 'Bad Id', name: '' }));
  assert.ok(t.some(x => /id sai/.test(x)) && t.some(x => /thiếu name/.test(x)));
  for (const junk of [null, undefined, 5, 'x', [], {}, { id: 'abc' }, { id: 'abc', scenes: [] }, { id: 'abc', scenes: 'x' }, { id: 'ABC', scenes: [{ layers: [] }] }, { id: 'u_zz', scenes: [{ layers: [] }] }, { id: '../x', scenes: [{ layers: [] }] }])
    assert.equal(T.sanitizeTemplate(junk), null, 'hỏng hẳn -> null: ' + JSON.stringify(junk));
  assert.ok(T.problems(Object.assign(SAMPLE(), { scenes: [] })).some(x => /scenes/.test(x)));
  // nền
  assert.deepEqual(T.sanitizeBg(undefined), { type: 'solid', colors: ['#000000'], angle: 160, pattern: 'none', overlay: 'none' });
  assert.deepEqual(T.sanitizeBg({ type: 'gradient', colors: ['#f00'] }).colors, ['#ff0000']); assert.equal(T.sanitizeBg({ type: 'gradient', colors: ['#f00'] }).type, 'solid', '1 màu thì là nền đặc');
  assert.equal(T.sanitizeBg({ type: 'solid', colors: ['#111', '#222'] }).colors.length, 1);
  assert.equal(T.sanitizeBg({ colors: ['#111', '#222', 'xx', '#333', '#444', '#555'] }).colors.length, 4, 'tối đa 4 màu, màu sai bị bỏ');
  assert.deepEqual([T.sanitizeBg({ colors: ['#111'], pattern: 'zebra', overlay: 'fire' }).pattern, T.sanitizeBg({ colors: ['#111'], overlay: 'fire' }).overlay], ['none', 'none']);
  assert.equal(T.sanitizeBg({ colors: ['#111', '#222'], angle: 'x' }).angle, 160); assert.equal(T.sanitizeBg({ colors: ['#111', '#222'], angle: 720 }).angle, 360);
  // màu: #rgb -> #rrggbb, #rrggbbaa giữ, không hoa thường
  const c = T.sanitizeLayer({ type: 'text', text: 'a', color: '#ABC' }, new Set()); assert.equal(c.color, '#aabbcc');
  assert.equal(T.sanitizeLayer({ type: 'text', text: 'a', color: '#AABBCC80' }, new Set()).color, '#aabbcc80');
  assert.equal(T.sanitizeLayer({ type: 'text', text: 'a', color: 'url(javascript:1)' }, new Set()).color, '#ffffff', 'màu không phải hex bị bỏ (không lọt CSS lạ)');
  // chữ: bỏ ký tự điều khiển, tối đa 4 dòng × 120 ký tự, giữ xuống dòng
  const tx = T.sanitizeLayer({ type: 'text', text: 'a\u0000b\n\n' + 'x'.repeat(500) + '\n2\n3\n4\n5' }, new Set()).text.split('\n');
  assert.equal(tx.length, 4); assert.equal(tx[0], 'a b'); assert.equal(tx[1].length, 120);
  assert.equal(T.sanitizeLayer({ type: 'text', text: '<script>alert(1)</script>' }, new Set()).text, '<script>alert(1)</script>', 'chữ giữ nguyên là chữ thường (renderer dùng textContent)');
  // tên, nhóm, thời lượng cảnh
  const nm = T.sanitizeTemplate({ id: 'abc', name: ' ' + 'n'.repeat(80), group: '', scenes: [{ ms: 5, layers: [] }, { ms: 'x', layers: [] }, { ms: 1e9, layers: [] }, { ms: 3000.7, layers: [] }] });
  assert.equal(nm.name.length, 40); assert.equal(nm.group, 'Khác'); assert.deepEqual(nm.scenes.map(s => s.ms), [1500, 8000, 60000, 3001]);
  assert.equal(T.sanitizeTemplate({ id: 'abc', scenes: [{ layers: [] }] }).name, 'Mẫu', 'thiếu tên -> "Mẫu"');
}
console.log('16.2 dữ liệu sai về mặc định / bỏ lớp hỏng / màu và chữ an toàn: đạt');

// 4) giới hạn: ≤ 6 cảnh, ≤ 40 lớp cho cả mẫu
{
  const lay = n => Array.from({ length: n }, (_, i) => ({ id: 'l' + i, type: 'text', text: 'Lớp ' + i }));
  const big = T.sanitizeTemplate({ id: 'big', name: 'Big', scenes: Array.from({ length: 9 }, () => ({ ms: 2000, layers: lay(10) })) });
  assert.equal(big.scenes.length, 6, 'tối đa 6 cảnh');
  assert.equal(big.scenes.reduce((n, s) => n + s.layers.length, 0), 40, 'tổng số lớp cắt ở 40');
  assert.deepEqual(big.scenes.map(s => s.layers.length), [10, 10, 10, 10, 0, 0], 'lớp thừa bị bỏ từ cuối');
  const one = T.sanitizeTemplate({ id: 'one', name: 'One', scenes: [{ layers: lay(60) }] }); assert.equal(one.scenes[0].layers.length, 40);
  assert.ok(T.problems({ id: 'big', name: 'Big', scenes: Array.from({ length: 9 }, () => ({ ms: 2000, layers: lay(10) })) }).some(x => /quá 6 cảnh/.test(x)));
  assert.ok(T.problems({ id: 'one', name: 'One', scenes: [{ ms: 2000, layers: lay(41) }] }).some(x => /quá 40 lớp/.test(x)));
}
console.log('16.2 giới hạn 6 cảnh / 40 lớp: đạt');

// 5) thông tin lễ
{
  const e = T.sanitizeEvent({ chuRe: '  Thành   Đạt\u0000 ', coDau: 'N'.repeat(99), ngay: '2026-12-20', gio: '10:30', loiChuc: 'Trăm năm\r\n\r\nHạnh phúc\nBền lâu\nDòng 4', lạ: 'x', diaDiem: 5 });
  assert.equal(e.chuRe, 'Thành Đạt'); assert.equal(e.coDau.length, 40); assert.equal(e.ngay, '2026-12-20'); assert.equal(e.diaDiem, '5');
  assert.equal(e.loiChuc, 'Trăm năm\nHạnh phúc\nBền lâu', 'lời chúc tối đa 3 dòng'); assert.ok(!('lạ' in e), 'bỏ ô lạ');
  assert.deepEqual(Object.keys(e).sort(), [...T.EVENT_KEYS].sort(), 'luôn đủ mọi ô');
  for (const bad of ['2026-02-30', '2026-13-01', '20-12-2026', '1800-01-01', '2300-01-01', 'abc', '', null, 20261220]) assert.equal(T.sanitizeEvent({ ngay: bad }).ngay, '', 'ngày sai -> rỗng: ' + bad);
  assert.equal(T.sanitizeEvent({ ngay: '2024-02-29' }).ngay, '2024-02-29', 'năm nhuận dương lịch hợp lệ');
  assert.deepEqual(T.sanitizeEvent(null), T.sanitizeEvent({}), 'null -> toàn ô rỗng');
  const f = T.eventFields({ chuRe: 'A', ngay: '2026-12-20' });
  assert.deepEqual([f.thu, f.ngayDL, f.amLich, f.chuRe, f.coDau], ['Chủ Nhật', 'ngày 20 tháng 12 năm 2026', 'ngày 12 tháng 11 năm Bính Ngọ', 'A', ''], '20/12/2026 như ảnh tham khảo');
  assert.deepEqual(Object.keys(f).sort(), [...T.PLACEHOLDERS].sort(), 'đủ 15 chỗ trống, không thừa');
  const g = T.eventFields({}); assert.ok(T.PLACEHOLDERS.every(k => g[k] === ''), 'chưa nhập gì -> mọi chỗ trống rỗng');
}
console.log('16.2 thông tin lễ + âm lịch tự tính: đạt');

// 6) điền chỗ trống + hideIfEmpty
{
  const full = { chuRe: 'Thành Đạt', coDau: 'Ngọc Quyên', gio: '10:30', ngay: '2026-12-20' };
  const R = T.resolve(SAMPLE(), full), tx = id => R.scenes[0].layers.find(l => l.id === id).text;
  assert.equal(tx('l1'), 'LỄ VU QUY'); assert.equal(tx('l2'), 'Thành Đạt & Ngọc Quyên'); assert.equal(tx('l3'), '10:30 · ngày 20 tháng 12 năm 2026');
  assert.equal(R.scenes[0].layers.length, 4); assert.equal(R.id, 'vuquy-do-hy');
  // thiếu cô dâu hoặc chú rể -> không còn dấu & lẻ loi
  assert.equal(T.resolve(SAMPLE(), { chuRe: 'Thành Đạt' }).scenes[0].layers.find(l => l.id === 'l2').text, 'Thành Đạt');
  assert.equal(T.resolve(SAMPLE(), { coDau: 'Ngọc Quyên' }).scenes[0].layers.find(l => l.id === 'l2').text, 'Ngọc Quyên');
  // chưa nhập gì: l2 (hideIfEmpty) biến mất, l3 không có hideIfEmpty nên còn (chữ rỗng) — người làm mẫu tự đặt hideIfEmpty khi muốn ẩn
  const E = T.resolve(SAMPLE(), {});
  assert.deepEqual(E.scenes[0].layers.map(l => l.id), ['l1', 'l3', 'l4'], 'lớp hideIfEmpty rỗng bị bỏ');
  const tpl = { id: 'tt', name: 'T', scenes: [{ layers: [
    { id: 'a', type: 'text', text: '{gio} · {ngayDL}', hideIfEmpty: true }, { id: 'b', type: 'text', text: 'Nhà trai: {nhaTrai}', hideIfEmpty: true },
    { id: 'c', type: 'text', text: '{boNhaTrai} - {meNhaTrai}\n{boNhaGai} - {meNhaGai}', hideIfEmpty: true }, { id: 'd', type: 'text', text: '{chuRe}', hideIfEmpty: false }, { id: 'e', type: 'text', text: 'Chữ cố định', hideIfEmpty: true },
    { id: 'f', type: 'text', text: 'Thanh-Hà - {coDau} - {gio}', hideIfEmpty: true }, { id: 'g', type: 'text', text: '{loiChuc}', hideIfEmpty: true }
  ] }] };
  const ids = (r) => r.scenes[0].layers.map(l => l.id), txt = (r, id) => r.scenes[0].layers.find(l => l.id === id).text;
  let r = T.resolve(tpl, {});
  assert.deepEqual(ids(r), ['d', 'e'], 'rỗng hết: bỏ a, b ("Nhà trai:" cố định cũng ẩn theo), c, f, g; giữ d (không hideIfEmpty) và e (chữ cố định, không có chỗ trống)');
  assert.equal(txt(r, 'd'), ''); assert.equal(txt(r, 'e'), 'Chữ cố định');
  r = T.resolve(tpl, { gio: '9 giờ', ngay: '2026-12-20', nhaTrai: 'Ông Bà Nguyễn', boNhaTrai: 'Nguyễn Văn A', meNhaGai: 'Trần Thị B', loiChuc: 'Chúc hai bạn\nTrăm năm hạnh phúc' });
  assert.equal(txt(r, 'a'), '9 giờ · ngày 20 tháng 12 năm 2026'); assert.equal(txt(r, 'b'), 'Nhà trai: Ông Bà Nguyễn');
  assert.equal(txt(r, 'c'), 'Nguyễn Văn A\nTrần Thị B', 'từng dòng được dọn riêng; dòng rỗng bỏ'); assert.equal(txt(r, 'g'), 'Chúc hai bạn\nTrăm năm hạnh phúc');
  assert.equal(txt(r, 'f'), 'Thanh-Hà - 9 giờ', 'hai chỗ trống liền nhau, một rỗng: gộp dấu " - " thừa, gạch trong "Thanh-Hà" giữ nguyên');
  r = T.resolve(tpl, { ngay: '2026-12-20' }); assert.equal(txt(r, 'a'), 'ngày 20 tháng 12 năm 2026', 'chỉ có ngày: bỏ " · " dư ở đầu');
  r = T.resolve(tpl, { coDau: 'Ngọc' }); assert.equal(txt(r, 'f'), 'Thanh-Hà - Ngọc', 'đủ dấu nối ở cuối bị dọn: " - " cuối bỏ khi gio rỗng');
  r = T.resolve(tpl, { nhaTrai: 'X' }); assert.equal(txt(r, 'b'), 'Nhà trai: X');
  // chỗ trống lạ giữ nguyên; giá trị người nhập không bị thay lần hai; ký tự đặc biệt của regex vẫn là chữ thường
  const sp = { id: 'sp', name: 'S', scenes: [{ layers: [{ id: 'a', type: 'text', text: '{xyz} {chuRe} {coDau}' }] }] };
  assert.equal(txt(T.resolve(sp, { chuRe: '{coDau}', coDau: '$& $1 $$' }), 'a'), '{xyz} {coDau} $& $1 $$');
  assert.equal(txt(T.resolve(sp, { chuRe: '<b>Đạt</b>' }), 'a'), '{xyz} <b>Đạt</b> ', 'không diễn giải HTML');
  // không đụng mẫu gốc, trả mẫu mới
  const src = SAMPLE(), before = JSON.stringify(src); T.resolve(src, full); assert.equal(JSON.stringify(src), before, 'mẫu gốc không đổi');
  const s1 = T.sanitizeTemplate(src); const r1 = T.resolve(s1, full); assert.notEqual(r1, s1); assert.equal(s1.scenes[0].layers[1].text, '{chuRe} & {coDau}', 'bản đã làm sạch cũng không bị sửa');
  assert.equal(T.resolve(null, full), null); assert.equal(T.resolve({ id: 'x' }, full), null, 'mẫu hỏng -> null');
  // chỗ trống trong nhiều cảnh + lớp hình đi qua nguyên vẹn
  const two = T.resolve({ id: 'two', name: 'T', scenes: [{ layers: [{ id: 'a', type: 'text', text: '{chuRe}' }] }, { ms: 3000, layers: [{ id: 'a', type: 'text', text: '{coDau}' }, { id: 'b', type: 'shape', shape: 'ellipse', fill: '#fff' }] }] }, { chuRe: 'A', coDau: 'B' });
  assert.deepEqual([two.scenes[0].layers[0].text, two.scenes[1].layers[0].text, two.scenes[1].layers[1].fill, two.scenes[1].ms], ['A', 'B', '#ffffff', 3000]);
}
console.log('16.2 điền chỗ trống, hideIfEmpty, dọn dấu nối, an toàn giá trị nhập: đạt');

// 7) Mẫu của tôi + Thông tin lễ qua store
{
  const store = mem(), tp = new T.Templates(store, { dir: fs.mkdtempSync(path.join(os.tmpdir(), 'tpl-empty-')) });
  assert.deepEqual(tp.userList(), []); assert.equal(tp.get('nope'), null); assert.equal(tp.get(undefined), null);
  let r = tp.userSave(SAMPLE());
  assert.equal(r.reason, null); assert.ok(/^u_[0-9a-f]{10}$/.test(r.template.id), 'id người dùng u_ + 10 hex'); assert.notEqual(r.template.id, 'vuquy-do-hy', 'id mẫu có sẵn không được dùng lại');
  assert.equal(r.template.builtin, false); assert.ok(/^[A-Za-z0-9_-]{1,40}$/.test(r.template.id), 'hợp quy tắc id của clip loại tpl');
  const id1 = r.template.id;
  assert.equal(store.raw.tplUser.length, 1); assert.deepEqual(tp.get(id1).scenes, T.sanitizeTemplate(SAMPLE()).scenes);
  // ghi đè đúng id
  const edit = { ...tp.get(id1), name: 'Đổi tên' }; r = tp.userSave(edit); assert.equal(r.template.id, id1); assert.equal(tp.userList().length, 1); assert.equal(tp.get(id1).name, 'Đổi tên');
  // id lạ -> bản mới
  r = tp.userSave({ ...SAMPLE(), id: 'u_abcd' }); assert.notEqual(r.template.id, 'u_abcd'); assert.equal(tp.userList().length, 2);
  // hỏng
  assert.deepEqual(tp.userSave({ id: 'x' }), { template: null, reason: 'INVALID' }); assert.deepEqual(tp.userSave(null), { template: null, reason: 'INVALID' }); assert.equal(tp.userList().length, 2);
  // đầy 30
  for (let i = tp.userList().length; i < 30; i++) assert.equal(tp.userSave({ ...SAMPLE(), name: 'M' + i }).reason, null);
  assert.equal(tp.userList().length, 30); assert.deepEqual(tp.userSave(SAMPLE()), { template: null, reason: 'FULL' }, 'mẫu thứ 31 bị từ chối');
  assert.equal(tp.userSave({ ...tp.get(id1), name: 'Vẫn ghi đè được khi đầy' }).reason, null, 'đầy vẫn sửa được mẫu cũ'); assert.equal(new Set(tp.userList().map(t => t.id)).size, 30, 'id không trùng');
  // danh sách tóm tắt
  const li = tp.list(); assert.equal(li.user.length, 30); assert.deepEqual(li.builtin, []); assert.deepEqual(li.max, { user: 30, scenes: 6, layers: 40 }); assert.deepEqual(Object.keys(li.user[0]).sort(), ['builtin', 'group', 'id', 'layers', 'name', 'scenes']);
  // xoá
  assert.deepEqual(tp.userRemove(id1), { ok: true, reason: null }); assert.equal(tp.get(id1), null); assert.equal(tp.userList().length, 29);
  assert.deepEqual(tp.userRemove(id1), { ok: false, reason: 'NOT_FOUND' }); assert.deepEqual(tp.userRemove('vuquy-do-hy'), { ok: false, reason: 'NOT_FOUND' });
  // dữ liệu lưu hỏng: bỏ mục hỏng, trùng id, quá 30; không văng lỗi
  const good = T.sanitizeTemplate({ ...SAMPLE(), id: 'u_0123456789' });
  for (const junk of ['abc', 5, {}, null, { id: 'u_1' }]) { const s2 = mem(); s2.set('tplUser', junk); assert.deepEqual(new T.Templates(s2, { dir: os.tmpdir() }).userList(), [], 'không phải mảng/rác -> rỗng'); }
  const s3 = mem(); s3.set('tplUser', [good, { ...good, name: 'trùng id' }, { id: 'vuquy-do-hy', scenes: [{ layers: [] }] }, null, 7, { ...good, id: 'u_aaaaaaaaaa', scenes: 'x' }, { ...good, id: 'u_bbbbbbbbbb', name: 'Còn' }]);
  assert.deepEqual(new T.Templates(s3, { dir: os.tmpdir() }).userList().map(t => t.id), ['u_0123456789', 'u_bbbbbbbbbb'], 'bỏ mục hỏng, trùng id, id có sẵn');
  const s4 = mem(); s4.set('tplUser', Array.from({ length: 50 }, (_, i) => ({ ...good, id: 'u_' + String(i).padStart(10, '0') }))); assert.equal(new T.Templates(s4, { dir: os.tmpdir() }).userList().length, 30);
  // thông tin lễ
  let ev = tp.getEvent(); assert.equal(ev.derived, null); assert.equal(ev.event.chuRe, ''); assert.equal(Object.keys(ev.fields).length, 15);
  ev = tp.setEvent({ chuRe: 'Thành Đạt', coDau: 'Ngọc Quyên', ngay: '2026-12-20', gio: '10:30' });
  assert.deepEqual(ev.derived, { thu: 'Chủ Nhật', ngayDL: 'ngày 20 tháng 12 năm 2026', amLich: 'ngày 12 tháng 11 năm Bính Ngọ', canChi: 'Bính Ngọ' });
  ev = tp.setEvent({ diaDiem: 'Nhà hàng Hoa Sen', hack: 'x', coDau: 'Ngọc Quyên X' }); assert.equal(ev.event.chuRe, 'Thành Đạt', 'ô không có trong patch giữ nguyên'); assert.equal(ev.event.coDau, 'Ngọc Quyên X'); assert.equal(ev.event.diaDiem, 'Nhà hàng Hoa Sen'); assert.ok(!('hack' in store.raw.tplEvent));
  ev = tp.setEvent({ ngay: '2026-02-30' }); assert.equal(ev.event.ngay, '', 'ngày sai bị xoá'); assert.equal(ev.derived, null);
  ev = tp.setEvent({ ngay: '2026-12-20' }); assert.equal(tp.setEvent(null).event.ngay, '2026-12-20', 'patch rỗng không đổi gì');
  assert.deepEqual(new T.Templates(store, { dir: os.tmpdir() }).getEvent().event, tp.getEvent().event, 'mở lại app vẫn còn thông tin lễ');
  // mẫu đã điền theo thông tin lễ hiện có
  const rid = tp.userSave(SAMPLE()).template.id, rr = tp.resolved(rid);
  assert.equal(rr.scenes[0].layers.find(l => l.id === 'l2').text, 'Thành Đạt & Ngọc Quyên X'); assert.equal(rr.scenes[0].layers.find(l => l.id === 'l3').text, '10:30 · ngày 20 tháng 12 năm 2026'); assert.equal(tp.resolved('nope'), null);
  assert.deepEqual(tp.clearEvent().event, T.sanitizeEvent({})); assert.equal(tp.resolved(rid).scenes[0].layers.some(l => l.id === 'l2'), false, 'xoá thông tin lễ -> lớp hideIfEmpty biến mất');
}
console.log('16.2 Mẫu của tôi (lưu/ghi đè/đầy 30/xoá/dữ liệu hỏng) + Thông tin lễ qua store: đạt');

// 8) mẫu có sẵn đọc từ thư mục
{
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'tpl-'));
  const w = (n, o) => fs.writeFileSync(path.join(dir, n), typeof o === 'string' ? o : JSON.stringify(o));
  w('vuquy-do-hy.json', SAMPLE()); w('tan-hon.json', { ...SAMPLE(), id: 'tan-hon', name: 'Tân Hôn' });
  w('sai-json.json', '{ khong phai json'); w('lech-id.json', { ...SAMPLE(), id: 'khac-ten' }); w('loi-font.json', { ...SAMPLE(), id: 'loi-font', scenes: [{ ms: 5000, layers: [{ id: 'a', type: 'text', text: 'x', font: 'WingDings' }] }] });
  w('id-nguoi-dung.json', { ...SAMPLE(), id: 'u_12345678' }); w('index-lech.json', SAMPLE());
  w('index.json', { v: 1, templates: ['vuquy-do-hy.json', 'tan-hon.json', 'tan-hon.json', 'sai-json.json', 'lech-id.json', 'loi-font.json', 'id-nguoi-dung.json', '../ngoai.json', 'khong-co.json', 'Hoa.JSON', 5] });
  const b = T.loadBuiltin(dir);
  assert.deepEqual(b.list.map(t => t.id), ['vuquy-do-hy', 'tan-hon'], 'chỉ nạp mẫu sạch, đúng thứ tự index, không nạp trùng');
  const P = b.problems.join('\n');
  for (const w2 of ['sai-json.json: không đọc được', 'lech-id.json: id "khac-ten" phải trùng tên file', 'loi-font.json:', 'WingDings', 'id-nguoi-dung.json', 'tan-hon.json: id trùng', 'tên file không hợp lệ trong index: ../ngoai.json', 'khong-co.json: không đọc được', 'Hoa.JSON']) assert.ok(P.includes(w2), 'báo lỗi: ' + w2 + '\n' + P);
  assert.ok(!P.includes('index-lech'), 'file không có trong index bị bỏ qua, không báo');
  const tp = new T.Templates(mem(), { dir });
  const li = tp.list(); assert.deepEqual(li.builtin.map(x => [x.id, x.builtin, x.group, x.scenes, x.layers]), [['vuquy-do-hy', true, 'Vu Quy', 1, 4], ['tan-hon', true, 'Vu Quy', 1, 4]]); assert.equal(li.problems.length, b.problems.length);
  assert.equal(tp.get('tan-hon').builtin, true); assert.equal(tp.get('tan-hon').name, 'Tân Hôn');
  const copy = tp.userSave({ ...tp.get('tan-hon'), name: 'Tân Hôn của tôi' }); assert.ok(/^u_/.test(copy.template.id)); assert.ok(tp.get('tan-hon') && tp.get('tan-hon').builtin, 'sửa mẫu có sẵn rồi lưu = bản mới, mẫu gốc còn nguyên');
  assert.deepEqual(tp.userRemove('tan-hon'), { ok: false, reason: 'NOT_FOUND' }, 'mẫu có sẵn không xoá được');
  // get trả bản sao: sửa kết quả không làm hỏng bộ nhớ đệm
  const g = tp.get('tan-hon'); g.name = 'ĐÃ SỬA'; g.scenes[0].layers.length = 0; assert.equal(tp.get('tan-hon').name, 'Tân Hôn'); assert.equal(tp.get('tan-hon').scenes[0].layers.length, 4);
  // thêm file mới + nạp lại
  w('them.json', { ...SAMPLE(), id: 'them', name: 'Thêm' }); w('index.json', { v: 1, templates: ['vuquy-do-hy.json', 'them.json'] });
  assert.equal(tp.get('them'), null, 'chưa nạp lại thì chưa thấy'); tp.reloadBuiltin(); assert.equal(tp.get('them').name, 'Thêm'); assert.equal(tp.get('tan-hon'), null);
  // thư mục hỏng / index hỏng
  assert.equal(T.loadBuiltin(path.join(dir, 'khong-ton-tai')).list.length, 0); assert.ok(T.loadBuiltin(path.join(dir, 'khong-ton-tai')).problems[0].startsWith('index.json không đọc được'));
  w('index.json', '[]'); assert.ok(T.loadBuiltin(dir).problems[0].includes('"templates"')); w('index.json', { templates: 'x' }); assert.equal(T.loadBuiltin(dir).list.length, 0);
}
console.log('16.2 nạp mẫu có sẵn từ index.json (file lỗi bị bỏ + báo, không đi ra ngoài thư mục, nạp lại): đạt');

// 9) mẫu thật trong repo: index.json hợp lệ, mọi file được liệt kê đều sạch; (GĐ16.5 mới thêm mẫu)
{
  const real = T.loadBuiltin(path.join(__dirname, '..', 'renderer', 'templates'));
  assert.deepEqual(real.problems, [], 'renderer/templates sạch lỗi');
  const files = fs.readdirSync(path.join(__dirname, '..', 'renderer', 'templates')).filter(f => f.endsWith('.json') && f !== 'index.json').sort();
  assert.deepEqual(real.list.map(t => t.id + '.json').sort(), files, 'mọi file mẫu đều có trong index.json (và ngược lại)');
}
console.log('16.2 renderer/templates (thư mục thật): đạt');

// 10) nối với lưới clip: clip loại tpl nhận id mẫu của tôi và id mẫu có sẵn
{
  const store = mem(), cl = new Clips(store), tp = new T.Templates(mem(), { dir: os.tmpdir() }), tab = cl.list().tabs[0].id;
  const mine = tp.userSave(SAMPLE()).template.id;
  for (const id of [mine, 'vuquy-do-hy']) { const r = cl.clipSet(tab, id === mine ? 0 : 1, { type: 'tpl', tplId: id }); assert.ok(r.clip && r.clip.tplId === id, 'clip tpl nhận id ' + id); }
}
console.log('16.2 clip loại tpl nhận id mẫu: đạt');
console.log('templates-test: OK');
