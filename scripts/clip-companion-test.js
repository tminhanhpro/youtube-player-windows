'use strict';
// U10.4a (node) — VIDEO PHÁT KÈM: dữ liệu thuần + lưu trong clip + chống vòng lặp + lưu trong dự án.
//  1) clipcomp.js: normList (≤ 4, mỗi lớp một mục, lớp ngoài 0…7 bị BỎ), compact, same, reaches/wouldLoop, heal, expand;
//  2) clips.js: clipUpdate companions (thay cả danh sách, null/[] = bỏ), chặn tự kèm / clip không còn / vòng A→B→A và A→B→C→A, clip cũ không có khoá (R2);
//  3) dọn khi đọc: clip kèm bị xoá, dữ liệu sửa tay có vòng → cắt, không ném lỗi;
//  4) dự án: lưu → mở lại giống hệt.
const assert = require('assert'), fs = require('fs'), os = require('os'), path = require('path');
const C = require('../main/clipcomp'), { Clips, sanitizeClip } = require('../main/clips'), P = require('../main/project');

// ---- 1) lõi thuần
assert.deepEqual(C.normList(null), []); assert.deepEqual(C.normList('x'), []); assert.deepEqual(C.normList({}), []);
assert.deepEqual(C.normList([{ layer: 1, clipId: 'kaaaaa' }]), [{ layer: 1, clipId: 'kaaaaa' }]);
assert.deepEqual(C.normList([{ layer: '2', clipId: 'kaaaaa' }]), [{ layer: 2, clipId: 'kaaaaa' }], 'lớp dạng chuỗi số nhận được');
for (const bad of [-1, 8, 99, 1.5, 'x', '', null, NaN, [1]]) assert.deepEqual(C.normList([{ layer: bad, clipId: 'kaaaaa' }]), [], 'lớp sai bị BỎ, không kẹp: ' + JSON.stringify(bad));
for (const bad of ['', 'k', 'zaaaaa', 'k<b>x', 5, null, undefined, 'kaaaaaaaaaaaaaaaaaaa']) assert.deepEqual(C.normList([{ layer: 1, clipId: bad }]), [], 'id sai: ' + JSON.stringify(bad));
assert.deepEqual(C.normList([null, 'x', 5, [], { layer: 1 }, { clipId: 'kaaaaa' }]), [], 'mục hỏng bị bỏ');
assert.deepEqual(C.normList([{ layer: 1, clipId: 'kaaaaa' }, { layer: 1, clipId: 'kbbbbb' }]), [{ layer: 1, clipId: 'kaaaaa' }], 'mỗi lớp một mục: giữ cái đầu');
assert.deepEqual(C.normList([{ layer: 1, clipId: 'kaaaaa' }, { layer: 2, clipId: 'kaaaaa' }]).length, 2, 'cùng clip kèm trên hai lớp khác nhau: được');
const five = [0, 1, 2, 3, 4].map(i => ({ layer: i, clipId: 'k' + 'abcde'.repeat(1) + i }));
assert.equal(C.normList(five).length, 4, 'tối đa 4 mục'); assert.deepEqual(C.normList(five).map(x => x.layer), [0, 1, 2, 3]);
assert.deepEqual(C.normList([{ layer: 1, clipId: 'kaaaaa', junk: '<x>' }])[0], { layer: 1, clipId: 'kaaaaa' }, 'khoá lạ bị bỏ');

assert.deepEqual(C.compact({}), {}); assert.deepEqual(C.compact({ companions: [] }), {}); assert.deepEqual(C.compact(null), {}); assert.deepEqual(C.compact({ companions: 'x' }), {});
assert.deepEqual(C.compact({ companions: [{ layer: 1, clipId: 'kaaaaa' }] }), { companions: [{ layer: 1, clipId: 'kaaaaa' }] });
assert.ok(C.same(null, [])); assert.ok(C.same([{ layer: 1, clipId: 'kaaaaa' }], [{ layer: '1', clipId: 'kaaaaa' }])); assert.ok(!C.same([{ layer: 1, clipId: 'kaaaaa' }], [{ layer: 2, clipId: 'kaaaaa' }]));

