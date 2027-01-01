'use strict';
// GĐ21G.2 — renderer/recorder.js (logic thuần; MediaRecorder + nguồn capture giả, bộ ghi file của main là THẬT trên đĩa).
const assert = require('assert'), fs = require('fs'), os = require('os'), path = require('path');
const R = require('../renderer/recorder'), M = require('../main/recorder');

const sleep = ms => new Promise(r => setTimeout(r, ms));
const buf = (n, seed) => { const b = Buffer.alloc(n); for (let i = 0; i < n; i++) b[i] = (i * 11 + (seed || 0)) & 255; return b; };
const blobOf = (b, delay) => ({ size: b.length, arrayBuffer: async () => { if (delay) await sleep(delay); return b.buffer.slice(b.byteOffset, b.byteOffset + b.length); } });

/** MediaRecorder giả: test gọi emit(buf) để "ra một mảnh"; stop() ra mảnh cuối rồi bắn 'stop' (đúng thứ tự của bản thật). */
function makeMR(opt) {
  opt = opt || {};
  const made = [];
  class FakeMR {
    constructor(stream, o) { if (opt.ctorThrow) throw new Error('ctor'); this.stream = stream; this.opts = o; this.state = 'inactive'; this.starts = []; this.stops = 0; made.push(this); }
    start(ms) { if (opt.startThrow) throw new Error('start'); this.state = 'recording'; this.starts.push(ms); }
    stop() { this.stops++; if (this.state === 'inactive') return; this.state = 'inactive'; const tail = this.tail; setTimeout(() => { if (tail && this.ondataavailable) this.ondataavailable({ data: tail }); if (!opt.silentStop && this.onstop) this.onstop(); }, 1); }
    emit(b, delay) { this.ondataavailable({ data: blobOf(b, delay) }); }
    static isTypeSupported(m) { return opt.supported ? opt.supported(m) : true; }
  }
  FakeMR.made = made;
  return FakeMR;
}
/** Nguồn capture giả (cùng giao diện acquire/release) — đếm nhả, giả lập mất luồng. */
function makeSource(opt) {
  opt = opt || {};
  const s = { acquires: 0, releases: 0, owners: new Set(), onLost: null,
    stream: { getAudioTracks: () => (opt.noAudio ? [] : [{}]), getVideoTracks: () => [{}], getTracks: () => [{}] },
    async acquire(owner, o) { s.acquires++; if (opt.fail) return { ok: false, why: opt.fail }; s.owners.add(owner); s.onLost = o && o.onLost; return { ok: true, stream: s.stream, info: { width: 1920, height: 1080, fps: 30, audio: !opt.noAudio } }; },
    release(owner) { s.releases++; return s.owners.delete(owner); },
    lose(why) { s.owners.clear(); if (s.onLost) s.onLost(why || 'ended'); } };
  return s;
}
function mkSink(dir, hook) {
  return M.createRecorderSink({ dir: () => dir, mkdir: d => fs.promises.mkdir(d, { recursive: true }), createWriteStream: f => fs.createWriteStream(f, { flags: 'wx' }), unlink: f => fs.promises.unlink(f), join: path.join, idleMs: 60000 });
}
function mk(over, dir) {
  const sink = mkSink(dir), log = { calls: [], stops: [] }, source = (over && over.source) || makeSource(), MR = (over && over.MR) || makeMR();
  const call = async (m, a) => {
    log.calls.push(m);
    if (over && over.call) { const r = await over.call(m, a, sink); if (r !== undefined) return r; }
    if (m === 'recStart') return sink.start(a[0]); if (m === 'recChunk') return sink.chunk(a[0], a[1]); if (m === 'recStop') return sink.stop(a[0]); return null;
  };
  const rec = R.createRecorder({ source, call, MediaRecorder: MR, onStop: i => log.stops.push(i), stopWaitMs: over && over.stopWaitMs });
  return { rec, source, MR, sink, log };
}

