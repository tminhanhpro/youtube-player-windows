'use strict';
const assert = require('assert'), fs = require('fs'), os = require('os'), path = require('path');
const T = require('../main/trialreg');
const f = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'reg-')), 'trial-reg.json');
const cfg = { url: 'https://example.test/in', to: 'Savify' };
const info = { name: '  Nguyễn Văn A ', phone: '0901 234 567' };
// kiểm hợp lệ
assert.ok(!T.validate({ name: 'A', phone: '0901234567' }).ok);
assert.ok(!T.validate({ name: 'An', phone: 'abc' }).ok);
assert.ok(!T.validate({ name: 'An', phone: '12345' }).ok);
assert.ok(!T.validate({ name: 'An', phone: '1234567890123456' }).ok);
assert.strictEqual(T.validate(info).name, 'Nguyễn Văn A');
// chưa cấu hình → không thu, không ghi file
assert.strictEqual(T.enqueue(f, { url: '', to: '' }, info, 'M').reason, 'NOENDPOINT');
assert.strictEqual(T.enqueue(f, { url: 'http://x.test', to: 'S' }, info, 'M').reason, 'NOENDPOINT', 'chỉ https');
assert.strictEqual(T.enqueue(f, { url: 'https://x.test', to: '' }, info, 'M').reason, 'NOENDPOINT', 'thiếu dòng cho biết gửi về đâu');
assert.ok(!fs.existsSync(f));
assert.strictEqual(T.notice({ url: '', to: '' }), '');
assert.ok(T.notice(cfg).includes('Savify'));
// xếp hàng + offline giữ lại
assert.ok(T.enqueue(f, cfg, info, 'AAAA-BBBB-CCCC-DDDD').ok);
assert.strictEqual(T.state(f, cfg).pending, 1);
(async () => {
  let r = await T.flush(f, cfg, async () => { throw new Error('offline'); });
  assert.deepStrictEqual(r, { sent: 0, pending: 1 });
  r = await T.flush(f, cfg, async () => 503); assert.strictEqual(r.pending, 1);
  let body = null;
  r = await T.flush(f, cfg, async (u, b) => { body = JSON.parse(b); assert.strictEqual(u, cfg.url); return 200; });
  assert.deepStrictEqual(r, { sent: 1, pending: 0 });
  assert.deepStrictEqual(Object.keys(body).sort(), ['machine', 'name', 'phone', 'ts'], 'không gửi gì khác');
  assert.strictEqual(T.state(f, cfg).done, true);
  assert.ok(T.enqueue(f, cfg, info, 'M').again, 'đã đăng ký thì không xếp lại');
  assert.strictEqual(T.state(f, cfg).pending, 0);
  // bị từ chối hẳn (400) → bỏ, không gửi mãi
  const g = path.join(path.dirname(f), 'b.json'); T.enqueue(g, cfg, info, 'M');
  assert.strictEqual((await T.flush(g, cfg, async () => 400)).pending, 0);
  // chưa cấu hình thì flush không gọi post
  assert.strictEqual((await T.flush(g, { url: '', to: '' }, async () => { throw new Error('không được gọi'); })).sent, 0);
  console.log('license-trial-reg-test OK');
})().catch(e => { console.error(e.message); process.exit(1); });
