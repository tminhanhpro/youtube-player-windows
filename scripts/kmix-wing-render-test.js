'use strict';
// U5.2 (node) — KẾ HOẠCH VẼ CÁNH GÀ (main/kmix.js renderPlan) + toán lát cắt (renderer/kmixlayers.js coverSource/normWing):
//  - độc lập (mặc định) = kế hoạch y như cũ, KHÔNG có trường `wing` (R1/R2);
//  - nhân đôi/chia: mọi cánh nhận clip của cánh dẫn đầu; hàng có `wing` { src, lead, from }; cánh không phải lead không tự tải (bộ vẽ dựa vào `wing`);
//  - MỘT video chung = tính 1 video vào trần maxVideos (không phải N); lớp dẫn đầu ẩn mà cánh khác còn hiện thì video vẫn chạy; vượt trần thì cả nhóm 'skip';
//  - clip nguồn là Template/nền động -> không gộp (mỗi cánh tự dựng bản của mình), không có `wing`;
//  - lớp thường/lớp chính không bị ảnh hưởng; chưa chạy gì thì không có hàng nào có `wing`;
//  - coverSource: lát 1/3 chiều ngang của clip 1920×1080 vào ô 600×1080 (cover) đúng mép; số lạ -> null; normWing: giá trị lạ -> null (R4).
const assert = require('assert');
const K = require('../main/kmix'), { Kmix } = K;
const KL = require('../renderer/kmixlayers');
const J = x => JSON.parse(JSON.stringify(x));
const mem = () => { const m = {}; return { get: (k, d) => (m[k] === undefined ? d : m[k]), set: (k, v) => { m[k] = JSON.parse(JSON.stringify(v)); } }; };
const CLIPS = { v1: 'video', v2: 'video', v3: 'video', i1: 'image', t1: 'tpl', f1: 'fx' };
const clipOf = id => (CLIPS[id] ? { id, kind: CLIPS[id], url: 'u/' + id } : null);
function make(wing, mode) {
  const km = new Kmix(mem(), { clipHas: id => !!CLIPS[id] });
  const ids = [0, 1, 2, 3].map(i => km.get().layers[i].id);
  km.layerSet(ids[1], { role: wing, zoneId: 'z1' }); km.layerSet(ids[2], { role: wing, zoneId: 'z2' }); km.layerSet(ids[3], { role: wing, zoneId: 'z3' });
  if (mode) km.setWingMode(mode);
  return { km, ids };
}
const run = (km, L, c, cl) => { assert.equal(km.cellSet(null, L, c, cl).reason, null); assert.equal(km.runCell(L, c).reason, null); };

// ---- độc lập: y như cũ, không có `wing`
{
  const { km, ids } = make('wing'); run(km, 1, 0, 'v1'); run(km, 2, 0, 'v2');
  const p = J(km.plan(clipOf, true));
  assert.ok(p.layers.every(r => !('wing' in r)), 'độc lập: không có wing');
  assert.deepEqual(p.layers.map(r => r.clip && r.clip.id), [null, 'v1', 'v2', null], 'mỗi cánh một clip riêng');
  assert.equal(p.playing, 2);
  // chưa phát gì + chế độ chia: không hàng nào có wing
  const e = make('wing', 'split'); assert.ok(J(e.km.plan(clipOf, true)).layers.every(r => !('wing' in r)));
  // không có cánh nào (role mặc định) + chế độ chia: y như cũ
  const n = make('normal', 'split'); run(n.km, 1, 0, 'v1'); assert.ok(J(n.km.plan(clipOf, true)).layers.every(r => !('wing' in r)));
}

// ---- nhân đôi: cả clip vào từng cánh, 1 video
{
  const { km, ids } = make('wing', 'duplicate'); run(km, 1, 0, 'v1');
  const p = J(km.plan(clipOf, true));
  const w = p.layers.filter(r => r.wing);
  assert.deepEqual(w.map(r => r.id), [ids[1], ids[2], ids[3]], 'ba cánh trong nhóm');
  assert.deepEqual(w.map(r => r.clip.id), ['v1', 'v1', 'v1'], 'mọi cánh cùng clip');
  assert.deepEqual(w.map(r => r.clip.zoneId), ['z1', 'z2', 'z3'], 'mỗi cánh đúng vùng LED của mình');
  assert.deepEqual(w.map(r => r.wing.lead), [true, false, false]); assert.ok(w.every(r => r.wing.from === ids[1]));
  assert.ok(w.every(r => r.wing.src.x === 0 && r.wing.src.w === 1 && r.wing.src.h === 1), 'nhân đôi: cả clip');
  assert.deepEqual(w.map(r => r.state), ['play', 'play', 'play']); assert.equal(p.playing, 3);
  assert.ok(!('wing' in p.layers[0]), 'lớp thường không có wing');
}

