'use strict';
// GĐ21P.3 — main/livesink.js (bộ phát: ffmpeg, stdin, Dừng, nối lại) với tiến trình GIẢ + đồng hồ giả. Nối dây ở main.js.
const assert = require('assert'), fs = require('fs'), path = require('path'), { EventEmitter } = require('events');
const S = require('../main/livesink');
const read = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
const KEY = 'abcd-1234-efgh-5678-zzzz';
const tick = () => new Promise(r => setImmediate(r));

class FakeProc extends EventEmitter {
  constructor(o) {
    super(); o = o || {}; this.pid = 100 + Math.floor(Math.random() * 1000); this.got = []; this.pending = []; this.hold = false; this.ended = false; this.killed = false; this.closeOnEnd = o.closeOnEnd !== false; this.closed = false;
    this.stderr = new EventEmitter();
    const self = this;
    this.stdin = { on() {}, write(buf, cb) { self.got.push(Buffer.from(buf)); if (self.hold) self.pending.push(cb); else cb && cb(); return !self.hold; }, end() { self.ended = true; if (self.closeOnEnd) setImmediate(() => self.exit(0)); } };
  }
  flush() { const p = this.pending.splice(0); for (const cb of p) cb && cb(); }
  exit(code) { if (this.closed) return; this.closed = true; this.emit('close', code); }
  err(text) { this.stderr.emit('data', Buffer.from(text)); }
}
function mk(over) {
  const T = { t: 1000, id: 0, list: [] };
  const fakeT = { now: () => T.t, setTimeout: (f, ms) => { const h = ++T.id; T.list.push({ h, at: T.t + ms, f }); return h; }, clearTimeout: h => { T.list = T.list.filter(x => x.h !== h); } };
  const advance = ms => { const end = T.t + ms; for (;;) { T.list.sort((a, b) => a.at - b.at); const n = T.list[0]; if (!n || n.at > end) break; T.list.shift(); T.t = Math.max(T.t, n.at); n.f(); } T.t = end; };
  const st = { procs: [], ends: [], logs: [], prep: { ok: true, file: 'C:\\ff\\ffmpeg.exe', args: ['-i', 'pipe:0', '-f', 'flv', 'rtmp://a.rtmp.youtube.com/live2/' + KEY], shown: '-i pipe:0 -f flv rtmp://a.rtmp.youtube.com/live2/***' }, spawnErr: false, procOpts: {}, prepCalls: [] };
  const env = Object.assign({
    prepare: async o => { st.prepCalls.push(o); return st.prep; },
    spawn: (file, args) => { if (st.spawnErr) throw new Error('EACCES ' + KEY); const p = new FakeProc(st.procOpts); p.file = file; p.args = args; st.procs.push(p); return p; },
    kill: p => { p.killed = true; setImmediate(() => p.exit(1)); },
    redact: t => String(t).split(KEY).join('***'), log: t => st.logs.push(t), onEnd: i => st.ends.push(i),
    now: fakeT.now, setTimeout: fakeT.setTimeout, clearTimeout: fakeT.clearTimeout, idleMs: 15000, stopWaitMs: 4000, backoffMs: [2000, 4000, 8000, 15000, 30000]
  }, over || {});
  return { st, T, advance, live: S.createLiveSink(env) };
}
const PROG = n => 'frame=  ' + n + ' fps= 30 q=28.0 size=  1024kB time=00:00:04.00 bitrate=2097.2kbits/s speed=1.01x    \r';
const noKey = o => assert.ok(!JSON.stringify(o).includes(KEY), 'không lộ khoá: ' + JSON.stringify(o).slice(0, 200));

