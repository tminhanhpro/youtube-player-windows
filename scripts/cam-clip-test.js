'use strict';
// U10.5a (node) — NGUỒN CAMERA, phần dữ liệu ở main: clip loại `cam` trong lưới (clips.js), clip Bàn LED kind 'cam' (mixer.js),
// trần số video của SMIX (kmix.js), thư viện → lưới (medialibctl.js), lưu trong dự án, và các chỗ nối ở main.js / server.js.
//  1) sanitizeClip: deviceId đúng dạng mới nhận, nhãn tuỳ chọn, không có file/trim, loop/audio/rate mặc định, cài đặt nguồn + phát kèm vẫn giữ;
//  2) Clips: thêm (ensureSrcs/clipFillSrcs) không nhân đôi cùng thiết bị, «Đổi camera» tại chỗ (clipUpdate), find/findBySrc, nextAfter bỏ qua cam, missing luôn false;
//  3) mixer.camClip / normClip: id ổn định theo thiết bị, đổi thiết bị thì id đổi, hỏng → null, giao diện không tự tạo được clip cam, cfx/zoneId giữ, trim không giữ;
//  4) kmix.renderPlan: camera tính vào trần số video (cap 1: lớp cam + lớp video → một lớp bị bỏ);
//  5) medialibctl.clipSrcs: mục camera → nguồn `cam`; clip tạo ra phát được;
//  6) dự án: lưu → mở lại giống hệt, gói file không đụng cam; 7) main.js / server.js có nối loại cam.
const assert = require('assert'), fs = require('fs'), os = require('os'), path = require('path');
const { Clips, sanitizeClip, sameSrc, TYPES } = require('../main/clips');
const M = require('../main/mixer'), K = require('../main/kmix'), P = require('../main/project'), PACK = require('../main/projectpack');
const { MediaLibCtl } = require('../main/medialibctl');

const mem = () => { const d = {}; return { d, get: (k, def) => (d[k] === undefined ? def : JSON.parse(JSON.stringify(d[k]))), set: (k, v) => { d[k] = JSON.parse(JSON.stringify(v)); } }; };
const DEV = 'a1b2c3d4e5f6a7b8c9d0e1f2a3b4c5d6e7f8a9b0c1d2e3f4a5b6c7d8e9f0a1b2';

// ---- 1) sanitizeClip
assert.ok(TYPES.includes('cam'), 'cam nằm trong các loại clip');
let c = sanitizeClip({ id: 'kcam001', type: 'cam', deviceId: DEV, label: 'Logitech C920 (046d:082d)' });
assert.ok(c, 'clip cam hợp lệ'); assert.equal(c.type, 'cam'); assert.equal(c.deviceId, DEV); assert.equal(c.label, 'Logitech C920 (046d:082d)'); assert.equal(c.name, 'Logitech C920 (046d:082d)'.slice(0, 40), 'tên mặc định = nhãn thiết bị (≤ 40 ký tự)');
assert.equal(c.loop, true); assert.equal(c.audio, false); assert.equal(c.rate, 1);
assert.ok(!('file' in c), 'camera không có file'); assert.ok(!('trim' in c), 'camera không có trim');
c = sanitizeClip({ id: 'kcam002', type: 'cam', deviceId: 'default' }); assert.equal(c.name, 'Camera', 'không nhãn → tên «Camera»'); assert.ok(!('label' in c), 'không nhãn thì không có khoá label');
c = sanitizeClip({ id: 'kcam003', type: 'cam', deviceId: 'x1', name: 'Máy quay sân khấu', trim: { in: 5, out: 9 }, file: 'C:\\a.mp4' });
assert.equal(c.name, 'Máy quay sân khấu'); assert.ok(!('trim' in c), 'trim lạ trên clip cam bị bỏ'); assert.ok(!('file' in c), 'file lạ trên clip cam bị bỏ');
for (const bad of [undefined, null, '', ' ', 'a b', "a'b", 'a"b', '../x', 'a/b', 'a\\b', '<x>', 'x'.repeat(201), 5, {}, []]) assert.equal(sanitizeClip({ id: 'kcam004', type: 'cam', deviceId: bad }), null, 'deviceId sai bị loại: ' + JSON.stringify(bad));
assert.equal(sanitizeClip({ id: 'kcam005', type: 'cam', deviceId: 'x'.repeat(200) }).deviceId.length, 200, '200 ký tự là mức cuối được nhận');
assert.equal(sanitizeClip({ id: 'kcam006', type: 'cam', deviceId: 'x', label: '<b>' + 'Q'.repeat(200) + '</b>' }).label.length <= 60, true, 'nhãn dài bị cắt');
assert.equal(sanitizeClip({ id: 'bad id', type: 'cam', deviceId: 'x' }), null, 'id clip sai vẫn loại');
c = sanitizeClip({ id: 'kcam007', type: 'cam', deviceId: 'x', fit: 'contain', vol: 50, color: { br: 20 }, companions: [{ layer: 1, clipId: 'kaaaaa' }] });
assert.equal(c.fit, 'contain'); assert.equal(c.vol, 50); assert.equal(c.color.br, 20, 'cài đặt nguồn (U8) vẫn đi cùng clip cam'); assert.deepEqual(c.companions, [{ layer: 1, clipId: 'kaaaaa' }], 'phát kèm (U10.4) vẫn đi cùng clip cam');

