'use strict';
// U9.2 (node) — nhóm «Màu» của Video FX (renderer/vfx-color.js): 11 hiệu ứng đã đăng ký; công thức tham chiếu CPU kiểm bằng số có đáp án biết trước;
// tham số mặc định / kẹp khoảng; mọi shader giữ alpha; nối dây tv.html. (GPU so với CPU từng điểm ảnh: vfx-color-ui-test.)
const assert = require('assert'), fs = require('fs'), path = require('path');
const V = require('../renderer/vfx'), C = require('../renderer/vfx-color');
const read = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
const A = (id, rgb, p) => C.apply(id, rgb, p);
const near = (a, b, m) => a.length === b.length && a.every((v, i) => Math.abs(v - b[i]) <= (m || 1));

// ---- đăng ký
const WANT = ['brightcontrast', 'huerotate', 'saturation', 'blackwhite', 'sepia', 'invert', 'colorize', 'duotone', 'rainbowmap', 'posterize', 'threshold'];
assert.deepEqual(C.IDS, WANT, '11 hiệu ứng đúng thứ tự'); assert.deepEqual(V.list().map(d => d.id), WANT, 'đã đăng ký đủ vào sổ');
for (const d of V.list()) {
  assert.equal(d.group, 'color'); assert.ok(d.name && d.params.length >= 1 && d.params.length <= 8, d.id); assert.ok(d.animated === false, d.id + ' không cần vẽ liên tục');
  assert.ok(d.glsl.includes('c.a)') || d.glsl.includes(', c.a'), d.id + ': giữ nguyên alpha'); assert.ok(d.glsl.includes('texture(uTex, uv)'), d.id);
  assert.equal(typeof C.ref[d.id], 'function', d.id + ' có bản tham chiếu CPU');
  const f = V.fragSource(d); assert.ok(f.includes(d.glsl)); if (d.lib) assert.ok(f.indexOf(d.lib) < f.indexOf('vec4 fx('), d.id + ': hàm phụ nằm trước fx');
  // mặc định hợp lệ: chạy ref với mặc định không ra NaN
  const out = A(d.id, [200, 100, 50]); assert.ok(out && out.every(v => Number.isInteger(v) && v >= 0 && v <= 255), d.id + ' ' + out);
}
assert.equal(V.register({ id: 'invert', glsl: 'return texture(uTex, uv);' }), false, 'không đăng ký trùng');
assert.equal(V.register({ id: 'tlib', glsl: 'return texture(uTex, uv);', lib: 5 }), false, 'lib không phải chuỗi bị từ chối');
assert.equal(V.register({ id: 'tlib', glsl: 'return texture(uTex, uv);', lib: 'a'.repeat(2001) }), false);