const G = { kaaaaa: [{ layer: 1, clipId: 'kbbbbb' }], kbbbbb: [{ layer: 2, clipId: 'kccccc' }], kccccc: [] };
const lo = id => G[id] || [];
assert.ok(C.reaches(lo, 'kaaaaa', 'kccccc')); assert.ok(C.reaches(lo, 'kaaaaa', 'kaaaaa')); assert.ok(!C.reaches(lo, 'kccccc', 'kaaaaa'));
assert.ok(C.wouldLoop(lo, 'kccccc', 'kaaaaa'), 'C kèm A khi A→B→C: vòng'); assert.ok(C.wouldLoop(lo, 'kbbbbb', 'kaaaaa'), 'B kèm A khi A→B: vòng');
assert.ok(C.wouldLoop(lo, 'kaaaaa', 'kaaaaa'), 'tự kèm chính mình: vòng'); assert.ok(!C.wouldLoop(lo, 'kaaaaa', 'kccccc'), 'A kèm C (đường tắt) không phải vòng');
assert.ok(!C.wouldLoop(lo, 'kzzzzz', 'kaaaaa'), 'clip lạ kèm A: không vòng');
const cyc = { kaaaaa: [{ layer: 1, clipId: 'kbbbbb' }], kbbbbb: [{ layer: 1, clipId: 'kaaaaa' }] };
assert.equal(C.reaches(id => cyc[id], 'kaaaaa', 'kzzzzz'), false, 'dữ liệu ĐÃ có vòng: reaches vẫn kết thúc'); assert.equal(C.reaches(null, 'a', 'b'), false);
assert.equal(C.reaches(() => { throw new Error('x'); }, 'kaaaaa', 'kbbbbb'), false, 'listOf ném lỗi → coi như không có, không ném lại');

// heal
const hm = C.heal([
  { id: 'kaaaaa', companions: [{ layer: 1, clipId: 'kbbbbb' }, { layer: 2, clipId: 'kaaaaa' }, { layer: 3, clipId: 'kgone1' }] },
  { id: 'kbbbbb', companions: [{ layer: 1, clipId: 'kaaaaa' }, { layer: 2, clipId: 'kccccc' }] },
  { id: 'kccccc', companions: [{ layer: 3, clipId: 'kbbbbb' }] },
  { id: 'kddddd' }
]);
assert.deepEqual(hm.get('kaaaaa'), [{ layer: 1, clipId: 'kbbbbb' }], 'bỏ tự kèm + clip đã mất');
assert.deepEqual(hm.get('kbbbbb'), [{ layer: 2, clipId: 'kccccc' }], 'B→A khép vòng A→B→A: bị cắt, B→C giữ');
assert.ok(!hm.has('kccccc'), 'C→B khép vòng B→C→B: bị cắt hết'); assert.ok(!hm.has('kddddd'));
assert.equal(C.heal(null).size, 0); assert.equal(C.heal([null, 5, {}]).size, 0);

// expand
const EX = { ka0000: [{ layer: 1, clipId: 'kb0000' }, { layer: 2, clipId: 'kc0000' }], kb0000: [{ layer: 3, clipId: 'kd0000' }, { layer: 2, clipId: 'ke0000' }], kc0000: [], kd0000: [], ke0000: [] };
let ex = C.expand('ka0000', 0, id => EX[id]);
assert.deepEqual(ex.plays.map(x => x.layer + ':' + x.clipId), ['1:kb0000', '2:kc0000', '3:kd0000'], 'theo chiều rộng; kèm của clip kèm cũng chạy');
assert.deepEqual(ex.skipped.map(x => x.why + ':' + x.clipId), ['LAYERTAKEN:ke0000'], 'lớp 2 đã có kc0000 → ke0000 bị bỏ');
assert.equal(ex.plays[2].from, 'kb0000', 'ghi rõ clip nào kéo theo');
ex = C.expand('ka0000', 1, id => EX[id]);
assert.ok(!ex.plays.some(x => x.layer === 1), 'không ghi đè lớp của clip vừa bấm'); assert.ok(ex.skipped.some(x => x.why === 'SAMELAYER' && x.clipId === 'kb0000'));
assert.ok(!ex.plays.some(x => x.clipId === 'kd0000'), 'B bị bỏ thì kèm của B không chạy');
const LP = { ka0000: [{ layer: 1, clipId: 'kb0000' }], kb0000: [{ layer: 2, clipId: 'ka0000' }, { layer: 3, clipId: 'kb0000' }] };
ex = C.expand('ka0000', 0, id => LP[id]);
assert.deepEqual(ex.plays.map(x => x.clipId), ['kb0000'], 'dữ liệu còn vòng: vẫn kết thúc, chỉ chạy B'); assert.deepEqual(ex.skipped.map(x => x.why), ['LOOP', 'LOOP']);
assert.deepEqual(C.expand('ka0000', 0, null), { plays: [], skipped: [] }); assert.deepEqual(C.expand('ka0000', 0, () => null), { plays: [], skipped: [] });
assert.deepEqual(C.expand('ka0000', 0, () => { throw new Error('x'); }), { plays: [], skipped: [] }, 'listOf ném lỗi: không chạy gì');
const wide = { kroot0: [0, 1, 2, 3].map(i => ({ layer: i + 1, clipId: 'kw000' + i })), kw0000: [{ layer: 5, clipId: 'kx0000' }], kw0001: [{ layer: 6, clipId: 'ky0000' }], kw0002: [{ layer: 7, clipId: 'kz0000' }] };
assert.equal(C.expand('kroot0', 0, id => wide[id]).plays.length, 7, 'tối đa 7 clip kèm một lần bấm');
ex = C.expand('kroot0', 0, id => wide[id], { max: 5 }); assert.equal(ex.plays.length, 5); assert.ok(ex.skipped.every(x => x.why === 'MAX'));

