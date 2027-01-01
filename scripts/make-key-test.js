'use strict';
// K7 — lệnh cấp khoá: init, sign (ghi sổ, serial tăng dần), doc; khoá riêng và sổ nằm ngoài dự án.
const assert = require('assert'), fs = require('fs'), os = require('os'), path = require('path'), { execFileSync } = require('child_process');
const M = require('./make-key'), L = require('../main/licensekey');
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'mk-'));
const env = { SLED_PRIVATE_KEY: path.join(dir, 'k.seed'), SLED_LEDGER: path.join(dir, 'so.csv'), SLED_PUB_FILE: path.join(dir, 'license-pub.js') };
const run = (...a) => M.main(a, env), CODE = 'ABCD-EFGH-JKMN-PQRS';
assert.throws(() => run('sign', CODE, '0900000001'), /Chưa có khoá riêng/);
run('init');
assert(/^[0-9a-f]{64}\n$/.test(fs.readFileSync(env.SLED_PRIVATE_KEY, 'utf8')));
const pub = require(env.SLED_PUB_FILE);
assert(/BEGIN PUBLIC KEY/.test(pub));
assert.throws(() => run('init'), /đã có khoá công khai/);
const first = run('sign', CODE, '0900 000 001').split('\n')[0];
let r = L.verifyKey(first, CODE, pub, Date.now(), { customer: L.customerCode('0900000001') });
assert(r.ok && r.serial === 1 && r.until === '' && r.maxMachines === 1);
const second = run('sign', 'abcdefghjkmnpqrs', '0900000002', '2099-12-31', '3').split('\n')[0];
r = L.verifyKey(second, CODE, pub);
assert(r.ok && r.serial === 2 && r.until === '2099-12-31' && r.maxMachines === 3);
assert.deepStrictEqual(M.ledger(env.SLED_LEDGER).map(x => x.serial), [1, 2]);
// Excel lưu lại bằng «;» + BOM + CRLF vẫn đọc được, serial không lùi.
fs.writeFileSync(env.SLED_LEDGER, '\uFEFF' + fs.readFileSync(env.SLED_LEDGER, 'utf8').trim().replace(/,/g, ';').replace(/\n/g, '\r\n'));
assert.strictEqual(L.verifyKey(run('sign', CODE, '0900000001').split('\n')[0], CODE, pub).serial, 3);
const transfer = m => 'SLEDX-' + Buffer.from(JSON.stringify(m)).toString('base64url');
assert(/Khớp sổ: SĐT 0900000002/.test(run('doc', transfer({ m: CODE, s: 2, d: '2026-12-30' }))));
assert(/không có serial/.test(run('doc', transfer({ m: CODE, s: 99 }))));
assert(/cho máy/.test(run('doc', transfer({ m: 'AAAA-AAAA-AAAA-AAAA', s: 2 }))));
assert.throws(() => run('doc', 'SLEDX-abc'), /Không đọc được/);
for (const bad of [['XYZ', '0900000001'], [CODE, '12'], [CODE, 'abc0900000001'], [CODE, '0900000001', '2027-02-30'], [CODE, '0900000001', '2000-01-01'], [CODE, '0900000001', '-', '0']])
  assert.throws(() => run('sign', ...bad), Error, bad.join(' '));
assert.strictEqual(M.ledger(env.SLED_LEDGER).length, 3, 'đầu vào sai không ghi sổ');
fs.appendFileSync(env.SLED_LEDGER, '\nrác\n');
assert.throws(() => run('sign', CODE, '0900000001'), /Sổ cấp khoá hỏng/);
assert.throws(() => M.main(['init'], Object.assign({}, env, { SLED_PRIVATE_KEY: path.join(__dirname, 'k.seed') })), /bên trong thư mục dự án/);
assert.throws(() => execFileSync(process.execPath, [path.join(__dirname, 'make-key.js')], { stdio: 'pipe' }), /Dùng:/);
console.log('make-key-test OK');
