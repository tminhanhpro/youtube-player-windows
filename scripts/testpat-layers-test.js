'use strict';
// U7.6 (node) — hiệu chuẩn nhiều lớp + Soi vùng: chuẩn hoá `calib`, nhãn đánh số, bộ vẽ trên canvas giả (có đọc điểm ảnh), payload main, R2 (gói cũ không đổi), R11.
const assert = require('assert'), fs = require('fs'), path = require('path');
const T = require('../renderer/testpat.js'), O = require('../main/outputs.js');
const root = path.join(__dirname, '..'), rd = f => fs.readFileSync(path.join(root, f), 'utf8');

// ---- danh sách + chuẩn hoá
assert.deepEqual(T.CALIB_IDS, ['cabgrid', 'diag', 'axes', 'circle', 'rgbw', 'cabnum', 'frame', 'corners', 'edge1'], '9 lớp, thứ tự vẽ cố định');
assert.deepEqual(T.NUM_IDS, ['seq', 'rc', 'abc'], '3 kiểu đánh số');
for (const l of [...T.CALIB_LAYERS, ...T.NUM_STYLES]) assert.ok(l.id && l.name.length > 1, 'có tên tiếng Việt: ' + l.id);
assert.throws(() => { T.CALIB_LAYERS.push({ id: 'x' }); }, 'danh sách lớp bị đóng băng');
assert.deepEqual(O.CALIB_LAYERS, T.CALIB_LAYERS, 'outputs.js và testpat.js cùng một danh sách lớp');
assert.deepEqual(T.PATTERNS, O.PATTERN_IDS, 'danh sách 9 mẫu cũ KHÔNG đổi (R1/R2)');
assert.equal(T.normCalib(null), null); assert.equal(T.normCalib(undefined), null); assert.equal(T.normCalib([]), null); assert.equal(T.normCalib('x'), null); assert.equal(T.normCalib({}), null);
assert.equal(T.normCalib({ layers: [] }), null, 'không lớp + không vùng soi = null (hành vi cũ)');
assert.equal(T.normCalib({ layers: ['nope', 7, null] }), null, 'lớp lạ bị bỏ');
assert.deepEqual(T.normCalib({ layers: ['edge1', 'cabgrid', 'cabgrid', 'zzz'], num: 'lạ' }), { layers: ['cabgrid', 'edge1'], num: 'seq', spot: null }, 'bỏ trùng + xếp đúng thứ tự + kiểu số lạ -> seq');
assert.deepEqual(T.normCalib({ layers: [], spot: { x: '5.4', y: -3, w: 30.6, h: 40, shape: 'star' } }), { layers: [], num: 'seq', spot: { x: 5, y: -3, w: 31, h: 40, shape: 'star' } }, 'Soi vùng làm tròn, giữ hình');
assert.equal(T.normCalib({ layers: ['axes'], spot: { x: 0, y: 0, w: 0, h: 10 } }).spot, null, 'vùng soi rộng/cao < 1 bị bỏ');
assert.equal(T.normCalib({ layers: ['axes'], spot: { x: 0, y: 0, w: 1e9, h: 10 } }).spot, null, 'vùng soi quá lớn bị bỏ');
assert.equal(T.normCalib({ layers: ['axes'], spot: { x: 'a', y: 0, w: 10, h: 10 } }).spot, null, 'số hỏng bị bỏ');
assert.equal(T.normCalib({ layers: ['axes'], spot: { x: 0, y: 0, w: 10, h: 10, shape: 'xyz' } }).spot.shape, 'rect', 'hình lạ -> rect');

// ---- nhãn
assert.deepEqual([0, 1, 25, 26, 27, 51, 52, 701, 702].map(T.colName), ['A', 'B', 'Z', 'AA', 'AB', 'AZ', 'BA', 'ZZ', 'AAA']);
assert.equal(T.numLabel('seq', 0, 0, 5), '1'); assert.equal(T.numLabel('seq', 1, 2, 5), '8'); assert.equal(T.numLabel('seq', 2, 4, 5), '15');
assert.equal(T.numLabel('rc', 1, 4, 9), '2-5'); assert.equal(T.numLabel('abc', 1, 4, 9), 'E2'); assert.equal(T.numLabel('abc', 0, 26, 99), 'AA1');
assert.equal(T.numLabel('lạ', 1, 2, 5), '8', 'kiểu lạ -> như seq');

