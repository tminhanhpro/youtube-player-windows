'use strict';
// GĐ17.10 (node) — cảnh báo canvas lớn hơn màn LED (hình bị cắt): outputs.cropWarning (số điểm ảnh bị cắt, câu tiếng Việt), bản sao cropText ở mapled-core khớp,
// main chỉ đưa vào getLedOutput (điểm ảnh vật lý = cỡ màn × Scale, chỉ khi canvas nhập tay/Map), không đụng nhạc/hàng đợi (R11).
const assert = require('assert'), fs = require('fs'), path = require('path');
const O = require('../main/outputs'), C = require('../renderer/mapled-core');
const root = path.join(__dirname, '..'), rd = f => fs.readFileSync(path.join(root, f), 'utf8');

// 1) vừa khít / nhỏ hơn / thiếu dữ liệu -> không cảnh báo
const D = { w: 1920, h: 1080 };
for (const c of [{ w: 1920, h: 1080 }, { w: 1280, h: 720 }, { w: 1280, h: 384 }, { w: 16, h: 16 }]) assert.equal(O.cropWarning(c, D), null, 'không cảnh báo: ' + c.w + '×' + c.h);
for (const bad of [null, undefined, 5, 'x', {}, { w: 0, h: 10 }, { w: -1, h: 10 }, { w: NaN, h: 1 }, { w: Infinity, h: 1 }, { w: '1920', h: 1080 }]) {
  assert.equal(O.cropWarning(bad, D), null, 'canvas lạ: ' + JSON.stringify(bad)); assert.equal(O.cropWarning({ w: 3840, h: 2160 }, bad), null, 'màn lạ (chưa cắm màn LED): ' + JSON.stringify(bad));
}
// 2) lớn hơn: tính đúng phần bị cắt từng cạnh
{
  const r = O.cropWarning({ w: 3840, h: 2160 }, D); assert.ok(r && r.over); assert.deepEqual([r.cropW, r.cropH, r.w, r.h, r.dw, r.dh], [1920, 1080, 3840, 2160, 1920, 1080]);
  assert.ok(r.text.includes('3840 × 2160') && r.text.includes('1920 × 1080') && r.text.includes('bên phải 1920 điểm ảnh') && r.text.includes('phía dưới 1080 điểm ảnh') && r.text.includes('bị cắt'), 'câu cảnh báo đủ ý: ' + r.text);
  const w = O.cropWarning({ w: 2560, h: 1080 }, D); assert.deepEqual([w.cropW, w.cropH], [640, 0]); assert.ok(w.text.includes('bên phải 640') && !w.text.includes('phía dưới'), 'chỉ cắt bên phải');
  const h = O.cropWarning({ w: 1920, h: 1384 }, D); assert.deepEqual([h.cropW, h.cropH], [0, 304]); assert.ok(h.text.includes('phía dưới 304') && !h.text.includes('bên phải'), 'chỉ cắt phía dưới');
  const one = O.cropWarning({ w: 1921, h: 1080 }, D); assert.equal(one.cropW, 1, 'lệch 1 điểm ảnh cũng báo');
  const f = O.cropWarning({ w: 1280.4, h: 384 }, { w: 1279.6, h: 384 }); assert.equal(f, null, 'làm tròn trước khi so');
  assert.equal(O.cropWarning({ w: 1280, h: 384 }, { w: 1280, h: 384 }), null);
}
// 3) bản sao ở mapled-core cho đúng câu của main (không lệch lời cảnh báo giữa cửa sổ Map LED và Cài đặt)
{
  let seed = 11; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i < 500; i++) {
    const c = { w: 16 + Math.floor(rnd() * 5000), h: 16 + Math.floor(rnd() * 3000) }, d = rnd() < 0.2 ? null : { w: 640 + Math.floor(rnd() * 4000), h: 360 + Math.floor(rnd() * 2400) };
    const a = O.cropWarning(c, d), b = C.cropText(c, d);
    assert.equal(b, a ? a.text : null, 'cropText khớp cropWarning: ' + JSON.stringify([c, d]));
  }
}
// 4) main: điểm ảnh vật lý = cỡ màn × Scale; chỉ so khi canvas là custom/Map; Tự động thì không cảnh báo; không đụng nhạc (R11)
{
  const main = rd('main/main.js');
  const a = main.indexOf('function ledScaleInfo()'), seg = main.slice(a, main.indexOf('/** Ghi xong thì báo', a));
  assert.ok(/d\.size\.width\s*\*\s*f/.test(seg) && /d\.size\.height\s*\*\s*f/.test(seg) && /display = \{ w: Math\.round/.test(seg), 'display = cỡ màn × Scale');
  assert.ok(/return \{ scaleFactor: f, warn: outputs\.scaleWarning\(f\), display \}/.test(seg), 'scale trả display');
  const b = main.indexOf('function ledOutputInfo()'), info = main.slice(b, main.indexOf('/** Windows Scale của màn LED', b));
  assert.ok(/eff\.canvas\.mode === 'custom' \? outputs\.cropWarning\(/.test(info) && /: null;/.test(info), 'crop chỉ khi canvas custom (Map hoặc nhập tay)');
  assert.ok(/scale, crop,/.test(info), 'getLedOutput trả crop');
  assert.ok(!/controller|ctl\.|player|mixer|setScreen/.test(seg + info), 'không đụng nhạc/hàng đợi (R11)');
  assert.ok(/setLedSize: t =>[\s\S]*?ledOutputPush\(\)/.test(main), 'setLedSize trả info có crop (qua ledOutputPush)');
  // mô phỏng: màn 1536×864 DIP ở Scale 125% = 1920×1080 vật lý
  assert.deepEqual({ w: Math.round(1536 * 1.25), h: Math.round(864 * 1.25) }, D);
}
// 5) giao diện chỉ hiện chữ từ main/mapled-core, không tự tính lại ở Cài đặt
{
  const js = rd('renderer/dashboard.js'), ml = rd('renderer/mapled.js');
  assert.ok(/info\.crop && info\.crop\.text/.test(js), 'Cài đặt: lấy câu từ main'); assert.ok(/C\.cropText\(S\.draft\.canvas,/.test(ml), 'Map LED: theo canvas đang soạn');
  assert.ok(/\[sc, crop\]\.filter\(Boolean\)/.test(ml), 'cùng một chỗ với cảnh báo Scale (R5)');
}
// 6) nằm trong check / check:ui
{ const pkg = JSON.parse(rd('package.json')); assert.ok(pkg.scripts.check.includes('led-crop-test.js') && pkg.scripts['check:ui'].includes('led-crop-ui-test.js'), 'led-crop-test / led-crop-ui-test nằm trong chuỗi check'); }
console.log('17.10 cảnh báo canvas lớn hơn màn LED: phần bị cắt từng cạnh, câu tiếng Việt, mapled-core khớp main, điểm ảnh vật lý = cỡ × Scale, chỉ canvas custom/Map, R11: đạt');
