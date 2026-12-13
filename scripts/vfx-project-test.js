'use strict';
// U9.5a (node) — Video FX của lớp SMIX được LƯU vào kmix và dự án (logic thuần):
//  1) đặt fx bằng kmixLayerSet (dữ liệu do lõi bảng Effects sinh ra) → lưu dự án → mở lại GIỐNG HỆT; lưu lần hai ra cùng nội dung;
//  2) dự án cũ (không có fx) mở bình thường, không lớp nào có khoá fx (R2);
//  3) fx hỏng trong file bị bỏ/ép, lớp vẫn còn (R4); id lạ được giữ (bộ vẽ bỏ qua);
//  4) «Về mặc định» không đụng kmix (giữ Video FX); đóng gói media không đụng fx;
//  5) lớp khoá thì không đổi fx được (LOCKED); fx:[] gỡ khoá; nhân bản mang fx (bản riêng);
//  6) cửa sổ Output nhận fx qua renderPlan; remote/điện thoại không có đường gửi fx (R3).
const assert = require('assert'), fs = require('fs'), path = require('path');
const P = require('../main/project'), K = require('../main/kmix'), SR = require('../main/settingsreset'), PK = require('../main/projectpack');
const { Clips } = require('../main/clips');
const V = require('../renderer/vfx'); require('../renderer/vfx-color'); require('../renderer/vfx-distort-a'); require('../renderer/vfx-distort-b');
const FP = require('../renderer/vfxpanel-core');
const read = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
const mem = (init) => { const m = { ...(init || {}) }; return { get: (k, d) => (m[k] === undefined ? d : JSON.parse(JSON.stringify(m[k]))), set: (k, v) => { m[k] = v === undefined ? undefined : JSON.parse(JSON.stringify(v)); }, remove: k => { delete m[k]; } }; };
const NOW = new Date('2026-12-08T10:00:00Z');

function chain() {   // giống thao tác thật trên bảng Effects: thêm 3 hiệu ứng, chỉnh tham số, tắt một cái, đổi thứ tự
  let l = [];
  for (const id of ['kaleido', 'sepia', 'ripple']) l = FP.add(l, id, V).list;
  l = FP.setParam(l, 0, 'segments', 8, V); l = FP.setParam(l, 2, 'amp', 0.05, V); l = FP.toggle(l, 1, V); l = FP.move(l, 2, -1, V);
  return l;
}
function build() {
  const st = mem({ volume: 70 }), clips = new Clips(st), km = new K.Kmix(st, { clipHas: id => clips.list().tabs.some(t => t.slots.some(c => c && c.id === id)) });
  const tab = clips.list().tabs[0].id, c1 = clips.clipSet(tab, 0, { type: 'fx', fxId: 'wave' }).clip;
  km.cellSet(km.get().deck, 0, 0, c1.id);
  const ids = km.get().layers.map(l => l.id);
  assert.ok(!km.layerSet(ids[0], { fx: chain() }).reason, 'đặt chuỗi Video FX cho lớp 1');
  assert.ok(!km.layerSet(ids[1], { fx: [{ id: 'invert' }] }).reason, 'đặt 1 hiệu ứng cho lớp 2');
  return { st, km, ids, clipId: c1.id };
}

