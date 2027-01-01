'use strict';
// K8 — tools/SLED-Key-Maker.html: key tạo ra được app chấp nhận và giống hệt key của make-key.js; sổ CSV dùng chung.
const { chromium } = require('playwright'), path = require('path'), assert = require('assert'), crypto = require('crypto'), fs = require('fs'), os = require('os');
const L = require('../main/licensekey'), M = require('./make-key');
(async () => {
  const b = await chromium.launch(), p = await b.newPage({ acceptDownloads: true }), errors = [], net = [];
  p.on('pageerror', e => errors.push(String(e))); p.on('dialog', d => d.accept());
  p.on('request', r => { if (!/^(file|blob):/.test(r.url())) net.push(r.url()); });
  await p.goto('file://' + path.join(__dirname, '..', 'tools', 'SLED-Key-Maker.html'));
  if (!(await p.locator('#support').isHidden())) { console.log('key-maker-ui-test: BỎ QUA (Chromium này chưa có Ed25519)'); await b.close(); return; }
  const CODE = 'ABCD-EFGH-JKMN-PQRS', dir = fs.mkdtempSync(path.join(os.tmpdir(), 'km-'));
  const seed = crypto.randomBytes(32).toString('hex'), priv = M.privateFromSeed(seed), pub = crypto.createPublicKey(priv).export({ type: 'spki', format: 'pem' });
  const msg = async () => p.textContent('#signMsg');
  const sign = async () => { await p.click('#sign'); await p.waitForFunction(() => document.getElementById('signMsg').textContent); return p.inputValue('#keyOut'); };
  const download = async id => { const [d] = await Promise.all([p.waitForEvent('download'), p.click(id)]); const f = path.join(dir, d.suggestedFilename()); await d.saveAs(f); return f; };
  // 1) khoá riêng → đúng khoá công khai của Node, nạp được như main/license-pub.js
  await p.fill('#seed', seed); await p.click('#showPub'); await p.waitForSelector('#genOut:not([hidden])');
  assert.strictEqual(new Function('module', (await p.inputValue('#pubText')) + ';return module.exports;')({}), pub);
  // 2) chưa nạp sổ thì không cấp
  await p.fill('#code', 'abcdefghjkmnpqrs'); await p.fill('#phone', '0900 000 001'); await p.click('#sign');
  assert(/Nạp sổ/.test(await msg())); assert(await p.locator('#keyOut').isHidden());
  // 3) sổ trống → serial 1, app chấp nhận, byte giống hệt Node (Ed25519 tất định)
  await p.check('#fresh');
  const key = await sign(), r = L.verifyKey(key, CODE, pub, Date.now(), { customer: L.customerCode('0900000001') });
  assert(r.ok && r.serial === 1 && r.until === '' && r.maxMachines === 1, JSON.stringify(r));
  assert.strictEqual(key, L.makeKey(CODE, priv, '', { serial: 1, customer: r.customer }));
  // 4) có hạn, số máy 3
  await p.fill('#until', '2099-12-31'); await p.fill('#seats', '3'); await p.evaluate(() => { document.getElementById('signMsg').textContent = ''; });
  const r2 = L.verifyKey(await sign(), CODE, pub);
  assert(r2.ok && r2.serial === 2 && r2.until === '2099-12-31' && r2.maxMachines === 3);
  // 5) xuất sổ → make-key.js đọc được, cấp tiếp serial 3; nạp lại vào HTML → serial 4
  const csv = await download('#dlCsv');
  assert.deepStrictEqual(M.ledger(csv).map(x => x.serial), [1, 2]);
  const sk = path.join(dir, 'k.seed'); fs.writeFileSync(sk, seed);
  assert.strictEqual(M.sign({ key: sk, ledger: csv }, CODE, '0900000002').serial, 3);
  await p.setInputFiles('#csvFile', csv); await p.waitForFunction(() => /3 key/.test(document.getElementById('ledMsg').textContent));
  await p.fill('#until', ''); await p.evaluate(() => { document.getElementById('signMsg').textContent = ''; });
  assert.strictEqual(L.verifyKey(await sign(), CODE, pub).serial, 4);
  // 6) mã chuyển đối chiếu sổ
  await p.fill('#sx', 'SLEDX-' + Buffer.from(JSON.stringify({ m: CODE, s: 1, d: '2026-12-30' })).toString('base64url')); await p.click('#sxGo');
  assert(/Khớp sổ: SĐT 0900000001/.test(await p.textContent('#sxOut')));
  // 7) đầu vào xấu: báo lỗi, không tạo key
  for (const [sel, v, re] of [['#code', 'XYZ', /Mã máy chưa đúng/], ['#phone', '12', /Số điện thoại/], ['#seats', '0', /Số máy/], ['#seed', 'rác', /64 ký tự/]]) {
    const old = await p.inputValue(sel); await p.fill(sel, v); await p.click('#sign'); assert(re.test(await msg()), sel); assert(await p.locator('#keyOut').isHidden()); await p.fill(sel, old);
  }
  // 8) sổ hỏng thì không cấp
  const bad = path.join(dir, 'bad.csv'); fs.writeFileSync(bad, 'rác\n');
  await p.setInputFiles('#csvFile', bad); await p.waitForFunction(() => /hỏng/.test(document.getElementById('ledMsg').textContent));
  assert(await p.locator('#dlCsv').isDisabled());
  assert.deepStrictEqual(errors, []); assert.deepStrictEqual(net, [], 'phải chạy offline');
  await b.close(); console.log('key-maker-ui-test: OK');
})().catch(e => { console.error(e.stack || e.message); process.exit(1); });
