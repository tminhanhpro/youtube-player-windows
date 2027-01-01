'use strict';
// GĐ19.4 (node) — loại clip `fx` (nền động LED FX) trong lưới clip + Bàn LED + SMIX:
//  · Clips: lưu id hiệu ứng + màu/tốc độ (ép về khoảng hợp lệ), tên theo hiệu ứng, id lạ -> "Bị mất", không lưu file;
//  · Mixer: fxClip dựng clip cho Bàn LED (id 'fx:<id clip>:<hash tham số>', không URL, tắt tiếng), đổi tham số thì id đổi;
//    clip fx KHÔNG tạo được từ giao diện (prepClip bắt buộc có file thật), id lạ -> null;
//  · main.js: fxList / clipSetFx chỉ ghi lưới, không đụng nhạc (R11); clipTake đưa nền fx lên sóng;
//  · SMIX: renderPlan coi fx như hình/mẫu (không tính vào trần video), không giải mã video.
const fs = require('fs'), path = require('path'), os = require('os'), assert = require('assert');
const { Clips } = require('../main/clips');
const { Mixer, normClip, prepClip, fxClip } = require('../main/mixer');
const K = require('../main/kmix');
const FX = require('../renderer/fx-gen');

const mem = () => { const m = {}; return { get: (k, d) => (m[k] === undefined ? d : JSON.parse(JSON.stringify(m[k]))), set: (k, v) => { m[k] = JSON.parse(JSON.stringify(v)); } }; };
const IDS = FX.list().map(x => x.id);
assert.deepEqual(IDS, ['wave', 'grid', 'plasma', 'aurora', 'stars', 'petals', 'sakura', 'hearts'], '8 hiệu ứng có sẵn');

// ---- 1) lưới clip: clip fx chỉ lưu id + tham số
const cl = new Clips(mem());
const tab = cl.list().tabs[0].id;
let r = cl.clipSet(tab, 0, { type: 'fx', fxId: 'wave' });
assert.equal(r.reason, null); assert.equal(r.clip.type, 'fx'); assert.equal(r.clip.fxId, 'wave'); assert.equal(r.clip.name, 'Sóng màu', 'tên theo hiệu ứng');
assert.deepEqual(r.clip.params, { color: '#18a0ff', speed: 1 }, 'tham số mặc định'); assert.ok(!r.clip.file, 'không lưu file'); assert.equal(r.clip.missing, false);
r = cl.clipSet(tab, 1, { type: 'fx', fxId: 'petals' }); assert.equal(r.clip.params.color, '#d3122f', 'nhóm Cưới có màu mặc định riêng');
r = cl.clipSet(tab, 2, { type: 'fx', fxId: 'hearts', params: { color: '#F0A', speed: 99 } }); assert.deepEqual(r.clip.params, { color: '#ff00aa', speed: 3 }, '#rgb mở rộng, tốc độ ép 0,2–3');
r = cl.clipSet(tab, 3, { type: 'fx', fxId: 'stars', params: { color: 'đỏ', speed: -1 } }); assert.deepEqual(r.clip.params, { color: '#18a0ff', speed: 0.2 }, 'màu hỏng -> mặc định, tốc độ thấp ép lên 0,2');
r = cl.clipSet(tab, 4, { type: 'fx', fxId: 'xinchao' }); assert.equal(r.reason, null, 'id hợp lệ về dạng nhưng không còn hiệu ứng: vẫn lưu được (bản app khác)'); assert.equal(r.clip.name, 'Nền LED');
assert.equal(cl.clipSet(tab, 5, { type: 'fx', fxId: '../etc' }).reason, 'INVALID'); assert.equal(cl.clipSet(tab, 5, { type: 'fx' }).reason, 'INVALID'); assert.equal(cl.clipSet(tab, 5, { type: 'fx', fxId: 'a b' }).reason, 'INVALID');
const t0 = cl.getTab(tab);
assert.deepEqual(t0.slots.map(c => c && c.missing), [false, false, false, false, true, null, null, null, null, null, null, null, null, null, null, null].map(x => x === null ? null : x), 'chỉ hiệu ứng không còn mới bị "Bị mất"');
assert.equal(t0.missingCount, 1); assert.equal(t0.count, 5);
// sửa clip (menu ⋯) không đổi được loại / hiệu ứng
let u = cl.clipUpdate(tab, 0, { name: ' Nền xanh ', type: 'local', fxId: 'grid', file: '/tmp/x.mp4' });
assert.equal(u.clip.name, 'Nền xanh'); assert.equal(u.clip.type, 'fx'); assert.equal(u.clip.fxId, 'wave', 'không đổi hiệu ứng qua clipUpdate'); assert.ok(!u.clip.file);
// lưu / đọc lại: tham số giữ nguyên, dữ liệu hỏng thì ép
const st = mem(); const c2 = new Clips(st); const tb = c2.list().tabs[0].id;
c2.clipSet(tb, 0, { type: 'fx', fxId: 'aurora', params: { color: '#00ff88', speed: 1.5 } });
const again = new Clips(st).getTab(tb).slots[0]; assert.deepEqual(again.params, { color: '#00ff88', speed: 1.5 }, 'đọc lại giữ màu/tốc độ');
{ const stored = JSON.parse(JSON.stringify(st.get('clips', {}))); const sl = stored.tabs[0].slots[0]; sl.params = { color: 'bậy', speed: 'x' }; st.set('clips', stored);
  assert.deepEqual(new Clips(st).getTab(tb).slots[0].params, { color: '#18a0ff', speed: 1 }, 'file lưu hỏng -> tham số mặc định, không ném lỗi'); }

