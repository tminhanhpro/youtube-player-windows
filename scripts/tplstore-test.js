'use strict';
const assert = require('assert'), fs = require('fs'), os = require('os'), path = require('path'), crypto = require('crypto');
const S = require('../main/tplstore'), { sign } = require('./sign-manifest');
const k = crypto.generateKeyPairSync('ed25519', { publicKeyEncoding: { type: 'spki', format: 'pem' }, privateKeyEncoding: { type: 'pkcs8', format: 'pem' } });
const ok = { id: 'cuoi-1', name: 'Cưới', ext: 'mp4', url: 'https://a.example/1.mp4', size: 3, sha256: crypto.createHash('sha256').update('abc').digest('hex') };
const body = JSON.stringify({ items: [ok, ok, { ...ok, id: '../x' }, { ...ok, id: 'b', ext: 'exe' }, { ...ok, id: 'c', url: 'http://a.example/c' }] });
const net = files => async url => ({ ok: true, url, body: (async function* () { yield Buffer.from(files[url]); })() });
(async () => {
  const u = 'https://a.example/templates.json', fetchFn = net({ [u]: body, [u + '.sig']: sign(body, k.privateKey), [ok.url]: 'abc' });
  const r = await S.list({ url: u, publicKey: k.publicKey, fetchFn });
  assert.strictEqual(r.state, 'OK'); assert.deepStrictEqual(r.items.map(x => x.id), ['cuoi-1']);
  assert.strictEqual((await S.list({ url: u, publicKey: k.publicKey, fetchFn: net({ [u]: body, [u + '.sig']: 'AAAA' }) })).state, 'BAD_SIG');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ts-'));
  assert.strictEqual(S.have(dir, r.items[0]), false);
  assert.strictEqual((await S.get({ dir, it: r.items[0], fetchFn })).ok, true);
  assert.strictEqual(S.have(dir, r.items[0]), true);
  assert.strictEqual((await S.get({ dir, it: { ...ok, id: 'd' }, fetchFn: net({ [ok.url]: 'abd' }) })).why, 'BAD_HASH');
  assert.deepStrictEqual(fs.readdirSync(dir), ['m-cuoi-1.mp4']);
  // ảnh xem trước
  const png = Buffer.from('89504e470d0a1a0a0000000000', 'hex'), h = b => crypto.createHash('sha256').update(b).digest('hex');
  const tf = { thumb: 'https://a.example/t.png', thumbSha256: h(png), thumbSize: png.length };
  const it = S.item({ ...ok, ...tf });
  assert.deepStrictEqual(it.thumb, { url: tf.thumb, sha256: tf.thumbSha256, size: png.length });
  for (const bad of [{ thumb: 'http://a.example/t.png' }, { thumbSha256: 'x' }, { thumbSize: S.THUMB_MAX + 1 }]) {
    const x = S.item({ ...ok, ...tf, ...bad }); assert.ok(x && x.thumb === null, 'chỉ bỏ ảnh, giữ mẫu');
  }
  const cache = path.join(dir, 'c'), pics = net({ [tf.thumb]: png });
  const t1 = await S.thumb({ cacheDir: cache, it, fetchFn: pics });
  assert.ok(t1.ok && t1.data.startsWith('data:image/png;base64,'));
  const offline = async () => { throw new Error('offline'); };
  assert.strictEqual((await S.thumb({ cacheDir: cache, it, fetchFn: offline })).data, t1.data, 'lần sau lấy từ đệm');
  fs.writeFileSync(path.join(cache, tf.thumbSha256), 'hong');
  assert.strictEqual((await S.thumb({ cacheDir: cache, it, fetchFn: pics })).ok, true, 'đệm hỏng thì tải lại');
  const c2 = path.join(dir, 'c2');
  assert.strictEqual((await S.thumb({ cacheDir: c2, it, fetchFn: net({ [tf.thumb]: Buffer.from(png).fill(1, 8) }) })).why, 'BAD_HASH');
  const svg = Buffer.from('<svg/>'), si = S.item({ ...ok, ...tf, thumbSha256: h(svg), thumbSize: svg.length });
  assert.strictEqual((await S.thumb({ cacheDir: c2, it: si, fetchFn: net({ [tf.thumb]: svg }) })).ok, false, 'không nhận SVG');
  assert.strictEqual(fs.existsSync(c2), false);
  assert.strictEqual((await S.thumb({ cacheDir: c2, it: r.items[0] })).why, 'NONE');
  // danh sách lớn hơn 100 KB (có ảnh) vẫn đọc được
  const big = JSON.stringify({ items: Array.from({ length: 400 }, (_, i) => ({ ...ok, ...tf, id: 'm-' + i })) });
  assert.ok(Buffer.byteLength(big) > 100 * 1024);
  assert.strictEqual((await S.list({ url: u, publicKey: k.publicKey, fetchFn: net({ [u]: big, [u + '.sig']: sign(big, k.privateKey) }) })).items.length, 400);
  console.log('tplstore-test: OK');
})().catch(e => { console.error(e); process.exit(1); });
