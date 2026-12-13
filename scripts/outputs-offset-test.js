'use strict';
// U2.5 — Lệch X/Y của canvas (logic thuần outputs.js + nối main.js/store.js/stage.js).
//  1) normOffset: số/chuỗi số, làm tròn, ép 0..tối đa, chữ/NaN -> null
//  2) normCanvas: x,y chỉ có mặt khi khác 0 (dữ liệu cũ không có x,y GIỮ NGUYÊN dạng — R2); âm -> 0; auto bỏ x,y; withOffset
//  3) effective: lệch đi cùng canvas cài đặt kể cả khi có Map (Map quyết định cỡ + vùng); auto không có lệch
//  4) stageCss: lệch chia devicePixelRatio (1 điểm ảnh = 1 điểm LED); 0,0 = đúng dạng cũ
//  5) cropWarning: tính theo x+w / y+h; lệch 0 = câu cũ; vượt màn do lệch -> câu riêng nói rõ lệch
//  6) Settings.ledCanvas lưu/đọc x,y; file cũ không có x,y mở được; «Về mặc định» (nhóm Màn LED) đặt lại cả lệch
//  7) main.js: setLedOffset (AUTO -> lỗi, không ghi), ledFitDisplay (không có màn -> NOSCREEN), keepOffset giữ lệch khi đổi cỡ, info có offset; không có đường từ điện thoại
const assert = require('assert'), fs = require('fs'), os = require('os'), path = require('path');
const O = require('../main/outputs'), Stage = require('../renderer/stage');
const { Store, Settings } = require('../main/store');
const SR = require('../main/settingsreset');

// 1)
assert.deepEqual(O.normOffset(10, 20), { x: 10, y: 20 });
assert.deepEqual(O.normOffset('1920', ' 40 '), { x: 1920, y: 40 }, 'chuỗi số');
assert.deepEqual(O.normOffset(10.6, 3.2), { x: 11, y: 3 }, 'làm tròn');
assert.deepEqual(O.normOffset(-5, -1), { x: 0, y: 0 }, 'âm -> 0');
assert.deepEqual(O.normOffset(99999, 99999), { x: O.CANVAS_MAX_W - 1, y: O.CANVAS_MAX_H - 1 }, 'ép trần');
for (const bad of [['a', 1], [1, 'b'], [NaN, 1], [null, 1], [undefined, 1], ['', 1]]) assert.equal(O.normOffset(...bad), null, 'lạ -> null: ' + JSON.stringify(bad));

// 2)
assert.deepEqual(O.normCanvas({ mode: 'custom', w: 1280, h: 384 }), { mode: 'custom', w: 1280, h: 384 }, 'dữ liệu cũ: không thêm x,y');
assert.deepEqual(O.normCanvas({ mode: 'custom', w: 1280, h: 384, x: 0, y: 0 }), { mode: 'custom', w: 1280, h: 384 }, '0,0 = dạng cũ');
assert.deepEqual(O.normCanvas({ mode: 'custom', w: 1280, h: 384, x: 1920, y: 0 }), { mode: 'custom', w: 1280, h: 384, x: 1920 }, 'chỉ x');
assert.deepEqual(O.normCanvas({ mode: 'custom', w: 1280, h: 384, x: '100', y: 7.4 }), { mode: 'custom', w: 1280, h: 384, x: 100, y: 7 });
assert.deepEqual(O.normCanvas({ mode: 'custom', w: 1280, h: 384, x: -3, y: 'rác' }), { mode: 'custom', w: 1280, h: 384 }, 'âm/chữ -> 0');
assert.deepEqual(O.normCanvas({ mode: 'auto', x: 50, y: 50 }), { mode: 'auto' }, 'auto bỏ x,y');
assert.deepEqual(O.normCanvas({ mode: 'custom', w: 'x', h: 5, x: 5 }), { mode: 'auto' }, 'cỡ hỏng -> auto');
assert.deepEqual(O.withOffset({ mode: 'custom', w: 640, h: 480 }, 30, 40), { mode: 'custom', w: 640, h: 480, x: 30, y: 40 });
assert.deepEqual(O.withOffset({ mode: 'custom', w: 640, h: 480, x: 30, y: 40 }, 0, 0), { mode: 'custom', w: 640, h: 480 }, 'về 0,0');
assert.deepEqual(O.withOffset({ mode: 'auto' }, 30, 40), { mode: 'auto' }, 'auto: không lệch');
assert.deepEqual(O.parseSizeText('1280x384').canvas, { mode: 'custom', w: 1280, h: 384 }, 'parseSizeText không đổi');

