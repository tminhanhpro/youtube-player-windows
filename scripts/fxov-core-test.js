'use strict';
// U11.1 — lớp phủ LED FX trên Program (logic thuần): main/fxov.js (trạng thái, ép giá trị, KARAOKE) · fx-gen chế độ lớp phủ (nền trong suốt, mật độ) · renderer/fxov.js (vẽ theo gói, che khi Blackout/Màn chờ/Test).
const assert = require('assert');
const { createFxOv, normOpts } = require('../main/fxov');
const F = require('../renderer/fx-gen');

// ---- normOpts
assert.deepEqual(normOpts(null, null, '#d3122f'), { density: 1, speed: 1, color: '#d3122f' });
assert.deepEqual(normOpts({ density: 9, speed: -1, color: '#F0A' }), { density: 2, speed: 0.2, color: '#ff00aa' }, 'ép khoảng + #rgb');
assert.deepEqual(normOpts({ density: '0.5', speed: '2.5' }, null, 'hỏng'), { density: 0.5, speed: 2.5, color: '#ffffff' }, 'chuỗi số; màu mặc định hỏng -> trắng');
assert.deepEqual(normOpts({ density: NaN, color: 'red' }, { density: 1.5, speed: 2, color: '#00ff00' }, '#d3122f'), { density: 1.5, speed: 2, color: '#00ff00' }, 'giá trị hỏng -> giữ giá trị cũ');
assert.equal(normOpts({ density: 0 }).density, 0.25);

// ---- createFxOv
let mode = 'FULL'; const sent = [];
const ov = createFxOv({ fxDef: id => F.get(id), mode: () => mode, send: s => sent.push(s) });
assert.deepEqual(ov.get(), { on: false });
for (const bad of ['', 'wave', 'plasma', '../x', 'khong-co', null, 5]) assert.deepEqual(ov.on(bad), { ok: false, why: 'fx' }, 'chỉ hiệu ứng nền trong suốt: ' + JSON.stringify(bad));
assert.equal(sent.length, 0);
assert.deepEqual(ov.set({ speed: 2 }), { ok: false, why: 'off' }, 'chưa bật thì không đổi được');
let r = ov.on('petals', { density: 1.5, speed: 2 });
assert.ok(r.ok); assert.deepEqual(r.state, { on: true, fx: 'petals', density: 1.5, speed: 2, color: '#d3122f', n: 1 }, 'màu mặc định của hiệu ứng');
assert.equal(sent.length, 1); assert.deepEqual(sent[0], r.state);
r = ov.set({ color: '#00FF00' }); assert.equal(r.state.color, '#00ff00'); assert.equal(r.state.density, 1.5, 'đổi một phần giữ phần còn lại'); assert.equal(sent.length, 2);
ov.set({ color: '#00ff00', speed: 2 }); assert.equal(sent.length, 2, 'không đổi gì thì không gửi lại');
r = ov.on('hearts'); assert.equal(r.state.color, '#ff4d8d', 'đổi hiệu ứng: về màu mặc định của hiệu ứng mới'); assert.equal(r.state.density, 1); assert.equal(sent.length, 3);
sent[2].fx = 'sửa'; assert.equal(ov.get().fx, 'hearts', 'gửi bản sao, không lộ trạng thái trong');
mode = 'KARAOKE';
assert.deepEqual(ov.on('petals'), { ok: false, why: 'nomode' }); assert.deepEqual(ov.set({ speed: 1 }), { ok: false, why: 'nomode' });
ov.onMode('KARAOKE'); assert.deepEqual(ov.get(), { on: false }, 'sang KARAOKE tự tắt'); assert.equal(sent.length, 4); assert.deepEqual(sent[3], { on: false });
ov.onMode('KARAOKE'); assert.equal(sent.length, 4, 'đang tắt thì không gửi lại');
mode = 'SMIX'; ov.on('sakura'); assert.equal(sent.length, 5);
ov.off(); ov.off(); assert.equal(sent.length, 6, 'tắt hai lần chỉ gửi một gói'); assert.deepEqual(ov.get(), { on: false });
{ const o2 = createFxOv({ fxDef: () => { throw new Error('x'); }, send: () => { throw new Error('đóng'); } }); assert.equal(o2.on('petals').why, 'fx', 'fxDef lỗi -> từ chối, không ném'); }
{ const o3 = createFxOv({ fxDef: id => F.get(id), send: () => { throw new Error('đóng'); } }); assert.ok(o3.on('petals').ok, 'cửa sổ lỗi khi gửi: vẫn chạy'); }