// ---- 2) Clips (lưu trữ)
const A = mem(), cl = new Clips(A), TAB = cl.list().tabs[0].id;
let r = cl.ensureSrcs([{ type: 'cam', deviceId: DEV, label: 'C920' }, { type: 'cam', deviceId: DEV, label: 'C920 lần 2' }, { type: 'cam', deviceId: 'zzz', label: '' }, { type: 'cam', deviceId: '<bad>' }]);
assert.equal(r.items.length, 3, 'cùng thiết bị trong một lô chỉ tạo một clip (mục hỏng bị bỏ)'); assert.equal(r.skipped, 1);
assert.equal(r.items[0].created, true); assert.equal(r.items[1].created, false); assert.equal(r.items[1].clipId, r.items[0].clipId, 'lần 2 dùng lại clip đã có'); assert.equal(r.items[2].created, true);
const camId = r.items[0].clipId;
let f = cl.find(camId); assert.equal(f.clip.type, 'cam'); assert.equal(f.clip.missing, false, 'camera: không bao giờ «bị mất» ở main (chỉ cửa sổ vẽ biết)'); assert.equal(f.clip.deviceId, DEV);
assert.equal(cl.findBySrc({ type: 'cam', deviceId: DEV }).clip.id, camId); assert.equal(cl.findBySrc({ type: 'cam', deviceId: 'khac' }), null);
assert.ok(sameSrc({ type: 'cam', deviceId: 'a' }, { type: 'cam', deviceId: 'a' })); assert.ok(!sameSrc({ type: 'cam', deviceId: 'a' }, { type: 'cam', deviceId: 'b' })); assert.ok(!sameSrc({ type: 'cam', deviceId: 'a' }, { type: 'image', deviceId: 'a' }));
r = cl.ensureSrcs([{ type: 'cam', deviceId: DEV }]); assert.equal(r.items[0].created, false, 'đã có trong lưới (kéo lần nữa) → dùng lại');

const fill = cl.clipFillSrcs(TAB, 5, [{ type: 'cam', deviceId: 'cam-ngoai-troi', label: 'Ngoài trời' }]);
assert.equal(fill.added.length, 1); assert.equal(fill.added[0].index, 5); assert.equal(fill.added[0].clip.name, 'Ngoài trời');

// nextAfter chỉ tải sẵn video/hình có file → bỏ qua cam
const vdir = fs.mkdtempSync(path.join(os.tmpdir(), 'u105a-')), vid = path.join(vdir, 'nen.mp4'); fs.writeFileSync(vid, 'x');
const B = mem(), cb = new Clips(B), TB = cb.list().tabs[0].id;
cb.clipFillSrcs(TB, 0, [{ type: 'local', file: vid }, { type: 'cam', deviceId: 'c1' }]);
const lone = cb.list().tabs[0].slots[0].id; assert.equal(cb.nextAfter(lone), null, 'cam không được tải sẵn');
const camSlot = cb.list().tabs[0].slots[1]; assert.equal(cb.nextAfter(camSlot.id) && cb.nextAfter(camSlot.id).type, 'local', 'từ cam đi tiếp tới clip có file (vòng lại)');

