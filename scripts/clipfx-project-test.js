'use strict';
// U8.6 (node) — Cài đặt nguồn của clip đi đúng đường tới Program/SMIX và được lưu trong dự án:
//  1) dự án: clip có fit/vol/tag/onClick/color/xf/key -> lưu -> mở lại (cả kiểu đường dẫn tuyệt đối lẫn «Gói file» tương đối) -> GIỐNG HỆT; clip cũ không có khoá vẫn không có khoá (R2);
//     dữ liệu hỏng trong file dự án bị ép về an toàn, không làm hỏng clip;
//  2) Bàn LED (main/mixer.js restyle): clip đang LÊN SÓNG được đổi cfx tại chỗ (lệnh 'restyle', không đổi onAir/startedAt/vùng), clip khác/không đổi/đang ở Lớp K = không phát gì;
//     cửa sổ vừa mở (sync) nhận cfx mới; tắt hết cài đặt = gỡ khoá cfx;
//  3) SMIX: kế hoạch vẽ (kmix.plan) mang đúng cfx của clip qua clipOf (cùng hàm render với Program).
const assert = require('assert'), fs = require('fs'), os = require('os'), path = require('path');
const P = require('../main/project'), { Clips } = require('../main/clips'), K = require('../main/kmix'), CFX = require('../main/clipfx');
const { Mixer } = require('../main/mixer');

const mem = init => { const m = { ...(init || {}) }; return { get: (k, d) => (m[k] === undefined ? d : JSON.parse(JSON.stringify(m[k]))), set: (k, v) => { m[k] = JSON.parse(JSON.stringify(v)); }, raw: m }; };
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'u86-')), vid = path.join(dir, 'nen.mp4'), img = path.join(dir, 'logo.png');
fs.writeFileSync(vid, 'x'); fs.writeFileSync(img, 'x');
const NOW = new Date('2026-12-08T09:00:00Z');

// ---- 1) dự án
const A = mem(), cl = new Clips(A), T = cl.list().tabs[0].id;
cl.clipSet(T, 0, { type: 'local', file: vid });
cl.clipSet(T, 1, { type: 'image', file: img });
cl.clipSet(T, 2, { type: 'local', file: vid });   // clip cũ: không có khoá cài đặt nguồn
let u = cl.clipUpdate(T, 0, { fit: 'contain', vol: 35, tag: 3, onClick: 'live', color: { br: 130, hue: -20 }, xf: { zoom: 150, dx: 10, rot: 5, cl: 8 }, key: { on: true, color: '#00ff00', thresh: 0.25 } });
assert.equal(u.reason, null);
u = cl.clipUpdate(T, 1, { fit: 'stretch', color: { sat: 0 }, onClick: 'cut' }); assert.equal(u.reason, null);
const dataA = P.collect(A), s0 = dataA.clips.tabs[0].slots;
assert.equal(s0[0].fit, 'contain'); assert.equal(s0[0].vol, 35); assert.equal(s0[0].tag, 3); assert.equal(s0[0].onClick, 'live');
assert.equal(s0[0].color.br, 130); assert.equal(s0[0].xf.zoom, 150); assert.equal(s0[0].key.on, true); assert.equal(s0[0].key.thresh, 0.25);
for (const k of ['fit', 'vol', 'tag', 'onClick', 'color', 'xf', 'key']) assert.ok(!(k in s0[2]), 'clip cũ không có khoá ' + k);

const text = P.serialize(A, { name: 'Cưới', now: NOW });
const r = P.parse(text); assert.equal(r.ok, true); assert.equal(r.droppedTotal, 0);
const B = mem(); P.apply(B, r.project);
assert.deepEqual(P.collect(B).clips, dataA.clips, 'lưu → mở lại: cài đặt nguồn giống hệt');
const t2 = JSON.parse(P.serialize(B, { name: 'Cưới', now: NOW })); assert.deepEqual(t2.clips, JSON.parse(text).clips, 'lưu lần hai ra cùng nội dung lưới clip');
assert.deepEqual(CFX.render(P.collect(B).clips.tabs[0].slots[0]), CFX.render(s0[0]), 'bản kết xuất gửi cửa sổ vẽ giống hệt sau khi mở lại');

// «Gói file» (đường dẫn tương đối) vẫn giữ cài đặt nguồn
const rel = P.serialize(A, { name: 'Gói', now: NOW, mediaMap: { [vid]: 'media/nen.mp4', [img]: 'media/logo.png' } });
assert.equal(JSON.parse(rel).media, 'relative');
const pdir = fs.mkdtempSync(path.join(os.tmpdir(), 'u86p-')); fs.mkdirSync(path.join(pdir, 'media'));
fs.writeFileSync(path.join(pdir, 'media', 'nen.mp4'), 'x'); fs.writeFileSync(path.join(pdir, 'media', 'logo.png'), 'x');
const rr = P.parse(rel, { baseDir: pdir }); assert.equal(rr.ok, true, 'mở gói được');
const C = mem(); P.apply(C, rr.project); const sc = P.collect(C).clips.tabs[0].slots;
for (const k of ['fit', 'vol', 'tag', 'onClick', 'color', 'xf', 'key']) assert.deepEqual(sc[0][k], s0[0][k], 'gói file giữ ' + k);
assert.deepEqual([sc[1].fit, sc[1].onClick, sc[1].color.sat], ['stretch', 'cut', 0]);
assert.ok(!('fit' in sc[2]), 'gói file: clip cũ vẫn sạch');

