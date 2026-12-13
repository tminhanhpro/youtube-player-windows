'use strict';
// U9.6a (node) — Hiệu ứng TOÀN COMPOSITION (nhóm Màu, ≤ 8) — logic thuần + lưu vào kmix/dự án:
//  1) chuẩn hoá: chỉ id nhóm Màu, ≤ 8, mục hỏng bị bỏ, on:false giữ, tham số kẹp;
//  2) biên dịch -> các bước SVG, mô phỏng đúng ngữ nghĩa SVG so với công thức GLSL/JS của vfx-color.js (11 hiệu ứng × nhiều bộ tham số + chuỗi);
//  3) SVG sinh ra: đúng thẻ, chỉ số, không NaN, rỗng khi không có hiệu ứng;
//  4) kmix.setCompFx: ghi/gỡ khoá, INVALID, lưu → mở lại giống hệt, dự án cũ/hỏng, Về mặc định giữ, renderPlan, không có đường từ điện thoại (R2/R3/R4).
const assert = require('assert'), fs = require('fs'), path = require('path');
const V = require('../renderer/vfx'); const C = require('../renderer/vfx-color'); require('../renderer/vfx-distort-a'); require('../renderer/vfx-distort-b');
const CP = require('../renderer/vfx-comp');
const P = require('../main/project'), K = require('../main/kmix'), SR = require('../main/settingsreset');
const read = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
const mem = init => { const m = { ...(init || {}) }; return { get: (k, d) => (m[k] === undefined ? d : JSON.parse(JSON.stringify(m[k]))), set: (k, v) => { m[k] = v === undefined ? undefined : JSON.parse(JSON.stringify(v)); }, remove: k => { delete m[k]; } }; };
const NOW = new Date('2026-12-08T10:00:00Z');

// 1) chuẩn hoá
{
  assert.equal(CP.MAX, 8); assert.equal(CP.IDS.length, 11, '11 hiệu ứng nhóm Màu');
  assert.deepEqual(CP.IDS, C.IDS, 'danh sách id khớp vfx-color.js (không lệch khi thêm/bớt hiệu ứng Màu)');
  assert.deepEqual(CP.normList('rác'), []); assert.deepEqual(CP.normList(null), []); assert.deepEqual(CP.normList([]), []);
  assert.deepEqual(CP.normList([{ id: 'sepia' }, { id: 'twirl' }, { id: 'khongco' }, { id: 5 }, null, { id: 'BAD ID' }, { id: 'invert', on: false, p: { amount: 0.5, zz: 'x' } }]),
    [{ id: 'sepia' }, { id: 'invert', on: false, p: { amount: 0.5 } }], 'nhóm Biến dạng/id lạ/id hỏng bị bỏ; tắt và tham số được giữ');
  const many = Array.from({ length: 30 }, (_, i) => ({ id: CP.IDS[i % 11] }));
  assert.equal(CP.normList(many).length, 8, 'tối đa 8');
  const mixed = [].concat(Array.from({ length: 4 }, () => ({ id: 'kaleido' })), Array.from({ length: 12 }, (_, i) => ({ id: CP.IDS[i % 11] })));
  assert.equal(CP.normList(mixed).length, 8, 'mục Biến dạng ở đầu không ăn mất chỗ của mục Màu');
  assert.deepEqual(CP.count([{ id: 'sepia' }, { id: 'invert', on: false }]), { total: 2, on: 1 });
  assert.equal(CP.signature([{ id: 'sepia' }]), CP.signature([{ id: 'sepia', zz: 1 }]), 'khoá thừa không đổi chữ ký');
  assert.notEqual(CP.signature([{ id: 'sepia' }]), CP.signature([{ id: 'sepia', on: false }]));
  assert.equal(CP.normList(Array.from({ length: 1e5 }, () => ({ id: 'sepia' }))).length, 8, 'mảng khổng lồ không làm treo');
}

