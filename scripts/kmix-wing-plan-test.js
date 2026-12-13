'use strict';
// U5.1 (node) — CHẾ ĐỘ CÁNH GÀ: dữ liệu + quy tắc thuần (main/kmix.js):
//  - dữ liệu: lớp có `role` ('main'|'wing') hoặc không có (= lớp thường, R2); kmix có `wingMode` ('duplicate'|'split') hoặc không có (= độc lập, R2);
//    giá trị lạ -> về mặc định khi đọc (R4), -> INVALID và KHÔNG đổi gì khi ghi; lớp khoá -> LOCKED; nhân bản mang theo role;
//  - wingPlan: độc lập (mỗi cánh một clip riêng) / nhân đôi (một clip cho mọi cánh) / chia (một clip chia ngang N lát, chung một bộ giải mã);
//  - đổi chế độ KHÔNG mất ô/Mapping/lớp, KHÔNG tự phát, KHÔNG đổi phần đang chạy; hàm không sửa state.
const assert = require('assert'), fs = require('fs'), path = require('path');
const K = require('../main/kmix');
const { Kmix } = K;
const read = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
const mem = () => { const m = {}; return { get: (k, d) => (m[k] === undefined ? d : m[k]), set: (k, v) => { m[k] = JSON.parse(JSON.stringify(v)); }, raw: m }; };
const CLIPS = new Set(['a', 'b', 'c', 'd', 'e', 'f']);
const make = () => { const store = mem(); return { store, km: new Kmix(store, { clipHas: id => CLIPS.has(id) }) }; };
const lid = (km, L) => km.get().layers[L].id;
const J = x => JSON.parse(JSON.stringify(x));

// ---------------------------------------------------------------- dữ liệu: role
{
  const { km } = make(), L0 = lid(km, 0), L1 = lid(km, 1);
  assert.ok(!('role' in km.get().layers[0]), 'lớp mới KHÔNG có role (R2: lớp thường như cũ)');
  assert.ok(!('wingMode' in km.get()), 'chưa chọn chế độ cánh gà -> không có khoá wingMode (độc lập như cũ)');
  assert.equal(km.layerSet(L0, { role: 'wing' }).layer.role, 'wing'); assert.equal(km.get().layers[0].role, 'wing', 'đã lưu');
  assert.equal(km.layerSet(L1, { role: 'main' }).layer.role, 'main');
  assert.equal(km.layerSet(L0, { role: 'normal' }).reason, null); assert.ok(!('role' in km.get().layers[0]), "'normal' = gỡ khoá khỏi dữ liệu");
  // sai: INVALID và không đổi gì
  km.layerSet(L0, { role: 'wing' });
  for (const bad of ['', 'WING', 'wings', 'left', 5, null, true, [], {}]) {
    assert.equal(km.layerSet(L0, { role: bad }).reason, 'INVALID', 'role lạ: ' + JSON.stringify(bad));
    assert.equal(km.get().layers[0].role, 'wing', 'giá trị sai không đổi gì');
  }
  // lớp khoá
  km.layerLock(L0, true); assert.equal(km.layerSet(L0, { role: 'normal' }).reason, 'LOCKED'); assert.equal(km.get().layers[0].role, 'wing'); km.layerLock(L0, false);
  // nhân bản mang theo role (không phải chung đối tượng — role là chuỗi), id khác
  const d = km.layerDuplicate(L0); assert.equal(d.reason, null); assert.equal(km.get().layers[1].role, 'wing'); assert.notEqual(km.get().layers[1].id, L0);
  // đọc dữ liệu lạ
  const raw = km.get(); raw.layers[0].role = 'zzz'; raw.layers[1].role = 'main'; raw.layers[2].role = 'normal'; raw.layers[3].role = 7;
  const san = K.sanitize(raw);
  assert.ok(!('role' in san.layers[0]), 'role lạ -> lớp thường'); assert.equal(san.layers[1].role, 'main');
  assert.ok(!('role' in san.layers[2]), "'normal' không được ghi"); assert.ok(!('role' in san.layers[3]), 'role không phải chuỗi -> bỏ');
  // dữ liệu cũ (không có role/wingMode) mở bình thường, không thêm khoá
  const old = J(km.get()); for (const l of old.layers) delete l.role; delete old.wingMode;
  const o2 = K.sanitize(old); assert.ok(o2.layers.every(l => !('role' in l)) && !('wingMode' in o2), 'dự án cũ giữ nguyên (R2)');
}