// «Đổi camera» tại chỗ
const t0 = cl.list().tabs[0], idx = t0.slots.findIndex(x => x && x.id === camId);
let u = cl.clipUpdate(t0.id, idx, { deviceId: 'thiet-bi-moi', label: 'OBSBOT' });
assert.equal(u.reason, null); assert.equal(u.clip.id, camId, 'giữ id'); assert.equal(u.clip.deviceId, 'thiet-bi-moi'); assert.equal(u.clip.label, 'OBSBOT'); assert.equal(u.clip.name, 'C920', 'tên người dùng đặt giữ nguyên');
u = cl.clipUpdate(t0.id, idx, { deviceId: 'thiet-bi-3' }); assert.equal(u.clip.deviceId, 'thiet-bi-3'); assert.ok(!('label' in u.clip), 'đổi máy mà không nói nhãn mới → bỏ nhãn cũ (không hiện sai tên)');
u = cl.clipUpdate(t0.id, idx, { deviceId: '<script>' }); assert.equal(u.clip.deviceId, 'thiet-bi-3', 'deviceId hỏng: giữ thiết bị cũ');
u = cl.clipUpdate(t0.id, idx, { label: 'Nhãn riêng' }); assert.equal(u.clip.label, 'Nhãn riêng'); u = cl.clipUpdate(t0.id, idx, { label: '' }); assert.ok(!('label' in u.clip), 'nhãn rỗng = bỏ nhãn');
u = cl.clipUpdate(t0.id, idx, { name: 'Cam sân khấu', loop: false, audio: true }); assert.equal(u.clip.name, 'Cam sân khấu'); assert.equal(u.clip.deviceId, 'thiet-bi-3');
// clip KHÁC loại không bị đổi thiết bị bằng bản vá
const imgDir = path.join(vdir, 'logo.png'); fs.writeFileSync(imgDir, 'x');
cb.clipFillSrcs(TB, 4, [{ type: 'image', file: imgDir }]); const ui = cb.clipUpdate(TB, 4, { deviceId: 'cam1', label: 'x' }); assert.equal(ui.clip.type, 'image'); assert.ok(!('deviceId' in ui.clip) && !('label' in ui.clip), 'bản vá thiết bị chỉ có tác dụng với clip cam');
// dữ liệu lưu hỏng không ném lỗi
const Z = mem(); Z.set('clips', { tabs: [{ id: 'tzzzzz1', name: 'T', slots: [{ id: 'kzzz001', type: 'cam', deviceId: '../../etc' }, { id: 'kzzz002', type: 'cam', deviceId: 'ok1' }] }] });
const zl = new Clips(Z).list().tabs[0]; assert.equal(zl.slots[0], null, 'cam hỏng trong dữ liệu → ô trống'); assert.equal(zl.slots[1].deviceId, 'ok1');

// ---- 3) mixer
const g = { id: 'kcam001', name: 'Cam 1', type: 'cam', deviceId: DEV };
const lc = M.camClip(g, g.name);
assert.ok(lc, 'camClip dựng được'); assert.equal(lc.kind, 'cam'); assert.deepEqual(lc.cam, { deviceId: DEV }); assert.equal(lc.url, ''); assert.equal(lc.path, ''); assert.equal(lc.audio, false); assert.equal(lc.loop, true); assert.ok(/^cam:kcam001:[0-9a-f]{8}$/.test(lc.id), lc.id);
assert.equal(M.camClip(g, g.name).id, lc.id, 'cùng thiết bị → cùng id (cửa sổ không mở lại camera)');
assert.notEqual(M.camClip({ ...g, deviceId: 'khac' }, 'x').id, lc.id, 'đổi thiết bị → id đổi (mở lại camera)');
assert.equal(M.camClip({ ...g, deviceId: '<x>' }, 'x'), null); assert.equal(M.camClip(null), null); assert.equal(M.camClip({ id: 'k1' }), null); assert.equal(M.camClip({ ...g, deviceId: 5 }), null);
assert.ok(M.normClip(lc), 'qua normClip vẫn nguyên'); assert.deepEqual(M.normClip(lc), lc);
assert.equal(M.normClip({ id: 'cam:x:1', kind: 'cam' }), null); assert.equal(M.normClip({ id: 'cam:x:1', kind: 'cam', cam: { deviceId: '"><img>' } }), null); assert.equal(M.normClip({ id: 'cam:x:1', kind: 'cam', cam: 'abc' }), null);
const nz = M.normClip({ ...lc, url: 'http://evil/x', path: 'C:\\x.mp4', audio: true, loop: false, zoneId: 'z1', cfx: { fit: 'contain' }, trim: { in: 3, out: 9 } });
assert.equal(nz.url, ''); assert.equal(nz.path, ''); assert.equal(nz.audio, false, 'camera chỉ hình, không tiếng'); assert.equal(nz.loop, true); assert.equal(nz.zoneId, 'z1', 'vùng LED giữ'); assert.ok(!('trim' in nz), 'trim chỉ dành cho video');
assert.ok(M.normClip({ ...lc, id: 'x'.repeat(90) }) === null, 'id quá dài bị loại');
// giao diện không tự tạo được clip cam qua đường clip-từ-giao-diện (prepClip bắt buộc có file thật)
const deps = { isAbs: p => path.isAbsolute(p), kindOf: () => null, isFile: () => true, urlFor: () => 'http://127.0.0.1:1/x' };
assert.equal(M.prepClip({ id: 'kcam', kind: 'cam', cam: { deviceId: 'x' }, path: '' }, deps), null, 'prepClip không nhận cam từ giao diện');

