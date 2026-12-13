'use strict';
// U7.9 (node) — «Output» của Map LED: cách chiếu 1:1 / Lấp đầy (canvas.fit) + «Kiểm tra trước khi chiếu» (outputs.preflight, logic thuần).
//  1) normCanvas/withOffset/withFit/effective: fit chỉ ghi khi 'fill'; dữ liệu cũ không có fit = 1:1 (R2); giá trị lạ -> 1:1 (R4)
//  2) stageCss + renderer/stage.js cssFor: Lấp đầy -> khung đúng cỡ canvas + hệ số sx, sy theo cửa sổ; 1:1 giữ như cũ
//  3) preflight: bị cắt · vùng ngoài canvas · chồng nhau · vùng < 16 px · Scale ≠ 100% · Lấp đầy làm méo · chưa có màn · dữ liệu hỏng · canvas Tự động
//  4) main.js: setLedFit (AUTO/BAD không ghi), ledPreflight chỉ đọc; keepOffset giữ fit; maplock chặn setLedFit khi ĐANG DIỄN; HTML/JS có đủ phần tử
const assert = require('assert'), fs = require('fs'), path = require('path');
const root = path.join(__dirname, '..');
const rd = f => fs.readFileSync(path.join(root, f), 'utf8');
const O = require('../main/outputs'), ST = require('../renderer/stage.js'), LOCK = require('../main/maplock');

// 1) dữ liệu
assert.deepEqual(O.normCanvas({ mode: 'custom', w: 1280, h: 384 }), { mode: 'custom', w: 1280, h: 384 }, 'không có fit = dạng cũ');
assert.deepEqual(O.normCanvas({ mode: 'custom', w: 1280, h: 384, fit: 'pixel' }), { mode: 'custom', w: 1280, h: 384 }, "'pixel' không ghi (mặc định)");
assert.deepEqual(O.normCanvas({ mode: 'custom', w: 1280, h: 384, fit: 'fill' }), { mode: 'custom', w: 1280, h: 384, fit: 'fill' });
for (const bad of ['FILL', 'x', 1, null, {}, true]) assert.equal(O.normCanvas({ mode: 'custom', w: 1280, h: 384, fit: bad }).fit, undefined, 'fit lạ -> 1:1: ' + String(bad));
assert.deepEqual(O.normCanvas({ mode: 'auto', fit: 'fill' }), { mode: 'auto' }, 'Tự động không có fit');
assert.equal(O.normFit('fill'), 'fill'); assert.equal(O.normFit('pixel'), 'pixel'); assert.equal(O.normFit(undefined), 'pixel'); assert.equal(O.normFit('?'), 'pixel');
const f1 = O.withFit({ mode: 'custom', w: 1920, h: 1080, x: 10, y: 20 }, 'fill');
assert.deepEqual(f1, { mode: 'custom', w: 1920, h: 1080, x: 10, y: 20, fit: 'fill' }, 'withFit giữ lệch');
assert.deepEqual(O.withFit(f1, 'pixel'), { mode: 'custom', w: 1920, h: 1080, x: 10, y: 20 }, 'về 1:1 thì bỏ khoá fit');
assert.deepEqual(O.withFit({ mode: 'auto' }, 'fill'), { mode: 'auto' });
assert.equal(O.withOffset(f1, 5, 6).fit, 'fill', 'đổi lệch giữ fit');
const maps = [{ id: 'm1', name: 'M', canvas: { w: 1280, h: 384 }, zones: [{ id: 'z1', name: 'Z', x: 0, y: 0, w: 1280, h: 384 }] }];
assert.equal(O.effective(f1, maps, 'm1').canvas.fit, 'fill', 'Map đang dùng vẫn theo cách chiếu trong cài đặt');
assert.equal(O.effective({ mode: 'custom', w: 1920, h: 1080 }, maps, 'm1').canvas.fit, undefined);
assert.equal(O.FIT_FILL, 'fill'); assert.equal(O.FIT_PIXEL, 'pixel'); assert.equal(O.SMALL_ZONE, 16);

