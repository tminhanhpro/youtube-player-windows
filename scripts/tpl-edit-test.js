'use strict';
// GĐ16.7a/b — phần thuần của trình soạn Template (renderer/tpl-edit.js): chọn lớp bằng chuột, nhãn lớp; Templates.resolveDraft; nối dây main ↔ cửa sổ.
const assert = require('assert'), fs = require('fs'), path = require('path');
const E = require('../renderer/tpl-edit');
const { Templates } = require('../main/templates');

const R = (l, t, w, h) => ({ l, t, w, h });
const frame = { id: 'f', type: 'shape', shape: 'frame', strokeW: 0.35, rect: R(5, 5, 90, 90) };
const text = { id: 't', type: 'text', rect: R(30, 40, 40, 10) };
const line = { id: 'ln', type: 'shape', shape: 'line', strokeW: 0.2, rect: R(30, 70, 40, 0.3) };
const items = [frame, text, line];

// 1) bấm vào lớp trên cùng; bấm vào chỗ trống -> null
assert.equal(E.hitTest(items, 50, 45), 't', 'bấm giữa chữ -> chọn chữ (nằm trên khung)');
assert.equal(E.hitTest(items, 50, 20), null, 'bấm trong ruột khung rỗng, không có gì -> null (bấm xuyên khung)');
assert.equal(E.hitTest(items, 2, 2), null, 'bấm ngoài khung -> null');
// 2) khung viền chỉ trúng ở cạnh
assert.equal(E.hitTest(items, 5.1, 50), 'f', 'bấm sát cạnh trái khung -> chọn khung');
assert.equal(E.hitTest(items, 50, 5.3), 'f', 'bấm sát cạnh trên khung -> chọn khung');
assert.equal(E.hitTest(items, 94.9, 94.8), 'f', 'bấm sát góc dưới phải -> chọn khung');
assert.equal(E.hitTest(items, 5 + 3, 50), null, 'cách cạnh 3% chiều rộng thì đã vào ruột khung');
// 3) đường kẻ mảnh có dung sai, nhưng không rộng quá
assert.equal(E.hitTest(items, 50, 70.15 + 0.8), 'ln', 'bấm lệch 0,8% khỏi đường kẻ vẫn trúng');
assert.equal(E.hitTest(items, 50, 70.15 + 2.5), null, 'lệch 2,5% thì không');
// 4) lớp sau (trên cùng) thắng khi chồng nhau; hộp rỗng bị bỏ qua
const a = { id: 'a', type: 'shape', shape: 'rect', rect: R(10, 10, 30, 30) }, b = { id: 'b', type: 'shape', shape: 'ellipse', rect: R(20, 20, 30, 30) };
assert.equal(E.hitTest([a, b], 25, 25), 'b', 'chồng nhau: lớp vẽ sau nằm trên');
assert.equal(E.hitTest([b, a], 25, 25), 'a');
assert.equal(E.hitTest([a, { id: 'z', type: 'text', rect: R(0, 0, 0, 0) }], 5, 5), null, 'hộp 0×0 không bao giờ trúng');
assert.equal(E.hitTest([a, { id: 'z', type: 'text', rect: R(0, 0, 100, 100) }], 25, 25), 'z', 'lớp trên che hết thì thắng');
// 5) đầu vào sai không văng lỗi
for (const bad of [null, undefined, {}, 'x', [null], [{}], [{ id: 'q', rect: null }]]) assert.equal(E.hitTest(bad, 10, 10), null, 'đầu vào sai -> null');
assert.equal(E.hitTest(items, NaN, 10), null); assert.equal(E.hitTest(items, 10, Infinity), null);
// 6) khung quá nhỏ (ruột âm) vẫn bấm được ở mọi chỗ trong hộp
assert.equal(E.hitTest([{ id: 'tiny', type: 'shape', shape: 'frame', strokeW: 0.3, rect: R(10, 10, 1, 1.2) }], 10.4, 10.6), 'tiny', 'khung rất nhỏ: không có ruột -> mọi điểm là cạnh');
console.log('16.7a hitTest (chữ, khung viền, đường kẻ, chồng lớp, đầu vào sai): đạt');

// 7) nhãn lớp
assert.equal(E.labelOf({ type: 'text', text: 'LỄ VU QUY' }), 'LỄ VU QUY');
assert.equal(E.labelOf({ type: 'text', text: '{chuRe} & {coDau}\n  {gio}' }, 40), '{chuRe} & {coDau} {gio}', 'xuống dòng + khoảng trắng gộp thành một');
const long = E.labelOf({ type: 'text', text: 'Trân trọng kính mời quý khách đến dự lễ cưới của chúng tôi' });
assert.equal(long.length, 22); assert.ok(long.endsWith('…'), 'dài quá thì cắt và có …');
assert.equal(E.labelOf({ type: 'text', text: 'Trân trọng kính mời quý khách đến dự lễ cưới' }, 40).length, 40, 'cắt theo độ dài truyền vào');
assert.equal(E.labelOf({ type: 'text', text: '   ' }), '(chữ trống)');
for (const [s, n] of Object.entries(E.SHAPE_NAME)) assert.equal(E.labelOf({ type: 'shape', shape: s }), n);
assert.equal(E.labelOf({ type: 'shape', shape: 'lạ' }), 'Hình'); assert.equal(E.labelOf(null), '(lớp trống)');
assert.equal(E.iconOf({ type: 'text' }), 'T'); assert.equal(E.iconOf({ type: 'shape' }), '▭');
console.log('16.7a nhãn lớp: đạt');

