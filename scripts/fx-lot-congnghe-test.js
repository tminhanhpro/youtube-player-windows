'use strict';
// U11.8b — lô LED Effect «Công nghệ» (23 mẫu hạt, logic thuần + canvas giả): đủ 23 mẫu hợp lệ, không trùng, đăng ký đúng (lớp phủ, nhóm Công nghệ, không lẫn vào hộp nền động của clip),
// 6 sprite mới (chữ số, radar, lưới, điểm ảnh, lục giác, mặt trời synthwave) vẽ được ở mọi màu, mỗi mẫu chạy 1 giây ở mọi mật độ không lỗi, CÓ CHUYỂN ĐỘNG, đủ nhẹ; nối dây main + 2 trang; mẫu qua được lớp phủ main/fxov.js; sống chung với 6 lô còn lại.
const fs = require('fs'), path = require('path'), assert = require('assert');
const rd = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
const FX = require('../renderer/fx-gen'); globalThis.ytpFx = FX;
const P = require('../renderer/fx-particles'), LOTF = require('../renderer/fx-lot-congnghe');
const { createFxOv } = require('../main/fxov');
const before = FX.list().map(x => x.id).join(',');
assert.equal(LOTF.register(FX, P), 23, 'đăng ký 23 mẫu');
const LOT = LOTF.LOT;

// ---- sprite mới; không thêm trường mới (thiếu = như cũ)
{ for (const sp of ['digit', 'radar', 'grid', 'pixel', 'hex', 'sun']) assert.ok(P.SPRITES.includes(sp), 'sprite mới ' + sp);
  assert.ok(P.SPRITES.length >= 48 && P.SPRITES.slice(0, 42).includes('streamer'), 'sprite các bước trước vẫn còn');
  const d = P.normSpec({}); assert.equal(d.drift, 0); assert.equal(d.angle, null); }

