'use strict';
// U10.1 (node) — kho «Thư viện Video & Nhóm» (main/medialib.js): chuẩn hoá dữ liệu thô, thêm (trùng/đủ trần/hỏng), 6 loại mục, nhóm CRUD,
// tìm KHÔNG DẤU tiếng Việt + lọc loại/nhóm + đếm, file mất + tìm lại theo tên trong thư mục, điểm cắt/phát kèm, bản sao không bị sửa, đầu vào rác không ném lỗi.
const assert = require('assert'), fs = require('fs'), os = require('os'), path = require('path');
const M = require('../main/medialib');

const abs = (...p) => path.join(os.tmpdir(), 'ml-fake', ...p);   // đường dẫn tuyệt đối giả (chưa cần có thật)
let seq = 0;
const ids = { newId: kind => (kind === 'group' ? 'g' : 'm') + 'ID' + String(++seq).padStart(4, '0') };
const V = (n, extra) => ({ type: 'video', file: abs(n + '.mp4'), ...(extra || {}) });

// 1) hằng số + kho rỗng
assert.strictEqual(M.MAX_ITEMS, 2000); assert.strictEqual(M.MAX_GROUPS, 50);
assert.deepStrictEqual(M.TYPES, ['video', 'image', 'fx', 'tpl', 'color', 'cam']);
assert.deepStrictEqual(M.empty(), { v: 1, items: [], groups: [] });

// 2) đầu vào rác không ném lỗi, luôn ra kho rỗng hợp lệ
for (const junk of [undefined, null, 0, 1, 'x', true, [], [1, 2], {}, { items: 'x', groups: 5 }, { items: [null, 1, 'a', [], {}], groups: [null, 2, {}] }, { items: [{ __proto__: null, type: 'video' }] }]) {
  assert.deepStrictEqual(M.normalize(junk), M.empty(), 'rác -> rỗng: ' + JSON.stringify(junk));
}
assert.doesNotThrow(() => M.search(null, null)); assert.doesNotThrow(() => M.counts(undefined)); assert.doesNotThrow(() => M.add(null, null));
assert.doesNotThrow(() => M.remove(null, null)); assert.doesNotThrow(() => M.update(null, null, null)); assert.doesNotThrow(() => M.groupAdd(null, null));
assert.doesNotThrow(() => M.setGroup(null, null, null)); assert.doesNotThrow(() => M.relink(null, null, {})); assert.doesNotThrow(() => M.annotate(null));
assert.strictEqual(M.add(M.empty(), null).reason, 'INVALID');

// 3) thêm 6 loại mục; tên mặc định; dữ liệu hỏng bị từ chối
let lib = M.empty();
let r = M.add(lib, V('Nen Cuoi', { duration: 123.456 }), ids); assert.strictEqual(r.reason, null); lib = r.lib;
assert.strictEqual(r.item.type, 'video'); assert.strictEqual(r.item.name, 'Nen Cuoi', 'tên mặc định = tên file bỏ đuôi'); assert.strictEqual(r.item.duration, 123.46);
assert.ok(/^m[A-Za-z0-9_-]{4,14}$/.test(r.item.id));
r = M.add(lib, { type: 'image', file: abs('Logo.PNG'), name: '  Logo   công ty  ' }, ids); assert.strictEqual(r.reason, null); lib = r.lib;
assert.strictEqual(r.item.name, 'Logo công ty', 'tên được gọn khoảng trắng'); assert.strictEqual(r.item.duration, undefined, 'ảnh không có thời lượng');
r = M.add(lib, { type: 'fx', fxId: 'bokeh-1' }, ids); assert.strictEqual(r.reason, null); assert.strictEqual(r.item.name, 'bokeh-1'); lib = r.lib;
r = M.add(lib, { type: 'tpl', tplId: 'thanh-hon-01', name: 'Thành hôn 01' }, ids); assert.strictEqual(r.reason, null); lib = r.lib;
r = M.add(lib, { type: 'color', color: '#F80' }, ids); assert.strictEqual(r.reason, null); assert.strictEqual(r.item.color, '#ff8800', '#rgb nở thành #rrggbb chữ thường'); lib = r.lib;
r = M.add(lib, { type: 'cam', deviceId: 'abc123DEF:45', name: 'Camera hội trường' }, ids); assert.strictEqual(r.reason, null); lib = r.lib;
assert.strictEqual(lib.items.length, 6);
const bad = [
  { type: 'video', file: 'relative/a.mp4' }, { type: 'video', file: abs('a.txt') }, { type: 'video', file: abs('a.png') }, { type: 'image', file: abs('a.mp4') },
  { type: 'video' }, { type: 'fx', fxId: '' }, { type: 'fx', fxId: 'a b' }, { type: 'fx', fxId: '../x' }, { type: 'tpl', tplId: 'x'.repeat(41) },
  { type: 'color', color: 'red' }, { type: 'color', color: '#12345' }, { type: 'color' }, { type: 'cam', deviceId: 'a b' }, { type: 'cam', deviceId: '' }, { type: 'audio', file: abs('a.mp3') }, { type: 5 }, 'video', null
];
for (const b of bad) assert.strictEqual(M.add(lib, b, ids).reason, 'INVALID', 'phải bị từ chối: ' + JSON.stringify(b));
assert.strictEqual(lib.items.length, 6, 'mục hỏng không lọt vào kho');

