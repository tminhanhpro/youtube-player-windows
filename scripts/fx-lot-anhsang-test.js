'use strict';
// U11.7a — lô LED Effect «Ánh sáng» (30 mẫu hạt, logic thuần + canvas giả): đủ 30 mẫu hợp lệ, không trùng, đăng ký đúng (lớp phủ, nhóm Ánh sáng, không lẫn vào hộp nền động của clip),
// 3 sprite mới (glow/streak/flare) + trường tuỳ chọn `angle` được ép khoảng an toàn và có tác dụng thật, mỗi mẫu chạy 1 giây ở mọi mật độ không lỗi,
// CÓ CHUYỂN ĐỘNG (vị trí/góc/kích thước vẽ đổi giữa các khung), đủ nhẹ; nối dây main + 2 trang; mẫu qua được lớp phủ main/fxov.js; sống chung với lô Cưới + Lễ Tết + Ánh sáng.
const fs = require('fs'), path = require('path'), assert = require('assert');
const rd = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
const FX = require('../renderer/fx-gen'); globalThis.ytpFx = FX;
const P = require('../renderer/fx-particles'), LOTF = require('../renderer/fx-lot-anhsang');
const { createFxOv } = require('../main/fxov');
const before = FX.list().map(x => x.id).join(',');
assert.equal(LOTF.register(FX, P), 30, 'đăng ký 30 mẫu');
const LOT = LOTF.LOT;

// ---- trường mới của động cơ: angle tuỳ chọn, mặc định = như cũ (góc ngẫu nhiên); 3 sprite mới có trong danh sách
{ const d = P.normSpec({});
  assert.equal(d.angle, null, 'thiếu angle = như cũ (mẫu các lô trước không đổi)');
  assert.deepEqual([d.stretch, d.zoom, d.pulse, d.axis, d.swing, d.row], [1, 1, 0, 'both', 0, 'none'], '7 trường của U11.6 vẫn mặc định cũ');
  assert.equal(P.normSpec({ angle: 99 }).angle, 3.2); assert.equal(P.normSpec({ angle: -99 }).angle, -3.2); assert.equal(P.normSpec({ angle: 'x' }).angle, null, 'giá trị lạ -> góc ngẫu nhiên'); assert.equal(P.normSpec({ angle: null }).angle, null); assert.equal(P.normSpec({ angle: 0 }).angle, 0, 'angle 0 là góc thật (không bị coi là thiếu)'); assert.equal(P.normSpec({ angle: '1.5' }).angle, 1.5);
  for (const sp of ['glow', 'streak', 'flare']) assert.ok(P.SPRITES.includes(sp), 'sprite mới ' + sp);
  assert.ok(P.SPRITES.length >= 34 && P.SPRITES.slice(0, 34).includes('flare'), 'ba sprite U11.7a vẫn còn (U11.7b thêm 6 → 40)'); }