// 2) khung hình
assert.deepEqual(O.stageCss({ mode: 'custom', w: 1280, h: 384 }, 1.25), { auto: false, w: 1024, h: 307.2 }, '1:1 chia dpr như cũ');
assert.deepEqual(O.stageCss({ mode: 'custom', w: 1280, h: 384, fit: 'fill' }, 1.25), { auto: false, fill: true, w: 1280, h: 384 }, 'Lấp đầy: cỡ canvas, không chia dpr');
assert.deepEqual(ST.cssFor({ mode: 'custom', w: 1000, h: 500 }, 1), { auto: false, w: 1000, h: 500 });
assert.deepEqual(ST.cssFor({ mode: 'custom', w: 1000, h: 500, x: 40, fit: 'fill' }, 1, { w: 2000, h: 1500 }), { auto: false, fill: true, w: 1000, h: 500, sx: 2, sy: 3 }, 'co giãn X/Y độc lập, bỏ lệch');
assert.deepEqual(ST.cssFor({ mode: 'custom', w: 1000, h: 500, fit: 'fill' }, 1), { auto: false, fill: true, w: 1000, h: 500 }, 'chưa biết cửa sổ -> chưa co giãn');
assert.deepEqual(ST.cssFor({ mode: 'auto' }, 1, { w: 5, h: 5 }), { auto: true });
{   // apply() lên phần tử giả
  const el = { style: {}, classList: { s: new Set(), add(...a) { a.forEach(x => this.s.add(x)); }, remove(...a) { a.forEach(x => this.s.delete(x)); } } };
  let view = { w: 1920, h: 1080 };
  const stage = ST.createStage(el, () => 1, () => view);
  stage.apply({ canvas: { mode: 'custom', w: 960, h: 540, fit: 'fill' } });
  assert.equal(el.style.transform, 'scale(2,2)'); assert.equal(el.style.width, '960px'); assert.equal(el.style.left, '0px'); assert.ok(el.classList.s.has('fill') && el.classList.s.has('custom'));
  stage.apply({ canvas: { mode: 'custom', w: 960, h: 540, x: 30 } });
  assert.equal(el.style.transform, ''); assert.equal(el.style.left, '30px'); assert.ok(!el.classList.s.has('fill'));
  stage.apply({ canvas: { mode: 'auto' } });
  assert.equal(el.style.transform, ''); assert.ok(!el.classList.s.has('custom'));
}

