'use strict';
const assert = require('assert'), E = require('../renderer/tpl-edit'), T = require('../main/templates');
const one = E.textLayers(false, ['t1']), two = E.textLayers(true, ['t1', one[0].id]);
assert.equal(one.length, 1); assert.equal(two.length, 2);
assert.equal(new Set(['t1', one[0].id, two[0].id, two[1].id]).size, 4);
assert.ok(two[0].x !== two[1].x && two[0].color !== two[1].color);
assert.ok(typeof T === 'object');

// U12.2b.b — thuộc tính chữ (thuần)
const U = require('../renderer/tpl-props.js'), P = require('../renderer/tpl.js');
const mk = () => ({ id: 't1', type: 'text', text: 'A', size: 4, align: 'center' });
let l = mk();
assert.equal(U.setSize(l, 12.345), true); assert.equal(l.size, 12.35, 'làm tròn 0,01');
assert.equal(U.setSize(l, '7,5'), true); assert.equal(l.size, 7.5, 'nhận dấu phẩy kiểu Việt');
assert.equal(U.setSize(l, 999), true); assert.equal(l.size, 40, 'kẹp trần 40');
assert.equal(U.setSize(l, -3), true); assert.equal(l.size, 0.5, 'kẹp sàn 0,5');
for (const bad of ['', ' ', 'abc', null, undefined, NaN, Infinity, [], {}]) { const k = mk(); assert.equal(U.setSize(k, bad), false, 'bậy: ' + String(bad)); assert.equal(k.size, 4); }
assert.equal(U.setSize(mk(), 4), false, 'cùng giá trị thì không đổi');
assert.equal(U.setSize({ type: 'shape' }, 5), false, 'chỉ lớp chữ'); assert.equal(U.setSize(null, 5), false);
assert.equal(U.setAlign(l, 'left'), true); assert.equal(l.align, 'left');
assert.equal(U.setAlign(l, 'left'), false); assert.equal(U.setAlign(l, 'justify'), false); assert.equal(l.align, 'left');
assert.equal(U.setAlign({ type: 'text' }, 'center'), false, 'thiếu align = giữa nên không đổi');
assert.equal(U.setFlag(l, 'bold', true), true); assert.equal(l.bold, true); assert.equal(U.setFlag(l, 'bold', true), false);
assert.equal(U.setFlag(l, 'italic', true), true); assert.equal(U.setFlag(l, 'italic', false), true); assert.equal(l.italic, false);
assert.equal(U.setFlag(l, 'shadow', true), false, 'chỉ bold/italic');
// giá trị sửa ra phải qua được bộ làm sạch của main như cũ
const t0 = { id: 'x', name: 'x', group: 'g', scenes: [{ ms: 5000, layers: [Object.assign(mk(), { size: 12.35, align: 'right', bold: true, italic: true })] }] };
const san = T.sanitizeTemplate ? T.sanitizeTemplate(t0) : null;
assert.ok(san, 'mẫu thử hợp lệ'); { const g = san.scenes[0].layers[0]; assert.equal(g.size, 12.35); assert.equal(g.align, 'right'); assert.equal(g.bold, true); assert.equal(g.italic, true); }
assert.equal(U.SIZE_MIN, 0.5); assert.equal(U.SIZE_MAX, 40);
// U12.2b.d.b — «+ Hình…»: E.imageLayers (thuần)
{
  const E2 = require('../renderer/tpl-edit.js');
  const near = (a, b, m) => assert.ok(Math.abs(a - b) < 0.02, m + ' (được ' + a + ', mong ' + b + ')');
  const px = l => ({ w: l.w * 16, h: l.h * 9 });          // đổi % khung về cùng đơn vị để so tỉ lệ (khung 16:9)
  // ảnh ngang 2:1 -> rộng chạm trần 50 %, cao theo tỉ lệ; ảnh dọc 1:2 -> cao 50 %; vuông -> vừa hộp
  let [a] = E2.imageLayers([{ src: 'I_0123456789', w: 200, h: 100 }], []);
  assert.equal(a.type, 'image'); assert.equal(a.src, 'I_0123456789'); assert.equal(a.x, 50); assert.equal(a.y, 50); assert.equal(a.fit, 'contain'); assert.equal(a.opacity, 1); assert.equal(a.rotate, 0); assert.equal(a.radius, 0);
  near(a.w, 50, 'ngang: rộng 50'); near(px(a).w / px(a).h, 2, 'ngang: tỉ lệ 2:1');
  [a] = E2.imageLayers([{ src: 'I_0123456789', w: 100, h: 200 }], []);
  near(a.h, 50, 'dọc: cao 50'); near(px(a).w / px(a).h, 0.5, 'dọc: tỉ lệ 1:2');
  [a] = E2.imageLayers([{ src: 'I_0123456789', w: 300, h: 300 }], []);
  near(px(a).w / px(a).h, 1, 'vuông'); assert.ok(a.w <= 50 && a.h <= 50);
  [a] = E2.imageLayers([{ src: 'I_0123456789', w: 4000, h: 10 }], []);               // dải siêu dài: vẫn trong 1–100 %
  assert.ok(a.w >= 1 && a.w <= 100 && a.h >= 1 && a.h <= 100, 'kẹp 1–100: ' + a.w + 'x' + a.h);
  [a] = E2.imageLayers([{ src: 'I_0123456789' }], []);                               // không biết cỡ: hộp vuông trên khung
  near(px(a).w / px(a).h, 1, 'không biết cỡ -> vuông');
  for (const bad of [{ w: NaN, h: 5 }, { w: 0, h: 5 }, { w: -4, h: 5 }, { w: Infinity, h: 5 }]) { const [b] = E2.imageLayers([Object.assign({ src: 'I_0123456789' }, bad)], []); near(px(b).w / px(b).h, 1, 'cỡ bậy -> vuông'); }
  // src sai bị bỏ (không bao giờ nhận đường dẫn/URL), đầu vào lạ không ném lỗi
  assert.deepEqual(E2.imageLayers([{ src: '../x.png' }, { src: 'http://a/b.png' }, { src: 'I_xyz' }, null, 5, {}], []), []);
  assert.deepEqual(E2.imageLayers(null, []), []); assert.deepEqual(E2.imageLayers(undefined, undefined), []);
  // id không trùng id đang dùng và không trùng nhau; ảnh thứ 2 dời nhẹ
  const used = ['i2', 'i3', 't1'], three = E2.imageLayers([{ src: 'I_0123456789' }, { src: 'I_aaaaaaaaaa' }, { src: 'I_bbbbbbbbbb' }], used);
  assert.equal(three.length, 3); assert.equal(new Set(three.map(l => l.id).concat(used)).size, 6, 'id không trùng');
  assert.ok(three.every(l => /^[A-Za-z0-9_-]{1,20}$/.test(l.id)));
  near(three[1].x, 53, 'ảnh 2 dời 3 %'); near(three[2].y, 56, 'ảnh 3 dời 6 %'); assert.equal(used.length, 3, 'không đổi mảng used');
  // lớp sinh ra qua được bộ làm sạch của main nguyên vẹn (không bị bỏ, không bị đổi cỡ)
  const t1 = { id: 'x', name: 'x', group: 'g', scenes: [{ ms: 5000, layers: [a].concat(three) }] };
  const san1 = T.sanitizeTemplate(t1); assert.ok(san1, 'mẫu có lớp ảnh hợp lệ');
  assert.equal(san1.scenes[0].layers.length, 4, 'không lớp nào bị bỏ');
  { const g = san1.scenes[0].layers[1]; assert.equal(g.type, 'image'); assert.equal(g.src, three[0].src); near(g.w, three[0].w, 'w giữ'); near(g.h, three[0].h, 'h giữ'); }
}
// U12.2b.d.b.2 — thuộc tính hình ảnh (thuần)
{
  const IP = require('../renderer/tpl-imgprops.js');
  const mkI = () => ({ id: 'i2', type: 'image', src: 'I_0123456789', x: 50, y: 50, w: 40, h: 40, fit: 'contain', radius: 0, opacity: 1, rotate: 0 });
  let g = mkI();
  assert.equal(IP.setFit(g, 'cover'), true); assert.equal(g.fit, 'cover'); assert.equal(IP.setFit(g, 'cover'), false, 'cùng giá trị thì không đổi');
  assert.equal(IP.setFit(g, 'stretch'), false); assert.equal(IP.setFit(g, ''), false); assert.equal(g.fit, 'cover', 'giá trị lạ không đổi');
  assert.equal(IP.setFit({ type: 'image' }, 'contain'), false, 'thiếu fit = contain nên không đổi');
  assert.equal(IP.setRadius(g, 12.345), true); assert.equal(g.radius, 12.35, 'làm tròn 0,01');
  assert.equal(IP.setRadius(g, '7,5'), true); assert.equal(g.radius, 7.5, 'nhận dấu phẩy');
  assert.equal(IP.setRadius(g, 999), true); assert.equal(g.radius, 50, 'kẹp trần 50'); assert.equal(IP.setRadius(g, -5), true); assert.equal(g.radius, 0, 'kẹp sàn 0');
  assert.equal(IP.setOpacity(g, 40), true); assert.equal(g.opacity, 0.4, 'nhập % -> ghi 0–1');
  assert.equal(IP.setOpacity(g, '33,3'), true); assert.equal(g.opacity, 0.33); assert.equal(IP.setOpacity(g, 500), true); assert.equal(g.opacity, 1); assert.equal(IP.setOpacity(g, -9), true); assert.equal(g.opacity, 0);
  assert.equal(IP.setRotate(g, 45.678), true); assert.equal(g.rotate, 45.7, 'làm tròn 0,1'); assert.equal(IP.setRotate(g, 999), true); assert.equal(g.rotate, 180); assert.equal(IP.setRotate(g, -999), true); assert.equal(g.rotate, -180);
  for (const fn of [IP.setRadius, IP.setOpacity, IP.setRotate]) for (const bad of ['', ' ', 'abc', null, undefined, NaN, Infinity, [], {}]) { const k = mkI(), before = JSON.stringify(k); assert.equal(fn(k, bad), false, fn.name + ' bậy: ' + String(bad)); assert.equal(JSON.stringify(k), before, 'không đổi dữ liệu'); }
  assert.equal(IP.setRadius(mkI(), 0), false, 'cùng giá trị'); assert.equal(IP.setOpacity(mkI(), 100), false); assert.equal(IP.setRotate(mkI(), 0), false);
  assert.equal(IP.setOpacity({ type: 'image' }, 100), false, 'thiếu opacity = 1 nên không đổi');
  for (const fn of [l => IP.setFit(l, 'cover'), l => IP.setRadius(l, 5), l => IP.setOpacity(l, 50), l => IP.setRotate(l, 5)]) { assert.equal(fn({ type: 'text' }), false, 'chỉ lớp ảnh'); assert.equal(fn({ type: 'shape' }), false); assert.equal(fn(null), false); }
  assert.deepEqual(IP.FITS.map(x => x[0]), T.FITS || ['contain', 'cover', 'fill'], 'khớp FITS của main');
  assert.equal(IP.RADIUS_MAX, 50); assert.equal(IP.ROT_MIN, -180); assert.equal(IP.ROT_MAX, 180);
  // lớp sau khi sửa qua được bộ làm sạch của main nguyên vẹn
  const m = mkI(); IP.setFit(m, 'fill'); IP.setRadius(m, 33.33); IP.setOpacity(m, 47); IP.setRotate(m, -12.5);
  const sn = T.sanitizeTemplate({ id: 'x', name: 'x', group: 'g', scenes: [{ ms: 5000, layers: [m] }] }); assert.ok(sn);
  const o = sn.scenes[0].layers[0]; assert.equal(o.fit, 'fill'); assert.equal(o.radius, 33.33); assert.equal(o.opacity, 0.47); assert.equal(o.rotate, -12.5);
}
const doc = require('fs').readFileSync(require('path').join(__dirname, '..', 'HUONG_DAN_WINDOWS.md'), 'utf8');
for (const k of ['U12.2b.b — Bảng «Thuộc tính chữ»', 'tpl-props.js', 'tpl-props-ui-test', 'U12.2b.d.b — «+ Hình…»', 'tpl-image.js', 'tpl-image-add-ui-test', 'U12.2b.d.b.2 — Bảng «Thuộc tính hình ảnh»', 'tpl-imgprops.js', 'tpl-image-props-ui-test']) assert.ok(doc.includes(k), 'tài liệu thiếu: ' + k);
console.log('tpl-layer-add-test: OK');