// ---- dữ liệu
assert.equal(LOT.length, 23, 'đúng 23 mẫu'); assert.equal(LOTF.GROUP, 'Công nghệ');
assert.equal(new Set(LOT.map(d => d.id)).size, 23, 'id không trùng'); assert.equal(new Set(LOT.map(d => d.name)).size, 23, 'tên không trùng');
assert.equal(new Set(LOT.map(d => JSON.stringify(d.spec))).size, 23, 'không hai mẫu giống hệt nhau');
const used = new Set();
for (const d of LOT) {
  assert.ok(/^cn_[a-z0-9_]{1,36}$/.test(d.id), d.id + ': id hợp lệ (≤ 40, tiền tố cn_)');
  assert.ok(typeof d.name === 'string' && d.name.trim() === d.name && d.name.length >= 5 && d.name.length <= 40, d.id + ': tên 5–40 ký tự');
  assert.ok(/^#[0-9a-f]{6}$/.test(d.color), d.id + ': màu #rrggbb');
  const n = P.normSpec(d.spec);
  assert.ok(P.SPRITES.includes(d.spec.sprite), d.id + ': sprite có thật'); used.add(d.spec.sprite);
  for (const k of Object.keys(d.spec)) assert.equal(JSON.stringify(n[k]), JSON.stringify(d.spec[k]), d.id + ': ' + k + ' đã trong khoảng an toàn (ép lại không đổi)');
  assert.ok(n.palette.length >= 2 && n.palette.length === (d.spec.palette || []).length, d.id + ': bảng màu hợp lệ, ≥ 2 sắc');
  assert.ok(n.count >= 10 && n.count <= 150, d.id + ': số hạt 10–150 (nhân mật độ 2 vẫn ≤ 300)');
  assert.ok(n.count * 2 <= P.MAX_PARTICLES, d.id + ': mật độ 2 không chạm trần');
  assert.ok(n.dir !== 'none' || n.swing > 0 || n.spin > 0 || n.pulse > 0 || n.wobble > 0 || n.twinkle > 0, d.id + ': có chuyển động nội tại');
  assert.ok(n.dir === 'none' || n.speed[1] > 0, d.id + ': có tốc độ');
  assert.equal(P.normSpec(JSON.parse(JSON.stringify(n))).sprite, n.sprite);
}
for (const need of ['sun', 'grid', 'radar', 'digit', 'laser', 'pixel', 'hex', 'ripple', 'streak', 'sparkle']) assert.ok(used.has(need), 'có mẫu dùng ' + need);
assert.ok(new Set(LOT.map(d => d.color)).size >= 15, 'đủ đa dạng màu chủ đạo');
const names = LOT.map(d => d.name.toLowerCase()).join('|');
for (const w of ['synthwave', 'radar', 'mưa số', 'laser', 'lưới', 'dữ liệu', 'lục giác']) assert.ok(names.includes(w), 'có mẫu «' + w + '»');
for (const d of LOT) {
  const n = P.normSpec(d.spec);
  if (n.sprite === 'digit') { assert.equal(n.dir, 'down', d.id + ': mưa số rơi xuống'); assert.equal(n.angle, 0, d.id + ': cột đứng thẳng'); assert.ok(n.stretch >= 2, d.id + ': cột dài'); assert.ok(n.speed[1] >= 0.3, d.id + ': rơi nhanh'); assert.equal(n.blend, 'add'); assert.ok(n.count >= 40); }
  if (n.sprite === 'radar') { assert.equal(n.dir, 'none'); assert.ok(n.spin >= 0.8, d.id + ': radar quét đều'); assert.ok(n.size[0] >= 0.08, d.id + ': radar đủ to'); assert.ok(n.count <= 12, d.id + ': ít radar'); }
  if (n.sprite === 'laser') { assert.ok(n.stretch >= 6, d.id + ': tia dài'); assert.ok(n.angle !== null, d.id + ': hướng tia cố định'); assert.equal(n.blend, 'add'); assert.ok(n.speed[1] <= 0.2, d.id + ': quét chậm, không giật'); }
  if (n.sprite === 'sun') { assert.ok(n.size[0] >= 0.06, d.id + ': mặt trời to'); assert.ok(n.count <= 12); assert.equal(n.angle, 0, d.id + ': sọc nằm ngang'); }
  if (n.sprite === 'pixel') { assert.ok(n.size[1] <= 0.04, d.id + ': điểm ảnh nhỏ'); assert.ok(n.twinkle >= 0.5, d.id + ': điểm ảnh nhấp nháy'); assert.ok(n.count >= 80); }
  if (n.sprite === 'hex') { assert.ok(n.count <= 40); assert.ok(n.size[0] >= 0.03); assert.ok(n.spin > 0 || n.dir !== 'none'); }
  if (n.sprite === 'grid') { assert.ok(n.size[0] >= 0.06, d.id + ': ô lưới đủ to'); assert.ok(n.count <= 20); }
}
for (const [re, k] of [[/^cn_synth_/, 4], [/^cn_radar_/, 3], [/^cn_mua_so_/, 4], [/^cn_laser_/, 4], [/^cn_data_/, 4], [/^cn_hex_/, 4]]) assert.equal(LOT.filter(d => re.test(d.id)).length, k, 'số mẫu nhóm ' + re);

// ---- đăng ký
assert.equal(FX.list().map(x => x.id).join(','), before, 'hộp nền động của clip giữ nguyên 8 nền cũ');
assert.equal(FX.list().length, 8);
const ov = FX.overlayList(); assert.equal(ov.length, 8 - 5 + 23, '3 mẫu Cưới cũ + 23 mẫu Công nghệ phủ được');
for (const d of LOT) { const def = FX.get(d.id); assert.ok(def && def.overlay === true && def.lot === true, d.id + ': phủ được, thuộc lô'); assert.equal(def.group, 'Công nghệ'); assert.equal(def.color, d.color); assert.ok(ov.some(x => x.id === d.id && x.group === 'Công nghệ' && x.color === d.color)); }
assert.equal(ov.filter(x => x.group === 'Công nghệ').length, 23, 'chip «Công nghệ»: đúng 23 mẫu của lô');
assert.throws(() => LOTF.register(FX, P), /trùng id/, 'không đăng ký hai lần');
assert.throws(() => LOTF.register(null, P), /thiếu/);

// ---- canvas giả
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
    const fr = frames(inst, cv, 30);
    assert.ok(cv.c.draws > 0, d.id + ' ×' + dens + ': vẽ hạt');
    const sigs = new Set(fr); assert.ok(sigs.size >= 25, d.id + ' ×' + dens + ': các khung KHÁC nhau (chuyển động), có ' + sigs.size + '/30');
    const ps = inst.particles(); assert.ok(ps.every(p => Number.isFinite(p.x) && Number.isFinite(p.y)), d.id + ': vị trí hữu hạn');
    assert.equal(ps.length, Math.max(1, Math.min(P.normSpec(d.spec).count * 2, Math.round(P.normSpec(d.spec).count * dens))));
  }
  const cv = fakeCanvas(960, 540), inst = FX.get(d.id).make(cv, {}, { overlay: true }); frames(inst, cv, 300);
  assert.ok(inst.particles().every(p => p.x > -0.5 && p.x < 1.5 && p.y > -0.5 && p.y < 1.5), d.id + ': sau 10 giây hạt vẫn trong/gần khung');
  inst.setOpts({ color: '#12ab34' }); inst.setDensity('rác'); frames(inst, cv, 3, 100);
  const c2 = fakeCanvas(960, 540), i2 = FX.get(d.id).make(c2, {}, { overlay: true, density: 2 }); frames(i2, c2, 10);
  const t0 = process.hrtime.bigint(); frames(i2, c2, 120, 5); const ms = Number(process.hrtime.bigint() - t0) / 1e6 / 120;
  assert.ok(ms < 8, d.id + ': ' + ms.toFixed(2) + ' ms/khung');
}

