'use strict';
// U10.2a (node) — bộ điều khiển kho thư viện (main/medialibctl.js): lưu vào store khoá `mediaLib`, thêm theo đường dẫn (file/thư mục/đuôi lạ/trùng),
// xem có tìm không dấu + lọc loại/nhóm + phân trang + cờ «mất», nhóm CRUD, đưa vào nhóm, tìm lại file mất theo thư mục, bỏ khỏi thư viện KHÔNG xoá file,
// rác không ném lỗi, khoá `mediaLib` nằm trong KEPT (không bị «Về mặc định»).
const assert = require('assert'), fs = require('fs'), os = require('os'), path = require('path');
const { MediaLibCtl, KEY } = require('../main/medialibctl');
const reset = require('../main/settingsreset');

const mem = () => { const d = {}; return { d, get: (k, def) => (d[k] === undefined ? def : d[k]), set: (k, v) => { d[k] = JSON.parse(JSON.stringify(v)); } }; };
const root = fs.mkdtempSync(path.join(os.tmpdir(), 'mlctl-'));
const mk = (rel, body) => { const f = path.join(root, rel); fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, body || 'x'); return f; };
let seq = 0; const newId = k => (k === 'group' ? 'g' : 'm') + 'ID' + String(++seq).padStart(4, '0');

const a = mk('nhac/Nền Cưới.mp4'), b = mk('nhac/logo.PNG'), c = mk('nhac/sub/Pháo hoa.webm'), d = mk('nhac/ghi chu.txt'), e = mk('khac/Nền Cưới.mp4');
const st = mem(), ml = new MediaLibCtl(st, { newId });

// 1) kho rỗng
let v = ml.view();
assert.strictEqual(v.total, 0); assert.strictEqual(v.size, 0); assert.strictEqual(v.max, 2000); assert.strictEqual(v.maxGroups, 50); assert.deepStrictEqual(v.items, []); assert.strictEqual(v.more, false);

// 2) thêm theo đường dẫn: file lẻ + thư mục (dò thư mục con), bỏ đuôi lạ, bỏ đường dẫn rác
let r = ml.addPaths([a, path.join(root, 'nhac'), d, path.join(root, 'khong-co.mp4'), 'tuong-doi/x.mp4', 5, null]);
assert.strictEqual(r.reason, null); assert.strictEqual(r.added, 3, 'a + logo + pháo hoa (a trùng khi dò thư mục)'); assert.strictEqual(r.dup, 1); assert.ok(r.skipped >= 2, 'ghi chu.txt + file không có'); assert.strictEqual(r.ids.length, 3);
assert.ok(st.d[KEY] && st.d[KEY].items.length === 3, 'đã lưu vào store');
r = ml.addPaths([a, b]); assert.strictEqual(r.added, 0); assert.strictEqual(r.dup, 2, 'thêm lại -> trùng, không nhân đôi');
assert.deepStrictEqual(ml.addPaths('x'), { reason: null, added: 0, dup: 0, full: 0, skipped: 0, ids: [] });
assert.doesNotThrow(() => ml.addPaths(undefined)); assert.doesNotThrow(() => ml.addPaths([{}, [], true]));

// 3) xem: tìm không dấu, lọc loại, phân trang, đếm
v = ml.view({ q: 'nen cuoi' }); assert.strictEqual(v.total, 1); assert.strictEqual(v.items[0].type, 'video');
assert.strictEqual(ml.view({ q: 'PHAO' }).total, 1, 'Pháo hoa khớp "phao"');
assert.strictEqual(ml.view({ type: 'image' }).total, 1); assert.strictEqual(ml.view({ type: 'cam' }).total, 0); assert.strictEqual(ml.view({ type: 'lạ' }).total, 3, 'loại lạ -> tất cả');
assert.strictEqual(ml.view({ q: 123, type: {}, groupId: {} }).total, 3, 'rác không ném lỗi');
v = ml.view({ limit: 2 }); assert.strictEqual(v.items.length, 2); assert.strictEqual(v.more, true); assert.strictEqual(v.total, 3);
v = ml.view({ limit: 2, offset: 2 }); assert.strictEqual(v.items.length, 1); assert.strictEqual(v.more, false);
v = ml.view({ sort: 'name' }); assert.strictEqual(v.items.length, 3); assert.strictEqual(v.items[0].name.toLowerCase(), 'logo', 'sắp theo tên: logo đứng trước Nền/Pháo');
assert.strictEqual(v.counts.all, 3); assert.strictEqual(v.counts.byType.video, 2); assert.strictEqual(v.counts.ungrouped, 3);