// ---- 4) kmix.renderPlan — trần số video
const CL = { cam1: M.camClip({ id: 'kc1', name: 'Cam', deviceId: 'c1' }, 'Cam'), v1: { id: 'v1', kind: 'video', url: 'http://127.0.0.1/v1' }, i1: { id: 'i1', kind: 'image', url: 'http://127.0.0.1/i1' } };
const km = new K.Kmix(mem(), { clipHas: id => id in CL }), deck = km.get().deck, ids = km.get().layers.map(l => l.id);
km.cellSet(deck, 0, 0, 'cam1'); km.cellSet(deck, 1, 0, 'v1'); km.cellSet(deck, 2, 0, 'i1'); km.runCol(0);
let p = km.plan(id => CL[id] || null, true);
assert.deepEqual(p.layers.map(l => l.state), ['play', 'play', 'play'].concat(['empty']), 'mặc định (trần 6): cả cam + video + hình đều chạy'); assert.equal(p.layers[0].clip.kind, 'cam');
km.setMaxVideos(1); p = km.plan(id => CL[id] || null, true);
assert.equal(p.layers[0].state, 'play', 'lớp thấp giữ chỗ trước: cam (lớp 0) chạy'); assert.equal(p.layers[1].state, 'skip', 'video (lớp 1) vượt trần vì cam đã chiếm chỗ'); assert.equal(p.layers[2].state, 'play', 'hình tĩnh không tính vào trần'); assert.deepEqual(p.skipped.map(x => x.index), [1]);
km.cellSet(deck, 0, 0, 'i1'); km.cellSet(deck, 1, 0, 'cam1'); km.cellSet(deck, 2, 0, 'v1'); km.runCol(0); p = km.plan(id => CL[id] || null, true);
assert.deepEqual(p.layers.map(l => l.state).slice(0, 3), ['play', 'play', 'skip'], 'cam ở lớp 1 giữ chỗ, video lớp 2 bị bỏ');
km.layerSet(ids[1], { alpha: 0 }); p = km.plan(id => CL[id] || null, true);
assert.equal(p.layers[1].state, 'pause', 'cam ẩn (độ mờ 0) → tạm dừng, nhả chỗ'); assert.equal(p.layers[2].state, 'play', 'video lớp 2 được chạy khi cam ẩn');

// ---- 5) thư viện → lưới
let seq = 0; const newId = k => (k === 'group' ? 'g' : 'm') + 'ID' + String(++seq).padStart(4, '0');
const ml = new MediaLibCtl(mem(), { newId });
assert.equal(ml.addSpec({ type: 'cam', deviceId: DEV, name: 'Logitech C920' }).reason, null);
assert.equal(ml.addSpec({ type: 'cam', deviceId: DEV, name: 'Trùng' }).reason !== null || ml.view({}).total === 1, true, 'cùng thiết bị không thêm hai lần');
const camItem = ml.view({ type: 'cam' }).items[0], srcs = ml.clipSrcs([camItem.id]);
assert.equal(camItem.missing || false, false, 'mục camera không bị coi là mất file'); assert.equal(srcs.unsupported, 0, 'camera đã đưa vào lưới được'); assert.deepEqual(srcs.srcs, [{ type: 'cam', deviceId: DEV, label: 'Logitech C920', name: 'Logitech C920' }]);
const Lg = mem(), cg = new Clips(Lg), fg = cg.clipFillSrcs(cg.list().tabs[0].id, 0, srcs.srcs);
assert.equal(fg.added.length, 1); assert.equal(fg.added[0].clip.type, 'cam'); assert.equal(fg.added[0].clip.name, 'Logitech C920'); assert.equal(fg.added[0].clip.deviceId, DEV);
const colorId = (ml.addSpec({ type: 'color', color: '#ff8800', name: 'Cam' }), ml.view({ type: 'color' }).items[0].id); assert.equal(ml.clipSrcs([colorId]).unsupported, 1, 'màu đơn sắc vẫn chờ U10.6');