(async () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'ytp-recsrc-')), dir = path.join(tmp, 'v');
  const files = () => (fs.existsSync(dir) ? fs.readdirSync(dir) : []);
  const cleanDir = () => { fs.rmSync(dir, { recursive: true, force: true }); };

  // pickMime / normBps / failText
  { const sup = list => m => list.includes(m);
    assert.deepEqual(R.pickMime(() => true), { mime: 'video/mp4;codecs=avc1.640028,mp4a.40.2', ext: 'mp4' }, 'có H.264 thì MP4');
    assert.deepEqual(R.pickMime(sup(['video/mp4;codecs=avc1'])), { mime: 'video/mp4;codecs=avc1', ext: 'mp4' });
    assert.deepEqual(R.pickMime(sup(['video/webm;codecs=vp9,opus', 'video/webm'])), { mime: 'video/webm;codecs=vp9,opus', ext: 'webm' }, 'không có MP4 thì WebM');
    assert.deepEqual(R.pickMime(sup(['video/webm'])), { mime: 'video/webm', ext: 'webm' });
    assert.equal(R.pickMime(() => false), null); assert.equal(R.pickMime(null), null); assert.equal(R.pickMime(() => { throw new Error('x'); }), null); assert.equal(R.pickMime(() => 'yes'), null, 'chỉ nhận đúng true');
    assert.equal(R.normBps(undefined), 8000000); assert.equal(R.normBps('abc'), 8000000); assert.equal(R.normBps(-1), 8000000); assert.equal(R.normBps(100), 500000); assert.equal(R.normBps(1e12), 50000000); assert.equal(R.normBps(4500000), 4500000); assert.equal(R.normBps('6000000'), 6000000);
    for (const w of ['running', 'busy', 'dir', 'ext', 'mime', 'open', 'write', 'lost', 'recorder', 'lạ', undefined]) assert.ok(R.failText(w).length > 10, String(w));
  }
  console.log('21G.2 chọn định dạng (MP4 rồi WebM) / bitrate / chữ báo: đạt');

  // đường chính: ghi nhiều mảnh (gửi lệch nhịp) rồi dừng — file khớp từng byte, luồng được nhả
  { const t = mk(null, dir), parts = Array.from({ length: 8 }, (_, i) => buf(500 + i * 100, i));
    const s = await t.rec.start({ bps: 6000000 }); assert.equal(s.ok, true); assert.equal(s.ext, 'mp4'); assert.equal(s.audio, true); assert.ok(s.file.startsWith(dir));
    const mr = t.MR.made[0]; assert.deepEqual(mr.starts, [1000], 'cắt mảnh 1 giây'); assert.equal(mr.opts.videoBitsPerSecond, 6000000); assert.equal(mr.opts.audioBitsPerSecond, 128000); assert.equal(mr.opts.mimeType, 'video/mp4;codecs=avc1.640028,mp4a.40.2'); assert.strictEqual(mr.stream, t.source.stream);
    assert.deepEqual(Array.from(t.source.owners), ['record']); assert.equal(t.rec.state().running, true);
    parts.forEach((p, i) => mr.emit(p, [20, 1, 9, 0, 14, 2, 6, 0][i]));          // mảnh to/nhỏ tới dồn dập, arrayBuffer() xong lệch nhau
    mr.emit(Buffer.alloc(0));                                                    // mảnh rỗng bỏ qua
    const total = parts.reduce((a, p) => a + p.length, 0); for (let i = 0; i < 500 && t.rec.state().bytes < total; i++) await sleep(10); const st = t.rec.state(); assert.equal(st.running, true); assert.equal(st.bytes, parts.reduce((a, p) => a + p.length, 0), 'bytes cập nhật khi ghi');
    mr.tail = blobOf(buf(77, 99)); const d = await t.rec.stop();
    assert.equal(d.ok, true); assert.equal(d.why, 'user'); assert.equal(d.removed, false); assert.equal(d.file, s.file);
    const all = Buffer.concat([...parts, buf(77, 99)]); assert.equal(d.bytes, all.length); assert.ok(fs.readFileSync(s.file).equals(all), 'file khớp từng byte, đúng thứ tự, gồm cả mảnh cuối');
    assert.equal(t.source.releases, 1); assert.equal(t.source.owners.size, 0); assert.equal(t.rec.state().running, false); assert.equal(t.log.stops.length, 1); assert.equal(t.log.stops[0].why, 'user');
    assert.deepEqual(t.log.calls.filter(c => c !== 'recChunk'), ['recStart', 'recStop'], 'main chỉ được hỏi đúng hai lệnh ngoài các mảnh');
    assert.deepEqual(await t.rec.stop(), { ok: false, why: 'idle' }, 'dừng lần hai'); assert.equal(t.log.stops.length, 1, 'onStop đúng một lần');
    cleanDir();
  }
  console.log('21G.2 ghi nhiều mảnh rồi dừng, file khớp từng byte, nhả luồng: đạt');

  // không có tiếng loopback: vẫn ghi, không xin audioBitsPerSecond; không có bps thì mặc định 8 Mbps
  { const t = mk({ source: makeSource({ noAudio: true }) }, dir); const s = await t.rec.start(); assert.equal(s.ok, true); assert.equal(s.audio, false);
    const o = t.MR.made[0].opts; assert.equal(o.videoBitsPerSecond, 8000000); assert.ok(!('audioBitsPerSecond' in o)); await t.rec.stop(); cleanDir(); }
  // máy không có MP4: dùng WebM, file mang đuôi .webm
  { const t = mk({ MR: makeMR({ supported: m => m.startsWith('video/webm') }) }, dir); const s = await t.rec.start(); assert.equal(s.ok, true); assert.equal(s.ext, 'webm'); assert.ok(s.file.endsWith('.webm')); t.MR.made[0].emit(buf(10)); await sleep(20); assert.equal((await t.rec.stop()).bytes, 10); cleanDir(); }
  console.log('21G.2 không có tiếng / không có MP4 (dùng WebM): đạt');

  // bấm Bắt đầu hai lần / dồn
  { const t = mk(null, dir); const [a, b, c] = await Promise.all([t.rec.start(), t.rec.start(), t.rec.start()]);
    assert.equal([a, b, c].filter(x => x.ok).length, 1); assert.deepEqual([a, b, c].filter(x => !x.ok).map(x => x.why), ['busy', 'busy']); assert.equal(t.MR.made.length, 1); assert.equal(t.source.acquires, 1); assert.equal(files().length, 1);
    const again = await t.rec.start(); assert.equal(again.why, 'running'); assert.ok(again.text.length > 5);
    t.MR.made[0].emit(buf(5)); await sleep(20); await t.rec.stop();
    const s2 = await t.rec.start(); assert.equal(s2.ok, true, 'dừng xong thì ghi lại được'); await t.rec.stop(); cleanDir(); }
  console.log('21G.2 bấm bắt đầu dồn: chỉ một bản ghi: đạt');

  // thất bại lúc bắt đầu: không rò luồng, không để file rỗng, báo đúng lý do
  { let t = mk({ source: makeSource({ fail: 'notv' }) }, dir); let r = await t.rec.start(); assert.equal(r.ok, false); assert.equal(r.why, 'notv'); assert.ok(/LED/.test(r.text)); assert.equal(t.MR.made.length, 0); assert.ok(!t.log.calls.includes('recStart'), 'không có hình thì không mở file'); assert.equal(files().length, 0);
    t = mk({ MR: makeMR({ supported: () => false }) }, dir); r = await t.rec.start(); assert.equal(r.why, 'mime'); assert.equal(t.source.acquires, 0, 'không có định dạng thì khỏi xin luồng');
    t = mk({ MR: null }, dir); r = await R.createRecorder({ source: t.source, call: async () => null }).start(); assert.equal(r.why, 'mime');
    t = mk({ MR: makeMR({ ctorThrow: true }) }, dir); r = await t.rec.start(); assert.equal(r.why, 'recorder'); assert.equal(t.source.releases, 1); assert.equal(t.source.owners.size, 0); assert.ok(!t.log.calls.includes('recStart'));
    t = mk({ call: async (m) => (m === 'recStart' ? { ok: false, why: 'dir' } : undefined) }, dir); r = await t.rec.start(); assert.equal(r.why, 'dir'); assert.equal(t.source.releases, 1); assert.equal(t.source.owners.size, 0);
    t = mk({ call: async (m) => (m === 'recStart' ? null : undefined) }, dir); r = await t.rec.start(); assert.equal(r.why, 'open'); assert.equal(t.source.owners.size, 0);
    t = mk({ MR: makeMR({ startThrow: true }) }, dir); r = await t.rec.start(); assert.equal(r.why, 'recorder'); assert.equal(t.source.owners.size, 0); assert.ok(t.log.calls.includes('recStop'), 'đóng file vừa mở'); assert.equal(files().length, 0, 'không để lại file rỗng'); assert.equal(t.sink.state().active, false);
    assert.equal((await t.rec.start()).ok === false, true); t.MR = null;
    const t2 = mk(null, dir); assert.equal((await t2.rec.start()).ok, true, 'sau lỗi vẫn bắt đầu lại được'); await t2.rec.stop(); cleanDir(); }
  console.log('21G.2 thất bại lúc bắt đầu: nhả luồng, không file rỗng, báo đúng lý do: đạt');

  // gửi mảnh lên main hỏng (đầy ổ đĩa): dừng bản ghi, báo write, phần đã ghi còn, không gửi tiếp
  { let n = 0; const t = mk({ call: async (m, a, sink) => { if (m === 'recChunk' && ++n === 3) return { ok: false, why: 'write' }; return undefined; } }, dir);
    const s = await t.rec.start(), mr = t.MR.made[0], p1 = buf(30, 1), p2 = buf(30, 2); mr.emit(p1); mr.emit(p2); mr.emit(buf(30, 3)); mr.emit(buf(30, 4)); mr.emit(buf(30, 5));
    await sleep(80); assert.equal(t.log.stops.length, 1); assert.equal(t.log.stops[0].why, 'write'); assert.equal(t.rec.state().running, false); assert.equal(mr.stops >= 1, true, 'MediaRecorder đã bị dừng');
    assert.equal(t.log.calls.filter(c => c === 'recChunk').length, 3, 'sau mảnh hỏng không gửi thêm mảnh nào'); assert.equal(t.source.owners.size, 0); assert.equal(t.source.releases, 1);
    assert.ok(fs.readFileSync(s.file).equals(Buffer.concat([p1, p2])), 'phần đã ghi còn nguyên'); assert.equal(t.sink.state().active, false);
    assert.deepEqual(await t.rec.stop(), { ok: false, why: 'idle' }); cleanDir(); }
  // mảnh cuối hỏng đúng lúc bấm dừng: không báo "xong" giả
  { let n = 0; const t = mk({ call: async (m) => { if (m === 'recChunk' && ++n === 2) return { ok: false, why: 'write' }; return undefined; } }, dir);
    await t.rec.start(); const mr = t.MR.made[0]; mr.emit(buf(20, 1)); await sleep(20); mr.tail = blobOf(buf(20, 2)); const d = await t.rec.stop(); assert.equal(d.why, 'write', 'bấm dừng nhưng mảnh cuối hỏng thì báo write'); assert.equal(t.log.stops.length, 1); cleanDir(); }
  console.log('21G.2 gửi mảnh hỏng: dừng, báo write, không gửi tiếp, giữ phần đã ghi: đạt');

  // mất luồng giữa chừng (đóng màn LED): file được chốt đàng hoàng, onStop báo lost
  { const t = mk(null, dir), s = await t.rec.start(), mr = t.MR.made[0], p = buf(64, 7); mr.emit(p); await sleep(15);
    mr.tail = blobOf(buf(16, 8)); t.source.lose('ended'); await sleep(40);
    assert.equal(t.log.stops.length, 1); assert.equal(t.log.stops[0].why, 'lost'); assert.equal(t.log.stops[0].bytes, 80); assert.equal(t.rec.state().running, false); assert.equal(t.sink.state().active, false);
    assert.ok(fs.readFileSync(s.file).equals(Buffer.concat([p, buf(16, 8)])), 'phần đã ghi gồm cả mảnh cuối'); assert.equal(t.log.stops[0].file, s.file);
    assert.ok(R.failText('lost').includes('LED')); cleanDir(); }
  // MediaRecorder báo lỗi
  { const t = mk(null, dir); const s = await t.rec.start(), mr = t.MR.made[0]; mr.emit(buf(10)); await sleep(15); mr.onerror({}); await sleep(30);
    assert.equal(t.log.stops[0].why, 'recorder'); assert.equal(t.rec.state().running, false); assert.equal(fs.statSync(s.file).size, 10); cleanDir(); }
  // MediaRecorder không bao giờ bắn 'stop': không treo mãi
  { const t = mk({ MR: makeMR({ silentStop: true }), stopWaitMs: 60 }, dir); const s = await t.rec.start(); t.MR.made[0].emit(buf(10)); await sleep(15);
    const t0 = Date.now(); const d = await t.rec.stop(); assert.ok(Date.now() - t0 < 1000, 'không treo'); assert.equal(d.ok, true); assert.equal(d.bytes, 10); cleanDir(); }
  console.log('21G.2 mất luồng / MediaRecorder lỗi / không bắn stop: chốt file, không treo: đạt');

  // dừng khi còn mảnh đang chuyển (arrayBuffer chậm): chờ gửi hết rồi mới đóng file
  { const t = mk(null, dir), s = await t.rec.start(), mr = t.MR.made[0], ps = [buf(100, 1), buf(200, 2), buf(300, 3)];
    ps.forEach((p, i) => mr.emit(p, 40 - i * 15)); mr.tail = blobOf(buf(50, 4), 30);
    const d = await t.rec.stop(); const all = Buffer.concat([...ps, buf(50, 4)]); assert.equal(d.bytes, all.length); assert.ok(fs.readFileSync(s.file).equals(all)); cleanDir(); }
  // bấm dừng hai lần cùng lúc: chỉ một kết quả thật, onStop một lần
  { const t = mk(null, dir); await t.rec.start(); t.MR.made[0].emit(buf(10)); await sleep(15);
    const [a, b] = await Promise.all([t.rec.stop(), t.rec.stop()]); assert.equal(a.ok, true); assert.equal(b.ok === false || b.ok === true, true); assert.equal(t.log.stops.length, 1); assert.equal(t.source.releases, 1); cleanDir(); }
  console.log('21G.2 dừng khi còn mảnh chờ / dừng hai lần cùng lúc: đạt');

  // nhiều vòng ghi liên tiếp không rò: mỗi vòng một file, một lần nhả, không kẹt
  { const t = mk(null, dir); for (let i = 0; i < 5; i++) { const s = await t.rec.start(); assert.equal(s.ok, true, 'vòng ' + i); t.MR.made[i].emit(buf(10 + i, i)); await sleep(15); assert.equal((await t.rec.stop()).bytes, 10 + i); }
    assert.equal(files().length, 5); assert.equal(t.source.acquires, 5); assert.equal(t.source.releases, 5); assert.equal(t.log.stops.length, 5); assert.equal(t.source.owners.size, 0); cleanDir(); }
  console.log('21G.2 năm vòng ghi liên tiếp không rò, mỗi vòng một file: đạt');

  // ngoài trình duyệt (không phải module): gắn getRecorder / createRecorder vào window; dashboard.html nạp sau capture.js
  { const html = fs.readFileSync(path.join(__dirname, '..', 'renderer', 'dashboard.html'), 'utf8'), a = html.indexOf('src="capture.js"'), b = html.indexOf('src="recorder.js"');
    assert.ok(a > 0 && b > a, 'recorder.js nạp sau capture.js'); assert.equal(html.split('src="recorder.js"').length, 2, 'chỉ nạp một lần');
    const src = fs.readFileSync(path.join(__dirname, '..', 'renderer', 'recorder.js'), 'utf8'); assert.ok(/root\.getRecorder = /.test(src)); assert.ok(!/localStorage|innerHTML|document\./.test(src), 'không đụng DOM/giao diện (21G.4 mới làm)'); }
  console.log('21G.2 nạp ở dashboard.html, chưa đụng giao diện: đạt');

  fs.rmSync(tmp, { recursive: true, force: true });
  console.log('recorder-src-test: ĐẠT');
})().catch(e => { console.error(e); process.exit(1); });
