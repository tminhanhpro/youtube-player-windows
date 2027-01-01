'use strict';
// U11.6 — lô LED Effect «Sân khấu» (30 mẫu hạt, logic thuần + canvas giả): đủ 30 mẫu hợp lệ, không trùng, đăng ký đúng (lớp phủ, nhóm Sân khấu, không lẫn vào hộp nền động của clip),
// 7 trường mới của động cơ (stretch/zoom/pulse/rate/axis/swing/row) được ép khoảng an toàn và có tác dụng thật, mỗi mẫu chạy 1 giây ở mọi mật độ không lỗi,
// CÓ CHUYỂN ĐỘNG (vị trí/góc/kích thước vẽ đổi giữa các khung), đủ nhẹ; nối dây main + 2 trang; mẫu qua được lớp phủ main/fxov.js; sống chung với lô Cưới + Lễ Tết.
const fs = require('fs'), path = require('path'), assert = require('assert');
const rd = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
const FX = require('../renderer/fx-gen'); globalThis.ytpFx = FX;
const P = require('../renderer/fx-particles'), LOTF = require('../renderer/fx-lot-sankhau');
const { createFxOv } = require('../main/fxov');
const before = FX.list().map(x => x.id).join(',');
assert.equal(LOTF.register(FX, P), 30, 'đăng ký 30 mẫu');
const LOT = LOTF.LOT;

// ---- trường mới của động cơ: ép khoảng, mặc định = như cũ
{ const d = P.normSpec({});
  assert.deepEqual([d.stretch, d.zoom, d.pulse, d.axis, d.swing, d.row], [1, 1, 0, 'both', 0, 'none'], 'thiếu trường = như cũ (mẫu lô Cưới/Lễ Tết không đổi)');
  const w = P.normSpec({ stretch: 99, zoom: 0, pulse: 2, rate: 'x', axis: 'z', swing: 9, row: 'trái' });
  assert.deepEqual([w.stretch, w.zoom, w.pulse, w.rate, w.axis, w.swing, w.row], [12, 1, 1, 1.5, 'both', 1.5, 'none'], 'giá trị lạ ép về an toàn');
  const m = P.normSpec({ stretch: -5, zoom: 99, pulse: -1, rate: 0, swing: -3, row: 'bottom', axis: 'y' });
  assert.deepEqual([m.stretch, m.zoom, m.pulse, m.rate, m.swing, m.row, m.axis], [0.2, 6, 0, 0.2, 0, 'bottom', 'y']); }

