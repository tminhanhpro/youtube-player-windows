'use strict';
// 13.7 — phía main: T-bar kéo tay trong main/mixer.js (tbar), kiểu Merge/Wipe được làm sạch đúng, nối main.js (mixerTbar chỉ đổi cảnh, không đụng nhạc).
const assert = require('assert'), fs = require('fs'), path = require('path');
const { Mixer, normTrans, normClip } = require('../main/mixer');

const A = { id: 'clip-a', name: 'A', kind: 'image', path: 'D:\\a.png' }, B = { id: 'clip-b', name: 'B', kind: 'image', path: 'D:\\b.png' };
let t = 100; const out = []; const m = new Mixer(c => out.push(c), () => t);
const last = () => out[out.length - 1];

// 1) kiểu chuyển cảnh: merge/wipe hợp lệ, hướng wipe lạ về left, kiểu lạ về fade, ms ép 0..10000
assert.deepStrictEqual(normTrans({ type: 'merge', ms: 500 }), { type: 'merge', ms: 500 });
assert.deepStrictEqual(normTrans({ type: 'wipe', ms: 1000, dir: 'up' }), { type: 'wipe', ms: 1000, dir: 'up' });
assert.deepStrictEqual(normTrans({ type: 'wipe', ms: 1000, dir: 'xoay' }), { type: 'wipe', ms: 1000, dir: 'left' });
assert.deepStrictEqual(normTrans({ type: 'wipe', ms: 99999 }), { type: 'wipe', ms: 10000, dir: 'left' });
assert.strictEqual(normTrans({ type: 'cubezoom' }).type, 'cubezoom', '13.17: CubeZoom là kiểu hợp lệ'); assert.strictEqual(normTrans({ type: 'spin3d' }).type, 'fade', 'kiểu chưa hỗ trợ vẫn về fade');
assert.deepStrictEqual(m.setTrans({ type: 'wipe', ms: 700, dir: 'down' }), { type: 'wipe', ms: 700, dir: 'down' });
assert.deepStrictEqual(m.state().trans, { type: 'wipe', ms: 700, dir: 'down' }, 'state nhớ kiểu + hướng');
// state() không có thêm khoá nào do T-bar (giữ nguyên hình dạng 13.1)
assert.deepStrictEqual(Object.keys(m.state()).sort(), ['ftb', 'onAir', 'preview', 'program', 'trans', 'v']);

// 2) chưa có clip / p hỏng / p = 0 khi chưa kéo: không làm gì, không phát lệnh
assert.strictEqual(m.tbar(0.5), null); m.doPreview(A); out.length = 0;
assert.strictEqual(m.tbar(0), null); assert.strictEqual(m.tbar(NaN), null); assert.strictEqual(m.tbar('x'), null); assert.strictEqual(m.tbar(undefined), null);
assert.strictEqual(out.length, 0, 'không phát lệnh'); assert.strictEqual(m.onAir, 'K');

// 3) kéo từ Karaoke: giữa chừng chỉ phát lệnh tbar, CHƯA lên sóng; kiểu theo kiểu đang chọn (wipe xuống)
let r = m.tbar(0.25);
assert.deepStrictEqual(r.trans, { type: 'wipe', ms: 700, dir: 'down' }); assert.strictEqual(r.done, false);
assert.deepStrictEqual(last(), { type: 'tbar', p: 0.25, clip: r.clip, trans: r.trans }); assert.strictEqual(m.state().onAir, 'K', 'giữa chừng chưa lên sóng');
m.tbar(0.6); assert.strictEqual(last().p, 0.6); assert.strictEqual(out.length, 2);
// p ngoài khoảng bị ép
m.tbar(-3); assert.deepStrictEqual([last().type, last().p], ['tbar', 0], 'p<0 = huỷ'); assert.strictEqual(m.tb, null);
m.tbar(0.4); m.tbar(7); assert.deepStrictEqual([last().type, last().p], ['tbar', 1], 'p>1 ép về 1 = lên sóng');
{
  const s = m.state(); assert.strictEqual(s.onAir, 'CLIP'); assert.strictEqual(s.program.clipId, 'clip-a'); assert.strictEqual(m.tb, null, 'xong thì không còn T-bar dở');
}
// 4) kéo xong rồi kéo tiếp cùng clip: không làm gì (đã lên sóng)
out.length = 0; assert.strictEqual(m.tbar(0.5), null); assert.strictEqual(out.length, 0);

