'use strict';
// GĐ17.5 (node) — Test pattern: danh sách trắng mẫu + cỡ cabinet (outputs.js), logic vẽ thuần (renderer/testpat.js), cỡ cabinet trong cài đặt,
// và phía main: screen TEST chỉ nhận tên hợp lệ, không đụng nhạc/hàng đợi (R11).
const assert = require('assert'), fs = require('fs'), path = require('path'), os = require('os');
const O = require('../main/outputs');
const T = require('../renderer/testpat');
const { Store, Settings } = require('../main/store');

// ---- danh sách mẫu: main và renderer khớp nhau
assert.deepEqual(O.PATTERN_IDS, ['checker1px', 'cabin', 'bars', 'gradient', 'border', 'white', 'red', 'green', 'blue']);
assert.deepEqual(T.PATTERNS, O.PATTERN_IDS, 'testpat.js và outputs.js cùng một danh sách mẫu');
for (const p of O.PATTERNS) assert.ok(p.id && typeof p.name === 'string' && p.name.length > 0, 'mẫu có tên tiếng Việt: ' + p.id);
assert.throws(() => { O.PATTERNS.push({ id: 'x' }); }, 'danh sách mẫu bị đóng băng');

// ---- normPattern: chỉ đúng tên
for (const id of O.PATTERN_IDS) assert.equal(O.normPattern(id), id);
for (const bad of ['', ' bars', 'Bars', 'BARS', 'bars ', 'x', null, undefined, 5, {}, [], ['bars'], true, '../bars']) assert.equal(O.normPattern(bad), null, 'tên lạ -> null: ' + JSON.stringify(bad));

// ---- normCab: làm tròn, kẹp, mặc định 128×128, thiếu một cạnh thì vuông
assert.deepEqual(O.normCab({ w: 160, h: 192 }), { w: 160, h: 192 });
assert.deepEqual(O.normCab({ w: '200', h: '100.4' }), { w: 200, h: 100 }, 'chuỗi số + làm tròn');
assert.deepEqual(O.normCab({ w: 5, h: 99999 }), { w: O.CAB_MIN, h: O.CAB_MAX }, 'kẹp 16..1024');
assert.deepEqual(O.normCab({ w: 192 }), { w: 192, h: 192 }, 'thiếu h: cabinet vuông');
assert.deepEqual(O.normCab({ h: 64 }), { w: 64, h: 64 });
for (const bad of [null, undefined, 5, 'x', [], {}, { w: 'a', h: 'b' }, { w: NaN, h: Infinity }]) assert.deepEqual(O.normCab(bad), { w: 128, h: 128 }, 'hỏng -> 128×128: ' + JSON.stringify(bad));
{ const c = O.normCab(null); c.w = 1; assert.equal(O.CAB_DEFAULT.w, 128, 'bản trả về là bản sao, không sửa được mặc định'); }

// ---- testPayload: size chỉ có khi canvas có cỡ cụ thể
assert.deepEqual(O.testPayload('bars', { w: 160, h: 160 }, { mode: 'custom', w: 1280, h: 384 }), { pattern: 'bars', cab: { w: 160, h: 160 }, size: { w: 1280, h: 384 } });
assert.deepEqual(O.testPayload('bars', null, { mode: 'auto' }), { pattern: 'bars', cab: { w: 128, h: 128 }, size: null }, 'auto: cửa sổ tự đo');
assert.deepEqual(O.testPayload('lạ', null, null), { pattern: 'cabin', cab: { w: 128, h: 128 }, size: null }, 'mẫu lạ -> cabin');
assert.deepEqual(O.testPayload('red', null, { mode: 'custom', w: 'x', h: 5 }).size, null, 'cỡ hỏng -> null');

// ---- cabGrid: làm tròn LÊN, ô cuối bị cắt
assert.deepEqual(T.cabGrid(1280, 384, { w: 128, h: 128 }), { cols: 10, rows: 3, cw: 128, ch: 128, total: 30 });
assert.deepEqual(T.cabGrid(1920, 1080, { w: 192, h: 192 }), { cols: 10, rows: 6, cw: 192, ch: 192, total: 60 }, '1080/192 = 5,6 -> 6 hàng');
assert.deepEqual(T.cabGrid(100, 100, { w: 128, h: 128 }), { cols: 1, rows: 1, cw: 128, ch: 128, total: 1 });
assert.deepEqual(T.cabGrid(500, 300, null), { cols: 4, rows: 3, cw: 128, ch: 128, total: 12 }, 'thiếu cabinet -> 128');
assert.equal(T.cabGrid(3840, 2160, { w: O.CAB_MIN, h: O.CAB_MIN }).total, 240 * 135, 'cabinet nhỏ nhất vẫn tính được');

