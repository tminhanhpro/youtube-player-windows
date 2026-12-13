'use strict';
// Công cụ người bán tools/SLED-Key-Maker.html: key tạo ra phải qua đúng verifyKey của app; khoá riêng từ make-key.js cũng dùng được.
const { chromium } = require('playwright'), path = require('path'), assert = require('assert'), crypto = require('crypto');
const L = require('../main/licensekey');
(async () => {
  const b = await chromium.launch(), p = await b.newPage(), errors = [];
  p.on('pageerror', e => errors.push(String(e))); p.on('dialog', d => d.accept());
  await p.goto('file://' + path.join(__dirname, '..', 'tools', 'SLED-Key-Maker.html'));
  if (!(await p.locator('#support').isHidden())) { console.log('key-maker-ui-test: BỎ QUA (Chromium này chưa có Ed25519)'); await b.close(); return; }
  const CODE = 'ABCD-1234-EF56-7890';
  // 1) tạo cặp khoá → khoá công khai nạp được như main/license-pub.js, key cấp ra qua verifyKey
  await p.click('#gen'); await p.waitForSelector('#genOut:not([hidden])');
  const pubJs = await p.inputValue('#pubText'), pub = new Function('module', pubJs + ';return module.exports;')({ exports: '' });
  assert.ok(/BEGIN PUBLIC KEY/.test(pub));
  await p.fill('#code', 'abcd1234ef567890'); assert.equal(await p.inputValue('#code'), CODE, 'tự chuẩn hoá Mã máy');
  await p.click('#sign'); const key = await p.inputValue('#keyOut');
  assert.deepStrictEqual(L.verifyKey(key, CODE, pub), { ok: true, until: '' });
  assert.strictEqual(L.verifyKey(key, 'AAAA-AAAA-AAAA-AAAA', pub).reason, 'MACHINE', 'key gắn đúng máy');
  // 2) có hạn
  await p.fill('#until', '2027-12-31'); await p.click('#sign');
  assert.deepStrictEqual(L.verifyKey(await p.inputValue('#keyOut'), CODE, pub, new Date(2027, 5, 1).getTime()), { ok: true, until: '2027-12-31' });
  assert.strictEqual(L.verifyKey(await p.inputValue('#keyOut'), CODE, pub, new Date(2028, 0, 2).getTime()).reason, 'EXPIRED');
  // 3) khoá riêng do make-key.js (Node) tạo cũng cấp key được
  const k = crypto.generateKeyPairSync('ed25519'), nodePriv = k.privateKey.export({ type: 'pkcs8', format: 'pem' }), nodePub = k.publicKey.export({ type: 'spki', format: 'pem' });
  await p.fill('#pem', nodePriv); await p.fill('#until', ''); await p.click('#sign');
  assert.strictEqual(L.verifyKey(await p.inputValue('#keyOut'), CODE, nodePub).ok, true);
  // 4) đầu vào xấu: báo lỗi, không tạo key
  await p.fill('#code', 'XYZ'); await p.click('#sign'); assert.ok((await p.textContent('#signMsg')).includes('Mã máy chưa đúng')); assert.ok(await p.locator('#keyOut').isHidden());
  await p.fill('#code', CODE); await p.fill('#pem', 'rác'); await p.click('#sign'); assert.ok((await p.textContent('#signMsg')).includes('khoá riêng') || (await p.textContent('#signMsg')).includes('Chưa đúng')); assert.ok(await p.locator('#keyOut').isHidden());
  // 5) giải mã mã chuyển giống make-key.js doc
  const sx = 'SLEDX-' + Buffer.from('{"m":"' + CODE + '"}').toString('base64url');
  await p.fill('#sx', sx); await p.click('#sxGo'); assert.equal(await p.textContent('#sxOut'), '{"m":"' + CODE + '"}');
  assert.deepStrictEqual(errors, []); await b.close(); console.log('key-maker-ui-test: OK');
})().catch(e => { console.error(e.stack || e.message); process.exit(1); });
