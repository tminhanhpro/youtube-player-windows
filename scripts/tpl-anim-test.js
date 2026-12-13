'use strict';
// U12.4b.a — hiệu ứng xuất hiện theo lớp (layer.anim): lịch thuần của renderer/tpl.js (animNorm/animState/animBusy/charGroups),
// làm sạch ở main/templates.js, mẫu cũ không đổi (R2), giá trị lạ về an toàn (R4).
const assert = require('assert');
const T = require('../main/templates');
const P = require('../renderer/tpl.js');

// 1) danh sách trùng nhau main = renderer
assert.deepStrictEqual(T.ANIMS, P.ANIMS, 'ANIMS main = renderer');
assert.deepStrictEqual(P.ANIMS, ['none', 'fade', 'slide-left', 'slide-right', 'slide-up', 'slide-down', 'zoom', 'type', 'glow', 'shimmer']);

// 2) animNorm: lạ -> không hiệu ứng; số bị ép
for (const bad of [undefined, null, 'fade', 5, [], {}, { in: 'bay' }, { in: 'none' }]) assert.strictEqual(P.animNorm(bad, 'text').in, 'none', 'lạ/không có -> none: ' + JSON.stringify(bad));
assert.strictEqual(P.animNorm({ in: 'type' }, 'shape').in, 'none', 'lớp hình không gõ chữ');
assert.strictEqual(P.animNorm({ in: 'shimmer' }, 'shape').in, 'none', 'lớp hình không có vệt sáng');
assert.strictEqual(P.animNorm({ in: 'fade' }, 'shape').in, 'fade');
assert.deepStrictEqual(P.animNorm({ in: 'zoom', delay: -5, dur: 1e9, loop: 'có' }, 'text'), { in: 'zoom', delay: 0, dur: 10000, loop: false });
assert.deepStrictEqual(P.animNorm({ in: 'zoom', delay: '700', dur: '50', loop: true }, 'text'), { in: 'zoom', delay: 700, dur: 100, loop: true });

// 3) animState — từng hiệu ứng: trước giờ / giữa / xong
const A = (i, o) => P.animNorm(Object.assign({ in: i, delay: 500, dur: 1000 }, o || {}), 'text');
const near = (a, b, m) => assert.ok(Math.abs(a - b) < 1e-9, m + ' (được ' + a + ', mong ' + b + ')');
assert.deepStrictEqual(P.animState(P.animNorm(null), 123), { op: 1, dx: 0, dy: 0, sc: 1, chars: 1, glow: 0, shim: null }, 'không hiệu ứng = trạng thái trung tính');
for (const k of ['fade', 'slide-left', 'slide-right', 'slide-up', 'slide-down', 'zoom', 'glow']) {
  const a = A(k), pre = P.animState(a, 100), mid = P.animState(a, 1000), end = P.animState(a, 1500), late = P.animState(a, 99999);
  near(pre.op, 0, k + ' trước giờ ẩn'); assert.ok(mid.op > 0 && mid.op <= 1, k + ' giữa chừng đang hiện');
  near(end.op, 1, k + ' xong hiện rõ'); assert.deepStrictEqual(end, late, k + ' xong thì đứng yên'); near(end.dx, 0, k); near(end.dy, 0, k); near(end.sc, 1, k); near(end.glow, 0, k + ' hết sáng khi xong');
}
const ease = p => 1 - Math.pow(1 - p, 3);
near(P.animState(A('fade'), 1000).op, ease(0.5), 'fade dùng easeOut');
assert.ok(P.animState(A('slide-left'), 500).dx === -P.ANIM_SLIDE && P.animState(A('slide-left'), 500).dy === 0, 'slide-left bắt đầu bên trái');
assert.ok(P.animState(A('slide-right'), 500).dx === P.ANIM_SLIDE, 'slide-right bắt đầu bên phải');
assert.ok(P.animState(A('slide-up'), 500).dy === P.ANIM_SLIDE, 'slide-up đi lên từ dưới');
assert.ok(P.animState(A('slide-down'), 500).dy === -P.ANIM_SLIDE, 'slide-down đi xuống từ trên');
near(P.animState(A('zoom'), 500).sc, 0.6, 'zoom bắt đầu 60%');
near(P.animState(A('type'), 500).chars, 0, 'gõ chữ chưa có chữ'); near(P.animState(A('type'), 1000).chars, 0.5, 'gõ chữ nửa'); near(P.animState(A('type'), 9999).chars, 1, 'gõ chữ đủ');
near(P.animState(A('type'), 100).op, 0, 'gõ chữ trước giờ ẩn cả lớp');
assert.ok(P.animState(A('glow'), 700).glow > 0.5, 'glow sáng nhất ở đầu–giữa'); near(P.animState(A('glow'), 500).op, 0, 'glow bắt đầu từ ẩn');
// shimmer: chữ luôn thấy; vệt chạy 0→1 rồi tắt
near(P.animState(A('shimmer'), 100).op, 1, 'shimmer chữ luôn thấy'); assert.strictEqual(P.animState(A('shimmer'), 100).shim, null);
near(P.animState(A('shimmer'), 1000).shim, 0.5, 'vệt giữa chữ'); assert.strictEqual(P.animState(A('shimmer'), 9000).shim, null, 'không lặp thì hết vệt');
// 4) lặp
const L = A('fade', { loop: true }), cyc = 1000 + P.ANIM_HOLD + P.ANIM_OUT;
near(P.animState(L, 500 + 1000).op, 1, 'lặp: xong thì rõ'); near(P.animState(L, 500 + cyc).op, 0, 'lặp: chu kỳ sau bắt đầu lại từ ẩn');
assert.deepStrictEqual(P.animState(L, 500 + 400), P.animState(L, 500 + cyc + 400), 'lặp: hai chu kỳ giống hệt');
const out = P.animState(L, 500 + 1000 + P.ANIM_HOLD + P.ANIM_OUT / 2); near(out.op, 0.5, 'lặp: mờ đi nửa chừng ở pha tắt');
assert.ok(P.animState(A('shimmer', { loop: true }), 500 + cyc + 500).shim != null, 'shimmer lặp: chu kỳ sau lại có vệt');
near(P.animState(A('shimmer', { loop: true }), 500 + 1000 + P.ANIM_HOLD + 100).op, 1, 'shimmer không bị mờ ở pha tắt');
// 5) busy
assert.strictEqual(P.animBusy(A('fade'), 1400), true); assert.strictEqual(P.animBusy(A('fade'), 1500), false); assert.strictEqual(P.animBusy(L, 1e9), true); assert.strictEqual(P.animBusy(P.animNorm(null), 0), false);
// 6) không NaN / giá trị bẩn
for (const t of [NaN, undefined, -1, Infinity]) { const s = P.animState(A('zoom'), t); for (const v of [s.op, s.dx, s.dy, s.sc, s.chars, s.glow]) assert.ok(Number.isFinite(v), 'hữu hạn khi t=' + t); }
// 7) tách cụm ký tự (dấu kết hợp đi cùng chữ)
assert.deepStrictEqual(P.charGroups('Đạt'), ['Đ', 'ạ', 't']);
assert.deepStrictEqual(P.charGroups('éa'), ['é', 'a'], 'dấu rời đi với chữ trước');
assert.deepStrictEqual(P.charGroups('a b'), ['a', ' ', 'b']); assert.deepStrictEqual(P.charGroups(null), []);
console.log('U12.4b.a lịch hiệu ứng (animState): 9 kiểu, lặp, tắt dần, không NaN: đạt');