// ---- dữ liệu
assert.equal(LOT.length, 30, 'đúng 30 mẫu'); assert.equal(LOTF.GROUP, 'Ánh sáng');
assert.equal(new Set(LOT.map(d => d.id)).size, 30, 'id không trùng'); assert.equal(new Set(LOT.map(d => d.name)).size, 30, 'tên không trùng');
assert.equal(new Set(LOT.map(d => JSON.stringify(d.spec))).size, 30, 'không hai mẫu giống hệt nhau');
const used = new Set();
for (const d of LOT) {
  assert.ok(/^as_[a-z0-9_]{1,36}$/.test(d.id), d.id + ': id hợp lệ (≤ 40, tiền tố as_)');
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
for (const need of ['glow', 'streak', 'flare', 'bokeh', 'sparkle', 'star', 'ray', 'halo']) assert.ok(used.has(need), 'có mẫu dùng ' + need);
assert.ok(used.size >= 8, 'dùng ≥ 8 kiểu sprite khác nhau (' + used.size + ')');
const hue = d => d.color; assert.ok(new Set(LOT.map(hue)).size >= 20, 'đủ đa dạng màu chủ đạo');
// phủ đủ các ý của plan: quầng/vệt sáng, bokeh, lấp lánh, bụi sáng (+ loé sáng ống kính, tia nắng, vòng sáng)
const names = LOT.map(d => d.name.toLowerCase()).join('|');
for (const w of ['quầng sáng', 'vệt sáng', 'bokeh', 'lấp lánh', 'bụi sáng', 'loé sáng', 'tia nắng', 'vòng sáng']) assert.ok(names.includes(w), 'có mẫu «' + w + '»');
// kiểu bố cục đúng ý: vệt lướt ngang xoay sprite dọc thành nằm ngang (angle 1,57) và trôi theo chiều ngang; vệt rơi/bay không xoay; bụi li ti; tia nắng dồn về tâm, mờ vừa
for (const d of LOT) {
  const n = P.normSpec(d.spec);
  if (/^as_vet_(trang|vang|xanh|cheo_hong)$/.test(d.id)) { assert.ok(n.dir === 'right' || n.dir === 'left', d.id + ': lướt ngang'); assert.ok(n.angle !== null && n.angle > 0.5, d.id + ': sprite xoay nằm ngang/chéo'); assert.equal(n.sprite, 'streak'); }
  if (/^as_vet_(roi_vang|len_cam)$/.test(d.id)) { assert.equal(n.angle, 0, d.id + ': vệt đứng, không xoay'); assert.ok(n.dir === 'down' || n.dir === 'up'); assert.ok(n.stretch >= 3, d.id + ': vệt dài'); }
  if (/^as_bui_/.test(d.id)) { assert.equal(n.sprite, 'glow'); assert.ok(n.size[1] <= 0.03, d.id + ': hạt bụi li ti'); assert.ok(n.count >= 90, d.id + ': nhiều hạt'); }
  if (/^as_quang_/.test(d.id)) { assert.equal(n.sprite, 'glow'); assert.ok(n.size[0] >= 0.08, d.id + ': quầng to, mềm'); assert.equal(n.blend, 'add'); }
  if (/^as_bokeh_/.test(d.id)) assert.equal(n.sprite, 'bokeh');
  if (/^as_lap_/.test(d.id)) assert.ok(n.twinkle >= 0.8 && n.size[1] <= 0.04, d.id + ': nhấp nháy mạnh, hạt nhỏ');
  if (d.id === 'as_tia_nang') { assert.equal(n.row, 'center', d.id + ': dồn về tâm'); assert.ok(n.zoom >= 3, d.id + ': phủ rộng'); assert.ok(n.opacity[1] <= 0.2, d.id + ': mờ vừa (cộng sáng nhiều tầng không cháy trắng)'); }
}
for (const [re, k] of [[/^as_quang_/, 6], [/^as_vet_/, 6], [/^as_bokeh_/, 5], [/^as_lap_/, 5], [/^as_bui_/, 4], [/^as_(flare|tia_nang|vong_sang)/, 4]]) assert.equal(LOT.filter(d => re.test(d.id)).length, k, 'số mẫu nhóm ' + re);

// ---- đăng ký
assert.equal(FX.list().map(x => x.id).join(','), before, 'hộp nền động của clip (list) giữ nguyên 8 nền cũ — mẫu của lô chưa lẫn vào (U11.12 nối)');
assert.equal(FX.list().length, 8);
const ov = FX.overlayList(); assert.equal(ov.length, 8 - 5 + 30, '3 mẫu Cưới cũ + 30 mẫu Ánh sáng phủ được');
for (const d of LOT) { const def = FX.get(d.id); assert.ok(def && def.overlay === true && def.lot === true, d.id + ': phủ được, thuộc lô'); assert.equal(def.group, 'Ánh sáng'); assert.equal(def.color, d.color); assert.ok(ov.some(x => x.id === d.id && x.group === 'Ánh sáng' && x.color === d.color)); }
assert.equal(ov.filter(x => x.group === 'Ánh sáng').length, 30, 'chip «Ánh sáng»: đúng 30 mẫu của lô');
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
  const base = { sprite: 'streak', count: 10, size: [0.02, 0.02], dir: 'none', wobble: 0, spin: 0 };
  const angOf = (spec, n) => { const cv = fakeCanvas(960, 540), inst = P.make(spec)(cv, {}, { overlay: true }); const out = new Set(); for (let i = 0; i < n; i++) { cv.tf.length = 0; inst.frame((i + 1) / 30, 1 / 30); for (const t of cv.tf) if (!(t[0] === 1 && t[1] === 0 && t[4] === 0 && t[5] === 0)) out.add(Math.atan2(t[1], t[0]).toFixed(2)); } return [...out].map(Number); };
  const fixed = angOf({ ...base, angle: 1.57 }, 5); assert.deepEqual(fixed, [1.57], 'angle 1,57: MỌI hạt xoay đúng góc đã cho (vệt dọc thành nằm ngang)');
  assert.deepEqual(angOf({ ...base, angle: 0 }, 5), [0], 'angle 0: mọi hạt đứng thẳng (không bị coi là thiếu)');
  assert.ok(angOf({ ...base }, 5).length >= 6, 'không có angle: góc ngẫu nhiên như trước (nhiều góc khác nhau)');
  assert.ok(angOf({ ...base, angle: 'rác' }, 5).length >= 6, 'angle hỏng -> an toàn, về góc ngẫu nhiên');
  const sp = angOf({ ...base, angle: 0.9, spin: 3 }, 30); assert.ok(sp.length >= 10, 'angle chỉ là góc ban đầu: có spin thì vẫn xoay tiếp');
  // vệt sáng xoay 1,57 + dir right: sprite nằm ngang và hạt trôi sang phải, hết khung thì sinh lại ở mép trái
  { const cv = fakeCanvas(960, 540), inst = P.make({ ...base, dir: 'right', angle: 1.57, speed: [0.5, 0.5], count: 10 })(cv, {}, { overlay: true }); const x0 = inst.particles().map(p => p.x); for (let i = 0; i < 20; i++) inst.frame((i + 1) / 30, 1 / 30); const x1 = inst.particles().map(p => p.x); assert.ok(x1.every((x, i) => x > x0[i] || x < 0), 'trôi sang phải (hoặc đã sinh lại ở mép trái)'); for (let i = 0; i < 300; i++) inst.frame((i + 21) / 30, 1 / 30); assert.ok(inst.particles().every(p => p.x > -0.5 && p.x < 1.5), 'không trôi mất'); }
  // 3 sprite mới vẽ ra cái gì đó: canvas thật ở UI test; ở đây kiểm đủ thao tác vẽ (gradient + path) mà không lỗi ở mọi màu
  for (const sp of ['glow', 'streak', 'flare']) for (const c of ['#000000', '#ffffff', '#12ab34']) { const cv = fakeCanvas(960, 540), inst = P.make({ sprite: sp, count: 20, glow: 0.5, palette: [c, '#ff0000'] })(cv, {}, { overlay: true }); inst.frame(1 / 30, 1 / 30); assert.ok(cv.c.draws >= 20, sp + ' ' + c + ': vẽ được'); }
  // mẫu cũ không đổi hành vi: thiếu trường mới -> kích thước vuông, hạt rải ngẫu nhiên
  { const cv = fakeCanvas(960, 540), inst = P.make({ sprite: 'heart', count: 30 })(cv, {}, { overlay: true }); inst.frame(1 / 30, 1 / 30); assert.ok(cv.dr.every(a => a[3] === a[4] && a[1] === -a[3] / 2 && a[2] === -a[4] / 2), 'mẫu cũ vẫn vuông, vẽ quanh tâm'); assert.ok(new Set(inst.particles().map(p => p.y.toFixed(3))).size > 20, 'mẫu cũ rải ngẫu nhiên'); } }