// 8) resolveDraft: mẫu đang soạn dở được điền chữ mà KHÔNG sửa bản nháp; mẫu hỏng -> null
const mem = (init) => { const m = Object.assign({}, init); return { get: (k, d) => (m[k] === undefined ? d : m[k]), set: (k, v) => { m[k] = JSON.parse(JSON.stringify(v)); } }; };
const T = new Templates(mem({ tplEvent: { chuRe: 'Thành Đạt', coDau: 'Ngọc Quyên', ngay: '2026-12-20' } }));
const draft = T.get('vuquy-do-hy'), before = JSON.stringify(draft);
const filled = T.resolveDraft(draft), all = JSON.stringify(filled);
assert.ok(all.includes('Thành Đạt & Ngọc Quyên'), 'chỗ trống được điền');
assert.ok(!all.includes('{chuRe}'), 'không còn chỗ trống chưa điền');
assert.equal(JSON.stringify(draft), before, 'bản nháp không bị sửa');
assert.equal(T.resolveDraft({ id: 'x', scenes: [] }), null); assert.equal(T.resolveDraft(null), null);
const drafted = JSON.parse(before); drafted.scenes[0].layers.push({ id: 'zz', type: 'text', text: 'Chữ mới thêm {loiChuc}', hideIfEmpty: true });
assert.ok(!JSON.stringify(T.resolveDraft(drafted)).includes('Chữ mới thêm'), 'lớp mới thêm cũng theo luật hideIfEmpty');
console.log('16.7a resolveDraft: đạt');