// ---- bộ vẽ trên canvas giả: ghi lại fillRect để đọc "điểm ảnh"
function fakeCtx(w, h) {
  const px = new Uint8Array(w * h * 4); const calls = [];
  const parse = c => { const m = /^#([0-9a-f]{6})$/i.exec(c); const n = m ? parseInt(m[1], 16) : 0; return [n >> 16 & 255, n >> 8 & 255, n & 255]; };
  const ctx = {
    fillStyle: '#000', strokeStyle: '#000', lineWidth: 1, font: '', textAlign: '', textBaseline: '', globalCompositeOperation: 'source-over', imageSmoothingEnabled: true,
    fillRect(x, y, a, b) { calls.push(['fillRect', x, y, a, b, this.fillStyle]); if (this.globalCompositeOperation !== 'source-over') return; const c = parse(this.fillStyle); for (let j = Math.max(0, y); j < Math.min(h, y + b); j++) for (let i = Math.max(0, x); i < Math.min(w, x + a); i++) { const k = (j * w + i) * 4; px[k] = c[0]; px[k + 1] = c[1]; px[k + 2] = c[2]; px[k + 3] = 255; } },
    fillText(t, x, y) { calls.push(['fillText', t, Math.round(x), Math.round(y), this.font]); },
    beginPath() { calls.push(['beginPath']); }, moveTo() {}, lineTo() {}, rect() { calls.push(['rect']); }, arc(x, y, r) { calls.push(['arc', x, y, r]); }, stroke() { calls.push(['stroke', this.strokeStyle, this.lineWidth]); }, fill() { calls.push(['fill', this.globalCompositeOperation]); },
    ellipse() {}, closePath() {}, save() { calls.push(['save']); }, restore() { calls.push(['restore']); }, createLinearGradient() { return { addColorStop() {} }; }, putImageData() { calls.push(['putImageData']); }
  };
  const at = (x, y) => { const k = (y * w + x) * 4; return [px[k], px[k + 1], px[k + 2]]; };
  return { ctx, calls, at };
}
const W = 640, H = 360, cab = { w: 128, h: 120 };
const run = (calib, pattern) => { const f = fakeCtx(W, H); const r = T.draw(f.ctx, W, H, { pattern: pattern || 'cabin', cab, calib }); return { ...f, r }; };

{ // không calib: giống hệt cũ (mẫu cabin, viền đỏ)
  const a = run(undefined), b = run(null), c = run({ layers: [] });
  assert.deepEqual(a.calls, b.calls); assert.deepEqual(a.calls, c.calls, 'calib rỗng/thiếu/null = đường cũ (R2)');
  assert.deepEqual(a.at(0, 0), [255, 59, 48], 'viền ngoài đỏ của mẫu cabin cũ'); assert.equal(a.r.calib, undefined);
}
{ // chồng lớp: nền đen, từng lớp tác dụng đúng chỗ
  const only = id => run({ layers: [id] });
  assert.deepEqual(only('edge1').at(0, 0), [255, 255, 255]); assert.deepEqual(only('edge1').at(W - 1, H - 1), [255, 255, 255]); assert.deepEqual(only('edge1').at(1, 1), [0, 0, 0], 'cạnh 1 px chỉ đúng 1 điểm ảnh');
  assert.deepEqual(only('frame').at(1, 100), [255, 59, 48]); assert.deepEqual(only('frame').at(2, 100), [0, 0, 0], 'viền ngoài dày 2 điểm ảnh');
  assert.deepEqual(only('axes').at(W / 2, 5), [0, 229, 255]); assert.deepEqual(only('axes').at(5, Math.floor(H / 2)), [0, 229, 255]); assert.deepEqual(only('axes').at(5, 5), [0, 0, 0]);
  const g = only('cabgrid'); assert.deepEqual(g.at(128, 50), [122, 122, 122], 'đường lưới cabin ở x = 128'); assert.deepEqual(g.at(127, 50), [0, 0, 0]); assert.deepEqual(g.at(50, 120), [122, 122, 122], 'đường lưới ở y = 120'); assert.deepEqual(g.at(W - 1, 50), [122, 122, 122], 'ranh cuối nằm sát mép (không tràn)');
  const co = only('corners'); assert.deepEqual(co.at(0, 0), [52, 199, 89]); assert.deepEqual(co.at(W - 1, H - 1), [52, 199, 89]); assert.deepEqual(co.at(0, H / 2), [0, 0, 0], 'góc L chỉ ở bốn góc');
  const rg = only('rgbw'); const s = Math.max(8, Math.min(120, Math.floor(H / 6))), x0 = Math.round((W - 4 * s) / 2), y0 = Math.max(6, Math.round(H * 0.06));
  assert.deepEqual([0, 1, 2, 3].map(i => rg.at(x0 + i * s + 2, y0 + 2)), [[255, 0, 0], [0, 255, 0], [0, 0, 255], [255, 255, 255]], 'ô R G B W liền nhau');
  const ci = only('circle'); assert.ok(ci.calls.some(c => c[0] === 'arc' && c[1] === W / 2 && c[2] === H / 2 && c[3] === H / 2 - 2), 'vòng tròn đường kính = cạnh ngắn (1:1)');
  assert.ok(ci.calls.some(c => c[0] === 'stroke' && c[2] === 2));
  assert.ok(only('diag').calls.some(c => c[0] === 'stroke' && c[1] === '#ffd60a'));
  const none = run({ layers: ['axes', 'cabnum'] }); assert.deepEqual(none.at(5, 5), [0, 0, 0], 'nền đen (mẫu đã chọn bị bỏ khi có lớp)');
  assert.ok(!none.calls.some(c => c[0] === 'putImageData'));
  // chồng nhiều lớp: lớp trên cùng thắng; lớp tắt không vẽ
  const st = run({ layers: ['frame', 'edge1', 'axes'] });
  assert.deepEqual(st.at(0, 0), [255, 255, 255], 'cạnh 1 px vẽ sau viền ngoài -> điểm ngoài cùng trắng'); assert.deepEqual(st.at(1, 50), [255, 59, 48], 'điểm kế vẫn là viền đỏ');
  assert.deepEqual(st.at(W / 2, 100), [0, 229, 255]); assert.equal(st.r.calib.layers.length, 3);
}
{ // số cabin: đủ ô, đúng kiểu, bỏ ô quá nhỏ
  const texts = style => run({ layers: ['cabnum'], num: style }).calls.filter(c => c[0] === 'fillText');
  const g = T.cabGrid(W, H, cab); assert.deepEqual([g.cols, g.rows, g.total], [5, 3, 15]);
  const seq = texts('seq'); assert.equal(seq.length, 15); assert.deepEqual(seq.map(c => c[1]), Array.from({ length: 15 }, (_, i) => String(i + 1)));
  assert.deepEqual([seq[0][2], seq[0][3]], [64, 60], 'số 1 ở giữa ô đầu (128×120)');
  assert.deepEqual(texts('rc').slice(0, 7).map(c => c[1]), ['1-1', '1-2', '1-3', '1-4', '1-5', '2-1', '2-2']);
  assert.deepEqual(texts('abc').slice(0, 7).map(c => c[1]), ['A1', 'B1', 'C1', 'D1', 'E1', 'A2', 'B2']);
  const f = Number(/(\d+)px/.exec(texts('rc')[0][4])[1]); assert.ok(f >= 8 && f <= 41, 'cỡ chữ hợp lý theo cabin');
  const tiny = run({ layers: ['cabnum'] }); const f2 = fakeCtx(W, H); T.draw(f2.ctx, W, H, { pattern: 'cabin', cab: { w: 16, h: 16 }, calib: { layers: ['cabnum'] } });
  assert.equal(f2.calls.filter(c => c[0] === 'fillText').length, 0, 'cabin < 24 px: không viết số (như mẫu cũ)'); assert.ok(tiny);
}
{ // Soi vùng
  const sp = { x: 100, y: 50, w: 200, h: 100, shape: 'rect' };
  const a = run({ layers: ['axes'], spot: sp }); const i = a.calls.findIndex(c => c[0] === 'save');
  assert.ok(i > 0, 'Soi vùng chạy SAU khi vẽ xong nội dung'); assert.ok(a.calls.slice(i).some(c => c[0] === 'fill' && c[1] === 'destination-in'), 'giữ phần nằm trong hình bằng destination-in');
  assert.ok(a.calls.slice(i).some(c => c[0] === 'fillRect' && c[5] === '#000' && c[3] === W), 'rồi tô đen phần còn lại (destination-over)'); assert.equal(a.calls[a.calls.length - 1][0], 'restore');
  const b = run({ spot: { x: 10, y: 10, w: 50, h: 50, shape: 'ellipse' } }, 'checker1px'); assert.ok(b.calls.some(c => c[0] === 'putImageData'), 'chỉ Soi vùng (không lớp): vẫn vẽ mẫu đã chọn rồi che');
  assert.ok(b.calls.some(c => c[0] === 'fill' && c[1] === 'destination-in')); assert.deepEqual(b.r.calib.spot.shape, 'ellipse');
}

// ---- payload của main (R2: gói cũ không đổi) + wiring
const eff = { mode: 'custom', w: 1280, h: 384 };
assert.deepEqual(O.testPayload('bars', { w: 128, h: 128 }, eff), { pattern: 'bars', cab: { w: 128, h: 128 }, size: { w: 1280, h: 384 } }, 'không calib: payload đúng như cũ (không có khoá calib)');
assert.ok(!('calib' in O.testPayload('bars', null, eff, null)) && !('calib' in O.testPayload('bars', null, eff, { layers: ['zzz'] })), 'calib hỏng/rỗng không để lại khoá');
assert.deepEqual(O.testPayload('bars', null, eff, { layers: ['frame'], num: 'abc' }).calib, { layers: ['frame'], num: 'abc', spot: null });
assert.deepEqual(O.normCalib({ layers: ['axes'] }), T.normCalib({ layers: ['axes'] }));
{
  const src = rd('main/main.js'), fn = (name, tail) => { const i = src.indexOf(name); assert.ok(i > 0, 'có ' + name); return src.slice(i, src.indexOf(tail || '\n  },', i)); };
  assert.ok(/let testCalib = null;/.test(src), 'trạng thái chỉ trong phiên (không store.set)');
  assert.ok(!/store\.set\('(?:testCalib|ledCalib)|settings\.ledCalib/.test(src), 'không lưu vào file/cài đặt/dự án (R2)');
  assert.ok(/testPayload\(testPattern, settings\.ledTestCab, [^)]*\)\.canvas, testCalib\)/.test(src), 'screenCmd gửi testCalib kèm test');
  const set = fn('  setLedCalib:'); assert.ok(/outputs\.normCalib\(v\)/.test(set) && /screenMode === 'TEST'/.test(set) && /broadcastPlayer\(screenCmd\(\)\)/.test(set), 'setLedCalib ép giá trị + vẽ lại ngay khi đang TEST');
  assert.ok(!/ctl\.|controller|mixer\.|player\./.test(set), 'setLedCalib không đụng nhạc/hàng đợi/mixer (R11)');
  assert.ok(/getLedCalib: \(\) => \(\{ calib: testCalib, on: screenMode === 'TEST'/.test(src), 'getLedCalib trả lớp + trạng thái');
  const show = fn('  ledCalibShow:', '\n  },\n  setLedTestCab'); 
  assert.ok(/state\(\)\.live === true\) return \{ on: screenMode === 'TEST', reason: 'LIVE' \}/.test(show), 'ĐANG DIỄN: ledCalibShow(true) bị từ chối, không đổi màn hình');
  assert.ok(/screenApply\('TEST'\)/.test(show) && /if \(screenMode === 'TEST'\) screenApply\('LIVE'\)/.test(show), 'tắt chỉ về LIVE khi đang TEST (không đụng Blackout/Màn chờ)');
  assert.ok(!/ctl\.|controller|mixer\.|player\./.test(show), 'ledCalibShow không đụng nhạc/hàng đợi/mixer (R11)');
  assert.ok(/live: showGuard\(\)\.state\(\)\.live === true/.test(src), 'getLedCalib báo ĐANG DIỄN cho cửa sổ Map LED');
  for (const f of ['project.js', 'settingsreset.js', 'projectpack.js']) assert.ok(!/testCalib|ledCalib/i.test(rd('main/' + f)), f + ' không biết gì về hiệu chuẩn (không vào dự án/Về mặc định)');
}
{
  const doc = rd('HUONG_DAN_WINDOWS.md'); assert.ok(/## Hiệu chuẩn nhiều lớp \+ Soi vùng \(U7\.6\)/.test(doc), 'tài liệu có mục U7.6');
  for (const l of T.CALIB_LAYERS) assert.ok(doc.includes('**' + l.name + '**'), 'tài liệu nêu lớp: ' + l.name);
  assert.ok(doc.includes('Soi vùng') && doc.includes('ĐANG DIỄN') && doc.includes('testpat-layers-test.js') && doc.includes('mapled-calib-ui-test.js'), 'tài liệu nêu Soi vùng, ĐANG DIỄN và test');
}
const pkg = JSON.parse(rd('package.json')); assert.ok(pkg.scripts.check.includes('testpat-layers-test.js'), 'test nằm trong check');
console.log('U7.6 hiệu chuẩn nhiều lớp (9 lớp, 3 kiểu số, Soi vùng, payload, R2/R11): đạt');
