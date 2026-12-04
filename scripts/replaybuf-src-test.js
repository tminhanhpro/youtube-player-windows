'use strict';
// GĐ21R.2 — nối dây bộ đệm phát lại (node): dùng nguồn capture THẬT (renderer/capture.js) để Replay và Ghi hình CHUNG MỘT luồng,
// mã nguồn không đụng DOM/Electron/đĩa/main, nạp ở bảng điều khiển, chưa có nút/lệnh nào (21R.3 / 21R.4 mới gắn), điện thoại không có đường vào.
const fs = require('fs'), path = require('path'), assert = require('assert');
const read = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
const RB = require('../renderer/replaybuf'), CAP = require('../renderer/capture'), REC = require('../renderer/recorder');
const src = read('renderer/replaybuf.js'), html = read('renderer/dashboard.html'), pkg = JSON.parse(read('package.json'));

// 1) mã nguồn: thuần logic, không đụng gì ngoài nguồn capture + MediaRecorder được đưa vào
const code = src.split('\n').filter(l => !/^\s*\/\//.test(l)).join('\n');
for (const bad of ['document.', 'localStorage', 'sessionStorage', 'require(\'electron\')', 'ipcRenderer', 'createWriteStream', 'recChunk', 'recStart', 'recStop', 'navigator.', 'fetch(', 'XMLHttpRequest', '.call(\'', 'ytp.call'])
  assert.ok(!code.includes(bad), 'replaybuf.js không dùng: ' + bad);
assert.ok(/const OWNER = 'replay'/.test(src) && /^[A-Za-z][A-Za-z0-9_-]{0,23}$/.test('replay'), 'owner replay hợp lệ với nguồn capture');
assert.ok(/getCaptureSource\(\)/.test(src) && /MediaRecorder: root\.MediaRecorder/.test(src), 'bản dùng chung lấy nguồn capture dùng chung');
assert.ok(/module\.exports = api/.test(src) && /Object\.assign\(root, \{ createReplayBuffer, replayFailText: failText \}\)/.test(src), 'xuất ra node và ra window');
assert.ok(/MAX_BYTES = 256 \* 1024 \* 1024/.test(src) && /SEG_MS = 2000/.test(src) && /MIN_SEG_MS = 500/.test(src));

// 2) dùng lại hàm chọn định dạng của bộ ghi (không chép lại): recorder.js xuất ra window
assert.ok(/recorderPickMime: pickMime/.test(read('renderer/recorder.js')), 'recorder.js xuất recorderPickMime ra window');
assert.strictEqual(typeof REC.pickMime, 'function');
assert.deepEqual(RB.createReplayBuffer({ MediaRecorder: undefined }) && Object.keys(RB.createReplayBuffer({})).sort(), ['clear', 'select', 'start', 'state', 'stop'], 'giao diện bộ đệm đúng 5 hàm');

// 3) nạp ở bảng điều khiển: sau capture.js và recorder.js; KHÔNG nút mới ở thanh trên (R2/R3)
const iCap = html.indexOf('<script src="capture.js">'), iRec = html.indexOf('<script src="recorder.js">'), iRb = html.indexOf('<script src="replaybuf.js">');
assert.ok(iCap > 0 && iRec > iCap && iRb > iRec, 'replaybuf.js nạp sau capture.js và recorder.js');
assert.equal(html.split('<script src="replaybuf.js">').length, 2, 'chỉ nạp một lần');
const topS = html.indexOf('<header class="top">'), topE = html.indexOf('</header>', topS); assert.ok(topS >= 0 && topE > topS);
assert.ok(!/replay|phát lại/i.test(html.slice(topS, topE)), 'thanh trên không có nút Phát lại (R2)');

// 4) điện thoại không có đường vào
assert.ok(!/replay|replaybuf/i.test(read('main/server.js')), 'server.js (điện thoại) không biết Replay');
const RPL = /replaybuf|getReplayBuffer|createReplayBuffer|replayRate|replayBufSec|replayMark|replayStart|replayPlay/i;   // (nút \"Hát lại\" b-replay của điện thoại = phát lại BÀI từ đầu, không liên quan)
assert.ok(!RPL.test(read('web/app.js')) && !RPL.test(read('web/index.html')), 'trang điện thoại không có Replay LED');

// 5) tích hợp THẬT với nguồn capture: Replay + Ghi hình chung một luồng getDisplayMedia; nhả bên nào thì bên kia vẫn sống
function fakeTrack() { const t = { readyState: 'live', l: {}, stop() { t.readyState = 'ended'; }, addEventListener(e, f) { t.l[e] = f; }, getSettings: () => ({ width: 1920, height: 1080, frameRate: 30 }) }; return t; }
function fakeStream() { const v = fakeTrack(), a = fakeTrack(); return { v, a, getVideoTracks: () => [v], getAudioTracks: () => [a], getTracks: () => [v, a] }; }
function MRs() { class M { constructor(s, o) { this.stream = s; this.o = o; this.state = 'inactive'; M.all.push(this); } start() { this.state = 'recording'; } stop() { if (this.state === 'inactive') return; this.state = 'inactive'; queueMicrotask(() => { this.ondataavailable({ data: new Blob([Buffer.alloc(500)]) }); this.onstop(); }); } static isTypeSupported(m) { return /^video\/mp4;codecs=avc1\.640028/.test(m); } } M.all = []; return M; }
(async () => {
  let gdm = 0, streams = [];
  const source = CAP.createCaptureSource({ call: async m => (m === 'captureOpen' ? { ok: true } : { armed: false, lastWhy: '' }), getDisplayMedia: async () => { gdm++; const s = fakeStream(); streams.push(s); return s; } });
  const M = MRs(), stops = [];
  const rb = RB.createReplayBuffer({ source, MediaRecorder: M, Blob, onStop: i => stops.push(i), stopWaitMs: 50 });
  const s = await rb.start({ bufSec: 10 }); assert.equal(s.ok, true); assert.equal(s.audio, true, 'nguồn báo có tiếng loopback → bộ đệm biết'); assert.equal(gdm, 1);
  assert.deepEqual(source.owners(), ['replay']); assert.strictEqual(M.all[0].stream, streams[0], 'MediaRecorder chạy đúng trên luồng của nguồn chung');
  // Ghi hình xin thêm: KHÔNG mở luồng thứ hai
  const r2 = await source.acquire('record', {}); assert.equal(r2.ok, true); assert.equal(gdm, 1, 'Ghi hình dùng chung luồng, không getDisplayMedia lần hai'); assert.strictEqual(r2.stream, streams[0]);
  // tắt Replay: luồng vẫn sống cho Ghi hình
  await rb.stop(); assert.equal(streams[0].v.readyState, 'live', 'tắt Replay mà Ghi hình còn dùng thì luồng vẫn sống'); assert.deepEqual(source.owners(), ['record']);
  // bật lại Replay: vẫn dùng luồng cũ
  const s2 = await rb.start(); assert.equal(s2.ok, true); assert.equal(gdm, 1, 'bật lại vẫn luồng cũ');
  // luồng mất giữa chừng (đóng màn LED): bộ đệm tự dừng, báo lost
  streams[0].v.readyState = 'ended'; streams[0].v.l.ended(); for (let i = 0; i < 6; i++) await new Promise(r => setImmediate(r));
  assert.equal(rb.state().running, false); assert.equal(stops.length, 2); assert.equal(stops[1].why, 'lost'); assert.equal(source.active(), false);
  // chỉ Replay dùng: tắt là tắt luồng
  const s3 = await rb.start(); assert.equal(s3.ok, true); assert.equal(gdm, 2, 'luồng đã chết thì mở luồng mới'); await rb.stop(); assert.equal(streams[1].v.readyState, 'ended', 'Replay là người cuối nhả → tắt luồng'); assert.equal(source.owners().length, 0);
  // LED chưa mở: báo đúng câu của nguồn capture
  const closed = CAP.createCaptureSource({ call: async () => ({ ok: false, why: 'notv' }), getDisplayMedia: async () => { throw new Error('không được gọi'); } });
  const rb2 = RB.createReplayBuffer({ source: closed, MediaRecorder: MRs(), Blob }); const f = await rb2.start(); assert.equal(f.ok, false); assert.equal(f.why, 'notv'); assert.equal(f.text, CAP.failText('notv'));
  console.log('21R.2 nối dây: dùng nguồn capture thật, Replay + Ghi hình chung một luồng, mất luồng báo lost, chưa mở LED báo đúng câu: đạt');

  // 6) chuỗi check có đủ test mới
  const chk = pkg.scripts.check.split(' && '), ui = pkg.scripts['check:ui'].split(' && ');
  for (const t of ['replaybuf-test', 'replaybuf-src-test']) { assert.ok(chk.includes('node scripts/' + t + '.js'), 'npm run check có ' + t); assert.ok(fs.existsSync(path.join(__dirname, t + '.js'))); }
  assert.ok(ui.includes('node scripts/replaybuf-ui-test.js') && fs.existsSync(path.join(__dirname, 'replaybuf-ui-test.js')), 'npm run check:ui có replaybuf-ui-test');
  assert.ok(chk.indexOf('node scripts/replaybuf-test.js') > chk.indexOf('node scripts/rec-doc-test.js'), 'chuỗi Replay nằm sau chuỗi Ghi hình');
  assert.equal(new Set(chk).size, chk.length); assert.equal(new Set(ui).size, ui.length);
  console.log('replaybuf-src-test: ĐẠT');
})().catch(e => { console.error(e); process.exit(1); });