// 9) nối dây: cửa sổ soạn gọi đúng lệnh có ở main; file tải đủ; dashboard có mục mở cửa sổ
const root = path.join(__dirname, '..');
const mainJs = fs.readFileSync(path.join(root, 'main', 'main.js'), 'utf8'), html = fs.readFileSync(path.join(root, 'renderer', 'tpl-editor.html'), 'utf8');
const edJs = fs.readFileSync(path.join(root, 'renderer', 'tpl-editor.js'), 'utf8');
for (const m of new Set([...edJs.matchAll(/bridge\.call\('(\w+)'/g)].map(x => x[1]))) assert.ok(new RegExp('\\b' + m + ':\\s').test(mainJs), 'main.js thiếu lệnh ' + m + ' mà tpl-editor.js gọi');
assert.ok(/tplEditorOpen:\s*\(\)\s*=>\s*openTplEditor\(\)/.test(mainJs), 'có lệnh mở cửa sổ');
assert.ok(/\/ui\/tpl-editor\.html/.test(mainJs), 'cửa sổ nạp đúng trang');
for (const s of [...html.matchAll(/<script src="([^"]+)"/g)].map(x => x[1])) assert.ok(fs.existsSync(path.join(root, 'renderer', s)), 'thiếu file ' + s);
assert.ok(!/innerHTML|insertAdjacentHTML|eval\(/.test(edJs), 'trình soạn không dựng HTML từ chữ của mẫu');
assert.ok(/id="ledTplEdit"/.test(fs.readFileSync(path.join(root, 'renderer', 'dashboard.html'), 'utf8')), 'dashboard có mục Soạn mẫu Template');
console.log('16.7a nối dây main ↔ cửa sổ soạn, không innerHTML: đạt');

// ================================================================ 16.7b — kéo dời, đổi cỡ, sửa chữ
const near = (a, b, tol, msg) => assert.ok(Math.abs(a - b) <= tol, msg + ' (được ' + a + ', mong ' + b + ')');

// 10) snap
assert.deepEqual(E.snap(50.5, [50]), { v: 50, snapped: true }); assert.deepEqual(E.snap(51.5, [50]), { v: 51.5, snapped: false });
assert.deepEqual(E.snap(10, []), { v: 10, snapped: false }); assert.deepEqual(E.snap(10, null), { v: 10, snapped: false });

// 11) moveTo: dời đúng quãng, tâm luôn trong khung, dính đường giữa, tắt dính được, số lạ không làm hỏng
let m = E.moveTo({ x: 30, y: 20 }, 10, 5, true);
assert.deepEqual([m.x, m.y, m.snapX, m.snapY], [40, 25, false, false], 'dời 10%/5%');
m = E.moveTo({ x: 30, y: 20 }, 20.4, 0, true); assert.equal(m.x, 50, 'lại gần giữa (50,4) thì dính 50'); assert.ok(m.snapX && !m.snapY);
m = E.moveTo({ x: 30, y: 20 }, 20.4, 0, false); assert.equal(m.x, 50.4, 'snapOn=false: không dính'); assert.ok(!m.snapX);
m = E.moveTo({ x: 90, y: 5 }, 50, -50, true); assert.deepEqual([m.x, m.y], [100, 0], 'kẹp trong khung 0–100');
m = E.moveTo({}, 0, 0, false); assert.deepEqual([m.x, m.y], [50, 50], 'lớp chưa có x,y -> mặc định 50,50 như bộ vẽ');
m = E.moveTo({ x: 'abc', y: null }, NaN, undefined, false); assert.deepEqual([m.x, m.y], [50, 50], 'số hỏng -> mặc định');
m = E.moveTo({ x: 33.33, y: 12.34 }, 0.04, 0.04, false); assert.deepEqual([m.x, m.y], [33.4, 12.4], 'làm tròn 0,1%');
assert.deepEqual(E.moveTo(null, 5, 5, false).x, 55, 'layer null không văng lỗi');
console.log('16.7b dời lớp (đúng quãng, kẹp trong khung, dính đường giữa, Alt tắt dính): đạt');

// 12) canResize / handlesFor
assert.equal(E.canResize({ type: 'text' }), true); assert.equal(E.canResize({ rotate: 0 }), true); assert.equal(E.canResize({ rotate: 360 }), true);
assert.equal(E.canResize({ rotate: 90 }), false); assert.equal(E.canResize({ rotate: -12 }), false); assert.equal(E.canResize(null), false);
assert.deepEqual(E.handlesFor({ type: 'text' }).sort(), E.HANDLES.slice().sort(), 'chữ: đủ 8 chấm');
assert.deepEqual(E.handlesFor({ type: 'shape', shape: 'line' }).sort(), ['e', 'w'], 'đường kẻ: chỉ trái/phải');
assert.deepEqual(E.handlesFor({ type: 'shape', shape: 'ellipse', rotate: 8 }), [], 'lớp xoay: không chấm');
assert.deepEqual(E.handlesFor(null), []);

// 12b) handlesShown: hộp nhỏ trên màn hình thì bớt chấm để không che thân lớp
assert.equal(E.handlesShown({ type: 'text' }, 400, 200).length, 8, 'hộp to: đủ 8 chấm');
assert.deepEqual(E.handlesShown({ type: 'text' }, 400, 15).sort(), ['ne', 'nw', 'se', 'sw'], 'chữ thấp 15px: chỉ 4 chấm góc (chấm giữa cạnh chồng lên chấm góc)');
assert.deepEqual(E.handlesShown({ type: 'text' }, 400, 27).sort(), ['e', 'ne', 'nw', 'se', 'sw', 'w'], 'cao 27px: bỏ trên/dưới, còn trái/phải + 4 góc');
assert.deepEqual(E.handlesShown({ type: 'shape', shape: 'rect' }, 20, 200).sort(), ['ne', 'nw', 'se', 'sw'], 'hộp hẹp 20px: chỉ 4 chấm góc');
assert.deepEqual(E.handlesShown({ type: 'shape', shape: 'rect' }, 27, 200).sort(), ['n', 'ne', 'nw', 's', 'se', 'sw'], 'hộp hẹp 27px: bỏ trái/phải, còn trên/dưới + 4 góc');
assert.deepEqual(E.handlesShown({ type: 'shape', shape: 'diamond' }, 8, 16), [], 'hình nhỏ xíu: không chấm');
assert.deepEqual(E.handlesShown({ type: 'shape', shape: 'line' }, 120, 1).sort(), ['e', 'w'], 'đường kẻ dài: vẫn có chấm trái/phải');
assert.deepEqual(E.handlesShown({ type: 'text', rotate: 5 }, 400, 200), [], 'lớp xoay: không chấm'); assert.deepEqual(E.handlesShown({ type: 'text' }, NaN, NaN), []);

// 13) resizeRect: cạnh đối diện đứng yên, có mức tối thiểu, không ra ngoài khung
const R0 = R(30, 40, 40, 20);
let r = E.resizeRect('se', R0, 10, 5, 1, 0.5); assert.deepEqual([r.l, r.t, r.w, r.h], [30, 40, 50, 25], 'kéo góc dưới phải');
r = E.resizeRect('nw', R0, -5, -5, 1, 0.5); assert.deepEqual([r.l, r.t, r.w, r.h], [25, 35, 45, 25], 'kéo góc trên trái: góc dưới phải đứng yên');
r = E.resizeRect('e', R0, -100, 99, 1, 0.5); near(r.w, 1, 1e-9, 'kéo cạnh phải quá tay -> dừng ở mức tối thiểu'); assert.equal(r.l, 30); assert.equal(r.h, 20, 'cạnh phải không đổi chiều cao');
r = E.resizeRect('w', R0, 100, 0, 1, 0.5); near(r.l + r.w, 70, 1e-9, 'kéo cạnh trái quá tay: cạnh phải đứng yên'); near(r.w, 1, 1e-9, 'không nhỏ hơn tối thiểu');
r = E.resizeRect('s', R0, 0, 500, 1, 0.5); near(r.t + r.h, 100, 1e-9, 'không ra khỏi đáy khung');
r = E.resizeRect('n', R0, 0, -500, 1, 0.5); assert.equal(r.t, 0, 'không ra khỏi đỉnh khung');

// 14) resizePatch — hình
const rect = { type: 'shape', shape: 'rect', x: 50, y: 50, w: 40, h: 20 }, rr0 = R(30, 40, 40, 20);
let p = E.resizePatch(rect, 'se', rr0, 10, 5);
assert.deepEqual(p.patch, { x: 55, y: 52.5, w: 50, h: 25 }, 'hình: tâm, w, h cập nhật; góc trên trái đứng yên'); assert.deepEqual(p.rect, { l: 30, t: 40, w: 50, h: 25 });
p = E.resizePatch(rect, 'w', rr0, 10, 77); assert.deepEqual(p.patch, { x: 55, y: 50, w: 30, h: 20 }, 'cạnh trái: dy bị bỏ qua, chiều cao giữ');
const ln7 = { type: 'shape', shape: 'line', x: 50, y: 25, w: 16, h: 0.2 };
p = E.resizePatch(ln7, 'e', R(42, 24.9, 16, 0.2), 4, 3); assert.deepEqual(p.patch, { x: 52, y: 25, w: 20 }, 'đường kẻ: chỉ w và x, không có h');
assert.ok(!('h' in p.patch), 'đường kẻ không đổi h (độ dày nét)');
assert.equal(E.resizePatch(ln7, 'n', R(42, 24.9, 16, 0.2), 0, 3), null, 'đường kẻ không có chấm trên/dưới');
assert.equal(E.resizePatch({ type: 'shape', shape: 'ellipse', rotate: 8, w: 10, h: 10 }, 'se', R(10, 10, 10, 10), 1, 1), null, 'lớp xoay -> null');
assert.equal(E.resizePatch(rect, 'xx', rr0, 1, 1), null, 'chấm lạ -> null'); assert.equal(E.resizePatch(null, 'se', rr0, 1, 1), null); assert.equal(E.resizePatch(rect, 'se', null, 1, 1), null);

// 15) resizePatch — chữ: cạnh trái/phải đổi w, cạnh trên/dưới đổi cỡ chữ, góc đổi cả hai cùng tỉ lệ
const tx = { type: 'text', x: 50, y: 50, w: 40, size: 5 }, tr0 = R(30, 45, 40, 10);
p = E.resizePatch(tx, 'e', tr0, 10, 99); assert.deepEqual(p.patch, { x: 55, y: 50, w: 50, size: 5 }, 'chữ: kéo cạnh phải -> khung chữ rộng ra, cỡ chữ giữ, cạnh trái đứng yên');
p = E.resizePatch(tx, 'w', tr0, -10, 0); assert.deepEqual(p.patch, { x: 45, y: 50, w: 50, size: 5 }, 'kéo cạnh trái: cạnh phải đứng yên');
p = E.resizePatch(tx, 's', tr0, 0, 5); assert.equal(p.patch.size, 7.5, 'chữ: kéo cạnh dưới 5/10 -> cỡ ×1,5'); assert.equal(p.patch.w, 40, 'w giữ'); assert.equal(p.patch.y, 52.5, 'cạnh trên đứng yên (y=45) -> tâm = 45 + 15/2 = 52,5');
p = E.resizePatch(tx, 'se', tr0, 8, 4); assert.equal(p.patch.size, 6.5, 'góc: tỉ lệ trung bình (1,2 và 1,4 -> 1,3)'); assert.equal(p.patch.w, 52);
p = E.resizePatch(tx, 'e', tr0, -100, 0); near(p.patch.w, 5, 1e-9, 'chữ không hẹp hơn 5%');
p = E.resizePatch({ type: 'text', x: 50, y: 50, w: 90, size: 30 }, 'se', R(5, 40, 90, 30), 100, 100); assert.ok(p.patch.size <= 40 && p.patch.w <= 100, 'chữ không quá 40% cỡ, w không quá 100%');
p = E.resizePatch({ type: 'text', x: 50, y: 50, w: 40, size: 5 }, 'n', tr0, 0, 500); assert.ok(p.patch.size >= 0.5, 'cỡ chữ không nhỏ hơn 0,5');
p = E.resizePatch({ type: 'text', x: 50, y: 50 }, 'e', tr0, 5, 0); assert.equal(p.patch.size, 4, 'chữ thiếu size/w -> mặc định như bộ vẽ (4 và 80)');
for (const v of Object.values(E.resizePatch(tx, 'se', tr0, 3.3333, 2.7777).patch)) assert.ok(Math.abs(v * 100 - Math.round(v * 100)) < 1e-6, 'số lưu gọn (≤ 2 số lẻ)');
console.log('16.7b đổi cỡ (hình, đường kẻ, chữ; tối thiểu/tối đa; lớp xoay): đạt');

// 16) cleanText
assert.equal(E.cleanText('  Chữ   mới  '), 'Chữ mới', 'gộp khoảng trắng, cắt hai đầu');
assert.equal(E.cleanText('a\r\n\r\n b \n\n c'), 'a\nb\nc', 'bỏ \\r, bỏ dòng trống');
assert.equal(E.cleanText('1\n2\n3\n4\n5\n6'), '1\n2\n3\n4', 'tối đa 4 dòng (như main/templates.js)');
assert.equal(E.cleanText('x'.repeat(300)).length, 120, 'mỗi dòng ≤ 120 ký tự');
assert.equal(E.cleanText('  \n \t '), null, 'hết sạch chữ -> null'); assert.equal(E.cleanText(null), null); assert.equal(E.cleanText(undefined), null);
assert.equal(E.cleanText('a\u0000b\u0007c'), 'abc', 'bỏ ký tự điều khiển');
assert.equal(E.cleanText('{chuRe} & {coDau}'), '{chuRe} & {coDau}', 'chỗ trống {…} giữ nguyên');
assert.equal(E.cleanText('LỄ VU QUY — Trần Thị Thu Hà'), 'LỄ VU QUY — Trần Thị Thu Hà', 'dấu tiếng Việt giữ nguyên');
const T2 = require('../main/templates'); assert.equal(E.MAX_LINE, T2.MAX_LINE); assert.equal(E.MAX_LINES, T2.MAX_LINES, 'giới hạn trình soạn trùng giới hạn main');
console.log('16.7b làm sạch chữ khi sửa (khớp giới hạn main/templates.js): đạt');

// 17) bản vá luôn qua được kiểm tra của main: mẫu có sẵn, kéo đủ kiểu, vẫn "hợp lệ"
{
  const Tm = new Templates((() => { const mm = {}; return { get: (k, d) => (mm[k] === undefined ? d : mm[k]), set: (k, v) => { mm[k] = JSON.parse(JSON.stringify(v)); } }; })());
  const t = Tm.get('vuquy-do-hy'); let n = 0;
  for (const l of t.scenes[0].layers) {
    const r0 = R(10, 10, 30, 10);
    const patches = [E.moveTo(l, 7, -3, true), (E.resizePatch(l, 'se', r0, 3, 2) || {}).patch, (E.resizePatch(l, 'w', r0, -3, 0) || {}).patch].filter(Boolean);
    for (const pt of patches) { Object.assign(l, pt); n++; }
  }
  assert.ok(n > 20, 'đã áp nhiều bản vá'); const { problems } = require('../main/templates'); assert.deepEqual(problems(t), [], 'mẫu sau khi kéo vẫn hợp lệ');
}
console.log('16.7b mẫu sau khi dời/đổi cỡ vẫn qua kiểm tra dữ liệu của main: đạt');

// ================================================================ 16.7c — phím mũi tên, thứ tự lớp, nhân bản, xoá
const px = (a, b) => ({ x: a * 100 / 1920, y: b * 100 / 1080 });

// 13) nudge: 1 px / 10 px (Shift) trên khung 1920×1080, kẹp trong khung, phím lạ -> null
let n1 = E.nudge({ x: 50, y: 50 }, 'ArrowRight', false);
near(n1.x - 50, px(1, 0).x, 0.001, 'phải 1 px = 0,052% chiều rộng'); assert.equal(n1.y, 50, 'phải: y đứng yên');
n1 = E.nudge({ x: 50, y: 50 }, 'ArrowLeft', true); near(50 - n1.x, px(10, 0).x, 0.001, 'Shift+trái = 10 px'); assert.equal(n1.y, 50);
n1 = E.nudge({ x: 50, y: 50 }, 'ArrowDown', false); near(n1.y - 50, px(0, 1).y, 0.001, 'xuống 1 px = 0,093% chiều cao'); assert.equal(n1.x, 50);
n1 = E.nudge({ x: 50, y: 50 }, 'ArrowUp', true); near(50 - n1.y, px(0, 10).y, 0.001, 'Shift+lên = 10 px'); assert.equal(n1.x, 50);
n1 = E.nudge({ x: 0, y: 100 }, 'ArrowLeft', true); assert.deepEqual(n1, { x: 0, y: 100 }, 'ở mép trái: đứng yên');
n1 = E.nudge({ x: 99.99, y: 99.99 }, 'ArrowRight', true); assert.equal(n1.x, 100, 'kẹp ở mép phải 100'); n1 = E.nudge({ x: 3, y: 0.02 }, 'ArrowUp', true); assert.equal(n1.y, 0, 'kẹp ở mép trên 0');
for (const k of ['a', 'Enter', 'Delete', ' ', 'arrowleft', 'Home', '', null, undefined, 'toString', '__proto__', 'constructor']) assert.equal(E.nudge({ x: 1, y: 1 }, k, false), null, 'phím không phải mũi tên -> null: ' + k);
n1 = E.nudge({}, 'ArrowRight', false); near(n1.x, 50 + px(1, 0).x, 0.001, 'lớp chưa có x,y -> mặc định 50,50'); n1 = E.nudge(null, 'ArrowDown', false); near(n1.y, 50 + px(0, 1).y, 0.001, 'layer null không văng lỗi');
n1 = E.nudge({ x: 'abc', y: null }, 'ArrowLeft', false); near(n1.x, 50 - px(1, 0).x, 0.001, 'số hỏng -> mặc định');
// bấm đủ 1920 lần sang phải thì đi hết bề rộng khung (1 px = 1 điểm ảnh thật, không bị làm tròn nuốt mất)
{ const l = { x: 0, y: 50 }; for (let i = 0; i < 960; i++) l.x = E.nudge(l, 'ArrowRight', false).x; near(l.x, 50, 0.1, '960 lần bấm = nửa bề rộng khung (không bị trôi do làm tròn)'); }
{ const l = { x: 50, y: 50 }; for (let i = 0; i < 100; i++) l.y = E.nudge(l, 'ArrowDown', false).y; near(l.y, 50 + 100 * 100 / 1080, 0.05, '100 lần bấm xuống = 100 px'); }
console.log('16.7c mũi tên dời 1 px / Shift 10 px (kẹp trong khung, phím lạ, số hỏng): đạt');

// 14) reorder
const L5 = ['a', 'b', 'c', 'd', 'e'].map(id => ({ id }));
const ids = r => r.layers.map(l => l.id).join('');
let ro = E.reorder(L5, 'c', 'up'); assert.equal(ids(ro), 'abdce'); assert.equal(ro.index, 3); assert.equal(ro.moved, true);
ro = E.reorder(L5, 'c', 'down'); assert.equal(ids(ro), 'acbde'); assert.equal(ro.index, 1);
ro = E.reorder(L5, 'c', 'top'); assert.equal(ids(ro), 'abdec'); assert.equal(ro.index, 4);
ro = E.reorder(L5, 'c', 'bottom'); assert.equal(ids(ro), 'cabde'); assert.equal(ro.index, 0);
ro = E.reorder(L5, 'e', 'up'); assert.equal(ro.moved, false, 'đã ở trên cùng'); assert.equal(ids(ro), 'abcde'); ro = E.reorder(L5, 'e', 'top'); assert.equal(ro.moved, false);
ro = E.reorder(L5, 'a', 'down'); assert.equal(ro.moved, false, 'đã ở dưới cùng'); ro = E.reorder(L5, 'a', 'bottom'); assert.equal(ro.moved, false);
ro = E.reorder(L5, 'zz', 'up'); assert.deepEqual([ro.moved, ro.index], [false, -1], 'không thấy lớp'); ro = E.reorder(L5, 'c', 'lạ'); assert.equal(ro.moved, false, 'cách chuyển lạ -> không đổi');
assert.equal(L5.map(l => l.id).join(''), 'abcde', 'mảng gốc không bị sửa'); assert.notEqual(E.reorder(L5, 'c', 'up').layers, L5, 'trả mảng mới');
ro = E.reorder([{ id: 'only' }], 'only', 'up'); assert.equal(ro.moved, false); ro = E.reorder(null, 'a', 'up'); assert.deepEqual(ro.layers, []); assert.equal(ro.moved, false);
console.log('16.7c thứ tự lớp (lên/xuống/trên cùng/dưới cùng, đã ở đầu/cuối, mảng gốc nguyên vẹn): đạt');

// 15) id lớp mới + nhân bản
assert.equal(E.newLayerId(['t1', 't2'], 't2'), 't3', 'tăng số cuối'); assert.equal(E.newLayerId(['t1'], 't1'), 't2'); assert.equal(E.newLayerId(['t2'], 't1'), 't3', 'bỏ qua số đã dùng');
assert.equal(E.newLayerId(new Set(['f2', 'f3', 'f4']), 'f1'), 'f5'); assert.equal(E.newLayerId([], 'abc'), 'abc2', 'gốc không có số'); assert.equal(E.newLayerId([], ''), 'l2'); assert.equal(E.newLayerId([], null), 'l2');
assert.equal(E.newLayerId([], 'có dấu ✓'), 'cdu2', 'bỏ ký tự không hợp lệ'); assert.equal(E.newLayerId(null, 'x9'), 'x2');
{ const long = E.newLayerId(['x'.repeat(20)], 'x'.repeat(20)); assert.ok(/^[A-Za-z0-9_-]{1,20}$/.test(long), 'id dài vẫn ≤ 20 ký tự: ' + long); }
{ const used = new Set(); for (let i = 0; i < 40; i++) { const id = E.newLayerId(used, 't1'); assert.ok(!used.has(id)); used.add(id); } assert.equal(used.size, 40, '40 lần sinh id đều khác nhau'); }
const orig = { id: 't2', type: 'text', text: 'A\nB', x: 50, y: 31, w: 80, size: 5, color: '#e6c675', hideIfEmpty: true };
const cp = E.duplicateLayer(orig, ['t1', 't2']);
assert.equal(cp.id, 't3'); assert.equal(cp.text, 'A\nB'); assert.equal(cp.color, '#e6c675'); assert.equal(cp.hideIfEmpty, true); assert.equal(cp.size, 5);
near(cp.x - 50, px(10, 0).x, 0.001, 'bản sao dời 10 px sang phải'); near(cp.y - 31, px(0, 10).y, 0.001, '… và 10 px xuống'); assert.deepEqual(orig, { id: 't2', type: 'text', text: 'A\nB', x: 50, y: 31, w: 80, size: 5, color: '#e6c675', hideIfEmpty: true }, 'lớp gốc không đổi');
cp.text = 'sửa bản sao'; assert.equal(orig.text, 'A\nB', 'bản sao không dùng chung dữ liệu với bản gốc');
{ const e = E.duplicateLayer({ id: 'q', type: 'shape', shape: 'rect', x: 99.9, y: 99.95 }, []); assert.ok(e.x < 99.9 && e.y < 99.95, 'sát mép dưới-phải thì dời ngược lại (để thấy bản sao)'); assert.ok(e.x >= 0 && e.y >= 0); }
{ const e = E.duplicateLayer({ id: 'q', type: 'shape', shape: 'rect' }, []); near(e.x, 50 + px(10, 0).x, 0.001, 'chưa có x,y -> tính từ 50,50'); }
assert.equal(E.duplicateLayer(null, []), null); assert.equal(E.duplicateLayer('x', []), null);
console.log('16.7c nhân bản (id mới hợp lệ, dời 10 px, không dùng chung dữ liệu, sát mép): đạt');

// 16) xoá + chọn lớp kế
let rm = E.removeLayer(L5, 'c'); assert.equal(ids(rm), 'abde'); assert.equal(rm.nextSel, 'b', 'xoá giữa -> chọn lớp ngay dưới'); assert.equal(rm.removed, true);
rm = E.removeLayer(L5, 'a'); assert.equal(ids(rm), 'bcde'); assert.equal(rm.nextSel, 'b', 'xoá lớp dưới cùng -> chọn lớp mới ở dưới cùng');
rm = E.removeLayer(L5, 'e'); assert.equal(ids(rm), 'abcd'); assert.equal(rm.nextSel, 'd', 'xoá lớp trên cùng -> chọn lớp trên cùng mới');
rm = E.removeLayer([{ id: 'x' }], 'x'); assert.deepEqual(rm.layers, []); assert.equal(rm.nextSel, null); assert.equal(rm.removed, true);
rm = E.removeLayer(L5, 'zz'); assert.equal(rm.removed, false); assert.equal(ids(rm), 'abcde'); assert.equal(rm.nextSel, null); assert.equal(E.removeLayer(null, 'a').removed, false);
assert.equal(L5.length, 5, 'mảng gốc không bị sửa');
console.log('16.7c xoá lớp (chọn lớp kế, lớp cuối cùng, không thấy): đạt');

// 17) đếm lớp cả mẫu + giới hạn của main
const vq2 = new Templates(mem({})).get('vuquy-do-hy');
assert.equal(E.countLayers(vq2), vq2.scenes.reduce((n, sc) => n + sc.layers.length, 0)); assert.equal(E.countLayers(null), 0); assert.equal(E.countLayers({ scenes: [null, {}, { layers: [1, 2] }] }), 2);
{ // làm một chuỗi thao tác hỗn hợp trên mẫu thật: kết quả vẫn qua kiểm tra dữ liệu của main
  const { problems, MAX_LAYERS } = require('../main/templates'), t = JSON.parse(JSON.stringify(vq2)), lay = t.scenes[0].layers;
  const c = E.duplicateLayer(lay.find(l => l.id === 't3'), new Set(lay.map(l => l.id))); lay.splice(lay.findIndex(l => l.id === 't3') + 1, 0, c);
  let r = E.reorder(lay, c.id, 'top'); t.scenes[0].layers = r.layers;
  for (const k of ['ArrowRight', 'ArrowDown', 'ArrowLeft']) Object.assign(t.scenes[0].layers.find(l => l.id === c.id), E.nudge(t.scenes[0].layers.find(l => l.id === c.id), k, true));
  r = E.removeLayer(t.scenes[0].layers, 't7'); t.scenes[0].layers = r.layers;
  assert.deepEqual(problems(t), [], 'mẫu sau nhân bản/đổi thứ tự/dời/xoá vẫn hợp lệ'); assert.ok(E.countLayers(t) <= MAX_LAYERS);
  assert.equal(MAX_LAYERS, 40, 'giao diện mặc định 40 khi chưa biết giới hạn (xem tpl-editor.js maxLayers)');
}
console.log('16.7c đếm lớp cả mẫu + chuỗi thao tác hỗn hợp vẫn qua kiểm tra của main: đạt');

// ================================================================ 16.7d — hoàn tác / làm lại
{
  const H = E.createHistory(50);
  assert.equal(H.limit, 50); assert.equal(E.HIST_LIMIT, 50); assert.equal(H.canUndo(), false); assert.equal(H.canRedo(), false); assert.equal(H.undo('x'), null, 'rỗng: không hoàn tác được'); assert.equal(H.redo('x'), null);
  // 18) hoàn tác / làm lại đi đúng chiều, đủ hai đầu
  H.record('s0', 'A', null, 0); H.record('s1', 'B', null, 10); H.record('s2', 'C', null, 20);       // trạng thái hiện tại là 's3'
  assert.deepEqual(H.sizes(), { undo: 3, redo: 0 }); assert.equal(H.nextUndoLabel(), 'C');
  let e = H.undo('s3'); assert.deepEqual(e, { state: 's2', label: 'C' }); assert.equal(H.nextRedoLabel(), 'C'); assert.equal(H.canRedo(), true);
  e = H.undo('s2'); assert.equal(e.state, 's1'); e = H.redo('s1'); assert.deepEqual(e, { state: 's2', label: 'B' }, 'làm lại trả đúng trạng thái sau khi sửa'); e = H.redo('s2'); assert.deepEqual(e, { state: 's3', label: 'C' });
  assert.equal(H.redo('s3'), null, 'hết làm lại'); assert.deepEqual(H.sizes(), { undo: 3, redo: 0 });
  e = H.undo('s3'); e = H.undo('s2'); e = H.undo('s1'); assert.equal(e.state, 's0'); assert.equal(H.undo('s0'), null, 'hết hoàn tác'); assert.deepEqual(H.sizes(), { undo: 0, redo: 3 });
  // 19) sửa mới sau khi hoàn tác thì mất "làm lại"
  H.record('s0', 'D', null, 100); assert.deepEqual(H.sizes(), { undo: 1, redo: 0 }, 'sửa mới xoá hàng làm lại'); assert.equal(H.canRedo(), false);
  // 20) gộp bước: cùng key, cách nhau ≤ 800ms -> một bước; khác key / quá hạn / sau hoàn tác -> bước mới
  const G = E.createHistory(50);
  assert.equal(G.record('a', 'dời', 'nudge:t1', 1000), true); assert.equal(G.record('b', 'dời', 'nudge:t1', 1030), false, 'gộp'); assert.equal(G.record('c', 'dời', 'nudge:t1', 1060), false, 'gộp tiếp');
  assert.deepEqual(G.sizes(), { undo: 1, redo: 0 }); assert.equal(G.undo('d').state, 'a', 'một lần hoàn tác về trước cả chuỗi phím');
  assert.equal(G.record('x', 'dời', 'nudge:t1', 1100), true, 'sau hoàn tác: không gộp vào bước cũ');
  assert.equal(G.record('y', 'dời', 'nudge:t2', 1110), true, 'khác lớp: bước mới'); assert.equal(G.record('z', 'dời', 'nudge:t2', 1110 + E.COALESCE_MS + 1), true, 'quá hạn: bước mới'); assert.equal(G.record('w', 'dời', 'nudge:t2', 1110 + E.COALESCE_MS + 1 + E.COALESCE_MS), false, 'đúng hạn thì còn gộp');
  assert.equal(G.record('v', 'xoá', null, 5000), true); assert.equal(G.record('u', 'xoá', null, 5001), true, 'không có key: không bao giờ gộp'); assert.equal(G.record('t', 'dời', 'nudge:t2', 5002), true); assert.equal(G.record('s', 'dời', 'nudge:t2', 5003), false);
  assert.equal(G.record('r', 'khác', 'k', 5004), true, 'đổi sang việc khác rồi quay lại không gộp lẻ'); assert.equal(G.record('q', 'dời', 'nudge:t2', 5005), true);
  { const R = E.createHistory(5); R.record('0', 'a', 'k', 0); R.undo('1'); assert.equal(R.canRedo(), true); R.record('0', 'b', 'k', 10); assert.equal(R.canRedo(), false, 'bước gộp cũng xoá hàng làm lại'); R.record('0', 'b', 'k', 20); assert.equal(R.canRedo(), false); }
  { const R = E.createHistory(5); R.record('0', 'a', 'k', 10); R.record('1', 'a', 'k', 5); assert.equal(R.sizes().undo, 2, 'đồng hồ lùi: không gộp'); }
  // 21) giới hạn 50 bước: quá thì bỏ bước cũ nhất
  const C = E.createHistory(50); for (let i = 0; i < 80; i++) C.record('s' + i, 'b' + i, null, i);
  assert.equal(C.sizes().undo, 50, 'chỉ giữ 50 bước'); let last = null, n = 0; for (let i = 80; ; i++) { const x = C.undo('now' + i); if (!x) break; last = x; n++; } assert.equal(n, 50); assert.equal(last.state, 's30', 'bước xa nhất là bước thứ 50 tính ngược (s30), s0…s29 đã bỏ');
  assert.equal(E.createHistory(0).limit, 50); assert.equal(E.createHistory(-3).limit, 50); assert.equal(E.createHistory(3).limit, 3); assert.equal(E.createHistory('x').limit, 50);
  const S3 = E.createHistory(3); for (let i = 0; i < 5; i++) S3.record('s' + i, 'b', null, i); assert.equal(S3.sizes().undo, 3);
  // 22) clear
  H.clear(); assert.deepEqual(H.sizes(), { undo: 0, redo: 0 }); assert.equal(H.nextUndoLabel(), ''); assert.equal(H.nextRedoLabel(), ''); assert.equal(H.record('q', 'l', 'k', 0), true);
  // 23) ảnh chụp là chuỗi: thay đổi bản nháp về sau không làm hỏng bước đã lưu
  const draft = { scenes: [{ layers: [{ id: 'a', x: 1 }] }] }, K = E.createHistory(5); K.record(JSON.stringify(draft.scenes), 'dời', null, 0); draft.scenes[0].layers[0].x = 99;
  assert.equal(JSON.parse(K.undo(JSON.stringify(draft.scenes)).state)[0].layers[0].x, 1, 'bước cũ giữ nguyên dữ liệu lúc chụp');
}
console.log('16.7d hoàn tác / làm lại (hai chiều, sửa mới xoá làm lại, gộp phím lặp, giới hạn 50 bước, clear): đạt');

console.log('tpl-edit-test: OK');