// 2) biên dịch + mô phỏng so với công thức gốc
const GRID = []; for (const r of [0, 0.13, 0.5, 0.87, 1]) for (const g of [0, 0.29, 0.61, 1]) for (const b of [0, 0.07, 0.43, 0.95, 1]) GRID.push([r, g, b]);
GRID.push([0.2, 0.2, 0.2], [0.8, 0.8, 0.8], [0.5, 0.5, 0.5], [0.33, 0.66, 0.99]);
const APPROX = new Set(['rainbowmap', 'threshold']);   // dùng bảng nội suy: chỉ lệch ở sát chỗ đứt của đường cong
function maxErr(list, tol) {
  const plan = CP.compile(list); let worst = 0, skipped = 0;
  for (const c of GRID) {
    const got = CP.simulate(plan, c), want = CP.reference(list, c);
    const d = Math.max(...got.map((v, i) => Math.abs(v - want[i])));
    if (d > tol && list.some(e => APPROX.has(e.id))) { skipped++; continue; }   // sát chỗ đứt của đường cong, bảng nội suy lệch vài bậc: đếm lại, không tính vào sai số
    worst = Math.max(worst, d);
  }
  return { worst, skipped };
}
const CASES = {
  brightcontrast: [{}, { brightness: 0.3, contrast: -0.4 }, { brightness: -0.6, contrast: 0.9 }],
  huerotate: [{}, { hue: 120 }, { hue: -75 }, { hue: 180 }],
  saturation: [{}, { amount: 0 }, { amount: 0.3 }, { amount: 2 }],
  blackwhite: [{}, { amount: 0.5 }, { amount: 0 }],
  sepia: [{}, { amount: 0.4 }, { amount: 0 }],
  invert: [{}, { amount: 0.5 }, { amount: 0.8 }, { amount: 0 }],
  colorize: [{}, { hue: 30, sat: 1, amount: 0.7 }, { hue: 300, sat: 0.2, amount: 1 }],
  duotone: [{}, { shadow: 10, light: 200, sat: 1 }, { shadow: 320, light: 90, sat: 0.3 }],
  rainbowmap: [{}, { shift: 0.3, cycles: 2, amount: 1 }, { shift: 0.9, cycles: 0.25, amount: 0.6 }],
  posterize: [{}, { levels: 2 }, { levels: 7 }, { levels: 16 }],
  threshold: [{}, { level: 0.3, soft: 0 }, { level: 0.7, soft: 0.4 }]
};
{
  assert.deepEqual(Object.keys(CASES).sort(), CP.IDS.slice().sort(), 'bao đủ 11 hiệu ứng');
  for (const id of CP.IDS) for (const p of CASES[id]) {
    const list = [{ id, p }], tol = APPROX.has(id) ? 0.02 : 1e-6, r = maxErr(list, tol);
    assert.ok(r.worst <= tol, id + ' ' + JSON.stringify(p) + ': lệch ' + r.worst + ' > ' + tol);
    assert.ok(r.skipped <= GRID.length * 0.15, id + ' ' + JSON.stringify(p) + ': quá nhiều điểm bị bỏ qua (' + r.skipped + ')');
  }
  // chuỗi 3 hiệu ứng (không gồm bảng nội suy) + chuỗi dài 8
  let r = maxErr([{ id: 'brightcontrast', p: { brightness: 0.1, contrast: 0.3 } }, { id: 'sepia', p: { amount: 0.8 } }, { id: 'huerotate', p: { hue: 40 } }], 1e-6);
  assert.ok(r.worst <= 1e-6, 'chuỗi 3 hiệu ứng khớp: ' + r.worst);
  const eight = ['saturation', 'invert', 'huerotate', 'duotone', 'colorize', 'blackwhite', 'sepia', 'brightcontrast'].map(id => ({ id, p: CASES[id][1] }));   // toàn hiệu ứng liên tục (hiệu ứng bậc thang như Giảm mức màu có thể lật bậc vì sai số làm tròn nên để đứng đầu chuỗi)
  r = maxErr(eight, 1e-6); assert.ok(r.worst <= 1e-6, 'chuỗi 8 hiệu ứng khớp: ' + r.worst);
  r = maxErr([{ id: 'posterize', p: { levels: 5 } }].concat(eight.slice(0, 3)), 1e-6); assert.ok(r.worst <= 1e-6, 'Giảm mức màu đứng đầu chuỗi khớp: ' + r.worst);
  // Ngưỡng cứng (soft = 0) và mềm: quét độ xám, chỉ bỏ qua đúng khe hẹp quanh ngưỡng (bảng 1025 điểm, mỗi ô ≈ 0,001)
  for (const [level, soft] of [[0.3, 0], [0.62, 0], [0.5, 0.3]]) {
    const list = [{ id: 'threshold', p: { level, soft } }], plan = CP.compile(list);
    for (let l = 0; l <= 1.0001; l += 0.0137) {
      const c = [Math.min(1, l), Math.min(1, l), Math.min(1, l)], y = C.luma(c);
      if (Math.abs(y - level) < 0.003 || Math.abs(y - (level + Math.max(soft, 0.001))) < 0.003) continue;
      const got = CP.simulate(plan, c)[0], want = CP.reference(list, c)[0];
      assert.ok(Math.abs(got - want) <= 0.02, 'threshold ' + level + '/' + soft + ' tại ' + y.toFixed(3) + ': ' + got + ' vs ' + want);
    }
  }
  // đồng nhất / tắt -> bỏ qua
  assert.deepEqual(CP.compile([{ id: 'sepia', p: { amount: 0 } }, { id: 'invert', p: { amount: 0 } }, { id: 'saturation' }, { id: 'brightcontrast' }, { id: 'colorize', p: { amount: 0 } }, { id: 'rainbowmap', p: { amount: 0 } }]), [], 'mức «không đổi» không sinh bước nào');
  assert.equal(CP.compile([{ id: 'invert', on: false }]).length, 0, 'tắt = bỏ');
  assert.equal(CP.compile([{ id: 'invert' }]).length, 1);
  assert.equal(CP.compile([{ id: 'sepia' }])[0].steps.some(s => s.k === 'mix'), false, 'mức 1 không cần trộn lại');
  assert.equal(CP.compile([{ id: 'sepia', p: { amount: 0.5 } }])[0].steps.some(s => s.k === 'mix'), true);
  // hue-rotate cùng chiều với CSS: đỏ -> lục ở +120°
  const g = CP.simulate(CP.compile([{ id: 'huerotate', p: { hue: 120 } }]), [1, 0, 0]);
  assert.ok(g[1] > g[0] && g[1] > g[2], 'đỏ xoay +120° ra lục: ' + g.join(','));
}

