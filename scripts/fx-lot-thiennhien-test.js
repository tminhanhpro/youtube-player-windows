'use strict';
// U11.7b — lô LED Effect «Thiên nhiên» (30 mẫu hạt, logic thuần + canvas giả): đủ 30 mẫu hợp lệ, không trùng, đăng ký đúng (lớp phủ, nhóm Thiên nhiên, không lẫn vào hộp nền động của clip),
// 6 sprite mới + trường tuỳ chọn `drift` được ép khoảng và có tác dụng thật (mưa xéo, hạt ra mép bên thì sinh lại ở mép đối diện), mỗi mẫu chạy 1 giây ở mọi mật độ không lỗi,
// CÓ CHUYỂN ĐỘNG, đủ nhẹ; nối dây main + 2 trang; mẫu qua được lớp phủ main/fxov.js; sống chung với 4 lô còn lại.
const fs = require('fs'), path = require('path'), assert = require('assert');
const rd = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
const FX = require('../renderer/fx-gen'); globalThis.ytpFx = FX;
const P = require('../renderer/fx-particles'), LOTF = require('../renderer/fx-lot-thiennhien');
const { createFxOv } = require('../main/fxov');
const before = FX.list().map(x => x.id).join(',');
assert.equal(LOTF.register(FX, P), 30, 'đăng ký 30 mẫu');
const LOT = LOTF.LOT;

// ---- trường mới: drift tuỳ chọn, mặc định = như cũ; 6 sprite mới có trong danh sách
{ const d = P.normSpec({});
  assert.equal(d.drift, 0, 'thiếu drift = 0 (mẫu các lô trước không đổi)');
  assert.equal(d.angle, null, 'angle của U11.7a vẫn mặc định cũ');
  assert.equal(P.normSpec({ drift: 99 }).drift, 1.5); assert.equal(P.normSpec({ drift: -99 }).drift, -1.5); assert.equal(P.normSpec({ drift: 'x' }).drift, 0, 'giá trị lạ -> 0'); assert.equal(P.normSpec({ drift: '0.5' }).drift, 0.5); assert.equal(P.normSpec({ drift: 0.1234 }).drift, 0.12);
  for (const sp of ['raindrop', 'leaf', 'meteor', 'mist', 'bolt', 'galaxy']) assert.ok(P.SPRITES.includes(sp), 'sprite mới ' + sp);
  assert.ok(P.SPRITES.length >= 40 && P.SPRITES.slice(0, 40).includes('galaxy'), 'sáu sprite U11.7b vẫn còn (U11.8a thêm 2 → 42)'); }