// 4) trùng: cùng đường dẫn (không phân biệt hoa/thường) / cùng fx / tpl / màu / camera -> DUP, trả mục đang có
for (const [spec, label] of [[V('nen cuoi'), 'file khác hoa/thường'], [{ type: 'video', file: abs('x', '..', 'Nen Cuoi.mp4') }, 'đường dẫn có ..'], [{ type: 'fx', fxId: 'bokeh-1' }, 'fx'], [{ type: 'tpl', tplId: 'thanh-hon-01' }, 'tpl'], [{ type: 'color', color: '#ff8800' }, 'màu'], [{ type: 'cam', deviceId: 'abc123DEF:45' }, 'cam']]) {
  const d = M.add(lib, spec, ids); assert.strictEqual(d.reason, 'DUP', label); assert.ok(d.item && lib.items.some(x => x.id === d.item.id), label + ': trả đúng mục đang có');
  assert.strictEqual(d.lib.items.length, 6);
}
assert.strictEqual(M.add(lib, { type: 'image', file: abs('Nen Cuoi.mp4') }, ids).reason, 'INVALID');

// 5) bản đưa vào KHÔNG bị sửa; kết quả là bản mới
const frozen = JSON.parse(JSON.stringify(lib)); const snap = JSON.stringify(lib);
M.add(lib, V('khac'), ids); M.remove(lib, lib.items[0].id); M.update(lib, lib.items[0].id, { name: 'Đổi' }); M.groupAdd(lib, 'A', ids); M.setGroup(lib, [lib.items[0].id], null);
assert.strictEqual(JSON.stringify(lib), snap, 'các hàm không sửa bản đưa vào'); assert.deepStrictEqual(lib, frozen);
const again = M.add(lib, V('khac'), ids); assert.notStrictEqual(again.lib, lib); assert.notStrictEqual(again.lib.items[0], lib.items[0], 'mục cũng được sao chép');

// 6) vòng lưu: serialize -> parse -> normalize giống hệt, ổn định lần hai; khoá tuỳ chọn chỉ có khi khác mặc định (R2)
const text = M.serialize(lib), back = JSON.parse(text); assert.deepStrictEqual(M.normalize(back), lib); assert.strictEqual(M.serialize(back), text);
for (const it of lib.items) { assert.ok(!('trim' in it) && !('companions' in it) && !('groupId' in it), 'chưa đặt thì không có khoá: ' + it.type); }

// 7) addMany đếm đúng
const many = M.addMany(lib, [V('m1'), V('m2'), V('m1'), { type: 'video', file: 'x.mp4' }, { type: 'fx', fxId: 'bokeh-1' }, null], ids);
assert.strictEqual(many.added.length, 2); assert.strictEqual(many.dup, 2); assert.strictEqual(many.invalid, 2); assert.strictEqual(many.full, 0); assert.strictEqual(many.lib.items.length, 8);

