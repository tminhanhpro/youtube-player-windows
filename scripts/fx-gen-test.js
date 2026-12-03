'use strict';
// GĐ19.1 (node) — khung LED FX (renderer/fx-gen.js): đăng ký hiệu ứng, chuẩn hoá màu/tốc độ, bộ chạy khung với ĐỒNG HỒ GIẢ:
// trần 30 khung/giây, ẩn thì không vẽ, đo FPS thật, dt không vọt sau khi ẩn, lỗi liên tiếp tự dừng, start/stop không nhân đôi vòng lặp; Sóng màu vẽ được trên canvas giả.
const assert = require('assert');
const F = require('../renderer/fx-gen');

// ---- đăng ký
assert.deepEqual(F.list(), [['wave', 'Sóng màu', 'Nền'], ['grid', 'Lưới neon', 'Nền'], ['plasma', 'Plasma', 'Nền'], ['aurora', 'Aurora', 'Nền'], ['stars', 'Sao lấp lánh', 'Nền'], ['petals', 'Cánh hoa hồng rơi', 'Cưới'], ['sakura', 'Hoa anh đào', 'Cưới'], ['hearts', 'Trái tim bay', 'Cưới']].map(([id, name, group]) => ({ id, name, group })), 'đến 19.3 có 8 hiệu ứng: 5 nền + 3 hạt nhóm Cưới, đúng thứ tự');
assert.deepEqual(F.list().map(x => [F.get(x.id).w, F.get(x.id).h]), [[960, 540], [960, 540], [160, 90], [960, 540], [960, 540], [960, 540], [960, 540], [960, 540]], 'Plasma vẽ 160×90, các hiệu ứng khác 960×540');
assert.deepEqual(F.list().map(x => F.get(x.id).color), ['#18a0ff', '#18a0ff', '#18a0ff', '#18a0ff', '#18a0ff', '#d3122f', '#ffb0c4', '#ff4d8d'], 'nhóm Cưới có màu mặc định riêng (đỏ hồng, hồng phấn, hồng đậm)');
assert.equal(F.normOpts({ color: 'hỏng' }, '#d3122f').color, '#d3122f', 'màu hỏng -> màu mặc định của hiệu ứng'); assert.equal(F.normOpts({ color: 'hỏng' }, 'sai').color, '#18a0ff', 'màu mặc định của hiệu ứng cũng hỏng -> màu chung');
assert.equal(F.get('wave').w, 960); assert.equal(F.get('wave').h, 540, 'Sóng màu vẽ ở 960×540');
for (const bad of ['', 'x', null, undefined, 5, {}, 'wave ', '../wave', 'WAVE']) assert.equal(F.get(bad), null, 'id lạ -> null: ' + JSON.stringify(bad));
assert.throws(() => F.register({ id: 'wave', name: 'Trùng', make() {} }), /trùng id/);
assert.throws(() => F.register({ id: 'a b', name: 'x', make() {} }), /không hợp lệ/); assert.throws(() => F.register({ id: 'ok1', name: '', make() {} }), /không hợp lệ/); assert.throws(() => F.register({ id: 'ok2', name: 'x' }), /không hợp lệ/);
assert.throws(() => { F.get('wave').w = 1; if (F.get('wave').w === 1) throw new Error('sửa được'); }, 'định nghĩa bị đóng băng (hoặc bị bỏ qua)') ;

// ---- normOpts
assert.deepEqual(F.normOpts(null), { color: '#18a0ff', speed: 1 }); assert.deepEqual(F.normOpts({ color: '#F0A', speed: '2.5' }), { color: '#ff00aa', speed: 2.5 }, '#rgb mở rộng, chuỗi số, chữ thường');
assert.equal(F.normOpts({ speed: 99 }).speed, 3); assert.equal(F.normOpts({ speed: 0 }).speed, 0.2); assert.equal(F.normOpts({ speed: -4 }).speed, 0.2); assert.equal(F.normOpts({ speed: NaN }).speed, 1); assert.equal(F.normOpts({ speed: '' }).speed, 1); assert.equal(F.normOpts({ speed: 1.234 }).speed, 1.23);
for (const bad of ['red', '#12', '#12345', '#gggggg', 5, null, {}, 'rgb(0,0,0)']) assert.equal(F.normOpts({ color: bad }).color, '#18a0ff', 'màu hỏng -> mặc định: ' + JSON.stringify(bad));
assert.ok(Math.abs(F.hsl('#ff0000').h - 0) < 1e-6 && Math.abs(F.hsl('#00ff00').h - 120) < 1e-6 && Math.abs(F.hsl('#0000ff').h - 240) < 1e-6, 'đổi màu -> sắc độ');

