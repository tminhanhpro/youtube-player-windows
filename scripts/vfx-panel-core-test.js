'use strict';
// U9.5a (node) — lõi thuần của bảng Video FX (renderer/vfxpanel-core.js): danh mục 2 nhóm + tìm không dấu, thêm/bật-tắt/đổi thứ tự/xoá, tham số (kẹp, bước, gỡ khoá khi về mặc định), nút V.
const assert = require('assert');
const V = require('../renderer/vfx');
require('../renderer/vfx-color'); require('../renderer/vfx-distort-a'); require('../renderer/vfx-distort-b');
const P = require('../renderer/vfxpanel-core');

// 1) danh mục
{
  const all = P.catalog(V, '');
  assert.deepEqual(all.map(g => g.group), ['color', 'distort'], '2 nhóm Color / Distortion');
  assert.equal(all[0].items.length, 11, '11 hiệu ứng Màu'); assert.equal(all[1].items.length, 12, '12 hiệu ứng Biến dạng');
  assert.equal(all[0].items[0].id, 'brightcontrast', 'giữ thứ tự đăng ký');
  assert.deepEqual(P.catalog(V, 'xoay').flatMap(g => g.items.map(i => i.id)).sort(), ['huerotate', 'twirl', 'zoomrotate'].sort(), 'tìm không phân biệt dấu: «xoay» khớp Xoay sắc độ, Xoáy, Phóng & xoay');
  assert.deepEqual(P.catalog(V, 'DEN TRANG').flatMap(g => g.items.map(i => i.id)), ['blackwhite', 'threshold'], 'tìm không dấu, viết hoa, nhiều từ');
  assert.deepEqual(P.catalog(V, 'duong ham').flatMap(g => g.items.map(i => i.id)), ['tunnel'], 'đ → d');
  assert.deepEqual(P.catalog(V, 'kaleido').flatMap(g => g.items.map(i => i.id)), ['kaleido'], 'tìm theo mã');
  assert.equal(P.catalog(V, 'zzzz').reduce((n, g) => n + g.items.length, 0), 0, 'không khớp = rỗng');
  assert.ok(P.catalog(V, '').flatMap(g => g.items).find(i => i.id === 'ripple').animated, 'đánh dấu hiệu ứng động');
}
// 2) thêm / trần 4 / id lạ
{
  let l = [];
  for (const id of ['sepia', 'twirl', 'invert', 'tile']) { const r = P.add(l, id, V); assert.ok(r.list, 'thêm ' + id); l = r.list; }
  assert.deepEqual(l.map(e => e.id), ['sepia', 'twirl', 'invert', 'tile'], 'thêm vào cuối, đúng thứ tự');
  assert.ok(l.every(e => !('p' in e) && !('on' in e)), 'mặc định không ghi p/on');
  assert.equal(P.add(l, 'ripple', V).reason, 'MAX', 'quá 4 -> MAX'); assert.equal(P.add([], 'khongco', V).reason, 'UNKNOWN', 'id lạ -> UNKNOWN');
  assert.ok(P.add([], 'sepia', V).list && P.add(null, 'sepia', V).list.length === 1, 'danh sách hỏng coi như rỗng');
}
// 3) bật/tắt, đổi thứ tự, xoá — không sửa danh sách gốc
{
  const base = [{ id: 'sepia' }, { id: 'twirl', p: { angle: 90 } }, { id: 'invert' }], snap = JSON.stringify(base);
  const t = P.toggle(base, 1, V); assert.equal(t[1].on, false, 'tắt'); assert.equal(P.toggle(t, 1, V)[1].on, undefined, 'bật lại = gỡ khoá on');
  assert.deepEqual(P.move(base, 1, -1, V).map(e => e.id), ['twirl', 'sepia', 'invert'], 'lên');
  assert.deepEqual(P.move(base, 1, 1, V).map(e => e.id), ['sepia', 'invert', 'twirl'], 'xuống');
  assert.deepEqual(P.move(base, 0, -1, V).map(e => e.id), ['sepia', 'twirl', 'invert'], 'ngoài biên giữ nguyên');
  assert.deepEqual(P.move(base, 1, -1, V)[0].p, { angle: 90 }, 'tham số đi theo hiệu ứng');
  assert.deepEqual(P.remove(base, 0, V).map(e => e.id), ['twirl', 'invert'], 'xoá'); assert.equal(P.remove(base, 9, V).length, 3, 'xoá ngoài biên = không đổi');
  assert.equal(JSON.stringify(base), snap, 'danh sách gốc không bị sửa');
}
// 4) tham số
{
  const sp = V.get('sepia').params[0], seg = V.get('kaleido').params.find(q => q.key === 'segments'), edge = V.get('twirl').params.find(q => q.key === 'edge');
  assert.equal(P.step(seg), 1, 'Số múi: bước 1'); assert.equal(P.step(edge), 1, 'edge 0..2: bước 1'); assert.ok(Math.abs(P.step(sp) - 0.01) < 1e-12, 'Mức 0..1: bước 0,01'); assert.equal(P.step(V.get('huerotate').params[0]), 1, 'góc (°): bước 1'); assert.equal(P.step(V.get('pixelate').params[0]), 1, 'số ô: bước 1');
  for (const d of V.list()) for (const q of d.params) { const s = P.step(q); assert.ok(s > 0 && Math.abs(P.snap(q, q.def) - q.def) < 1e-9, d.id + '.' + q.key + ': giá trị mặc định nằm đúng trên nấc'); }
  let l = [{ id: 'kaleido' }];
  l = P.setParam(l, 0, 'segments', 7.6, V); assert.equal(l[0].p.segments, 8, 'làm tròn theo bước');
  l = P.setParam(l, 0, 'segments', 99, V); assert.equal(l[0].p.segments, 16, 'kẹp max');
  l = P.setParam(l, 0, 'segments', 6, V); assert.equal(l[0].p, undefined, 'về mặc định -> gỡ khoá p');
  l = P.setParam(l, 0, 'zoom', 2, V); l = P.setParam(l, 0, 'angle', -45, V);
  assert.deepEqual(l[0].p, { zoom: 2, angle: -45 }, 'nhiều khoá');
  assert.deepEqual(P.resetParam(l, 0, 'zoom', V)[0].p, { angle: -45 }, '↺ một khoá'); assert.equal(P.resetAll(l, 0, V)[0].p, undefined, '↺ cả hiệu ứng');
  assert.deepEqual(P.setParam(l, 0, 'khongco', 1, V), l, 'khoá lạ = không đổi'); assert.deepEqual(P.setParam(l, 0, 'zoom', NaN, V), l, 'NaN = không đổi');
  const ps = P.paramsOf(l[0], V); assert.equal(ps.length, V.get('kaleido').params.length, 'đủ tham số');
  assert.ok(ps.find(q => q.key === 'zoom').value === 2 && !ps.find(q => q.key === 'zoom').isDef && ps.find(q => q.key === 'segments').isDef, 'giá trị + cờ mặc định');
  assert.equal(P.fmt(seg, 6), '6'); assert.equal(P.fmt(sp, 0.5), '0,50'); assert.equal(P.fmt(V.get('twirl').params[0], -0.0001), '0', 'không hiện −0');
  assert.deepEqual(P.paramsOf({ id: 'khongco' }, V), [], 'id lạ: không tham số');
}
// 5) nút V
{
  const e = P.vState([], V); assert.equal(e.text, 'V'); assert.equal(e.title, 'Video FX: chưa có hiệu ứng – bấm để thêm', 'tooltip đúng chữ plan'); assert.equal(e.on, false);
  const s = P.vState([{ id: 'sepia' }, { id: 'twirl', on: false }], V);
  assert.equal(s.text, 'V2'); assert.ok(s.on && /2\/4/.test(s.title) && /Nâu cổ điển/.test(s.title) && /Xoáy – tắt/.test(s.title), 'tooltip liệt kê');
  assert.equal(P.vState([{ id: 'sepia', on: false }], V).on, false, 'tắt hết = không sáng');
  assert.equal(P.vState([{ id: 'zz' }], V).on, false, 'id chưa đăng ký không tính là đang chạy');
}
// 6) mọi thao tác ra dữ liệu mà kmix nhận được (normList ổn định)
{
  let l = [];
  for (const id of ['ripple', 'colorize', 'fisheye']) l = P.add(l, id, V).list;
  l = P.setParam(l, 1, 'hue', 123.4, V); l = P.toggle(l, 2, V); l = P.move(l, 2, -1, V);
  assert.deepEqual(V.normList(l), l, 'đã chuẩn hoá');
  assert.equal(P.fold('Đường HẦM'), 'duong ham');
}
console.log('vfx-panel-core-test: OK');