// ---- qua lớp phủ của main (id hợp lệ, KARAOKE vẫn tự tắt)
{ const st = { m: 'FULL' }, out = [], o = createFxOv({ fxDef: id => FX.get(id), mode: () => st.m, send: s => out.push(s) });
  for (const d of LOT) { const r = o.on(d.id, { density: 1.5 }); assert.ok(r.ok && r.state.fx === d.id && r.state.color === d.color, d.id + ': bật được, màu mặc định của mẫu'); }
  st.m = 'KARAOKE'; assert.equal(o.on(LOT[0].id).why, 'nomode'); }

// ---- sống chung với lô «Cưới» + «Lễ Tết» + «Sân khấu»: id không đụng nhau, chip nhóm đếm đúng
{ const C = require('../renderer/fx-lot-cuoi'), L = require('../renderer/fx-lot-letet'), K = require('../renderer/fx-lot-sankhau'); assert.equal(C.register(FX, P), 30); assert.equal(L.register(FX, P), 30); assert.equal(K.register(FX, P), 30);
  const ov2 = FX.overlayList(); assert.equal(ov2.filter(x => x.group === 'Cưới').length, 33); assert.equal(ov2.filter(x => x.group === 'Lễ Tết').length, 30); assert.equal(ov2.filter(x => x.group === 'Sân khấu').length, 30); assert.equal(ov2.filter(x => x.group === 'Ánh sáng').length, 30);
  const all = ov2.map(x => x.id); assert.equal(new Set(all).size, all.length, 'không id nào trùng giữa các lô'); assert.equal(FX.list().length, 8, 'hộp nền động của clip vẫn 8'); }

