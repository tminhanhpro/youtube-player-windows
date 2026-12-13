'use strict';
// U10.3a (node) — TRIM clip: dữ liệu thuần + lưu trong clip + đi tới Bàn LED/SMIX + lưu trong dự án.
//  1) cliptrim.js: ép giá trị, compact chỉ khoá khác 0, ra gần vào bị đẩy ra xa, theo thời lượng thật, step/range/length, parseTime/fmtTime;
//  2) clips.js: clipUpdate trim (gộp từng khoá, null = bỏ), chỉ clip video, clip cũ không có khoá `trim` (R2), dữ liệu hỏng bị ép;
//  3) mixer.normClip: chỉ video mang trim, ảnh/mẫu/nền động thì không; restyle: đổi trim của clip đang lên sóng → lệnh 'restyle';
//  4) dự án: lưu → mở lại giống hệt.
const assert = require('assert'), fs = require('fs'), os = require('os'), path = require('path');
const T = require('../main/cliptrim'), { Clips, sanitizeClip } = require('../main/clips'), P = require('../main/project');
const { Mixer, normClip } = require('../main/mixer');

// ---- 1) lõi thuần
assert.deepEqual(T.normTrim(null), { in: 0, out: 0 });
assert.deepEqual(T.normTrim({ in: 5, out: 20 }), { in: 5, out: 20 });
assert.deepEqual(T.normTrim({ in: '5.5', out: '20' }), { in: 5.5, out: 20 }, 'chuỗi số hợp lệ nhận được');
assert.deepEqual(T.normTrim({ in: -3, out: -1 }), { in: 0, out: 0 }, 'âm → 0');
assert.deepEqual(T.normTrim({ in: 'abc', out: NaN }), { in: 0, out: 0 }, 'hỏng → mặc định, không ném lỗi');
assert.deepEqual(T.normTrim({ in: '', out: '  ' }), { in: 0, out: 0 }, 'chuỗi rỗng không thành 0 giả');
assert.deepEqual(T.normTrim({ in: 10, out: 10 }), { in: 10, out: 10.1 }, 'ra = vào → đẩy ra xa MIN_LEN');
assert.deepEqual(T.normTrim({ in: 10, out: 4 }), { in: 10, out: 10.1 }, 'ra < vào → đẩy ra xa');
assert.deepEqual(T.normTrim({ in: 1e9, out: 1e9 }), { in: T.MAX_SEC, out: 36000.1 }, 'phi lý bị kẹp trần');
assert.deepEqual(T.normTrim([1, 2]), { in: 0, out: 0 }, 'mảng không phải trim');
assert.deepEqual(T.normTrim({ in: 99, out: 200 }, 60), { in: 59.9, out: 0 }, 'theo thời lượng: vào ≤ dur − MIN_LEN, ra ≥ dur = tới hết');
assert.deepEqual(T.normTrim({ in: 10, out: 59.95 }, 60), { in: 10, out: 59.95 });
assert.deepEqual(T.normTrim({ in: 59.95, out: 0 }, 60), { in: 59.9, out: 0 });

assert.deepEqual(T.compact({ type: 'local', trim: { in: 0, out: 0 } }), {}, 'mặc định → không ghi gì');
assert.deepEqual(T.compact({ type: 'local', trim: { in: 3 } }), { trim: { in: 3 } });
assert.deepEqual(T.compact({ type: 'local', trim: { out: 9 } }), { trim: { out: 9 } });
assert.deepEqual(T.compact({ type: 'local', trim: { in: 3, out: 9 } }), { trim: { in: 3, out: 9 } });
assert.deepEqual(T.compact({ type: 'image', trim: { in: 3, out: 9 } }), {}, 'ảnh không có trim');
assert.deepEqual(T.compact({ type: 'fx', trim: { in: 3 } }), {}); assert.deepEqual(T.compact(null), {});

assert.equal(T.render({ type: 'local' }), null); assert.equal(T.render({ type: 'local', trim: {} }), null);
assert.deepEqual(T.render({ type: 'local', trim: { in: 2 } }), { in: 2 });
assert.deepEqual(T.render({ kind: 'video', trim: { in: 2, out: 8 } }), { in: 2, out: 8 });
assert.equal(T.render({ kind: 'image', trim: { in: 2 } }), null);
assert.deepEqual(T.normRender({ in: 1, out: 2, junk: '<x>' }), { in: 1, out: 2 }, 'khoá lạ bị bỏ');
assert.equal(T.normRender('x'), null); assert.equal(T.normRender([1]), null); assert.equal(T.normRender({ in: 0 }), null);

