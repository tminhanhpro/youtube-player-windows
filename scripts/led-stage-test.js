'use strict';
// GĐ17.3 (node) — stageCss / scaleWarning (logic thuần) + khớp với renderer/stage.js + phía main chỉ báo, không đụng nhạc (R11).
const assert = require('assert'), fs = require('fs'), path = require('path');
const O = require('../main/outputs');
const St = require('../renderer/stage');
const near = (a, b) => assert.ok(Math.abs(a - b) < 1e-9, a + ' ≈ ' + b);

// stageCss: auto -> lấp đầy; custom -> canvas / dpr
assert.deepEqual(O.stageCss({ mode: 'auto' }, 1), { auto: true });
for (const bad of [null, undefined, 5, 'x', {}, { mode: 'custom' }, { mode: 'custom', w: 'a', h: 5 }]) assert.deepEqual(O.stageCss(bad, 1.25), { auto: true }, 'canvas lạ -> auto');
assert.deepEqual(O.stageCss({ mode: 'custom', w: 1280, h: 384 }, 1), { auto: false, w: 1280, h: 384 });
{ const r = O.stageCss({ mode: 'custom', w: 1920, h: 1080 }, 1.25); near(r.w, 1536); near(r.h, 864); assert.equal(r.auto, false); }
{ const r = O.stageCss({ mode: 'custom', w: 1920, h: 1080 }, 1.5); near(r.w, 1280); near(r.h, 720); }
{ const r = O.stageCss({ mode: 'custom', w: 1920, h: 1080 }, 2); near(r.w, 960); near(r.h, 540); }
for (const bad of [0, -1, NaN, Infinity, null, undefined, '2', []]) assert.deepEqual(O.stageCss({ mode: 'custom', w: 800, h: 600 }, bad), { auto: false, w: 800, h: 600 }, 'dpr lạ coi là 1: ' + String(bad));
// điểm ảnh thật: w_css × dpr = W (đúng 1:1 điểm LED)
for (const k of [1, 1.25, 1.5, 1.75, 2, 2.5]) { const r = O.stageCss({ mode: 'custom', w: 1280, h: 384 }, k); near(r.w * k, 1280); near(r.h * k, 384); }
// renderer/stage.js cho cùng kết quả với outputs.stageCss
for (const c of [{ mode: 'auto' }, { mode: 'custom', w: 1280, h: 384 }, { mode: 'custom', w: 1920, h: 1080 }]) for (const k of [1, 1.25, 2]) assert.deepEqual(St.cssFor(c, k), O.stageCss(c, k), 'stage.js khớp outputs.js');

// scaleWarning
assert.equal(O.scaleWarning(1), null); assert.equal(O.scaleWarning(1.004), null); assert.equal(O.scaleWarning(0.995), null);
for (const bad of [0, -2, NaN, undefined, null, 'x', Infinity]) assert.equal(O.scaleWarning(bad), null, 'giá trị lạ không cảnh báo bừa: ' + String(bad));
for (const [f, pct] of [[1.25, '125%'], [1.5, '150%'], [2, '200%'], [1.75, '175%'], [0.75, '75%']]) { const w = O.scaleWarning(f); assert.ok(typeof w === 'string' && w.includes('Scale ' + pct) && w.includes('100%'), 'cảnh báo ' + pct); }

// phía main: báo cho cửa sổ TV + đưa Scale vào getLedOutput; không đụng nhạc/Bàn LED
{
  const src = fs.readFileSync(path.join(__dirname, '..', 'main', 'main.js'), 'utf8');
  const i = src.indexOf('function ledScaleInfo'), body = src.slice(i, src.indexOf('\n}', i));
  assert.ok(i > 0 && /getDisplayMatching\(tv\.tv\.getBounds\(\)\)/.test(body) && /scaleFactor/.test(body) && /outputs\.scaleWarning/.test(body), 'ledScaleInfo lấy scaleFactor của màn chứa cửa sổ TV');
  assert.ok(!/\b(ctl|controller|screenApply|setScreen|player|mixer)\./.test(body), 'ledScaleInfo không đụng nhạc/Bàn LED (R11)');
  assert.ok(/scale = ledScaleInfo\(\)/.test(src) && /minZone: outputs\.MIN_ZONE, scale,/.test(src), 'getLedOutput có mục scale (17.10: lấy một lần, dùng cho cả crop)');
  assert.ok(/e\.sender\.send\('led-output', o\)/.test(src), "cửa sổ TV vừa mở nhận 'led-output' khi canvas khác Tự động");
  assert.ok(/tv\.sync\(\); ledOutputPush\(\)/.test(src), 'đổi màn/Scale thì báo lại');
}
// tv.html: #stage bọc #vbox; stage.js được nạp
{
  const html = fs.readFileSync(path.join(__dirname, '..', 'renderer', 'tv.html'), 'utf8');
  assert.ok(html.indexOf('id="stage"') > 0 && html.indexOf('id="stage"') < html.indexOf('id="vbox"'), '#stage bọc #vbox');
  assert.ok(html.indexOf('src="stage.js"') > html.indexOf('src="ledout.js"') && html.indexOf('src="stage.js"') < html.indexOf('src="tv.js"'), 'stage.js nạp trước tv.js');
  assert.ok(fs.existsSync(path.join(__dirname, '..', 'renderer', 'stage.js')));
}
console.log('17.3 stage (stageCss auto/custom, chia dpr giữ 1 điểm ảnh = 1 điểm LED, cảnh báo Windows Scale, main chỉ báo — R11): đạt');
