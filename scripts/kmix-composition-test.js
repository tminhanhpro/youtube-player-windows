'use strict';
// U4.6 (node) — Composition của SMIX: nút A (tiếng riêng từng lớp), Bypass (= Ẩn tạm), Pause tất cả, Xoá hết (= Dừng hết có sẵn), Master opacity, Resync.
// Dữ liệu cũ không có trường mới vẫn y như cũ (R2); lệnh chỉ cửa sổ chủ gọi được (R3); đường nối main / mixer / bộ vẽ lớp / cửa sổ SMIX.
const assert = require('assert'), fs = require('fs'), path = require('path');
const K = require('../main/kmix');
const { Kmix } = K;
const mem = () => { const m = {}; return { get: (k, d) => (m[k] === undefined ? d : m[k]), set: (k, v) => { m[k] = JSON.parse(JSON.stringify(v)); }, raw: m }; };
const mk = () => { const st = mem(); const km = new Kmix(st, { clipHas: () => true }); km._st = st; return km; };
const clipOf = (id, extra) => ({ id, kind: 'video', url: 'http://x/' + id, loop: true, audio: false, ...(extra || {}) });
const rowOf = (km, i, co) => km.plan(co || clipOf, true).layers[i];
const read = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');

// ---------------------------------------------------------------- nút A: dữ liệu lớp
{
  const km = mk(), s0 = km.get(), id0 = s0.layers[0].id;
  assert.ok(!('audio' in s0.layers[0]), 'lớp mới KHÔNG có trường audio (R2: theo clip như cũ)');
  assert.ok(!('master' in s0), 'chưa đặt Master thì không có khoá master (R2)');
  assert.deepEqual(km.layerSet(id0, { audio: true }).layer.audio, true);
  assert.equal(km.get().layers[0].audio, true, 'đã lưu');
  assert.equal(km.layerSet(id0, { audio: false }).layer.audio, false, 'false là giá trị thật (ép câm), không bị bỏ');
  assert.equal(km.get().layers[0].audio, false);
  for (const bad of ['yes', 1, 0, null, {}, 'true']) { const r = km.layerSet(id0, { audio: bad }); assert.equal(r.reason, 'INVALID', 'audio lạ: ' + String(bad)); }
  assert.equal(km.get().layers[0].audio, false, 'giá trị sai không đổi gì');
  // lớp khoá không đổi tiếng được (như mọi sửa khác), mở khoá xong thì được
  km.layerLock(id0, true); assert.equal(km.layerSet(id0, { audio: true }).reason, 'LOCKED'); km.layerLock(id0, false); assert.equal(km.layerSet(id0, { audio: true }).reason, null);
  // nhân bản lớp giữ cài đặt tiếng
  const d = km.layerDuplicate(id0); assert.equal(d.reason, null); assert.equal(km.get().layers[1].audio, true, 'bản sao mang theo nút A');
  // dữ liệu hỏng/lạ: chỉ boolean được giữ
  const raw = km.get(); raw.layers[0].audio = 'bật'; raw.layers[1].audio = false;
  const san = K.sanitize(raw); assert.ok(!('audio' in san.layers[0]), 'audio không phải boolean -> bỏ'); assert.equal(san.layers[1].audio, false);
}

// ---------------------------------------------------------------- nút A: kế hoạch vẽ
{
  const km = mk(); const L = km.get().layers; km.cellSet(null, 0, 0, 'cA'); km.cellSet(null, 1, 0, 'cB'); km.runCol(0);
  let p = km.plan(clipOf, true);
  assert.ok(!('audio' in p.layers[0]) && !('audio' in p.layers[1]), 'chưa đặt -> kế hoạch KHÔNG có trường audio (y như cũ)');
  km.layerSet(L[0].id, { audio: true }); km.layerSet(L[1].id, { audio: false });
  p = km.plan(clipOf, true);
  assert.equal(p.layers[0].audio, true); assert.equal(p.layers[1].audio, false);
  assert.ok(!('audio' in p.layers[2]), 'lớp không chạy clip: không có audio');
  assert.equal(p.layers[0].clip.audio, false, 'bản sao clip không bị sửa (tiếng ép qua mixer.setAudioForce, đổi tại chỗ)');
  // lớp trống (chưa chạy clip) không mang audio dù đã đặt
  km.layerSet(L[2].id, { audio: true }); assert.ok(!('audio' in km.plan(clipOf, true).layers[2]), 'chỉ lớp đang có clip mới mang audio');
}