// 8) đủ trần 2000 mục -> FULL; normalize cũng cắt ở 2000; id sinh tự động không trùng
let big = M.empty(); const specs = []; for (let i = 0; i < M.MAX_ITEMS + 5; i++) specs.push({ type: 'video', file: abs('v' + i + '.mp4') });
const bigR = M.addMany(big, specs); assert.strictEqual(bigR.added.length, M.MAX_ITEMS); assert.strictEqual(bigR.full, 5);
assert.strictEqual(new Set(bigR.lib.items.map(x => x.id)).size, M.MAX_ITEMS, 'id không trùng');
assert.strictEqual(M.add(bigR.lib, V('them-nua')).reason, 'FULL'); assert.strictEqual(M.add(bigR.lib, V('v0')).reason, 'DUP', 'trùng được báo trước khi báo đầy');
const overfull = { v: 1, groups: [], items: bigR.lib.items.concat(Array.from({ length: 10 }, (_, i) => ({ id: 'mXtra' + i + 'aaa', type: 'video', file: abs('extra' + i + '.mp4') }))) };
assert.strictEqual(M.normalize(overfull).items.length, M.MAX_ITEMS, 'normalize cắt ở 2000');

// 9) tìm KHÔNG DẤU tiếng Việt + nhiều từ + theo tên file
let s = M.empty();
for (const [n, f] of [['Đám Cưới Hoa Hồng', 'a1'], ['Nền Tiệc Sân Khấu', 'a2'], ['Dam cuoi truyen thong', 'a3'], ['ĐÈN LỒNG Tết', 'a4'], ['Intro 10', 'a5'], ['Intro 2', 'a6']]) s = M.add(s, { type: 'video', file: abs(f + '.mp4'), name: n }, ids).lib;
const names = o => M.search(s, o).map(x => x.name);
assert.deepStrictEqual(names({ q: 'dam cuoi' }), ['Đám Cưới Hoa Hồng', 'Dam cuoi truyen thong']);
assert.deepStrictEqual(names({ q: 'ĐÁM CƯỚI' }), ['Đám Cưới Hoa Hồng', 'Dam cuoi truyen thong'], 'gõ có dấu/hoa vẫn khớp');
assert.deepStrictEqual(names({ q: 'den long tet' }), ['ĐÈN LỒNG Tết']); assert.deepStrictEqual(names({ q: 'tet long' }), ['ĐÈN LỒNG Tết'], 'thứ tự từ không quan trọng');
assert.deepStrictEqual(names({ q: 'dam khau' }), [], 'đủ mọi từ mới khớp'); assert.strictEqual(M.search(s, { q: '   ' }).length, 6); assert.strictEqual(M.search(s, {}).length, 6);
assert.deepStrictEqual(names({ q: 'a3' }), ['Dam cuoi truyen thong'], 'khớp cả tên file');
assert.deepStrictEqual(names({ sort: 'name', q: 'intro' }), ['Intro 2', 'Intro 10'], 'sắp theo tên có số tự nhiên');
assert.strictEqual(names({ q: 'd' }).length, 3, 'đ/Đ tính là d'); assert.strictEqual(M.search(s, { q: '.*' }).length, 0, 'ký tự regex không bị hiểu là mẫu');

// 10) lọc loại (một loại, nhiều loại, "all")
const mix = M.addMany(M.empty(), [V('a'), { type: 'image', file: abs('b.png') }, { type: 'fx', fxId: 'f1' }, { type: 'fx', fxId: 'f2' }, { type: 'color', color: '#000' }, { type: 'tpl', tplId: 't1' }, { type: 'cam', deviceId: 'cam1' }], ids).lib;
assert.strictEqual(M.search(mix, { type: 'fx' }).length, 2); assert.strictEqual(M.search(mix, { type: ['video', 'image'] }).length, 2);
assert.strictEqual(M.search(mix, { type: 'all' }).length, 7); assert.strictEqual(M.search(mix, { type: '' }).length, 7); assert.strictEqual(M.search(mix, { type: 'khong-co' }).length, 0);

