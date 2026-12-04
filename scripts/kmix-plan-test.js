'use strict';
// GĐ18.4 (node) — renderPlan: kế hoạch vẽ các lớp SMIX cho cửa sổ TV. Hàm thuần: độ mờ thực, blend, solo/ẩn, trần video, lớp trống, rời chế độ SMIX.
const assert = require('assert');
const K = require('../main/kmix');

const mem = () => { const m = new Map(); return { get: (k, d) => (m.has(k) ? JSON.parse(JSON.stringify(m.get(k))) : d), set: (k, v) => m.set(k, JSON.parse(JSON.stringify(v))) }; };
const CL = {
  v1: { id: 'v1', kind: 'video', url: 'http://127.0.0.1/v1' }, v2: { id: 'v2', kind: 'video', url: 'http://127.0.0.1/v2' }, v3: { id: 'v3', kind: 'video', url: 'http://127.0.0.1/v3' },
  i1: { id: 'i1', kind: 'image', url: 'http://127.0.0.1/i1' }, t1: { id: 't1', kind: 'tpl', url: '', tpl: { scenes: [{}] } }
};
const km = new K.Kmix(mem(), { clipHas: id => id in CL || id === 'gone' });
const deck = km.get().deck, ids = km.get().layers.map(l => l.id);
const plan = (active) => km.plan(id => CL[id] || null, active);

// 0) chưa chạy gì: 4 lớp, đều 'empty', không có clip
let p = plan(true);
assert.equal(p.active, true); assert.equal(p.layers.length, 4); assert.ok(p.layers.every(l => l.state === 'empty' && l.clip === null), 'chưa chạy: lớp trống');
assert.equal(p.playing, 0); assert.deepEqual(p.skipped, []);

// 1) chạy ô: lớp có clip -> 'play', độ mờ = alpha, blend theo lớp
km.cellSet(deck, 0, 0, 'v1'); km.cellSet(deck, 1, 0, 'i1'); km.cellSet(deck, 2, 0, 'v2'); km.cellSet(deck, 3, 0, 't1');
km.runCol(0); p = plan(true);
assert.deepEqual(p.layers.map(l => l.state), ['play', 'play', 'play', 'play']); assert.equal(p.playing, 4);
assert.deepEqual(p.layers.map(l => l.index), [0, 1, 2, 3], 'theo thứ tự lớp (0 = dưới cùng)');
assert.equal(p.layers[0].clip.id, 'v1'); assert.equal(p.layers[3].clip.kind, 'tpl', 'Template cũng là clip');
assert.ok(p.layers.every(l => l.opacity === 1 && l.blend === 'normal'));

// 2) alpha / blend / bus
km.layerSet(ids[1], { alpha: 0.4, blend: 'add' }); km.layerSet(ids[2], { bus: 'A' }); km.setAb(0.25);
p = plan(true);
assert.equal(p.layers[1].opacity, 0.4); assert.equal(p.layers[1].blend, 'add'); assert.equal(p.layers[2].opacity, 0.75, 'A: 1 × (1 - 0,25)');
// 2b) thanh A/B (18.5): lớp bus A mờ dần về B, lớp bus B hiện dần; hết hẳn thì 'pause' (nhả giải mã); lớp bus T không đổi
km.layerSet(ids[2], { bus: 'A', alpha: 0.8 }); km.layerSet(ids[3], { bus: 'B' });
km.setAb(0); p = plan(true);
assert.deepEqual([p.layers[2].opacity, p.layers[2].state, p.layers[3].opacity, p.layers[3].state], [0.8, 'play', 0, 'pause'], 'ab=0: chỉ thấy A; lớp B tạm dừng nhưng giữ clip');
assert.equal(p.layers[3].clip.id, 't1'); assert.equal(p.layers[0].opacity, 1, 'bus T không đổi');
km.setAb(1); p = plan(true);
assert.deepEqual([p.layers[2].opacity, p.layers[2].state, p.layers[3].opacity, p.layers[3].state], [0, 'pause', 1, 'play'], 'ab=1: chỉ thấy B');
km.setAb(0.25); p = plan(true); assert.deepEqual([p.layers[2].opacity, p.layers[3].opacity], [0.6, 0.25], 'ab=0,25: A = 0,8 × 0,75; B = 0,25');
km.setAb(0.5); km.layerSet(ids[2], { bus: 'T', alpha: 1 }); km.layerSet(ids[3], { bus: 'T' });