// ---- 2) lưu trong clip
const mem = init => { const m = { ...(init || {}) }; return { get: (k, d) => (m[k] === undefined ? d : JSON.parse(JSON.stringify(m[k]))), set: (k, v) => { m[k] = JSON.parse(JSON.stringify(v)); }, raw: m }; };
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'u104-')), vid = path.join(dir, 'nen.mp4'), img = path.join(dir, 'logo.png');
fs.writeFileSync(vid, 'x'); fs.writeFileSync(img, 'x');
const A = mem(), cl = new Clips(A), TAB = cl.list().tabs[0].id;
for (let i = 0; i < 5; i++) cl.clipSet(TAB, i, { type: 'local', file: vid, name: 'v' + i });
cl.clipSet(TAB, 5, { type: 'image', file: img }); cl.clipSet(TAB, 6, { type: 'fx', fxId: 'aurora' });
const slot = i => cl.list().tabs[0].slots[i], id = i => slot(i).id;
assert.ok(!('companions' in slot(0)), 'clip mới không có khoá companions (R2)');
let u = cl.clipUpdate(TAB, 0, { companions: [{ layer: 1, clipId: id(1) }, { layer: 2, clipId: id(5) }] });
assert.equal(u.reason, null); assert.deepEqual(u.companionsDropped, []); assert.deepEqual(slot(0).companions, [{ layer: 1, clipId: id(1) }, { layer: 2, clipId: id(5) }], 'kèm cả video lẫn hình');
u = cl.clipUpdate(TAB, 0, { name: 'Đổi tên' }); assert.deepEqual(slot(0).companions.length, 2, 'bản vá không nhắc companions thì giữ nguyên');
u = cl.clipUpdate(TAB, 0, { companions: 'xyz' }); assert.equal(slot(0).companions.length, 2, 'kiểu lạ: bỏ qua bản vá');
u = cl.clipUpdate(TAB, 0, { companions: [{ layer: 3, clipId: id(2) }] }); assert.deepEqual(slot(0).companions, [{ layer: 3, clipId: id(2) }], 'thay cả danh sách, không gộp');
u = cl.clipUpdate(TAB, 0, { companions: [] }); assert.ok(!('companions' in slot(0)), '[] = bỏ hết');
cl.clipUpdate(TAB, 0, { companions: [{ layer: 1, clipId: id(1) }] }); u = cl.clipUpdate(TAB, 0, { companions: null }); assert.ok(!('companions' in slot(0)), 'null = bỏ hết');
// chống vòng
cl.clipUpdate(TAB, 0, { companions: [{ layer: 1, clipId: id(1) }] });   // 0 kèm 1
u = cl.clipUpdate(TAB, 1, { companions: [{ layer: 2, clipId: id(0) }] });
assert.ok(!('companions' in slot(1)), 'B kèm A khi A kèm B: bị chặn'); assert.deepEqual(u.companionsDropped.map(x => x.why), ['LOOP']);
u = cl.clipUpdate(TAB, 1, { companions: [{ layer: 2, clipId: id(2) }] }); assert.equal(u.companionsDropped.length, 0);   // 1 kèm 2
u = cl.clipUpdate(TAB, 2, { companions: [{ layer: 3, clipId: id(0) }, { layer: 4, clipId: id(3) }] });
assert.deepEqual(slot(2).companions, [{ layer: 4, clipId: id(3) }], 'vòng dài A→B→C→A: bị chặn, mục hợp lệ còn lại vẫn giữ'); assert.deepEqual(u.companionsDropped.map(x => x.why), ['LOOP']);
u = cl.clipUpdate(TAB, 3, { companions: [{ layer: 1, clipId: id(3) }] }); assert.ok(!('companions' in slot(3)), 'tự kèm chính mình'); assert.deepEqual(u.companionsDropped.map(x => x.why), ['SELF']);
u = cl.clipUpdate(TAB, 3, { companions: [{ layer: 1, clipId: 'kgone99' }] }); assert.deepEqual(u.companionsDropped.map(x => x.why), ['MISSING'], 'clip không có trong lưới');
u = cl.clipUpdate(TAB, 3, { companions: [{ layer: 9, clipId: id(4) }, { layer: 1, clipId: id(4) }, { layer: 1, clipId: id(2) }] }); assert.deepEqual(slot(3).companions, [{ layer: 1, clipId: id(4) }], 'lớp ngoài khoảng bị bỏ; một lớp một mục');
assert.ok(!C.wouldLoop(i => (cl.find(i) ? cl.find(i).clip.companions || [] : []), id(0), id(2)), 'đường tắt A→C không bị coi là vòng');