// 5) kéo sang clip khác (đang CLIP): kiểu Cut/lạ thì chạy như fade; huỷ giữa chừng giữ nguyên hình cũ
m.setTrans({ type: 'cut' }); m.doPreview(B); out.length = 0;
r = m.tbar(0.3); assert.strictEqual(r.trans.type, 'fade', 'kéo tay không có kiểu Cut → fade');
assert.strictEqual(m.state().program.clipId, 'clip-a', 'giữa chừng: Program vẫn là a');
m.tbar(0); assert.strictEqual(last().p, 0); assert.strictEqual(m.state().program.clipId, 'clip-a', 'huỷ: vẫn là a'); assert.strictEqual(m.tb, null);
assert.strictEqual(m.tbar(0), null, 'đã huỷ rồi: p=0 không phát thêm lệnh');

// 6) đích được giữ từ lần kéo đầu: đổi Preview giữa chừng không đổi đích
m.setTrans({ type: 'merge', ms: 500 }); m.doPreview(B); m.tbar(0.2); const keep = last().clip.id;
m.doPreview(A); m.tbar(0.5); assert.deepStrictEqual([keep, last().clip.id], ['clip-b', 'clip-b'], 'đích vẫn là b');
m.tbar(1); assert.strictEqual(m.state().program.clipId, 'clip-b'); assert.strictEqual(last().trans.type, 'merge');

// 7) take / cut / toK giữa chừng kết thúc T-bar (cửa sổ tự huỷ khi nhận lệnh này)
m.doPreview(A); m.tbar(0.4); assert.ok(m.tb); m.take(); assert.strictEqual(m.tb, null, 'take huỷ T-bar'); assert.strictEqual(m.state().program.clipId, 'clip-a');
m.doPreview(B); m.tbar(0.4); assert.ok(m.tb); m.cut(); assert.strictEqual(m.tb, null, 'cut huỷ T-bar');
m.doPreview(A); m.tbar(0.4); assert.ok(m.tb); out.length = 0; assert.strictEqual(m.toK(), true); assert.strictEqual(m.tb, null, 'toK huỷ T-bar'); assert.strictEqual(last().type, 'toK');
// đang Karaoke + T-bar dở (kéo từ Karaoke): toK vẫn huỷ được (phát toK kiểu cut), rồi không còn gì để về
m.doPreview(B); m.tbar(0.4); assert.strictEqual(m.onAir, 'K'); assert.ok(m.tb); out.length = 0;
assert.strictEqual(m.toK(), true); assert.deepStrictEqual(last(), { type: 'toK', trans: { type: 'cut', ms: 0 } }); assert.strictEqual(m.tb, null); assert.strictEqual(m.toK(), false);

// 8) clip hỏng truyền vào lần kéo đầu: bỏ qua; tbar không đụng FTB
assert.strictEqual(m.tbar(0.5, { name: 'không id' }), null); assert.strictEqual(m.tb, null);
m.ftb(true, 0); m.doPreview(A); m.tbar(0.5); assert.strictEqual(m.state().ftb, true, 'T-bar không đổi FTB'); m.tbar(0);

// 9) nối main.js: mixerTbar có mặt, qua ledClip, chỉ đổi cảnh (R11)
const src = fs.readFileSync(path.join(__dirname, '..', 'main', 'main.js'), 'utf8');
const line = src.split('\n').find(l => /^\s*mixerTbar:/.test(l)); assert.ok(line, 'methods.mixerTbar có mặt');
assert.ok(/ledClip\(/.test(line) && /mixer\.tbar\(/.test(line), 'mixerTbar: kiểm clip qua ledClip rồi gọi mixer.tbar');
assert.ok(!/\b(ctl|controller|screenApply|setScreen|player)\b/.test(line), 'mixerTbar không đụng nhạc/hàng đợi/màn hình (R11)');
console.log('13.7 main (T-bar: kéo giữa chừng/hết cỡ/huỷ, đích giữ từ lần kéo đầu, take/cut/toK huỷ T-bar, kiểu merge/wipe + hướng, không đụng nhạc): đạt');
