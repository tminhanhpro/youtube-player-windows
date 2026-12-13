'use strict';
// U9.6c (logic) — hộp «Composition effects»: lõi vfxpanel-core dùng lại cho hiệu ứng toàn composition qua `compAdapter` (chỉ nhóm Màu, tối đa 8),
// nút «✦ FX tổng n/8» (`cState`), dữ liệu đi/về qua main/kmix.js (setCompFx → view().compFx) và dây nối tĩnh (HTML/JS: thứ tự nạp, một lệnh duy nhất, không có đường từ điện thoại).
const assert = require('assert'), fs = require('fs'), path = require('path');
const V = require('../renderer/vfx');
for (const f of ['vfx-color', 'vfx-distort-a', 'vfx-distort-b']) require('../renderer/' + f);
const Comp = require('../renderer/vfx-comp'), FP = require('../renderer/vfxpanel-core');
const { Kmix } = require('../main/kmix');
const read = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
const VC = FP.compAdapter(V, Comp);
const ids = l => l.map(e => e.id);

// 1) bộ chuyển: chỉ 11 hiệu ứng Màu, trần 8
assert.equal(VC.MAX_FX, 8, 'trần 8');
assert.equal(VC.list().length, 11, '11 hiệu ứng nhóm Màu');
assert.ok(VC.list().every(d => d.group === 'color'), 'chỉ nhóm Màu');
assert.equal(VC.get('mirror'), null, 'Biến dạng không dùng được toàn composition');
assert.equal(VC.get('khong-co'), null);
assert.ok(VC.get('sepia') && VC.get('threshold'), 'có Nâu cổ điển, Ngưỡng');
assert.equal(V.list().length, 23, 'sổ gốc vẫn 23 (bộ chuyển không đụng sổ)');

// 2) danh mục: nhóm Biến dạng rỗng, tìm không dấu
const cat = FP.catalog(VC, '');
assert.deepEqual(cat.map(g => g.group + ':' + g.items.length), ['color:11', 'distort:0']);
assert.deepEqual(FP.catalog(VC, 'nau co dien')[0].items.map(i => i.id), ['sepia'], 'tìm không dấu');
assert.equal(FP.catalog(VC, 'kinh van hoa')[0].items.length, 0, 'hiệu ứng Biến dạng không hiện');

// 3) thêm tới trần 8, thứ 9 bị từ chối; Biến dạng bị từ chối
let list = [];
const eight = ['sepia', 'invert', 'blackwhite', 'saturation', 'posterize', 'threshold', 'colorize', 'duotone'];
for (const id of eight) { const r = FP.add(list, id, VC); assert.ok(r.list, 'thêm ' + id); list = r.list; }
assert.deepEqual(ids(list), eight, 'thêm vào cuối, đúng thứ tự');
assert.equal(FP.add(list, 'huerotate', VC).reason, 'MAX', 'thứ 9 bị từ chối');
assert.equal(FP.add([], 'mirror', VC).reason, 'UNKNOWN', 'Biến dạng bị từ chối');
assert.equal(FP.add([], 'khong-co', VC).reason, 'UNKNOWN');
assert.equal(FP.add([{ id: 'sepia' }], 'sepia', VC).list.length, 2, 'cùng một hiệu ứng thêm được nhiều lần (như từng lớp)');

// 4) sửa: bật/tắt, đổi thứ tự, xoá, tham số — danh sách cũ không bị sửa tại chỗ
const snap = JSON.stringify(list);
const t = FP.toggle(list, 1, VC); assert.equal(t[1].on, false); assert.equal(JSON.stringify(list), snap, 'toggle không sửa bản cũ');
assert.equal(FP.toggle(t, 1, VC)[1].on, undefined, 'bật lại thì gỡ khoá on');
const mv = FP.move(list, 3, -1, VC); assert.deepEqual(ids(mv).slice(2, 4), ['saturation', 'blackwhite'], '▲'); assert.equal(JSON.stringify(list), snap);
assert.deepEqual(ids(FP.move(list, 0, -1, VC)), eight, 'mục đầu không lên nữa');
assert.deepEqual(ids(FP.move(list, 7, 1, VC)), eight, 'mục cuối không xuống nữa');
const rm = FP.remove(list, 0, VC); assert.equal(rm.length, 7); assert.equal(rm[0].id, 'invert');
assert.ok(FP.add(rm, 'huerotate', VC).list, 'còn chỗ thì thêm lại được');

const pb = FP.paramsOf({ id: 'brightcontrast' }, VC); assert.ok(pb.length >= 2 && pb.every(q => q.isDef), 'tham số mặc định');
const q0 = pb[0];
let p1 = FP.setParam([{ id: 'brightcontrast' }], 0, q0.key, q0.max * 10, VC);
assert.equal(p1[0].p[q0.key], q0.max, 'kẹp trần');
p1 = FP.setParam(p1, 0, q0.key, q0.def, VC); assert.equal(p1[0].p, undefined, 'về mặc định thì gỡ khoá p');
p1 = FP.setParam([{ id: 'brightcontrast' }], 0, q0.key, (q0.min + q0.max) / 2 + q0.step * 3, VC); assert.ok(p1[0].p, 'giá trị khác mặc định thì ghi p');
assert.equal(FP.resetParam(p1, 0, q0.key, VC)[0].p, undefined, '↺ từng thanh');
assert.equal(FP.resetAll(p1, 0, VC)[0].p, undefined, '↺ cả mục');
assert.equal(JSON.stringify(FP.setParam([{ id: 'sepia' }], 0, 'khong-co', 1, VC)), '[{"id":"sepia"}]', 'khoá lạ bị bỏ qua');