assert.ok(T.same({ in: 1, out: 0 }, { in: 1 })); assert.ok(!T.same({ in: 1 }, { in: 2 })); assert.ok(T.same(null, {}));
assert.deepEqual(T.range({ in: 5, out: 20 }, 60), { start: 5, end: 20 });
assert.deepEqual(T.range({ in: 5 }, 60), { start: 5, end: 60 });
assert.deepEqual(T.range(null, 60), { start: 0, end: 60 });
assert.deepEqual(T.range({ in: 5 }, 0), { start: 5, end: 0 }, 'chưa biết thời lượng');
assert.equal(T.length({ in: 5, out: 20 }, 60), 15); assert.equal(T.length({ in: 5 }, 60), 55);
assert.equal(T.length({ in: 5 }, 0), null, 'chưa biết thời lượng và không có điểm ra');
assert.equal(T.length({ in: 5, out: 8 }, 0), 3, 'có điểm ra thì biết độ dài dù chưa biết thời lượng');
assert.equal(T.step(19.99, { in: 5, out: 20 }, 60), 'wrap', 'sát điểm ra (≤ 0,02 s) là hết vòng');
assert.equal(T.step(19.9, { in: 5, out: 20 }, 60), 'play', 'còn 0,1 s thì chưa hết vòng'); assert.equal(T.step(12, { in: 5, out: 20 }, 60), 'play'); assert.equal(T.step(50, { in: 5 }, 60), 'play', 'không có điểm ra: không bao giờ wrap');
assert.equal(T.step(NaN, { in: 5, out: 20 }), 'play');

assert.equal(T.parseTime('83.5'), 83.5); assert.equal(T.parseTime('1:23.5'), 83.5); assert.equal(T.parseTime('1:02:03'), 3723);
assert.equal(T.parseTime('1:23,5'), 83.5, 'dấu phẩy kiểu Việt'); assert.equal(T.parseTime(' 7 '), 7);
for (const bad of ['', 'abc', '1:2:3:4', '-5', '1:75x', null, undefined, {}, '1::2']) assert.equal(T.parseTime(bad), null, 'sai dạng: ' + JSON.stringify(bad));
assert.equal(T.parseTime(12.34), 12.34); assert.equal(T.parseTime(-1), null);
assert.equal(T.fmtTime(0), '0:00.0'); assert.equal(T.fmtTime(83.5), '1:23.5'); assert.equal(T.fmtTime(3723), '1:02:03.0'); assert.equal(T.fmtTime(NaN), '0:00.0'); assert.equal(T.fmtTime(59.96), '1:00.0', 'làm tròn lên phút');
for (const s of [0, 0.5, 12.3, 83.5, 600, 3723.4]) assert.equal(T.parseTime(T.fmtTime(s)), Math.round(s * 10) / 10, 'fmt ⇄ parse ' + s);

// ---- 2) lưu trong clip
const mem = init => { const m = { ...(init || {}) }; return { get: (k, d) => (m[k] === undefined ? d : JSON.parse(JSON.stringify(m[k]))), set: (k, v) => { m[k] = JSON.parse(JSON.stringify(v)); }, raw: m }; };
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'u103-')), vid = path.join(dir, 'nen.mp4'), img = path.join(dir, 'logo.png');
fs.writeFileSync(vid, 'x'); fs.writeFileSync(img, 'x');
const A = mem(), cl = new Clips(A), TAB = cl.list().tabs[0].id;
cl.clipSet(TAB, 0, { type: 'local', file: vid });
cl.clipSet(TAB, 1, { type: 'image', file: img });
cl.clipSet(TAB, 2, { type: 'local', file: vid });
cl.clipSet(TAB, 3, { type: 'fx', fxId: 'aurora' });
const slot = i => cl.list().tabs[0].slots[i];
assert.ok(!('trim' in slot(0)), 'clip mới không có khoá trim (R2)');

let u = cl.clipUpdate(TAB, 0, { trim: { in: 5, out: 20 } }); assert.equal(u.reason, null);
assert.deepEqual(slot(0).trim, { in: 5, out: 20 });
u = cl.clipUpdate(TAB, 0, { trim: { in: 8 } }); assert.deepEqual(slot(0).trim, { in: 8, out: 20 }, 'đổi riêng điểm vào không mất điểm ra');
u = cl.clipUpdate(TAB, 0, { trim: { out: 0 } }); assert.deepEqual(slot(0).trim, { in: 8 }, 'ra = 0 → bỏ khoá out');
u = cl.clipUpdate(TAB, 0, { name: 'Đổi tên' }); assert.deepEqual(slot(0).trim, { in: 8 }, 'bản vá không nhắc trim thì giữ nguyên');
u = cl.clipUpdate(TAB, 0, { trim: 'xyz' }); assert.deepEqual(slot(0).trim, { in: 8 }, 'kiểu lạ: bỏ qua bản vá');
u = cl.clipUpdate(TAB, 0, { trim: { in: 'abc', out: 'zz' } }); assert.ok(!('trim' in slot(0)), 'giá trị hỏng ép về mặc định (không ném lỗi)');
cl.clipUpdate(TAB, 0, { trim: { in: 3, out: 9 } }); cl.clipUpdate(TAB, 0, { trim: null }); assert.ok(!('trim' in slot(0)), 'null = bỏ cắt');
cl.clipUpdate(TAB, 0, { trim: { in: 10, out: 4 } }); assert.deepEqual(slot(0).trim, { in: 10, out: 10.1 }, 'ra < vào → đẩy ra xa');
cl.clipUpdate(TAB, 1, { trim: { in: 2 } }); assert.ok(!('trim' in slot(1)), 'ảnh không nhận trim');
cl.clipUpdate(TAB, 3, { trim: { in: 2 } }); assert.ok(!('trim' in slot(3)), 'nền động không nhận trim');
assert.ok(!('trim' in sanitizeClip({ id: 'kabcde', type: 'local', file: vid, trim: { in: 0, out: 0 } })), 'trim mặc định không được ghi');
assert.deepEqual(sanitizeClip({ id: 'kabcde', type: 'local', file: vid, trim: { in: 2.34567, out: 9 } }).trim, { in: 2.346, out: 9 }, 'làm tròn mili-giây');
// sanitizeTab đọc lại dữ liệu đã lưu (kể cả bị sửa tay)
const raw = A.raw.clips; raw.tabs[0].slots[0].trim = { in: -5, out: 'x', evil: '<script>' };
assert.ok(!('trim' in new Clips(A).list().tabs[0].slots[0]), 'dữ liệu lưu bị sửa hỏng → ép về không cắt');

