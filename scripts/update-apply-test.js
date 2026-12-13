'use strict';
const assert = require('assert'), fs = require('fs'), os = require('os'), path = require('path'), crypto = require('crypto');
const { download, SCRIPT } = require('../main/updateapply');
const dest = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'ua-')), 'n.exe');
const sha = crypto.createHash('sha256').update('abc').digest('hex');
const fetchOf = body => async url => ({ ok: true, url, body: (async function* () { yield Buffer.from(body); })() });
const run = o => download(Object.assign({ url: 'https://a.example/x.exe', sha256: sha, size: 3, dest, fetchFn: fetchOf('abc') }, o));
(async () => {
  assert.deepStrictEqual(await run(), { ok: true }); assert.strictEqual(fs.readFileSync(dest, 'utf8'), 'abc');
  for (const body of ['abd', 'ab', 'abcd']) { assert.strictEqual((await run({ fetchFn: fetchOf(body) })).why, 'BAD_HASH'); assert.ok(!fs.existsSync(dest), 'sai thì xoá'); }
  assert.strictEqual((await run({ url: 'http://a/x' })).why, 'BAD_DATA');
  for (const s of ['Wait-Process', '$Old', '-LiteralPath', 'Start-Process']) assert.ok(SCRIPT.includes(s));
  console.log('update-apply-test: OK (chưa chạy PowerShell)');
})().catch(e => { console.error(e); process.exit(1); });
