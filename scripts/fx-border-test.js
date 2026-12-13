'use strict';
// U11.9 — «LED viền»: động cơ fx-border.js + lô 30 mẫu fx-lot-vien.js (logic thuần + canvas giả): spec ép an toàn, 30 mẫu hợp lệ/không trùng, đăng ký đúng (lớp phủ, tab «LED viền», không lẫn vào hộp nền động của clip
// và không lẫn vào tab LED Effect), mỗi mẫu chạy được, CHỈ VẼ VIỀN (giữa khung trống), CÓ CHUYỂN ĐỘNG, an toàn chớp (tổng độ sáng cả viền ≤ 3 lần/giây ở mọi mức Tốc độ), đủ nhẹ;
// lớp phủ viền tách riêng với lớp LED Effect; nối dây main + 2 trang + cửa sổ vẽ + bảng LED FX; sống chung với 7 lô hạt.
const fs = require('fs'), path = require('path'), assert = require('assert');
const rd = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
const FX = require('../renderer/fx-gen'); globalThis.ytpFx = FX;
const P = require('../renderer/fx-particles'), B = require('../renderer/fx-border'), LOTF = require('../renderer/fx-lot-vien');
const { createFxOv } = require('../main/fxov');
const panel = require('../renderer/ledfx-panel');
const before = FX.list().map(x => x.id).join(',');

// ---- động cơ: spec ép về an toàn (R4)
{ const d = B.normSpec(undefined); assert.equal(d.mode, 'chase'); assert.deepEqual(d.palette, ['#ffd27a']);
  const bad = B.normSpec({ mode: 'bậy', thick: 99, count: -5, len: 'abc', speed: 50, dir: 'x', glow: 9, rate: 99, depth: -1, opacity: 0, blend: 'x', palette: ['xyz', 5, '#ABCDEF', null, '#123456', '#111111', '#222222', '#333333', '#444444'] });
  assert.equal(bad.mode, 'chase'); assert.equal(bad.thick, 0.08); assert.equal(bad.count, 1); assert.equal(bad.len, 0.4); assert.equal(bad.speed, 1.2); assert.equal(bad.dir, 'cw'); assert.equal(bad.glow, 1);
  assert.equal(bad.rate, B.RATE_MAX, 'nhịp bị kẹp ở 2 lần/giây'); assert.equal(bad.depth, 0); assert.equal(bad.opacity, 0.2); assert.equal(bad.blend, 'add'); assert.equal(bad.palette.length, 6); assert.equal(bad.palette[0], '#abcdef');
  assert.equal(B.normSpec({ rate: '1.5', count: '7' }).rate, 1.5); assert.equal(B.normSpec({ count: 99 }).count, 48); assert.equal(B.RATE_MAX, 2);
  assert.deepEqual(B.MODES, ['chase', 'comet', 'split', 'breathe', 'corner', 'solid', 'flow', 'dash', 'twinkle', 'wave']);
  assert.equal(B.normSpec({ palette: [] }).palette.length, 1); }