// ---- 2) mixer: fxClip
const gc = { id: 'kAbC123', name: 'Sóng', fxId: 'wave', params: { color: '#18a0ff', speed: 1 } };
const a = fxClip(gc, 'Sóng');
assert.ok(a && a.kind === 'fx' && a.url === '' && a.path === '' && a.audio === false && a.loop === true, 'không file/URL, tắt tiếng, lặp');
assert.ok(/^fx:kAbC123:[0-9a-f]{8}$/.test(a.id), 'id mixer: ' + a.id); assert.ok(a.id.length <= 80); assert.deepEqual(a.fx, { id: 'wave', color: '#18a0ff', speed: 1 });
assert.equal(fxClip(gc, 'Sóng').id, a.id, 'cùng tham số -> cùng id (không vẽ lại)');
assert.notEqual(fxClip({ ...gc, params: { color: '#ff0000', speed: 1 } }, 'x').id, a.id, 'đổi màu -> id đổi');
assert.notEqual(fxClip({ ...gc, params: { color: '#18a0ff', speed: 2 } }, 'x').id, a.id, 'đổi tốc độ -> id đổi');
assert.equal(fxClip({ ...gc, fxId: 'khongco' }, 'x'), null, 'hiệu ứng lạ -> null'); assert.equal(fxClip(null, 'x'), null); assert.equal(fxClip('wave', 'x'), null);
assert.deepEqual(fxClip({ ...gc, params: null }, 'x').fx, { id: 'wave', color: '#18a0ff', speed: 1 }, 'thiếu tham số -> mặc định'); assert.equal(fxClip({ ...gc, fxId: 'sakura', params: {} }, 'x').fx.color, '#ffb0c4');
assert.equal(fxClip({ ...gc, id: '../../x y' }, 'x').id.startsWith('fx:xy:'), true, 'id lưới lạ được lọc ký tự');
assert.equal(normClip({ id: 'ok1', name: 'n', kind: 'fx', fx: { id: 'wave', color: 'bậy', speed: 99 } }).fx.speed, 3); assert.equal(normClip({ id: 'ok1', kind: 'fx', fx: { id: 'wave', color: 'bậy' } }).fx.color, '#18a0ff');
assert.equal(normClip({ id: 'ok1', kind: 'fx', fx: { id: 'khongco' } }), null); assert.equal(normClip({ id: 'ok1', kind: 'fx' }), null); assert.equal(normClip({ id: 'ok1', kind: 'fx', fx: 'wave' }), null);
assert.equal(normClip({ id: 'ok1', kind: 'fx', fx: { id: 'wave' }, audio: true, url: 'http://127.0.0.1/x', loop: false }).audio, false, 'fx luôn tắt tiếng / không URL');
const fxz = normClip({ id: 'ok1', kind: 'fx', fx: { id: 'wave' }, zoneId: 'z1' }); assert.equal(fxz.zoneId, 'z1', 'clip fx cũng chiếu vào vùng LED được');
// giao diện không tạo được clip fx: đi qua prepClip bắt buộc có file thật
const deps = { isAbs: p => path.isAbsolute(p), kindOf: () => null, isFile: () => false, urlFor: p => 'http://127.0.0.1:1/' + p };
assert.equal(prepClip({ id: 'ok1', name: 'x', kind: 'fx', fx: { id: 'wave' }, path: '' }, deps), null, 'prepClip từ chối clip fx từ giao diện');
assert.equal(prepClip({ id: 'ok1', name: 'x', kind: 'fx', path: '/etc/passwd' }, deps), null);