// ---- 5b) U10.5c: addCams (hộp «Thêm camera…» của cửa sổ thư viện)
{
  let sq = 0; const ml2 = new MediaLibCtl(mem(), { newId: k => (k === 'group' ? 'g' : 'm') + 'ID' + String(++sq).padStart(4, '0') });
  const gr = ml2.groupAdd('Quay phim').group.id;
  const r1 = ml2.addCams([{ deviceId: 'camA', label: 'Logitech C920' }, { deviceId: 'camB' }, { deviceId: 'hỏng!/x', label: 'x' }, { label: 'thiếu id' }, 'rác', null], gr);
  assert.equal(r1.reason, null); assert.equal(r1.added, 2, 'thêm 2 camera hợp lệ'); assert.equal(r1.skipped, 4, 'deviceId hỏng/thiếu/không phải đối tượng bị bỏ qua'); assert.equal(r1.ids.length, 2);
  const it = ml2.view({ type: 'cam' }).items; assert.deepEqual(it.map(x => [x.name, x.deviceId, x.groupId]), [['Logitech C920', 'camA', gr], ['Camera', 'camB', gr]], 'tên lấy từ nhãn, không có nhãn thì «Camera», vào đúng nhóm');
  const r2 = ml2.addCams([{ deviceId: 'camA', label: 'Trùng' }, { deviceId: 'camC', label: 'Mới' }], 'khong-co'); assert.equal(r2.added, 1); assert.equal(r2.dup, 1, 'cùng thiết bị là trùng');
  assert.equal(ml2.view({ type: 'cam' }).items.find(x => x.deviceId === 'camC').groupId, undefined, 'nhóm lạ thì không gắn nhóm');
  const many = Array.from({ length: 12 }, (_, i) => ({ deviceId: 'many' + i })); const r3 = ml2.addCams(many); assert.equal(r3.added, 8, 'một lần tối đa 8 camera'); assert.equal(r3.skipped, 4, 'phần vượt trần được báo bỏ qua');
  assert.deepEqual(ml2.addCams('không phải mảng'), { reason: null, added: 0, dup: 0, full: 0, skipped: 0, ids: [] }, 'đầu vào lạ → không ném lỗi');
}
const mainSrc = fs.readFileSync(path.join(__dirname, '..', 'main', 'main.js'), 'utf8');
assert.ok(/mlAddCam: \(devices, groupId\) => mlDo\(\(\) => mediaLib\.addCams\(devices, groupId\), r => r\.added > 0\)/.test(mainSrc), 'main.js: lệnh mlAddCam qua mlDo (chốt KARAOKE)');

// ---- 6) dự án: lưu → mở lại, gói file không đụng cam
const D = mem(), cd = new Clips(D); cd.clipFillSrcs(cd.list().tabs[0].id, 0, [{ type: 'cam', deviceId: DEV, label: 'C920' }, { type: 'local', file: vid }]);
const NOW = Date.UTC(2026, 11, 9), dataD = P.collect(D);
assert.equal(dataD.clips.tabs[0].slots[0].deviceId, DEV); assert.ok(!('file' in dataD.clips.tabs[0].slots[0]));
const parsed = P.parse(P.serialize(D, { name: 'Cam', now: NOW })); assert.equal(parsed.ok, true); assert.equal(parsed.droppedTotal, 0, 'không loại clip cam nào khi mở');
const E = mem(); P.apply(E, parsed.project); assert.deepEqual(P.collect(E).clips, dataD.clips, 'lưu → mở lại: clip cam giống hệt');
const media = PACK.collectMedia(dataD); assert.deepEqual(media, [vid], 'gói file chỉ lấy file thật, cam không có file');
const rel = P.serialize(D, { name: 'Gói', now: NOW, mediaMap: { [vid]: 'media/nen.mp4' } }), rj = JSON.parse(rel); assert.equal(rj.clips.tabs[0].slots[0].deviceId, DEV, 'gói file giữ nguyên clip cam');

// ---- 7) nối ở main.js / server.js (không chạy được Electron ở test node → kiểm mã nguồn)
const src = f => fs.readFileSync(path.join(__dirname, '..', 'main', f), 'utf8');
assert.ok(/camClip/.test(src('main.js')) && /c\.type === 'cam' \? camLedClip\(c\)/.test(src('main.js')), 'main.js: gridLedClip dựng clip cam');
assert.ok(/f\.clip\.type === 'cam'/.test(src('main.js')), 'main.js: clipPlayable nhận cam');
assert.ok((src('server.js').match(/'cam'/g) || []).length >= 2, 'server.js: điện thoại thấy/bấm được clip cam');
assert.ok(/'cam'/.test(src('kmix.js')), 'kmix.js: cam tính vào trần video');

console.log('cam-clip-test OK');