// ---- 3) đi tới Bàn LED / SMIX
const base = { id: 'k1', name: 'a', kind: 'video', path: '/x/a.mp4', url: 'http://127.0.0.1:1/a.mp4' };
assert.deepEqual(normClip({ ...base, trim: { in: 2, out: 9 } }).trim, { in: 2, out: 9 });
assert.ok(!('trim' in normClip(base)), 'không có trim = không có khoá (như cũ)');
assert.ok(!('trim' in normClip({ ...base, trim: { in: 0, out: 0 } })));
assert.ok(!('trim' in normClip({ ...base, kind: 'image', trim: { in: 2 } })), 'ảnh không mang trim');
assert.deepEqual(normClip({ ...base, trim: { in: 2, junk: 1 } }).trim, { in: 2 }, 'khoá lạ bị bỏ');
assert.ok(!('trim' in normClip({ ...base, trim: 'x' })));

const cmds = []; const mx = new Mixer(c => cmds.push(c), () => 1000);
const clipA = normClip(base);
mx.take(clipA, null); cmds.length = 0;
assert.equal(mx.restyle({ ...clipA, trim: { in: 3 } }), true, 'đổi trim của clip đang lên sóng → Program đổi');
assert.equal(cmds.length, 1); assert.equal(cmds[0].type, 'restyle'); assert.deepEqual(cmds[0].clip.trim, { in: 3 });
cmds.length = 0;
assert.equal(mx.restyle({ ...clipA, trim: { in: 3 } }), false, 'y hệt → không phát lại'); assert.equal(cmds.length, 0);
assert.equal(mx.restyle(clipA), true, 'bỏ trim → cũng đổi tại chỗ'); assert.ok(!('trim' in cmds[0].clip));
assert.equal(mx.restyle({ ...clipA, id: 'k2', trim: { in: 1 } }), false, 'clip khác không liên quan');

// ---- 4) lưu trong dự án
const NOW = new Date('2026-12-09T09:00:00Z');
const D = mem(), cd = new Clips(D), T0 = cd.list().tabs[0].id;
cd.clipSet(T0, 0, { type: 'local', file: vid }); cd.clipSet(T0, 1, { type: 'local', file: vid });
cd.clipUpdate(T0, 0, { trim: { in: 4.5, out: 30 } });
const dataD = P.collect(D); assert.deepEqual(dataD.clips.tabs[0].slots[0].trim, { in: 4.5, out: 30 }); assert.ok(!('trim' in dataD.clips.tabs[0].slots[1]), 'clip cũ không có khoá trim');
const text = P.serialize(D, { name: 'Cưới', now: NOW }), r = P.parse(text); assert.equal(r.ok, true); assert.equal(r.droppedTotal, 0);
const E = mem(); P.apply(E, r.project);
assert.deepEqual(P.collect(E).clips, dataD.clips, 'lưu → mở lại: trim giống hệt');
const rel = P.serialize(D, { name: 'Gói', now: NOW, mediaMap: { [vid]: 'media/nen.mp4' } });
const pdir = fs.mkdtempSync(path.join(os.tmpdir(), 'u103p-')); fs.mkdirSync(path.join(pdir, 'media')); fs.writeFileSync(path.join(pdir, 'media', 'nen.mp4'), 'x');
const rr = P.parse(rel, { baseDir: pdir }); assert.equal(rr.ok, true); const F = mem(); P.apply(F, rr.project);
assert.deepEqual(P.collect(F).clips.tabs[0].slots[0].trim, { in: 4.5, out: 30 }, 'gói file giữ trim');

console.log('clip-trim-test: OK');