// ---- dữ liệu
assert.equal(LOT.length, 30, 'đúng 30 mẫu'); assert.equal(LOTF.GROUP, 'Sân khấu');
assert.equal(new Set(LOT.map(d => d.id)).size, 30, 'id không trùng'); assert.equal(new Set(LOT.map(d => d.name)).size, 30, 'tên không trùng');
assert.equal(new Set(LOT.map(d => JSON.stringify(d.spec))).size, 30, 'không hai mẫu giống hệt nhau');
const used = new Set();
for (const d of LOT) {
  assert.ok(/^sk_[a-z0-9_]{1,36}$/.test(d.id), d.id + ': id hợp lệ (≤ 40, tiền tố sk_)');
  assert.ok(typeof d.name === 'string' && d.name.trim() === d.name && d.name.length >= 5 && d.name.length <= 40, d.id + ': tên 5–40 ký tự');
  assert.ok(/^#[0-9a-f]{6}$/.test(d.color), d.id + ': màu #rrggbb');
  const n = P.normSpec(d.spec);
  assert.ok(P.SPRITES.includes(d.spec.sprite), d.id + ': sprite có thật'); used.add(d.spec.sprite);
  // spec đã nằm trong khoảng an toàn: ép lại không đổi gì (không có giá trị bị cắt âm thầm)
  for (const k of Object.keys(d.spec)) assert.equal(JSON.stringify(n[k]), JSON.stringify(d.spec[k]), d.id + ': ' + k + ' đã trong khoảng an toàn (ép lại không đổi)');
  assert.ok(n.palette.length >= 2 && n.palette.length === (d.spec.palette || []).length, d.id + ': bảng màu hợp lệ, ≥ 2 sắc');
  assert.ok(n.count >= 10 && n.count <= 160, d.id + ': số hạt 10–160 (nhân mật độ 2 vẫn ≤ 300)');
  assert.ok(n.count * 2 <= P.MAX_PARTICLES, d.id + ': mật độ 2 không chạm trần');
  // phải có chuyển động nội tại: trôi, hoặc quét/xoay/co giãn/lắc/nhấp nháy
  assert.ok(n.dir !== 'none' || n.swing > 0 || n.spin > 0 || n.pulse > 0 || n.wobble > 0 || n.twinkle > 0, d.id + ': có chuyển động nội tại');
  assert.ok(n.dir === 'none' || n.speed[1] > 0, d.id + ': có tốc độ');
  assert.equal(P.normSpec(JSON.parse(JSON.stringify(n))).sprite, n.sprite);
}
for (const need of ['beam', 'laser', 'disco', 'spot', 'bar', 'ripple', 'ray', 'halo']) assert.ok(used.has(need), 'có mẫu dùng ' + need);
assert.ok(used.size >= 10, 'dùng ≥ 10 kiểu sprite khác nhau (' + used.size + ')');
const hue = d => d.color; assert.ok(new Set(LOT.map(hue)).size >= 20, 'đủ đa dạng màu chủ đạo');
// phủ đủ các ý của plan: tia sáng, laser, đèn disco, moving head, tia tâm, equalizer, vòng nhịp, gợn sóng
const names = LOT.map(d => d.name.toLowerCase()).join('|');
for (const w of ['tia sáng', 'laser', 'disco', 'moving head', 'tia tâm', 'equalizer', 'vòng nhịp', 'gợn sóng']) assert.ok(names.includes(w), 'có mẫu «' + w + '»');
// kiểu bố cục đúng ý: tia/đèn rọi treo mép trên + quét; equalizer đứng ở đáy, chỉ co chiều cao; laser tâm xoay
for (const d of LOT) {
  const n = P.normSpec(d.spec);
  if (/^sk_tia_[a-z]/.test(d.id) || /^sk_mh_/.test(d.id)) { assert.equal(n.row, 'top', d.id + ': treo mép trên'); assert.ok(n.swing > 0.3, d.id + ': quét qua lại'); assert.equal(n.rot, undefined); }
  if (/^sk_eq_/.test(d.id)) { assert.equal(n.row, 'bottom', d.id + ': ở đáy'); assert.equal(n.axis, 'y', d.id + ': chỉ co chiều cao'); assert.ok(n.pulse >= 0.5 && n.stretch >= 6, d.id + ': thanh cao, co mạnh'); }
  if (/^sk_tiatam_/.test(d.id)) { assert.equal(n.row, 'center', d.id + ': dồn về tâm'); assert.ok(n.zoom >= 3, d.id + ': phủ rộng'); assert.ok(n.opacity[1] <= 0.2, d.id + ': mờ vừa (cộng sáng nhiều tầng không cháy trắng)'); }
}
assert.equal(LOT.filter(d => /^sk_eq_/.test(d.id)).length, 4); assert.equal(LOT.filter(d => /^sk_laser_/.test(d.id)).length, 5); assert.equal(LOT.filter(d => /^sk_tia_[a-z]/.test(d.id) && !/tiatam/.test(d.id)).length, 5);

// ---- đăng ký
assert.equal(FX.list().map(x => x.id).join(','), before, 'hộp nền động của clip (list) giữ nguyên 8 nền cũ — mẫu của lô chưa lẫn vào (U11.12 nối)');
assert.equal(FX.list().length, 8);
const ov = FX.overlayList(); assert.equal(ov.length, 8 - 5 + 30, '3 mẫu Cưới cũ + 30 mẫu Sân khấu phủ được');
for (const d of LOT) { const def = FX.get(d.id); assert.ok(def && def.overlay === true && def.lot === true, d.id + ': phủ được, thuộc lô'); assert.equal(def.group, 'Sân khấu'); assert.equal(def.color, d.color); assert.ok(ov.some(x => x.id === d.id && x.group === 'Sân khấu' && x.color === d.color)); }
assert.equal(ov.filter(x => x.group === 'Sân khấu').length, 30, 'chip «Sân khấu»: đúng 30 mẫu của lô');
assert.throws(() => LOTF.register(FX, P), /trùng id/, 'không đăng ký hai lần');
assert.throws(() => LOTF.register(null, P), /thiếu/);

// ---- canvas giả có ghi vị trí vẽ + kích thước vẽ
function fakeCanvas(w, h) {
  const grad = { addColorStop() {} }, doc = { createElement: () => fakeCanvas(64, 64) }, tf = [], c = { draws: 0 }, dr = [];
  const ctx = new Proxy({}, { get: (_, k) => (k === 'createLinearGradient' || k === 'createRadialGradient' ? () => grad : k === 'setTransform' ? (...a) => { tf.push(a); } : k === 'drawImage' ? (...a) => { c.draws++; dr.push(a); } : typeof k === 'string' ? () => {} : undefined), set: () => true });
  return { width: w, height: h, getContext: () => ctx, ownerDocument: doc, tf, dr, c };
}
const step = 1 / 30, f3 = v => Number(v).toFixed(3);
function frames(inst, cv, n, t0) { const outs = []; let t = t0 || 0; for (let i = 0; i < n; i++) { t += step; cv.tf.length = 0; cv.dr.length = 0; inst.frame(t, step); outs.push(cv.tf.map((a, j) => a.slice(0, 6).map(f3).join(',') + '|' + (cv.dr[j] || []).slice(1, 5).map(f3).join(',')).join(';')); } return outs; }
for (const d of LOT) {
  for (const dens of [0.25, 1, 2]) {
    const cv = fakeCanvas(960, 540), inst = FX.get(d.id).make(cv, { color: d.color, speed: 1 }, { overlay: true, density: dens });
    const fr = frames(inst, cv, 30);   // 1 giây
    assert.ok(cv.c.draws > 0, d.id + ' ×' + dens + ': vẽ hạt');
    const sigs = new Set(fr); assert.ok(sigs.size >= 25, d.id + ' ×' + dens + ': các khung KHÁC nhau (chuyển động), có ' + sigs.size + '/30');
    const ps = inst.particles(); assert.ok(ps.every(p => Number.isFinite(p.x) && Number.isFinite(p.y)), d.id + ': vị trí hữu hạn');
    assert.equal(ps.length, Math.max(1, Math.min(P.normSpec(d.spec).count * 2, Math.round(P.normSpec(d.spec).count * dens))));
    const n = P.normSpec(d.spec);
    if (n.row === 'top' || n.row === 'bottom') { const ys = new Set(ps.map(p => p.y.toFixed(3))); assert.equal(ys.size, 1, d.id + ': hàng thẳng'); assert.equal(Number(ys.values().next().value), n.row === 'top' ? 0.02 : 0.985); if (ps.length >= 8) { const xs = ps.map(p => p.x); assert.ok(Math.max(...xs) - Math.min(...xs) > 0.5, d.id + ' ×' + dens + ': ' + ps.length + ' hạt vẫn rải đều cả hàng (không dồn một bên)'); } }
    if (n.row === 'center') assert.ok(ps.every(p => p.x === 0.5 && p.y === 0.5), d.id + ': dồn về tâm');
  }
  // chạy lâu: hạt không trôi mất, không NaN
  const cv = fakeCanvas(960, 540), inst = FX.get(d.id).make(cv, {}, { overlay: true }); frames(inst, cv, 300);
  assert.ok(inst.particles().every(p => p.x > -0.5 && p.x < 1.5 && p.y > -0.5 && p.y < 1.5), d.id + ': sau 10 giây hạt vẫn trong/gần khung');
  // đổi màu tại chỗ (tô theo màu chọn) không lỗi; mật độ hỏng -> an toàn
  inst.setOpts({ color: '#12ab34' }); inst.setDensity('rác'); frames(inst, cv, 3, 100);
  // nhẹ: 120 khung ≤ 8 ms/khung ở mật độ 2 trên canvas giả
  const c2 = fakeCanvas(960, 540), i2 = FX.get(d.id).make(c2, {}, { overlay: true, density: 2 }); frames(i2, c2, 10);
  const t0 = process.hrtime.bigint(); frames(i2, c2, 120, 5); const ms = Number(process.hrtime.bigint() - t0) / 1e6 / 120;
  assert.ok(ms < 8, d.id + ': ' + ms.toFixed(2) + ' ms/khung');
}

// ---- các trường mới có tác dụng thật (không chỉ nằm trong dữ liệu)
{ const run = (spec, n) => { const cv = fakeCanvas(960, 540), inst = P.make(spec)(cv, {}, { overlay: true }); let last = null; for (let i = 0; i < n; i++) { cv.dr.length = 0; cv.tf.length = 0; inst.frame((i + 1) / 30, 1 / 30); last = { dr: cv.dr.slice(), tf: cv.tf.slice() }; } return last; };
  const base = { sprite: 'bar', count: 10, size: [0.02, 0.02], dir: 'none', wobble: 0, spin: 0 };
  const a = run({ ...base }, 5), s = run({ ...base, stretch: 6 }, 5);
  assert.ok(Math.abs(s.dr[0][4] / s.dr[0][3] - 6) < 1e-6 && Math.abs(a.dr[0][4] / a.dr[0][3] - 1) < 1e-6, 'stretch kéo dài chiều cao');
  const z = run({ ...base, zoom: 3 }, 5); assert.ok(Math.abs(z.dr[0][3] / a.dr[0][3] - 3) < 1e-6 && Math.abs(z.dr[0][4] / a.dr[0][4] - 3) < 1e-6, 'zoom nhân đều hai chiều');
  const hs = new Set(), ws = new Set(); { const cv = fakeCanvas(960, 540), inst = P.make({ ...base, pulse: 0.8, axis: 'y', rate: 2 })(cv, {}, { overlay: true }); for (let i = 0; i < 60; i++) { cv.dr.length = 0; inst.frame((i + 1) / 30, 1 / 30); hs.add(cv.dr[0][4].toFixed(2)); ws.add(cv.dr[0][3].toFixed(2)); } }
  assert.ok(hs.size > 20, 'pulse y: chiều cao đổi theo nhịp'); assert.equal(ws.size, 1, 'axis y: bề ngang giữ nguyên');
  const hb = new Set(), wb = new Set(); { const cv = fakeCanvas(960, 540), inst = P.make({ ...base, pulse: 0.8, rate: 2 })(cv, {}, { overlay: true }); for (let i = 0; i < 60; i++) { cv.dr.length = 0; inst.frame((i + 1) / 30, 1 / 30); hb.add(cv.dr[0][4].toFixed(2)); wb.add(cv.dr[0][3].toFixed(2)); } }
  assert.ok(hb.size > 20 && wb.size > 20, 'axis both: đổi cả hai chiều');
  { const cv = fakeCanvas(960, 540), inst = P.make({ ...base, pulse: 1, axis: 'y', rate: 2 })(cv, {}, { overlay: true }); let mn = 9e9, mx = 0; for (let i = 0; i < 400; i++) { cv.dr.length = 0; inst.frame((i + 1) / 30, 1 / 30); const h = cv.dr[0][4]; mn = Math.min(mn, h); mx = Math.max(mx, h); } assert.ok(mn >= 0 && mx > 5 * Math.max(mn, 0.5), 'pulse 1: co từ gần 0 tới cao nhất'); }
  const angs = new Set(); { const cv = fakeCanvas(960, 540), inst = P.make({ ...base, sprite: 'beam', row: 'top', swing: 0.8, rate: 1 })(cv, {}, { overlay: true }); for (let i = 0; i < 60; i++) { cv.tf.length = 0; inst.frame((i + 1) / 30, 1 / 30); angs.add(Math.atan2(cv.tf[0][1], cv.tf[0][0]).toFixed(2)); } assert.ok(angs.size > 20, 'swing: góc quét đổi'); assert.ok(Math.max(...[...angs].map(Number)) <= 0.8 + 1e-6 && Math.min(...[...angs].map(Number)) >= -0.8 - 1e-6, 'góc quét không vượt biên độ'); }
  { const cv = fakeCanvas(960, 540), inst = P.make({ ...base, row: 'bottom', pulse: 0.5, axis: 'y' })(cv, {}, { overlay: true }); inst.frame(1 / 30, 1 / 30); assert.ok(cv.dr.every(a => Math.abs(a[2] + a[4]) < 1e-9), 'row bottom: sprite neo ở đáy (nằm phía trên điểm đặt)'); }
  { const cv = fakeCanvas(960, 540), inst = P.make({ ...base, row: 'top' })(cv, {}, { overlay: true }); inst.frame(1 / 30, 1 / 30); assert.ok(cv.dr.every(a => Math.abs(a[2] + a[4] / 2) < 1e-9), 'row top: sprite vẽ quanh tâm (xoay quanh gốc tia)'); }
  // mẫu cũ không đổi hành vi: thiếu trường mới -> kích thước vuông, hạt rải ngẫu nhiên
  { const cv = fakeCanvas(960, 540), inst = P.make({ sprite: 'heart', count: 30 })(cv, {}, { overlay: true }); inst.frame(1 / 30, 1 / 30); assert.ok(cv.dr.every(a => a[3] === a[4] && a[1] === -a[3] / 2 && a[2] === -a[4] / 2), 'mẫu cũ vẫn vuông, vẽ quanh tâm'); assert.ok(new Set(inst.particles().map(p => p.y.toFixed(3))).size > 20, 'mẫu cũ rải ngẫu nhiên'); } }

// ---- qua lớp phủ của main (id hợp lệ, KARAOKE vẫn tự tắt)
{ const st = { m: 'FULL' }, out = [], o = createFxOv({ fxDef: id => FX.get(id), mode: () => st.m, send: s => out.push(s) });
  for (const d of LOT) { const r = o.on(d.id, { density: 1.5 }); assert.ok(r.ok && r.state.fx === d.id && r.state.color === d.color, d.id + ': bật được, màu mặc định của mẫu'); }
  st.m = 'KARAOKE'; assert.equal(o.on(LOT[0].id).why, 'nomode'); }

// ---- sống chung với lô «Cưới» + «Lễ Tết»: id không đụng nhau, chip nhóm đếm đúng
{ const C = require('../renderer/fx-lot-cuoi'), L = require('../renderer/fx-lot-letet'); assert.equal(C.register(FX, P), 30); assert.equal(L.register(FX, P), 30);
  const ov2 = FX.overlayList(); assert.equal(ov2.filter(x => x.group === 'Cưới').length, 33); assert.equal(ov2.filter(x => x.group === 'Lễ Tết').length, 30); assert.equal(ov2.filter(x => x.group === 'Sân khấu').length, 30);
  const all = ov2.map(x => x.id); assert.equal(new Set(all).size, all.length, 'không id nào trùng giữa các lô'); assert.equal(FX.list().length, 8, 'hộp nền động của clip vẫn 8'); }

// ---- nối dây
const main = rd('main/main.js'), tvh = rd('renderer/tv.html'), dh = rd('renderer/dashboard.html'), pkg = JSON.parse(rd('package.json')).scripts;
assert.ok(/for \(const lot of \[[^\]]*'fx-lot-sankhau'[^\]]*\]\) require\('\.\.\/renderer\/' \+ lot\)\.register\(FXGEN, require\('\.\.\/renderer\/fx-particles'\)\);/.test(main), 'main đăng ký lô vào FXGEN cùng các lô khác (kiểm id khi phủ)');
for (const [n, h] of [['tv.html', tvh], ['dashboard.html', dh]]) {
  assert.ok(h.indexOf('fx-lot-letet.js') < h.indexOf('fx-lot-sankhau.js') && h.indexOf('fx-lot-sankhau.js') < h.indexOf('fxov.js'), n + ': fx-lot-sankhau.js sau các lô trước, trước fxov.js');
  assert.ok(h.indexOf('fx-particles.js') < h.indexOf('fx-lot-sankhau.js'), n + ': sau fx-particles.js');
  assert.equal((h.match(/fx-lot-sankhau\.js/g) || []).length, 1);
}
for (const f of ['main/server.js', 'web/app.js', 'main/preload.js', 'main/project.js', 'main/settingsreset.js', 'main/projectpack.js']) assert.ok(!/fx-lot|fxLot/i.test(rd(f)), f + ': không đụng (điện thoại không có đường vào, không lưu dự án — R3, R9)');
const lotSrc = rd('renderer/fx-lot-sankhau.js'); assert.ok(!/bridge|ytp\.|fetch\(|XMLHttp|localStorage|kmix-beat/.test(lotSrc.replace(/\/\*[\s\S]*?\*\//, '')), 'lô mẫu là dữ liệu thuần (không nghe nhịp/không gọi ngoài)');
assert.ok(pkg.check.includes('scripts/fx-lot-sankhau-test.js'), 'fx-lot-sankhau-test trong check'); assert.ok(pkg['check:ui'].includes('scripts/fx-lot-sankhau-ui-test.js'), 'fx-lot-sankhau-ui-test trong check:ui');
// U22.1b: nhóm «Tia tâm» giữ canvas nhỏ để vẽ nhẹ
assert.deepEqual(LOTF.LOT.filter(d => /^sk_tiatam_/.test(d.id)).map(d => [d.w, d.h]), Array(4).fill([480, 270]), 'tia tâm vẽ 480×270');
console.log('fx-lot-sankhau-test (U11.6): OK · 30 mẫu · ' + used.size + ' kiểu sprite');
