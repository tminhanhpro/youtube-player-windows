'use strict';
// GĐ17.8 (node) — chọn cỡ xuất ra LED: Tự động hoặc nhập Rộng × Cao. parseSizeText / sizeLabel / sizeSource / presetIdOf (outputs.js),
// lưu qua Settings.ledCanvas, lệnh setLedSize ở main (chỉ ghi cài đặt + báo cửa sổ, không đụng nhạc — R11), mục trong Cài đặt chỉ ở FULL/SMIX (R9).
const assert = require('assert'), fs = require('fs'), path = require('path'), os = require('os');
const O = require('../main/outputs');
const { Store, Settings } = require('../main/store');
const root = path.join(__dirname, '..');
const rd = f => fs.readFileSync(path.join(root, f), 'utf8');

// 1) các cách gõ hợp lệ -> cùng một kết quả, không bị ép
for (const t of ['1280x384', '1280 x 384', '1280 × 384', '1280X384', '1280*384', '1280,384', '1280;384', '1280 384', '  1280   ×   384  ', '1280×384px', '1280 x 384 điểm ảnh', '1280.0 x 384.0']) {
  const r = O.parseSizeText(t);
  assert.ok(r.ok, 'nhận: ' + JSON.stringify(t)); assert.deepEqual(r.canvas, { mode: 'custom', w: 1280, h: 384 }, 'đúng cỡ: ' + JSON.stringify(t)); assert.equal(r.clamped, false, 'không ép: ' + JSON.stringify(t));
}
// 2) Tự động: nhiều cách viết
for (const t of ['auto', 'Auto', 'AUTO', 'tự động', 'Tự động', ' TỰ ĐỘNG ', 'tu dong']) assert.deepEqual(O.parseSizeText(t), { ok: true, canvas: { mode: 'auto' }, clamped: false }, 'tự động: ' + t);
// 3) lẻ được làm tròn (không tính là bị ép); số quá lớn/nhỏ bị kẹp và báo clamped
assert.deepEqual(O.parseSizeText('1280.6 x 384.4').canvas, { mode: 'custom', w: 1281, h: 384 }); assert.equal(O.parseSizeText('1280.6 x 384.4').clamped, false);
{ const r = O.parseSizeText('5 x 5'); assert.deepEqual(r.canvas, { mode: 'custom', w: O.CANVAS_MIN, h: O.CANVAS_MIN }); assert.equal(r.clamped, true, 'nhỏ hơn 16 -> kẹp 16'); }
{ const r = O.parseSizeText('20000 x 1000'); assert.equal(r.canvas.w, O.CANVAS_MAX_W); assert.equal(r.canvas.h, 1000, 'chỉ ép cạnh vượt'); assert.equal(r.clamped, true); }
{ const r = O.parseSizeText('99999 x 99999'); assert.ok(r.ok && r.clamped); assert.ok(r.canvas.w * r.canvas.h <= O.CANVAS_MAX_AREA, 'diện tích ≤ 8K'); assert.ok(r.canvas.w <= O.CANVAS_MAX_W && r.canvas.h <= O.CANVAS_MAX_H); }
// 4) chuỗi sai -> BAD, không đoán
for (const bad of ['', '   ', '1280', 'x', '1280x', 'x384', '1280 x', '0 x 384', '1280 x 0', '-1280 x 384', '1280 x -384', '1x2x3', '1280 x 384 x 2', 'abc', '1280 abc', 'rộng 1280 cao 384', '12e3 x 384', '1_280 x 384', '1280x384;DROP', '1 2 3', 'NaN x 5', 'Infinity x 5', '1234567 x 5', 'a'.repeat(100), null, undefined, 5, [], {}, true, ['1280x384']])
  assert.deepEqual(O.parseSizeText(bad), { ok: false, error: 'BAD' }, 'sai: ' + JSON.stringify(bad));