// 11) nhóm CRUD
let g = M.empty(); g = M.addMany(g, [V('g1'), V('g2'), V('g3'), V('g4')], ids).lib;
let ga = M.groupAdd(g, '  Đám cưới  ', ids); assert.strictEqual(ga.reason, null); assert.strictEqual(ga.group.name, 'Đám cưới'); g = ga.lib; const G1 = ga.group.id;
ga = M.groupAdd(g, 'Tiệc', ids); g = ga.lib; const G2 = ga.group.id;
assert.strictEqual(M.groupAdd(g, 'dam cuoi', ids).reason, 'DUP', 'trùng tên không phân biệt hoa/thường/dấu'); assert.strictEqual(M.groupAdd(g, 'dam cuoi', ids).group.id, G1);
assert.strictEqual(M.groupAdd(g, '   ', ids).reason, 'INVALID'); assert.strictEqual(M.groupAdd(g, null, ids).reason, 'INVALID'); assert.strictEqual(M.groupAdd(g, 'x'.repeat(100), ids).group.name.length, M.MAX_GROUP_NAME);
assert.strictEqual(M.groupRename(g, G2, 'Tiệc tối').group.name, 'Tiệc tối'); assert.strictEqual(M.groupRename(g, G2, 'ĐAM CUOI').reason, 'DUP'); assert.strictEqual(M.groupRename(g, G2, '').reason, 'INVALID');
assert.strictEqual(M.groupRename(g, 'gNopeNope', 'x').reason, 'NOTFOUND'); assert.strictEqual(M.groupRename(g, G1, 'Đám cưới').reason, null, 'đổi thành chính tên mình là hợp lệ');
const [i1, i2, i3, i4] = g.items.map(x => x.id);
let sg = M.setGroup(g, [i1, i2], G1); assert.strictEqual(sg.moved, 2); g = sg.lib; sg = M.setGroup(g, [i3], G2); g = sg.lib;
assert.strictEqual(M.setGroup(g, [i1], G1).moved, 0, 'đã ở nhóm đó thì không tính'); assert.strictEqual(M.setGroup(g, [i1], 'gNopeNope').reason, 'NOGROUP'); assert.strictEqual(M.setGroup(g, [i1], undefined).reason, 'NOGROUP');
assert.deepStrictEqual(M.search(g, { groupId: G1 }).map(x => x.id), [i1, i2]); assert.deepStrictEqual(M.search(g, { groupId: null }).map(x => x.id), [i4], 'null = chưa nhóm'); assert.strictEqual(M.search(g, {}).length, 4);
let c = M.counts(g); assert.strictEqual(c.all, 4); assert.strictEqual(c.ungrouped, 1); assert.strictEqual(c.byGroup[G1], 2); assert.strictEqual(c.byGroup[G2], 1); assert.strictEqual(c.byType.video, 4); assert.strictEqual(c.byType.fx, 0);
c = M.counts(g, { q: 'g1' }); assert.strictEqual(c.all, 1); assert.strictEqual(c.byGroup[G1], 1); assert.strictEqual(c.byGroup[G2], 0, 'đếm theo kết quả tìm');
const upd = M.update(g, i1, { groupId: G2 }); assert.strictEqual(upd.item.groupId, G2); assert.strictEqual(M.update(g, i1, { groupId: 'gNopeNope' }).reason, 'NOGROUP'); assert.strictEqual(M.update(g, i1, { groupId: null }).item.groupId, undefined);
const gr = M.groupRemove(g, G1); assert.strictEqual(gr.removed, 1); assert.strictEqual(gr.moved, 2); assert.strictEqual(gr.lib.items.length, 4, 'xoá nhóm KHÔNG xoá mục');
assert.ok(gr.lib.items.every(x => x.groupId !== G1) && !('groupId' in gr.lib.items.find(x => x.id === i1)), 'mục về chưa nhóm'); assert.strictEqual(M.groupRemove(g, 'gNopeNope').removed, 0);
// nhóm lạ trong dữ liệu thô -> mục mất groupId; nhóm trùng tên/id bị bỏ; trần 50 nhóm
const rawG = M.normalize({ v: 1, groups: [{ id: 'gAAAAA', name: 'Một' }, { id: 'gAAAAA', name: 'Hai' }, { id: 'gBBBBB', name: 'MỘT' }, { id: 'bad id', name: 'x' }, { id: 'gCCCCC', name: '' }], items: [{ id: 'mAAAAA', type: 'fx', fxId: 'f', groupId: 'gAAAAA' }, { id: 'mBBBBB', type: 'fx', fxId: 'g', groupId: 'gNONE1' }] });
assert.deepStrictEqual(rawG.groups, [{ id: 'gAAAAA', name: 'Một' }]); assert.strictEqual(rawG.items[0].groupId, 'gAAAAA'); assert.strictEqual(rawG.items[1].groupId, undefined);
let many50 = M.empty(); for (let i = 0; i < M.MAX_GROUPS; i++) many50 = M.groupAdd(many50, 'Nhóm ' + i, ids).lib; assert.strictEqual(many50.groups.length, 50); assert.strictEqual(M.groupAdd(many50, 'Thừa', ids).reason, 'FULL');