// ---- nối dây
const main = rd('main/main.js'), tvh = rd('renderer/tv.html'), dh = rd('renderer/dashboard.html'), pkg = JSON.parse(rd('package.json')).scripts;
assert.ok(/for \(const lot of \[[^\]]*'fx-lot-anhsang'[^\]]*\]\) require\('\.\.\/renderer\/' \+ lot\)\.register\(FXGEN, require\('\.\.\/renderer\/fx-particles'\)\);/.test(main), 'main đăng ký lô vào FXGEN cùng các lô khác (kiểm id khi phủ)');
for (const [n, h] of [['tv.html', tvh], ['dashboard.html', dh]]) {
  assert.ok(h.indexOf('fx-lot-sankhau.js') < h.indexOf('fx-lot-anhsang.js') && h.indexOf('fx-lot-anhsang.js') < h.indexOf('fxov.js'), n + ': fx-lot-anhsang.js sau các lô trước, trước fxov.js');
  assert.ok(h.indexOf('fx-particles.js') < h.indexOf('fx-lot-anhsang.js'), n + ': sau fx-particles.js');
  assert.equal((h.match(/fx-lot-anhsang\.js/g) || []).length, 1);
}
for (const f of ['main/server.js', 'web/app.js', 'main/preload.js', 'main/project.js', 'main/settingsreset.js', 'main/projectpack.js']) assert.ok(!/fx-lot|fxLot/i.test(rd(f)), f + ': không đụng (điện thoại không có đường vào, không lưu dự án — R3, R9)');
const lotSrc = rd('renderer/fx-lot-anhsang.js'); assert.ok(!/bridge|ytp\.|fetch\(|XMLHttp|localStorage|kmix-beat/.test(lotSrc.replace(/\/\*[\s\S]*?\*\//, '')), 'lô mẫu là dữ liệu thuần (không nghe nhịp/không gọi ngoài)');
assert.ok(pkg.check.includes('scripts/fx-lot-anhsang-test.js'), 'fx-lot-anhsang-test trong check'); assert.ok(pkg['check:ui'].includes('scripts/fx-lot-anhsang-ui-test.js'), 'fx-lot-anhsang-ui-test trong check:ui');
console.log('fx-lot-anhsang-test (U11.7a): OK · 30 mẫu · ' + used.size + ' kiểu sprite');