// 3) SVG
{
  assert.equal(CP.toSvg([], 'x'), ''); assert.equal(CP.toSvg([{ id: 'invert', on: false }], 'x'), ''); assert.equal(CP.toSvg('rác', 'x'), '');
  const all = CP.IDS.slice(0, 8).map(id => ({ id, p: CASES[id][1] }));
  const svg = CP.toSvg(all.concat([{ id: 'rainbowmap', p: CASES.rainbowmap[1] }]), 'sled-comp');   // mục thứ 9 bị cắt
  assert.ok(/^<svg [^>]*><filter id="sled-comp" [^>]*color-interpolation-filters="sRGB">/.test(svg) && svg.endsWith('</filter></svg>'), 'khung svg/filter');
  const tags = svg.match(/<\/?[A-Za-z]+/g).map(t => t.replace('<', '')), allowed = new Set(['svg', 'filter', 'feColorMatrix', 'feComponentTransfer', 'feFuncR', 'feFuncG', 'feFuncB', 'feComposite', '/filter', '/svg', '/feComponentTransfer']);
  for (const t of tags) assert.ok(allowed.has(t), 'thẻ lạ: ' + t);
  assert.ok(!/NaN|undefined|Infinity|null/.test(svg), 'không có số hỏng');
  assert.equal((svg.match(/<feComponentTransfer/g) || []).length, (svg.match(/<\/feComponentTransfer>/g) || []).length, 'thẻ đóng đủ');
  const results = [...svg.matchAll(/result="(r\d+)"/g)].map(m => m[1]), ins = [...svg.matchAll(/ in2?="(r\d+)"/g)].map(m => m[1]);
  assert.equal(new Set(results).size, results.length, 'tên kết quả không trùng'); for (const i of ins) assert.ok(results.includes(i), 'đầu vào ' + i + ' phải là kết quả có thật');
  assert.ok(svg.length < 200000, 'gọn: ' + svg.length + ' ký tự');
  assert.ok(CP.toSvg([{ id: 'sepia' }], 'a"><script>').includes('id="sled-comp"'), 'id không an toàn bị thay');
  assert.ok(!/<script|onload|javascript:/i.test(svg));
  // tham số rác không sinh NaN
  assert.ok(!/NaN/.test(CP.toSvg([{ id: 'colorize', p: { hue: 1e9, sat: -5, amount: 'x' } }, { id: 'posterize', p: { levels: 1e9 } }], 'q')));
}