// 3)
const map = { id: 'm1', name: 'A', canvas: { w: 2560, h: 1384 }, zones: [] };
let e = O.effective({ mode: 'custom', w: 1280, h: 384, x: 100, y: 50 }, [map], 'm1');
assert.deepEqual(e.canvas, { mode: 'custom', w: 2560, h: 1384, x: 100, y: 50 }, 'có Map: cỡ theo Map, lệch theo cài đặt');
assert.equal(e.aspect, 2560 / 1384, 'tỉ lệ không bị lệch ảnh hưởng');
e = O.effective({ mode: 'custom', w: 1280, h: 384, x: 100 }, [], '');
assert.deepEqual(e.canvas, { mode: 'custom', w: 1280, h: 384, x: 100 }); assert.deepEqual(e.zones.map(z => [z.x, z.y, z.w, z.h]), [[0, 0, 1280, 384]], 'vùng vẫn tính trong canvas (toạ độ canvas không đổi)');
assert.deepEqual(O.effective({ mode: 'auto' }, [map], 'm1').canvas, { mode: 'custom', w: 2560, h: 1384 }, 'Map + canvas auto: không lệch');
assert.deepEqual(O.effective({ mode: 'auto' }, [], '').canvas, { mode: 'auto' });

// 4)
assert.deepEqual(O.stageCss({ mode: 'custom', w: 1280, h: 384 }, 1), { auto: false, w: 1280, h: 384 }, '0,0: đúng dạng cũ');
assert.deepEqual(O.stageCss({ mode: 'custom', w: 1280, h: 384, x: 1920, y: 100 }, 1), { auto: false, w: 1280, h: 384, x: 1920, y: 100 });
assert.deepEqual(O.stageCss({ mode: 'custom', w: 1500, h: 600, x: 150, y: 75 }, 1.25), { auto: false, w: 1200, h: 480, x: 120, y: 60 }, 'chia Scale 125%');
assert.deepEqual(O.stageCss({ mode: 'auto', x: 5 }, 1), { auto: true });
assert.deepEqual(Stage.cssFor({ mode: 'custom', w: 1500, h: 600, x: 150, y: 75 }, 1.25), O.stageCss({ mode: 'custom', w: 1500, h: 600, x: 150, y: 75 }, 1.25), 'stage.js (cửa sổ TV) tính đúng như main');
assert.deepEqual(Stage.cssFor({ mode: 'custom', w: 100, h: 100 }, 2), { auto: false, w: 50, h: 50 });
// áp vào phần tử giả
const el = { style: {}, classList: { add() {}, remove() {} } };
Stage.createStage(el, () => 1).apply({ canvas: { mode: 'custom', w: 640, h: 360, x: 200, y: 30 } });
assert.deepEqual([el.style.left, el.style.top, el.style.width, el.style.height], ['200px', '30px', '640px', '360px']);
Stage.createStage(el, () => 1).apply({ canvas: { mode: 'custom', w: 640, h: 360 } }); assert.deepEqual([el.style.left, el.style.top], ['0px', '0px'], 'không lệch: sát góc như cũ');
Stage.createStage(el, () => 1).apply({ canvas: { mode: 'auto' } }); assert.equal(el.style.left, '0');

// 5)
const disp = { w: 1920, h: 1080 };
assert.equal(O.cropWarning({ w: 1920, h: 1080 }, disp), null, 'vừa khít');
assert.equal(O.cropWarning({ w: 1280, h: 384, x: 640, y: 696 }, disp), null, 'lệch tới sát mép vẫn vừa (640+1280 = 1920, 696+384 = 1080)');
let w = O.cropWarning({ w: 1280, h: 384, x: 700, y: 0 }, disp);
assert.ok(w && w.over && w.cropW === 60 && w.cropH === 0, 'x+w = 1980 > 1920: cắt 60'); assert.ok(w.text.includes('(lệch 700, 0)') && w.text.includes('vượt ra ngoài') && w.text.includes('bên phải 60 điểm ảnh'));
w = O.cropWarning({ w: 1280, h: 384, x: 0, y: 800 }, disp); assert.ok(w && w.cropH === 104 && w.cropW === 0 && w.text.includes('phía dưới 104'));
w = O.cropWarning({ w: 2000, h: 1100 }, disp); assert.ok(w.text.includes('lớn hơn màn LED 1920 × 1080') && !w.text.includes('lệch'), 'không lệch: câu cũ giữ nguyên');
assert.equal(O.cropWarning({ w: 100, h: 100, x: 50 }, null), null, 'thiếu màn: không cảnh báo');
assert.equal(O.cropWarning({ w: 100, h: 100, x: -50, y: 'a' }, { w: 100, h: 100 }), null, 'lệch âm/lạ coi như 0');

