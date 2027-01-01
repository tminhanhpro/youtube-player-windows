'use strict';
const assert = require('assert'), fs = require('fs'), os = require('os'), path = require('path'), crypto = require('crypto');
const M = require('./make-templates-json'), S = require('../main/tplstore'), { sign } = require('./sign-manifest');
(async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'mt-')), base = 'https://a.example/mau';
  const png = Buffer.from('89504e470d0a1a0a0000000000', 'hex');
  fs.mkdirSync(path.join(dir, 'Cưới'));
  fs.writeFileSync(path.join(dir, 'Cưới', 'Đám cưới 01.mp4'), 'abc');
  fs.writeFileSync(path.join(dir, 'Cưới', 'Đám cưới 01.thumb.png'), png);
  fs.writeFileSync(path.join(dir, 'ghi-chu.txt'), 'x');
  const r = M.build(dir, base);
  assert.deepStrictEqual(r.items.map(x => [x.id, x.category]), [['dam-cuoi-01', 'Cưới']], 'ảnh xem trước và file lạ không thành mẫu');
  assert.ok(r.items[0].thumb.startsWith(base + '/') && r.items[0].thumb.endsWith('.thumb.png'));
  // giữ tên sửa tay khi chạy lại
  const json = path.join(dir, 'templates.json'), j = JSON.parse(fs.readFileSync(json));
  j.items[0].name = 'Tên mới'; fs.writeFileSync(json, JSON.stringify(j));
  assert.strictEqual(M.build(dir, base).items[0].name, 'Tên mới');
  // app đọc được file vừa tạo và tải đúng ảnh
  const k = crypto.generateKeyPairSync('ed25519', { publicKeyEncoding: { type: 'spki', format: 'pem' }, privateKeyEncoding: { type: 'pkcs8', format: 'pem' } });
  const body = fs.readFileSync(json), u = base + '/templates.json', files = { [u]: body, [u + '.sig']: sign(body, k.privateKey), [r.items[0].thumb]: png };
  const fetchFn = async url => ({ ok: true, url, body: (async function* () { yield Buffer.from(files[url]); })() });
  const list = await S.list({ url: u, publicKey: k.publicKey, fetchFn });
  assert.strictEqual(list.items.length, 1);
  assert.strictEqual((await S.thumb({ cacheDir: path.join(dir, '.c'), it: list.items[0], fetchFn })).ok, true);
  assert.throws(() => M.build(dir, 'http://a.example'), /https/);
  fs.writeFileSync(path.join(dir, 'dam-cuoi-01.jpg'), 'x');
  assert.throws(() => M.build(dir, base), /trùng tên/);
  fs.rmSync(dir, { recursive: true, force: true });
  console.log('make-templates-json-test: OK');
})().catch(e => { console.error(e); process.exit(1); });