// file dự án bị sửa tay: giá trị lạ ép về an toàn, clip không mất
const bad = JSON.parse(text); const bs = bad.clips.tabs[0].slots[0];
Object.assign(bs, { fit: 'zoom', vol: 999, tag: -4, onClick: 'nổ', color: { br: 'x', hue: 9999 }, xf: { zoom: -1, rot: 'a', cl: 99, cr: 99 }, key: { on: 'yes', color: 'red', thresh: 7 }, filter: 'url(javascript:1)' });
const rb = P.parse(JSON.stringify(bad)); assert.equal(rb.ok, true);
const D = mem(); P.apply(D, rb.project); const sd = P.collect(D).clips.tabs[0].slots[0];
assert.ok(sd && sd.file === vid, 'clip vẫn còn');
assert.ok(!('filter' in sd), 'khoá lạ bị bỏ');
const rd = CFX.normRender(CFX.render(sd)); assert.ok(rd === null || typeof rd === 'object', 'bản kết xuất vẫn hợp lệ');
const hit = (sd.xf || {}); assert.ok(((hit.cl || 0) + (hit.cr || 0)) <= 95, 'hai mép cắt đối nhau ≤ 95');

// ---- 2) Bàn LED: restyle clip đang lên sóng
const out = []; let t = 1000; const mx = new Mixer(c => out.push(c), () => t);
const URL = 'http://127.0.0.1:5000/f/a.mp4';
const base = { id: 'c1', name: 'Nền', kind: 'video', url: URL, loop: true, audio: false };
const cfxA = CFX.render({ color: { br: 150 } }), cfxB = CFX.render({ color: { br: 150 }, xf: { zoom: 200 }, vol: 40 });
assert.ok(cfxA && cfxB);
assert.equal(mx.restyle({ ...base, cfx: cfxB }), false, 'đang ở Lớp K: không phát gì');
assert.equal(out.length, 0);
mx.doPreview({ ...base, cfx: cfxA }); mx.cut({ ...base, cfx: cfxA, zoneId: 'z1' });
const started = mx.state().program.startedAt; out.length = 0; t = 5000;
assert.equal(mx.restyle({ ...base, id: 'c2', cfx: cfxB }), false, 'clip khác: không đổi'); assert.equal(out.length, 0);
assert.equal(mx.restyle({ ...base, url: 'http://127.0.0.1:5000/f/b.mp4', cfx: cfxB }), false, 'khác file: không đổi');
assert.equal(mx.restyle({ ...base, cfx: cfxA }), false, 'y hệt: không phát lệnh'); assert.equal(out.length, 0);
assert.equal(mx.restyle({ ...base, cfx: cfxB }), true, 'clip đang lên sóng: đổi');
assert.equal(out.length, 1); assert.equal(out[0].type, 'restyle'); assert.deepEqual(out[0].clip.cfx, cfxB);
assert.equal(out[0].clip.zoneId, 'z1', 'giữ vùng LED của clip đang lên sóng');
assert.equal(mx.state().onAir, 'CLIP'); assert.equal(mx.state().program.startedAt, started, 'không phát lại từ đầu (startedAt giữ nguyên)');
assert.deepEqual(mx.syncCmd().clip.cfx, cfxB, 'cửa sổ vừa mở dựng với cfx mới');
assert.deepEqual(mx.syncCmd().previewClip.cfx, cfxB, 'clip soi trước cũng được cập nhật');
out.length = 0;
assert.equal(mx.restyle({ ...base }), true, 'đặt hết về mặc định'); assert.ok(!('cfx' in out[0].clip), 'gỡ khoá cfx'); assert.ok(!('cfx' in mx.syncCmd().clip));
assert.equal(mx.restyle({ ...base, cfx: { filter: 'url(x)' } }), false, 'cfx hỏng bị bỏ = như không có');
assert.equal(mx.restyle(null), null); assert.equal(mx.restyle({ id: '../x' }), null);
mx.toK(); out.length = 0; assert.equal(mx.restyle({ ...base, cfx: cfxA }), false, 'về Lớp K rồi: không phát');

// ---- 3) SMIX: kế hoạch vẽ mang cfx (cùng gridLedClip -> CFX.render như Program)
const E = mem(), ce = new Clips(E), TE = ce.list().tabs[0].id;
const c1 = ce.clipSet(TE, 0, { type: 'local', file: vid }).clip;
ce.clipUpdate(TE, 0, { color: { br: 120 }, xf: { zoom: 130 } });
const km = new K.Kmix(E, { clipHas: id => !!ce.find(id) }), kd = km.get().deck;
km.cellSet(kd, 0, 0, c1.id); assert.equal(km.runCell(0, 0).reason, null);
const clipOf = id => { const f = ce.find(id); if (!f) return null; const c = f.clip, cfx = CFX.render(c); const lc = { id: c.id, name: c.name, kind: 'video', url: URL, loop: true, audio: false }; return cfx ? { ...lc, cfx } : lc; };
const plan = km.plan(clipOf, true), L0 = plan.layers.find(l => l.clip);
assert.ok(L0, 'lớp SMIX có clip'); assert.deepEqual(L0.clip.cfx, CFX.render(ce.find(c1.id).clip), 'SMIX nhận đúng cfx của ô');
ce.clipUpdate(TE, 0, { color: null, xf: null });
const L1 = km.plan(clipOf, true).layers.find(l => l.clip); assert.ok(!('cfx' in L1.clip), 'đặt lại hết: lớp SMIX không còn cfx');

console.log('clipfx-project-test: OK');