// ---------------------------------------------------------------- Master opacity
{
  const km = mk(), L = km.get().layers;
  assert.equal(K.masterOf({}), 1); assert.equal(K.masterOf({ master: 0.4 }), 0.4); assert.equal(K.masterOf({ master: 'x' }), 1); assert.equal(K.masterOf({ master: 7 }), 1, 'kẹp 0..1');
  assert.deepEqual(km.setMaster(0.5), { reason: null, master: 0.5 }); assert.equal(km.get().master, 0.5);
  assert.equal(km.effective()[0].opacity, 0.5, 'alpha 1 × master 0,5');
  km.layerSet(L[0].id, { alpha: 0.5 }); assert.equal(km.effective()[0].opacity, 0.25, 'alpha × master');
  km.setAb(0); km.layerSet(L[1].id, { bus: 'A' }); assert.equal(km.effective()[1].opacity, 0.5, 'bus A × master (A/B vẫn chạy)'); km.setAb(1); assert.equal(km.effective()[1].opacity, 0, 'bus A hết hẳn khi kéo sang B');
  km.layerSet(L[1].id, { bus: 'T' });
  assert.equal(km.setMaster(1).master, 1); assert.ok(!('master' in km.get()), 'Master 100% -> gỡ khoá (R2: như cũ)');
  assert.equal(km.setMaster(-3).master, 0, 'âm -> 0'); assert.equal(km.setMaster(9).master, 1, 'quá lớn -> 1'); assert.equal(km.setMaster('0.25').master, 0.25, 'chuỗi số nhận');
  for (const bad of [NaN, 'abc', null, undefined, {}, '']) assert.equal(km.setMaster(bad).reason, 'INVALID', 'Master lạ: ' + String(bad));
  assert.equal(km.get().master, 0.25, 'Master sai không đổi gì');
  // Master 0: mọi lớp opacity 0 -> video tạm dừng, nhả chỗ giải mã (như lớp opacity 0)
  km.setMaster(0); km.cellSet(null, 0, 0, 'cA'); km.runCol(0);
  const p = km.plan(clipOf, true); assert.equal(p.layers[0].opacity, 0); assert.equal(p.layers[0].state, 'pause'); assert.equal(p.playing, 0);
  km.setMaster(1); assert.equal(km.plan(clipOf, true).layers[0].state, 'play', 'trả Master -> chạy lại');
  // dữ liệu lưu: master hỏng bị bỏ, master = 1 không ghi
  const raw = km.get(); raw.master = 'nhiều'; assert.ok(!('master' in K.sanitize(raw))); raw.master = 1; assert.ok(!('master' in K.sanitize(raw))); raw.master = 0.3; assert.equal(K.sanitize(raw).master, 0.3);
  // hàm effective thuần cũ: state không có master -> như cũ
  const base = { layers: [{ id: 'l1', alpha: 0.8, blend: 'normal', hidden: false, solo: false, bus: 'T', zoneId: '' }], ab: 0.5 };
  assert.equal(K.effective(base)[0].opacity, 0.8);
}

// ---------------------------------------------------------------- Pause tất cả
{
  const km = mk(); const L = km.get().layers;
  assert.equal(km.transportAll(true).reason, 'NOTRUNNING', 'chưa lớp nào chạy');
  assert.equal(km.transportAll('x').reason, 'INVALID'); assert.equal(km.transportAll(undefined).reason, 'INVALID');
  km.cellSet(null, 0, 0, 'cA'); km.cellSet(null, 1, 0, 'cB'); km.cellSet(null, 2, 1, 'cC'); km.runCol(0);   // lớp 0 và 1 chạy, lớp 2 chưa
  km.transportSet(L[1].id, { loop: false });   // lớp 1 đã đặt riêng chế độ lặp
  const r = km.transportAll(true); assert.deepEqual(r, { reason: null, paused: true, count: 2 });
  let p = km.plan(clipOf, true); assert.equal(p.layers[0].paused, true); assert.equal(p.layers[1].paused, true); assert.ok(!('paused' in p.layers[2]), 'lớp không chạy không bị đụng');
  assert.equal(p.layers[1].loop, false, 'Pause tất cả không làm mất lặp riêng của lớp');
  assert.equal(km.view().transport[L[0].id].paused, true);
  const r2 = km.transportAll(false); assert.deepEqual(r2, { reason: null, paused: false, count: 2 });
  p = km.plan(clipOf, true); assert.ok(!('paused' in p.layers[0]) && !('paused' in p.layers[1]), 'chạy tiếp tất cả -> kế hoạch y như cũ');
  assert.equal(p.layers[1].loop, false, 'lặp riêng còn nguyên'); assert.ok(!(L[0].id in km.view().transport), 'không còn trạng thái thừa (không tạm dừng, lặp theo clip -> gỡ)');
  // lớp khoá vẫn tạm dừng được (như U4.4: lớp khoá vẫn phát được)
  km.layerLock(L[0].id, true); assert.equal(km.transportAll(true).count, 2); assert.equal(km.plan(clipOf, true).layers[0].paused, true);
  // dừng lớp / dừng hết thì dọn trạng thái tạm dừng
  km.stopLayer(L[0].id); assert.ok(!(L[0].id in km.view().transport)); km.stopAll(); assert.deepEqual(km.view().transport, {}); assert.equal(km.transportAll(true).reason, 'NOTRUNNING');
}

