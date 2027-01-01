'use strict';
// GĐ11 — 3 chế độ giao diện (KARAOKE · FULL · SMIX). Không cần Electron, không cần mạng.
const assert = require('assert'), path = require('path'), fs = require('fs'), os = require('os');
const { Store, Settings, UI_MODES, normMode } = require('../main/store');

const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'ytp-mode-'));

// 11.1 — uiMode trong Settings
{
  assert.deepEqual(UI_MODES, ['KARAOKE', 'FULL', 'SMIX'], 'đúng 3 chế độ, KARAOKE đứng đầu');
  const dir = tmp();
  let store = new Store(dir), st = new Settings(store);
  assert.equal(st.uiMode, 'KARAOKE', 'mặc định = KARAOKE (người dùng cũ thấy y như cũ)');
  assert.equal(store.get('uiMode', null), null, 'đọc không tự ghi vào settings.json');
  for (const m of UI_MODES) { st.uiMode = m; assert.equal(st.uiMode, m); }
  // giá trị lạ -> KARAOKE
  for (const bad of ['', 'full', 'Karaoke', 'LED', ' FULL', null, undefined, 0, 1, true, {}, [], ['FULL'], 'SMIX\n']) {
    st.uiMode = 'FULL'; st.uiMode = bad;
    assert.equal(st.uiMode, 'KARAOKE', 'giá trị lạ phải về KARAOKE: ' + JSON.stringify(bad));
  }
  // file settings.json bị sửa tay thành giá trị lạ: vẫn đọc ra KARAOKE
  store.set('uiMode', 'HACK'); assert.equal(st.uiMode, 'KARAOKE');
  store.set('uiMode', 42); assert.equal(st.uiMode, 'KARAOKE');
  assert.equal(normMode('SMIX'), 'SMIX'); assert.equal(normMode('x'), 'KARAOKE');
  // nhớ lại sau khi mở lại app
  st.uiMode = 'SMIX'; store.flush();
  store = new Store(dir); st = new Settings(store);
  assert.equal(st.uiMode, 'SMIX', 'mở lại app vẫn nhớ chế độ');
  // settings.json cũ (chưa có key uiMode) vẫn chạy bình thường, các cài đặt khác không đổi
  const old = tmp();
  fs.writeFileSync(path.join(old, 'settings.json'), JSON.stringify({ theme: 'light', gridCols: 2, token: 'abc' }));
  const st2 = new Settings(new Store(old));
  assert.equal(st2.uiMode, 'KARAOKE'); assert.equal(st2.theme, 'light'); assert.equal(st2.gridCols, 2); assert.equal(st2.token, 'abc');
  console.log('11.1 uiMode trong Settings: đạt');
}
// 11.2 — getMode/setMode + báo các cửa sổ
{
  const { createModeApi } = require('../main/modes');
  const dir = tmp(), store = new Store(dir), st = new Settings(store);
  const sent = [];
  const api = createModeApi(st, m => sent.push(m));
  assert.equal(api.get(), 'KARAOKE');
  assert.equal(api.set('FULL'), 'FULL'); assert.equal(api.get(), 'FULL'); assert.deepEqual(sent, ['FULL'], 'đổi chế độ thì báo đúng một lần');
  assert.equal(st.uiMode, 'FULL', 'đã ghi vào cài đặt');
  api.set('FULL'); assert.deepEqual(sent, ['FULL'], 'đặt lại đúng chế độ đang dùng: không báo lại');
  assert.equal(api.set('SMIX'), 'SMIX'); assert.equal(api.set('KARAOKE'), 'KARAOKE'); assert.deepEqual(sent, ['FULL', 'SMIX', 'KARAOKE']);
  // giá trị lạ: giữ nguyên chế độ cũ, không báo, không ghi
  api.set('SMIX'); sent.length = 0;
  for (const bad of ['', 'full', 'LED', null, undefined, 5, {}, ['FULL']]) {
    assert.equal(api.set(bad), 'SMIX', 'giá trị lạ không đổi chế độ: ' + JSON.stringify(bad));
  }
  assert.equal(api.get(), 'SMIX'); assert.deepEqual(sent, []);
  // không có onChange vẫn chạy
  assert.equal(createModeApi(st).set('FULL'), 'FULL');
  // main.js đã nối vào methods + broadcast kênh 'mode'
  const src = fs.readFileSync(path.join(__dirname, '..', 'main', 'main.js'), 'utf8');
  assert.ok(/getMode:\s*\(\)\s*=>\s*modeApi\.get\(\)/.test(src), 'methods.getMode');
  assert.ok(/setMode:\s*m\s*=>\s*modeApi\.set\(m\)/.test(src), 'methods.setMode');
  assert.ok(/createModeApi\(settings,\s*m\s*=>\s*\{\s*broadcast\('mode',\s*m\);\s*settingsSkinPush\(\);\s*\}\)/.test(src), "broadcast('mode', m)");
  console.log('11.2 getMode/setMode + broadcast: đạt');
}
// 11.4 — applyMode chỉ đổi class trên <body>; CSS lo việc ẩn/hiện (R6)
{
  const root = path.join(__dirname, '..', 'renderer');
  const html = fs.readFileSync(path.join(root, 'dashboard.html'), 'utf8');
  const js = fs.readFileSync(path.join(root, 'dashboard.js'), 'utf8');
  const src = fs.readFileSync(path.join(root, 'dashboard.src.css'), 'utf8');
  const css = fs.readFileSync(path.join(root, 'dashboard.css'), 'utf8');
  assert.ok(/<body class="m-karaoke">/.test(html), 'mặc định KARAOKE ngay từ HTML (không chớp khi mở app)');
  assert.ok(/function applyMode\(m\)\s*\{[^}]*classList/.test(js), 'applyMode đổi classList');
  assert.ok((js.match(/uiMode/g) || []).length <= 14, 'R6: "uiMode" chỉ xuất hiện vài chỗ trong dashboard.js');
  assert.ok((js.match(/if\s*\(\s*uiMode\s*[=!]==/g) || []).length <= 2, 'R6: không rải if (uiMode === ...) — chỉ kéo thả Playlist và trạng thái trống của Tìm bài');
  for (const rule of ['.led-only', '.full-only', '.kmix-only', 'body.m-karaoke', 'body.m-full', 'body.m-kmix']) assert.ok(src.includes(rule), 'CSS nguồn có ' + rule);
  // dashboard.css phải đúng là kết quả của px2rem.py (không ai sửa tay): chạy script trên bản sao trong thư mục tạm rồi so sánh
  const cp = require('child_process'), t = tmp();
  fs.mkdirSync(path.join(t, 'scripts')); fs.mkdirSync(path.join(t, 'renderer'));
  fs.copyFileSync(path.join(__dirname, 'px2rem.py'), path.join(t, 'scripts', 'px2rem.py'));
  fs.copyFileSync(path.join(root, 'dashboard.src.css'), path.join(t, 'renderer', 'dashboard.src.css'));
  const py = ['python3', 'python'].find(c => { try { return cp.spawnSync(c, ['--version']).status === 0; } catch (e) { return false; } });
  if (py) {
    assert.equal(cp.spawnSync(py, [path.join(t, 'scripts', 'px2rem.py')]).status, 0, 'px2rem.py chạy được');
    const gen = fs.readFileSync(path.join(t, 'renderer', 'dashboard.css'), 'utf8');
    assert.ok(gen === css, 'dashboard.css KHÔNG khớp px2rem(dashboard.src.css): sửa .src.css rồi chạy python3 scripts/px2rem.py');
  } else console.log('  (bỏ qua so khớp px2rem: máy không có python)');
  console.log('11.4 applyMode + CSS theo chế độ: đạt');
}
// 11.5 — nhớ chế độ khi mở lại app (đúng đường main.js dùng: createModeApi -> Settings -> settings.json)
{
  const { createModeApi } = require('../main/modes');
  const dir = tmp();
  let store = new Store(dir), api = createModeApi(new Settings(store), () => {});
  api.set('SMIX'); store.flush();                       // app đóng: before-quit gọi store.flush()
  const saved = JSON.parse(fs.readFileSync(path.join(dir, 'settings.json'), 'utf8'));
  assert.equal(saved.uiMode, 'SMIX', 'settings.json có uiMode');
  store = new Store(dir); api = createModeApi(new Settings(store), () => {});   // app mở lại
  assert.equal(api.get(), 'SMIX', 'mở lại app: nhớ SMIX');
  api.set('KARAOKE'); store.flush(); store = new Store(dir);
  assert.equal(createModeApi(new Settings(store)).get(), 'KARAOKE', 'đổi về KARAOKE cũng được nhớ');
  // file hỏng/sửa tay: không làm app lỗi, về KARAOKE
  fs.writeFileSync(path.join(dir, 'settings.json'), '{"uiMode":"SMIX"');   // JSON cụt
  assert.equal(createModeApi(new Settings(new Store(dir))).get(), 'KARAOKE');
  console.log('11.5 nhớ chế độ khi mở lại app: đạt');
}

// 11.6 — /api/mode cho điện thoại (server thật, cổng thật): đọc, đổi, giá trị lạ, kiểm tra origin, /api/state kèm mode, không đụng nhạc (R11)
(async () => {
  const http = require('http');
  const { Controller } = require('../main/controller');
  const { KaraokeServer } = require('../main/server');
  const { createModeApi } = require('../main/modes');
  const dir = tmp(), store = new Store(dir), st = new Settings(store);
  st.seedAutoplay = false;
  const ctl = new Controller(st, store, path.join(__dirname, '..', 'main', 'seed.json'));
  const sent = [], api = createModeApi(st, m => sent.push(m));
  const srv = new KaraokeServer({ ctl, settings: st, store, modeApi: api, webDir: path.join(__dirname, '..', 'web'), uiDir: path.join(__dirname, '..', 'renderer') });
  const port = await srv.listen(); ctl.start();
  const call = (method, p, body, headers) => new Promise((resolve, reject) => {
    const data = body === undefined ? null : (typeof body === 'string' ? body : JSON.stringify(body));
    const h = Object.assign({ authorization: 'Bearer ' + st.token }, data !== null ? { 'content-type': 'application/json', 'content-length': Buffer.byteLength(data) } : {}, headers || {});
    const r = http.request({ host: '127.0.0.1', port, path: p, method, headers: h }, res => {
      let b = ''; res.setEncoding('utf8'); res.on('data', d => (b += d));
      res.on('end', () => { let j = null; try { j = JSON.parse(b); } catch (e) { /* không phải JSON */ } resolve({ s: res.statusCode, b: j }); });
    });
    r.on('error', reject); if (data !== null) r.write(data); r.end();
  });
  try {
    // đọc: mặc định KARAOKE
    let r = await call('GET', '/api/mode'); assert.equal(r.s, 200); assert.deepEqual(r.b, { mode: 'KARAOKE' });
    // dựng sẵn "đang hát + 2 bài chờ" để kiểm tra R11
    ctl.add('aaaaaaaaaaa', 'A', '', 100, 'u', 'end', false); ctl.add('bbbbbbbbbbb', 'B', '', 100, 'u', 'end', false); ctl.add('ccccccccccc', 'C', '', 100, 'u', 'end', false);
    const music = () => { const s = ctl.snapshot(); return JSON.stringify({ cur: s.current && s.current.itemId, q: (s.queue || []).map(i => i.itemId), paused: s.paused, vol: s.volume }); };
    const before = music(); assert.ok(JSON.parse(before).q.length >= 2, 'có bài chờ để so sánh');
    // đổi chế độ
    for (const m of ['FULL', 'SMIX', 'KARAOKE', 'FULL']) {
      r = await call('POST', '/api/mode', { mode: m }); assert.equal(r.s, 200, m); assert.deepEqual(r.b, { mode: m });
      assert.equal(st.uiMode, m, 'đã ghi vào cài đặt'); assert.equal((await call('GET', '/api/mode')).b.mode, m);
    }
    assert.deepEqual(sent, ['FULL', 'SMIX', 'KARAOKE', 'FULL'], 'mỗi lần đổi báo đúng một lần (để cửa sổ máy tính đổi theo)');
    assert.equal(music(), before, 'R11: đổi chế độ qua điện thoại không đụng nhạc/hàng đợi/âm lượng');
    // đặt lại đúng chế độ đang dùng: 200 nhưng không báo lại
    r = await call('POST', '/api/mode', { mode: 'FULL' }); assert.equal(r.s, 200); assert.equal(sent.length, 4);
    // giá trị lạ: 400, giữ nguyên, không báo
    for (const bad of [{ mode: 'full' }, { mode: 'LED' }, { mode: '' }, { mode: null }, { mode: 5 }, { mode: ['SMIX'] }, {}, { m: 'SMIX' }]) {
      r = await call('POST', '/api/mode', bad); assert.equal(r.s, 400, JSON.stringify(bad)); assert.equal(r.b.error.code, 'INVALID_MODE');
    }
    r = await call('POST', '/api/mode', '{hỏng'); assert.equal(r.s, 400); assert.equal(r.b.error.code, 'INVALID_BODY');
    r = await call('POST', '/api/mode', 'mode=SMIX', { 'content-type': 'text/plain' }); assert.equal(r.s, 415);
    assert.equal(st.uiMode, 'FULL'); assert.equal(sent.length, 4, 'giá trị lạ không đổi và không báo');
    // origin lạ (trang web khác gửi lén): 403, không đổi
    r = await call('POST', '/api/mode', { mode: 'SMIX' }, { origin: 'http://evil.example' }); assert.equal(r.s, 403); assert.equal(r.b.error.code, 'BAD_ORIGIN');
    r = await call('POST', '/api/mode', { mode: 'SMIX' }, { origin: 'http://127.0.0.1:' + port }); assert.equal(r.s, 200, 'origin trùng host thì được');
    r = await call('POST', '/api/mode', { mode: 'FULL' });
    // đường con / phương thức lạ
    assert.equal((await call('GET', '/api/mode/x')).s, 404);
    assert.equal((await call('DELETE', '/api/mode')).s, 404);
    // /api/state kèm mode: điện thoại biết chế độ ở lần hỏi kế tiếp
    r = await call('GET', '/api/state'); assert.equal(r.s, 200); assert.equal(r.b.mode, 'FULL'); assert.ok(r.b.state, 'vẫn còn state như cũ');
    await call('POST', '/api/mode', { mode: 'SMIX' }); assert.equal((await call('GET', '/api/state')).b.mode, 'SMIX');
    // server không có modeApi (bản cũ/test cũ): /api/mode = 404, /api/state không có mode, không lỗi
    const srv2 = new KaraokeServer({ ctl, settings: st, store, webDir: path.join(__dirname, '..', 'web'), uiDir: path.join(__dirname, '..', 'renderer') });
    const port2 = await srv2.listen();
    const rr = await fetch('http://127.0.0.1:' + port2 + '/api/mode'); assert.equal(rr.status, 404);
    const rs = await (await fetch('http://127.0.0.1:' + port2 + '/api/state')).json(); assert.equal(rs.mode, undefined); assert.ok(rs.state);
    srv2.close();
    // main.js đã truyền modeApi cho server; web/app.js có đọc mode
    const mainSrc = fs.readFileSync(path.join(__dirname, '..', 'main', 'main.js'), 'utf8');
    assert.ok(/new KaraokeServer\(\{\s*ctl,\s*settings,\s*store,\s*modeApi,/.test(mainSrc), 'main.js truyền modeApi vào KaraokeServer');
    const appSrc = fs.readFileSync(path.join(__dirname, '..', 'web', 'app.js'), 'utf8');
    assert.ok(/function applyMode\(m\)/.test(appSrc) && /\/api\/mode/.test(appSrc), 'web/app.js đọc /api/mode');
    assert.ok(/<body class="m-karaoke">/.test(fs.readFileSync(path.join(__dirname, '..', 'web', 'index.html'), 'utf8')), 'remote mặc định KARAOKE từ HTML');
    assert.ok(fs.readFileSync(path.join(__dirname, '..', 'web', 'styles.css'), 'utf8').includes('body.m-karaoke :is(.led-only,.full-only,.kmix-only)'), 'remote có CSS ẩn/hiện theo chế độ');
    console.log('11.6 /api/mode + remote điện thoại: đạt');
  } finally { srv.close(); try { ctl.stop && ctl.stop(); } catch (e) { /* ignore */ } }
  // 11.8 — tài liệu có mục "Chế độ" và dòng tiến độ GĐ11
  {
    const g = fs.readFileSync(path.join(__dirname, '..', 'HUONG_DAN_WINDOWS.md'), 'utf8');
    assert.ok(/^- \[x\] GĐ11:/m.test(g), 'tiến độ có dòng GĐ11');
    const i = g.indexOf('## Chế độ làm việc (KARAOKE · FULL · SMIX)'); assert.ok(i >= 0, 'có mục Chế độ làm việc');
    const sec = g.slice(i, g.indexOf('\n## ', i + 5));
    for (const w of ['KARAOKE', 'FULL', 'SMIX', 'Enter', 'Escape', '/api/mode', 'uiMode', 'ledDrawerOpen', 'không đụng vào nhạc']) assert.ok(sec.includes(w), 'mục Chế độ nhắc tới: ' + w);
    console.log('11.8 tài liệu HUONG_DAN_WINDOWS.md (mục Chế độ): đạt');
  }
  console.log('mode-test OK');
  process.exit(0);
})().catch(e => { console.error(e); process.exit(1); });