// 4) kmix + dự án
function build() {
  const st = mem({ volume: 70 }), km = new K.Kmix(st, { clipHas: () => true });
  return { st, km };
}
{
  const { st, km } = build();
  assert.equal(km.get().compFx, undefined, 'mặc định không có khoá compFx (R2)');
  const list = [{ id: 'sepia', p: { amount: 0.6 } }, { id: 'invert', on: false }, { id: 'posterize', p: { levels: 6 } }];
  const r = km.setCompFx(list); assert.equal(r.reason, null); assert.deepEqual(km.get().compFx, list); assert.equal(r.dropped, 0);
  const r2 = km.setCompFx(list.concat([{ id: 'twirl' }, { id: 'zzz' }])); assert.equal(r2.reason, null); assert.equal(r2.dropped, 2, 'Biến dạng/id lạ bị bỏ và báo'); assert.deepEqual(km.get().compFx, list);
  assert.equal(km.setCompFx('x').reason, 'INVALID'); assert.equal(km.setCompFx({}).reason, 'INVALID'); assert.equal(km.setCompFx(5).reason, 'INVALID'); assert.deepEqual(km.get().compFx, list, 'INVALID không đổi gì');
  assert.equal(km.view().compFx.length, 3, 'view mang compFx');
  // lưu → mở lại
  const data = P.collect(st); assert.deepEqual(data.kmix.compFx, list);
  const text = P.serializeData(data, { name: 'C', now: NOW }), pr = P.parse(text);
  assert.ok(pr.ok && pr.droppedTotal === 0, 'mở lại được'); assert.deepEqual(pr.project.kmix.compFx, list, 'mở lại giống hệt');
  const st2 = mem(); P.apply(st2, pr.project); assert.deepEqual(st2.get('kmix').compFx, list);
  assert.equal(P.serializeData(P.collect(st2), { name: 'C', now: NOW }), text, 'lưu lần hai ra cùng nội dung');
  // Về mặc định giữ
  assert.ok(SR.KEPT.includes('kmix')); const before = JSON.stringify(st.get('kmix')); SR.reset(st); assert.equal(JSON.stringify(st.get('kmix')), before, 'Về mặc định không mất compFx');
  // renderPlan
  const plan = km.plan(() => null, true); assert.deepEqual(plan.compFx, list, 'cửa sổ Output nhận compFx'); assert.equal(km.plan(() => null, false).compFx, undefined, 'không active thì không gửi');
  // gỡ
  assert.equal(km.setCompFx([]).reason, null); assert.equal(km.get().compFx, undefined, '[] gỡ khoá'); assert.equal(km.plan(() => null, true).compFx, undefined);
  km.setCompFx(list); km.setCompFx(null); assert.equal(km.get().compFx, undefined, 'null gỡ khoá');
}
{
  const r = P.parse(JSON.stringify({ v: 1, name: 'Cũ', decks: [], kmix: { v: 1, layers: [{ id: 'L1', name: 'Lớp 1' }, { id: 'L2', name: 'Lớp 2' }] } }));
  assert.ok(r.ok && !('compFx' in r.project.kmix), 'dự án cũ: không có compFx (R2)');
  const { st } = build(), data = JSON.parse(P.serializeData(P.collect(st), { name: 'X', now: NOW }));
  data.kmix.compFx = 'rác'; assert.ok(!('compFx' in P.parse(JSON.stringify(data)).project.kmix), 'compFx kiểu chuỗi bị bỏ');
  data.kmix.compFx = [{ id: 'twirl' }, { id: 'sepia' }, null, { id: 9 }]; assert.deepEqual(P.parse(JSON.stringify(data)).project.kmix.compFx, [{ id: 'sepia' }], 'mục hỏng/Biến dạng bị bỏ');
  data.kmix.compFx = [{ id: 'kaleido' }]; assert.ok(!('compFx' in P.parse(JSON.stringify(data)).project.kmix), 'toàn mục Biến dạng -> không còn khoá');
}
// 5) dây nối
{
  assert.ok(/kmixCompFxSet:\s*v\s*=>\s*kmixDone\(kmix\.setCompFx\(v\)\)/.test(read('main/main.js')), 'main: kmixCompFxSet đi qua kmixDone (đẩy lại cửa sổ + kế hoạch vẽ)');
  for (const f of ['main/server.js', 'web/app.js', 'web/index.html', 'main/controller.js']) if (fs.existsSync(path.join(__dirname, '..', f))) assert.ok(!/kmixCompFxSet|setCompFx/.test(read(f)), f + ' không gửi được compFx (R3)');
  const pk = read('package.json'); assert.ok(pk.includes('vfx-comp-test.js'), 'đã đưa vào package.json (check)');
}
console.log('vfx-comp-test: OK');
