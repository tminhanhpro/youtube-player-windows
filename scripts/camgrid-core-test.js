'use strict';
// U10.5c-2 (node) — logic thuần «Mất camera» trên ô lưới (renderer/camgrid-core.js): ghép id clip Bàn LED về clip lưới (khớp main/mixer.js camClip),
// suy ra clip nào mất thiết bị từ enumerateDevices (không đoán khi chưa có quyền), tên thiết bị.
const assert = require('assert');
const K = require('../renderer/camgrid-core');
const { camClip } = require('../main/mixer');

assert.equal(K.LOST_TEXT, 'Mất camera'); assert.ok(/Đổi camera/.test(K.LOST_HINT));
// baseOf giống main/mixer.js camClip (id clip Bàn LED = 'cam:<base>:<hash>')
const g1 = { id: 'kAbc-123_x', type: 'cam', name: 'Cam 1', deviceId: 'dev-A' }, g2 = { id: 'k!!ZZ??9', type: 'cam', name: 'Cam 2', deviceId: 'dev-B' }, fx = { id: 'kfx1', type: 'fx', name: 'x' };
const longId = { id: 'k' + 'a'.repeat(40), type: 'cam', name: 'Dài', deviceId: 'dev-C' };
for (const g of [g1, g2, longId]) {
  const lc = camClip(g); assert.ok(lc && lc.id.startsWith('cam:'), 'camClip dựng được');
  assert.equal(K.gridIdOf(lc.id, [fx, g1, g2, longId]), g.id, 'ghép về clip lưới: ' + g.id);
}
assert.equal(K.baseOf('k!!ZZ??9'), 'kZZ9'); assert.equal(K.baseOf('k' + 'a'.repeat(40)).length, 20); assert.equal(K.baseOf(null), 'x'); assert.equal(K.baseOf('!!'), 'x');
assert.equal(K.gridIdOf('cam:zzz:1', [g1]), '', 'không khớp'); assert.equal(K.gridIdOf(5, [g1]), ''); assert.equal(K.gridIdOf('cam:kAbc-123_x:1', null), '');
assert.equal(K.gridIdOf(camClip(g1).id, [fx]), '', 'chỉ khớp clip loại cam');
assert.equal(K.gridIdOf('cam:kAbc-123_xyz:1', [g1]), '', 'không khớp tiền tố dở dang (đòi dấu ":" sau phần gốc)');

// lostByDevices
const v = (deviceId, label) => ({ kind: 'videoinput', deviceId, label: label || '' }), a = { kind: 'audioinput', deviceId: 'dev-B', label: 'mic' };
let l = K.lostByDevices([g1, g2, fx], [v('dev-A', 'Logi'), a]);
assert.deepEqual([...l], [g2.id], 'dev-B chỉ có ở thiết bị âm thanh = camera B mất; fx bị bỏ qua');
assert.deepEqual([...K.lostByDevices([g1, g2], [v('dev-A'), v('dev-B')])], [], 'đủ thiết bị = không mất');
assert.equal(K.lostByDevices([g1], [v(''), v('')]), null, 'chưa có quyền (deviceId rỗng): không kết luận');
assert.equal(K.lostByDevices([g1], []), null, 'không có thiết bị nào: không kết luận (có thể chỉ là chưa cấp quyền)');
assert.equal(K.lostByDevices([fx], [v('dev-A')]), null, 'không có clip camera'); assert.equal(K.lostByDevices(null, [v('x')]), null); assert.equal(K.lostByDevices([g1], null), null);
assert.equal(K.lostByDevices([{ id: 'kq', type: 'cam' }], [v('dev-A')]), null, 'clip cam thiếu deviceId: bỏ qua, không kết luận (không báo mất)');

// deviceLabel
assert.equal(K.deviceLabel(v('x', ' Logitech C920 '), 0), 'Logitech C920'); assert.equal(K.deviceLabel(v('x', ''), 1), 'Camera 2'); assert.equal(K.deviceLabel(null, 0), 'Camera 1'); assert.equal(K.deviceLabel({}, undefined), 'Camera 1');
console.log('camgrid-core-test OK');