// ---------------------------------------------------------------- Resync
{
  const km = mk(); const L = km.get().layers;
  assert.equal(km.resyncCmds().reason, 'NOTRUNNING');
  km.cellSet(null, 0, 0, 'cA'); km.cellSet(null, 1, 0, 'cB'); km.cellSet(null, 3, 0, 'cD'); km.runCol(0);
  const r = km.resyncCmds(); assert.equal(r.reason, null);
  assert.deepEqual(r.cmds, [L[0].id, L[1].id, L[3].id].map(id => ({ layerId: id, op: 'restart', t: 0 })), 'mỗi lớp đang chạy một lệnh restart, theo thứ tự lớp');
  // Resync không đổi trạng thái lưu và không thay clip đang chạy
  assert.deepEqual(km.runningList().map(x => x.clipId), ['cA', 'cB', 'cD']);
  // lớp đang tạm dừng vẫn nhận lệnh (cửa sổ Output giữ tạm dừng: command() chỉ play() khi mixer không paused)
  km.transportSet(L[1].id, { paused: true }); assert.equal(km.resyncCmds().cmds.length, 3); assert.equal(km.plan(clipOf, true).layers[1].paused, true, 'vẫn tạm dừng sau Resync');
}

// ---------------------------------------------------------------- Xoá hết = Dừng hết có sẵn (không thêm nút trùng)
{
  const km = mk(); km.cellSet(null, 0, 0, 'cA'); km.runCol(0); km.transportAll(true);
  assert.equal(km.stopAll().stopped, 1); assert.deepEqual(km.runningList(), []);
  const html = read('renderer/kmix.html');
  assert.equal((html.match(/id="bStopAll"/g) || []).length, 1, 'chỉ một nút Dừng hết / Xoá hết');
  assert.ok(/id="bStopAll"[^>]*Xoá hết/.test(html), 'tooltip nói rõ đây là Xoá hết (Clear all)');
}

// ---------------------------------------------------------------- đường nối (đọc mã): main · mixer · bộ vẽ lớp · cửa sổ SMIX · không có đường từ điện thoại
{
  const main = read('main/main.js'), mixer = read('renderer/mixer.js'), kl = read('renderer/kmixlayers.js'), ui = read('renderer/kmix.js'), html = read('renderer/kmix.html');
  assert.ok(/kmixPauseAll:\s*paused\s*=>\s*kmixDone\(kmix\.transportAll\(paused\)\)/.test(main), 'main: kmixPauseAll');
  assert.ok(/kmixMasterSet:\s*v\s*=>\s*kmixDone\(kmix\.setMaster\(v\)\)/.test(main), 'main: kmixMasterSet đi qua kmixDone (đẩy lại cửa sổ + kế hoạch vẽ)');
  assert.ok(/kmixResync:\s*\(\)\s*=>[^\n]*kmix\.resyncCmds\(\)[^\n]*broadcast\('kmix-transport', c\)/.test(main), 'main: kmixResync gửi từng lệnh qua kênh kmix-transport (cùng kênh U4.4, tv.js đã nhận)');
  for (const f of ['main/server.js', 'web/app.js']) { let t = ''; try { t = read(f); } catch (e) { /* không có */ } assert.ok(!/kmixPauseAll|kmixMasterSet|kmixResync/.test(t), f + ': không có đường từ điện thoại tới lệnh mới (R3)'); }
  assert.ok(/setAudioForce\(v\)/.test(mixer) && /audioForce === null \? !!\(clip && clip\.audio\) : audioForce/.test(mixer), 'mixer: setAudioForce; null = theo clip (như cũ)');
  assert.ok(/!isMuted\(\) && \(audioForce/.test(mixer), 'mixer: vẫn tôn trọng tắt tiếng của cửa sổ (muted) khi ép có tiếng');
  assert.ok(/setAudioForce\(typeof p\.audio === 'boolean' \? p\.audio : null\)/.test(kl), 'kmixlayers: áp audio theo kế hoạch, thiếu = null');
  for (const id of ['bPauseAll', 'bResync', 'masterSl', 'masterPc']) assert.ok(new RegExp('id="' + id + '"').test(html), 'html: ' + id);
  for (const fn of ["call('kmixPauseAll'", "call('kmixResync'", "call('kmixMasterSet'", "layerSet(L, { audio: next })", 'function audioOn', 'function drawComp']) assert.ok(ui.includes(fn), 'kmix.js: ' + fn);
  assert.ok(/Bypass/.test(ui), 'nút Ẩn mang tên Bypass trong gợi ý');
}

console.log('kmix-composition-test: OK');
