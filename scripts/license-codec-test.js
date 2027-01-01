'use strict';
const assert = require('assert'), C = require('../main/licensecodec');
for (let n = 1; n < 100; n++) { const b = require('crypto').randomBytes(n); assert(C.decode(C.encode(b)).equals(b)); }
assert.strictEqual(C.crc16(Buffer.from('123456789')), 0x29b1);
assert(C.decode('OIL0').equals(C.decode('0110')));
assert.strictEqual(C.decode('U0'), null);
console.log('license-codec-test OK');