// 2c) gán vùng LED (18.6): clip mang zoneId của lớp; lớp không gán thì không có khoá zoneId; lớp tạm dừng vẫn mang vùng; lớp trống không có clip
km.layerSet(ids[0], { zoneId: 'zA' }); km.layerSet(ids[3], { zoneId: 'z_full', hidden: true });
p = plan(true);
assert.equal(p.layers[0].clip.zoneId, 'zA', 'lớp gán vùng: clip mang zoneId'); assert.equal(p.layers[0].zoneId, 'zA');
assert.ok(!('zoneId' in p.layers[1].clip), 'lớp không gán vùng: không có zoneId (toàn khung như trước)');
assert.equal(p.layers[3].state, 'pause'); assert.equal(p.layers[3].clip.zoneId, 'z_full', 'lớp tạm dừng vẫn giữ vùng');
assert.equal(CL.v1.zoneId, undefined, 'không sửa clip gốc (mỗi lớp một bản sao)');
km.layerSet(ids[0], { zoneId: '' }); km.layerSet(ids[3], { zoneId: '', hidden: false });
assert.ok(!('zoneId' in plan(true).layers[0].clip), 'bỏ vùng: về toàn khung');
assert.equal(km.layerSet(ids[0], { zoneId: 'có dấu cách!' }).reason, 'INVALID', 'id vùng lạ bị từ chối');

// 3) ẩn / alpha 0 / solo -> 'pause' (vẫn giữ clip để hiện lại ngay), không phải 'empty'
km.layerSet(ids[0], { hidden: true }); p = plan(true);
assert.equal(p.layers[0].state, 'pause'); assert.equal(p.layers[0].clip.id, 'v1', 'lớp ẩn giữ clip'); assert.equal(p.layers[0].opacity, 0);
assert.equal(p.playing, 3, 'lớp tạm dừng không tính là đang chạy');
km.layerSet(ids[0], { hidden: false }); km.layerSet(ids[3], { solo: true }); p = plan(true);
assert.deepEqual(p.layers.map(l => l.state), ['pause', 'pause', 'pause', 'play'], 'có lớp solo: các lớp khác tạm dừng');
km.layerSet(ids[3], { solo: false }); km.layerSet(ids[1], { alpha: 0 }); p = plan(true);
assert.equal(p.layers[1].state, 'pause', 'alpha 0 -> tạm dừng'); km.layerSet(ids[1], { alpha: 1, blend: 'normal' });

// 4) trần video: lớp thấp giữ chỗ, lớp trên bị bỏ (skip) + báo; hình tĩnh/Template không tính
const km2 = new K.Kmix(mem(), { clipHas: id => id in CL }), d2 = km2.get().deck;
km2.layerAdd(); km2.layerAdd();   // 6 lớp
for (let L = 0; L < 6; L++) km2.cellSet(d2, L, 0, L < 4 ? ['v1', 'v2', 'v3', 'v1'][L] : 'i1');
km2.setMaxVideos(2); km2.runCol(0);
p = km2.plan(id => CL[id] || null, true);
assert.deepEqual(p.layers.map(l => l.state), ['play', 'play', 'skip', 'skip', 'play', 'play'], 'trần 2: video thứ 3, 4 bị bỏ; hình tĩnh vẫn chạy');
assert.deepEqual(p.skipped.map(x => x.index), [2, 3]); assert.equal(p.maxVideos, 2); assert.equal(p.layers[2].clip, null, 'lớp bị bỏ không mang clip (không tải gì)');
assert.equal(p.playing, 4);
km2.layerSet(km2.get().layers[0].id, { hidden: true }); p = km2.plan(id => CL[id] || null, true);
assert.equal(p.layers[0].state, 'pause'); assert.equal(p.layers[2].state, 'play', 'lớp ẩn nhả chỗ: video kế tiếp được chạy');
assert.deepEqual(p.skipped.map(x => x.index), [3]);

// 5) clip chưa phát được (mất file / fx): lớp 'empty', không ném lỗi; clipOf ném lỗi cũng an toàn
const km3 = new K.Kmix(mem(), { clipHas: () => true }), d3 = km3.get().deck;
km3.cellSet(d3, 0, 0, 'gone'); km3.cellSet(d3, 1, 0, 'v1'); km3.runCol(0);
p = km3.plan(id => (id === 'gone' ? null : CL[id]), true);
assert.deepEqual(p.layers.map(l => l.state).slice(0, 2), ['empty', 'play'], 'clip không dùng được -> lớp trống, lớp khác vẫn chạy');
p = km3.plan(() => { throw new Error('boom'); }, true); assert.ok(p.layers.every(l => l.state === 'empty'), 'clipOf lỗi -> lớp trống, không ném');

// 6) rời chế độ SMIX: kế hoạch rỗng (dọn hết), trạng thái chạy vẫn còn ở main
p = plan(false);
assert.equal(p.active, false); assert.deepEqual(p.layers, []); assert.equal(km.runningList().length, 4, 'trạng thái đang chạy KHÔNG mất khi rời SMIX');
assert.equal(plan(true).playing, 4, 'vào lại SMIX: vẽ lại đúng như cũ');

// 7) kế hoạch chỉ chứa dữ liệu thuần (gửi qua IPC được), không có hàm
const j = JSON.parse(JSON.stringify(plan(true))); assert.deepEqual(j, plan(true));
assert.ok(p, 'xong');
console.log('kmix-plan-test OK');