// ---- chia: lát ngang 1/3
{
  const { km, ids } = make('wing', 'split'); run(km, 1, 0, 'v1');
  const w = J(km.plan(clipOf, true)).layers.filter(r => r.wing);
  assert.deepEqual(w.map(r => r.wing.src.x), [0, 0.333333, 0.666667]); assert.ok(w.every(r => r.wing.src.w === 0.333333 && r.wing.src.y === 0 && r.wing.src.h === 1));
  // nguồn là cánh 2 (cánh 1 trống) -> lát vẫn theo thứ tự cánh, lead = cánh 2
  const b = make('wing', 'split'); run(b.km, 2, 0, 'v2');
  const wb = J(b.km.plan(clipOf, true)).layers.filter(r => r.wing);
  assert.deepEqual(wb.map(r => r.clip.id), ['v2', 'v2', 'v2']); assert.deepEqual(wb.map(r => r.wing.lead), [false, true, false]); assert.ok(wb.every(r => r.wing.from === b.ids[2]));
  // clip hình (không phải video) cũng gộp được
  const c = make('wing', 'split'); run(c.km, 1, 0, 'i1'); assert.equal(J(c.km.plan(clipOf, true)).layers.filter(r => r.wing).length, 3);
}

// ---- trần video: nhóm chỉ tính 1 video
{
  const { km, ids } = make('wing', 'duplicate'); run(km, 1, 0, 'v1');
  km.setMaxVideos ? km.setMaxVideos(1) : null;
  const s = km._load(); s.maxVideos = 1; km._save(s);
  const p = J(km.plan(clipOf, true));
  assert.equal(p.maxVideos, 1);
  assert.deepEqual(p.layers.filter(r => r.wing).map(r => r.state), ['play', 'play', 'play'], '3 cánh nhưng 1 video: không vượt trần 1');
  assert.deepEqual(p.skipped, []);
  // thêm một video riêng ở lớp thường (lớp 0 — dưới): trần 1 bị lớp 0 chiếm trước -> cả nhóm cánh bị bỏ
  run(km, 0, 1, 'v2');
  const q = J(km.plan(clipOf, true));
  assert.deepEqual(q.layers[0].state, 'play'); assert.deepEqual(q.layers.slice(1).map(r => r.state), ['skip', 'skip', 'skip'], 'vượt trần: cả nhóm skip');
  assert.equal(q.skipped.length, 3);
  assert.ok(q.layers.slice(1).every(r => r.clip === null && !r.wing), 'skip -> không có clip, không có wing');
  // trần 2: lớp thường + nhóm cánh = 2 video, đủ
  const s2 = km._load(); s2.maxVideos = 2; km._save(s2);
  assert.deepEqual(J(km.plan(clipOf, true)).layers.map(r => r.state), ['play', 'play', 'play', 'play']);
}

// ---- lớp dẫn đầu ẩn, cánh khác còn hiện: video vẫn chạy
{
  const { km, ids } = make('wing', 'duplicate'); run(km, 1, 0, 'v1');
  assert.equal(km.layerSet(ids[1], { hidden: true }).reason, null);
  const p = J(km.plan(clipOf, true)), w = p.layers.filter(r => r.wing);
  assert.equal(w[0].opacity, 0, 'lớp dẫn đầu ẩn'); assert.equal(w[0].state, 'play', 'nhưng vẫn là bộ giải mã đang chạy'); assert.deepEqual(w.slice(1).map(r => r.state), ['play', 'play']);
  // ẩn cả nhóm -> tạm dừng hết
  km.layerSet(ids[2], { hidden: true }); km.layerSet(ids[3], { hidden: true });
  assert.deepEqual(J(km.plan(clipOf, true)).layers.filter(r => r.wing).map(r => r.state), ['pause', 'pause', 'pause']);
  // chỉ ẩn cánh 3 (còn 1,2 hiện): cánh 3 pause, lát của cánh khác không xê dịch
  const m = make('wing', 'split'); run(m.km, 1, 0, 'v1'); m.km.layerSet(m.ids[3], { hidden: true });
  const wm = J(m.km.plan(clipOf, true)).layers.filter(r => r.wing);
  assert.deepEqual(wm.map(r => r.state), ['play', 'play', 'pause']); assert.deepEqual(wm.map(r => r.wing.src.x), [0, 0.333333, 0.666667]);
}

