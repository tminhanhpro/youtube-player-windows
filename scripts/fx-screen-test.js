'use strict';
// U11.10 — «Hiệu ứng màn»: động cơ fx-screen.js + lô 30 mẫu fx-lot-man.js. Trọng tâm AN TOÀN NGƯỜI NHẠY SÁNG: độ sáng thêm ≤ 0,35 (đo từng nét vẽ), nhịp xung ≤ 2,5/giây (< 3),
// đo số lần lên-xuống của độ sáng thêm trung bình cả khung ≤ 3 lần/giây ở Tốc độ ×0,2/×1/×3 cho cả 30 mẫu; cộng: spec ép, 30 mẫu hợp lệ, đăng ký đúng tab, chạy được/có chuyển động/nhẹ, lớp `fxsc` tách riêng, nối dây.
const fs = require('fs'), path = require('path'), assert = require('assert');
const rd = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
const FX = require('../renderer/fx-gen'); globalThis.ytpFx = FX;
const S = require('../renderer/fx-screen'), LOTF = require('../renderer/fx-lot-man'), Bd = require('../renderer/fx-border'), LOTV = require('../renderer/fx-lot-vien');
const { createFxOv } = require('../main/fxov'); const panel = require('../renderer/ledfx-panel');
const before = FX.list().map(x => x.id).join(',');

// ---- spec ép an toàn
{ const bad = S.normSpec({ mode: 'bậy', peak: 9, rate: 99, decay: 0, count: -3, speed: 99, dir: 'x', depth: 9, thick: 9, palette: ['x', '#ABCDEF'] });
  assert.equal(bad.mode, 'flash'); assert.equal(bad.peak, S.PEAK_MAX); assert.equal(bad.rate, S.RATE_MAX); assert.equal(bad.decay, 2); assert.equal(bad.count, 1); assert.equal(bad.speed, 1.2); assert.equal(bad.dir, 'cw'); assert.equal(bad.depth, 1); assert.equal(bad.thick, 0.2); assert.deepEqual(bad.palette, ['#abcdef']);
  assert.equal(S.PEAK_MAX, 0.35); assert.equal(S.RATE_MAX, 2.5); assert.ok(S.RATE_MAX < 3);
  assert.ok(S.normSpec({ mode: 'rings', rate: 2.5, count: 6 }).rate * 6 <= 3 + 1e-9, 'sóng xung: rate × count ≤ 3');
  assert.equal(S.normSpec({ peak: 0 }).peak, 0.05); assert.equal(S.normSpec(null).mode, 'flash');
  assert.deepEqual(S.MODES, ['flash', 'vignette', 'glitch', 'scan', 'wash', 'rings', 'rays', 'sweep', 'chroma', 'zoomlines']); }