// ---- công thức có đáp án biết trước
assert.deepEqual(A('invert', [255, 0, 0]), [0, 255, 255]); assert.deepEqual(A('invert', [255, 0, 0], { amount: 0 }), [255, 0, 0]); assert.deepEqual(A('invert', [0, 0, 0], { amount: 0.5 }), [128, 128, 128]);
assert.deepEqual(A('brightcontrast', [128, 128, 128], { brightness: 0.2 }), [179, 179, 179]); assert.deepEqual(A('brightcontrast', [191, 191, 191], { contrast: 1 }), [255, 255, 255]);
assert.deepEqual(A('brightcontrast', [10, 200, 90], { contrast: -1 }), [128, 128, 128]); assert.deepEqual(A('brightcontrast', [10, 200, 90]), [10, 200, 90], 'mặc định = giữ nguyên');
assert.ok(near(A('huerotate', [200, 100, 50]), [200, 100, 50], 1), 'xoay 0° giữ nguyên'); assert.ok(near(A('huerotate', [90, 90, 90], { hue: 180 }), [90, 90, 90], 1), 'xám không đổi khi xoay');
{ const g = A('huerotate', [255, 0, 0], { hue: 120 }), b = A('huerotate', [255, 0, 0], { hue: -120 }); assert.ok(g[1] > g[0] && g[1] > g[2], 'xoay +120°: đỏ ngả sang lục (như CSS hue-rotate): ' + g); assert.ok(b[2] > b[0] && b[2] > b[1], 'xoay −120°: đỏ ngả sang lam: ' + b); }
assert.deepEqual(A('saturation', [255, 0, 0], { amount: 0 }), [76, 76, 76]); assert.deepEqual(A('saturation', [255, 0, 0], { amount: 1 }), [255, 0, 0]); assert.deepEqual(A('saturation', [200, 100, 100], { amount: 2 }).map(v => v >= 0), [true, true, true]);
assert.deepEqual(A('blackwhite', [255, 0, 0]), [76, 76, 76]); assert.deepEqual(A('blackwhite', [255, 255, 255]), [255, 255, 255]); assert.deepEqual(A('blackwhite', [255, 0, 0], { amount: 0 }), [255, 0, 0]);
assert.deepEqual(A('sepia', [255, 255, 255]), [255, 255, 239]); assert.deepEqual(A('sepia', [0, 0, 0]), [0, 0, 0]); assert.deepEqual(A('sepia', [200, 100, 50], { amount: 0 }), [200, 100, 50]);
assert.deepEqual(A('colorize', [10, 20, 30], { amount: 0 }), [10, 20, 30]); assert.deepEqual(A('colorize', [255, 255, 255], { hue: 0, sat: 1 }), [255, 0, 0]); assert.deepEqual(A('colorize', [0, 0, 0], { hue: 0, sat: 1 }), [0, 0, 0], 'đen vẫn đen');
assert.deepEqual(A('duotone', [0, 0, 0], { shadow: 0, sat: 1 }), [51, 0, 0]); assert.deepEqual(A('duotone', [255, 255, 255], { light: 0, sat: 1 }), [255, 102, 102]);
assert.deepEqual(A('rainbowmap', [0, 0, 0]), [255, 0, 0]); assert.deepEqual(A('rainbowmap', [0, 0, 0], { shift: 0.5 }), [0, 255, 255]); assert.deepEqual(A('rainbowmap', [255, 255, 255]), [255, 0, 0], 'Y=1, 1 vòng: quay về đỏ'); assert.deepEqual(A('rainbowmap', [9, 9, 9], { amount: 0 }), [9, 9, 9]);
assert.deepEqual(A('posterize', [76, 178, 242], { levels: 2 }), [0, 255, 255]); assert.deepEqual(A('posterize', [127, 127, 127], { levels: 4 }), [85, 85, 85]); assert.deepEqual(A('posterize', [255, 255, 255], { levels: 5 }), [255, 255, 255]);
assert.deepEqual(A('threshold', [255, 255, 255]), [255, 255, 255]); assert.deepEqual(A('threshold', [0, 0, 0]), [0, 0, 0]); assert.deepEqual(A('threshold', [100, 100, 100]), [0, 0, 0]); assert.deepEqual(A('threshold', [200, 200, 200]), [255, 255, 255]);
assert.deepEqual(A('threshold', [200, 200, 200], { level: 0.9 }), [0, 0, 0], 'ngưỡng cao hơn'); assert.ok(A('threshold', [150, 150, 150], { level: 0.5, soft: 0.5 })[0] > 0 && A('threshold', [150, 150, 150], { level: 0.5, soft: 0.5 })[0] < 255, 'độ mềm: có mức xám giữa');

// ---- tham số: kẹp khoảng / giá trị lạ
assert.deepEqual(A('brightcontrast', [100, 100, 100], { contrast: 9 }), A('brightcontrast', [100, 100, 100], { contrast: 1 }), 'kẹp max'); assert.deepEqual(A('posterize', [127, 127, 127], { levels: 99 }), A('posterize', [127, 127, 127], { levels: 16 }));
assert.deepEqual(A('posterize', [127, 127, 127], { levels: 0 }), A('posterize', [127, 127, 127], { levels: 2 }), 'kẹp min'); assert.deepEqual(A('invert', [255, 0, 0], { amount: 'x' }), [0, 255, 255], 'giá trị lạ = mặc định');
assert.equal(A('khong-co', [1, 2, 3]), null);
// chuẩn hoá qua danh sách của lớp: tham số lưu đúng khoá
assert.deepEqual(V.normList([{ id: 'colorize', p: { hue: 120, sat: 0.5 } }]), [{ id: 'colorize', p: { hue: 120, sat: 0.5 } }]);
assert.equal(V.plan([{ id: 'sepia' }, { id: 'invert', on: false }, { id: 'colorize' }]).length, 2, 'plan nhận hiệu ứng thật, bỏ mục tắt');

// ---- nối dây
{ const tv = read('renderer/tv.html'); const a = tv.indexOf('vfx.js'), b = tv.indexOf('vfx-color.js'), c = tv.indexOf('kmixlayers.js'); assert.ok(a > 0 && b > a && b < c, 'tv.html nạp vfx-color.js sau vfx.js, trước kmixlayers.js'); }
assert.ok(read('package.json').includes('vfx-color-test.js') && read('package.json').includes('vfx-color-ui-test.js'));
console.log('vfx-color-test: OK');
