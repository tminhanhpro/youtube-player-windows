'use strict';
// U16.3a — Cài đặt «Điều khiển điện thoại»: logic thuần (main/remotecfg.js) + bật/tắt cổng LAN trên server thật
// (startRemote/stopRemote/remoteState/disconnectAll). Máy thử chỉ có 127.0.0.1 nên «địa chỉ LAN» thử = 127.0.0.2 (loopback khác, nghe được trên Linux/Windows mới).
const os = require('os'), path = require('path'), fs = require('fs'), assert = require('assert'), http = require('http');
const rc = require('../main/remotecfg');
const { Store, Settings } = require('../main/store');
const { Controller } = require('../main/controller');
const { KaraokeServer } = require('../main/server');

// ---- 1) normPort / normCfg
assert.strictEqual(rc.normPort(0), 0); assert.strictEqual(rc.normPort(8080), 8080); assert.strictEqual(rc.normPort('9000'), 9000); assert.strictEqual(rc.normPort(' 9001 '), 9001);
for (const bad of [80, 1023, 65536, -1, 1.5, 'abc', '', null, undefined, NaN, {}, [], '99999']) assert.strictEqual(rc.normPort(bad), 0, 'cổng lạ → 0: ' + String(bad));
assert.deepStrictEqual(rc.normCfg(null), { enabled: true, host: '', port: 0 }, 'mặc định: bật, tự chọn');
assert.deepStrictEqual(rc.normCfg({ enabled: false, host: '192.168.1.20', port: 8085 }), { enabled: false, host: '192.168.1.20', port: 8085 });
assert.deepStrictEqual(rc.normCfg({ enabled: 'no', host: '999.1.1.1', port: 5 }), { enabled: true, host: '', port: 0 }, 'lạ → mặc định');
assert.deepStrictEqual(rc.normCfg([1, 2]), rc.DEFAULTS); assert.deepStrictEqual(rc.normCfg('x'), rc.DEFAULTS);
assert.ok(rc.isIPv4('10.0.0.5') && !rc.isIPv4('10.0.0.256') && !rc.isIPv4('a.b.c.d') && !rc.isIPv4('10.0.0') && !rc.isIPv4(5));

// ---- 2) listAdapters / pickAddress với dữ liệu giả (giống os.networkInterfaces())
const v4 = (address, internal) => ({ address, family: 'IPv4', internal: !!internal });
const nets = {
  'Loopback Pseudo-Interface 1': [v4('127.0.0.1', true)],
  'vEthernet (WSL)': [v4('172.20.0.1')],
  'Ethernet': [v4('10.1.2.3')],
  'Wi-Fi': [v4('192.168.1.50'), { address: 'fe80::1', family: 'IPv6', internal: false }],
  'Bluetooth Network Connection': [v4('192.168.44.1')],
  'Ethernet 2': [v4('169.254.10.10')]
};
const ad = rc.listAdapters(nets);
assert.deepStrictEqual(ad.map(a => a.ip), ['192.168.1.50', '10.1.2.3', '192.168.44.1', '172.20.0.1'], 'thật trước ảo; Bluetooth sau mạng thường; bỏ loopback/169.254/IPv6');
assert.strictEqual(ad[0].kind, 'wifi'); assert.strictEqual(ad[1].kind, 'lan'); assert.strictEqual(ad[2].kind, 'bluetooth'); assert.strictEqual(ad[3].virtual, true);
assert.ok(ad.every(a => a.id === a.name + '|' + a.ip && a.label.includes(a.ip)));
assert.deepStrictEqual(rc.listAdapters(null), []); assert.deepStrictEqual(rc.listAdapters({ x: 'lạ', y: [null, 5] }), []);
let pk = rc.pickAddress(ad, ''); assert.strictEqual(pk.ip, '192.168.1.50'); assert.ok(pk.auto && !pk.lost, 'tự chọn: Wi-Fi 192.168');
pk = rc.pickAddress(ad, '10.1.2.3'); assert.strictEqual(pk.ip, '10.1.2.3'); assert.ok(!pk.auto && !pk.lost, 'người dùng chọn → giữ');
pk = rc.pickAddress(ad, '10.9.9.9'); assert.strictEqual(pk.ip, '192.168.1.50'); assert.ok(pk.auto && pk.lost, 'địa chỉ đã mất → quay về tự chọn, báo lost');
pk = rc.pickAddress(rc.listAdapters({ 'vEthernet (WSL)': [v4('172.20.0.1')], Bluetooth: [v4('192.168.44.1')] }), ''); assert.strictEqual(pk.ip, null, 'chỉ có ảo/Bluetooth: không tự chọn');
pk = rc.pickAddress([], '1.2.3.4'); assert.strictEqual(pk.ip, null); assert.ok(pk.lost);
assert.strictEqual(rc.hostUrl('192.168.1.50', 8080), 'http://192.168.1.50:8080'); assert.strictEqual(rc.hostUrl(null, 8080), ''); assert.strictEqual(rc.hostUrl('1.2.3.4', 0), '');
assert.strictEqual(rc.qrUrl('192.168.1.50', 8080, 'a b'), 'http://192.168.1.50:8080/?token=a%20b'); assert.strictEqual(rc.qrUrl('192.168.1.50', 8080, ''), '');
assert.strictEqual(rc.countClients(new Map([['a', 1000], ['b', 9500], ['c', 9999]]), 10000), 2, 'chỉ đếm thiết bị hoạt động trong 8 giây');
assert.strictEqual(rc.countClients(null, 1), 0); assert.strictEqual(rc.maskPin('123456'), '••••••'); assert.strictEqual(rc.maskPin(5), '');

