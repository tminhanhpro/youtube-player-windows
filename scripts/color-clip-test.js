'use strict';
// U10.6a — dữ liệu clip màu đơn sắc.
const assert = require('assert');
const { sanitizeClip, sameSrc, TYPES } = require('../main/clips');
assert(TYPES.includes('color'));
const c = sanitizeClip({ id: 'kabc123', type: 'color', hex: ' #FF8800 ' });
assert(c, 'clip màu hợp lệ phải được nhận');
assert.strictEqual(c.hex, '#ff8800');
assert.strictEqual(c.name, 'Màu #ff8800');
for (const hex of [undefined, '', 'red', '#fff', '#12345g', 'url(x)']) assert.strictEqual(sanitizeClip({ id: 'kabc123', type: 'color', hex }), null, String(hex));
assert(sameSrc(c, { type: 'color', hex: '#FF8800' }));
assert(!sameSrc(c, { type: 'color', hex: '#000000' }));
console.log('color-clip-test: OK');
