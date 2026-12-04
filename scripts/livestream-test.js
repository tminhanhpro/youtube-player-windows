'use strict';
// GĐ21P.3 — renderer/livestream.js (bộ lấy hình để phát trực tiếp) với MediaRecorder GIẢ, nguồn capture giả, cầu `call` giả.
const assert = require('assert'), fs = require('fs'), path = require('path');
const LS = require('../renderer/livestream');
const read = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
const tick = () => new Promise(r => setImmediate(r));
const wait = async (f, n) => { for (let i = 0; i < (n || 50); i++) { if (f()) return true; await tick(); } return false; };

class FakeMR {
  constructor(stream, opts) { this.stream = stream; this.opts = opts; this.state = 'inactive'; this.sliceMs = 0; FakeMR.all.push(this); }
  start(ms) { if (FakeMR.failStart) throw new Error('start'); this.state = 'recording'; this.sliceMs = ms; }
  stop() { if (this.state === 'inactive') return; this.state = 'inactive'; setImmediate(() => this.onstop && this.onstop()); }
  data(n, tag) { this.ondataavailable && this.ondataavailable({ data: { size: n, tag, arrayBuffer: async () => new Uint8Array(n).fill(tag || 1).buffer } }); }
  static isTypeSupported(m) { return FakeMR.supported.includes(m); }
}
function mk(o) {
  o = o || {};
  FakeMR.all = []; FakeMR.supported = o.supported || ['video/webm;codecs=vp9,opus', 'video/webm;codecs=vp8,opus', 'video/webm']; FakeMR.failStart = false;
  const st = { calls: [], ends: [], released: [], acquired: [], lost: null, reply: {}, cfg: { kbps: 4500 } };
  const stream = { getAudioTracks: () => (o.audio === false ? [] : [{}]) };
  const source = { acquire: async (ow, op) => { st.acquired.push(ow); st.lost = op && op.onLost; return o.acquire || { ok: true, stream }; }, release: ow => { st.released.push(ow); } };
  const call = async (m, a) => {
    st.calls.push([m, a]);
    if (m === 'getLive') return st.cfg;
    if (m === 'liveStart') return st.reply.start || { ok: true, id: 'ID1', gen: 1 };
    if (m === 'liveChunk') { if (st.reply.chunkThrow) throw new Error('ipc'); return st.reply.chunk ? st.reply.chunk(a) : { ok: true, gen: a[1] }; }
    if (m === 'liveStop') return st.reply.stop || { ok: true, why: a[1], ms: 1 };
    return null;
  };
  const ls = LS.createLiveStreamer({ source, call, MediaRecorder: FakeMR, onEnd: i => st.ends.push(i), stopWaitMs: 200 });
  return { st, ls, stream };
}
const calls = (st, m) => st.calls.filter(c => c[0] === m);