// 12) xoá mục khỏi thư viện (không đụng file thật)
const realDir = fs.mkdtempSync(path.join(os.tmpdir(), 'ml-')); const realFile = path.join(realDir, 'that.mp4'); fs.writeFileSync(realFile, 'x');
let rl = M.add(M.empty(), { type: 'video', file: realFile }, ids).lib; const rid = rl.items[0].id;
const rm = M.remove(rl, [rid, 'mKhongCo']); assert.strictEqual(rm.removed, 1); assert.strictEqual(rm.lib.items.length, 0); assert.ok(fs.existsSync(realFile), 'file thật còn nguyên'); assert.strictEqual(M.remove(rl, 'mKhongCo').removed, 0);
assert.strictEqual(M.remove(rl, rid).removed, 1, 'nhận cả id đơn lẻ');

// 13) sửa mục: tên, thời lượng, điểm cắt, phát kèm
let u = M.add(M.empty(), V('clip', { duration: 100 }), ids); const U = u.item.id; u = u.lib;
assert.strictEqual(M.update(u, U, { name: '  Mới  tên ' }).item.name, 'Mới tên'); assert.strictEqual(M.update(u, U, { name: '   ' }).item.name, 'clip', 'tên rỗng giữ tên cũ'); assert.strictEqual(M.update(u, 'mNopeX', { name: 'x' }).reason, 'NOTFOUND');
let t = M.update(u, U, { trim: { in: 5, out: 60 } }); assert.deepStrictEqual(t.item.trim, { in: 5, out: 60 }); u = t.lib;
assert.deepStrictEqual(M.update(u, U, { trim: { in: 0, out: 60 } }).item.trim, { out: 60 }, 'in = 0 là mặc định, không ghi'); assert.deepStrictEqual(M.update(u, U, { trim: { in: 5 } }).item.trim, { in: 5 }, 'không out = tới hết');
assert.strictEqual(M.update(u, U, { trim: { in: 60, out: 5 } }).item.trim, undefined, 'out ≤ in -> bỏ'); assert.strictEqual(M.update(u, U, { trim: { in: 10, out: 10.05 } }).item.trim, undefined, 'đoạn quá ngắn (< 0,1 giây) -> bỏ');
assert.strictEqual(M.update(u, U, { trim: { in: 99.95 } }).item.trim, undefined, 'bắt đầu sát cuối clip -> bỏ'); assert.deepStrictEqual(M.update(u, U, { trim: { in: 5, out: 99.99 } }).item.trim, { in: 5 }, 'out sát cuối = tới hết');
assert.strictEqual(M.update(u, U, { trim: { in: 'x', out: NaN } }).item.trim, undefined); assert.strictEqual(M.update(u, U, { trim: null }).item.trim, undefined, 'null = bỏ'); assert.strictEqual(M.update(u, U, { trim: 'abc' }).item.trim, undefined);
assert.deepStrictEqual(M.update(u, U, { trim: { in: '7', out: '20.126' } }).item.trim, { in: 7, out: 20.13 }, 'chuỗi số được nhận, làm tròn 0,01');
{ const nd = M.add(M.empty(), V('khong-thoi-luong'), ids); assert.deepStrictEqual(M.update(nd.lib, nd.item.id, { trim: { in: -5, out: 1e9 } }).item.trim, { out: 360000 }, 'số lạ được kẹp (khi chưa biết thời lượng)'); }
assert.strictEqual(M.update(u, U, { duration: 4 }).item.trim, undefined, 'thời lượng mới ngắn hơn điểm cắt -> điểm cắt hết hợp lệ nên bị bỏ'); assert.deepStrictEqual(M.update(u, U, { duration: 200 }).item.trim, { in: 5, out: 60 });
// điểm cắt chỉ dành cho video; ảnh/fx không nhận
let im = M.add(M.empty(), { type: 'image', file: abs('p.png') }, ids); assert.strictEqual(M.update(im.lib, im.item.id, { trim: { in: 1, out: 5 }, duration: 9 }).item.trim, undefined); assert.strictEqual(M.update(im.lib, im.item.id, { duration: 9 }).item.duration, undefined);
assert.strictEqual(M.add(M.empty(), { type: 'image', file: abs('p.png'), trim: { in: 1, out: 5 }, duration: 9 }, ids).item.trim, undefined);
// phát kèm
let cp = M.update(u, U, { companions: [{ layer: 2, clipId: 'kABCDEF' }, { layer: 2, clipId: 'kABCDEF' }, { layer: 9, clipId: 'kABCDEF' }, { layer: -1, clipId: 'k1' }, { layer: 1.9, clipId: 'k2' }, { layer: 'x', clipId: 'k3' }, { layer: 3, clipId: 'bad id' }, { layer: '3', clipId: 'k4' }, { layer: 4, clipId: 'k5' }, { layer: 5, clipId: 'k6' }, { layer: 6, clipId: 'k7' }, null, 7] });
assert.deepStrictEqual(cp.item.companions, [{ layer: 2, clipId: 'kABCDEF' }, { layer: 3, clipId: 'k4' }, { layer: 4, clipId: 'k5' }, { layer: 5, clipId: 'k6' }], 'bỏ trùng, bỏ lớp ngoài 0…7 / không nguyên / id hỏng (không kẹp), nhận chuỗi số, tối đa 4');
assert.deepStrictEqual(M.update(u, U, { companions: [{ layer: 7, clipId: 'kEND' }, { layer: 0, clipId: 'kBEGIN' }] }).item.companions, [{ layer: 7, clipId: 'kEND' }, { layer: 0, clipId: 'kBEGIN' }], 'biên 0 và 7 hợp lệ');
assert.strictEqual(M.update(cp.lib, U, { companions: [] }).item.companions, undefined); assert.strictEqual(M.update(cp.lib, U, { companions: null }).item.companions, undefined); assert.strictEqual(M.update(cp.lib, U, { companions: 'x' }).item.companions, undefined);
assert.deepStrictEqual(M.normalize(JSON.parse(M.serialize(cp.lib))), cp.lib, 'lưu/mở giữ nguyên điểm cắt + phát kèm');