// ---- dữ liệu lô
assert.equal(LOTF.register(FX, B), 30, 'đăng ký 30 mẫu');
const LOT = LOTF.LOT;
assert.equal(LOT.length, 30, 'đúng 30 mẫu');
assert.equal(new Set(LOT.map(d => d.id)).size, 30, 'id không trùng'); assert.equal(new Set(LOT.map(d => d.name)).size, 30, 'tên không trùng');
assert.equal(new Set(LOT.map(d => JSON.stringify(d.spec))).size, 30, 'không hai mẫu giống hệt nhau');
const GROUPS = panel.GROUPS.slice(1, -1);   // 7 nhóm thật (bỏ «Tất cả», «Của tôi»)
const used = new Set();
for (const d of LOT) {
  assert.ok(/^vn_[a-z0-9_]{1,36}$/.test(d.id), d.id + ': id hợp lệ ASCII (≤ 40, tiền tố vn_)');
  assert.ok(typeof d.name === 'string' && d.name.trim() === d.name && d.name.length >= 5 && d.name.length <= 40, d.id + ': tên 5–40 ký tự');
  assert.ok(/^#[0-9a-f]{6}$/.test(d.color), d.id + ': màu #rrggbb'); assert.ok(GROUPS.includes(d.group), d.id + ': nhóm ' + d.group + ' có chip trong bảng');
  const n = B.normSpec(d.spec); used.add(n.mode);
  assert.ok(B.MODES.includes(d.spec.mode), d.id + ': kiểu có thật');
  for (const k of Object.keys(d.spec)) assert.equal(JSON.stringify(n[k]), JSON.stringify(d.spec[k]), d.id + ': ' + k + ' đã trong khoảng an toàn (ép lại không đổi)');
  assert.ok(n.rate <= 2, d.id + ': nhịp ≤ 2 lần/giây'); assert.ok(n.thick >= 0.024 && n.thick <= 0.04, d.id + ': viền dày vừa phải (không che hình)');
  assert.ok(n.palette.length >= 1 && n.palette.length === d.spec.palette.length, d.id + ': bảng màu hợp lệ');
  if (['chase', 'comet', 'split', 'dash', 'flow', 'wave', 'solid'].includes(n.mode)) assert.ok(n.speed > 0, d.id + ': kiểu chạy phải có tốc độ');
  assert.ok(n.speed <= 0.45, d.id + ': không chạy quá nhanh (≤ 0,45 vòng/giây ở ×1)');
}
for (const m of B.MODES) assert.ok(used.has(m), 'có mẫu dùng kiểu ' + m);
for (const [re, k] of [[/^vn_dui_/, 5], [/^vn_choi_/, 3], [/^vn_chia_/, 3], [/^vn_tho_/, 4], [/^vn_goc_/, 3], [/^vn_sang_/, 3], [/^vn_chay_/, 3], [/^vn_vach_/, 2], [/^vn_day_/, 3], [/^vn_song_/, 1]]) assert.equal(LOT.filter(d => re.test(d.id)).length, k, 'số mẫu nhóm ' + re);
const names = LOT.map(d => d.name.toLowerCase()).join('|');
for (const w of ['đuổi đèn', 'thở', 'góc loé', 'viền vàng ấm', 'viền hồng', 'sao chổi', 'đèn dây', 'cầu vồng']) assert.ok(names.includes(w), 'có mẫu «' + w + '»');
assert.ok(new Set(LOT.map(d => d.color)).size >= 22, 'đủ đa dạng màu chủ đạo');
for (const g of GROUPS) assert.ok(LOT.some(d => d.group === g), 'nhóm ' + g + ' có mẫu viền');

// ---- đăng ký: tab «LED viền», lớp phủ, không lẫn
assert.equal(FX.list().map(x => x.id).join(','), before, 'hộp nền động của clip giữ nguyên'); assert.equal(FX.list().length, 8);
const ov = FX.overlayList(), bd = ov.filter(x => x.tab === 'LED viền');
assert.equal(bd.length, 30); assert.equal(ov.length, 3 + 30, '3 mẫu Cưới cũ + 30 mẫu viền');
for (const x of ov.filter(x => !x.tab)) assert.ok(!('tab' in x), 'mẫu thường không có khoá tab (giữ nguyên dạng cũ)');
for (const d of LOT) { const def = FX.get(d.id); assert.ok(def && def.overlay === true && def.lot === true && def.tab === 'LED viền', d.id + ': phủ được, thuộc lô, tab viền'); assert.equal(def.group, d.group); assert.equal(def.color, d.color); assert.equal(def.w, 480); assert.equal(def.h, 270); }
assert.equal(panel.inTab(ov, 'LED viền').length, 30, 'tab «LED viền» của bảng hiện 30 ô'); assert.equal(panel.inTab(ov, 'LED Effect').length, 3, 'tab LED Effect không lẫn mẫu viền');
for (const g of GROUPS) assert.equal(panel.inGroup(panel.inTab(ov, 'LED viền'), g).length, LOT.filter(d => d.group === g).length, 'chip ' + g);
assert.throws(() => LOTF.register(FX, B), /trùng id/, 'không đăng ký hai lần'); assert.throws(() => LOTF.register(null, B), /thiếu/); assert.throws(() => B.define(null, {}), /thiếu/);

// ---- canvas giả ghi lại từng nét tô
function fakeCanvas(w, h) {
  const rec = { rects: [], styles: 0, clears: 0 }; let fill = '';
  const ctx = new Proxy({}, {
    get: (_, k) => (k === 'fillRect' ? (x, y, ww, hh) => rec.rects.push([x, y, ww, hh, fill]) : k === 'clearRect' ? () => { rec.clears++; rec.rects.length = 0; } : typeof k === 'string' ? () => {} : undefined),
    set: (_, k, v) => { if (k === 'fillStyle') { fill = v; rec.styles++; } return true; }
  });
  return { width: w, height: h, getContext: () => ctx, rec };
}
const step = 1 / 30;
const sig = cv => cv.rec.rects.map(r => r.map(v => typeof v === 'number' ? v.toFixed(2) : v).join(',')).join(';');
function run(inst, cv, n, t0) { const out = []; let t = t0 || 0; for (let i = 0; i < n; i++) { t += step; inst.frame(t, step); out.push(sig(cv)); } return out; }
const W = 480, H = 270;
for (const d of LOT) {
  const spec = B.normSpec(d.spec), cv = fakeCanvas(W, H), inst = FX.get(d.id).make(cv, { color: d.color, speed: 1 }, { overlay: true, density: 1 });
  const fr = run(inst, cv, 60);
  assert.ok(cv.rec.rects.length > 10, d.id + ': vẽ viền (' + cv.rec.rects.length + ' nét)');
  assert.equal(cv.rec.clears, 60, d.id + ': xoá trong suốt mỗi khung (không tô nền)');
  { let diff = 0; for (let i = 1; i < fr.length; i++) if (fr[i] !== fr[i - 1]) diff++; assert.ok(diff >= 56, d.id + ': khung liền nhau KHÁC nhau (chuyển động), có ' + diff + '/59'); }
  // chỉ viền: mọi nét nằm sát mép, bề dày ≤ 2,6 × viền (lượt quầng), phần giữa khung trống
  const th = Math.round(Math.min(W, H) * spec.thick), maxT = Math.round(th * 2.6), cl = Math.ceil(2 * (W + H) / B.CELLS) + 1;
  for (const [x, y, w, h] of cv.rec.rects) {
    const top = y === 0 && h <= maxT, bottom = Math.abs(y + h - H) < 1 && h <= maxT, left = x === 0 && w <= maxT, right = Math.abs(x + w - W) < 1 && w <= maxT;
    assert.ok(top || bottom || left || right, d.id + ': nét (' + [x, y, w, h] + ') sát mép');
    assert.ok(Math.min(w, h) <= maxT && Math.max(w, h) <= Math.max(cl, maxT) + 1, d.id + ': nét gọn (' + w + '×' + h + ')');
    assert.ok(x >= -cl && y >= -cl && x + w <= W + cl && y + h <= H + cl, d.id + ': trong khung');
  }
  // đổi màu / đổi tốc độ / đổi cỡ / mật độ rác không lỗi; màu chọn khác mẫu thì đổi màu thật
  const c1 = fakeCanvas(W, H), i1 = FX.get(d.id).make(c1, { color: d.color, speed: 1 }, { overlay: true }); i1.frame(1, step); const s1 = c1.rec.rects.map(r => r[4]).join('|');
  i1.setOpts({ color: '#12ab34', speed: 2 }); i1.setDensity('rác'); i1.frame(1 + step, step); const s2 = c1.rec.rects.map(r => r[4]).join('|'); assert.notEqual(s1, s2, d.id + ': đổi màu có tác dụng');
  i1.setOpts({ color: d.color, speed: 1 }); i1.resize(960, 540); i1.frame(2, step); assert.ok(c1.rec.rects.length > 10, d.id + ': đổi cỡ vẫn vẽ');
  i1.setOpts(null); i1.setOpts({ color: 'rác', speed: 'x' }); i1.frame(3, step);
  // nhẹ máy
  const c2 = fakeCanvas(W, H), i2 = FX.get(d.id).make(c2, {}, { overlay: true }); run(i2, c2, 10);
  const t0 = process.hrtime.bigint(); run(i2, c2, 120, 5); const ms = Number(process.hrtime.bigint() - t0) / 1e6 / 120;
  assert.ok(ms < 8, d.id + ': ' + ms.toFixed(2) + ' ms/khung');
}

// ---- an toàn chớp: trung bình độ sáng TOÀN viền (cả vòng) chỉ lên-xuống ≤ 3 lần/giây ở mọi mức Tốc độ 0,2..3 (cellValue thuần; rclock giống make)
function globalFlashesPerSec(spec, speedSlider, secs) {
  const cells = 1000, W2 = 480, H2 = 270, fps = 60; let clock = 0, rclock = 0, prev = null, ups = 0; const means = [];
  for (let f = 0; f < secs * fps; f++) {
    const dt = 1 / fps; clock += dt * speedSlider; rclock += dt * Math.min(speedSlider, B.RATE_MAX / spec.rate);
    let sum = 0; for (let i = 0; i < cells; i++) sum += B.cellValue(spec, (i + 0.5) / cells, clock, W2, H2, rclock).a;
    means.push(sum / cells);
  }
  const mx = Math.max(...means), mn = Math.min(...means), mid = (mx + mn) / 2, amp = mx - mn;
  if (amp < 0.1) return { rate: 0, amp };   // độ sáng cả viền gần như không đổi: không có chớp toàn viền
  for (const m of means) { if (prev !== null && prev < mid && m >= mid) ups++; prev = m; }
  return { rate: ups / secs, amp };
}
let worst = 0;
for (const d of LOT) {
  const spec = B.normSpec(d.spec);
  for (const sl of [0.2, 1, 3]) { const r = globalFlashesPerSec(spec, sl, 12); worst = Math.max(worst, r.rate); assert.ok(r.rate <= 3, d.id + ' @×' + sl + ': chớp toàn viền ' + r.rate.toFixed(2) + ' lần/giây (> 3)'); }
}
// mẫu thở/loé có biên độ lớn phải THẬT SỰ chớp chậm (đo được > 0) — chứng minh phép đo không "mù"
assert.ok(globalFlashesPerSec(B.normSpec({ mode: 'breathe', rate: 2, depth: 1 }), 1, 10).rate >= 1.8, 'phép đo bắt được nhịp thở 2 Hz');
assert.ok(globalFlashesPerSec(B.normSpec({ mode: 'breathe', rate: 2, depth: 1 }), 3, 10).rate <= 2.1, 'Tốc độ ×3 không làm nhịp thở vượt 2 lần/giây');
// từng bóng đèn dây: mỗi bóng ≤ 2,8 lần/giây ở mọi mức Tốc độ
{ const spec = B.normSpec({ mode: 'twinkle', count: 30, len: 0.5, rate: 2, depth: 1 }), cell = Math.floor(0.5 * 30 + 0.2) / 30 + 0.5 / 30 / 2; let worstBulb = 0;
  for (const sl of [1, 3]) { let rclock = 0, prev = null, ups = 0; const secs = 12; for (let f = 0; f < secs * 60; f++) { rclock += (1 / 60) * Math.min(sl, B.RATE_MAX / spec.rate); const a = B.cellValue(spec, 15 / 30 + 0.2 / 30, 0, 480, 270, rclock).a; if (prev !== null && prev < 0.5 && a >= 0.5) ups++; prev = a; } worstBulb = Math.max(worstBulb, ups / secs); }
  void cell; assert.ok(worstBulb <= 3, 'mỗi bóng đèn dây ≤ 3 lần/giây (đo ' + worstBulb.toFixed(2) + ')'); }

// ---- kiểu mẫu đúng ý
{ const at = (mode, extra, u, t) => B.cellValue(B.normSpec(Object.assign({ mode }, extra)), u, t, 480, 270);
  // chase: đoạn sáng DỊCH CHUYỂN theo thời gian; ccw đảo chiều
  const lit = (spec, t) => { const a = []; for (let i = 0; i < 100; i++) if (B.cellValue(spec, (i + 0.5) / 100, t, 480, 270).a > 0.5) a.push(i); return a; };
  const cs = B.normSpec({ mode: 'chase', count: 1, len: 0.2, speed: 0.1 }), l0 = lit(cs, 0), l1 = lit(cs, 1);
  assert.ok(l0.length >= 10 && l0.length <= 20 && l1.length === l0.length, 'đoạn sáng dài ~ len'); assert.ok(l1[0] > l0[0] && l1[0] - l0[0] <= 11, 'chạy tới (cw): 0,1 vòng/giây');
  const cc = B.normSpec({ mode: 'chase', count: 1, len: 0.2, speed: 0.1, dir: 'ccw' }); const m1 = lit(cc, 1); assert.ok(m1[0] < lit(cc, 0)[0] || m1[0] > 80, 'ccw chạy ngược');
  // comet: đầu sáng nhất, đuôi mờ dần
  const cm = B.normSpec({ mode: 'comet', count: 1, len: 0.5, speed: 0.1 }), head = (0.1 * 1) % 1, ahead = B.cellValue(cm, head - 0.001, 1, 480, 270).a, tail = B.cellValue(cm, head - 0.25, 1, 480, 270).a, far = B.cellValue(cm, head + 0.2, 1, 480, 270).a;
  assert.ok(ahead > 0.9 && tail < ahead && tail > 0 && far === 0, 'sao chổi: đầu sáng, đuôi mờ, phía trước tối');
  // split: đối xứng hai bên mép trên giữa
  const sp = B.normSpec({ mode: 'split', count: 2, len: 0.5, speed: 0.2 }); for (const u of [0.1, 0.3, 0.45]) assert.ok(Math.abs(B.cellValue(sp, u, 1.3, 480, 270).a - B.cellValue(sp, 1 - u, 1.3, 480, 270).a) < 1e-9, 'chia hai: đối xứng u=' + u);
  // corner: bốn góc sáng hơn giữa cạnh; breathe: đồng đều theo u
  const cn = B.normSpec({ mode: 'corner', rate: 0.5, depth: 0, len: 1 }), P2 = 2 * (480 + 270); assert.ok(B.cellValue(cn, 0.001, 0, 480, 270).a > 0.9 && B.cellValue(cn, 480 / P2 + 0.001, 0, 480, 270).a > 0.9 && B.cellValue(cn, 0.5 * 480 / P2, 0, 480, 270).a < 0.2, 'loé ở bốn góc');
  const br = B.normSpec({ mode: 'breathe', rate: 1, depth: 1 }); assert.ok(Math.abs(B.cellValue(br, 0.2, 0.25, 480, 270).a - B.cellValue(br, 0.8, 0.25, 480, 270).a) < 1e-9, 'thở: đồng đều'); assert.ok(B.cellValue(br, 0.2, 0.25, 480, 270, 0.25).a > 0.99 && B.cellValue(br, 0.2, 0, 480, 270, 0.75).a < 0.01, 'thở: sáng-tối đủ sâu');
  // dash cứng, twinkle có ô tắt giữa các bóng, flow luôn sáng đủ
  const dh = B.normSpec({ mode: 'dash', count: 10, len: 0.5, speed: 0.1 }); const vs = new Set(); for (let i = 0; i < 100; i++) vs.add(B.cellValue(dh, (i + 0.5) / 100, 0, 480, 270).a); assert.deepEqual([...vs].sort(), ['0', '1']);
  const tw = B.normSpec({ mode: 'twinkle', count: 10, len: 0.3 }); assert.equal(B.cellValue(tw, 0.095, 0, 480, 270).a, 0, 'giữa hai bóng là khoảng tối');
  assert.equal(B.cellValue(B.normSpec({ mode: 'flow', count: 1 }), 0.4, 3, 480, 270).a, 1); }

// ---- lớp phủ viền tách riêng với lớp LED Effect (main/fxov.js dùng chung logic)
{ const st = { m: 'FULL' }, outA = [], outB = [], isB = id => { const d = FX.get(id); return !!d && d.tab === 'LED viền'; };
  const A = createFxOv({ fxDef: id => FX.get(id), mode: () => st.m, send: s => outA.push(s) }), Bd = createFxOv({ fxDef: id => FX.get(id), mode: () => st.m, send: s => outB.push(s) });
  const onA = (id, o) => (isB(id) ? { ok: false, why: 'fx' } : A.on(id, o)), onB = (id, o) => (isB(id) ? Bd.on(id, o) : { ok: false, why: 'fx' });
  assert.ok(onA('petals', { density: 1.5 }).ok); assert.equal(onA(LOT[0].id).why, 'fx', 'lớp LED Effect không nhận mẫu viền'); assert.equal(onB('petals').why, 'fx', 'lớp viền không nhận mẫu thường');
  for (const d of LOT) { const r = onB(d.id, { speed: 2 }); assert.ok(r.ok && r.state.fx === d.id && r.state.color === d.color && r.state.speed === 2, d.id + ': bật được, màu mặc định của mẫu'); }
  assert.equal(A.get().fx, 'petals', 'bật viền KHÔNG tắt LED Effect'); assert.ok(Bd.get().on);
  Bd.off(); assert.ok(!Bd.get().on && A.get().on, 'tắt viền không tắt LED Effect');
  onB(LOT[3].id); st.m = 'KARAOKE'; assert.equal(onB(LOT[0].id).why, 'nomode'); Bd.onMode('KARAOKE'); A.onMode('KARAOKE'); assert.ok(!Bd.get().on && !A.get().on, 'sang KARAOKE: cả hai lớp tự tắt (R15)'); }

// ---- sống chung với 7 lô hạt
{ const C = require('../renderer/fx-lot-cuoi'), L = require('../renderer/fx-lot-letet'), K = require('../renderer/fx-lot-sankhau'), A = require('../renderer/fx-lot-anhsang'), N = require('../renderer/fx-lot-thiennhien'), V = require('../renderer/fx-lot-vuinhon'), T = require('../renderer/fx-lot-congnghe');
  for (const x of [C, L, K, A, N]) assert.equal(x.register(FX, P), 30); assert.equal(V.register(FX, P), 28); assert.equal(T.register(FX, P), 23);
  const o2 = FX.overlayList(); assert.equal(o2.filter(x => x.tab === 'LED viền').length, 30); assert.equal(o2.filter(x => !x.tab).length, 3 + 30 * 5 + 28 + 23, 'mẫu LED Effect không đổi');
  const all = o2.map(x => x.id); assert.equal(new Set(all).size, all.length, 'không id nào trùng giữa các lô'); assert.equal(FX.list().length, 8); }

// ---- nối dây
const main = rd('main/main.js'), tvh = rd('renderer/tv.html'), dh = rd('renderer/dashboard.html'), tvj = rd('renderer/tv.js'), dj = rd('renderer/dashboard.js'), pj = rd('renderer/ledfx-panel.js'), pkg = JSON.parse(rd('package.json')).scripts;
assert.ok(main.includes("require('../renderer/fx-lot-vien').register(FXGEN, require('../renderer/fx-border'));"), 'main đăng ký lô viền vào FXGEN');
for (const m of ["fxbdGet: () => fxBd().get()", "fxbdOn: (id, o) => (isBorderFx(id) ? fxBd().on(id, o) : { ok: false, why: 'fx' })", "fxbdSet: o => fxBd().set(o)", "fxbdOff: () => fxBd().off()", "fxovOn: (id, o) => (isBorderFx(id) || isScreenFx(id) ? { ok: false, why: 'fx' } : fxOv().on(id, o))"]) assert.ok(main.includes(m), 'main: ' + m);
assert.ok(/send: st => broadcast\('fxbd', st\)/.test(main) && /if \(_fxBd\) _fxBd\.onMode\(settings\.uiMode\)/.test(main), 'broadcast fxbd + sang KARAOKE tự tắt');
for (const [n, h] of [['tv.html', tvh], ['dashboard.html', dh]]) {
  assert.ok(h.indexOf('fx-lot-congnghe.js') < h.indexOf('fx-border.js') && h.indexOf('fx-border.js') < h.indexOf('fx-lot-vien.js') && h.indexOf('fx-lot-vien.js') < h.indexOf('fxov.js'), n + ': fx-border.js rồi fx-lot-vien.js, sau các lô hạt, trước fxov.js');
  assert.equal((h.match(/fx-border\.js/g) || []).length, 1); assert.equal((h.match(/fx-lot-vien\.js/g) || []).length, 1);
}
assert.ok(tvh.indexOf('id="fxovbox"') < tvh.indexOf('id="fxbdbox"') && tvh.indexOf('id="fxbdbox"') < tvh.indexOf('id="ftb"'), 'TV: lớp viền sau LED Effect, trước FTB');
assert.ok(/#fxbdbox\{[^}]*z-index:3/.test(tvh), 'TV: viền cùng tầng 3 (dưới FTB/Stinger/hiệu ứng cổ vũ)');
assert.ok(dh.indexOf('id="fxovl"') < dh.indexOf('id="fxbdl"') && dh.indexOf('id="fxbdl"') < dh.indexOf('id="ftb"'), 'Program: viền sau LED Effect, trước FTB');
assert.ok(/createFxOverlay\(\$\('fxbdbox'\), \{ fx: window\.ytpFx, fpsCap: 30 \}\)/.test(tvj) && /bridge\.on\('fxbd', st => fxbd\.apply\(st\)\)/.test(tvj) && /fxbd\.setScreenHidden\(c\.mode === 'BLACK' \|\| c\.mode === 'STANDBY' \|\| c\.mode === 'TEST'\)/.test(tvj) && /bridge\.call\('fxbdGet'\)/.test(tvj), 'TV vẽ viền theo gói, che khi Blackout/Màn chờ/Test');
assert.ok(/createFxOverlay\(\$\('fxbdl'\), \{ fx: window\.ytpFx, fpsCap: 15 \}\)/.test(dj) && /bridge\.on\('fxbd', st => fxbdMon\.apply\(st\)\)/.test(dj) && /fxbdMon\.setScreenHidden/.test(dj), 'khung Program 15 khung/giây');
assert.equal(panel.LAYERS['LED viền'].pre, 'fxbd'); assert.equal(panel.LAYERS['LED Effect'].pre, 'fxov');
assert.ok(pj.includes("layerOf(f.tab).pre + 'On'") && pj.includes("layerOf(tab).pre + 'Off'") && pj.includes("bridge.on(LAYERS[t].pre, showL(LAYERS[t].pre))"), 'bảng: mỗi tab đi lớp của nó (fxov/fxbd/fxsc)');
for (const f of ['main/server.js', 'web/app.js', 'main/preload.js', 'main/project.js', 'main/settingsreset.js', 'main/projectpack.js']) assert.ok(!/fx-lot-vien|fx-border|fxbd/i.test(rd(f)), f + ': không đụng (điện thoại không có đường vào, không lưu dự án — R3, R9)');
const src = rd('renderer/fx-border.js') + rd('renderer/fx-lot-vien.js'); assert.ok(!/bridge|ytp\.|fetch\(|XMLHttp|localStorage|kmix-beat|shadowBlur/.test(src.replace(/\/\*[\s\S]*?\*\//g, '')), 'động cơ + lô mẫu là dữ liệu/vẽ thuần, không shadowBlur, không nghe nhịp');
assert.ok(pkg.check.includes('scripts/fx-border-test.js'), 'fx-border-test trong check'); assert.ok(pkg['check:ui'].includes('scripts/fx-border-ui-test.js'), 'fx-border-ui-test trong check:ui');
console.log('fx-border-test (U11.9): OK · 30 mẫu · ' + used.size + ' kiểu · chớp toàn viền tối đa ' + worst.toFixed(2) + ' lần/giây');