// ---- 3) mixer thật: take / cut / preview clip fx, chuyển giữa 2 nền fx
const sent = []; const mixer = new Mixer(c => sent.push(c), () => 1000);
const b = fxClip({ ...gc, id: 'kB', fxId: 'grid' }, 'Lưới');
const o1 = mixer.take(a, null); assert.ok(o1 && o1.clip.id === a.id); assert.equal(mixer.state().onAir, 'CLIP'); assert.equal(mixer.state().program.clipId, a.id);
assert.equal(sent[0].type, 'take'); assert.equal(sent[0].clip.kind, 'fx'); assert.equal(sent[0].clip.fx.id, 'wave'); assert.equal(sent[0].clip.url, '');
sent.length = 0; assert.ok(mixer.doPreview(b)); assert.deepEqual(sent.map(c => c.type), ['preview']); assert.equal(mixer.state().preview.clipId, b.id); assert.equal(mixer.state().program.clipId, a.id, 'soi trước không đổi chương trình');
sent.length = 0; assert.ok(mixer.cut(b)); assert.deepEqual(sent.map(c => c.type), ['cut']); assert.equal(mixer.state().program.clipId, b.id);
assert.ok(!JSON.stringify(sent).includes('file://'), 'lệnh gửi cửa sổ không có file://');

