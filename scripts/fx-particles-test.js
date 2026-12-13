'use strict';
// U11.2 — động cơ hạt theo dữ liệu (logic thuần, canvas giả): ép thông số · 12 sprite vẽ được · đúng hướng trôi · sinh lại khi ra khỏi khung ·
// mật độ + trần 300 hạt · bảng màu / tô theo màu chọn · lớp phủ trong suốt · chi phí mỗi khung đủ cho ≥ 25 khung/giây (300 hạt) · đăng ký vào ytpFx.
const assert = require('assert');
const FX = require('../renderer/fx-gen'); globalThis.ytpFx = FX;
const P = require('../renderer/fx-particles');

// ---- normSpec
assert.deepEqual(P.SPRITES, ['petal', 'heart', 'star', 'snow', 'bokeh', 'glitter', 'balloon', 'lantern', 'ring', 'note', 'bubble', 'sparkle', 'bell', 'butterfly', 'lotus', 'flower', 'confetti', 'blossom', 'envelope', 'gift', 'moon', 'coin', 'halo', 'firecracker', 'beam', 'laser', 'disco', 'spot', 'bar', 'ripple', 'ray', 'glow', 'streak', 'flare', 'raindrop', 'leaf', 'meteor', 'mist', 'bolt', 'galaxy', 'smile', 'streamer', 'digit', 'radar', 'grid', 'pixel', 'hex', 'sun'], '40 sprite (12 của U11.2 + 5 của U11.4 + 7 của U11.5 + 7 của U11.6 + 3 của U11.7a + 6 của U11.7b)');
const d0 = P.normSpec(null);
assert.equal(d0.sprite, 'sparkle'); assert.equal(d0.count, 80); assert.equal(d0.dir, 'down'); assert.equal(d0.blend, 'normal'); assert.deepEqual(d0.palette, []); assert.equal(d0.bg, 'dark');
const s1 = P.normSpec({ sprite: 'xx', count: 9999, size: [0.5, -1], speed: 'nhanh', dir: 'chéo', gravity: 5, wobble: 1, spin: 99, twinkle: 3, opacity: [2, -1], glow: -1, blend: 'multiply', palette: ['#FF0000', 'đỏ', '#00ff00', 5, '#0000ff', '#111111', '#222222', '#333333', '#444444'], tumble: 'có', fade: 1 });
assert.equal(s1.sprite, 'sparkle'); assert.equal(s1.count, 300, 'trần 300'); assert.deepEqual(s1.size, [0.005, 0.25], 'đảo min/max, kẹp');
assert.deepEqual(s1.speed, [0.05, 0.12], 'tốc độ hỏng -> mặc định'); assert.equal(s1.dir, 'down'); assert.equal(s1.gravity, 1); assert.equal(s1.wobble, 0.1); assert.equal(s1.spin, 8);
assert.equal(s1.twinkle, 1); assert.deepEqual(s1.opacity, [0, 1]); assert.equal(s1.glow, 0); assert.equal(s1.blend, 'normal');
assert.deepEqual(s1.palette, ['#ff0000', '#00ff00', '#0000ff', '#111111', '#222222', '#333333'], 'bỏ màu hỏng, tối đa 6, chữ thường'); assert.equal(s1.tumble, false, 'chỉ true mới bật'); assert.equal(s1.fade, false);
assert.equal(P.normSpec({ count: 1 }).count, 10); assert.deepEqual(P.normSpec({ size: 0.05 }).size, [0.05, 0.05], 'một số -> [x, x]');
assert.equal(JSON.stringify(P.normSpec(JSON.parse(JSON.stringify(s1)))), JSON.stringify(s1), 'ép hai lần không đổi (ổn định khi lưu/đọc JSON)');

// ---- canvas giả
function fakeCanvas(w, h) {
  const calls = {}, hit = n => { calls[n] = (calls[n] || 0) + 1; }, grad = { addColorStop() {} }, doc = { createElement: () => fakeCanvas(64, 64) };
  const state = { gco: [] };
  const ctx = new Proxy({}, { get: (_, k) => (k === 'createLinearGradient' || k === 'createRadialGradient' ? () => grad : typeof k === 'string' ? (...a) => { hit(k); } : undefined), set: (_, k, v) => { if (k === 'globalCompositeOperation') state.gco.push(v); return true; } });
  return { width: w, height: h, getContext: () => ctx, calls, state, ownerDocument: doc };
}
const run = (inst, sec, dt) => { let t = 0; const step = dt || 1 / 30; for (let i = 0; i < sec / step; i++) { t += step; inst.frame(t, step); } };
const avg = (a, k) => a.reduce((s, p) => s + p[k], 0) / a.length;

