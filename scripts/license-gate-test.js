'use strict';
const assert = require('assert'), G = require('../main/licensegate');
assert(!G.state({ pub: '', licensed: false }).locked);
assert(!G.state({ pub: 'k', licensed: true }).locked);
assert(G.state({ pub: 'k', trial: { started: false, left: 7 } }).locked);
assert.strictEqual(G.state({ pub: 'k', trial: { started: true, left: 3 } }).label, 'Dùng thử: còn 3 ngày');
assert(G.state({ pub: 'k', trial: { started: true, left: 0 } }).locked);
assert(G.isPro('recStart') && G.isPro('setMode', ['SMIX']) && !G.isPro('setMode', ['KARAOKE']) && !G.isPro('recStop'));
console.log('license-gate-test OK');