(async () => {
  // ---- bắt đầu ----
  { const { st, live } = mk();
    st.prep = { ok: false, why: 'nokey' }; assert.deepEqual(await live.start({}), { ok: false, why: 'nokey' }); for (const w of ['none', 'usermissing', 'run', 'noh264', 'noaac']) { st.prep = { ok: false, why: w }; assert.equal((await live.start({})).why, w); }
    assert.equal(live.state().active, false); assert.equal(st.procs.length, 0, 'chưa đủ điều kiện thì KHÔNG chạy ffmpeg');
    st.prep = { ok: true, file: 'C:\\ff\\ffmpeg.exe', args: ['-i', 'pipe:0', 'rtmp://x/live2/' + KEY], shown: 'x' }; st.spawnErr = true; const e = await live.start({}); assert.deepEqual(e, { ok: false, why: 'spawn' }); noKey(e); assert.equal(live.state().active, false); st.spawnErr = false;
    const a = await live.start({ audio: 'silent' }); assert.ok(a.ok && a.id && a.gen === 1 && a.audio === 'silent'); assert.deepEqual(st.prepCalls[st.prepCalls.length - 1], { audio: 'silent' }); assert.equal(st.procs.length, 1); assert.equal(st.procs[0].file, 'C:\\ff\\ffmpeg.exe');
    assert.equal((await live.start({})).why, 'running', 'chỉ MỘT buổi phát một lúc'); assert.equal(st.procs.length, 1);
    assert.equal((await mk().live.start({ audio: 'lạ' })).audio, 'input'); }
  console.log('21P.3 bắt đầu: thiếu khoá/ffmpeg/H.264 thì không chạy, spawn lỗi thì báo, chỉ một buổi một lúc: đạt');

  // ---- đẩy mảnh vào stdin, trạng thái, che khoá ----
  { const { st, live, T } = mk(); const a = await live.start({}); const p = st.procs[0];
    let s = live.state(); assert.equal(s.status, 'connecting'); assert.equal(s.active, true); assert.equal(s.gen, 1); noKey(s); assert.ok(!('args' in s) && !('id' in s), 'state không có dòng lệnh / id');
    const r1 = await live.chunk(a.id, 1, Buffer.from('AAAA')), r2 = await live.chunk(a.id, 1, new Uint8Array([66, 66]).buffer), r3 = await live.chunk(a.id, 1, new Uint8Array([67]));
    assert.deepEqual([r1.ok, r2.ok, r3.ok, r3.bytes], [true, true, true, 7]); assert.equal(Buffer.concat(p.got).toString(), 'AAAABBC', 'mảnh vào stdin đúng thứ tự, đủ byte');
    for (const bad of [null, 'chuỗi', 5, {}]) assert.deepEqual(await live.chunk(a.id, 1, bad), { ok: false, why: 'data' });
    assert.equal((await live.chunk(a.id, 1, Buffer.alloc(64 * 1024 * 1024 + 1))).why, 'toobig');
    assert.equal((await live.chunk('sai-id', 1, Buffer.from('x'))).why, 'noid'); assert.equal((await live.chunk(a.id, 1, Buffer.alloc(0))).ok, true);
    // chưa có khung hình thì chưa "lên sóng"; có khung hình đầu thì live
    p.err('Input #0, matroska,webm, from \'pipe:0\':\n'); assert.equal(live.state().status, 'connecting');
    p.err(PROG(0)); assert.equal(live.state().status, 'connecting', 'frame=0 chưa tính');
    p.err(PROG(30)); s = live.state(); assert.equal(s.status, 'live'); assert.equal(s.everLive, true); assert.equal(s.stats.frame, 30); assert.equal(s.stats.kbps, 2097.2); assert.equal(s.load, 'ok');
    T.t += 5000; assert.equal(live.state().liveMs, 5000); assert.equal(live.state().ms, 5000);
    // tiến độ nửa dòng (cắt giữa chừng) vẫn ghép đúng
    p.err('frame=  60 fps= 30 q=28.0 size=  2048kB time=00:00:0'); p.err('8.00 bitrate=2000.0kbits/s speed=0.7x    \r'); s = live.state(); assert.equal(s.stats.frame, 60); assert.equal(s.stats.speed, 0.7); assert.equal(s.load, 'bad', 'speed < 0,8 = không theo kịp');
    // khoá luồng xuất hiện trong thông báo ffmpeg thì bị che ở MỌI chỗ
    p.err('[rtmp @ 0x1] Server returned 403 for rtmp://a.rtmp.youtube.com/live2/' + KEY + '\n');
    s = live.state(); noKey(s); noKey(live.log()); noKey(st.logs); assert.equal(s.lastError.code, 'refused'); assert.ok(live.log().some(l => l.includes('live2/***')), 'dòng log có ***');
    // state luôn trả bản sao: sửa bên ngoài không ảnh hưởng
    s.stats.frame = -1; assert.equal(live.state().stats.frame, 60); }
  console.log('21P.3 đẩy mảnh vào stdin đúng thứ tự, trạng thái connecting → live, đọc tiến độ (cả dòng bị cắt), khoá bị che ở state/log: đạt');

  // ---- áp lực ghi: dồn quá 16 MB thì dừng, báo rõ ----
  { const { st, live } = mk(); const a = await live.start({}); const p = st.procs[0]; p.hold = true; const big = Buffer.alloc(4 * 1024 * 1024);
    for (let i = 0; i < 4; i++) assert.equal((await live.chunk(a.id, 1, big)).ok, true);
    assert.equal(live.state().backlog, 16 * 1024 * 1024); p.flush(); assert.equal(live.state().backlog, 0, 'ghi xong thì backlog về 0');
    p.hold = true; for (let i = 0; i < 4; i++) await live.chunk(a.id, 1, big); const r = await live.chunk(a.id, 1, Buffer.alloc(1024)); assert.equal(r.ok, false); assert.equal(r.why, 'ended'); assert.equal(r.end.why, 'overflow'); assert.ok(r.end.msg.includes('không mã hoá kịp'));
    await tick(); await tick(); assert.equal(p.ended, true, 'đóng stdin cho ffmpeg'); assert.equal(st.ends.length, 1); assert.equal(st.ends[0].why, 'overflow'); assert.equal(live.state().active, false); }
  console.log('21P.3 áp lực ghi: backlog tính đúng, dồn quá 16 MB thì dừng với lý do "overflow": đạt');

  // ---- chưa từng lên sóng mà hỏng: DỪNG NGAY, không thử lại ----
  for (const [text, code] of [['[rtmp @ 1] Server returned 403 Forbidden\n', 'refused'], ['Failed to resolve hostname a.rtmp.youtube.com\n', 'net'], ["Unknown encoder 'libx264'\n", 'noh264'], ['pipe:0: Invalid data found when processing input\n', 'badin']]) {
    const { st, live } = mk(); const a = await live.start({}); st.procs[0].err(text); st.procs[0].exit(1); await tick();
    assert.equal(st.procs.length, 1, 'không chạy lại ffmpeg: ' + code); assert.equal(st.ends.length, 1); assert.equal(st.ends[0].why, code); assert.equal(st.ends[0].everLive, false); assert.ok(st.ends[0].msg.length > 10);
    const r = await live.chunk(a.id, 1, Buffer.from('x')); assert.deepEqual([r.ok, r.why, r.end.why], [false, 'ended', code]); assert.equal(live.state().lastEnd.why, code); assert.equal(live.state().active, false); }
  { const { st, live } = mk(); await live.start({}); st.procs[0].exit(3); await tick(); assert.equal(st.ends[0].why, 'exit'); assert.ok(st.ends[0].msg.includes('mã 3'), 'thoát không rõ lý do vẫn báo mã'); }
  { const { st, live } = mk(); await live.start({}); st.procs[0].emit('error', new Error('spawn ffmpeg ENOENT ' + KEY)); await tick(); assert.equal(st.ends[0].why, 'spawn'); noKey(st.ends); noKey(live.log()); }
  console.log('21P.3 chưa từng lên sóng mà hỏng (khoá sai / không mạng / thiếu H.264 / dữ liệu hỏng / thoát lạ): dừng ngay, không thử lại, báo đúng lý do: đạt');

  // ---- đã lên sóng rồi mới rớt: nối lại có giới hạn ----
  { const { st, live, T, advance } = mk(); const a = await live.start({}); const p0 = st.procs[0]; p0.err(PROG(30)); assert.equal(live.state().status, 'live');
    p0.err('av_interleaved_write_frame(): Broken pipe\n'); p0.exit(1); await tick();
    let s = live.state(); assert.equal(s.status, 'retrying'); assert.equal(s.active, true); assert.equal(s.retries, 1); assert.equal(s.retryInMs, 2000); assert.equal(st.ends.length, 0, 'chưa kết thúc'); assert.equal(s.lastError.code, 'drop');
    let r = await live.chunk(a.id, 1, Buffer.from('x')); assert.deepEqual(r, { ok: true, wait: true, gen: 1 }, 'đang chờ nối lại: mảnh bị bỏ'); assert.equal(st.procs.length, 1);
    advance(1999); assert.equal(st.procs.length, 1); advance(1); assert.equal(st.procs.length, 2, 'đúng 2 giây sau chạy lại ffmpeg'); s = live.state(); assert.equal(s.gen, 2); assert.equal(s.status, 'connecting'); assert.equal(s.lastError, null);
    const p1 = st.procs[1]; assert.deepEqual(p1.args, st.prep.args, 'cùng dòng lệnh');
    r = await live.chunk(a.id, 1, Buffer.from('cu')); assert.deepEqual(r, { ok: true, stale: true, gen: 2 }, 'mảnh đời cũ bị bỏ, báo gen mới để bảng điều khiển tạo MediaRecorder mới'); assert.equal(p1.got.length, 0);
    r = await live.chunk(a.id, 2, Buffer.from('moi')); assert.equal(r.ok, true); assert.equal(Buffer.concat(p1.got).toString(), 'moi');
    // nối lại được và chạy ≥ 30 giây thì đếm lại lượt
    p1.err(PROG(30)); assert.equal(live.state().status, 'live'); T.t += 31000; p1.err(PROG(900)); assert.equal(live.state().retries, 0, 'ổn ≥ 30 giây: đếm lại'); }
  { // rớt liên tục: 5 lần chờ 2·4·8·15·30 rồi bỏ cuộc
    const { st, live, advance } = mk(); await live.start({}); st.procs[0].err(PROG(30));
    const waits = [2000, 4000, 8000, 15000, 30000];
    for (let i = 0; i < 5; i++) { const p = st.procs[i]; p.err('Connection reset by peer\n'); p.exit(1); await tick(); const s = live.state(); assert.equal(s.status, 'retrying', 'lần ' + (i + 1)); assert.equal(s.retryInMs, waits[i]); assert.equal(s.retries, i + 1); advance(waits[i]); assert.equal(st.procs.length, i + 2); }
    const last = st.procs[5]; last.err('Connection reset by peer\n'); last.exit(1); await tick();
    assert.equal(st.ends.length, 1); assert.equal(st.ends[0].why, 'drop'); assert.ok(st.ends[0].msg.includes('5 lần'), st.ends[0].msg); assert.equal(st.procs.length, 6, 'không chạy thêm'); assert.equal(live.state().active, false); }
  { // sau khi đã lên sóng, lỗi cấu hình (H.264 / dữ liệu hỏng) thì không thử lại
    const { st, live } = mk(); await live.start({}); st.procs[0].err(PROG(30)); st.procs[0].err('pipe:0: Invalid data found when processing input\n'); st.procs[0].exit(1); await tick(); assert.equal(st.ends[0].why, 'badin'); assert.equal(st.procs.length, 1); }
  { // nối lại mà ffmpeg mới cũng chết ngay (chưa lên sóng lại) vẫn trừ lượt
    const { st, live, advance } = mk(); await live.start({}); st.procs[0].err(PROG(30)); st.procs[0].exit(1); await tick(); advance(2000); st.procs[1].exit(1); await tick(); assert.equal(live.state().retries, 2); assert.equal(live.state().status, 'retrying'); advance(4000); assert.equal(st.procs.length, 3); }
  console.log('21P.3 nối lại sau khi đã lên sóng: chờ 2·4·8·15·30 giây, mảnh cũ bị bỏ (gen mới), ổn 30 giây thì đếm lại, hết lượt thì báo "drop", lỗi cấu hình không thử lại: đạt');

  // ---- Dừng ----
  { const { st, live } = mk(); const a = await live.start({}); const p = st.procs[0]; p.err(PROG(30)); await live.chunk(a.id, 1, Buffer.from('xyz'));
    const r = await live.stop(a.id); assert.deepEqual([r.ok, r.why], [true, 'user']); assert.equal(p.ended, true, 'đóng stdin để ffmpeg kết thúc sạch'); assert.equal(p.killed, false, 'không dừng cứng khi ffmpeg tự thoát kịp');
    assert.equal(st.ends.length, 1); assert.equal(st.ends[0].why, 'user'); assert.equal(st.ends[0].msg, ''); assert.equal(live.state().active, false); assert.equal(live.state().lastEnd.why, 'user');
    assert.equal((await live.stop(a.id)).why, 'ended'); assert.equal((await live.stop('x')).why, 'noid'); assert.equal(st.ends.length, 1, 'onEnd đúng một lần'); }
  { const { st, live } = mk(); const a = await live.start({}); assert.equal((await live.stop(a.id, 'lost')).why, 'lost'); assert.equal(st.ends[0].why, 'lost'); }
  { const { st, live } = mk(); const a = await live.start({}); assert.equal((await live.stop(a.id, 'refused')).why, 'user', 'lý do lạ về user'); }
  { // ffmpeg không chịu thoát khi đóng stdin: quá hạn thì dừng cứng
    const { st, live, advance } = mk({}); st.procOpts = { closeOnEnd: false }; const a = await live.start({}); const p = st.procs[0]; p.err(PROG(30));
    const pr = live.stop(a.id); await tick(); assert.equal(p.ended, true); assert.equal(p.killed, false); advance(3999); await tick(); assert.equal(p.killed, false); advance(1); await tick(); await tick();
    const r = await pr; assert.equal(r.ok, true); assert.equal(p.killed, true, 'quá 4 giây thì dừng cứng'); assert.equal(st.ends.length, 1); }
  { // dừng giữa lúc chờ nối lại: không để hẹn giờ mồ côi, không chạy ffmpeg mới
    const { st, live, T, advance } = mk(); const a = await live.start({}); st.procs[0].err(PROG(30)); st.procs[0].exit(1); await tick(); assert.equal(live.state().status, 'retrying'); assert.equal(T.list.length, 1);
    const r = await live.stop(a.id); assert.equal(r.ok, true); assert.equal(T.list.length, 0, 'không còn hẹn giờ mồ côi'); advance(60000); assert.equal(st.procs.length, 1, 'không chạy lại ffmpeg sau khi đã dừng'); assert.equal(st.ends[0].why, 'user'); }
  { // dừng rồi bắt đầu lại ngay: đợi ffmpeg cũ đóng xong mới chạy ffmpeg mới (không để hai ffmpeg cùng phát một khoá)
    const { st, live } = mk(); st.procOpts = { closeOnEnd: false }; const a = await live.start({}); const p0 = st.procs[0]; const stopP = live.stop(a.id); await tick();
    st.procOpts = {}; const startP = live.start({}); await tick(); await tick(); assert.equal(st.procs.length, 1, 'ffmpeg cũ chưa đóng thì chưa chạy cái mới'); p0.exit(0); await stopP; const b = await startP; assert.equal(b.ok, true); assert.equal(st.procs.length, 2); assert.notEqual(b.id, a.id); }
  console.log('21P.3 Dừng: đóng stdin cho ffmpeg kết thúc sạch, quá 4 giây thì dừng cứng, huỷ hẹn giờ nối lại, dừng rồi bắt đầu lại không chồng hai ffmpeg, lý do lạ về user: đạt');

  // ---- bảng điều khiển biến mất / thoát app ----
  { const { st, live, T, advance } = mk(); const a = await live.start({}); await live.chunk(a.id, 1, Buffer.from('x')); T.t += 14999; assert.equal(await live.sweep(), 0); T.t += 1; assert.equal(await live.sweep(), 1); assert.equal(st.ends[0].why, 'idle'); assert.ok(st.ends[0].msg.includes('ngừng gửi hình')); assert.equal(await live.sweep(), 0); }
  { const { st, live, T } = mk(); const a = await live.start({}); st.procs[0].err(PROG(30)); st.procs[0].exit(1); await tick(); await live.chunk(a.id, 1, Buffer.from('x')); T.t += 10000; assert.equal(await live.sweep(), 0, 'đang chờ nối lại mà bảng điều khiển vẫn gửi mảnh thì không coi là bỏ rơi'); }
  { const { st, live } = mk(); await live.start({}); assert.equal(await live.closeAll(), 1); assert.equal(st.ends[0].why, 'quit'); assert.equal(await live.closeAll(), 0); }
  console.log('21P.3 bảng điều khiển ngừng gửi 15 giây thì tự dừng (idle), thoát app thì đóng ffmpeg: đạt');

  // ---- redact hỏng thì che hết, không lộ ----
  { const { st, live } = mk({ redact: () => { throw new Error('boom'); } }); const a = await live.start({}); st.procs[0].err('Server returned 403 rtmp://x/live2/' + KEY + '\n'); st.procs[0].exit(1); await tick(); noKey(st.ends); noKey(live.state()); noKey(live.log()); noKey(st.logs); }
  console.log('21P.3 bộ che khoá hỏng thì che hết, không lộ: đạt');

  // ---- nối dây main.js ----
  const mainJs = read('main/main.js'), srv = read('main/server.js'), app = read('web/app.js'), pkg = read('package.json'), html = read('renderer/dashboard.html');
  assert.ok(/require\('\.\/livesink'\)/.test(mainJs) && /livesinkMod\.createLiveSink\(/.test(mainJs));
  for (const m of ['liveStart', 'liveChunk', 'liveStop', 'liveState', 'liveLog']) assert.ok(mainJs.includes('  ' + m + ':'), 'main có lệnh ' + m);
  const ms = mainJs.indexOf('const methods'), me = mainJs.indexOf('\n};', ms);
  assert.ok(!/takeKey|keyEnc|prepare\(|\.args\b|buildArgs/.test(mainJs.slice(ms, me)), '`methods` không có khoá / dòng lệnh');
  assert.ok(/isLive: \(\) => !!\(liveSink && liveSink\.state\(\)\.active\)/.test(mainJs), 'đang phát thì khoá đổi khoá luồng / ffmpeg (liveconf.isLive nối với bộ phát thật)');
  assert.ok(/stdio: \['pipe', 'ignore', 'pipe'\]/.test(mainJs) && /windowsHide: true/.test(mainJs.slice(mainJs.indexOf('livesinkMod.createLiveSink('))), 'ffmpeg: stdin/stderr pipe, stdout bỏ qua, không hiện cửa sổ');
  assert.ok(!/shell:\s*true/.test(mainJs.slice(mainJs.indexOf('livesinkMod.createLiveSink('), mainJs.indexOf('livesinkMod.createLiveSink(') + 1500)), 'không qua shell');
  assert.ok(/redact: t => liveConf\.redact\(t\)/.test(mainJs), 'mọi chuỗi qua liveConf.redact'); assert.ok(/liveSink\.sweep\(\)/.test(mainJs) && /liveSink\.closeAll\(\)/.test(mainJs), 'có quét bỏ rơi + đóng khi thoát');
  assert.ok(!/console\.\w+\([^)]*(liveSink|\.args|takeKey)/.test(mainJs), 'không ghi log khoá / dòng lệnh');
  assert.ok(!/liveStart|liveChunk|liveStop|liveState|livesink/i.test(srv) && !/liveStart|liveChunk|liveStop|liveState|livesink/i.test(app), 'điện thoại không có đường vào');
  assert.ok(!/livesink|liveStart/.test(read('main/project.js')) && !/livesink|liveStart/.test(read('main/projectio.js')), 'file Dự án không đụng bộ phát');
  assert.ok(/node scripts\/livesink-test\.js/.test(pkg) && /node scripts\/livestream-test\.js/.test(pkg), 'đã thêm test vào npm run check'); assert.ok(/node scripts\/livestream-ui-test\.js/.test(JSON.parse(pkg).scripts['check:ui']), 'test giao diện trong check:ui');
  assert.ok(/<script src="livestream\.js"><\/script>/.test(html) || /livestream\.js/.test(html), 'dashboard.html nạp livestream.js');
  console.log('21P.3 nối dây main: 5 lệnh, khoá/dòng lệnh không đi qua methods, ffmpeg không qua shell, isLive nối bộ phát, điện thoại/Dự án không có đường vào: đạt');
})().catch(e => { console.error(e); process.exit(1); });