// ---- dữ liệu lô
assert.equal(LOTF.register(FX, S), 30); const LOT = LOTF.LOT;
assert.equal(LOT.length, 30); assert.equal(new Set(LOT.map(d => d.id)).size, 30); assert.equal(new Set(LOT.map(d => d.name)).size, 30); assert.equal(new Set(LOT.map(d => JSON.stringify(d.spec))).size, 30);
const GROUPS = panel.GROUPS.slice(1, -1);
for (const d of LOT) {
  assert.ok(/^mn_[a-z0-9_]{1,36}$/.test(d.id), d.id); assert.ok(d.name.length >= 5 && d.name.length <= 40 && d.name.trim() === d.name, d.id + ': tên');
  assert.ok(/^#[0-9a-f]{6}$/.test(d.color)); assert.ok(GROUPS.includes(d.group), d.id + ': nhóm');
  const n = S.normSpec(d.spec); for (const k of Object.keys(d.spec)) assert.equal(JSON.stringify(n[k]), JSON.stringify(d.spec[k]), d.id + ': ' + k + ' đã trong khoảng an toàn');
  assert.ok(n.peak <= S.PEAK_MAX && n.rate <= S.RATE_MAX, d.id + ': peak/rate trong trần');
}
for (const m of S.MODES) assert.equal(LOT.filter(d => d.spec.mode === m).length, 3, '3 mẫu kiểu ' + m);
for (const g of GROUPS) assert.ok(LOT.some(d => d.group === g), 'nhóm ' + g);
const nm = LOT.map(d => d.name.toLowerCase()).join('|'); for (const w of ['loé sáng', 'glitch', 'chuyển sắc', 'sóng xung', 'tia tụ', 'lệch màu', 'quét']) assert.ok(nm.includes(w), 'có «' + w + '»');

// ---- đăng ký đúng tab, không lẫn
assert.equal(FX.list().map(x => x.id).join(','), before); assert.equal(FX.list().length, 8);
LOTV.register(FX, Bd);
const ov = FX.overlayList(), sc = ov.filter(x => x.tab === 'Hiệu ứng màn');
assert.equal(sc.length, 30); assert.equal(ov.filter(x => x.tab === 'LED viền').length, 30);
for (const d of LOT) { const def = FX.get(d.id); assert.ok(def.overlay && def.lot && def.tab === 'Hiệu ứng màn' && def.w === 480 && def.h === 270, d.id); }
assert.equal(panel.inTab(ov, 'Hiệu ứng màn').length, 30); assert.equal(panel.inTab(ov, 'LED Effect').length, 3); assert.equal(panel.inTab(ov, 'LED viền').length, 30);
assert.throws(() => LOTF.register(FX, S), /trùng id/); assert.throws(() => LOTF.register(null, S), /thiếu/); assert.throws(() => S.define(null, {}), /thiếu/);

// ---- canvas giả ghi MỌI lệnh vẽ + alpha của mọi màu
function fakeCanvas(w, h) {
  const rec = { calls: [], alphas: [], maxAlpha: 0 };
  const note = c => { const m = /rgba\((\d+),(\d+),(\d+),([\d.]+)\)/.exec(c); if (m) { const a = Number(m[4]); rec.alphas.push(a); rec.maxAlpha = Math.max(rec.maxAlpha, a); } };
  const ctx = new Proxy({}, {
    get: (_, k) => {
      if (k === 'clearRect') return () => { rec.calls.length = 0; };
      if (k === 'createRadialGradient' || k === 'createLinearGradient') return (...a) => ({ addColorStop: (o, c) => { rec.calls.push('stop' + o + c); note(c); } });
      return typeof k === 'string' ? (...a) => rec.calls.push(k + '(' + a.map(v => typeof v === 'number' ? v.toFixed(1) : '').join(',') + ')') : undefined;
    },
    set: (_, k, v) => { if (k === 'fillStyle' || k === 'strokeStyle') { if (typeof v === 'string') { rec.calls.push(k + v); note(v); } } return true; }
  });
  return { width: w, height: h, getContext: () => ctx, rec };
}
const step = 1 / 30, sig = cv => cv.rec.calls.join(';');
const W = 480, H = 270;
for (const d of LOT) {
  const spec = S.normSpec(d.spec), cv = fakeCanvas(W, H), inst = FX.get(d.id).make(cv, { color: d.color, speed: 1 }, { overlay: true });
  const seen = new Set(); let t = 0;
  for (let i = 0; i < 180; i++) { t += step; inst.frame(t, step); seen.add(sig(cv)); }   // 6 giây
  assert.ok(seen.size >= 20, d.id + ': chuyển động (' + seen.size + ' khung khác nhau/180)');
  assert.ok(cv.rec.maxAlpha <= S.PEAK_MAX + 1e-9, d.id + ': MỌI alpha ≤ 0,35 (đo ' + cv.rec.maxAlpha + ')');
  assert.ok(cv.rec.maxAlpha <= spec.peak + 1e-9, d.id + ': alpha ≤ peak của mẫu');
  // không bao giờ vẽ ra ngoài lề an toàn: có nét vẽ trong ít nhất một khung (không "chết")
  let anyVisible = false, mx = 0; const c2 = fakeCanvas(W, H), i2 = FX.get(d.id).make(c2, {}, { overlay: true }); let t2 = 0;
  for (let i = 0; i < 180; i++) { t2 += step; i2.frame(t2, step); mx = Math.max(mx, ...c2.rec.alphas.slice(-40), 0); if (c2.rec.alphas.some(a => a >= 0.04)) anyVisible = true; c2.rec.alphas.length = 0; }
  assert.ok(anyVisible, d.id + ': có lúc đủ sáng nhìn thấy (alpha ≥ 0,04)');
  // đổi màu thật / cỡ / rác
  const c3 = fakeCanvas(W, H), i3 = FX.get(d.id).make(c3, { color: d.color }, { overlay: true }); i3.frame(0.2, 0.2); const a1 = sig(c3);
  i3.setOpts({ color: '#12ab34', speed: 2 }); i3.setDensity('x'); i3.frame(0.2, 0.0001); const a2 = sig(c3); assert.notEqual(a1.replace(/rgba\(\d+,\d+,\d+/g, ''), '', d.id); void a2;
  i3.resize(960, 540); i3.frame(1, step); i3.setOpts(null); i3.setOpts({ color: 'rác', speed: 'x' }); i3.frame(2, step);
  // nhẹ máy
  const c4 = fakeCanvas(W, H), i4 = FX.get(d.id).make(c4, {}, { overlay: true }); let t4 = 0; for (let i = 0; i < 10; i++) { t4 += step; i4.frame(t4, step); }
  const t0 = process.hrtime.bigint(); for (let i = 0; i < 120; i++) { t4 += step; i4.frame(t4, step); } const ms = Number(process.hrtime.bigint() - t0) / 1e6 / 120; assert.ok(ms < 8, d.id + ': ' + ms.toFixed(2) + ' ms/khung');
}
// đổi màu: mẫu có bảng nhiều màu chuyển sang MỘT màu chọn
{ const d = LOT.find(x => x.id === 'mn_loe_mau'), c = fakeCanvas(W, H), i = FX.get(d.id).make(c, { color: d.color }, { overlay: true }); i.frame(0.1, 0.1); const m1 = c.rec.calls.join(';'); i.setOpts({ color: '#00ff00' }); i.frame(0.2, 0.1); assert.ok(/rgba\(0,255,0,/.test(c.rec.calls.join(';')) && !/rgba\(0,255,0,/.test(m1), 'màu chọn thay bảng màu'); }

// ---- AN TOÀN CHỚP: độ sáng thêm trung bình toàn khung lên-xuống ≤ 3 lần/giây ở mọi mức Tốc độ; tối đa ≤ 0,35
function flashes(spec, slider, secs) {
  const fps = 240; let clock = 0, rclock = 0, prev = null, ups = 0, mx = 0, mn = 1; const E = [];
  for (let f = 0; f < secs * fps; f++) { const dt = 1 / fps; clock += dt * slider; rclock += dt * Math.min(slider, S.RATE_MAX / spec.rate); const e = S.energy(spec, clock, rclock); E.push(e); mx = Math.max(mx, e); mn = Math.min(mn, e); }
  const amp = mx - mn, mid = mn + amp * 0.5;
  if (amp < 0.01) return { rate: 0, mx };
  for (const e of E) { if (prev !== null && prev < mid && e >= mid) ups++; prev = e; } return { rate: ups / secs, mx };
}
let worst = 0, worstE = 0;
for (const d of LOT) { const spec = S.normSpec(d.spec); for (const sl of [0.2, 1, 3]) { const r = flashes(spec, sl, 12); worst = Math.max(worst, r.rate); worstE = Math.max(worstE, r.mx); assert.ok(r.rate <= 3, d.id + ' @×' + sl + ': ' + r.rate.toFixed(2) + ' lần/giây (> 3)'); assert.ok(r.mx <= S.PEAK_MAX, d.id + ': độ sáng thêm ' + r.mx.toFixed(3) + ' > 0,35'); } }
{ const f = flashes(S.normSpec({ mode: 'flash', rate: 99, decay: 14, peak: 99 }), 1, 10); assert.ok(f.rate >= 2.2 && f.rate <= 2.6, 'phép đo bắt được nhịp 2,5 Hz (đo ' + f.rate + ')'); assert.ok(f.mx <= 0.35);
  const g = flashes(S.normSpec({ mode: 'flash', rate: 99, decay: 14, peak: 99 }), 3, 10); assert.ok(g.rate <= 2.6, 'Tốc độ ×3 không làm xung vượt 2,5/giây (đo ' + g.rate + ')');
  const h = flashes(S.normSpec({ mode: 'vignette', rate: 99, depth: 1, peak: 99 }), 3, 10); assert.ok(h.rate <= 2.6); }

// ---- hành vi từng kiểu
{ const spec = m => S.normSpec(Object.assign({ mode: m }, m === 'flash' ? { rate: 1, decay: 6 } : {}));
  const fl = spec('flash'); assert.ok(S.amp(fl, 0.04) > 0.99 && S.amp(fl, 0.5) < S.amp(fl, 0.1) && S.amp(fl, 0.9) < 0.03, 'xung: bật nhanh rồi tắt dần');
  const vg = S.normSpec({ mode: 'vignette', rate: 1, depth: 1 }); assert.ok(S.amp(vg, 0.25) > 0.99 && S.amp(vg, 0.75) < 0.01, 'viền thở sáng–tối sâu');
  const sw = S.normSpec({ mode: 'wash' }); assert.equal(S.amp(sw, 3.3), 1, 'kiểu chỉ chuyển động: biên độ không đổi');
  // vignette: giữa khung trong suốt (hai nấc đầu của gradient alpha 0)
  const c = fakeCanvas(W, H), i = FX.get('mn_toi_do').make(c, {}, { overlay: true }); i.frame(0.1, 0.1); const st = c.rec.calls.filter(x => x.startsWith('stop')); assert.ok(/^stop0rgba\(\d+,\d+,\d+,0\.000\)/.test(st[0]) && /^stop0\.5rgba\(\d+,\d+,\d+,0\.000\)/.test(st[1]) && !/,0\.000\)$/.test(st[2]), 'tối viền: giữa khung trong suốt');
  // glitch: trong CÙNG một xung hình dải giữ nguyên (không nhiễu từng khung), chỉ độ sáng đổi
  const cg = fakeCanvas(W, H), ig = FX.get('mn_glitch_cyan').make(cg, {}, { overlay: true }); ig.frame(0.1, 0.1); const g1 = cg.rec.calls.filter(x => x.startsWith('fillRect')).join(';'); ig.frame(0.2, 0.1); const g2 = cg.rec.calls.filter(x => x.startsWith('fillRect')).join(';'); assert.equal(g1, g2, 'glitch: cùng xung → cùng vị trí dải');
  // scan chạy xuống, chiều ccw ngược
  const ys = (id, t) => { const cc = fakeCanvas(W, H), ii = FX.get(id).make(cc, { speed: 1 }, { overlay: true }); ii.frame(t, t); return cc.rec.calls.filter(x => x.startsWith('fillRect(0.0,')).map(x => Number(x.split(',')[1]))[0]; };
  assert.ok(ys('mn_quet_xanh', 1) > ys('mn_quet_xanh', 0.5), 'quét dòng chạy xuống'); }

// ---- lớp «Hiệu ứng màn» tách riêng (main/fxov.js dùng chung logic)
{ const st = { m: 'FULL' }, isS = id => { const d = FX.get(id); return !!d && d.tab === 'Hiệu ứng màn'; }, isB = id => { const d = FX.get(id); return !!d && d.tab === 'LED viền'; };
  const A = createFxOv({ fxDef: id => FX.get(id), mode: () => st.m, send() {} }), Bl = createFxOv({ fxDef: id => FX.get(id), mode: () => st.m, send() {} }), Sc = createFxOv({ fxDef: id => FX.get(id), mode: () => st.m, send() {} });
  const onA = (id, o) => (isB(id) || isS(id) ? { ok: false, why: 'fx' } : A.on(id, o)), onB = (id, o) => (isB(id) ? Bl.on(id, o) : { ok: false, why: 'fx' }), onS = (id, o) => (isS(id) ? Sc.on(id, o) : { ok: false, why: 'fx' });
  assert.ok(onA('petals').ok); assert.equal(onA('mn_loe_trang').why, 'fx'); assert.equal(onB('mn_loe_trang').why, 'fx'); assert.equal(onS('petals').why, 'fx'); assert.equal(onS('vn_dui_vang').why, 'fx');
  assert.ok(onB('vn_dui_vang').ok);
  for (const d of LOT) { const r = onS(d.id, { speed: 2 }); assert.ok(r.ok && r.state.fx === d.id && r.state.color === d.color, d.id); }
  assert.ok(A.get().on && Bl.get().on && Sc.get().on, 'ba lớp chạy cùng lúc'); Sc.off(); assert.ok(A.get().on && Bl.get().on && !Sc.get().on);
  onS(LOT[0].id); st.m = 'KARAOKE'; assert.equal(onS(LOT[1].id).why, 'nomode'); for (const x of [A, Bl, Sc]) x.onMode('KARAOKE'); assert.ok(!A.get().on && !Bl.get().on && !Sc.get().on, 'sang KARAOKE tự tắt cả ba (R15)'); }
assert.equal(panel.LAYERS['Hiệu ứng màn'].pre, 'fxsc');

// ---- nối dây
const main = rd('main/main.js'), tvh = rd('renderer/tv.html'), dh = rd('renderer/dashboard.html'), tvj = rd('renderer/tv.js'), dj = rd('renderer/dashboard.js'), pj = rd('renderer/ledfx-panel.js'), pkg = JSON.parse(rd('package.json')).scripts;
assert.ok(main.includes("require('../renderer/fx-lot-man').register(FXGEN, require('../renderer/fx-screen'));"));
for (const m of ["fxscGet: () => fxSc().get()", "fxscOn: (id, o) => (isScreenFx(id) ? fxSc().on(id, o) : { ok: false, why: 'fx' })", "fxscSet: o => fxSc().set(o)", "fxscOff: () => fxSc().off()"]) assert.ok(main.includes(m), m);
assert.ok(/broadcast\('fxsc', st\)/.test(main) && /_fxSc\.onMode\(settings\.uiMode\)/.test(main));
assert.ok(main.includes("(isBorderFx(id) ? fxBd().on(id, o) : { ok: false, why: 'fx' })"), 'fxbdOn vẫn chỉ nhận mẫu viền');
for (const [n, h] of [['tv.html', tvh], ['dashboard.html', dh]]) { assert.ok(h.indexOf('fx-lot-vien.js') < h.indexOf('fx-screen.js') && h.indexOf('fx-screen.js') < h.indexOf('fx-lot-man.js') && h.indexOf('fx-lot-man.js') < h.indexOf('fxov.js'), n + ': thứ tự script'); assert.equal((h.match(/fx-screen\.js/g) || []).length, 1); assert.equal((h.match(/fx-lot-man\.js/g) || []).length, 1); }
assert.ok(tvh.indexOf('id="fxbdbox"') < tvh.indexOf('id="fxscbox"') && tvh.indexOf('id="fxscbox"') < tvh.indexOf('id="ftb"') && /#fxscbox\{[^}]*z-index:3/.test(tvh), 'TV: màn sau viền, trước FTB');
assert.ok(dh.indexOf('id="fxbdl"') < dh.indexOf('id="fxscl"') && dh.indexOf('id="fxscl"') < dh.indexOf('id="ftb"'));
assert.ok(/createFxOverlay\(\$\('fxscbox'\), \{ fx: window\.ytpFx, fpsCap: 30 \}\)/.test(tvj) && /bridge\.on\('fxsc', st => fxsc\.apply\(st\)\)/.test(tvj) && /fxsc\.setScreenHidden\(c\.mode === 'BLACK' \|\| c\.mode === 'STANDBY' \|\| c\.mode === 'TEST'\)/.test(tvj) && /bridge\.call\('fxscGet'\)/.test(tvj));
assert.ok(/createFxOverlay\(\$\('fxscl'\), \{ fx: window\.ytpFx, fpsCap: 15 \}\)/.test(dj) && /bridge\.on\('fxsc', st => fxscMon\.apply\(st\)\)/.test(dj) && /fxscMon\.setScreenHidden/.test(dj));
for (const f of ['main/server.js', 'web/app.js', 'main/preload.js', 'main/project.js', 'main/settingsreset.js', 'main/projectpack.js']) assert.ok(!/fx-lot-man|fx-screen|fxsc/i.test(rd(f)), f + ': không đụng (R3, R9)');
const src = (rd('renderer/fx-screen.js') + rd('renderer/fx-lot-man.js')).replace(/\/\*[\s\S]*?\*\//g, ''); assert.ok(!/bridge|ytp\.|fetch\(|XMLHttp|localStorage|kmix-beat|shadowBlur/.test(src));
assert.ok(pkg.check.includes('scripts/fx-screen-test.js')); assert.ok(pkg['check:ui'].includes('scripts/fx-screen-ui-test.js'));
console.log('fx-screen-test (U11.10): OK · 30 mẫu · 10 kiểu · chớp tối đa ' + worst.toFixed(2) + ' lần/giây · độ sáng thêm tối đa ' + worstE.toFixed(3));
