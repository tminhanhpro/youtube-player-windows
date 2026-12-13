'use strict';
const assert = require('assert');
const { normalize } = require('../main/supporturl');
assert.strictEqual(normalize('zalo.me/0900000000'), 'https://zalo.me/0900000000');
assert.strictEqual(normalize(' https://m.me/abc '), 'https://m.me/abc');
for (const bad of ['', '   ', null, 5, 'http://a.com', 'file:///c:/x', 'javascript:alert(1)', 'https://u:p@a.com', 'https://localhost', 'a b.com', 'https://a.com/' + 'x'.repeat(600)])
  assert.strictEqual(normalize(bad), '', String(bad).slice(0, 40));
console.log('support-url-test: OK');
