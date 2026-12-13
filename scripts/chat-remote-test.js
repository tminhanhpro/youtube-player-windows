'use strict';
// U19.2b — kênh Chat trên server thật (điện thoại đóng vai «ngoài LAN» qua isLocal giả): phải có token/PIN; gửi/nhận; 500 ký tự; giới hạn tốc độ theo địa chỉ (đổi tên thiết bị không né được);
// tin bị chặn không lưu; nội dung không vào log; chatSeq trong /api/state; thiếu chatApi → 404; sai origin bị chặn.
const os = require('os'), path = require('path'), fs = require('fs'), assert = require('assert');
const { Store, Settings } = require('../main/store');
const { Controller } = require('../main/controller');
const { KaraokeServer } = require('../main/server');
const chatcore = require('../main/chatcore');

(async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'rchat-'));
  const store = new Store(dir), settings = new Settings(store); settings.seedAutoplay = false;
  const ctl = new Controller(settings, store, path.join(__dirname, '..', 'main', 'seed.json'));
  let asLocal = false, clock = 1000000; const chat = chatcore.createChat({ now: () => clock }), pushed = [];
  const chatApi = { since: n => chat.since(n), lastSeq: () => chat.lastSeq(), post: (text, key, name) => { const r = chat.post('phone', text, key, name); if (r.ok) pushed.push(r.msg); return r; } };
  const logs = [], origLog = console.log, origErr = console.error, origWarn = console.warn;   // bắt log để chắc nội dung tin không bị in ra
  const srv = new KaraokeServer({ ctl, settings, store, isLocal: () => asLocal, chatApi, webDir: path.join(__dirname, '..', 'web'), uiDir: path.join(__dirname, '..', 'renderer') });
  const port = await srv.listen(); ctl.start(); const base = 'http://127.0.0.1:' + port;
  const call = async (method, p, body, o) => {
    o = o || {}; const h = Object.assign({ 'content-type': 'application/json' }, o.bearer ? { authorization: 'Bearer ' + o.bearer } : {}, o.headers || {});
    const r = await fetch(base + p, { method, headers: h, body: body === undefined ? undefined : JSON.stringify(body) });
    const text = await r.text(); let b = null; try { b = JSON.parse(text); } catch (e) { /* không phải JSON */ } return { s: r.status, b, text };
  };
  const tok = () => ({ bearer: settings.token });
  asLocal = false;   // từ đây mọi yêu cầu là «điện thoại ngoài»

  // 1) chưa đăng nhập: 403, không gửi/đọc được
  let r = await call('GET', '/api/chat'); assert.equal(r.s, 403); r = await call('POST', '/api/chat', { text: 'xin chào' }); assert.equal(r.s, 403); assert.equal(chat.size(), 0, 'chưa đăng nhập thì không có tin nào');
  r = await call('POST', '/api/chat', { text: 'x' }, { bearer: 'token-sai' }); assert.equal(r.s, 403); assert.equal(chat.size(), 0);
  // 2) có token: gửi + đọc
  r = await call('POST', '/api/chat', { text: '  Cho bài   tiếp nhé  ' }, Object.assign(tok(), { headers: { 'x-device': encodeURIComponent('Máy MC') } })); assert.equal(r.s, 200); assert.equal(r.b.ok, true); assert.equal(r.b.msg.text, 'Cho bài tiếp nhé'); assert.equal(r.b.msg.from, 'phone'); assert.equal(r.b.msg.name, 'Máy MC'); assert.equal(r.b.msg.seq, 1);
  assert.equal(pushed.length, 1, 'main được báo có tin mới');
  chat.post('host', 'OK, đang chuyển');   // máy chủ trả lời (đường của cửa sổ chủ)
  r = await call('GET', '/api/chat', undefined, tok()); assert.equal(r.s, 200); assert.deepEqual(r.b.msgs.map(m => [m.seq, m.from, m.text]), [[1, 'phone', 'Cho bài tiếp nhé'], [2, 'host', 'OK, đang chuyển']]); assert.equal(r.b.seq, 2);
  r = await call('GET', '/api/chat?since=1', undefined, tok()); assert.deepEqual(r.b.msgs.map(m => m.seq), [2]); r = await call('GET', '/api/chat?since=2', undefined, tok()); assert.deepEqual(r.b.msgs, []); r = await call('GET', '/api/chat?since=abc', undefined, tok()); assert.equal(r.b.msgs.length, 2, 'since lạ → từ đầu');
  // 3) chatSeq trong /api/state
  r = await call('GET', '/api/state', undefined, tok()); assert.equal(r.b.chatSeq, 2, 'trạng thái kèm số thứ tự tin mới nhất');
  // 4) tin rỗng/kiểu lạ → 400, không lưu
  for (const body of [{ text: '' }, { text: '   \n ' }, { text: 5 }, { text: null }, {}, { text: ['a'] }]) { r = await call('POST', '/api/chat', body, tok()); assert.equal(r.s, 400, JSON.stringify(body)); assert.equal(r.b.error.code, 'CHAT_EMPTY'); }
  assert.equal(chat.size(), 2);
  // 5) 500 ký tự: cắt, không từ chối
  clock += 20000; r = await call('POST', '/api/chat', { text: 'a'.repeat(3000) }, tok()); assert.equal(r.s, 200); assert.equal(r.b.msg.text.length, 500);
  // 6) giới hạn tốc độ theo địa chỉ: đổi tên thiết bị không né được; bị chặn → 429, không lưu
  clock += 20000; const before = chat.size(); let ok = 0, limited = 0;
  for (let i = 0; i < 8; i++) { r = await call('POST', '/api/chat', { text: 'spam ' + i }, Object.assign(tok(), { headers: { 'x-device': encodeURIComponent('Tên ' + i) } })); if (r.s === 200) ok++; else { assert.equal(r.s, 429); assert.equal(r.b.error.code, 'CHAT_RATE'); limited++; } }
  assert.equal(ok, 5, '5 tin/10 s cho mỗi địa chỉ'); assert.equal(limited, 3); assert.equal(chat.size(), before + 5, 'tin bị chặn không lưu');
  clock += 11000; r = await call('POST', '/api/chat', { text: 'lại gửi được' }, tok()); assert.equal(r.s, 200);
  // 7) sai Origin (trang web lạ gửi chéo) bị chặn như mọi POST
  r = await call('POST', '/api/chat', { text: 'từ trang lạ' }, Object.assign(tok(), { headers: { origin: 'http://evil.example' } })); assert.equal(r.s, 403); assert.equal(r.b.error.code, 'BAD_ORIGIN');
  // 8) phương thức lạ → 404
  r = await call('DELETE', '/api/chat', undefined, tok()); assert.equal(r.s, 404);
  // 9) nội dung tin không lộ ở phản hồi lỗi
  r = await call('POST', '/api/chat', { text: 'BÍ MẬT-123 ' + 'x'.repeat(10) }, tok()); if (r.s !== 200) assert.ok(!r.text.includes('BÍ MẬT'), 'lỗi không phản chiếu nội dung tin');
  // 10) không nối chatApi → 404, /api/state không có chatSeq (các test cũ không đổi)
  const srv2 = new KaraokeServer({ ctl, settings, store, isLocal: () => false, webDir: path.join(__dirname, '..', 'web'), uiDir: path.join(__dirname, '..', 'renderer') }); const p2 = await srv2.listen();
  const r2 = await fetch('http://127.0.0.1:' + p2 + '/api/chat', { headers: { authorization: 'Bearer ' + settings.token } }); assert.equal(r2.status, 404);
  const st2 = await (await fetch('http://127.0.0.1:' + p2 + '/api/state', { headers: { authorization: 'Bearer ' + settings.token } })).json(); assert.ok(!('chatSeq' in st2), 'không có chatApi thì không thêm chatSeq');
  // 11) mã nguồn: server.js không in nội dung tin ra log
  const code = fs.readFileSync(path.join(__dirname, '..', 'main', 'server.js'), 'utf8'); const i = code.indexOf('async chatRoute'), j = code.indexOf('/** U16.5', i);
  assert.ok(!/console\.|log\(/.test(code.slice(i, j)), 'chatRoute không ghi log');
  // 12) nối ở main.js (đọc mã nguồn, vì main.js cần Electron): chatApi truyền vào server; xoá tin khi tắt Remote / Ngắt tất cả; lệnh chủ + kênh báo tin mới
  const main = fs.readFileSync(path.join(__dirname, '..', 'main', 'main.js'), 'utf8');
  assert.ok(/chatApi,\s*\/\/ U19\.2b/.test(main), 'server nhận chatApi'); assert.ok(/!cfg\.enabled\) \{ await server\.stopRemote\(\); chatReset\(\)/.test(main), 'tắt Remote → xoá chat');
  assert.ok(/remoteDisconnectAll: async \(\) => \{[^\n]*chatReset\(\)/.test(main), 'Ngắt tất cả → xoá chat');
  for (const m of ['chatList', 'chatSend', 'chatRead', 'chatClear']) assert.ok(new RegExp('\\n  ' + m + ':').test(main), 'có lệnh chủ ' + m);
  assert.ok(/chatCore\.post\('phone'/.test(main) && /broadcast\('chat-msg'/.test(main), 'có tin mới thì báo cửa sổ chủ');
  assert.ok(!/(writeFile|appendFile|store\.set)[^\n]*chat/i.test(main.slice(main.indexOf('U19.2b: hộp Chat'), main.indexOf('async function remoteApply'))), 'chat không ghi đĩa');
  assert.ok(!/console\.[a-z]+\([^\n]*(msg|text)/.test(main.slice(main.indexOf('U19.2b: hộp Chat'), main.indexOf('async function remoteApply'))), 'chat không log nội dung');
  assert.ok(/ytp\.call|ipcRenderer\.invoke\('ctl'/.test(fs.readFileSync(path.join(__dirname, '..', 'main', 'preload.js'), 'utf8')), 'cửa sổ chủ gọi lệnh qua kênh ctl có sẵn (không thêm kênh mới)');
  srv.close && srv.close(); srv2.close && srv2.close(); ctl.stop && ctl.stop();
  console.log('chat-remote-test: OK'); process.exit(0);
})().catch(e => { console.error(e); process.exit(1); });
