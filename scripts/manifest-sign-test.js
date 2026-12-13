'use strict';
const assert = require('assert'), crypto = require('crypto');
const { sign } = require('./sign-manifest'), { verify } = require('../main/manifestsig');
const pair = () => crypto.generateKeyPairSync('ed25519', { publicKeyEncoding: { type: 'spki', format: 'pem' }, privateKeyEncoding: { type: 'pkcs8', format: 'pem' } });
const a = pair(), b = pair(), data = '{"version":"1.7.0"}', sig = sign(data, a.privateKey);
assert.strictEqual(verify(data, sig + '\n', a.publicKey), true);
for (const [d, s, k] of [[data + ' ', sig, a.publicKey], [data, sig, b.publicKey], [data, '', a.publicKey], [data, null, a.publicKey], [data, sig, ''], [data, sig, 'rác']])
  assert.strictEqual(verify(d, s, k), false);
console.log('manifest-sign-test: OK');
