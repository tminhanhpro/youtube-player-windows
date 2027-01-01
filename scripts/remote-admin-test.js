'use strict';
// U16.5 — Admin trên điện thoại: lõi thuần (main/remoteadmin.js) với Kmix + outputs thật, rồi server thật (điện thoại giả bằng isLocal):
// cổng PIN Admin (Operator bị 403), ẩn/hiện layer, số X/Y/Rộng/Cao của Mapping layer và của vùng Map LED, chọn nhóm (Map LED),
// Khóa show (ĐANG DIỄN chặn sửa Map/Mapping nhưng không chặn ẩn/hiện), giá trị xấu bị từ chối và không đổi gì, không lộ PIN/token/đường dẫn.
const os = require('os'), path = require('path'), fs = require('fs'), assert = require('assert');
const { Store, Settings } = require('../main/store');
const { Controller } = require('../main/controller');
const { KaraokeServer } = require('../main/server');
const { Kmix } = require('../main/kmix');
const outputs = require('../main/outputs');
const remoteauth = require('../main/remoteauth');
const ra = require('../main/remoteadmin');

(async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'radm-'));
  const store = new Store(dir), settings = new Settings(store); settings.seedAutoplay = false;
  const kmix = new Kmix(store);

  // ---- 0) máy thật thu nhỏ: cùng cách main.js nối (kmixLayerSet / ledMapSave / setLedMapActive)
  let live = false;
  const M = {
    kmixLayerSet: (id, patch) => kmix.layerSet(id, patch),
    ledMapSave: v => { const r = outputs.upsertMap(settings.ledMaps, v); if (!r.ok) return { error: r.error }; settings.ledMaps = r.maps; return { error: null, saved: r.map.id }; },
    setLedMapActive: id => { if (id !== '' && id != null && !outputs.activeMap(settings.ledMaps, id)) return { error: 'NOTFOUND' }; settings.ledMapActive = id == null ? '' : id; return { error: null }; }
  };
  const deps = {
    layers: () => kmix.view().layers, eff: () => outputs.effective(settings.ledCanvas, settings.ledMaps, settings.ledMapActive),
    maps: () => settings.ledMaps, active: () => settings.ledMapActive, live: () => live,
    layerSet: M.kmixLayerSet, mapSave: M.ledMapSave, mapActive: M.setLedMapActive
  };
  const A = ra.createAdmin(deps);
  const L = () => kmix.view().layers;
  const L0 = L()[0].id, L1 = L()[1].id;

  // ---- 1) trạng thái ban đầu: canvas tự động, chưa có Map
  let st = A.state();
  assert.strictEqual(st.ok, true); assert.strictEqual(st.canvas, null, 'canvas tự động: chưa biết cỡ'); assert.deepStrictEqual(st.maps, []); assert.strictEqual(st.zonesEditable, false); assert.strictEqual(st.live, false);
  assert.strictEqual(st.layers.length, L().length); assert.ok(st.layers.every(l => l.hidden === false && l.map === null));
  assert.deepStrictEqual(Object.keys(st.layers[0]).sort(), ['hidden', 'id', 'locked', 'map', 'name', 'zoneId'], 'chỉ các trường cần cho trang Admin');

  // ---- 2) ẩn/hiện layer
  assert.deepStrictEqual(A.layerHidden(L0, true).ok, true); assert.strictEqual(L()[0].hidden, true, 'ẩn thật ở Kmix'); assert.strictEqual(A.state().layers[0].hidden, true);
  assert.strictEqual(A.layerHidden(L0, false).ok, true); assert.strictEqual(L()[0].hidden, false);
  for (const bad of ['true', 1, null, undefined, {}]) assert.deepStrictEqual(A.layerHidden(L0, bad), { ok: false, why: 'INVALID' }, 'hidden phải là boolean: ' + JSON.stringify(bad));
  assert.deepStrictEqual(A.layerHidden('khong-co', true), { ok: false, why: 'NOTFOUND' });

  // ---- 3) Mapping layer khi canvas tự động: cần đủ 4 số; thiếu thì NOCANVAS, không đổi gì
  assert.deepStrictEqual(A.layerBox(L0, { x: 10 }), { ok: false, why: 'NOCANVAS' }); assert.strictEqual(L()[0].map, undefined);
  let r = A.layerBox(L0, { x: 100, y: 50, w: 640, h: 360 }); assert.strictEqual(r.ok, true); assert.deepStrictEqual(L()[0].map, { x: 100, y: 50, w: 640, h: 360 });
  assert.deepStrictEqual(r.layer.map, { x: 100, y: 50, w: 640, h: 360 });
  // sửa một số: các số kia giữ nguyên
  r = A.layerBox(L0, { x: 200 }); assert.strictEqual(r.ok, true); assert.deepStrictEqual(L()[0].map, { x: 200, y: 50, w: 640, h: 360 });
  // giữ xoay/bo góc của Mapping có sẵn (không phá cấu hình làm ở máy tính)
  kmix.layerSet(L1, { map: { x: 0, y: 0, w: 400, h: 200, rot: 15, radius: 20, border: { w: 4, color: '#ff0000' } } });
  r = A.layerBox(L1, { w: 800, h: 400 }); assert.strictEqual(r.ok, true); const m1 = L()[1].map;
  assert.strictEqual(m1.w, 800); assert.strictEqual(m1.h, 400); assert.strictEqual(m1.rot, 15); assert.strictEqual(m1.radius, 20); assert.deepStrictEqual(m1.border, { w: 4, color: '#ff0000' });
  // giá trị xấu: không đổi gì
  const before = JSON.stringify(L());
  for (const bad of [null, [], 'x', {}, { x: '5' }, { x: NaN }, { x: Infinity }, { w: 0 }, { h: -3 }, { y: null }, { foo: 1 }]) assert.deepStrictEqual(A.layerBox(L0, bad), { ok: false, why: 'INVALID' }, 'số xấu: ' + JSON.stringify(bad));
  assert.strictEqual(JSON.stringify(L()), before, 'số xấu không đổi gì');
  assert.deepStrictEqual(A.layerBox('khong-co', { x: 1 }), { ok: false, why: 'NOTFOUND' });
  // số quá lớn bị kẹp bởi normMap (không ném lỗi)
  r = A.layerBox(L0, { x: 1e9 }); assert.strictEqual(r.ok, true); assert.strictEqual(L()[0].map.x, 16384);
  // layer khoá trên máy tính: từ chối
  kmix.layerSet(L1, { locked: true }); assert.deepStrictEqual(A.layerBox(L1, { x: 5 }), { ok: false, why: 'LOCKED' }); kmix.layerSet(L1, { locked: false });

  // ---- 4) Map LED + nhóm: tạo hai Map, chọn nhóm, canvas đã biết → layer chưa có Mapping bắt đầu từ toàn khung
  M.ledMapSave({ id: 'm1', name: 'Sân khấu', canvas: { w: 1920, h: 1080 }, zones: [{ id: 'z1', name: 'Trái', x: 0, y: 0, w: 960, h: 1080 }, { id: 'z2', name: 'Phải', x: 960, y: 0, w: 960, h: 1080 }] });
  M.ledMapSave({ id: 'm2', name: 'Phụ', canvas: { w: 640, h: 360 }, zones: [{ id: 'q1', name: 'Giữa', x: 0, y: 0, w: 640, h: 360 }] });
  st = A.state(); assert.deepStrictEqual(st.maps.map(m => m.id), ['m1', 'm2']); assert.strictEqual(st.active, ''); assert.strictEqual(st.zonesEditable, false);
  assert.deepStrictEqual(A.zoneBox('z1', { x: 10 }), { ok: false, why: 'NOMAP' }, 'chưa chọn nhóm thì chưa sửa vùng');
  assert.deepStrictEqual(A.setActive('khong-co'), { ok: false, why: 'NOTFOUND' }); assert.deepStrictEqual(A.setActive(5), { ok: false, why: 'INVALID' }); assert.deepStrictEqual(A.setActive(null), { ok: false, why: 'INVALID' });
  assert.strictEqual(settings.ledMapActive, '', 'chọn sai không đổi nhóm');
  assert.deepStrictEqual(A.setActive('m1'), { ok: true, active: 'm1' }); st = A.state();
  assert.strictEqual(st.active, 'm1'); assert.deepStrictEqual(st.canvas, { w: 1920, h: 1080 }); assert.strictEqual(st.zonesEditable, true); assert.deepStrictEqual(st.zones.map(z => z.id), ['z1', 'z2']);
  r = A.layerBox('l-moi-xx' in {} ? '' : kmix.layerAdd().layer.id, { x: 100 }); assert.strictEqual(r.ok, true, 'layer chưa có Mapping + canvas đã biết'); const newL = L()[L().length - 1];
  assert.deepStrictEqual(newL.map, { x: 100, y: 0, w: 1920, h: 1080 }, 'bắt đầu từ toàn khung rồi đổi X');

  // ---- 5) sửa vùng trong Map đang dùng
  r = A.zoneBox('z1', { w: 900 }); assert.strictEqual(r.ok, true); assert.deepStrictEqual(r.zone, { id: 'z1', name: 'Trái', x: 0, y: 0, w: 900, h: 1080 });
  assert.deepStrictEqual(outputs.activeMap(settings.ledMaps, 'm1').zones[0], { id: 'z1', name: 'Trái', x: 0, y: 0, w: 900, h: 1080 }, 'đã ghi vào Map thật');
  assert.deepStrictEqual(outputs.activeMap(settings.ledMaps, 'm1').zones[1], { id: 'z2', name: 'Phải', x: 960, y: 0, w: 960, h: 1080 }, 'vùng khác không đổi');
  assert.deepStrictEqual(outputs.activeMap(settings.ledMaps, 'm2').zones.length, 1, 'Map khác không đổi');
  const zb = JSON.stringify(settings.ledMaps);
  for (const bad of [{ x: 1000 }, { w: 5000 }, { x: -1 }, { w: 3 }, { h: 8 }, { x: '1' }, { w: 0 }, null, {}]) assert.deepStrictEqual(A.zoneBox('z2', bad), { ok: false, why: 'INVALID' }, 'vùng xấu: ' + JSON.stringify(bad));
  assert.strictEqual(JSON.stringify(settings.ledMaps), zb, 'vùng xấu không đổi gì (không tự kéo vào canvas)');
  assert.deepStrictEqual(A.zoneBox('khong-co', { x: 1 }), { ok: false, why: 'NOTFOUND' });
  r = A.zoneBox('z2', { x: 900.4, h: 500.6 }); assert.strictEqual(r.ok, true); assert.strictEqual(r.zone.x, 900); assert.strictEqual(r.zone.h, 501, 'làm tròn điểm ảnh');
  assert.strictEqual(A.setActive('').ok, true); assert.strictEqual(A.state().active, ''); assert.strictEqual(A.state().zonesEditable, false); A.setActive('m1');

  // ---- 6) Khóa show: ĐANG DIỄN chặn sửa Map/Mapping/nhóm nhưng KHÔNG chặn ẩn/hiện
  live = true; st = A.state(); assert.strictEqual(st.live, true);
  const lb = JSON.stringify(L()), mb = JSON.stringify(settings.ledMaps), ab = settings.ledMapActive;
  assert.deepStrictEqual(A.layerBox(L0, { x: 1 }), { ok: false, why: 'SHOW_LOCK' }); assert.deepStrictEqual(A.zoneBox('z1', { x: 1 }), { ok: false, why: 'SHOW_LOCK' }); assert.deepStrictEqual(A.setActive('m2'), { ok: false, why: 'SHOW_LOCK' });
  assert.strictEqual(JSON.stringify(L()), lb); assert.strictEqual(JSON.stringify(settings.ledMaps), mb); assert.strictEqual(settings.ledMapActive, ab);
  assert.strictEqual(A.layerHidden(L0, true).ok, true, 'ẩn/hiện vẫn dùng được khi đang diễn'); A.layerHidden(L0, false);
  live = 'true'; assert.strictEqual(A.layerBox(L0, { x: 2 }).ok, true, 'R4: chỉ boolean true mới khoá'); live = false;
  // deps hỏng không ném lỗi
  const B = ra.createAdmin({ layers: () => { throw new Error('x'); }, eff: () => { throw new Error('x'); }, live: () => { throw new Error('x'); }, maps: () => null });
  assert.strictEqual(B.state().ok, true); assert.deepStrictEqual(B.state().layers, []); assert.deepStrictEqual(ra.createAdmin(null).layerHidden('a', true), { ok: false, why: 'NOTFOUND' });
  assert.strictEqual(ra.statusOf('NOTFOUND'), 404); assert.strictEqual(ra.statusOf('SHOW_LOCK'), 409); assert.strictEqual(ra.statusOf('INVALID'), 400); assert.strictEqual(ra.statusOf('lạ'), 400);

  // ---- 7) server thật: điện thoại giả, cổng quyền Admin
  const ctl = new Controller(settings, store, path.join(__dirname, '..', 'main', 'seed.json'));
  let asLocal = false;
  const srv = new KaraokeServer({ ctl, settings, store, isLocal: () => asLocal, adminApi: A, webDir: path.join(__dirname, '..', 'web'), uiDir: path.join(__dirname, '..', 'renderer') });
  const port = await srv.listen(); ctl.start();
  const base = 'http://127.0.0.1:' + port;
  let clock = 9000000; srv.auth = remoteauth.createAuth({ getPins: () => settings.pins, getToken: () => settings.token, now: () => clock });
  settings.pins = { operator: '111111', admin: '222222' };
  const texts = [];
  const call = async (method, p, body, o) => {
    o = o || {};
    const h = Object.assign({ 'content-type': 'application/json' }, o.cookie ? { cookie: o.cookie } : {});
    const x = await fetch(base + p, { method, headers: h, body: body === undefined ? undefined : JSON.stringify(body) });
    const text = await x.text(); texts.push(text); let b = null; try { b = JSON.parse(text); } catch (e) { /* không phải JSON */ }
    return { s: x.status, b, text, cookies: x.headers.getSetCookie ? x.headers.getSetCookie() : [] };
  };
  const jar = cookies => cookies.map(c => c.split(';')[0]).filter(c => !/=$/.test(c)).join('; ');
  const tokenCk = 'kt=' + settings.token;
  const opLogin = await call('POST', '/api/login', { pin: '111111' }), adLogin = await call('POST', '/api/login', { pin: '222222' });
  const opCk = jar(opLogin.cookies), adCk = jar(adLogin.cookies);
  assert.ok(opCk && adCk && /ks=/.test(adCk) && !/ks=/.test(opCk));

  // 7a) không đăng nhập / Operator / token QR: mọi đường admin bị chặn (401/403) và không đổi gì
  const ep = [['GET', '/api/admin/state'], ['POST', `/api/admin/layer/${L0}/hidden`, { hidden: true }], ['POST', `/api/admin/layer/${L0}/box`, { x: 3 }], ['POST', '/api/admin/zone/z1/box', { x: 3 }], ['POST', '/api/admin/map/active', { id: 'm2' }]];
  const sn = JSON.stringify([L(), settings.ledMaps, settings.ledMapActive]);
  for (const [m, p, b] of ep) {
    assert.ok([401, 403].includes((await call(m, p, b)).s), 'không cookie: ' + p);
    assert.strictEqual((await call(m, p, b, { cookie: opCk })).s, 403, 'Operator (PIN): ' + p);
    assert.strictEqual((await call(m, p, b, { cookie: tokenCk })).s, 403, 'token QR = Operator: ' + p);
  }
  assert.strictEqual(JSON.stringify([L(), settings.ledMaps, settings.ledMapActive]), sn, 'bị chặn thì không đổi gì');
  // Operator vẫn dùng các đường cũ (không bị hỏng) và mở được trang /admin (chỉ là khung)
  assert.strictEqual((await call('GET', '/api/state', undefined, { cookie: opCk })).s, 200);
  let pg = await fetch(base + '/admin', { headers: { cookie: opCk } }); assert.strictEqual(pg.status, 200); let html = await pg.text(); assert.ok(/ad-app/.test(html) && /admin\.js/.test(html)); assert.ok(!/\b(111111|222222)\b/.test(html) && !html.includes(settings.token), 'trang không chứa PIN/token');
  pg = await fetch(base + '/admin'); assert.strictEqual(pg.status, 200); assert.ok(/lg-pin/.test(await pg.text()), 'chưa đăng nhập: /admin hiện trang nhập PIN');
  for (const f of ['admin.js', 'admin.css']) assert.strictEqual((await fetch(base + '/static/' + f)).status, 200, f);

  // 7b) Admin: đọc trạng thái, thao tác từng đường
  let g = await call('GET', '/api/admin/state', undefined, { cookie: adCk }); assert.strictEqual(g.s, 200); assert.strictEqual(g.b.ok, true); assert.strictEqual(g.b.active, 'm1'); assert.strictEqual(g.b.layers.length, L().length);
  g = await call('POST', `/api/admin/layer/${L0}/hidden`, { hidden: true }, { cookie: adCk }); assert.strictEqual(g.s, 200); assert.strictEqual(L()[0].hidden, true);
  g = await call('POST', `/api/admin/layer/${L0}/hidden`, { hidden: 'x' }, { cookie: adCk }); assert.strictEqual(g.s, 400); assert.strictEqual(g.b.error.code, 'ADMIN_INVALID');
  await call('POST', `/api/admin/layer/${L0}/hidden`, { hidden: false }, { cookie: adCk });
  g = await call('POST', `/api/admin/layer/${L0}/box`, { x: 11, y: 22, w: 333, h: 144 }, { cookie: adCk }); assert.strictEqual(g.s, 200); assert.deepStrictEqual(L()[0].map, { x: 11, y: 22, w: 333, h: 144 });
  g = await call('POST', `/api/admin/layer/${L0}/box`, { w: -1 }, { cookie: adCk }); assert.strictEqual(g.s, 400);
  g = await call('POST', '/api/admin/layer/khong-co/box', { x: 1 }, { cookie: adCk }); assert.strictEqual(g.s, 404); assert.strictEqual(g.b.error.code, 'ADMIN_NOTFOUND');
  g = await call('POST', '/api/admin/zone/z2/box', { x: 1000, w: 1000 }, { cookie: adCk }); assert.strictEqual(g.s, 400, 'vùng tràn canvas');
  g = await call('POST', '/api/admin/zone/z2/box', { x: 900, w: 960, h: 500 }, { cookie: adCk }); assert.strictEqual(g.s, 200); assert.strictEqual(outputs.activeMap(settings.ledMaps, 'm1').zones[1].h, 500);
  g = await call('POST', '/api/admin/map/active', { id: 'm2' }, { cookie: adCk }); assert.strictEqual(g.s, 200); assert.strictEqual(settings.ledMapActive, 'm2');
  g = await call('POST', '/api/admin/map/active', { id: 'zzz' }, { cookie: adCk }); assert.strictEqual(g.s, 404); assert.strictEqual(settings.ledMapActive, 'm2');
  g = await call('POST', '/api/admin/zone/q1/box', { w: 320 }, { cookie: adCk }); assert.strictEqual(g.s, 200);
  g = await call('POST', '/api/admin/lung-tung', {}, { cookie: adCk }); assert.strictEqual(g.s, 404); g = await call('GET', '/api/admin/layer/x/box', undefined, { cookie: adCk }); assert.strictEqual(g.s, 404, 'GET không phải đường ghi');
  g = await call('POST', `/api/admin/layer/${L0}/box/them`, { x: 1 }, { cookie: adCk }); assert.strictEqual(g.s, 404, 'đường dài thừa không khớp');
  // 7c) Khóa show qua HTTP: 409
  live = true;
  g = await call('POST', `/api/admin/layer/${L0}/box`, { x: 1 }, { cookie: adCk }); assert.strictEqual(g.s, 409); assert.strictEqual(g.b.error.code, 'ADMIN_SHOW_LOCK');
  g = await call('POST', '/api/admin/zone/q1/box', { x: 1 }, { cookie: adCk }); assert.strictEqual(g.s, 409); g = await call('POST', '/api/admin/map/active', { id: 'm1' }, { cookie: adCk }); assert.strictEqual(g.s, 409);
  g = await call('POST', `/api/admin/layer/${L0}/hidden`, { hidden: true }, { cookie: adCk }); assert.strictEqual(g.s, 200, 'ẩn/hiện không bị Khóa show chặn'); assert.strictEqual((await call('GET', '/api/admin/state', undefined, { cookie: adCk })).b.live, true); live = false;
  // 7d) đổi mã ghép nối → phiên Admin cũ mất quyền
  settings.token = 'tokenmoi' + Math.random().toString(36).slice(2, 10); g = await call('GET', '/api/admin/state', undefined, { cookie: adCk }); assert.ok([401, 403].includes(g.s), 'đổi token → phiên Admin cũ không còn');
  // 7e) chặn nguồn lạ khi ghi
  const bo = await fetch(base + `/api/admin/layer/${L0}/hidden`, { method: 'POST', headers: { 'content-type': 'application/json', origin: 'http://evil.example', cookie: adCk }, body: '{"hidden":true}' }); assert.strictEqual(bo.status, 403);
  // 7f) không lộ PIN, token, đường dẫn trong mọi phản hồi
  const all = texts.join('\n'); assert.ok(!/222222|111111/.test(all), 'không lộ PIN'); assert.ok(!all.includes(String(store.dir || dir)), 'không lộ đường dẫn thư mục dữ liệu');
  // 7g) không có adminApi → đường admin 404 (server cũ/test cũ không hỏng)
  const srv2 = new KaraokeServer({ ctl, settings, store, webDir: path.join(__dirname, '..', 'web'), uiDir: path.join(__dirname, '..', 'renderer') }); const p2 = await srv2.listen();
  const lg = await fetch('http://127.0.0.1:' + p2 + '/api/admin/state', { headers: { cookie: 'kt=' + settings.token } }); assert.ok([403, 404].includes(lg.status));

  // ---- 8) nối dây trong main.js + trang web
  const main = fs.readFileSync(path.join(__dirname, '..', 'main', 'main.js'), 'utf8');
  assert.ok(/adminApi:\s*require\('\.\/remoteadmin'\)\.createAdmin/.test(main), 'main.js nối adminApi');
  assert.ok(/layerSet: \(id, patch\) => adminPro\('kmixLayerSet'/.test(main) && /mapSave: v => adminPro\('ledMapSave'/.test(main) && /mapActive: id => adminPro\('setLedMapActive'/.test(main) && /: methods\[method\]\(\.\.\.args\)\)/.test(main), 'dùng đúng lệnh của cửa sổ máy tính (qua cổng Pro K18)');
  assert.ok(/live: \(\) => showGuard\(\)\.state\(\)\.live === true/.test(main), 'Khóa show đọc cờ ĐANG DIỄN dùng chung');
  const adm = fs.readFileSync(path.join(__dirname, '..', 'web', 'admin.js'), 'utf8');
  assert.ok(!/innerHTML|outerHTML|insertAdjacentHTML|document\.write|eval\(|localStorage\.setItem|\.style\.cssText/.test(adm), 'trang Admin không chèn HTML / không lưu PIN');
  const idx = fs.readFileSync(path.join(__dirname, '..', 'web', 'index.html'), 'utf8'); assert.ok(/id="d-admin" class="plain led-only"/.test(idx), 'nút Admin chỉ hiện ở FULL/SMIX (KARAOKE giữ nguyên, R15)');
  assert.ok(!/style="/.test(fs.readFileSync(path.join(__dirname, '..', 'web', 'admin.html'), 'utf8')), 'không style nội tuyến (CSP)');

  await srv.close && srv.close(); await srv2.close && srv2.close();
  console.log('remote-admin-test: OK');
  process.exit(0);
})().catch(e => { console.error(e); process.exit(1); });