// 14) file mất: annotate/findMissing (kiểm file thật + bản giả), hiệu ứng/mẫu không còn
let mm = M.empty(); mm = M.add(mm, { type: 'video', file: realFile }, ids).lib; mm = M.add(mm, V('khong-ton-tai'), ids).lib; mm = M.add(mm, { type: 'image', file: abs('mat.png') }, ids).lib;
mm = M.add(mm, { type: 'fx', fxId: 'con' }, ids).lib; mm = M.add(mm, { type: 'fx', fxId: 'mat-fx' }, ids).lib; mm = M.add(mm, { type: 'tpl', tplId: 'con-tpl' }, ids).lib; mm = M.add(mm, { type: 'tpl', tplId: 'mat-tpl' }, ids).lib;
mm = M.add(mm, { type: 'color', color: '#fff' }, ids).lib; mm = M.add(mm, { type: 'cam', deviceId: 'cam9' }, ids).lib;
let an = M.annotate(mm); assert.deepStrictEqual(an.filter(x => x.missing).map(x => x.type + ':' + (x.file ? path.basename(x.file) : '')).sort(), ['image:mat.png', 'video:khong-ton-tai.mp4'], 'mặc định chỉ kiểm file video/ảnh');
an = M.annotate(mm, { hasFx: id => id === 'con', hasTpl: id => id === 'con-tpl' }); assert.deepStrictEqual(an.filter(x => x.missing).map(x => x.fxId || x.tplId || path.basename(x.file)).sort(), ['khong-ton-tai.mp4', 'mat-fx', 'mat-tpl', 'mat.png']);
assert.ok(!an.find(x => x.type === 'color').missing && !an.find(x => x.type === 'cam').missing, 'màu và camera không bao giờ bị gắn cờ ở đây');
assert.strictEqual(M.annotate(mm, { exists: () => true }).filter(x => x.missing).length, 0); assert.strictEqual(M.findMissing(mm, { exists: () => false, hasFx: () => true }).length, 3);
assert.ok(!('missing' in mm.items[0]) && !M.serialize(mm).includes('missing'), 'cờ missing không được lưu'); assert.ok(!an.some(x => x === mm.items.find(y => y.id === x.id)), 'annotate trả bản sao');