// ---------------------------------------------------------------- dữ liệu: wingMode
{
  const { km } = make();
  assert.equal(km.setWingMode('duplicate').wingMode, 'duplicate'); assert.equal(km.get().wingMode, 'duplicate');
  assert.equal(km.setWingMode('split').reason, null); assert.equal(km.get().wingMode, 'split');
  assert.equal(km.setWingMode('independent').reason, null); assert.ok(!('wingMode' in km.get()), "'independent' = gỡ khoá khỏi dữ liệu");
  km.setWingMode('split');
  for (const bad of ['', 'Split', 'dup', 5, null, undefined, [], {}]) { assert.equal(km.setWingMode(bad).reason, 'INVALID', 'wingMode lạ: ' + JSON.stringify(bad)); assert.equal(km.get().wingMode, 'split'); }
  const raw = km.get(); raw.wingMode = 'zzz'; assert.ok(!('wingMode' in K.sanitize(raw)), 'wingMode lạ khi đọc -> độc lập');
  raw.wingMode = 'duplicate'; assert.equal(K.sanitize(raw).wingMode, 'duplicate');
  assert.deepEqual(K.WING_MODES, ['independent', 'duplicate', 'split']); assert.deepEqual(K.ROLES, ['normal', 'main', 'wing']);
}