// 5) nhãn + nguồn + mẫu khớp
assert.equal(O.sizeLabel({ mode: 'custom', w: 1280, h: 384 }), '1280 × 384'); assert.equal(O.sizeLabel({ mode: 'auto' }), 'Tự động');
for (const bad of [null, undefined, 3, 'x', {}, { mode: 'custom' }]) assert.equal(O.sizeLabel(bad), 'Tự động', 'lạ -> Tự động');
assert.equal(O.presetIdOf({ mode: 'custom', w: 1280, h: 384 }), 'strip'); assert.equal(O.presetIdOf({ mode: 'custom', w: 1920, h: 1080 }), 'fhd');
assert.equal(O.presetIdOf({ mode: 'custom', w: 1281, h: 384 }), null); assert.equal(O.presetIdOf({ mode: 'auto' }), null); assert.equal(O.presetIdOf(null), null);
const MAP = { id: 'sa', name: 'Sân khấu A', canvas: { w: 1920, h: 1080 }, zones: [] };
assert.deepEqual(O.sizeSource({ mode: 'custom', w: 1280, h: 384 }, [], ''), { label: '1280 × 384', source: 'SETTING' });
assert.deepEqual(O.sizeSource({ mode: 'auto' }, [], ''), { label: 'Tự động', source: 'SETTING' });
assert.deepEqual(O.sizeSource({ mode: 'custom', w: 1280, h: 384 }, [MAP], 'sa'), { label: '1920 × 1080', source: 'MAP', name: 'Sân khấu A' }, 'Map đang dùng thắng cỡ trong cài đặt');
assert.deepEqual(O.sizeSource({ mode: 'auto' }, [MAP], 'khong-co'), { label: 'Tự động', source: 'SETTING' }, 'id Map lạ -> cỡ trong cài đặt');
// 6) lưu + nhớ lại + khớp với effective (Tự động = cả cửa sổ; nhập = sát góc trên-trái, một vùng toàn canvas)
{
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ytp-size-')); let store = new Store(dir), st = new Settings(store);
  assert.equal(O.sizeLabel(st.ledCanvas), 'Tự động', 'mặc định Tự động');
  const r = O.parseSizeText('1280 x 384'); st.ledCanvas = r.canvas; store.flush();
  st = new Settings(new Store(dir)); assert.deepEqual(st.ledCanvas, { mode: 'custom', w: 1280, h: 384 }, 'nhớ khi mở lại app');
  const e = O.effective(st.ledCanvas, st.ledMaps, st.ledMapActive); assert.equal(e.canvas.mode, 'custom'); assert.equal(e.zones.length, 1); assert.equal(e.zones[0].w, 1280); assert.ok(Math.abs(e.aspect - 1280 / 384) < 1e-9, 'tỉ lệ ~10:3');
  st.ledCanvas = O.parseSizeText('Tự động').canvas; assert.deepEqual(O.effective(st.ledCanvas, [], '').zones, [], 'Tự động: không vùng (cả cửa sổ như trước GĐ17)');
}
// 7) main: lệnh setLedSize chỉ ghi cài đặt + báo cửa sổ; getLedOutput có size/presetId; không đụng nhạc/hàng đợi/Bàn LED (R11)
{
  const main = rd('main/main.js');
  const i = main.indexOf('setLedSize: t =>'); assert.ok(i > 0, 'có methods.setLedSize');
  const fn = main.slice(i, main.indexOf('ledMapSave:', i));
  assert.ok(/outputs\.parseSizeText\(t\)/.test(fn) && /settings\.ledCanvas = keepOffset\(r\.canvas\)/.test(fn) && /ledOutputPush\(\)/.test(fn), 'parse -> ghi ledCanvas -> báo cửa sổ');
  assert.ok(/!r\.ok/.test(fn) && /error:\s*r\.error/.test(fn) && fn.indexOf('!r.ok') < fn.indexOf('settings.ledCanvas'), 'chuỗi sai thì trả lỗi và chưa ghi gì');
  assert.ok(!/controller|ctl\.|player|mixer|screenApply|setScreen/.test(fn), 'setLedSize không đụng nhạc/hàng đợi/Bàn LED/màn hình (R11)');
  assert.ok(/size:\s*outputs\.sizeSource\(/.test(main) && /presetId:\s*outputs\.presetIdOf\(/.test(main), 'getLedOutput trả size + presetId');
}
// 8) dashboard: mục trong Cài đặt chỉ khi không ở KARAOKE (R9), gọi đúng 2 lệnh có sẵn ở main
{
  const js = rd('renderer/dashboard.js'), main = rd('main/main.js');
  assert.ok(/\.\.\.\(!inKaraoke\(\)\s*\?\s*\[\{\s*label:\s*'Kích thước xuất ra LED: '[^\]]*run:\s*showLedSize/.test(js), 'mục Cài đặt chỉ hiện khi !inKaraoke()');
  assert.ok(/const ledInfo = !inKaraoke\(\) \? await ledSizeInfo\(\) : null/.test(js), 'KARAOKE: không hỏi main thêm gì khi mở Cài đặt');
  const i = js.indexOf('async function showLedSize()'), seg = js.slice(js.indexOf('async function ledSizeInfo()'), js.indexOf('async function showSettings()'));
  assert.ok(i > 0); const calls = new Set([...seg.matchAll(/bridge\.call\('(\w+)'/g)].map(m => m[1]));
  assert.deepEqual([...calls].sort(), ['getLedOutput', 'setLedSize'], 'phần cỡ LED chỉ gọi getLedOutput / setLedSize');
  for (const m of calls) assert.ok(new RegExp('\\b' + m + ':').test(main), 'main có lệnh ' + m);
}
// 9) test mới nằm trong chuỗi check
{ const pkg = JSON.parse(rd('package.json')); assert.ok(pkg.scripts.check.includes('led-size-test.js') && pkg.scripts['check:ui'].includes('led-size-ui-test.js'), 'led-size-test / led-size-ui-test nằm trong check / check:ui'); }
console.log('17.8 cỡ xuất ra LED (Tự động / nhập Rộng × Cao): đọc chuỗi, ép khoảng + báo clamped, nhãn/nguồn/mẫu khớp, lưu & nhớ, setLedSize (R11), mục Cài đặt chỉ FULL/SMIX (R9): đạt');
