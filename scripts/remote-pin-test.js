'use strict';
// U16.2 — đăng nhập PIN trên server thật: trang nhập PIN, POST /api/login, cookie, hai vai trò (Operator/Admin), cổng quyền,
// khoá khi sai PIN, phiên Admin, đổi mã ghép nối. `isLocal` được giả để máy thử đóng vai «điện thoại ngoài mạng LAN».
const os = require('os'), path = require('path'), fs = require('fs'), assert = require('assert');
const { Store, Settings } = require('../main/store');
const { Controller } = require('../main/controller');
const { KaraokeServer } = require('../main/server');
const remoteauth = require('../main/remoteauth');

(async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'rpin-'));
  const store = new Store(dir), settings = new Settings(store);
  settings.seedAutoplay = false;

  // ---- 0) PIN trong Settings: sinh một lần, lưu lại, hợp lệ, hai PIN khác nhau; dữ liệu hỏng thì sinh mới
  const pins0 = settings.pins;
  assert.ok(remoteauth.normPins(pins0), 'PIN hợp lệ'); assert.notStrictEqual(pins0.operator, pins0.admin);
  assert.deepStrictEqual(new Settings(store).pins, pins0, 'lưu lại: mở lần sau vẫn đúng PIN đó');
  store.set('pins', { operator: 'abc', admin: '1' }); const pinsFixed = new Settings(store).pins;
  assert.ok(remoteauth.normPins(pinsFixed), 'dữ liệu hỏng → sinh mới'); store.set('pins', pinsFixed);
  settings.pins = { operator: '12345', admin: 'x' }; assert.deepStrictEqual(settings.pins, pinsFixed, 'gán giá trị xấu thì bỏ qua');
  settings.pins = { operator: '111111', admin: '222222' }; assert.deepStrictEqual(settings.pins, { operator: '111111', admin: '222222' });
  assert.ok(require('../main/settingsreset').KEPT.includes('pins'), '«Về mặc định» không đổi PIN');

  const ctl = new Controller(settings, store, path.join(__dirname, '..', 'main', 'seed.json'));
  let asLocal = false;
  const srv = new KaraokeServer({ ctl, settings, store, isLocal: () => asLocal, webDir: path.join(__dirname, '..', 'web'), uiDir: path.join(__dirname, '..', 'renderer') });
  const port = await srv.listen(); ctl.start();
  const base = 'http://127.0.0.1:' + port;
  let clock = 5000000; srv.auth = remoteauth.createAuth({ getPins: () => settings.pins, getToken: () => settings.token, now: () => clock });

  const bodies = [];   // mọi thân phản hồi JSON: không được lộ PIN
  const call = async (method, p, body, o) => {
    o = o || {};
    const h = Object.assign({}, o.json === false ? {} : { 'content-type': 'application/json' }, o.cookie ? { cookie: o.cookie } : {}, o.bearer ? { authorization: 'Bearer ' + o.bearer } : {}, o.headers || {});
    const r = await fetch(base + p, { method, headers: h, body: body === undefined ? undefined : (typeof body === 'string' ? body : JSON.stringify(body)) });
    const text = await r.text(); let b = null; try { b = JSON.parse(text); } catch (e) { /* không phải JSON */ }
    if (b) bodies.push(text);
    return { s: r.status, b, text, h: r.headers, cookies: r.headers.getSetCookie ? r.headers.getSetCookie() : [] };
  };
  const jar = cookies => cookies.map(c => c.split(';')[0]).filter(c => !/=$/.test(c)).join('; ');   // bỏ cookie bị xoá (giá trị rỗng)
  const login = (pin, extra) => call('POST', '/api/login', { pin }, extra);
  const goodOp = () => settings.pins.operator, goodAd = () => settings.pins.admin;

  // ---- 1) trang «/» không có token: trang nhập PIN (200), không đặt cookie, không tính là token sai
  asLocal = false;
  let r = await call('GET', '/', undefined, { json: false });
  assert.strictEqual(r.s, 200); assert.ok(/text\/html/.test(r.h.get('content-type')), 'HTML'); assert.ok(r.text.includes('id="lg-pin"') && r.text.includes('/static/login.js'), 'có ô nhập PIN');
  assert.strictEqual(r.cookies.length, 0, 'không đặt cookie'); assert.ok(!/token/i.test(r.h.get('set-cookie') || ''), 'không lộ token');
  assert.ok((r.h.get('content-security-policy') || '').includes("script-src 'self'"), 'vẫn có CSP chặt: script ngoài/inline bị chặn');
  assert.ok(!/<script>[^<]/.test(r.text) && !/ onclick=|<form/i.test(r.text), 'không có script/handler/form nội tuyến (CSP + form-action none)');
  for (let i = 0; i < 25; i++) assert.strictEqual((await call('GET', '/', undefined, { json: false })).s, 200);
  assert.strictEqual((await call('GET', '/api/state', undefined, { bearer: settings.token })).s, 200, 'mở trang đăng nhập nhiều lần không làm địa chỉ này bị 429');
  for (const f of ['login.js', 'login.css', 'boot.js', 'styles.css']) assert.strictEqual((await call('GET', '/static/' + f, undefined, { json: false })).s, 200, f + ' lấy được khi chưa đăng nhập');
  r = await call('GET', '/?token=sai-token', undefined, { json: false }); assert.strictEqual(r.s, 200); assert.ok(r.text.includes('id="lg-pin"'), 'token sai → trang nhập PIN');
  r = await call('GET', '/', undefined, { json: false, bearer: settings.token }); assert.strictEqual(r.s, 200); assert.ok(r.text.includes('btn-menu') && !r.text.includes('id="lg-pin"'), 'token đúng → vào app như cũ');
  assert.ok(r.cookies.some(c => c.startsWith('kt=' + settings.token)), 'quét QR vẫn nhận cookie như cũ');

  // ---- 2) chưa đăng nhập: API vẫn 403 như cũ
  r = await call('GET', '/api/state'); assert.strictEqual(r.s, 403); assert.strictEqual(r.b.error.code, 'UNAUTHORIZED');
  r = await call('GET', '/api/whoami'); assert.strictEqual(r.s, 403);
  srv.failures.clear();

  // ---- 3) POST /api/login: kiểm tra đầu vào
  assert.strictEqual((await call('GET', '/api/login')).s, 404, 'chỉ nhận POST');
  r = await call('POST', '/api/login', '{"pin":"123456"}', { json: false }); assert.strictEqual(r.s, 415, 'cần application/json');
  r = await call('POST', '/api/login', 'khong-phai-json'); assert.strictEqual(r.s, 400);
  r = await login(goodOp(), { headers: { origin: 'http://evil.example' } }); assert.strictEqual(r.s, 403); assert.strictEqual(r.b.error.code, 'BAD_ORIGIN'); assert.strictEqual(r.cookies.length, 0);
  for (const bad of [undefined, null, 123456, '', '12345', '1234567', 'abcdef', '12 456', ['123456'], { a: 1 }]) {
    r = await call('POST', '/api/login', { pin: bad }); assert.strictEqual(r.s, 400, JSON.stringify(bad)); assert.strictEqual(r.b.error.code, 'INVALID_PIN');
  }
  r = await call('POST', '/api/login', {}); assert.strictEqual(r.s, 400);
  for (let i = 0; i < 10; i++) await call('POST', '/api/login', { pin: '123' });
  r = await login(goodOp()); assert.strictEqual(r.s, 200, 'gõ thiếu số không tính là nhập sai → không bị khoá'); clock += 1;

  // ---- 4) PIN Operator → cookie kt (như QR), vai trò operator, KHÔNG có quyền Admin
  r = await login(goodOp()); assert.strictEqual(r.s, 200); assert.deepStrictEqual(r.b, { ok: true, role: 'operator' }); assert.ok(!('token' in r.b), 'không trả token trong thân');
  const ck = r.cookies.find(c => c.startsWith('kt=')); assert.ok(ck && ck.includes('kt=' + settings.token) && /HttpOnly/.test(ck) && /SameSite=Strict/.test(ck) && /Max-Age=2592000/.test(ck), 'cookie kt cùng kiểu cũ');
  assert.ok(r.cookies.some(c => c.startsWith('ks=;') && /Max-Age=0/.test(c)), 'operator không có phiên Admin (xoá ks cũ nếu có)');
  const opJar = jar(r.cookies);
  r = await call('GET', '/api/state', undefined, { cookie: opJar }); assert.strictEqual(r.s, 200, 'chỉ dùng cookie là vào được');
  r = await call('GET', '/api/whoami', undefined, { cookie: opJar }); assert.deepStrictEqual(r.b, { role: 'operator' });
  r = await call('GET', '/api/admin/mapping', undefined, { cookie: opJar }); assert.strictEqual(r.s, 403); assert.strictEqual(r.b.error.code, 'FORBIDDEN');
  r = await call('POST', '/api/admin/mapping', {}, { cookie: opJar }); assert.strictEqual(r.s, 403, 'ghi cũng bị chặn');
  r = await call('GET', '/', undefined, { json: false, cookie: opJar }); assert.ok(r.text.includes('btn-menu'), 'có cookie thì «/» là app');

  // ---- 5) PIN Admin → thêm cookie ks; vai trò admin qua cổng quyền
  r = await login(goodAd()); assert.deepStrictEqual(r.b, { ok: true, role: 'admin' });
  const ks = r.cookies.find(c => c.startsWith('ks=')); assert.ok(ks && !/^ks=;/.test(ks) && /HttpOnly/.test(ks) && /SameSite=Strict/.test(ks) && /Max-Age=28800/.test(ks), 'phiên Admin 8 giờ, HttpOnly');
  assert.ok(r.cookies.some(c => c.startsWith('kt=' + settings.token)), 'Admin cũng có cookie kt (vào được mọi API của Operator)');
  const adJar = jar(r.cookies);
  r = await call('GET', '/api/whoami', undefined, { cookie: adJar }); assert.deepStrictEqual(r.b, { role: 'admin' });
  r = await call('GET', '/api/admin/mapping', undefined, { cookie: adJar }); assert.strictEqual(r.s, 404, 'qua cổng Admin (U16.5 mới thêm đường thật)');
  assert.strictEqual((await call('GET', '/api/state', undefined, { cookie: adJar })).s, 200);

  // ---- 6) quét QR cũ = Operator; ks giả/đơn lẻ không nâng quyền
  r = await call('GET', '/api/whoami', undefined, { bearer: settings.token }); assert.deepStrictEqual(r.b, { role: 'operator' }, 'token QR cũ = Operator');
  r = await call('GET', '/api/admin/x', undefined, { bearer: settings.token }); assert.strictEqual(r.s, 403);
  const sid = adJar.split('; ').find(c => c.startsWith('ks='));
  r = await call('GET', '/api/whoami', undefined, { cookie: 'kt=' + settings.token + '; ks=gia-mao-khong-co' }); assert.strictEqual(r.b.role, 'operator', 'ks giả không có quyền');
  r = await call('GET', '/api/whoami', undefined, { cookie: sid }); assert.strictEqual(r.s, 403, 'ks mà không có token đúng thì không vào được');
  r = await call('GET', '/api/whoami', undefined, { bearer: settings.token, cookie: sid }); assert.strictEqual(r.b.role, 'admin', 'token + ks thật = admin');
  r = await call('GET', '/api/whoami', undefined, { bearer: 'sai', cookie: sid }); assert.strictEqual(r.s, 403);
  srv.failures.clear();

  // ---- 7) phiên Admin hết hạn / bị thu hồi
  const entry = srv.sessions.get(sid.slice(3)); assert.ok(entry && entry.role === 'admin' && entry.token === settings.token);
  entry.exp = Date.now() - 1; r = await call('GET', '/api/whoami', undefined, { cookie: adJar }); assert.strictEqual(r.b.role, 'operator', 'hết 8 giờ → còn Operator'); assert.strictEqual(srv.sessions.size, 0, 'phiên hết hạn bị dọn');
  r = await login(goodAd()); const adJar2 = jar(r.cookies); assert.strictEqual((await call('GET', '/api/whoami', undefined, { cookie: adJar2 })).b.role, 'admin');
  srv.revokeSessions(); assert.strictEqual((await call('GET', '/api/whoami', undefined, { cookie: adJar2 })).b.role, 'operator', 'revokeSessions (U16.3)');
  for (let i = 0; i < 60; i++) { clock += 1; srv.auth.reset('::ffff:127.0.0.1'); await login(goodAd()); }
  assert.ok(srv.sessions.size <= 50, 'số phiên có trần: ' + srv.sessions.size);

  // ---- 8) đăng xuất
  r = await login(goodAd()); const adJar3 = jar(r.cookies);
  r = await call('POST', '/api/logout', {}, { cookie: adJar3 }); assert.strictEqual(r.s, 200);
  assert.ok(r.cookies.some(c => /^kt=;/.test(c) && /Max-Age=0/.test(c)) && r.cookies.some(c => /^ks=;/.test(c) && /Max-Age=0/.test(c)), 'xoá cả hai cookie');
  r = await call('GET', '/api/whoami', undefined, { bearer: settings.token, cookie: adJar3 }); assert.strictEqual(r.b.role, 'operator', 'phiên cũ đã bị xoá khỏi máy chủ');

  // ---- 9) đổi mã ghép nối: cookie cũ mất; người đang là Admin giữ Admin với token mới; Operator thì không có ks
  r = await login(goodAd()); const adJar4 = jar(r.cookies);
  r = await call('POST', '/api/pairing/reset', {}, { cookie: adJar4 }); assert.strictEqual(r.s, 200); const newTok = r.b.token; assert.strictEqual(newTok, settings.token);
  assert.ok(r.cookies.some(c => c.startsWith('kt=' + newTok)) && r.cookies.some(c => /^ks=[^;]/.test(c)), 'Admin giữ quyền sau khi đổi token');
  assert.strictEqual((await call('GET', '/api/state', undefined, { cookie: adJar4 })).s, 403, 'cookie cũ hết hiệu lực'); srv.failures.clear();
  assert.strictEqual((await call('GET', '/api/whoami', undefined, { cookie: jar(r.cookies) })).b.role, 'admin');
  r = await login(goodOp()); const opJar2 = jar(r.cookies);
  r = await call('POST', '/api/pairing/reset', {}, { cookie: opJar2 }); assert.strictEqual(r.s, 200); assert.ok(!r.cookies.some(c => /^ks=[^;]/.test(c)), 'Operator không được ks');
  assert.strictEqual(srv.sessions.size, 0, 'đổi token thu hồi mọi phiên Admin');

  // ---- 10) khoá sau 5 lần sai (theo địa chỉ); PIN đúng trong lúc khoá cũng không vào; token QR vẫn vào được
  const wrong = goodOp() === '000000' ? '000001' : '000000';
  for (let i = 1; i <= 4; i++) { r = await login(wrong); assert.strictEqual(r.s, 401, 'lần sai ' + i); assert.strictEqual(r.b.error.code, 'BAD_PIN'); assert.strictEqual(r.cookies.length, 0); }
  r = await login(wrong); assert.strictEqual(r.s, 429); assert.strictEqual(r.b.error.code, 'LOCKED'); assert.strictEqual(r.b.retryAfter, 30); assert.strictEqual(r.h.get('retry-after'), '30'); assert.strictEqual(r.cookies.length, 0);
  clock += 10000; r = await login(goodAd()); assert.strictEqual(r.s, 429, 'đang khoá: PIN đúng cũng bị từ chối'); assert.strictEqual(r.b.retryAfter, 20); assert.strictEqual(r.cookies.length, 0);
  assert.strictEqual((await call('GET', '/api/state', undefined, { bearer: settings.token })).s, 200, 'token QR không bị ảnh hưởng');
  clock += 21000; r = await login(goodOp()); assert.strictEqual(r.s, 200, 'hết khoá thì vào được');

  // ---- 11) trần toàn cục chống đổi địa chỉ để né khoá
  srv.auth.clear(); srv.pinGlobal = []; srv.failures.clear();
  for (let i = 0; i < 60; i++) { srv.auth.clear(); await login(wrong); }
  srv.auth.clear(); r = await login(goodOp()); assert.strictEqual(r.s, 429, 'quá 60 lần sai trong 10 phút → khoá chung'); assert.ok(r.b.retryAfter > 0 && r.b.retryAfter <= 600);
  assert.strictEqual((await call('GET', '/api/state', undefined, { bearer: settings.token })).s, 200, 'token QR vẫn vào');
  srv.pinGlobal = srv.pinGlobal.map(t => t - 700000); r = await login(goodOp()); assert.strictEqual(r.s, 200, 'qua 10 phút thì mở lại');

  // ---- 12) đổi PIN: PIN cũ hết hiệu lực ngay
  const oldOp = goodOp(); settings.pins = { operator: oldOp === '333333' ? '444444' : '333333', admin: '555555' };
  srv.auth.clear(); r = await login(oldOp); assert.strictEqual(r.s, 401); r = await login('555555'); assert.strictEqual(r.b.role, 'admin');

  // ---- 13) chưa có PIN nào (settings đơn giản): 503, không ném lỗi
  const plain = new KaraokeServer({ ctl, settings: { token: 'tok-don-gian' }, store, isLocal: () => false, webDir: path.join(__dirname, '..', 'web'), uiDir: path.join(__dirname, '..', 'renderer') });
  const p2 = await plain.listen();
  r = await fetch('http://127.0.0.1:' + p2 + '/api/login', { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{"pin":"123456"}' }); assert.strictEqual(r.status, 503); assert.strictEqual((await r.json()).error.code, 'NO_PINS');
  plain.close();

  // ---- 14) máy tính (localhost) vẫn là Admin, không cần token/PIN
  asLocal = true; r = await call('GET', '/api/whoami'); assert.deepStrictEqual(r.b, { role: 'admin' });
  r = await call('GET', '/api/admin/x'); assert.strictEqual(r.s, 404); r = await call('GET', '/api/state'); assert.strictEqual(r.s, 200);
  r = await call('GET', '/', undefined, { json: false }); assert.ok(r.text.includes('btn-menu'), 'localhost không bị bắt nhập PIN'); asLocal = false;

  // ---- 15) PIN không bao giờ xuất hiện trong phản hồi JSON nào (state, whoami, login, lỗi…)
  const pn = settings.pins; await call('GET', '/api/state', undefined, { bearer: settings.token });
  for (const b of bodies) { assert.ok(!b.includes(pn.operator) && !b.includes(pn.admin) && !b.includes('333333') && !b.includes('555555'), 'lộ PIN trong: ' + b.slice(0, 80)); }

  // ---- 16) mã nguồn: trang đăng nhập không đưa PIN lên địa chỉ/localStorage; main.js không truyền isLocal
  const js = fs.readFileSync(path.join(__dirname, '..', 'web', 'login.js'), 'utf8');
  assert.ok(!/location\.(search|hash)|localStorage\.setItem|console\./.test(js), 'login.js không đụng địa chỉ/bộ nhớ/log');
  assert.ok(!/isLocal/.test(fs.readFileSync(path.join(__dirname, '..', 'main', 'main.js'), 'utf8')), 'isLocal chỉ dành cho test');

  srv.close(); ctl.stop && ctl.stop();
  console.log('remote-pin-test: OK');
  process.exit(0);
})().catch(e => { console.error(e); process.exit(1); });
