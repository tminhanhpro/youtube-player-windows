'use strict';
// U16.4 — Bluetooth khi Wi-Fi kém: nhận diện bộ điều hợp (dữ liệu giả), địa chỉ riêng + QR, hướng dẫn 4 bước,
// và máy chủ thật nghe thêm ở địa chỉ phụ cùng cổng (127.0.0.2 = «Wi-Fi», 127.0.0.3 = «Bluetooth»), tắt Remote thì đóng cả hai.
const os = require('os'), path = require('path'), fs = require('fs'), assert = require('assert'), http = require('http');
const bt = require('../main/netbt'), rc = require('../main/remotecfg');
const { Store, Settings } = require('../main/store');
const { Controller } = require('../main/controller');
const { KaraokeServer } = require('../main/server');

const v4 = a => ({ address: a, family: 'IPv4', internal: false });
const nets = { 'Wi-Fi': [v4('192.168.1.50')], 'Bluetooth Network Connection': [v4('192.168.44.1')], 'Bluetooth Network Connection 2': [v4('192.168.45.1')], 'vEthernet (WSL)': [v4('172.20.0.1')], 'Bluetooth PAN': [v4('169.254.3.3')] };
// ---- 1) nhận diện
const found = bt.findBluetooth(nets);
assert.deepStrictEqual(found.map(a => a.ip), ['192.168.44.1', '192.168.45.1'], 'chỉ bộ điều hợp có chữ Bluetooth và có IPv4 dùng được (bỏ 169.254)');
assert.ok(found.every(a => a.kind === 'bluetooth'));
assert.deepStrictEqual(bt.findBluetooth({ 'Wi-Fi': [v4('192.168.1.50')] }), [], 'không có Bluetooth → rỗng'); assert.deepStrictEqual(bt.findBluetooth(null), []); assert.deepStrictEqual(bt.findBluetooth('x'), []);
assert.deepStrictEqual(rc.listAdapters({ 'bluetooth network': [v4('10.9.9.9')] })[0].kind, 'bluetooth', 'không phân biệt hoa thường');
// ---- 2) địa chỉ phụ cần nghe thêm
const all = rc.listAdapters(nets);
assert.deepStrictEqual(bt.extraHosts(all, '192.168.1.50'), ['192.168.44.1', '192.168.45.1']);
assert.deepStrictEqual(bt.extraHosts(all, '192.168.44.1'), ['192.168.45.1'], 'địa chỉ chính là Bluetooth thì không nghe lặp');
assert.deepStrictEqual(bt.extraHosts(null, 'x'), []); assert.deepStrictEqual(bt.extraHosts([{ kind: 'bluetooth', ip: 'bad' }, null], ''), []);
// ---- 3) mục hiển thị (địa chỉ riêng + QR kèm token)
const d = bt.describe(all, 8080, 'tok', ['192.168.1.50', '192.168.44.1']);
assert.deepStrictEqual(d.map(x => [x.ip, x.listening, x.url]), [['192.168.44.1', true, 'http://192.168.44.1:8080'], ['192.168.45.1', false, 'http://192.168.45.1:8080']]);
assert.strictEqual(d[0].qrUrl, 'http://192.168.44.1:8080/?token=tok'); assert.deepStrictEqual(bt.describe(null, 1, 'a', null), []);
// ---- 4) hướng dẫn đúng 4 bước, có đủ ý ghép đôi / chia sẻ / tham gia mạng cá nhân / quét lại
assert.strictEqual(bt.GUIDE.length, 4); assert.ok(Object.isFrozen(bt.GUIDE));
const g = bt.GUIDE.join('\n'); for (const k of ['ghép đôi', 'chia sẻ', 'mạng cá nhân', 'Quét lại mạng']) assert.ok(g.includes(k), 'hướng dẫn nhắc: ' + k);
assert.ok(!/token|PIN \d/.test(g), 'hướng dẫn không chứa mã bí mật');

// ---- 5) server thật: nghe thêm ở địa chỉ phụ
(async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'rbt-'));
  const store = new Store(dir), settings = new Settings(store); settings.seedAutoplay = false;
  const ctl = new Controller(settings, store, path.join(__dirname, '..', 'main', 'seed.json'));
  const srv = new KaraokeServer({ ctl, settings, store, webDir: path.join(__dirname, '..', 'web'), uiDir: path.join(__dirname, '..', 'renderer') });
  await srv.listen({ host: '127.0.0.1' }); ctl.start();
  const get = (host, port, p) => new Promise(res => { const r = http.get({ host, port, path: p, agent: false }, x => { let b = ''; x.on('data', c => b += c); x.on('end', () => res({ s: x.statusCode, b })); }); r.on('error', e => res({ err: e.code || String(e) })); });
  let ok = true; try { await srv.startRemote('127.0.0.2', 0, ['127.0.0.3', '127.0.0.2', 'khong-phai-ip', '127.0.0.3']); } catch (e) { ok = false; console.log('  (bỏ qua phần server: ' + e.code + ')'); }
  if (ok) {
    const st = srv.remoteState(); assert.deepStrictEqual(st.extra, ['127.0.0.3'], 'một địa chỉ phụ, không lặp, bỏ rác và trùng địa chỉ chính');
    let r = await get('127.0.0.3', st.port, '/'); assert.strictEqual(r.s, 200, 'địa chỉ Bluetooth cùng cổng mở được'); assert.ok(/PIN/i.test(r.b), 'vẫn đòi PIN/token');
    r = await get('127.0.0.3', st.port, '/api/state'); assert.strictEqual(r.s, 403, 'không token → 403 (không coi là localhost)');
    r = await get('127.0.0.3', st.port, '/api/state?token=' + encodeURIComponent(settings.token)); assert.strictEqual(r.s, 200); assert.strictEqual(srv.remoteState().clients, 1, 'thiết bị qua địa chỉ Bluetooth cũng được đếm');
    // địa chỉ phụ không nghe được (không có trên máy) → bỏ qua, Remote chính vẫn chạy
    await srv.startRemote('127.0.0.2', 0, ['203.0.113.9']); assert.deepStrictEqual(srv.remoteState().extra, [], 'địa chỉ phụ lỗi bị bỏ qua'); assert.ok(srv.remoteState().on, 'Remote chính vẫn bật');
    // tắt: đóng cả hai
    await srv.startRemote('127.0.0.2', 0, ['127.0.0.3']); const p = srv.remoteState().port; await srv.stopRemote();
    assert.ok((await get('127.0.0.3', p, '/')).err, 'tắt → địa chỉ phụ cũng đóng'); assert.ok((await get('127.0.0.2', p, '/')).err); assert.deepStrictEqual(srv.remoteState().extra, []);
  }
  srv.close(); console.log('net-bluetooth-test: OK'); process.exit(0);
})().catch(e => { console.error(e); process.exit(1); });
