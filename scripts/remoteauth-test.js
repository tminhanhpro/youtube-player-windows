'use strict';
const assert = require('assert');
const A = require('../main/remoteauth');
// ---- PIN
assert.strictEqual(A.newPin(() => 0), '000000'); assert.strictEqual(A.newPin(() => 42), '000042'); assert.strictEqual(A.newPin(() => 999999), '999999');
for (let i = 0; i < 500; i++) assert.ok(A.PIN_RE.test(A.newPin()), 'PIN thật luôn 6 số');
for (let i = 0; i < 200; i++) { const p = A.newPins(); assert.ok(A.PIN_RE.test(p.operator) && A.PIN_RE.test(p.admin) && p.operator !== p.admin); }
let p = A.newPins(() => 7); assert.deepStrictEqual(p, { operator: '000007', admin: '000008' }, 'rnd hỏng vẫn ra cặp khác nhau');
assert.deepStrictEqual(A.newPins(() => 999999), { operator: '999999', admin: '000000' });
assert.ok(new Set(Array.from({ length: 50 }, () => A.newPin())).size > 40, 'PIN thật ngẫu nhiên (không lặp một số)');
for (const bad of [null, undefined, 5, 'x', {}, { operator: '123456' }, { operator: '12345', admin: '654321' }, { operator: 'abcdef', admin: '654321' }, { operator: 123456, admin: 654321 }, { operator: '123456', admin: '123456' }, { operator: '1234567', admin: '654321' }]) assert.strictEqual(A.normPins(bad), null);
assert.deepStrictEqual(A.normPins({ operator: '123456', admin: '654321', extra: 1 }), { operator: '123456', admin: '654321' });
// ---- quyền
assert.ok(A.roleAtLeast('admin', 'operator') && A.roleAtLeast('admin', 'admin') && A.roleAtLeast('operator', 'operator'));
assert.ok(!A.roleAtLeast('operator', 'admin') && !A.roleAtLeast(null, 'operator') && !A.roleAtLeast('root', 'operator') && !A.roleAtLeast('admin', 'root') && !A.roleAtLeast('__proto__', 'operator'));
assert.deepStrictEqual(A.requireRole('admin', 'admin'), { ok: true }); assert.deepStrictEqual(A.requireRole('operator', 'operator'), { ok: true });
assert.deepStrictEqual(A.requireRole('operator', 'admin'), { ok: false, status: 403, code: 'FORBIDDEN' });
for (const r of [null, undefined, '', 'x', 'constructor']) assert.deepStrictEqual(A.requireRole(r, 'operator'), { ok: false, status: 401, code: 'UNAUTHORIZED' });
// ---- đăng nhập
let t = 1000000; const pins = { operator: '111111', admin: '222222' };
const auth = A.createAuth({ getPins: () => pins, getToken: () => 'TOKEN-QR', now: () => t });
const ip = '192.168.1.5';
assert.deepStrictEqual(auth.check({ ip, token: 'TOKEN-QR' }), { ok: true, role: 'operator', locked: false, retryAfter: 0, reason: 'TOKEN' }, 'token QR cũ = Operator');
assert.strictEqual(auth.check({ ip, pin: '111111' }).role, 'operator'); assert.strictEqual(auth.check({ ip, pin: '222222' }).role, 'admin');
assert.strictEqual(auth.check({ ip }).reason, 'NONE'); assert.strictEqual(auth.check().reason, 'NONE'); assert.strictEqual(auth.check({ ip, pin: '' }).reason, 'NONE');
for (const bad of [123456, null, {}, ['111111']]) assert.strictEqual(auth.check({ ip, pin: bad }).reason, 'NONE');
// token sai không đếm; token đúng + PIN sai → vào bằng token
for (let i = 0; i < 20; i++) assert.strictEqual(auth.check({ ip, token: 'sai' }).reason, 'NONE');
assert.strictEqual(auth.size(), 0, 'token sai không tạo bộ đếm PIN');
assert.strictEqual(auth.check({ ip, token: 'TOKEN-QR', pin: 'sai' }).role, 'operator');
// 5 lần sai → khoá 30 giây, kể cả nhập đúng trong lúc khoá
for (let i = 1; i <= 4; i++) { const r = auth.check({ ip, pin: '000000' }); assert.deepStrictEqual([r.ok, r.locked, r.reason], [false, false, 'BAD_PIN'], 'lần sai ' + i); }
let r = auth.check({ ip, pin: '000000' }); assert.deepStrictEqual([r.ok, r.locked, r.retryAfter], [false, true, 30]);
t += 10000; r = auth.check({ ip, pin: '222222' }); assert.deepStrictEqual([r.ok, r.locked, r.reason, r.retryAfter], [false, true, 'LOCKED', 20], 'đang khoá thì PIN đúng cũng không vào');
assert.strictEqual(auth.check({ ip, token: 'TOKEN-QR' }).ok, true, 'token QR vẫn vào được khi PIN đang khoá');
assert.strictEqual(auth.check({ ip: '192.168.1.6', pin: '222222' }).role, 'admin', 'khoá theo từng địa chỉ');
t += 20000; r = auth.check({ ip, pin: '222222' }); assert.strictEqual(r.role, 'admin', 'hết 30 giây thì vào được');
// sau khi hết khoá, bộ đếm bắt đầu lại; nhập đúng xoá bộ đếm
for (let i = 0; i < 4; i++) auth.check({ ip, pin: '999999' });
assert.strictEqual(auth.check({ ip, pin: '111111' }).ok, true);
for (let i = 0; i < 4; i++) assert.strictEqual(auth.check({ ip, pin: '999999' }).locked, false, 'nhập đúng đã xoá bộ đếm');
assert.strictEqual(auth.check({ ip, pin: '999999' }).locked, true);
auth.reset(ip); assert.strictEqual(auth.check({ ip, pin: '111111' }).ok, true);
// PIN đổi thì PIN cũ hết hiệu lực; chưa có PIN
pins.operator = '333333'; assert.strictEqual(auth.check({ ip, pin: '111111' }).ok, false); assert.strictEqual(auth.check({ ip, pin: '333333' }).role, 'operator');
const none = A.createAuth({ getPins: () => null, getToken: () => 'T', now: () => t });
assert.strictEqual(none.check({ ip, pin: '111111' }).reason, 'NO_PINS'); assert.strictEqual(none.check({ ip, token: 'T' }).role, 'operator');
assert.doesNotThrow(() => A.createAuth({ getPins: () => { throw new Error('x'); }, getToken: () => 'T' }).check({ token: 'T' }));
// bộ nhớ có trần
const many = A.createAuth({ getPins: () => pins, getToken: () => 'T', now: () => t });
for (let i = 0; i < 2000; i++) many.check({ ip: '10.0.' + (i >> 8) + '.' + (i & 255), pin: '000001' });
assert.ok(many.size() <= 501, 'bộ đếm không phình vô hạn: ' + many.size());
console.log('remoteauth-test: OK');