// ---- checkerData: (x+y) chẵn = đen, lẻ = trắng, alpha 255
{
  const d = T.checkerData(3, 2), px = (x, y) => Array.from(d.slice((y * 3 + x) * 4, (y * 3 + x) * 4 + 4));
  assert.equal(d.length, 3 * 2 * 4);
  assert.deepEqual(px(0, 0), [0, 0, 0, 255]); assert.deepEqual(px(1, 0), [255, 255, 255, 255]); assert.deepEqual(px(2, 0), [0, 0, 0, 255]);
  assert.deepEqual(px(0, 1), [255, 255, 255, 255]); assert.deepEqual(px(1, 1), [0, 0, 0, 255]);
}

// ---- draw với context giả: mẫu nào cũng vẽ được ở mọi cỡ, mẫu lạ -> cabin, không ném lỗi
function fakeCtx() {
  const calls = [], ctx = { calls, imageSmoothingEnabled: true };
  for (const m of ['fillRect', 'fillText', 'putImageData', 'beginPath', 'moveTo', 'lineTo', 'stroke']) ctx[m] = (...a) => { calls.push([m, ...a]); };
  ctx.createLinearGradient = (...a) => { calls.push(['grad', ...a]); return { addColorStop() {} }; };
  ctx.measureText = s => ({ width: String(s).length * 7 });
  return ctx;
}
for (const [w, h] of [[1280, 384], [1920, 1080], [16, 16], [3840, 2160], [1, 1]]) for (const p of O.PATTERN_IDS) {
  const c = fakeCtx(), r = T.draw(c, w, h, { pattern: p, cab: { w: 128, h: 128 } });
  assert.deepEqual(r, { pattern: p, w, h }); assert.ok(c.calls.length > 0, p + ' ' + w + '×' + h + ' có vẽ'); assert.equal(c.imageSmoothingEnabled, false, 'tắt làm mượt (điểm ảnh sắc nét)');
}
{ const c = fakeCtx(); assert.equal(T.draw(c, 640, 360, { pattern: 'không-có' }).pattern, 'cabin', 'mẫu lạ vẽ cabin'); assert.equal(T.draw(fakeCtx(), 640, 360, null).pattern, 'cabin'); }
// cabin: đánh số đủ 1..N đúng thứ tự (trái->phải, trên->xuống), mỗi ô một số
{
  const c = fakeCtx(); T.draw(c, 1280, 384, { pattern: 'cabin', cab: { w: 128, h: 128 } });
  const nums = c.calls.filter(x => x[0] === 'fillText').map(x => x[1]);
  assert.deepEqual(nums, Array.from({ length: 30 }, (_, i) => String(i + 1)), 'số ô 1..30');
  const t1 = c.calls.find(x => x[0] === 'fillText' && x[1] === '1'), t10 = c.calls.find(x => x[0] === 'fillText' && x[1] === '10'), t11 = c.calls.find(x => x[0] === 'fillText' && x[1] === '11');
  assert.deepEqual([t1[2], t1[3]], [64, 64], 'số 1 ở giữa ô đầu'); assert.deepEqual([t10[2], t10[3]], [1216, 64], 'số 10 ở cuối hàng 1'); assert.deepEqual([t11[2], t11[3]], [64, 192], 'số 11 xuống hàng 2');
}
// cabin: ô cuối bị cắt thì số nằm giữa PHẦN NHÌN THẤY
{
  const c = fakeCtx(); T.draw(c, 300, 128, { pattern: 'cabin', cab: { w: 128, h: 128 } });
  const t3 = c.calls.find(x => x[0] === 'fillText' && x[1] === '3'); assert.ok(t3, 'ô cắt (rộng 44) vẫn có số'); assert.equal(t3[2], 256 + 44 / 2, 'số giữa phần nhìn thấy');
}
// cabin: ô quá nhỏ (<24 px) bỏ số cho khỏi rối
{ const c = fakeCtx(); T.draw(c, 320, 320, { pattern: 'cabin', cab: { w: 16, h: 16 } }); assert.equal(c.calls.filter(x => x[0] === 'fillText').length, 0, 'cabinet 16 px: không viết số'); }
// bars: đúng 8 thanh phủ kín chiều ngang, không hở, không chồng
{
  const c = fakeCtx(); T.draw(c, 1000, 100, { pattern: 'bars' });
  const r = c.calls.filter(x => x[0] === 'fillRect'); assert.equal(r.length, 8);
  let x = 0; for (const q of r) { assert.equal(q[1], x, 'thanh nối tiếp nhau'); assert.equal(q[2], 0); assert.equal(q[4], 100, 'cao kín'); x += q[3]; } assert.equal(x, 1000, 'phủ kín chiều ngang');
}
// màu đơn: một fillRect phủ kín
for (const [p, col] of [['white', '#ffffff'], ['red', '#ff0000'], ['green', '#00ff00'], ['blue', '#0000ff']]) {
  const c = fakeCtx(); let fs_ = null; Object.defineProperty(c, 'fillStyle', { set(v) { fs_ = v; }, get() { return fs_; } });
  T.draw(c, 800, 450, { pattern: p }); const r = c.calls.filter(x => x[0] === 'fillRect'); assert.equal(r.length, 1); assert.deepEqual(r[0].slice(1), [0, 0, 800, 450]); assert.equal(fs_, col, p);
}