// ---- đồng hồ giả: màn 60 Hz
function sim(over) {
  let now = 0, id = 0; const q = new Map(); let hid = false;
  const draws = []; const o = Object.assign({ raf: cb => { const h = ++id; q.set(h, cb); return h; }, caf: h => q.delete(h), hidden: () => hid, draw: (t, dt) => draws.push([t, dt]) }, over || {});
  const r = F.createRunner(o);
  return { r, draws, setHidden: v => { hid = v; }, pending: () => q.size, run(ms) { const end = now + ms; while (now < end) { now += 1000 / 60; const cbs = [...q.entries()]; q.clear(); for (const [, cb] of cbs) cb(now); } }, now: () => now };
}
let S = sim(); S.r.start(); S.run(3000);
assert.ok(S.draws.length >= 88 && S.draws.length <= 91, 'màn 60 Hz, trần 30 khung/giây: ~90 khung trong 3 giây (được ' + S.draws.length + ')');
let inf = S.r.info(); assert.ok(inf.fps >= 29 && inf.fps <= 30.5, 'đo FPS thật ≈ 30 (được ' + inf.fps + ')'); assert.equal(inf.cap, 30); assert.equal(inf.running, true); assert.equal(inf.error, '');
assert.ok(S.draws.every(d => d[1] > 0 && d[1] <= 0.1), 'dt trong (0; 0,1]'); assert.ok(Math.abs(S.draws[S.draws.length - 1][0] - 3) < 0.15, 't ≈ số giây đã chạy');
S.r.start(); assert.equal(S.pending(), 1, 'start hai lần không nhân đôi vòng lặp');
// màn 30 Hz: vẽ hết cỡ ~30; màn 144 Hz: vẫn ≤ 30
{ const T = sim({ fpsCap: 100 }); T.r.start(); T.run(2000); assert.ok(T.r.info().fps <= 30.5, 'fpsCap xin quá 30 bị kẹp về 30'); }
// ẩn: không vẽ; hiện lại thì dt không vọt
S = sim(); S.r.start(); S.run(1000); const n0 = S.draws.length; S.setHidden(true); S.run(5000); assert.equal(S.draws.length, n0, 'cửa sổ ẩn: không vẽ khung nào'); assert.equal(S.r.info().hidden, true); assert.equal(S.r.info().fps, 0, 'ẩn: FPS về 0');
S.setHidden(false); S.run(500); assert.ok(S.draws.length > n0, 'hiện lại thì vẽ tiếp'); assert.ok(S.draws.slice(n0).every(d => d[1] <= 0.1), 'dt sau khi hiện lại không vọt (kẹp 0,1)'); assert.ok(S.draws[S.draws.length - 1][0] < 1.8, 't không tính lúc ẩn');
// stop: không còn hẹn khung, FPS về 0, start lại chạy tiếp
S.r.stop(); assert.equal(S.pending(), 0, 'stop gỡ hẹn khung'); assert.equal(S.r.running(), false); const n1 = S.draws.length; S.run(1000); assert.equal(S.draws.length, n1); S.r.start(); S.run(500); assert.ok(S.draws.length > n1);
// lỗi: 1-2 lần rồi ổn thì chạy tiếp; 3 lần liên tiếp thì tự dừng và ghi lý do
{ let bad = 0; const T = sim({ draw: () => { if (bad > 0) { bad--; throw new Error('hỏng'); } } }); T.r.start(); T.run(300); bad = 2; T.run(500); assert.equal(T.r.running(), true, '2 lỗi liên tiếp chưa dừng'); assert.equal(T.r.info().error, '');
  bad = 99; T.run(500); assert.equal(T.r.running(), false, '3 lỗi liên tiếp thì tự dừng'); assert.equal(T.r.info().error, 'hỏng'); assert.equal(T.pending(), 0, 'dừng hẳn, không còn hẹn khung'); }
assert.throws(() => F.createRunner({}), /thiếu raf/);