// 6)
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'ytp-off-'));
let st = new Store(tmp), settings = new Settings(st);
assert.deepEqual(settings.ledCanvas, { mode: 'auto' });
settings.ledCanvas = { mode: 'custom', w: 1280, h: 384, x: 1920, y: 12 }; st.flush();
assert.deepEqual(new Settings(new Store(tmp)).ledCanvas, { mode: 'custom', w: 1280, h: 384, x: 1920, y: 12 }, 'lưu rồi đọc lại');
fs.writeFileSync(path.join(tmp, 'settings.json'), JSON.stringify({ ledCanvas: { mode: 'custom', w: 1280, h: 384 } }));
assert.deepEqual(new Settings(new Store(tmp)).ledCanvas, { mode: 'custom', w: 1280, h: 384 }, 'file cũ (không có x,y) vẫn mở');
assert.ok(SR.KEYS.includes('ledCanvas'), '«Về mặc định» đặt lại cả cỡ lẫn lệch (nhóm Màn LED)');
const P = require('../main/project'); assert.ok(!P.KEYS.includes('ledCanvas'), 'ledCanvas không thuộc 6 khoá dự án: dự án cũ mở bình thường');

// 7)
const main = fs.readFileSync(path.join(__dirname, '..', 'main', 'main.js'), 'utf8');
const fnOf = (name, endMark) => { const i = main.indexOf(name); assert.ok(i > 0, 'có ' + name); return main.slice(i, main.indexOf(endMark, i)); };
const so = fnOf('setLedOffset: (x, y) =>', 'ledFitDisplay:');
assert.ok(/cur\.mode !== 'custom'\) return \{ \.\.\.ledOutputInfo\(\), error: 'AUTO' \}/.test(so) && so.indexOf("'AUTO'") < so.indexOf('settings.ledCanvas ='), 'Tự động: báo lỗi, chưa ghi gì');
assert.ok(/outputs\.normOffset\(x, y\)/.test(so) && /error: 'BAD'/.test(so) && /outputs\.withOffset\(cur, o\.x, o\.y\)/.test(so) && /ledOutputPush\(\)/.test(so));
const fd = fnOf('ledFitDisplay: () =>', 'ledMapSave:');
assert.ok(/ledScaleInfo\(\)\.display/.test(fd) && /error: 'NOSCREEN'/.test(fd) && fd.indexOf('NOSCREEN') < fd.indexOf('settings.ledCanvas ='), 'không có màn: lỗi, chưa ghi');
assert.ok(/settings\.ledCanvas = outputs\.withFit\(\{ mode: 'custom', w: s\.w, h: s\.h \}, settings\.ledCanvas\.fit\)/.test(fd), 'lấy theo màn: lệch về 0,0 (U7.9: giữ cách chiếu 1:1/Lấp đầy)');
assert.ok(/function keepOffset\(v\)/.test(main) && /setLedCanvas: v => \{ settings\.ledCanvas = keepOffset\(v\)/.test(main), 'đổi cỡ giữ lệch');
assert.ok(/x: eff\.canvas\.x \|\| 0, y: eff\.canvas\.y \|\| 0 \}, scale\.display\)/.test(main), 'cảnh báo cắt tính cả lệch');
assert.ok(/offset: \{ x: eff\.canvas\.x \|\| 0, y: eff\.canvas\.y \|\| 0 \}/.test(main), 'info có offset cho giao diện');
const srv = fs.readFileSync(path.join(__dirname, '..', 'main', 'server.js'), 'utf8');
for (const m of ['setLedOffset', 'ledFitDisplay']) assert.ok(!srv.includes(m), m + ' không có đường từ điện thoại (R3)');

console.log('outputs-offset-test: OK');