// 3) preflight
const D = { w: 1920, h: 1080 }, ids = r => r.items.map(i => i.id);
const full = (w, h) => ({ id: 'z', name: 'Toàn màn', x: 0, y: 0, w, h });
let r = O.preflight({ canvas: { mode: 'custom', w: 1920, h: 1080 }, zones: [full(1920, 1080)], display: D, scaleFactor: 1 });
assert.deepEqual([r.ok, r.bad, r.warn, r.items.length], [true, 0, 0, 0], 'đúng cỡ màn, 100% -> sạch'); assert.ok(/Sẵn sàng/.test(r.text));
r = O.preflight({ canvas: { mode: 'custom', w: 2560, h: 1384 }, zones: [full(2560, 1384)], display: D, scaleFactor: 1 });
assert.deepEqual(ids(r), ['crop']); assert.equal(r.items[0].level, 'bad'); assert.equal(r.ok, false); assert.ok(/640/.test(r.items[0].text) && /304/.test(r.items[0].text));
r = O.preflight({ canvas: { mode: 'custom', w: 1900, h: 1000, x: 100 }, zones: [], display: D, scaleFactor: 1 });
assert.deepEqual(ids(r), ['crop'], 'lệch làm vượt màn cũng báo cắt');
r = O.preflight({ canvas: { mode: 'custom', w: 2560, h: 1384, fit: 'fill' }, zones: [], display: D, scaleFactor: 1 });
assert.deepEqual(ids(r), ['stretch'], 'Lấp đầy không bị cắt nhưng méo tỉ lệ'); assert.equal(r.items[0].level, 'warn'); assert.equal(r.ok, true);
r = O.preflight({ canvas: { mode: 'custom', w: 1280, h: 720, fit: 'fill' }, zones: [], display: D, scaleFactor: 1.25 });
assert.deepEqual(ids(r), [], 'Lấp đầy cùng tỉ lệ 16:9 và Scale lạ -> không báo (Scale chỉ ảnh hưởng 1:1)');
r = O.preflight({ canvas: { mode: 'custom', w: 1920, h: 1080 }, zones: [full(1920, 1080)], display: D, scaleFactor: 1.25 });
assert.deepEqual(ids(r), ['scale']); assert.ok(/125%/.test(r.items[0].text));
r = O.preflight({ canvas: { mode: 'custom', w: 1000, h: 500 }, zones: [{ id: 'a', name: 'A', x: 900, y: 0, w: 200, h: 100 }, { id: 'b', name: 'B', x: -5, y: 0, w: 50, h: 50 }, { id: 'ok', name: 'OK', x: 0, y: 100, w: 100, h: 100 }], display: D, scaleFactor: 1 });
assert.deepEqual(ids(r), ['outside'], 'vùng ngoài canvas (vượt phải / âm)'); assert.ok(/A, B/.test(r.items[0].text) && !/OK/.test(r.items[0].text));
r = O.preflight({ canvas: { mode: 'custom', w: 1000, h: 500 }, zones: [{ id: 'a', name: 'A', x: 0, y: 0, w: 100, h: 100 }, { id: 'b', name: 'B', x: 50, y: 50, w: 100, h: 100 }], display: D, scaleFactor: 1 });
assert.deepEqual(ids(r), ['overlap']); assert.equal(r.items[0].level, 'warn'); assert.ok(/A & B/.test(r.items[0].text));
r = O.preflight({ canvas: { mode: 'custom', w: 1000, h: 500 }, zones: [{ id: 'a', name: 'Bé', x: 0, y: 0, w: 15, h: 100 }, { id: 'b', name: 'Vừa', x: 100, y: 0, w: 16, h: 16 }], display: D, scaleFactor: 1 });
assert.deepEqual(ids(r), ['small'], 'đúng 16 thì không nhỏ, 15 thì nhỏ'); assert.ok(/Bé/.test(r.items[0].text) && !/Vừa/.test(r.items[0].text));
r = O.preflight({ canvas: { mode: 'custom', w: 1000, h: 500 }, zones: [full(1000, 500)], display: null, scaleFactor: 1 });
assert.deepEqual(ids(r), ['nodisplay'], 'chưa có màn LED -> nhắc cắm màn (warn)'); assert.equal(r.ok, true);
r = O.preflight({ canvas: { mode: 'auto' }, zones: [], display: D, scaleFactor: 1.5 });
assert.deepEqual([r.items.length, r.ok], [0, true]); assert.ok(/Tự động/.test(r.text), 'canvas Tự động: chưa có gì để kiểm');
// nhiều lỗi: lỗi (bad) xếp trước lưu ý (warn); đếm đúng
r = O.preflight({ canvas: { mode: 'custom', w: 2560, h: 1384 }, zones: [{ id: 'a', name: 'A', x: 0, y: 0, w: 10, h: 10 }, { id: 'b', name: 'B', x: 5, y: 5, w: 100, h: 100 }, { id: 'c', name: 'C', x: 2500, y: 0, w: 100, h: 100 }], display: D, scaleFactor: 1.25 });
assert.deepEqual(ids(r), ['crop', 'outside', 'overlap', 'small', 'scale']); assert.deepEqual([r.bad, r.warn], [2, 3]); assert.ok(/2 lỗi/.test(r.text) && /3 lưu ý/.test(r.text));
// vùng hỏng / dữ liệu lạ: không ném lỗi (R4)
r = O.preflight({ canvas: { mode: 'custom', w: 1000, h: 500 }, zones: [{ id: 'x', name: 'Hỏng', x: 'a', y: 0, w: 5, h: 5 }, null, 7, { id: 'ok', name: 'OK', x: 0, y: 0, w: 100, h: 100 }], display: D, scaleFactor: 1 });
assert.deepEqual(ids(r), ['broken']); assert.equal(r.items[0].level, 'bad');
for (const junk of [undefined, null, 5, 'x', [], { canvas: 7, zones: 'z', display: 'd', scaleFactor: 'q' }]) { const q = O.preflight(junk); assert.ok(q && Array.isArray(q.items) && typeof q.ok === 'boolean', 'không ném lỗi: ' + JSON.stringify(junk)); }
const many = Array.from({ length: 6 }, (_, i) => ({ id: 'z' + i, name: 'V' + i, x: i * 100, y: 0, w: 10, h: 10 }));
assert.ok(/\(\+3\)/.test(O.preflight({ canvas: { mode: 'custom', w: 1000, h: 500 }, zones: many, display: D, scaleFactor: 1 }).items[0].text), 'rút gọn danh sách dài');