// 5) nút «✦ FX tổng n/8»
const s0 = FP.cState([], VC);
assert.deepEqual([s0.text, s0.count, s0.on], ['✦ FX tổng 0/8', 0, false]);
assert.ok(/chưa có hiệu ứng – bấm để thêm/.test(s0.title) && /mọi lớp/.test(s0.title), 'tooltip khi rỗng: ' + s0.title);
const s2 = FP.cState([{ id: 'sepia' }, { id: 'invert', on: false }], VC);
assert.deepEqual([s2.text, s2.count, s2.on], ['✦ FX tổng 2/8', 2, true]);
assert.ok(/Nâu cổ điển, Đảo màu – tắt/.test(s2.title), s2.title);
assert.equal(FP.cState([{ id: 'sepia', on: false }], VC).on, false, 'tất cả tắt → không «sáng»');
assert.equal(FP.cState([{ id: 'mirror' }, { id: 'sepia' }], VC).count, 1, 'id Biến dạng bị bỏ khi chuẩn hoá');
assert.equal(FP.cState(list, VC).text, '✦ FX tổng 8/8');
assert.equal(FP.cState('rác', VC).count, 0, 'dữ liệu hỏng = rỗng, không ném lỗi');
assert.equal(FP.vState([], V).text, 'V', 'nút V của lớp không đổi');

// 6) dữ liệu đi/về qua main/kmix.js: giao diện đọc `compFx` từ view()
const mem = {}, store = { get: (k, d) => (mem[k] === undefined ? d : JSON.parse(JSON.stringify(mem[k]))), set: (k, v) => { mem[k] = JSON.parse(JSON.stringify(v)); } };
const km = new Kmix(store, { clipHas: () => true });
assert.equal(km.view().compFx, undefined, 'mặc định không có khoá compFx (R2)');
const r = km.setCompFx(list); assert.equal(r.reason, null);
assert.deepEqual(ids(km.view().compFx), eight, 'view() có compFx cho cửa sổ SMIX');
assert.equal(FP.cState(km.view().compFx, VC).count, 8);
km.setCompFx(FP.toggle(km.view().compFx, 2, VC)); assert.equal(km.view().compFx[2].on, false, 'tắt một mục đi vòng được');
km.setCompFx([]); assert.equal(km.view().compFx, undefined, 'xoá hết → gỡ khoá');
assert.equal(km.setCompFx('rác').reason, 'INVALID');

// 7) dây nối tĩnh
const html = read('renderer/kmix.html'), js = read('renderer/kmixcomp.js'), kjs = read('renderer/kmix.js');
for (const id of ['bComp', 'bCompT', 'cpWrap', 'cp', 'cpTitle', 'cpCount', 'cpNote', 'cpList', 'cpAddSel', 'cpAdd', 'cpClear', 'cpClose']) assert.ok(new RegExp('id="' + id + '"').test(html), 'kmix.html thiếu #' + id);
const order = ['vfx.js', 'vfx-color.js', 'vfx-comp.js', 'vfxpanel-core.js', 'kmixfx.js', 'kmixcomp.js'].map(f => html.indexOf('<script src="' + f + '">'));
assert.ok(order.every(i => i > 0) && order.every((v, i) => !i || v > order[i - 1]), 'thứ tự nạp script: ' + order);
assert.ok(html.indexOf('<script src="kmix.js">') < order[0], 'kmix.js nạp trước (dùng S/call/say…)');
assert.ok(/id="bComp"[^>]*>[\s\S]*id="bBrowser"/.test(html), 'nút nằm trước ▦ Browser');
assert.deepEqual([...new Set([...js.matchAll(/call\('(\w+)'/g)].map(m => m[1]))], ['kmixCompFxSet'], 'kmixcomp.js chỉ gọi đúng một lệnh');
assert.ok(/window\.kmixComp\.sync\(\)/.test(kjs) && /kmixComp\.isOpen\(\)[^\n]*kmixComp\.key\(e\)/.test(kjs), 'kmix.js nối sync + phím');
assert.ok(!/innerHTML/.test(js), 'dựng DOM bằng textContent, không innerHTML');
for (const f of ['main/server.js', 'web/app.js', 'web/index.html', 'main/controller.js']) if (fs.existsSync(path.join(__dirname, '..', f))) assert.ok(!/kmixCompFxSet|kmixcomp/.test(read(f)), f + ' không được biết kmixCompFxSet (R3: không có đường từ điện thoại)');
console.log('vfx-comp-panel-test: OK');