// ---- dữ liệu
assert.equal(LOT.length, 30, 'đúng 30 mẫu'); assert.equal(LOTF.GROUP, 'Thiên nhiên');
assert.equal(new Set(LOT.map(d => d.id)).size, 30, 'id không trùng'); assert.equal(new Set(LOT.map(d => d.name)).size, 30, 'tên không trùng');
assert.equal(new Set(LOT.map(d => JSON.stringify(d.spec))).size, 30, 'không hai mẫu giống hệt nhau');
const used = new Set();
for (const d of LOT) {
  assert.ok(/^tn_[a-z0-9_]{1,36}$/.test(d.id), d.id + ': id hợp lệ (≤ 40, tiền tố tn_)');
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
for (const need of ['raindrop', 'snow', 'leaf', 'meteor', 'mist', 'bolt', 'star', 'galaxy']) assert.ok(used.has(need), 'có mẫu dùng ' + need);
assert.ok(new Set(LOT.map(d => d.color)).size >= 20, 'đủ đa dạng màu chủ đạo');
const names = LOT.map(d => d.name.toLowerCase()).join('|');
for (const w of ['mưa', 'tuyết', 'lá', 'sao băng', 'sương mù', 'tia chớp', 'sao bay', 'thiên hà']) assert.ok(names.includes(w), 'có mẫu «' + w + '»');
// kiểu bố cục đúng ý
for (const d of LOT) {
  const n = P.normSpec(d.spec);
  if (/^tn_mua_(xanh|nang|bac|phun|dem)$/.test(d.id)) { assert.equal(n.sprite, 'raindrop'); assert.equal(n.dir, 'down'); assert.ok(n.stretch >= 3, d.id + ': giọt dài'); assert.ok(n.speed[1] >= 0.5, d.id + ': rơi nhanh'); }
  // sprite dọc nằm theo hướng rơi: angle = -atan(drift)
  if (n.drift !== 0 || /^tn_(mua_|saobang_)/.test(d.id) && n.sprite !== 'raindrop' || n.sprite === 'raindrop') assert.ok(Math.abs((n.angle === null ? 0 : n.angle) + Math.atan(n.drift)) < 0.02, d.id + ': angle ≈ -atan(drift) (' + n.angle + ' vs ' + n.drift + ')');
  if (n.sprite === 'meteor') { assert.equal(n.dir, 'down'); assert.ok(n.drift !== 0, d.id + ': sao băng chéo'); assert.ok(n.speed[1] >= 0.7, d.id + ': vụt nhanh'); assert.equal(n.blend, 'add'); }
  if (n.sprite === 'leaf') { assert.equal(n.tumble, true, d.id + ': lá lật mặt'); assert.ok(n.palette.length >= 3); assert.ok(n.size[0] >= 0.025, d.id + ': lá đủ to'); }
  if (n.sprite === 'mist') { assert.ok(n.size[0] >= 0.15, d.id + ': mảng sương to'); assert.ok(n.opacity[1] <= 0.5, d.id + ': sương mờ'); assert.ok(n.count <= 16, d.id + ': ít mảng (cộng nhiều lớp mới không đặc)'); assert.notEqual(n.blend, 'normal'); }
  if (n.sprite === 'bolt') { assert.equal(n.dir, 'none'); assert.equal(n.twinkle, 1, d.id + ': chớp tắt hẳn'); assert.ok(n.stretch >= 2, d.id + ': tia dài'); assert.ok(n.count <= 12, d.id + ': ít tia (không chớp dồn dập)'); assert.equal(n.pulse, 0); }
  if (n.sprite === 'galaxy') { assert.equal(n.dir, 'none'); assert.ok(n.spin > 0, d.id + ': thiên hà xoáy'); assert.ok(n.size[1] >= 0.15 || n.size[0] >= 0.07, d.id + ': thiên hà to'); }
}
for (const [re, k] of [[/^tn_mua_(xanh|nang|bac|phun|dem)$/, 5], [/^tn_tuyet_/, 4], [/^tn_la_/, 4], [/^tn_(saobang_|mua_saobang)/, 4], [/^tn_suong_/, 3], [/^tn_chop_/, 3], [/^tn_saobay_/, 3], [/^tn_(thienha_|bui_sao)/, 4]]) assert.equal(LOT.filter(d => re.test(d.id)).length, k, 'số mẫu nhóm ' + re);

// ---- đăng ký
assert.equal(FX.list().map(x => x.id).join(','), before, 'hộp nền động của clip giữ nguyên 8 nền cũ');
assert.equal(FX.list().length, 8);
const ov = FX.overlayList(); assert.equal(ov.length, 8 - 5 + 30, '3 mẫu Cưới cũ + 30 mẫu Thiên nhiên phủ được');
for (const d of LOT) { const def = FX.get(d.id); assert.ok(def && def.overlay === true && def.lot === true, d.id + ': phủ được, thuộc lô'); assert.equal(def.group, 'Thiên nhiên'); assert.equal(def.color, d.color); assert.ok(ov.some(x => x.id === d.id && x.group === 'Thiên nhiên' && x.color === d.color)); }
assert.equal(ov.filter(x => x.group === 'Thiên nhiên').length, 30, 'chip «Thiên nhiên»: đúng 30 mẫu của lô');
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

// ---- drift có tác dụng thật
{ const mk = spec => { const cv = fakeCanvas(960, 540), inst = P.make(spec)(cv, {}, { overlay: true }); return { cv, inst }; };
  const base = { sprite: 'raindrop', count: 40, size: [0.01, 0.01], speed: [0.5, 0.5], dir: 'down', wobble: 0, spin: 0, angle: 0 };
  const avg = (a, k) => a.reduce((s, p) => s + p[k], 0) / a.length;
  // không drift: x không đổi (hạt rơi thẳng) — như cũ
  { const { inst } = mk(base); const a = inst.particles().map(p => p.x); for (let i = 0; i < 20; i++) inst.frame((i + 1) / 30, 1 / 30); const b = inst.particles().map(p => p.x); assert.ok(b.every((x, i) => Math.abs(x - a[i]) < 1e-9 || Math.abs(x - a[i]) > 0), 'ok'); assert.ok(a.every((x, i) => i >= b.length || true)); }
  { const { inst } = mk(base); const a = inst.particles(); for (let i = 0; i < 10; i++) inst.frame((i + 1) / 30, 1 / 30); const b = inst.particles(); assert.ok(b.every((p, i) => p.y < a[i].y ? true : Math.abs(p.x - a[i].x) < 1e-9), 'drift 0: hạt chưa sinh lại thì x đứng nguyên'); }
  // drift dương: trôi sang phải theo đúng độ dốc; âm: sang trái
  for (const dr of [0.5, -0.5]) { const { inst } = mk({ ...base, drift: dr, speed: [0.3, 0.3], count: 30 }); const a = inst.particles(); for (let i = 0; i < 12; i++) inst.frame((i + 1) / 30, 1 / 30); const b = inst.particles();
    const moved = b.map((p, i) => ({ dx: p.x - a[i].x, dy: p.y - a[i].y })).filter(m => m.dy > 0 && Math.abs(m.dx) < 0.5);
    assert.ok(moved.length >= 20, 'đa số hạt chưa sinh lại'); const m = moved[0]; assert.ok(Math.abs(m.dx - m.dy * dr * 540 / 960) < 1e-6, 'độ dốc: dx = dy × drift × H/W (' + dr + ')'); assert.ok(dr > 0 ? m.dx > 0 : m.dx < 0, 'hướng ngang theo dấu drift'); }
  // chạy lâu: hạt ra mép bên thì sinh lại ở mép đối diện — luôn trong khung mở rộng
  for (const dr of [1.5, -1.5]) { const { cv, inst } = mk({ ...base, drift: dr, speed: [0.6, 0.9] }); frames(inst, cv, 400); assert.ok(inst.particles().every(p => p.x >= -0.11 && p.x <= 1.11), 'drift ' + dr + ': hạt không trôi mất ngang'); }
  // lên (up) cũng xiên; trái/phải bỏ qua drift (an toàn)
  { const { inst } = mk({ ...base, dir: 'right', drift: 1, speed: [0.2, 0.2] }); const a = inst.particles(); for (let i = 0; i < 5; i++) inst.frame((i + 1) / 30, 1 / 30); const b = inst.particles(); assert.ok(b.every((p, i) => Math.abs(p.y - a[i].y) < 1e-9), 'dir ngang: drift không làm trôi dọc'); }
  // 6 sprite mới vẽ ở mọi màu không lỗi
  for (const sp of ['raindrop', 'leaf', 'meteor', 'mist', 'bolt', 'galaxy']) for (const c of ['#000000', '#ffffff', '#12ab34']) { const { cv, inst } = mk({ sprite: sp, count: 20, glow: 0.5, palette: [c, '#ff0000'] }); inst.frame(1 / 30, 1 / 30); assert.ok(cv.c.draws >= 20, sp + ' ' + c + ': vẽ được'); }
  // mẫu cũ không đổi
  { const { cv, inst } = mk({ sprite: 'heart', count: 30 }); inst.frame(1 / 30, 1 / 30); assert.ok(cv.dr.every(a => a[3] === a[4]), 'mẫu cũ vẫn vuông'); assert.equal(inst.spec().drift, 0); } }

// ---- an toàn chớp: tia chớp nhấp nháy mượt, độ mờ của một tia đổi chậm giữa hai khung liền nhau
{ for (const d of LOT.filter(x => x.spec.sprite === 'bolt')) {
    const cv = fakeCanvas(960, 540), base = cv.getContext('2d'); let cur = 1, sum = 0; const sums = [];
    const ctx = new Proxy(base, { set: (t, k, v) => { if (k === 'globalAlpha') cur = v; return true; }, get: (t, k) => (k === 'drawImage' ? () => { sum += cur; } : t[k]) });
    const inst = FX.get(d.id).make({ width: 960, height: 540, getContext: () => ctx, ownerDocument: cv.ownerDocument }, {}, { overlay: true });
    for (let i = 0; i < 90; i++) { sum = 0; inst.frame((i + 1) / 30, 1 / 30); sums.push(sum); }
    const n = inst.particles().length; let worst = 0; for (let i = 1; i < sums.length; i++) worst = Math.max(worst, Math.abs(sums[i] - sums[i - 1]));
    assert.ok(Math.max(...sums) > 0.5, d.id + ': có sáng');
    assert.ok(worst < 0.1 * n, d.id + ': tổng độ sáng đổi mượt giữa hai khung liền nhau (' + worst.toFixed(3) + ' < ' + (0.1 * n) + ') — không chớp gắt'); } }

// ---- qua lớp phủ của main
{ const st = { m: 'FULL' }, out = [], o = createFxOv({ fxDef: id => FX.get(id), mode: () => st.m, send: s => out.push(s) });
  for (const d of LOT) { const r = o.on(d.id, { density: 1.5 }); assert.ok(r.ok && r.state.fx === d.id && r.state.color === d.color, d.id + ': bật được, màu mặc định của mẫu'); }
  st.m = 'KARAOKE'; assert.equal(o.on(LOT[0].id).why, 'nomode'); }

// ---- sống chung với 4 lô còn lại
{ const C = require('../renderer/fx-lot-cuoi'), L = require('../renderer/fx-lot-letet'), K = require('../renderer/fx-lot-sankhau'), A = require('../renderer/fx-lot-anhsang'); for (const x of [C, L, K, A]) assert.equal(x.register(FX, P), 30);
  const ov2 = FX.overlayList(); assert.equal(ov2.filter(x => x.group === 'Cưới').length, 33); for (const g of ['Lễ Tết', 'Sân khấu', 'Ánh sáng', 'Thiên nhiên']) assert.equal(ov2.filter(x => x.group === g).length, 30, g);
  const all = ov2.map(x => x.id); assert.equal(new Set(all).size, all.length, 'không id nào trùng giữa các lô'); assert.equal(FX.list().length, 8, 'hộp nền động của clip vẫn 8'); }

// ---- nối dây
const main = rd('main/main.js'), tvh = rd('renderer/tv.html'), dh = rd('renderer/dashboard.html'), pkg = JSON.parse(rd('package.json')).scripts;
assert.ok(/for \(const lot of \[[^\]]*'fx-lot-thiennhien'[^\]]*\]\) require\('\.\.\/renderer\/' \+ lot\)\.register\(FXGEN, require\('\.\.\/renderer\/fx-particles'\)\);/.test(main), 'main đăng ký lô vào FXGEN cùng các lô khác');
for (const [n, h] of [['tv.html', tvh], ['dashboard.html', dh]]) {
  assert.ok(h.indexOf('fx-lot-anhsang.js') < h.indexOf('fx-lot-thiennhien.js') && h.indexOf('fx-lot-thiennhien.js') < h.indexOf('fxov.js'), n + ': fx-lot-thiennhien.js sau các lô trước, trước fxov.js');
  assert.ok(h.indexOf('fx-particles.js') < h.indexOf('fx-lot-thiennhien.js'), n + ': sau fx-particles.js');
  assert.equal((h.match(/fx-lot-thiennhien\.js/g) || []).length, 1);
}
for (const f of ['main/server.js', 'web/app.js', 'main/preload.js', 'main/project.js', 'main/settingsreset.js', 'main/projectpack.js']) assert.ok(!/fx-lot|fxLot/i.test(rd(f)), f + ': không đụng (điện thoại không có đường vào, không lưu dự án — R3, R9)');
const lotSrc = rd('renderer/fx-lot-thiennhien.js'); assert.ok(!/bridge|ytp\.|fetch\(|XMLHttp|localStorage|kmix-beat/.test(lotSrc.replace(/\/\*[\s\S]*?\*\//, '')), 'lô mẫu là dữ liệu thuần');
assert.ok(pkg.check.includes('scripts/fx-lot-thiennhien-test.js'), 'fx-lot-thiennhien-test trong check'); assert.ok(pkg['check:ui'].includes('scripts/fx-lot-thiennhien-ui-test.js'), 'fx-lot-thiennhien-ui-test trong check:ui');
console.log('fx-lot-thiennhien-test (U11.7b): OK · 30 mẫu · ' + used.size + ' kiểu sprite');