// 4) nối vào main / maplock / giao diện
const main = rd('main/main.js'), html = rd('renderer/mapled.html'), js = rd('renderer/mapled.js');
const sl = main.slice(main.indexOf('setLedFit: fit =>'), main.indexOf('ledPreflight:'));
assert.ok(/mode !== 'custom'[^\n]*'AUTO'/.test(sl) && /'pixel' && fit !== 'fill'[^\n]*'BAD'/.test(sl), 'setLedFit: Tự động -> AUTO, giá trị lạ -> BAD, đều không ghi');
assert.ok(/withFit\(cur, fit\)/.test(sl) && /ledOutputPush\(\)/.test(sl), 'setLedFit ghi rồi báo cửa sổ');
assert.ok(!/controller|ctl\.|player|mixer|screenApply/.test(sl), 'setLedFit không đụng nhạc/hàng đợi (R11)');
const pl = main.slice(main.indexOf('ledPreflight: d =>'), main.indexOf('ledFitDisplay: () =>'));
assert.ok(!/settings\.\w+\s*=[^=]/.test(pl), 'ledPreflight chỉ đọc, không ghi cài đặt');
assert.ok(/keepOffset/.test(main) && /withFit\(n, cur\.fit\)/.test(main), 'keepOffset giữ cách chiếu khi đổi cỡ ở nơi khác');
assert.ok(/withFit\(\{ mode: 'custom', w: s\.w, h: s\.h \}, settings\.ledCanvas\.fit\)/.test(main), '«Lấy theo màn hình Output» giữ cách chiếu');
assert.ok(/preflight: pre/.test(main) && /scaleFactor: scale\.scaleFactor/.test(main), 'getLedOutput kèm preflight của bản đã lưu');
assert.ok(LOCK.MAP_EDITS.includes('setLedFit'), 'Khóa show chặn đổi cách chiếu từ Map LED');
assert.deepEqual(LOCK.verdict('setLedFit', { live: true, from: 'map' }), { reason: 'SHOW_LOCK' });
assert.equal(LOCK.verdict('setLedFit', { live: false, from: 'map' }), null);
assert.equal(LOCK.verdict('ledPreflight', { live: true, from: 'map' }), null, 'kiểm tra là việc chỉ đọc: vẫn dùng được khi khoá');
assert.ok(!rd('main/server.js').includes('setLedFit') && !rd('main/server.js').includes('ledPreflight'), 'không có đường từ điện thoại (R3)');
const hids = new Set([...html.matchAll(/\bid="([^"]+)"/g)].map(m => m[1]));
for (const id of ['outInfo', 'fitBtns', 'fitPixel', 'fitFill', 'fitInfo', 'pfSum', 'pfList']) assert.ok(hids.has(id), 'mapled.html thiếu #' + id);
assert.ok(/LOCK_SEL = \[[^\]]*'#fitBtns'/.test(js), 'nút cách chiếu bị khoá khi Khóa show');
assert.ok(/bridge\.call\('setLedFit'/.test(js) && /bridge\.call\('ledPreflight'/.test(js), 'giao diện gọi setLedFit + ledPreflight');
const pkg = JSON.parse(rd('package.json')); assert.ok(pkg.scripts.check.includes('outputs-preflight-test.js'), 'test mới nằm trong npm run check');
console.log('U7.9 Output (1:1 / Lấp đầy) + Kiểm tra trước khi chiếu (cắt, ngoài canvas, chồng, <16 px, Scale, méo, không màn, dữ liệu hỏng; main/maplock/R3/R11): đạt');