// ---------------------------------------------------------------- wingPlan (hàm thuần)
const L = (id, role, extra) => ({ id, name: id, zoneId: '', alpha: 1, blend: 'normal', hidden: false, solo: false, bus: 'T', locked: false, ...(role ? { role } : {}), ...(extra || {}) });
const st = (layers, wingMode) => ({ layers, ...(wingMode ? { wingMode } : {}) });
const R = (...pairs) => pairs.map(([layerId, clipId]) => ({ layerId, clipId }));
{
  // không có cánh / không có state
  for (const s of [st([L('lA'), L('lB')]), st([]), null, undefined, {}]) {
    const p = K.wingPlan(s, R(['lA', 'a']));
    assert.equal(p.count, 0); assert.deepEqual(p.wings, []); assert.equal(p.decoders, 0); assert.equal(p.shared, false); assert.equal(p.sourceLayerId, null);
  }
  const layers = [L('lMain', 'main'), L('lW1', 'wing'), L('lMid'), L('lW2', 'wing'), L('lW3', 'wing')];
  const run = R(['lMain', 'a'], ['lW1', 'b'], ['lMid', 'c'], ['lW3', 'd']);   // cánh 2 chưa chạy gì

  // độc lập (mặc định, không ghi wingMode) = mỗi cánh một clip riêng, cả khung
  const p0 = K.wingPlan(st(layers), run);
  assert.equal(p0.mode, 'independent'); assert.equal(p0.count, 3); assert.deepEqual(p0.mainIds, ['lMain']);
  assert.deepEqual(p0.wings.map(w => [w.layerId, w.index, w.order, w.clipId]), [['lW1', 1, 0, 'b'], ['lW2', 3, 1, null], ['lW3', 4, 2, 'd']], 'theo thứ tự lớp; lớp thường/main không phải cánh');
  assert.ok(p0.wings.every(w => w.src.x === 0 && w.src.y === 0 && w.src.w === 1 && w.src.h === 1), 'độc lập: cả clip');
  assert.equal(p0.decoders, 2, 'độc lập: mỗi cánh có clip = một bộ giải mã'); assert.equal(p0.shared, false); assert.equal(p0.sourceLayerId, null);
  assert.deepEqual(K.wingPlan(st(layers, 'independent'), run), p0, "wingMode 'independent' viết rõ = không viết");

  // nhân đôi: một clip (của cánh đầu tiên có clip) cho MỌI cánh, cả khung
  const pd = K.wingPlan(st(layers, 'duplicate'), run);
  assert.equal(pd.mode, 'duplicate'); assert.deepEqual(pd.wings.map(w => w.clipId), ['b', 'b', 'b']); assert.equal(pd.sourceLayerId, 'lW1');
  assert.ok(pd.wings.every(w => w.src.w === 1 && w.src.x === 0), 'nhân đôi: cả clip ở từng cánh');
  assert.equal(pd.decoders, 1, 'nhân đôi: chung MỘT bộ giải mã'); assert.equal(pd.shared, true);

  // chia: 3 cánh -> 3 lát ngang bằng nhau, cánh 1 nhận 1/3 đầu
  const ps = K.wingPlan(st(layers, 'split'), run);
  assert.deepEqual(ps.wings.map(w => w.clipId), ['b', 'b', 'b']);
  assert.deepEqual(ps.wings.map(w => w.src.x), [0, 0.333333, 0.666667]); assert.ok(ps.wings.every(w => w.src.w === 0.333333 && w.src.y === 0 && w.src.h === 1));
  assert.ok(Math.abs(ps.wings[2].src.x + ps.wings[2].src.w - 1) < 1e-5, 'lát cuối chạm mép phải clip');
  assert.equal(ps.decoders, 1); assert.equal(ps.shared, true); assert.equal(ps.sourceLayerId, 'lW1');

  // chia 2 cánh: nửa trái / nửa phải
  const p2 = K.wingPlan(st([L('x', 'wing'), L('y', 'wing')], 'split'), R(['x', 'a']));
  assert.deepEqual(p2.wings.map(w => [w.src.x, w.src.w]), [[0, 0.5], [0.5, 0.5]]);
  // một cánh duy nhất: chia = cả clip, không "chung" với ai
  const p1 = K.wingPlan(st([L('x', 'wing')], 'split'), R(['x', 'a']));
  assert.deepEqual(p1.wings[0].src, { x: 0, y: 0, w: 1, h: 1 }); assert.equal(p1.shared, false); assert.equal(p1.decoders, 1);

  // nguồn = cánh đầu tiên CÓ clip (cánh đầu trống thì lấy cánh sau)
  const pl = K.wingPlan(st([L('x', 'wing'), L('y', 'wing')], 'duplicate'), R(['y', 'e']));
  assert.equal(pl.sourceLayerId, 'y'); assert.deepEqual(pl.wings.map(w => w.clipId), ['e', 'e']);
  // chưa chạy gì: mọi cánh rỗng, không bộ giải mã
  for (const m of ['independent', 'duplicate', 'split']) {
    const pe = K.wingPlan(st([L('x', 'wing'), L('y', 'wing')], m), []);
    assert.ok(pe.wings.every(w => w.clipId === null), m + ': chưa chạy -> cánh rỗng'); assert.equal(pe.decoders, 0); assert.equal(pe.shared, false); assert.equal(pe.sourceLayerId, null);
  }
  // clip chạy ở lớp THƯỜNG không làm nguồn cho cánh
  const pn = K.wingPlan(st([L('n'), L('x', 'wing'), L('y', 'wing')], 'duplicate'), R(['n', 'a']));
  assert.ok(pn.wings.every(w => w.clipId === null), 'lớp thường không phải nguồn của cánh');

  // cánh ẩn / khoá vẫn giữ lát của mình (lát không xê dịch)
  const hid = K.wingPlan(st([L('x', 'wing'), L('y', 'wing', { hidden: true }), L('z', 'wing', { locked: true })], 'split'), R(['x', 'a']));
  assert.deepEqual(hid.wings.map(w => w.src.x), [0, 0.333333, 0.666667], 'ẩn một cánh không làm lát khác xê dịch'); assert.equal(hid.count, 3);

  // số lạ trong running bị bỏ, không ném lỗi
  assert.doesNotThrow(() => K.wingPlan(st([L('x', 'wing')], 'duplicate'), [null, {}, { layerId: 5, clipId: 'a' }, { layerId: 'x' }, { layerId: 'x', clipId: 'a' }]));
  assert.equal(K.wingPlan(st([L('x', 'wing')], 'duplicate'), [null, { layerId: 'x' }, { layerId: 'x', clipId: 'a' }]).wings[0].clipId, 'a');

  // hàm thuần: không sửa state/running
  const s = st(layers, 'split'), r = run.map(x => ({ ...x })), s0 = J(s), r0 = J(r);
  K.wingPlan(s, r); assert.deepEqual(s, s0); assert.deepEqual(r, r0);
}