// ---- Template / nền động: không gộp
for (const id of ['t1', 'f1']) {
  const { km } = make('wing', 'split'); run(km, 1, 0, id);
  const p = J(km.plan(clipOf, true));
  assert.ok(p.layers.every(r => !('wing' in r)), id + ': không gộp');
  assert.deepEqual(p.layers.slice(1).map(r => r.clip && r.clip.id), [id, id, id], id + ': mỗi cánh tự dựng bản của mình');
}
// clip mất file (clipOf -> null): không lỗi, cánh rỗng
{ const { km } = make('wing', 'duplicate'); run(km, 1, 0, 'v1'); const p = J(km.plan(() => null, true)); assert.ok(p.layers.every(r => r.state === 'empty' && !r.wing)); assert.doesNotThrow(() => km.plan(() => { throw new Error('x'); }, true)); }
// rời SMIX
{ const { km } = make('wing', 'split'); run(km, 1, 0, 'v1'); assert.equal(km.plan(clipOf, false).active, false); }

// ---- tương thích: kế hoạch qua JSON, hàm không sửa state
{ const { km } = make('wing', 'split'); run(km, 1, 0, 'v1'); const s = J(km._load()); km.plan(clipOf, true); assert.deepEqual(J(km._load()), s); }

// ---- toán lát cắt
{
  const r = (a, b) => assert.ok(Math.abs(a - b) < 1e-6, a + ' != ' + b);
  // clip 1920×1080, lát 1/3 đầu (640×1080) vào ô 600×1080: cover => cao vừa khít 1080, rộng 600/1080*1080 = 600 > 640? -> k = max(600/640, 1) = 1
  let c = KL.coverSource(1920, 1080, { x: 0, y: 0, w: 1 / 3, h: 1 }, 600, 1080);
  r(c.sy, 0); r(c.sh, 1080); r(c.sw, 600); r(c.sx, 20);   // cắt 20 px mỗi bên của lát 640
  // ô rộng hơn lát (1280×360): k = max(1280/640, 360/1080) = 2 -> sw=640, sh=180 (cắt giữa theo chiều dọc)
  c = KL.coverSource(1920, 1080, { x: 1 / 3, y: 0, w: 1 / 3, h: 1 }, 1280, 360);
  r(c.sx, 640); r(c.sw, 640); r(c.sh, 180); r(c.sy, 450);
  // cả clip vào ô cùng tỉ lệ: lấy trọn
  c = KL.coverSource(1920, 1080, { x: 0, y: 0, w: 1, h: 1 }, 960, 540); r(c.sx, 0); r(c.sy, 0); r(c.sw, 1920); r(c.sh, 1080);
  for (const bad of [[0, 1080], [1920, 0], [NaN, 1], [1, 1, null], [1920, 1080, { x: 0, y: 0, w: 0, h: 1 }]]) assert.equal(KL.coverSource(bad[0], bad[1], bad[2] === undefined ? { x: 0, y: 0, w: 1, h: 1 } : bad[2], 10, 10), null);
  assert.equal(KL.coverSource(10, 10, { x: 0, y: 0, w: 1, h: 1 }, 0, 10), null);
  // normWing: giá trị lạ -> null
  const ok = { src: { x: 0, y: 0, w: 0.5, h: 1 }, lead: true, from: 'a' };
  assert.deepEqual(KL.normWing(ok), ok);
  for (const bad of [null, 5, {}, { ...ok, from: 7 }, { ...ok, src: null }, { ...ok, src: { x: 0, y: 0, w: 0, h: 1 } }, { ...ok, src: { x: 0.6, y: 0, w: 0.6, h: 1 } }, { ...ok, src: { x: -1, y: 0, w: 1, h: 1 } }, { ...ok, src: { x: 'a', y: 0, w: 1, h: 1 } }]) assert.equal(KL.normWing(bad), null, JSON.stringify(bad));
  assert.equal(KL.normWing({ ...ok, lead: 'yes' }).lead, false, 'lead chỉ nhận đúng true');
}
console.log('kmix-wing-render-test OK');
