'use strict';
// GĐ16.10a — clip loại `tpl` trong lưới clip (chỉ lưu tplId): GO/Cut/Soi trước qua mixer THẬT, chữ điền theo Thông tin lễ HIỆN CÓ lúc bấm,
// mẫu bị xoá -> "Bị mất" và không phát lệnh, clipSetTpl chỉ nhận mẫu có thật. Không cần Electron, không đụng nhạc (R11).
const fs = require('fs'), path = require('path'), assert = require('assert');
const { Clips } = require('../main/clips');
const { Mixer, tplClip, fxClip } = require('../main/mixer');
const { Templates } = require('../main/templates');
const CFX = require('../main/clipfx');   // U8.1: gridLedClip (main.js) gắn cài đặt nguồn qua CFX.render; eval bên dưới cần thấy biến này
const src = fs.readFileSync(path.join(__dirname, '..', 'main', 'main.js'), 'utf8');

// 1) mã nguồn main.js: đúng chữ ký
const line = re => { const m = src.match(re); assert.ok(m, 'thiếu: ' + re); return m[0]; };
const tplAllowed = () => true;   // K15: cổng Free/Pro, bài này kiểm đường của bản Pro
const tplLedSrc = line(/^function tplLedClip\(clip\) \{.*\}$/m);
const playableSrc = line(/^function clipPlayable\(clipId\) \{.*\}$/m);
const fxLedSrc = line(/^function fxLedClip\(clip\) \{.*\}$/m), gridSrc = line(/^function gridLedClip\(c\) \{[\s\S]*?\n\}$/m);   // 19.4: clipTake đi qua gridLedClip (mẫu / nền fx / video-hình)
const blockOf = key => { const i = src.indexOf('\n  ' + key + ':'); assert.ok(i > 0, key + ' có mặt'); const j = src.indexOf('\n  },\n', i); return src.slice(i + 1, j + 5).replace(/,\s*$/, ''); };
const takeSrc = blockOf('clipTake'), setSrc = blockOf('clipSetTpl');
assert.ok(/templates\.resolved\(clip\.tplId\)/.test(tplLedSrc), 'tra mẫu theo id, điền thông tin lễ lúc bấm');
assert.ok(!/\b(ctl|controller|screenApply|setScreen|player|tv)\b/.test(takeSrc + setSrc + tplLedSrc), 'không đụng nhạc/màn hình (R11)');
assert.ok(/new Clips\(store, \{ tplHas:/.test(src), 'Clips được nối với kho mẫu để biết mẫu còn hay mất');
assert.ok(/tplUserRemove: id => \{[^}]*clipsPush\(\)/.test(src), 'xoá mẫu của tôi thì đẩy lại lưới clip (ô đổi sang Bị mất)');

// 2) chạy với Clips + Templates + Mixer thật
const mem = () => { const m = { tplEvent: { chuRe: 'Thành Đạt', coDau: 'Ngọc Quyên', gio: '10:30', ngay: '2026-12-20' } }; return { m, get: (k, d) => (m[k] === undefined ? d : m[k]), set: (k, v) => { m[k] = JSON.parse(JSON.stringify(v)); } }; };
const store = mem();
const templates = new Templates(store);
const clips = new Clips(store, { tplHas: id => !!templates.get(id) });
const tab = clips.list().tabs[0].id;
const sent = []; const mixer = new Mixer(c => sent.push(c), () => 1000);
const ledClip = () => null;   // không dùng: clip tpl không đi qua ledClip
const clipsPushed = []; const clipsChanged = (res, key) => { if (res && res.reason === null && (key ? res[key] : true)) clipsPushed.push(1); return res; };
const methodsSrc = '({ ' + takeSrc + ', ' + setSrc + ' })';
const methods = eval('(function(){ ' + tplLedSrc + '; ' + fxLedSrc + '; ' + gridSrc + '; ' + playableSrc + '; return ' + methodsSrc + '; })()');
const clipPlayable = eval('(function(){ ' + playableSrc + '; return clipPlayable; })()');

// clipSetTpl: chỉ nhận mẫu có thật; tên clip = tên mẫu; chỉ lưu tplId
let r = methods.clipSetTpl(tab, 0, 'vuquy-do-hy');
assert.equal(r.reason, null); assert.equal(r.clip.type, 'tpl'); assert.equal(r.clip.tplId, 'vuquy-do-hy'); assert.equal(r.clip.name, 'Lễ Vu Quy · Đỏ hỷ'); assert.equal(r.clip.missing, false);
assert.ok(!('tpl' in r.clip) && !r.clip.file, 'lưới chỉ lưu id mẫu, không chép nội dung');
assert.equal(clipsPushed.length, 1, 'đặt mẫu vào ô thì đẩy lưới mới');
const idVq = r.clip.id;
assert.equal(methods.clipSetTpl(tab, 1, 'khong-co-mau').reason, 'NO_TPL', 'mẫu không tồn tại -> từ chối');
assert.equal(methods.clipSetTpl(tab, 1, '').reason, 'NO_TPL'); assert.equal(methods.clipSetTpl(tab, 1, { id: 'x' }).reason, 'NO_TPL');
assert.equal(methods.clipSetTpl('t-la', 1, 'vuquy-do-hy').reason, 'NO_TAB'); assert.equal(methods.clipSetTpl(tab, 99, 'vuquy-do-hy').reason, 'BAD_SLOT');
assert.equal(clips.list().tabs[0].slots[1], null, 'ô 1 vẫn trống sau các lần từ chối');
console.log('16.10a clipSetTpl: chỉ nhận mẫu có thật, chỉ lưu id mẫu, từ chối id lạ / tab lạ / ô lạ: đạt');

// GO (take): clip tpl lên mixer với chữ đã điền theo Thông tin lễ
mixer.setTrans({ type: 'fade', ms: 900 });
let out = methods.clipTake(idVq, 'take');
assert.ok(out && out.clip.kind === 'tpl', 'take trả clip tpl');
assert.deepEqual(sent.map(c => c.type), ['take']); assert.equal(sent[0].trans.type, 'fade'); assert.equal(sent[0].trans.ms, 900);
assert.ok(/^tpl:vuquy-do-hy:[0-9a-f]{8}$/.test(sent[0].clip.id), sent[0].clip.id);
assert.ok(JSON.stringify(sent[0].clip.tpl).includes('Thành Đạt'), 'chữ đã điền');
assert.equal(sent[0].clip.url, ''); assert.equal(sent[0].clip.path, '');
assert.equal(mixer.state().onAir, 'CLIP');
const idA = sent[0].clip.id;
// cut / preview
sent.length = 0; assert.ok(methods.clipTake(idVq, 'cut')); assert.deepEqual(sent.map(c => c.type), ['cut']);
sent.length = 0; const before = JSON.stringify(mixer.state().program);
assert.ok(methods.clipTake(idVq, 'preview')); assert.deepEqual(sent.map(c => c.type), ['preview']); assert.equal(JSON.stringify(mixer.state().program), before, 'soi trước không đổi chương trình');
// sửa Thông tin lễ -> lần GO sau ra chữ mới (id đổi để cửa sổ vẽ lại); không cần sửa clip
templates.setEvent({ chuRe: 'Minh Khoa' });
sent.length = 0; assert.ok(methods.clipTake(idVq, 'take'));
assert.ok(JSON.stringify(sent[0].clip.tpl).includes('Minh Khoa') && !JSON.stringify(sent[0].clip.tpl).includes('Thành Đạt'), 'chữ theo thông tin lễ hiện có');
assert.notEqual(sent[0].clip.id, idA, 'chữ đổi -> id đổi');
console.log('16.10a clipTake clip tpl (take/cut/preview qua mixer thật, chữ điền lúc bấm theo Thông tin lễ hiện có): đạt');

// mẫu của tôi: lưu -> đặt vào ô -> sửa mẫu -> GO ra bản mới; xoá mẫu -> Bị mất
const base = templates.get('tan-hon-vang');
const saved = templates.userSave({ id: base.id, name: 'Mẫu riêng', group: 'Của tôi', bg: base.bg, scenes: base.scenes });
assert.equal(saved.reason, null); const uid = saved.template.id; assert.ok(/^u_/.test(uid));
r = methods.clipSetTpl(tab, 1, uid); assert.equal(r.reason, null); const idU = r.clip.id;
assert.equal(r.clip.name, 'Mẫu riêng');
const edited = JSON.parse(JSON.stringify(saved.template)); edited.scenes[0].layers.find(l => l.type === 'text').text = 'CHỮ MỚI SỬA';
templates.userSave(edited);
sent.length = 0; assert.ok(methods.clipTake(idU, 'take')); assert.ok(JSON.stringify(sent[0].clip.tpl).includes('CHỮ MỚI SỬA'), 'sửa mẫu của tôi thì GO sau ra bản mới');
assert.equal(clipPlayable(idU), true, 'clipPlayable: clip tpl có mẫu -> dùng được cho lá bài Kịch bản');
templates.userRemove(uid);
assert.equal(clipPlayable(idU), false, 'clipPlayable: mẫu đã xoá -> không dùng được');
const view = clips.find(idU); assert.equal(view.clip.missing, true, 'mẫu đã xoá -> clip Bị mất');
assert.equal(clips.list().tabs[0].missingCount, 1);
sent.length = 0; const snap = JSON.stringify(mixer.state());
for (const how of ['take', 'cut', 'preview']) assert.equal(methods.clipTake(idU, how), null, 'mẫu mất -> null (' + how + ')');
assert.deepEqual(sent, [], 'mẫu mất: không phát lệnh'); assert.equal(JSON.stringify(mixer.state()), snap, 'không đổi trạng thái Bàn LED');
assert.equal(clips.find(idVq).clip.missing, false, 'clip trỏ mẫu có sẵn không bị ảnh hưởng');
console.log('16.10a mẫu của tôi: sửa mẫu → GO ra bản mới; xoá mẫu → Bị mất, không phát lệnh: đạt');

// clip tpl lưu từ dữ liệu cũ/hỏng: id mẫu sai khuôn -> bị bỏ khi đọc; Clips không nối kho mẫu -> coi mẫu còn
const store2 = mem(); store2.set('clips', { tabs: [{ id: 'tAAAAA', name: 'T', color: '#e53935', slots: [{ id: 'kAAAAA', type: 'tpl', tplId: 'a b!' }, { id: 'kBBBBB', type: 'tpl', tplId: 'ok-id' }] }] });
const c2 = new Clips(store2); const t2 = c2.list().tabs[0];
assert.equal(t2.slots[0], null, 'id mẫu sai khuôn bị bỏ'); assert.equal(t2.slots[1].missing, false, 'chưa nối kho mẫu: coi mẫu còn');
const c3 = new Clips(store2, { tplHas: () => { throw new Error('boom'); } }); assert.equal(c3.list().tabs[0].slots[1].missing, true, 'kho mẫu lỗi -> coi như mất, không văng');
console.log('16.10a dữ liệu cũ/hỏng và kho mẫu lỗi không làm văng lưới: đạt');

// nextAfter (tải sẵn) vẫn bỏ clip tpl
const f2 = clips.clipFill(tab, 5, []); assert.ok(f2); assert.equal(clips.nextAfter(idVq), null, 'tải sẵn bỏ qua clip tpl (không có file)');
console.log('16.10a: đạt');
