'use strict';
// U11.5 — lô LED Effect «Lễ Tết» (30 mẫu hạt, logic thuần + canvas giả): đủ 30 mẫu hợp lệ, không trùng, đăng ký đúng (lớp phủ, nhóm Cưới, không lẫn vào hộp nền động của clip),
// mỗi mẫu chạy 1 giây ở mọi mật độ không lỗi, CÓ CHUYỂN ĐỘNG (vị trí vẽ đổi giữa các khung), đủ nhẹ; nối dây main + 2 trang; mẫu qua được lớp phủ main/fxov.js.
const fs = require('fs'), path = require('path'), assert = require('assert');
const rd = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
const FX = require('../renderer/fx-gen'); globalThis.ytpFx = FX;
const P = require('../renderer/fx-particles'), LOTF = require('../renderer/fx-lot-letet');
const { createFxOv } = require('../main/fxov');
const before = FX.list().map(x => x.id).join(',');
assert.equal(LOTF.register(FX, P), 30, 'đăng ký 30 mẫu');
const LOT = LOTF.LOT;

// ---- dữ liệu
assert.equal(LOT.length, 30, 'đúng 30 mẫu'); assert.equal(LOTF.GROUP, 'Lễ Tết');
assert.equal(new Set(LOT.map(d => d.id)).size, 30, 'id không trùng'); assert.equal(new Set(LOT.map(d => d.name)).size, 30, 'tên không trùng');
assert.equal(new Set(LOT.map(d => JSON.stringify(d.spec))).size, 30, 'không hai mẫu giống hệt nhau');
const used = new Set();
for (const d of LOT) {
  assert.ok(/^lt_[a-z0-9_]{1,36}$/.test(d.id), d.id + ': id hợp lệ (≤ 40, tiền tố cw_)');
  assert.ok(typeof d.name === 'string' && d.name.trim() === d.name && d.name.length >= 5 && d.name.length <= 40, d.id + ': tên 5–40 ký tự');
  assert.ok(/^#[0-9a-f]{6}$/.test(d.color), d.id + ': màu #rrggbb');
  const n = P.normSpec(d.spec);
  assert.ok(P.SPRITES.includes(d.spec.sprite), d.id + ': sprite có thật'); used.add(d.spec.sprite);
  // spec đã nằm trong khoảng an toàn: ép lại không đổi gì (không có giá trị bị cắt âm thầm)
  for (const k of Object.keys(d.spec)) assert.equal(JSON.stringify(n[k]), JSON.stringify(Array.isArray(d.spec[k]) ? d.spec[k] : d.spec[k]), d.id + ': ' + k + ' đã trong khoảng an toàn (ép lại không đổi)');
  assert.ok(n.palette.length >= 2 && n.palette.length === (d.spec.palette || []).length, d.id + ': bảng màu hợp lệ, ≥ 2 sắc');
  assert.ok(n.count >= 18 && n.count <= 160, d.id + ': số hạt 18–160 (nhân mật độ 2 vẫn ≤ 300)');
  assert.ok(n.count * 2 <= P.MAX_PARTICLES, d.id + ': mật độ 2 không chạm trần');
  assert.ok(n.speed[1] > 0 || n.dir === 'none', d.id + ': có tốc độ');
  assert.ok(n.dir !== 'none' || n.wobble > 0, d.id + ': lơ lửng thì phải lắc');
  assert.equal(P.normSpec(JSON.parse(JSON.stringify(n))).sprite, n.sprite);
}
assert.ok(used.size >= 12, 'dùng ≥ 12 kiểu sprite khác nhau (' + used.size + ')');
for (const need of ['blossom', 'petal', 'confetti', 'star', 'lantern', 'envelope', 'coin', 'halo', 'moon', 'snow', 'bell', 'gift', 'firecracker', 'glitter']) assert.ok(used.has(need), 'có mẫu dùng ' + need);
const hue = d => { const c = parseInt(d.color.slice(1), 16); return [(c >> 16) & 255, (c >> 8) & 255, c & 255].join(); };
assert.ok(new Set(LOT.map(hue)).size >= 18, 'đủ đa dạng màu chủ đạo');
// phủ đủ các ý của plan: hoa mai/đào, pháo giấy đỏ vàng, đèn lồng, bao lì xì, vòng nhịp đỏ vàng, trăng rằm, giáng sinh (tuyết, chuông, hộp quà), giao thừa
const names = LOT.map(d => d.name.toLowerCase()).join('|');
for (const w of ['mai', 'đào', 'pháo giấy đỏ vàng', 'đèn lồng', 'lì xì', 'vòng nhịp đỏ vàng', 'trăng rằm', 'tuyết', 'chuông', 'hộp quà', 'giao thừa']) assert.ok(names.includes(w), 'có mẫu «' + w + '»');

// ---- đăng ký
assert.equal(FX.list().map(x => x.id).join(','), before, 'hộp nền động của clip (list) giữ nguyên 8 nền cũ — mẫu của lô chưa lẫn vào (U11.12 nối)');
assert.equal(FX.list().length, 8);
const ov = FX.overlayList(); assert.equal(ov.length, 8 - 5 + 30, '3 mẫu Cưới cũ + 30 mẫu Lễ Tết phủ được');
for (const d of LOT) { const def = FX.get(d.id); assert.ok(def && def.overlay === true && def.lot === true, d.id + ': phủ được, thuộc lô'); assert.equal(def.group, 'Lễ Tết'); assert.equal(def.color, d.color); assert.ok(ov.some(x => x.id === d.id && x.group === 'Lễ Tết' && x.color === d.color)); }
assert.equal(ov.filter(x => x.group === 'Lễ Tết').length, 30, 'chip «Lễ Tết»: đúng 30 mẫu của lô');
assert.throws(() => LOTF.register(FX, P), /trùng id/, 'không đăng ký hai lần');
assert.throws(() => LOTF.register(null, P), /thiếu/);

// ---- canvas giả có ghi vị trí vẽ
function fakeCanvas(w, h) {
  const grad = { addColorStop() {} }, doc = { createElement: () => fakeCanvas(64, 64) }, tf = [], c = { draws: 0 };
  const ctx = new Proxy({}, { get: (_, k) => (k === 'createLinearGradient' || k === 'createRadialGradient' ? () => grad : k === 'setTransform' ? (...a) => { tf.push(a); } : k === 'drawImage' ? () => { c.draws++; } : typeof k === 'string' ? () => {} : undefined), set: () => true });
  return { width: w, height: h, getContext: () => ctx, ownerDocument: doc, tf, c };
}
const step = 1 / 30;
function frames(inst, cv, n, t0) { const outs = []; let t = t0 || 0; for (let i = 0; i < n; i++) { t += step; cv.tf.length = 0; inst.frame(t, step); outs.push(cv.tf.map(a => a[4].toFixed(2) + ',' + a[5].toFixed(2) + ',' + a[0].toFixed(3)).join(';')); } return outs; }
for (const d of LOT) {
  for (const dens of [0.25, 1, 2]) {
    const cv = fakeCanvas(960, 540), inst = FX.get(d.id).make(cv, { color: d.color, speed: 1 }, { overlay: true, density: dens });
    const fr = frames(inst, cv, 30);   // 1 giây
    assert.ok(cv.c.draws > 0, d.id + ' ×' + dens + ': vẽ hạt');
    const sigs = new Set(fr); assert.ok(sigs.size >= 25, d.id + ' ×' + dens + ': các khung KHÁC nhau (chuyển động), có ' + sigs.size + '/30');
    const ps = inst.particles(); assert.ok(ps.every(p => Number.isFinite(p.x) && Number.isFinite(p.y)), d.id + ': vị trí hữu hạn');
    assert.equal(ps.length, Math.max(1, Math.min(P.normSpec(d.spec).count * 2, Math.round(P.normSpec(d.spec).count * dens))));
  }
  // chạy lâu: hạt không trôi mất, không NaN
  const cv = fakeCanvas(960, 540), inst = FX.get(d.id).make(cv, {}, { overlay: true }); frames(inst, cv, 300);
  assert.ok(inst.particles().every(p => p.x > -0.5 && p.x < 1.5 && p.y > -0.5 && p.y < 1.5), d.id + ': sau 10 giây hạt vẫn trong/gần khung');
  // đổi màu tại chỗ (tô theo màu chọn) không lỗi; mật độ hỏng -> an toàn
  inst.setOpts({ color: '#12ab34' }); inst.setDensity('rác'); frames(inst, cv, 3, 100);
  // nhẹ: 300 khung ≤ 8 ms/khung ở mật độ 2 trên canvas giả
  const c2 = fakeCanvas(960, 540), i2 = FX.get(d.id).make(c2, {}, { overlay: true, density: 2 }); frames(i2, c2, 10);
  const t0 = process.hrtime.bigint(); frames(i2, c2, 120, 5); const ms = Number(process.hrtime.bigint() - t0) / 1e6 / 120;
  assert.ok(ms < 8, d.id + ': ' + ms.toFixed(2) + ' ms/khung');
}

// ---- qua lớp phủ của main (id hợp lệ, KARAOKE vẫn tự tắt)
{ const st = { m: 'FULL' }, out = [], o = createFxOv({ fxDef: id => FX.get(id), mode: () => st.m, send: s => out.push(s) });
  for (const d of LOT) { const r = o.on(d.id, { density: 1.5 }); assert.ok(r.ok && r.state.fx === d.id && r.state.color === d.color, d.id + ': bật được, màu mặc định của mẫu'); }
  st.m = 'KARAOKE'; assert.equal(o.on(LOT[0].id).why, 'nomode'); }

// ---- sống chung với lô «Cưới»: id không đụng nhau, chip nhóm đếm đúng
{ const C = require('../renderer/fx-lot-cuoi'); assert.equal(C.register(FX, P), 30);
  const ov2 = FX.overlayList(); assert.equal(ov2.filter(x => x.group === 'Cưới').length, 33); assert.equal(ov2.filter(x => x.group === 'Lễ Tết').length, 30);
  const all = ov2.map(x => x.id); assert.equal(new Set(all).size, all.length, 'không id nào trùng giữa các lô'); assert.equal(FX.list().length, 8, 'hộp nền động của clip vẫn 8'); }

// ---- nối dây
const main = rd('main/main.js'), tvh = rd('renderer/tv.html'), dh = rd('renderer/dashboard.html'), pkg = JSON.parse(rd('package.json')).scripts;
assert.ok(/for \(const lot of \[[^\]]*'fx-lot-letet'[^\]]*\]\) require\('\.\.\/renderer\/' \+ lot\)\.register\(FXGEN, require\('\.\.\/renderer\/fx-particles'\)\);/.test(main), 'main đăng ký lô vào FXGEN cùng lô Cưới (kiểm id khi phủ)');
for (const [n, h] of [['tv.html', tvh], ['dashboard.html', dh]]) {
  assert.ok(h.indexOf('fx-particles.js') < h.indexOf('fx-lot-letet.js') && h.indexOf('fx-lot-letet.js') < h.indexOf('fxov.js'), n + ': fx-lot-letet.js sau fx-particles.js, trước fxov.js');
  assert.equal((h.match(/fx-lot-letet\.js/g) || []).length, 1);
}
for (const f of ['main/server.js', 'web/app.js', 'main/preload.js', 'main/project.js', 'main/settingsreset.js', 'main/projectpack.js']) assert.ok(!/fx-lot|fxLot/i.test(rd(f)), f + ': không đụng (điện thoại không có đường vào, không lưu dự án — R3, R9)');
const lotSrc = rd('renderer/fx-lot-letet.js'); assert.ok(!/bridge|ytp\.|fetch\(|XMLHttp|localStorage/.test(lotSrc), 'lô mẫu là dữ liệu thuần');
assert.ok(pkg.check.includes('scripts/fx-lot-letet-test.js'), 'fx-lot-letet-test trong check'); assert.ok(pkg['check:ui'].includes('scripts/fx-lot-letet-ui-test.js'), 'fx-lot-letet-ui-test trong check:ui');
console.log('fx-lot-letet-test (U11.5): OK · 30 mẫu · ' + used.size + ' kiểu sprite');