// ---------------------------------------------------------------- đổi chế độ không mất gì, không tự phát
{
  const { km } = make();
  const ids = [0, 1, 2, 3].map(i => lid(km, i));
  km.layerSet(ids[1], { role: 'wing', alpha: 0.6, zoneId: 'z1', blend: 'screen' }); km.layerSet(ids[2], { role: 'wing', zoneId: 'z2' });
  assert.equal(km.cellSet(null, 1, 0, 'a').reason, null); assert.equal(km.cellSet(null, 2, 0, 'b').reason, null); assert.equal(km.cellSet(null, 0, 1, 'c').reason, null);
  // chưa chạy gì + đổi chế độ -> vẫn không có gì chạy
  km.setWingMode('split'); assert.deepEqual(km.runningList(), [], 'đổi chế độ KHÔNG tự phát');
  assert.equal(km.runCell(1, 0).reason, null);
  const before = J({ layers: km.get().layers, decks: km.get().decks, running: km.runningList() });
  for (const m of ['duplicate', 'split', 'independent', 'split']) {
    km.setWingMode(m);
    const after = J({ layers: km.get().layers, decks: km.get().decks, running: km.runningList() });
    assert.deepEqual(after, before, 'sang ' + m + ': lớp (vùng/độ mờ/blend), ô, phần đang chạy y nguyên');
  }
  // kế hoạch qua Kmix khớp hàm thuần
  km.setWingMode('duplicate');
  const p = km.wingPlan(); assert.equal(p.mode, 'duplicate'); assert.equal(p.sourceLayerId, ids[1]);
  assert.deepEqual(p.wings.map(w => w.clipId), ['a', 'a']);
  // chạy cánh 2 -> không đổi nguồn (cánh đầu có clip vẫn là nguồn)
  km.runCell(2, 0); assert.equal(km.wingPlan().sourceLayerId, ids[1]);
  // renderPlan: chế độ độc lập = đường vẽ cũ (không có `wing`); từ U5.2 nhân đôi/chia mới thêm trường `wing` (sửa có chủ đích bước U5.2 — chi tiết ở kmix-wing-render-test)
  const clipOf = id => ({ id, kind: 'image', url: 'u/' + id });
  km.setWingMode('independent'); const a = J(km.plan(clipOf, true)); km.setWingMode('split'); const b = J(km.plan(clipOf, true));
  assert.ok(a.layers.every(r => !('wing' in r)), 'độc lập: kế hoạch vẽ y như cũ (R1)');
  assert.ok(b.layers.some(r => r.wing), 'chia: có cánh dùng chung giải mã (U5.2)');
  // xoá lớp cánh -> kế hoạch bỏ cánh đó, không lỗi
  km.layerRemove(ids[2]); assert.equal(km.wingPlan().count, 1);
}

// ---------------------------------------------------------------- dự án / cài đặt (R2)
{
  const P = require('../main/project'), src = read('main/project.js'), reset = read('main/settingsreset.js');
  assert.ok(/K\.sanitize\(raw\.kmix/.test(src), 'dự án đọc kmix qua K.sanitize -> role/wingMode đi theo dự án');
  assert.ok(/KEPT = \[[^\]]*'kmix'/.test(reset), 'Về mặc định KHÔNG đụng kmix (role/wingMode giữ nguyên)');
  const { km } = make(); km.layerSet(lid(km, 0), { role: 'wing' }); km.setWingMode('split');
  const back = K.sanitize(J(km.get())); assert.equal(back.layers[0].role, 'wing'); assert.equal(back.wingMode, 'split');
  assert.ok(P && typeof P === 'object');
}

// ---------------------------------------------------------------- mã nguồn / quy trình
{
  const kmix = read('main/kmix.js'), pkg = read('package.json');
  assert.ok(/function wingPlan\(/.test(kmix) && /wingPlan,/.test(kmix), 'có hàm wingPlan và được xuất');
  assert.ok(pkg.includes('node scripts/kmix-wing-plan-test.js'), 'test nằm trong npm run check');
}
console.log('kmix-wing-plan-test OK');