// 4) nhóm: thêm/đổi tên/trùng/đưa vào/lọc/xoá nhóm (mục không bị xoá)
let g = ml.groupAdd('  Cưới  '); assert.strictEqual(g.reason, null); assert.strictEqual(g.group.name, 'Cưới');
assert.strictEqual(ml.groupAdd('cuoi').reason, 'DUP', 'trùng tên không phân biệt hoa/dấu'); assert.strictEqual(ml.groupAdd('   ').reason, 'INVALID');
const gid = g.group.id, ids = ml.view().items.map(x => x.id);
assert.strictEqual(ml.setGroup([ids[0], ids[1]], gid).moved, 2); assert.strictEqual(ml.setGroup(ids, 'gKHONGCO').reason, 'NOGROUP');
assert.strictEqual(ml.view({ groupId: gid }).total, 2); assert.strictEqual(ml.view({ groupId: null }).total, 1); assert.strictEqual(ml.view({ groupId: 'gKHONGCO' }).total, 3, 'nhóm lạ -> tất cả (không rỗng bí ẩn)');
assert.strictEqual(ml.view().counts.byGroup[gid], 2);
assert.strictEqual(ml.groupRename(gid, 'Đám cưới').reason, null); assert.strictEqual(ml.groupRename('gKHONGCO', 'x').reason, 'NOTFOUND');
r = ml.addPaths([e], gid); assert.strictEqual(r.added, 1, 'file cùng tên khác thư mục là mục khác'); assert.strictEqual(ml.view({ groupId: gid }).total, 3, 'thêm thẳng vào nhóm');
assert.strictEqual(ml.setGroup([ids[0]], null).reason, null); assert.strictEqual(ml.view({ groupId: null }).total, 2);
let gr = ml.groupRemove(gid); assert.strictEqual(gr.reason, null); assert.ok(gr.moved >= 1); assert.strictEqual(ml.view().total, 4, 'xoá nhóm KHÔNG xoá mục'); assert.strictEqual(ml.groupRemove(gid).reason, 'NOTFOUND');

// 5) sửa tên + bỏ khỏi thư viện (file thật còn nguyên)
assert.strictEqual(ml.update(ids[0], { name: 'Nền chính' }).item.name, 'Nền chính'); assert.strictEqual(ml.update('mKHONGCO', { name: 'x' }).reason, 'NOTFOUND'); assert.strictEqual(ml.update(5, null).reason, 'NOTFOUND');
r = ml.remove([ids[0], 'mKHONGCO', 7]); assert.strictEqual(r.removed, 1); assert.ok(fs.existsSync(a), 'file thật còn'); assert.strictEqual(ml.view().total, 3);
assert.strictEqual(ml.find(ids[1]).id, ids[1]); assert.strictEqual(ml.find('mKHONGCO'), null);

// 6) file mất + tìm lại theo thư mục
fs.renameSync(c, path.join(root, 'khac', 'Pháo hoa.webm'));
v = ml.view({ q: 'phao' }); assert.strictEqual(v.items[0].missing, true, 'file đã dời -> đánh dấu mất (không lưu cờ)');
assert.ok(!JSON.stringify(st.d[KEY]).includes('"missing"'), 'cờ missing KHÔNG lưu');
assert.strictEqual(ml.relink('tuong-doi').reason, 'INVALID'); assert.strictEqual(ml.relink(null).reason, 'INVALID');
r = ml.relink(path.join(root, 'khac')); assert.strictEqual(r.reason, null); assert.strictEqual(r.relinked, 1);
assert.ok(!ml.view({ q: 'phao' }).items[0].missing, 'đã nối lại');

// 7) màu / hiệu ứng / mẫu qua addSpec; mục fx/tpl mất khi hasFx/hasTpl báo không có
const ml2 = new MediaLibCtl(mem(), { newId, hasFx: id => id === 'bokeh1', hasTpl: () => false });
assert.strictEqual(ml2.addSpec({ type: 'color', color: '#F80' }).item.color, '#ff8800'); assert.strictEqual(ml2.addSpec({ type: 'color', color: '#F80' }).reason, 'DUP'); assert.strictEqual(ml2.addSpec({ type: 'color', color: 'đỏ' }).reason, 'INVALID');
ml2.addSpec({ type: 'fx', fxId: 'bokeh1' }); ml2.addSpec({ type: 'fx', fxId: 'cu-da-xoa' }); ml2.addSpec({ type: 'tpl', tplId: 'thanh-hon' });
const miss = ml2.view().items.filter(x => x.missing).map(x => x.type + ':' + (x.fxId || x.tplId)).sort();
assert.deepStrictEqual(miss, ['fx:cu-da-xoa', 'tpl:thanh-hon']);
assert.strictEqual(ml2.view().items.find(x => x.type === 'color').missing, undefined, 'màu không bao giờ mất');

// 8) dữ liệu hỏng trong store không làm hỏng app
const bad = new MediaLibCtl(mem()); bad.store.d[KEY] = { items: 'x', groups: 5 };
assert.strictEqual(bad.view().total, 0); assert.strictEqual(bad.addPaths([a]).added, 1);

// 9) khoá lưu nằm trong KEPT, không nằm trong KEYS (Về mặc định không đụng)
assert.strictEqual(KEY, 'mediaLib'); assert.ok(reset.KEPT.includes('mediaLib'), 'mediaLib phải nằm trong KEPT'); assert.ok(!reset.KEYS.includes('mediaLib'));
fs.rmSync(root, { recursive: true, force: true });
console.log('medialib-ctl-test: OK');
