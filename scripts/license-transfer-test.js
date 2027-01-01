'use strict';
const assert = require('assert'), crypto = require('crypto'), fs = require('fs'), os = require('os'), path = require('path');
const L = require('../main/licensekey');
const k = crypto.generateKeyPairSync('ed25519'), code = 'AAAA-BBBB-CCCC-DDDD';
const f = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'lic-')), 'license.json');
assert.strictEqual(L.release(f, code, k.publicKey).ok, false);
const key = L.makeKey(code, k.privateKey, '', { serial: 41 });
assert(L.activate(f, key, code, k.publicKey).ok);
const r = L.release(f, code, k.publicKey);
assert(r.ok && r.transfer.startsWith('SLEDX-'));
const sent = JSON.parse(Buffer.from(r.transfer.slice(6), 'base64url'));
assert.strictEqual(sent.m, code); assert.strictEqual(sent.s, 41);
assert.deepStrictEqual(L.read(f).released, [41]);
assert.strictEqual(L.status(f, code, k.publicKey).ok, false);
assert.strictEqual(L.activate(f, key, code, k.publicKey).reason, 'RELEASED');
// Cùng serial (dù ký lại, khác hạn) vẫn bị chặn; serial mới thì dùng được.
assert.strictEqual(L.activate(f, L.makeKey(code, k.privateKey, '2099-01-01', { serial: 41 }), code, k.publicKey).reason, 'RELEASED');
assert(L.activate(f, L.makeKey(code, k.privateKey, '', { serial: 42 }), code, k.publicKey).ok, 'Key cấp lại phải dùng được');

// «Về mặc định», gói dự án, sao lưu không mang theo và không xoá license.json.
const dir = path.dirname(f), before = fs.readFileSync(f, 'utf8');
const R = require('../main/settingsreset');
const data = { duckLevel: 0.5 }, store = { get: (n, d) => (n in data ? data[n] : d), set: (n, v) => { data[n] = v; }, remove: n => { delete data[n]; } };
for (const n of R.KEYS.concat(R.KEPT)) assert(!/licen[sc]e|installId|trial/i.test(n), n + ' không được nằm trong cài đặt');
(async () => {
  const res = await R.createReset({ store, backupFile: path.join(dir, R.FILE), writeFile: async (p, t) => fs.writeFileSync(p, t) }).run();
  assert(res.ok && res.changed === 1 && res.backup);
  assert.strictEqual(fs.readFileSync(f, 'utf8'), before);
  assert(!/licen[sc]e|installId|SLED-/i.test(fs.readFileSync(path.join(dir, R.FILE), 'utf8')));
  for (const n of ['settingsreset', 'project', 'projectio', 'projectpack', 'projectflow', 'projectundo', 'projectrecent'])
    assert(!/license(\.json|key|_)|installId/i.test(fs.readFileSync(path.join(__dirname, '..', 'main', n + '.js'), 'utf8')), n + '.js không được đụng license');
  console.log('license-transfer-test OK');
})().catch(e => { console.error(e); process.exit(1); });