// ---- cài đặt: cỡ cabinet nhớ lại, ép giá trị lạ, file cũ (chưa có khoá) -> 128×128; mẫu KHÔNG được lưu
{
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ytp-tp-')), store = new Store(dir), st = new Settings(store);
  assert.deepEqual(st.ledTestCab, { w: 128, h: 128 }, 'chưa có -> 128×128');
  st.ledTestCab = { w: 192, h: 160 }; assert.deepEqual(st.ledTestCab, { w: 192, h: 160 }); store.flush();
  assert.deepEqual(new Settings(new Store(dir)).ledTestCab, { w: 192, h: 160 }, 'mở lại app vẫn nhớ');
  st.ledTestCab = { w: 'x' }; assert.deepEqual(st.ledTestCab, { w: 128, h: 128 }, 'giá trị lạ ép về mặc định');
  st.ledTestCab = { w: 1, h: 1 }; assert.deepEqual(st.ledTestCab, { w: O.CAB_MIN, h: O.CAB_MIN }); store.flush();
  const raw = fs.readFileSync(path.join(dir, 'settings.json'), 'utf8'); assert.ok(!/testPattern|"pattern"/.test(raw), 'không lưu mẫu đang chọn');
}

// ---- main.js: danh sách trắng TEST, payload, methods; không đụng nhạc/hàng đợi (R11)
{
  const src = fs.readFileSync(path.join(__dirname, '..', 'main', 'main.js'), 'utf8');
  const fn = (name, tail) => { const i = src.indexOf(name); assert.ok(i > 0, 'có ' + name); return src.slice(i, src.indexOf(tail || '\n}', i)); };
  const apply = fn('function screenApply');
  assert.ok(/mode === 'STANDBY' \|\| mode === 'BLACK' \|\| mode === 'TEST' \? mode : 'LIVE'/.test(apply), 'danh sách trắng: STANDBY | BLACK | TEST, còn lại -> LIVE');
  assert.ok(/outputs\.normPattern\(pattern\) \|\| testPattern/.test(apply), 'tên mẫu lạ -> giữ mẫu gần nhất');
  assert.ok(!/ctl\.|controller|mixer\./.test(apply), 'screenApply không đụng nhạc/mixer');
  const cmd = fn('function screenCmd');
  assert.ok(/screenMode === 'TEST' \? outputs\.testPayload\(testPattern, settings\.ledTestCab/.test(cmd) && /: null/.test(cmd), 'chỉ gửi test khi đang TEST');
  const push = fn('function ledOutputPush');
  assert.ok(/screenMode === 'TEST'/.test(push) && /broadcastPlayer\(screenCmd\(\)\)/.test(push), 'đổi canvas khi đang TEST -> vẽ lại đúng cỡ');
  assert.ok(/setScreen: \(m, p\) => screenApply\(m, p\)/.test(src), 'methods.setScreen nhận mẫu');
  const g = src.slice(src.indexOf('  getLedTest:'), src.indexOf('  getLedTest:') + 400); assert.ok(/patterns: outputs\.PATTERNS/.test(g), 'getLedTest trả danh sách mẫu');
  const s = src.slice(src.indexOf('  setLedTestCab:'), src.indexOf('  setLedTestCab:') + 400);
  assert.ok(/settings\.ledTestCab = v/.test(s) && !/ctl\.|controller|mixer\./.test(s), 'setLedTestCab chỉ ghi cài đặt + vẽ lại màn TEST');
  assert.ok(/screenMode !== 'LIVE'/.test(src) && /e\.sender\.send\('player', screenCmd\(\)\)/.test(src), 'cửa sổ vừa mở (cắm HDMI) vẫn nhận đúng màn TEST');
}
console.log('17.5 test pattern (danh sách trắng mẫu, cỡ cabinet, cabGrid/checker/bars/màu đơn, số ô, nhớ cabinet, main chỉ đổi màn hình — R11): đạt');