// 8) làm sạch (R2: mẫu cũ ra y như trước; R4: lạ về an toàn)
const base = { id: 'a', type: 'text', text: 'Chúc mừng' }, used = () => new Set();
assert.ok(!('anim' in T.sanitizeLayer(base, used())), 'lớp cũ không có anim');
for (const bad of [{ in: 'none' }, { in: 'bay' }, 'fade', 7, null, []]) assert.ok(!('anim' in T.sanitizeLayer({ ...base, anim: bad }, used())), 'anim lạ bị bỏ: ' + JSON.stringify(bad));
assert.deepStrictEqual(T.sanitizeLayer({ ...base, anim: { in: 'type', delay: '1200', dur: 99999, loop: true } }, used()).anim, { in: 'type', delay: 1200, dur: 10000, loop: true });
assert.deepStrictEqual(T.sanitizeLayer({ ...base, anim: { in: 'glow' } }, used()).anim, { in: 'glow', delay: 0, dur: 1000, loop: false }, 'thiếu số -> mặc định');
const sh = { id: 'b', type: 'shape', shape: 'frame' };
assert.ok(!('anim' in T.sanitizeLayer({ ...sh, anim: { in: 'type' } }, used())), 'hình không gõ chữ');
assert.strictEqual(T.sanitizeLayer({ ...sh, anim: { in: 'slide-up', dur: 600 } }, used()).anim.in, 'slide-up');
// problems() cho mẫu có sẵn
const prob = l => T.problems({ id: 'x', name: 'x', scenes: [{ layers: [l] }] }).filter(p => /anim/.test(p));
assert.deepStrictEqual(prob({ ...base, anim: { in: 'shimmer', delay: 100, dur: 900, loop: true } }), []);
assert.strictEqual(prob({ ...base, anim: { in: 'bay' } }).length, 1); assert.strictEqual(prob({ ...base, anim: { in: 'fade', delay: -1, dur: 5 } }).length, 2); assert.strictEqual(prob({ ...base, anim: 'fade' }).length, 1);
assert.strictEqual(prob({ ...sh, anim: { in: 'shimmer' } }).length, 1, 'hình + shimmer bị báo');
// mẫu có sẵn vẫn sạch và không có anim; qua resolve() vẫn giữ anim
const Lb = T.loadBuiltin(require('path').join(__dirname, '..', 'renderer', 'templates'));
assert.deepStrictEqual(Lb.problems, []); assert.ok(Lb.list.length >= 11);
for (const t of Lb.list) for (const sc of t.scenes) for (const l of sc.layers) assert.ok(!l.anim || (T.ANIMS.includes(l.anim.in) && l.anim.in !== 'none'));
const tpl = T.sanitizeTemplate({ id: 'abc', name: 'T', scenes: [{ ms: 5000, layers: [{ ...base, text: '{chuRe}', anim: { in: 'fade', dur: 700 } }] }] });
const r = T.resolve(tpl, { chuRe: 'Đạt' });
assert.strictEqual(r.scenes[0].layers[0].text, 'Đạt'); assert.deepStrictEqual(r.scenes[0].layers[0].anim, { in: 'fade', delay: 0, dur: 700, loop: false }, 'resolve giữ anim');
console.log('U12.4b.a làm sạch: tuỳ chọn, mẫu cũ không đổi, lạ về an toàn, problems() báo đúng chỗ: đạt');