// ---- 3) Settings.remote + «Về mặc định» không đụng
(async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'rset-'));
  const store = new Store(dir), settings = new Settings(store); settings.seedAutoplay = false;
  assert.deepStrictEqual(settings.remote, rc.DEFAULTS, 'chưa lưu → mặc định'); assert.strictEqual(store.get('remote', 'chưa-ghi'), 'chưa-ghi', 'đọc không tự ghi');
  settings.remote = { enabled: false, host: '192.168.1.50', port: 8090 }; assert.deepStrictEqual(new Settings(store).remote, { enabled: false, host: '192.168.1.50', port: 8090 });
  store.set('remote', { enabled: 1, host: 'xx', port: 3 }); assert.deepStrictEqual(new Settings(store).remote, rc.DEFAULTS, 'file hỏng → mặc định');
  assert.ok(require('../main/settingsreset').KEPT.includes('remote'), '«Về mặc định» không đổi cấu hình Remote');

  // ---- 4) server: máy chủ chính ở 127.0.0.1, cổng LAN bật/tắt
  const ctl = new Controller(settings, store, path.join(__dirname, '..', 'main', 'seed.json'));
  const srv = new KaraokeServer({ ctl, settings, store, webDir: path.join(__dirname, '..', 'web'), uiDir: path.join(__dirname, '..', 'renderer') });
  const main = await srv.listen({ host: '127.0.0.1' }); ctl.start();
  assert.strictEqual(srv.remoteState().on, false, 'chưa bật');
  const get = (host, port, p, headers) => new Promise(res => { const r = http.get({ host, port, path: p, headers: headers || {}, agent: false }, x => { let b = ''; x.on('data', d => b += d); x.on('end', () => res({ s: x.statusCode, b })); }); r.on('error', e => res({ err: e.code || String(e) })); });
  const LAN = '127.0.0.2';
  let lanOk = true; try { await srv.startRemote(LAN, 0); } catch (e) { lanOk = false; console.log('  (bỏ qua phần server: máy thử không nghe được ' + LAN + ': ' + e.code + ')'); }
  if (lanOk) {
    let st = srv.remoteState(); assert.ok(st.on && st.host === LAN && st.port > 0, 'đã bật'); const p1 = st.port;
    // cùng cổng với máy chủ chính khi rảnh (QR giữ nguyên số cổng như trước U16.3a)
    assert.strictEqual(p1, main, 'tự chọn: ưu tiên đúng cổng của máy chủ chính');
    // 4a) cổng LAN: không bao giờ là localhost — /ui/ bị từ chối, trang gốc không token → trang nhập PIN, API không token → 403
    let r = await get(LAN, p1, '/ui/dashboard.html'); assert.notStrictEqual(r.s, 200, 'cổng LAN không phát giao diện của app');
    r = await get(LAN, p1, '/'); assert.strictEqual(r.s, 200); assert.ok(/login|PIN/i.test(r.b), 'không token → trang nhập PIN');
    r = await get(LAN, p1, '/api/state'); assert.strictEqual(r.s, 403);
    // 4b) token đúng → vào được, và được đếm là 1 thiết bị
    assert.strictEqual(srv.remoteState().clients, 0);
    r = await get(LAN, p1, '/api/state?token=' + encodeURIComponent(settings.token)); assert.strictEqual(r.s, 200, 'token đúng vào được');
    assert.strictEqual(srv.remoteState().clients, 1, 'Đang kết nối: 1 thiết bị');
    // 4c) máy chủ chính vẫn chạy bình thường (cửa sổ của app)
    r = await get('127.0.0.1', main, '/ui/dashboard.html'); assert.strictEqual(r.s, 200, 'máy chủ chính vẫn phát giao diện');
    // 4d) «Ngắt tất cả»: đóng kết nối, quên thiết bị
    srv.sessions.set('x', { role: 'admin', token: settings.token, exp: Date.now() + 1e6 });
    srv.disconnectAll(); assert.strictEqual(srv.remoteState().clients, 0); assert.strictEqual(srv.sessions.size, 0, 'phiên Admin bị thu hồi'); assert.ok(srv.remoteState().on, 'ngắt kết nối không tắt Remote');
    // 4e) đổi cổng cố định
    const p2 = await srv.startRemote(LAN, 8097 === p1 ? 8098 : 8097); assert.ok(p2 === 8097 || p2 === 8098); assert.strictEqual(srv.remoteState().port, p2);
    r = await get(LAN, p1, '/'); assert.ok(r.err, 'cổng cũ đã đóng'); r = await get(LAN, p2, '/'); assert.strictEqual(r.s, 200);
    // 4f) cổng cố định bị chiếm → lỗi rõ ràng, không bật nửa vời
    const blocker = http.createServer(() => {}); await new Promise(r2 => blocker.listen(0, LAN, r2)); const busy = blocker.address().port;
    let err = null; try { await srv.startRemote(LAN, busy); } catch (e) { err = e; } assert.ok(err && err.code === 'EADDRINUSE', 'cổng bận → EADDRINUSE'); assert.strictEqual(srv.remoteState().on, false, 'lỗi thì Remote ở trạng thái tắt');
    await new Promise(r2 => blocker.close(r2));
    // 4g) tắt: cổng đóng thật, kết nối đang mở bị cắt, gọi lại an toàn
    await srv.startRemote(LAN, 0); const p3 = srv.remoteState().port;
    await srv.stopRemote(); assert.strictEqual(srv.remoteState().on, false); r = await get(LAN, p3, '/'); assert.ok(r.err, 'tắt = không nghe cổng nữa');
    await srv.stopRemote(); r = await get('127.0.0.1', main, '/ui/dashboard.html'); assert.strictEqual(r.s, 200, 'tắt Remote không làm hỏng cửa sổ của app');
    // 4h) địa chỉ không có trên máy → lỗi, không treo
    err = null; try { await srv.startRemote('203.0.113.77', 0); } catch (e) { err = e; } assert.ok(err, 'địa chỉ lạ → lỗi'); assert.strictEqual(srv.remoteState().on, false);
  }
  srv.close(); ctl.stop && ctl.stop();
  console.log('remote-settings-test: OK');
  process.exit(0);
})().catch(e => { console.error(e); process.exit(1); });