// ---- 4) main.js: chữ ký methods
const src = fs.readFileSync(path.join(__dirname, '..', 'main', 'main.js'), 'utf8');
const blockOf = key => { const i = src.indexOf('\n  ' + key + ':'); assert.ok(i > 0, key + ' có mặt'); const j = src.indexOf('\n  },\n', i); return src.slice(i + 1, j + 5).replace(/,\s*$/, ''); };
const fxListSrc = src.match(/^ {2}fxList: .*$/m); assert.ok(fxListSrc, 'methods.fxList có mặt');
const setSrc = blockOf('clipSetFx');
assert.ok(!/\b(ctl|controller|screenApply|setScreen|player|tv|mixer)\b/.test(setSrc + fxListSrc[0]), 'đặt nền động vào lưới không đụng nhạc / Bàn LED (R11)');
assert.ok(/FXGEN\.get\(/.test(setSrc) && /NO_FX/.test(setSrc), 'chỉ nhận hiệu ứng có thật, lạ -> NO_FX');
assert.ok(/clipsChanged\(/.test(setSrc), 'đặt xong thì đẩy lưới mới');
const pushed = []; const clipsChanged = (res, key) => { if (res && res.reason === null && (key ? res[key] : true)) pushed.push(1); return res; };
const FXGEN = FX, clips = new Clips(mem()); const tabId = clips.list().tabs[0].id;
const methods = eval('({ ' + fxListSrc[0].trim().replace(/,\s*$/, '') + ', ' + setSrc + ' })');
const lst = methods.fxList(); assert.equal(lst.length, 8); assert.deepEqual(Object.keys(lst[0]).sort(), ['color', 'group', 'id', 'name'], 'chỉ dữ liệu, không có hàm vẽ'); assert.ok(lst.every(x => /^#[0-9a-f]{6}$/.test(x.color)));
assert.deepEqual(lst.map(x => x.group), ['Nền', 'Nền', 'Nền', 'Nền', 'Nền', 'Cưới', 'Cưới', 'Cưới']);
let s1 = methods.clipSetFx(tabId, 0, 'plasma'); assert.equal(s1.reason, null); assert.equal(s1.clip.fxId, 'plasma'); assert.equal(s1.clip.name, 'Plasma'); assert.equal(pushed.length, 1);
assert.equal(methods.clipSetFx(tabId, 1, 'khongco').reason, 'NO_FX'); assert.equal(methods.clipSetFx(tabId, 1, 5).reason, 'NO_FX'); assert.equal(methods.clipSetFx(tabId, 1, null).reason, 'NO_FX'); assert.equal(pushed.length, 1, 'từ chối thì không đẩy');
assert.equal(methods.clipSetFx(tabId, 99, 'wave').reason, 'BAD_SLOT'); assert.equal(methods.clipSetFx('tkhongco', 0, 'wave').reason, 'NO_TAB');
// thay hiệu ứng ở ô đang có clip (Đổi hiệu ứng…): giữ ô, đổi id + tên
const idOld = clips.getTab(tabId).slots[0].id; s1 = methods.clipSetFx(tabId, 0, 'aurora'); assert.equal(s1.reason, null); assert.equal(clips.getTab(tabId).slots[0].fxId, 'aurora'); assert.equal(clips.getTab(tabId).slots[0].name, 'Aurora');
assert.equal(clips.getTab(tabId).count, 1, 'thay chứ không thêm ô');

// ---- 5) SMIX: renderPlan coi fx như hình/mẫu
const CL = {
  v1: { id: 'v1', kind: 'video', url: 'http://127.0.0.1/v1' }, v2: { id: 'v2', kind: 'video', url: 'http://127.0.0.1/v2' },
  f1: fxClip({ ...gc, id: 'kF1' }, 'A'), f2: fxClip({ ...gc, id: 'kF2', fxId: 'stars' }, 'B'), f3: fxClip({ ...gc, id: 'kF3', fxId: 'hearts' }, 'C')
};
const km = new K.Kmix(mem(), { clipHas: id => id in CL }); const deck = km.get().deck, lid = km.get().layers.map(l => l.id);
assert.equal(km.setMaxVideos(1).reason, null, 'trần 1 video');
km.cellSet(deck, 0, 0, 'v1'); km.cellSet(deck, 1, 0, 'f1'); km.cellSet(deck, 2, 0, 'v2'); km.cellSet(deck, 3, 0, 'f2');
km.runCol(0); let p = km.plan(id => CL[id] || null, true);
assert.deepEqual(p.layers.map(l => l.state), ['play', 'play', 'skip', 'play'], 'trần video chỉ đếm video: video thứ 2 bị bỏ, 2 lớp fx vẫn chạy');
assert.equal(p.layers[1].clip.kind, 'fx'); assert.equal(p.layers[1].clip.fx.id, 'wave'); assert.equal(p.layers[3].clip.fx.id, 'stars'); assert.equal(p.playing, 3); assert.deepEqual(p.skipped.map(x => x.index), [2]);
km.layerSet(lid[1], { alpha: 0, blend: 'add' }); p = km.plan(id => CL[id] || null, true);
assert.equal(p.layers[1].state, 'pause', 'lớp fx opacity 0 -> tạm dừng (không vẽ)'); assert.equal(p.layers[1].blend, 'add');
// fx không còn (clipOf trả null) -> lớp trống, không lỗi
p = km.plan(id => (id === 'f2' ? null : CL[id] || null), true); assert.equal(p.layers[3].state, 'empty'); assert.equal(p.layers[3].clip, null);
// rời SMIX: dọn hết
p = km.plan(id => CL[id] || null, false); assert.equal(p.active, false); assert.deepEqual(p.layers, []);

console.log('19.4 clip nền động fx (lưới: id + màu/tốc độ ép khoảng, "Bị mất" khi hiệu ứng không còn; mixer: fxClip id theo tham số, không URL, giao diện không tạo được; main: fxList/clipSetFx không đụng nhạc; SMIX: không tính vào trần video): đạt');