// 15) tìm lại theo tên trong một thư mục thật: duy nhất / nhiều bản trùng tên / không có / loại không khớp / đã thuộc mục khác
const root = fs.mkdtempSync(path.join(os.tmpdir(), 'ml-rl-')); const sub = (...p) => { const d = path.join(root, ...p); fs.mkdirSync(d, { recursive: true }); return d; };
const put = (d, n) => { const f = path.join(d, n); fs.writeFileSync(f, 'x'); return f; };
const found1 = put(sub('a', 'b'), 'Nen_Cuoi.MP4'), found2 = put(sub('c'), 'logo.png'), dupA = put(sub('d1'), 'trung.mp4'), dupB = put(sub('d2'), 'trung.mp4'), already = put(sub('e'), 'da-co.mp4');
put(sub('f'), 'sai-loai.png'); put(sub('.hidden'), 'an.mp4'); put(sub('node_modules'), 'nm.mp4'); put(sub('g'), 'ghi-chu.txt');
const old = d => path.join(root, 'cu-' + d);   // thư mục cũ (tuyệt đối) không còn tồn tại
let rr = M.empty();
const add1 = (spec) => { const x = M.add(rr, spec, ids); rr = x.lib; return x.item.id; };
const idNen = add1({ type: 'video', file: path.join(old('X'), 'nen_cuoi.mp4') }), idLogo = add1({ type: 'image', file: path.join(old('Y'), 'LOGO.PNG') }), idDup = add1({ type: 'video', file: path.join(old('Z'), 'trung.mp4') });
const idNone = add1({ type: 'video', file: path.join(old('W'), 'khong-co-dau.mp4') }), idKind = add1({ type: 'video', file: path.join(old('K'), 'sai-loai.mp4') })   /* trong thư mục chỉ có sai-loai.png */, idHid = add1({ type: 'video', file: path.join(old('H'), 'an.mp4') }), idNm = add1({ type: 'video', file: path.join(old('N'), 'nm.mp4') });
const idHave = add1({ type: 'video', file: already }), idClash = add1({ type: 'video', file: path.join(old('Q'), 'da-co.mp4') });
const rk = M.relink(rr, root);
assert.deepStrictEqual(rk.relinked.map(x => x.id).sort(), [idNen, idLogo].sort(), 'chỉ nối lại khi tìm thấy đúng MỘT file cùng tên (không phân biệt hoa/thường)');
assert.strictEqual(rk.lib.items.find(x => x.id === idNen).file, found1); assert.strictEqual(rk.lib.items.find(x => x.id === idLogo).file, found2);
assert.deepStrictEqual(rk.ambiguous, [idDup], 'hai file cùng tên -> không đoán'); assert.ok(rk.notFound.includes(idNone) && rk.notFound.includes(idKind), 'không có / chỉ có file khác đuôi -> notFound');
assert.ok(rk.notFound.includes(idHid) && rk.notFound.includes(idNm), 'thư mục ẩn / node_modules không được dò'); assert.deepStrictEqual(rk.dup, [idClash], 'file đã thuộc mục khác -> dup');
assert.ok(!rk.relinked.some(x => x.id === idHave), 'mục còn file không bị đụng'); assert.strictEqual(rk.lib.items.find(x => x.id === idHave).file, already);
assert.strictEqual(rk.lib.items.find(x => x.id === idDup).file, path.join(old('Z'), 'trung.mp4'), 'mục nhập nhằng giữ nguyên'); assert.strictEqual(JSON.stringify(rr), JSON.stringify(M.normalize(rr)), 'kho gốc không bị sửa');
assert.ok(dupA && dupB);
// gọi lại lần hai: không còn gì để nối; kho không đổi
const rk2 = M.relink(rk.lib, root); assert.strictEqual(rk2.relinked.length, 0); assert.strictEqual(M.serialize(rk2.lib), M.serialize(rk.lib));
// thư mục lạ/không đọc được/không tuyệt đối -> không ném lỗi, không nối gì
for (const d of [null, undefined, 'tuong-doi', path.join(root, 'khong-co'), '']) { const x = M.relink(rr, d); assert.strictEqual(x.relinked.length, 0, 'thư mục ' + d); }
assert.deepStrictEqual(M.scanDir(path.join(root, 'khong-co')), []); assert.strictEqual(M.scanDir(root).length, 6, 'dò: 6 file media; bỏ thư mục ẩn, node_modules và file .txt');
// danh sách file đưa vào thay cho việc dò thư mục
const viaList = M.relink(rr, null, { files: [found1, found2, 'tuong-doi/x.mp4', 5] }); assert.deepStrictEqual(viaList.relinked.map(x => x.id).sort(), [idNen, idLogo].sort());
// tìm lại bằng tay
let one = M.relinkOne(rr, idNone, abs('moi', 'khong-co-dau.mp4')); assert.strictEqual(one.reason, null); assert.strictEqual(one.item.file, abs('moi', 'khong-co-dau.mp4'));
assert.strictEqual(M.relinkOne(rr, idNone, abs('x.png')).reason, 'INVALID', 'sai loại'); assert.strictEqual(M.relinkOne(rr, idNone, 'tuong-doi.mp4').reason, 'INVALID'); assert.strictEqual(M.relinkOne(rr, idNone, already).reason, 'DUP'); assert.strictEqual(M.relinkOne(rr, 'mNopeX', already).reason, 'NOTFOUND');
const fxOnly = M.add(M.empty(), { type: 'fx', fxId: 'a' }, ids); assert.strictEqual(M.relinkOne(fxOnly.lib, fxOnly.item.id, abs('a.mp4')).reason, 'INVALID', 'chỉ video/ảnh mới có file');

// 16) tài liệu: có mục U10.1 trong HUONG_DAN_WINDOWS.md, kèm quyết định «kho thuộc máy»
const doc = fs.readFileSync(path.join(__dirname, '..', 'HUONG_DAN_WINDOWS.md'), 'utf8');
assert.ok(/U10\.1/.test(doc) && /medialib/.test(doc), 'tài liệu có mục U10.1'); assert.ok(/thuộc về máy|thuộc máy/i.test(doc), 'tài liệu ghi quyết định kho thuộc máy, không theo dự án');

fs.rmSync(realDir, { recursive: true, force: true }); fs.rmSync(root, { recursive: true, force: true });
console.log('OK medialib-test');