(async () => {
  // chọn định dạng + tốc độ luồng trung gian
  assert.equal(LS.pickMime(m => m === 'video/webm;codecs=vp8,opus').mime, 'video/webm;codecs=vp8,opus'); assert.equal(LS.pickMime(() => true).mime, 'video/webm;codecs=vp8,opus', 'ưu tiên vp8 (nhẹ CPU)');
  assert.equal(LS.pickMime(m => m === 'video/webm').mime, 'video/webm'); assert.equal(LS.pickMime(m => m.startsWith('video/mp4')), null, 'KHÔNG dùng MP4: mảnh sau không tự phát được, không đẩy vào pipe được'); assert.equal(LS.pickMime(null), null); assert.equal(LS.pickMime(() => { throw new Error('x'); }), null);
  assert.equal(LS.interBps(4500), 9000000); assert.equal(LS.interBps(500), 6000000, 'sàn 6 Mbps'); assert.equal(LS.interBps(20000), 16000000, 'trần 16 Mbps'); assert.equal(LS.interBps('x'), 6000000); assert.ok(LS.MIMES.every(m => m.startsWith('video/webm')));
  console.log('21P.3 renderer: chọn WebM (vp8 trước, không MP4), luồng trung gian gấp đôi kbps trong 6–16 Mbps: đạt');

  // bắt đầu
  { const { st, ls } = mk(); const r = await ls.start(); assert.deepEqual([r.ok, r.audio, r.bps], [true, true, 9000000]);
    assert.deepEqual(st.acquired, ['live']); assert.deepEqual(calls(st, 'liveStart')[0][1], [{ audio: 'input' }]); const mr = FakeMR.all[0];
    assert.equal(mr.opts.mimeType, 'video/webm;codecs=vp8,opus'); assert.equal(mr.opts.videoBitsPerSecond, 9000000); assert.equal(mr.opts.audioBitsPerSecond, 128000); assert.equal(mr.sliceMs, 1000); assert.equal(mr.state, 'recording');
    assert.equal((await ls.start()).why, 'running'); assert.equal(ls.state().running, true); assert.equal(ls.state().gen, 1);
    // mảnh gửi đúng thứ tự, kèm id + gen
    mr.data(100, 1); mr.data(200, 2); mr.data(300, 3); await wait(() => calls(st, 'liveChunk').length === 3); const cs = calls(st, 'liveChunk');
    assert.deepEqual(cs.map(c => [c[1][0], c[1][1], c[1][2].byteLength]), [['ID1', 1, 100], ['ID1', 1, 200], ['ID1', 1, 300]]); assert.equal(new Uint8Array(cs[1][1][2])[0], 2, 'đúng dữ liệu');
    await tick(); assert.equal(ls.state().sent, 600); mr.data(0); await tick(); assert.equal(calls(st, 'liveChunk').length, 3, 'mảnh rỗng không gửi');
    const d = await ls.stop(); assert.deepEqual([d.ok, d.why], [true, 'user']); assert.deepEqual(calls(st, 'liveStop')[0][1], ['ID1', 'user']); assert.deepEqual(st.released, ['live']); assert.equal(st.ends.length, 1); assert.equal(st.ends[0].why, 'user'); assert.equal(st.ends[0].msg, ''); assert.equal(mr.state, 'inactive');
    assert.equal((await ls.stop()).why, 'idle'); assert.equal(ls.state().running, false); }
  { const { st, ls } = mk({ audio: false }); await ls.start(); assert.deepEqual(calls(st, 'liveStart')[0][1], [{ audio: 'silent' }], 'không có tiếng thì xin tiếng im lặng'); assert.ok(!('audioBitsPerSecond' in FakeMR.all[0].opts)); }
  { const { st, ls } = mk({ supported: ['video/mp4'] }); const r = await ls.start(); assert.equal(r.why, 'mime'); assert.deepEqual(st.acquired, [], 'không có định dạng thì không xin luồng'); }
  { const { st, ls } = mk({ acquire: { ok: false, why: 'notv' } }); const r = await ls.start(); assert.equal(r.why, 'notv'); assert.ok(/LED/.test(r.text)); assert.equal(calls(st, 'liveStart').length, 0); assert.deepEqual(st.released, []); }
  { const { st, ls } = mk(); st.reply.start = { ok: false, why: 'nokey' }; const r = await ls.start(); assert.equal(r.why, 'nokey'); assert.ok(/khoá luồng/.test(r.text)); assert.deepEqual(st.released, ['live'], 'main từ chối thì nhả luồng'); assert.equal(ls.state().running, false); assert.equal(FakeMR.all[0].state, 'inactive', 'chưa chạy MediaRecorder'); assert.equal(st.ends.length, 0);
    for (const w of ['none', 'usermissing', 'run', 'noh264', 'noaac', 'spawn']) { st.reply.start = { ok: false, why: w }; assert.equal((await ls.start()).why, w); assert.ok((await ls.start()).text.length > 10); } }
  { const { st, ls } = mk(); FakeMR.failStart = true; const r = await ls.start(); assert.equal(r.why, 'recorder'); assert.deepEqual(calls(st, 'liveStop')[0][1], ['ID1', 'recorder'], 'MediaRecorder không chạy được thì bảo main dừng ffmpeg vừa mở'); assert.ok(st.released.length >= 1); assert.equal(ls.state().running, false); }
  console.log('21P.3 renderer bắt đầu: thứ tự xin luồng → MediaRecorder → main → chạy; hỏng bước nào cũng nhả luồng / báo main dừng; mảnh gửi đúng thứ tự; không tiếng thì xin tiếng im: đạt');

  // nối lại: main báo gen mới -> MediaRecorder mới (đầu WebM mới), mảnh đời cũ bị bỏ
  { const { st, ls } = mk(); await ls.start(); const mr1 = FakeMR.all[0];
    st.reply.chunk = a => ({ ok: true, gen: 2, stale: a[1] !== 2 });
    mr1.data(100, 1); await wait(() => FakeMR.all.length === 2); const mr2 = FakeMR.all[1]; assert.equal(mr2.state, 'recording'); assert.equal(mr2.sliceMs, 1000); assert.equal(ls.state().gen, 2);
    await tick(); assert.equal(mr1.state, 'inactive', 'MediaRecorder cũ bị dừng');
    const n = calls(st, 'liveChunk').length; mr1.data(500, 9); await tick(); await tick(); assert.equal(calls(st, 'liveChunk').length, n, 'mảnh của MediaRecorder cũ không gửi nữa');
    mr2.data(50, 5); await wait(() => calls(st, 'liveChunk').length === n + 1); const last = calls(st, 'liveChunk')[n]; assert.deepEqual([last[1][1], last[1][2].byteLength], [2, 50], 'mảnh mới gửi kèm gen 2');
    await tick(); assert.equal(FakeMR.all.length, 2, 'không tạo thêm MediaRecorder khi gen không đổi');
    // wait: đang chờ nối lại thì mảnh không tính vào "đã gửi"
    st.reply.chunk = a => ({ ok: true, wait: true, gen: 2 }); const before = ls.state().sent; mr2.data(70, 5); await tick(); await tick(); assert.equal(ls.state().sent, before); }
  console.log('21P.3 renderer nối lại: thấy gen tăng thì tạo MediaRecorder mới (đầu WebM mới), mảnh đời cũ bị bỏ, mảnh "wait" không tính: đạt');

  // kết thúc do main (khoá sai / rớt...), mất luồng, lỗi bộ ghi, mất liên lạc
  { const { st, ls } = mk(); await ls.start(); st.reply.chunk = () => ({ ok: false, why: 'ended', end: { id: 'ID1', why: 'refused', msg: 'YouTube không nhận luồng. Kiểm tra khoá luồng.', ms: 5 } });
    FakeMR.all[0].data(10); await wait(() => st.ends.length === 1); assert.equal(st.ends[0].why, 'refused'); assert.ok(/YouTube không nhận/.test(st.ends[0].msg)); assert.equal(calls(st, 'liveStop').length, 0, 'main đã tự kết thúc thì không gọi liveStop'); assert.deepEqual(st.released, ['live']); assert.equal(ls.state().running, false); assert.equal(FakeMR.all[0].state, 'inactive'); }
  { const { st, ls } = mk(); await ls.start(); st.reply.chunk = () => ({ ok: false, why: 'noid' }); FakeMR.all[0].data(10); await wait(() => st.ends.length === 1); assert.equal(st.ends[0].why, 'write'); assert.ok(st.ends[0].msg.length > 5); assert.equal(calls(st, 'liveStop')[0][1][1], 'user', 'liveStop với lý do hợp lệ'); }
  { const { st, ls } = mk(); await ls.start(); st.reply.chunkThrow = true; FakeMR.all[0].data(10); await wait(() => st.ends.length === 1); assert.equal(st.ends[0].why, 'write', 'cầu IPC hỏng'); }
  { const { st, ls } = mk(); await ls.start(); st.lost('ended'); await wait(() => st.ends.length === 1); assert.equal(st.ends[0].why, 'lost'); assert.ok(/LED/.test(st.ends[0].msg)); assert.deepEqual(calls(st, 'liveStop')[0][1], ['ID1', 'lost']); assert.equal(FakeMR.all[0].state, 'inactive'); }
  { const { st, ls } = mk(); await ls.start(); FakeMR.all[0].onerror(); await wait(() => st.ends.length === 1); assert.equal(st.ends[0].why, 'recorder'); assert.deepEqual(calls(st, 'liveStop')[0][1], ['ID1', 'recorder']); }
  { // bấm dừng + sự kiện khác cùng lúc: onEnd đúng một lần
    const { st, ls } = mk(); await ls.start(); const a = ls.stop(); st.lost('ended'); FakeMR.all[0].onerror && FakeMR.all[0].onerror(); await a; await tick(); await tick(); assert.equal(st.ends.length, 1, 'onEnd đúng một lần'); assert.equal(calls(st, 'liveStop').length, 1); }
  { // sau khi kết thúc có thể bắt đầu lại, mảnh muộn của phiên cũ không gửi
    const { st, ls } = mk(); await ls.start(); const old = FakeMR.all[0]; await ls.stop(); const n = calls(st, 'liveChunk').length; old.data(10); await tick(); await tick(); assert.equal(calls(st, 'liveChunk').length, n); st.reply.start = { ok: true, id: 'ID2', gen: 1 }; assert.equal((await ls.start()).ok, true); FakeMR.all[1].data(5); await wait(() => calls(st, 'liveChunk').length === n + 1); assert.equal(calls(st, 'liveChunk')[n][1][0], 'ID2'); }
  console.log('21P.3 renderer kết thúc: main tự kết thúc (khoá sai...) thì không gọi liveStop; mất luồng / lỗi MediaRecorder / mất liên lạc báo đúng; onEnd đúng một lần; bắt đầu lại được: đạt');

  // nối dây
  const html = read('renderer/dashboard.html'), mainJs = read('main/main.js');
  assert.ok(/<script src="livestream\.js"><\/script>/.test(html) && html.indexOf('livestream.js') > html.indexOf('capture.js') && html.indexOf('livestream.js') > html.indexOf('recorder.js'), 'dashboard.html nạp livestream.js sau capture.js');
  const src = read('renderer/livestream.js'); assert.ok(/getCaptureSource\(\)/.test(src) && /OWNER = 'live'/.test(src), 'dùng nguồn capture chung, owner live');
  assert.ok(!/takeKey|keyEnc|rtmp:\/\//.test(src), 'phía giao diện không biết khoá / địa chỉ phát');
  assert.ok(!/livestream/.test(read('web/app.js')) && !/livestream/.test(read('main/server.js')), 'điện thoại không có đường vào');
  console.log('21P.3 renderer nối dây: nạp sau capture.js, dùng nguồn chung owner "live", không biết khoá/địa chỉ phát, điện thoại không có đường vào: đạt');
})().catch(e => { console.error(e); process.exit(1); });