// 1) lưu → mở lại
{
  const { st, ids } = build(), data = P.collect(st);
  assert.deepEqual(data.kmix.layers[0].fx, chain(), 'collect giữ layer.fx đúng như bảng Effects gửi');
  assert.deepEqual(data.kmix.layers[0].fx.map(e => e.id), ['kaleido', 'ripple', 'sepia'], 'thứ tự sau khi đổi');
  assert.equal(data.kmix.layers[0].fx[2].on, false, 'trạng thái tắt được lưu');
  assert.equal(data.kmix.layers[2].fx, undefined, 'lớp không hiệu ứng thì không có khoá fx');
  const text = P.serializeData(data, { name: 'FX', now: NOW }), r = P.parse(text);
  assert.ok(r.ok && r.droppedTotal === 0, 'mở lại được, không bỏ mục nào');
  assert.deepEqual(r.project.kmix.layers.map(l => l.fx), data.kmix.layers.map(l => l.fx), 'mở lại: fx giống hệt');
  const st2 = mem(); P.apply(st2, r.project);
  assert.deepEqual(st2.get('kmix').layers[0].fx, chain(), 'áp vào store mới vẫn giống hệt');
  assert.equal(P.serializeData(P.collect(st2), { name: 'FX', now: NOW }), text, 'lưu lần hai ra cùng nội dung');
  assert.equal(ids.length >= 3, true);
}
// 2) dự án cũ
{
  const r = P.parse(JSON.stringify({ v: 1, name: 'Cũ', decks: [], kmix: { v: 1, layers: [{ id: 'L1', name: 'Lớp 1' }, { id: 'L2', name: 'Lớp 2' }] } }));
  assert.ok(r.ok && r.project.kmix.layers.every(l => !('fx' in l)), 'dự án cũ: không lớp nào có fx (R2)');
}
// 3) fx hỏng
{
  const { st } = build(), data = JSON.parse(P.serializeData(P.collect(st), { name: 'X', now: NOW }));
  data.kmix.layers[0].fx = 'rác'; data.kmix.layers[1].fx = [{ id: 'sepia', p: { amount: 'x', zz: 0.3 } }, { id: 5 }, null, { id: 'khongco' }, { id: 'invert' }, { id: 'tile' }, { id: 'twirl' }];
  data.kmix.layers[2].fx = [{ id: 'BAD ID' }];
  const r = P.parse(JSON.stringify(data)); assert.ok(r.ok, 'file có fx hỏng vẫn mở được');
  const L = r.project.kmix.layers; assert.equal(L.length, data.kmix.layers.length, 'không mất lớp');
  assert.equal(L[0].fx, undefined, 'fx kiểu chuỗi bị bỏ'); assert.equal(L[2].fx, undefined, 'id sai dạng bị bỏ');
  assert.deepEqual(L[1].fx, [{ id: 'sepia', p: { zz: 0.3 } }, { id: 'khongco' }, { id: 'invert' }, { id: 'tile' }], 'mục hỏng bị bỏ, giữ ≤ 4, id lạ được giữ');
  assert.equal(V.plan(L[1].fx).length, 3, 'bộ vẽ bỏ qua id lạ');
}
// 4) Về mặc định + đóng gói media
{
  const { st } = build(), before = JSON.stringify(st.get('kmix'));
  assert.ok(SR.KEPT.includes('kmix') && !SR.KEYS.includes('kmix'), 'settingsreset giữ kmix');
  SR.reset(st); assert.equal(JSON.stringify(st.get('kmix')), before, 'Về mặc định không mất Video FX');
  const data = P.collect(st); assert.deepEqual(PK.rewriteMedia(data, {}).kmix, data.kmix, 'rewriteMedia không đụng fx');
}
// 5) khoá, gỡ, nhân bản
{
  const { km, ids } = build();
  assert.ok(!km.layerSet(ids[1], { locked: true }).reason);
  assert.equal(km.layerSet(ids[1], { fx: [] }).reason, 'LOCKED', 'lớp khoá: không đổi fx');
  assert.deepEqual(km.get().layers[1].fx, [{ id: 'invert' }], 'fx còn nguyên');
  assert.ok(!km.layerSet(ids[0], { fx: [] }).reason && km.get().layers[0].fx === undefined, 'fx:[] = gỡ khoá');
  assert.equal(km.layerSet(ids[0], { fx: 'x' }).reason, 'INVALID', 'fx không phải mảng -> INVALID');
  km.layerSet(ids[0], { fx: chain() });
  const dup = km.layerDuplicate(ids[0]); assert.deepEqual(dup.layer.fx, chain(), 'nhân bản mang fx'); dup.layer.fx[0].id = 'zz';
  assert.equal(km.get().layers[0].fx[0].id, 'kaleido', 'bản sao là bản riêng');
}
// 6) renderPlan + đường từ điện thoại
{
  const { km, ids, clipId } = build();
  km.runCell(km.get().layers.findIndex(l => l.id === ids[0]), 0);
  const plan = km.plan(id => (id === clipId ? { id, type: 'fx', fxId: 'wave' } : null), true);
  const row = (plan.layers || plan.rows || []).find(x => x.layerId === ids[0] || x.id === ids[0]);
  assert.ok(row && Array.isArray(row.fx) && row.fx.length === 3, 'cửa sổ Output nhận fx của lớp đang chạy');
  for (const f of ['main/server.js', 'web/app.js', 'web/index.html', 'main/controller.js']) if (fs.existsSync(path.join(__dirname, '..', f))) assert.ok(!/kmixLayerSet/.test(read(f)), f + ' không gửi được kmixLayerSet (R3)');
  assert.ok(read('package.json').includes('vfx-project-test.js') && read('package.json').includes('vfx-panel-core-test.js'), 'đã đưa vào package.json (check)');
}
console.log('vfx-project-test: OK');