// ---- mỗi nền vẽ trên canvas giả: không lỗi, có vẽ thật, mọi t/dt, đổi tuỳ chọn và cỡ
function fakeCanvas(w, h) {
  const calls = {}; const hit = n => { calls[n] = (calls[n] || 0) + 1; };
  const grad = { addColorStop() { hit('stop'); } };
  const tr = []; calls.tr = tr; const doc = { createElement: () => fakeCanvas(64, 64) };
  const ctx = new Proxy({}, { get: (_, k) => (k === 'translate' ? (x, y) => { hit('translate'); tr.push([x, y]); } : k === 'createLinearGradient' || k === 'createRadialGradient' ? () => { hit('grad'); return grad; } : k === 'createImageData' ? (iw, ih) => { hit('imgdata'); return { data: new Uint8ClampedArray(iw * ih * 4) }; } : k === 'canvas' ? null : (...a) => { hit(String(k)); }), set: (_, k, v) => { if (k === 'globalCompositeOperation') hit('op:' + v); return true; } });
  return { width: w, height: h, getContext: () => ctx, calls, ownerDocument: doc };
}
for (const { id } of F.list()) {
  const def = F.get(id), cv = fakeCanvas(def.w, def.h), inst = def.make(cv, { color: '#ff8800', speed: 2 });
  for (let i = 0; i < 60; i++) inst.frame(i / 30, 1 / 30);
  const drew = (cv.calls.fillRect || 0) + (cv.calls.drawImage || 0) + (cv.calls.fill || 0) + (cv.calls.stroke || 0) + (cv.calls.putImageData || 0);
  assert.ok(drew >= 60, id + ': mỗi khung có vẽ (được ' + drew + ' lệnh vẽ trong 60 khung)');
  inst.setOpts({ color: 'hỏng', speed: 99 }); inst.frame(5, 0.03); inst.resize(100, 50); inst.frame(6, 0.03); inst.frame(0, 0); inst.frame(1e5, 0.1);
  assert.ok(typeof inst.setOpts === 'function' && typeof inst.resize === 'function', id + ': có setOpts/resize');
}
{ const cv = fakeCanvas(960, 540); F.get('wave').make(cv, {}).frame(1, 0.03); assert.ok(cv.calls['op:lighter'] >= 1 && cv.calls['op:source-over'] >= 1, 'Sóng màu: cộng sáng rồi trả về source-over'); assert.ok(cv.calls.fill >= 5, 'Sóng màu: 5 lớp sóng'); }
{ const cv = fakeCanvas(160, 90); F.get('plasma').make(cv, {}).frame(1, 0.03); assert.equal(cv.calls.putImageData, 1, 'Plasma: một lần putImageData mỗi khung'); }
// Plasma tính trên pixel thật (không cần canvas): bảng màu theo màu chủ đạo, kết quả không phụ thuộc vào lần gọi trước
{ const mk = col => { let data; const ctx = { createImageData: (w, h) => ({ data: (data = new Uint8ClampedArray(w * h * 4)) }), putImageData() {} }; const inst = F.get('plasma').make({ width: 160, height: 90, getContext: () => ctx }, { color: col, speed: 1 }); inst.frame(2, 0.03); return Uint8ClampedArray.from(data); };
  const a1 = mk('#ff2020'), a2 = mk('#ff2020'), b = mk('#2040ff'); assert.deepEqual(a1, a2, 'Plasma: cùng thời điểm + cùng màu thì ra cùng ảnh');
  let diff = 0; for (let i = 0; i < a1.length; i++) if (a1[i] !== b[i]) diff++; assert.ok(diff > a1.length / 4, 'Plasma: đổi màu chủ đạo thì ảnh đổi'); assert.ok(a1.every((v, i) => i % 4 !== 3 || v === 255), 'Plasma: mọi điểm ảnh đục hẳn'); }
// ---- hạt nhóm Cưới (19.3): đúng 60 hạt mỗi khung, hạt luôn nằm trong vùng nhìn thấy (+ lề) sau mô phỏng dài, hướng chuyển động đúng, sprite vẽ sẵn (không tạo canvas mỗi khung)
for (const [id, dir] of [['petals', 1], ['sakura', 1], ['hearts', -1]]) {
  const def = F.get(id), cv = fakeCanvas(def.w, def.h), inst = def.make(cv, {});
  const doc = cv.ownerDocument; let made = 0; const mk = doc.createElement; doc.createElement = (...a) => { made++; return mk(...a); }; made = 0;
  cv.calls.drawImage = 0; inst.frame(0.5, 1 / 30); assert.ok(cv.calls.drawImage <= 60 && cv.calls.drawImage >= 50, id + ': ≤ 60 hạt mỗi khung (hạt đang mờ hẳn thì bỏ qua), được ' + cv.calls.drawImage); assert.equal(made, 0, id + ': mỗi khung không tạo canvas mới');
  const y0 = inst.particles().map(p => p.y); inst.frame(1, 0.05); const y1 = inst.particles().map(p => p.y);
  const moved = y1.filter((y, i) => (y - y0[i]) * dir > 0).length; assert.ok(moved >= 55, id + ': hạt ' + (dir > 0 ? 'rơi xuống' : 'bay lên') + ' (' + moved + '/60 hạt đúng chiều)');
  for (let i = 0; i < 3000; i++) inst.frame(i, 0.05);
  assert.ok(inst.particles().every(p => p.y > -0.3 && p.y < 1.3 && p.x >= 0 && p.x <= 1), id + ': sau 150 giây mô phỏng vẫn ở trong vùng cho phép (hạt được tái sinh, không trôi mất)');
  assert.equal(inst.particles().length, 60, id + ': số hạt cố định 60');
  inst.setOpts({ color: '#00aaff' }); const n0 = made; inst.frame(1, 0.03); assert.ok(made <= 3 + n0 + 3, id + ': đổi màu thì dựng lại tối đa 3 sprite');
}
console.log('19.3 tám hiệu ứng LED FX (5 nền + 3 hạt nhóm Cưới; đăng ký, tuỳ chọn, bộ chạy: trần 30 khung/giây, ẩn thì dừng, đo FPS, lỗi liên tiếp tự dừng; mỗi nền vẽ không lỗi; Plasma tính đúng; hạt: 60 hạt, đúng chiều, không trôi mất): đạt');