// ---- 48 sprite: vẽ được, không lỗi, có drawImage
for (const sp of P.SPRITES) {
  const cv = fakeCanvas(960, 540), inst = P.make({ sprite: sp, count: 50, glow: 0.6 })(cv, {}, { overlay: true });
  run(inst, 1); assert.ok(cv.calls.drawImage >= 50 * 25, sp + ': vẽ hạt mỗi khung'); assert.ok(cv.calls.clearRect >= 30, sp + ': lớp phủ xoá trong suốt'); assert.ok(!cv.calls.fillRect, sp + ': lớp phủ không tô nền');
}
// ---- hướng trôi
function drift(dir) { const inst = P.make({ dir, count: 60, speed: [0.2, 0.2], wobble: 0 })(fakeCanvas(960, 540), {}, { overlay: true }); const a = inst.particles(); run(inst, 0.5); const b = inst.particles(); return { dx: avg(b, 'x') - avg(a, 'x'), dy: avg(b, 'y') - avg(a, 'y') }; }
{ const d = drift('down'); assert.ok(d.dy > 0.05, 'down: đi xuống'); } { const d = drift('up'); assert.ok(d.dy < -0.05, 'up: bay lên'); }
{ const d = drift('right'); assert.ok(d.dx > 0.03, 'right'); } { const d = drift('left'); assert.ok(d.dx < -0.03, 'left'); }
{ const d = drift('none'); assert.ok(Math.abs(d.dx) < 1e-9 && Math.abs(d.dy) < 1e-9, 'none: vị trí gốc đứng yên (chỉ lắc khi vẽ)'); }
// ---- sinh lại: chạy lâu, hạt luôn nằm gần khung (không trôi mất)
{ const inst = P.make({ dir: 'down', count: 100, speed: [0.5, 0.9], gravity: 0.5 })(fakeCanvas(960, 540), {}, { overlay: true }); run(inst, 20); const ps = inst.particles(); assert.equal(ps.length, 100); assert.ok(ps.every(p => p.y > -0.3 && p.y < 1.3), 'sau 20 giây vẫn trong khung (đã sinh lại)'); }
{ const inst = P.make({ dir: 'up', count: 50, speed: [0.3, 0.4], gravity: -1 })(fakeCanvas(960, 540), {}, { overlay: true }); const a = inst.particles(); run(inst, 3); const b = inst.particles(); assert.ok(b.every((p, i) => p.y <= a[i].y + 1e-9 || p.y > 1), 'trọng lực âm: chậm dần tới đứng, không chạy ngược'); }
// ---- mật độ + trần
{ const inst = P.make({ count: 200 })(fakeCanvas(960, 540), {}, { overlay: true, density: 2 }); assert.equal(inst.particles().length, 300, '200 × 2 -> trần 300'); inst.setDensity(0.25); assert.equal(inst.particles().length, 50); inst.setDensity('rác'); assert.equal(inst.particles().length, 200, 'mật độ hỏng -> 1'); }
{ const cv = fakeCanvas(960, 540), inst = P.make({ count: 80 })(cv, {}, { overlay: true, density: 0.5 }); inst.frame(0.03, 0.03); assert.ok(cv.calls.drawImage <= 40, 'chỉ vẽ số hạt theo mật độ'); }
// ---- màu
{ const inst = P.make({ palette: ['#ff0000', '#00ff00'] })(fakeCanvas(960, 540), { color: '#0000ff' }, { overlay: true }); assert.deepEqual(inst.colors(), ['#ff0000', '#00ff00'], 'có bảng màu: dùng màu của mẫu'); }
{ const inst = P.make({ palette: ['#ff0000'] })(fakeCanvas(960, 540), { color: '#0000ff' }, { overlay: true, tint: true }); const c = inst.colors(); assert.equal(c.length, 3); assert.equal(c[0], '#0000ff', 'tint: tô theo màu chọn'); }
{ const inst = P.make({})(fakeCanvas(960, 540), { color: '#ff8800' }, { overlay: true }); assert.equal(inst.colors()[0], '#ff8800', 'không có bảng màu: theo màu chọn'); inst.setOpts({ color: '#00ff00' }); assert.equal(inst.colors()[0], '#00ff00', 'đổi màu tại chỗ'); }
// ---- blend + nền khi làm clip
{ const cv = fakeCanvas(960, 540), inst = P.make({ blend: 'add' })(cv, {}, { overlay: true }); inst.frame(0.03, 0.03); assert.ok(cv.state.gco.includes('lighter'), 'add -> lighter'); assert.equal(cv.state.gco[cv.state.gco.length - 1], 'source-over', 'trả về source-over sau khung'); }
{ const cv = fakeCanvas(960, 540), inst = P.make({})(cv, {}); inst.frame(0.03, 0.03); assert.equal(cv.calls.fillRect, 1, 'làm clip nền: tô nền tối'); assert.ok(!cv.calls.clearRect); }
{ const cv = fakeCanvas(960, 540), inst = P.make({ bg: 'none' })(cv, {}); inst.frame(0.03, 0.03); assert.equal(cv.calls.clearRect, 1, 'bg none: trong suốt cả khi làm clip'); }
// ---- tốc độ: 0 giây hoặc dt hỏng -> không nhảy
{ const inst = P.make({ dir: 'down' })(fakeCanvas(960, 540), {}, { overlay: true }); const a = JSON.stringify(inst.particles()); inst.frame(0, 0); inst.frame(1, NaN); inst.frame(1, -1); assert.equal(JSON.stringify(inst.particles()), a, 'dt 0/NaN/âm: đứng yên'); }
// ---- chi phí: 300 hạt, mỗi sprite, khung tính toán phải rất nhẹ (ngân sách 33 ms/khung; đòi ≤ 8 ms trên canvas giả)
for (const sp of P.SPRITES) {
  const inst = P.make({ sprite: sp, count: 300, glow: 0.5, twinkle: 0.5, fade: true, tumble: true, spin: 3 })(fakeCanvas(960, 540), {}, { overlay: true });
  run(inst, 0.2); const t0 = process.hrtime.bigint(); run(inst, 2); const ms = Number(process.hrtime.bigint() - t0) / 1e6 / 60;
  assert.ok(ms < 8, sp + ': ' + ms.toFixed(2) + ' ms/khung (300 hạt)');
}
// ---- bộ chạy của fx-gen: ≤ 30 khung/giây (đồng hồ giả 60 Hz) và đo được ≥ 25
{ let now = 0, id = 0; const q = new Map(); const inst = P.make({ count: 300 })(fakeCanvas(960, 540), {}, { overlay: true });
  const r = FX.createRunner({ raf: cb => { const h = ++id; q.set(h, cb); return h; }, caf: h => q.delete(h), draw: (t, dt) => inst.frame(t, dt) });
  r.start(); for (let i = 0; i < 180; i++) { now += 1000 / 60; const cbs = [...q.values()]; q.clear(); cbs.forEach(cb => cb(now)); }
  const f = r.info().fps; assert.ok(f >= 25 && f <= 30.5, 'FPS ' + f); r.stop(); }
// ---- đăng ký vào ytpFx
{ const before = FX.list().length;
  P.define(FX, { id: 'u112demo', name: 'Thử động cơ hạt', group: 'Của tôi', spec: { sprite: 'star', palette: ['#ffd54f'] } });
  const def = FX.get('u112demo'); assert.ok(def && def.overlay === true, 'đăng ký: phủ được'); assert.equal(def.color, '#ffd54f', 'màu mặc định = màu đầu bảng');
  assert.ok(FX.overlayList().some(x => x.id === 'u112demo')); assert.equal(FX.list().length, before + 1);
  assert.throws(() => P.define(FX, { id: 'u112demo', name: 'Trùng', spec: {} }), /trùng id/); assert.throws(() => P.define(null, {}), /thiếu/); }
console.log('fx-particles-test (U11.2): OK');