// ---- fx-gen: danh sách lớp phủ + mật độ
assert.deepEqual(F.overlayList().map(x => x.id), ['petals', 'sakura', 'hearts'], 'đến U11.1: 3 hiệu ứng hạt phủ được');
assert.ok(F.list().every(x => Object.keys(x).join() === 'id,name,group'), 'list() cũ giữ nguyên dạng');
assert.equal(F.normDensity(5), 2); assert.equal(F.normDensity(-1), 0.25); assert.equal(F.normDensity('x'), 1); assert.equal(F.normDensity('1.25'), 1.25);
function fakeCanvas(w, h) {
  const calls = {}; const hit = n => { calls[n] = (calls[n] || 0) + 1; };
  const grad = { addColorStop() {} }, doc = { createElement: () => fakeCanvas(64, 64) };
  const ctx = new Proxy({}, { get: (_, k) => (k === 'createLinearGradient' || k === 'createRadialGradient' ? () => grad : typeof k === 'string' ? (...a) => { hit(k); } : undefined), set: () => true });
  return { width: w, height: h, getContext: () => ctx, calls, ownerDocument: doc };
}
for (const id of ['petals', 'sakura', 'hearts']) {
  const def = F.get(id);
  { const cv = fakeCanvas(960, 540), inst = def.make(cv, {}); inst.frame(1, 0.03); assert.equal(inst.particles().length, 60, id + ': clip nền vẫn 60 hạt'); assert.ok(cv.calls.fillRect >= 1 && !cv.calls.clearRect, id + ': clip nền tô nền như cũ'); }
  { const cv = fakeCanvas(960, 540), inst = def.make(cv, {}, { overlay: true, density: 2 }); inst.frame(1, 0.03);
    assert.equal(cv.calls.clearRect, 1, id + ': lớp phủ xoá trong suốt mỗi khung'); assert.ok(!cv.calls.fillRect, id + ': lớp phủ không tô nền'); assert.equal(inst.particles().length, 120, id + ': mật độ 2 = 120 hạt');
    inst.setDensity(0.25); assert.equal(inst.particles().length, 15); inst.setDensity(99); assert.equal(inst.particles().length, 120, 'trần 120 hạt');
    const n0 = cv.calls.drawImage || 0; inst.setDensity(0.5); inst.frame(1.03, 0.03); assert.ok((cv.calls.drawImage - n0) <= 30, 'chỉ vẽ số hạt theo mật độ'); }
}
// mount: nền đục không phủ được — trừ 5 nền «Visual LED» (U11.12, sửa có chủ đích: wave giờ là nền Visual LED, phủ bằng «screen»; xem fx-big-clip-test)
assert.equal(F.get('wave').visual, true, 'U11.12: Sóng màu là nền Visual LED');

// ---- renderer/fxov.js với fx giả
const { createFxOverlay } = require('../renderer/fxov');
const log = [];
const fakeFx = { mount(host, id, opts, env) { const h = { id, opts, env, paused: false, destroyed: false, density: env.density, canvas: { classList: { add() {} } },
  setOpts(o) { h.opts = o; log.push('opts'); }, setDensity(d) { h.density = d; }, pause() { h.paused = true; }, resume() { h.paused = false; }, destroy() { h.destroyed = true; },
  info: () => ({ running: !h.paused, fps: 30 }) }; log.push('mount:' + id); fakeFx.last = h; return id === 'hong' ? null : h; } };
const host = { style: {}, hidden: false };
const L = createFxOverlay(host, { fx: fakeFx, fpsCap: 15 });
assert.equal(host.hidden, true, 'chưa có hiệu ứng: ẩn'); assert.equal(host.style.pointerEvents, 'none'); assert.equal(host.style.zIndex, '3');
L.apply({ on: true, fx: 'petals', density: 1.5, speed: 2, color: '#ff0000', n: 1 });
assert.equal(host.hidden, false); const h1 = fakeFx.last; assert.deepEqual(h1.env, { overlay: true, density: 1.5, fpsCap: 15 }); assert.deepEqual(h1.opts, { color: '#ff0000', speed: 2 });
L.apply({ on: true, fx: 'petals', density: 0.5, speed: 1, color: '#00ff00', n: 2 }); assert.equal(fakeFx.last, h1, 'cùng hiệu ứng: không gắn lại'); assert.equal(h1.density, 0.5); assert.deepEqual(h1.opts, { color: '#00ff00', speed: 1 });
L.setScreenHidden(true); assert.equal(host.hidden, true); assert.equal(h1.paused, true, 'Blackout: ẩn + tạm dừng vẽ');
L.apply({ on: true, fx: 'hearts', density: 1, speed: 1, color: '#ff4d8d', n: 3 }); assert.ok(h1.destroyed, 'đổi hiệu ứng: gỡ cái cũ'); const h2 = fakeFx.last; assert.equal(host.hidden, true, 'vẫn đang che'); assert.equal(h2.paused, true);
L.setScreenHidden(false); assert.equal(host.hidden, false); assert.equal(h2.paused, false); assert.deepEqual(L.info(), { on: true, fx: 'hearts', shown: true, running: true, fps: 30 });
L.apply({ on: false }); assert.ok(h2.destroyed); assert.equal(host.hidden, true); assert.equal(L.info().on, false);
L.apply({ on: true, fx: 'hong' }); assert.equal(host.hidden, true, 'gắn hỏng -> vẫn ẩn, không ném'); L.apply(null); L.apply('rác'); assert.equal(host.hidden, true);
console.log('fxov-core-test (U11.1): OK');