// ---- 3) dọn khi đọc
cl.clipClear(TAB, 1);   // xoá clip 1 khỏi lưới: 0 kèm 1 → mục đó biến mất ở lần đọc kế
assert.ok(!('companions' in slot(0)), 'clip kèm đã bị xoá khỏi lưới → mục kèm tự dọn');
const raw = A.raw.clips;
const t0 = raw.tabs[0]; t0.slots[2].companions = [{ layer: 1, clipId: t0.slots[3].id }]; t0.slots[3].companions = [{ layer: 2, clipId: t0.slots[2].id }, { layer: 3, clipId: t0.slots[4].id }];
const healed = new Clips(A).list().tabs[0];
assert.deepEqual(healed.slots[2].companions, [{ layer: 1, clipId: t0.slots[3].id }], 'dữ liệu sửa tay có vòng 2↔3: mục sau bị cắt, mục đầu giữ');
assert.deepEqual(healed.slots[3].companions, [{ layer: 3, clipId: t0.slots[4].id }], 'mục không khép vòng của clip 3 vẫn giữ');
t0.slots[4].companions = [{ layer: 'x', clipId: '<script>' }, 5, null, { layer: 1, clipId: t0.slots[4].id }]; assert.ok(!('companions' in new Clips(A).list().tabs[0].slots[4]), 'dữ liệu hỏng/tự kèm → ép về không có, không ném lỗi');
assert.ok(!('companions' in sanitizeClip({ id: 'kabcde', type: 'local', file: vid, companions: [] })), 'rỗng không được ghi');
assert.deepEqual(sanitizeClip({ id: 'kabcde', type: 'image', file: img, companions: [{ layer: 1, clipId: 'kfghij' }] }).companions, [{ layer: 1, clipId: 'kfghij' }], 'hình cũng có thể kéo theo clip kèm');

// ---- 4) lưu trong dự án
const NOW = new Date('2026-12-09T09:00:00Z');
const D = mem(), cd = new Clips(D), T0 = cd.list().tabs[0].id;
for (let i = 0; i < 3; i++) cd.clipSet(T0, i, { type: 'local', file: vid });
const ids = cd.list().tabs[0].slots.map(c => c && c.id);
cd.clipUpdate(T0, 0, { companions: [{ layer: 1, clipId: ids[1] }, { layer: 2, clipId: ids[2] }] });
const dataD = P.collect(D); assert.equal(dataD.clips.tabs[0].slots[0].companions.length, 2); assert.ok(!('companions' in dataD.clips.tabs[0].slots[1]), 'clip cũ không có khoá companions');
const text = P.serialize(D, { name: 'Cưới', now: NOW }), r = P.parse(text); assert.equal(r.ok, true); assert.equal(r.droppedTotal, 0);
const E = mem(); P.apply(E, r.project);
assert.deepEqual(P.collect(E).clips, dataD.clips, 'lưu → mở lại: clip kèm giống hệt');
const rel = P.serialize(D, { name: 'Gói', now: NOW, mediaMap: { [vid]: 'media/nen.mp4' } });
const pdir = fs.mkdtempSync(path.join(os.tmpdir(), 'u104p-')); fs.mkdirSync(path.join(pdir, 'media')); fs.writeFileSync(path.join(pdir, 'media', 'nen.mp4'), 'x');
const rr = P.parse(rel, { baseDir: pdir }); assert.equal(rr.ok, true); const F = mem(); P.apply(F, rr.project);
assert.deepEqual(P.collect(F).clips.tabs[0].slots[0].companions, dataD.clips.tabs[0].slots[0].companions, 'gói file giữ clip kèm');

console.log('clip-companion-test: OK');