// ---- 6 sprite mới vẽ ở mọi màu không lỗi; mẫu cũ không đổi; radar quay thật, mưa số rơi thật
{ const mk = spec => { const cv = fakeCanvas(960, 540), inst = P.make(spec)(cv, {}, { overlay: true }); return { cv, inst }; };
  for (const sp of ['digit', 'radar', 'grid', 'pixel', 'hex', 'sun']) for (const c of ['#000000', '#ffffff', '#12ab34']) { const { cv, inst } = mk({ sprite: sp, count: 20, glow: 0.5, palette: [c, '#ff0000'] }); inst.frame(1 / 30, 1 / 30); assert.ok(cv.c.draws >= 20, sp + ' ' + c + ': vẽ được'); }
  { const { cv, inst } = mk({ sprite: 'heart', count: 30 }); inst.frame(1 / 30, 1 / 30); assert.ok(cv.dr.every(a => a[3] === a[4]), 'mẫu cũ vẫn vuông'); }
  { const { cv, inst } = mk({ sprite: 'radar', count: 10, dir: 'none', wobble: 0, spin: 2, size: [0.15, 0.15] }); const rots = new Set(); for (let i = 0; i < 20; i++) { cv.tf.length = 0; inst.frame((i + 1) / 30, 1 / 30); rots.add(cv.tf[0][1].toFixed(3)); } assert.ok(rots.size >= 15, 'radar quay (góc đổi theo thời gian)'); }
  { const { inst } = mk({ sprite: 'digit', count: 40, dir: 'down', speed: [0.3, 0.3], wobble: 0, spin: 0, angle: 0, stretch: 2.4 }); const a = inst.particles(); for (let i = 0; i < 6; i++) inst.frame((i + 1) / 30, 1 / 30); const b = inst.particles(); assert.ok(b.filter((p, i) => p.y > a[i].y).length >= 30, 'mưa số rơi xuống'); } }

