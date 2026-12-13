'use strict';
const assert = require('assert'), crypto = require('crypto');
const { check, newer, MAX } = require('../main/updatecheck'), { sign } = require('./sign-manifest');
const k = crypto.generateKeyPairSync('ed25519', { publicKeyEncoding: { type: 'spki', format: 'pem' }, privateKeyEncoding: { type: 'pkcs8', format: 'pem' } });
const server = (body, sig = sign(body, k.privateKey)) => async url => ({ ok: true, url, body: (async function* () { yield Buffer.from(url.endsWith('.sig') ? sig : body); })() });
const run = (o) => check(Object.assign({ url: 'https://a.example/latest.json', current: '1.6.0', publicKey: k.publicKey }, o));
(async () => {
  const body = '{"version":"1.10.0","notes":"mới"}';
  assert.ok(newer('1.10.0', '1.9.0') && !newer('1.9.0', '1.10.0'));
  assert.deepStrictEqual(await run({ fetchFn: server(body) }), { state: 'NEW', version: '1.10.0', notes: 'mới', file: { url: undefined, sha256: undefined, size: undefined } });
  assert.strictEqual((await run({ fetchFn: server(body), current: '1.10.0' })).state, 'LATEST');
  assert.strictEqual((await run({ fetchFn: server(body, 'AAAA') })).state, 'BAD_SIG');
  assert.strictEqual((await run({ fetchFn: server('x') })).state, 'BAD_DATA');
  assert.strictEqual((await run({ fetchFn: server('x'.repeat(MAX + 1)) })).state, 'BIG');
  assert.strictEqual((await run({ url: 'http://a.example/l.json' })).state, 'NO_URL');
  assert.strictEqual((await run({ publicKey: '' })).state, 'NO_KEY');
  assert.strictEqual((await run({ timeout: 20, fetchFn: (u, o) => new Promise((_, no) => { const h = setTimeout(no, 500); o.signal.addEventListener('abort', () => { clearTimeout(h); no(new Error('abort')); }); }) })).state, 'NET');
  console.log('update-check-test: OK');
})().catch(e => { console.error(e); process.exit(1); });