// ---- qua lớp phủ của main
{ const st = { m: 'FULL' }, out = [], o = createFxOv({ fxDef: id => FX.get(id), mode: () => st.m, send: s => out.push(s) });
  for (const d of LOT) { const r = o.on(d.id, { density: 1.5 }); assert.ok(r.ok && r.state.fx === d.id && r.state.color === d.color, d.id + ': bật được, màu mặc định của mẫu'); }
  st.m = 'KARAOKE'; assert.equal(o.on(LOT[0].id).why, 'nomode'); }

// ---- sống chung với 6 lô còn lại
{ const C = require('../renderer/fx-lot-cuoi'), L = require('../renderer/fx-lot-letet'), K = require('../renderer/fx-lot-sankhau'), A = require('../renderer/fx-lot-anhsang'), N = require('../renderer/fx-lot-thiennhien'), V = require('../renderer/fx-lot-vuinhon'); for (const x of [C, L, K, A, N]) assert.equal(x.register(FX, P), 30); assert.equal(V.register(FX, P), 28);
  const ov2 = FX.overlayList(); assert.equal(ov2.filter(x => x.group === 'Cưới').length, 33); for (const g of ['Lễ Tết', 'Sân khấu', 'Ánh sáng', 'Thiên nhiên']) assert.equal(ov2.filter(x => x.group === g).length, 30, g); assert.equal(ov2.filter(x => x.group === 'Vui nhộn').length, 28); assert.equal(ov2.filter(x => x.group === 'Công nghệ').length, 23);
  const all = ov2.map(x => x.id); assert.equal(new Set(all).size, all.length, 'không id nào trùng giữa các lô'); assert.equal(FX.list().length, 8, 'hộp nền động của clip vẫn 8'); }

// ---- nối dây
const main = rd('main/main.js'), tvh = rd('renderer/tv.html'), dh = rd('renderer/dashboard.html'), pkg = JSON.parse(rd('package.json')).scripts;
assert.ok(/for \(const lot of \[[^\]]*'fx-lot-congnghe'[^\]]*\]\) require\('\.\.\/renderer\/' \+ lot\)\.register\(FXGEN, require\('\.\.\/renderer\/fx-particles'\)\);/.test(main), 'main đăng ký lô vào FXGEN cùng các lô khác');
for (const [n, h] of [['tv.html', tvh], ['dashboard.html', dh]]) {
  assert.ok(h.indexOf('fx-lot-vuinhon.js') < h.indexOf('fx-lot-congnghe.js') && h.indexOf('fx-lot-congnghe.js') < h.indexOf('fxov.js'), n + ': fx-lot-congnghe.js sau các lô trước, trước fxov.js');
  assert.ok(h.indexOf('fx-particles.js') < h.indexOf('fx-lot-congnghe.js'), n + ': sau fx-particles.js');
  assert.equal((h.match(/fx-lot-congnghe\.js/g) || []).length, 1);
}
for (const f of ['main/server.js', 'web/app.js', 'main/preload.js', 'main/project.js', 'main/settingsreset.js', 'main/projectpack.js']) assert.ok(!/fx-lot|fxLot/i.test(rd(f)), f + ': không đụng (điện thoại không có đường vào, không lưu dự án — R3, R9)');
const lotSrc = rd('renderer/fx-lot-congnghe.js'); assert.ok(!/bridge|ytp\.|fetch\(|XMLHttp|localStorage|kmix-beat/.test(lotSrc.replace(/\/\*[\s\S]*?\*\//, '')), 'lô mẫu là dữ liệu thuần');
assert.ok(pkg.check.includes('scripts/fx-lot-congnghe-test.js'), 'fx-lot-congnghe-test trong check'); assert.ok(pkg['check:ui'].includes('scripts/fx-lot-congnghe-ui-test.js'), 'fx-lot-congnghe-ui-test trong check:ui');
console.log('fx-lot-congnghe-test (U11.8b): OK · 23 mẫu · ' + used.size + ' kiểu sprite');
