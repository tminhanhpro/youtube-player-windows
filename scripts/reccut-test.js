'use strict';
// GĐ21G.3 — TỰ CẮT FILE ở renderer/recorder.js (MediaRecorder + nguồn giả, bộ ghi file của main THẬT trên đĩa; "1 phút" rút còn vài chục ms).
const assert = require('assert'), fs = require('fs'), os = require('os'), path = require('path');
const R = require('../renderer/recorder'), M = require('../main/recorder');
const sleep = ms => new Promise(r => setTimeout(r, ms));
const buf = (n, seed) => { const b = Buffer.alloc(n); for (let i = 0; i < n; i++) b[i] = (i * 13 + (seed || 0)) & 255; return b; };
const blobOf = b => ({ size: b.length, arrayBuffer: async () => b.buffer.slice(b.byteOffset, b.byteOffset + b.length) });

function makeMR(opt) {
  opt = opt || {}; const made = [];
  class FakeMR {
    constructor(stream, o) { if (opt.ctorThrowAt && made.length + 1 === opt.ctorThrowAt) throw new Error('ctor'); this.opts = o; this.state = 'inactive'; this.starts = []; this.stops = 0; made.push(this); }
    start(ms) { if (opt.startThrowAt && made.indexOf(this) + 1 === opt.startThrowAt) throw new Error('start'); this.state = 'recording'; this.starts.push(ms); }
    stop() { this.stops++; if (this.state === 'inactive') return; this.state = 'inactive'; const tail = this.tail; setTimeout(() => { if (tail && this.ondataavailable) this.ondataavailable({ data: tail }); if (this.onstop) this.onstop(); }, 1); }
    emit(b) { this.ondataavailable({ data: blobOf(b) }); }
    static isTypeSupported() { return true; }
  }
  FakeMR.made = made; return FakeMR;
}
function makeSource() {
  const s = { releases: 0, owners: new Set(), onLost: null, stream: { getAudioTracks: () => [{}], getVideoTracks: () => [{}], getTracks: () => [{}] },
    async acquire(o, x) { s.owners.add(o); s.onLost = x && x.onLost; return { ok: true, stream: s.stream, info: {} }; },
    release(o) { s.releases++; return s.owners.delete(o); }, lose() { s.owners.clear(); if (s.onLost) s.onLost('ended'); } };
  return s;
}
function mk(dir, over) {
  over = over || {};
  const sink = M.createRecorderSink({ dir: () => dir, mkdir: d => fs.promises.mkdir(d, { recursive: true }), createWriteStream: f => fs.createWriteStream(f, { flags: 'wx' }), unlink: f => fs.promises.unlink(f), join: path.join, idleMs: 60000 });
  const log = { calls: [], stops: [], cuts: [] }, source = makeSource(), MR = over.MR || makeMR();
  let nStart = 0;
  const call = async (m, a) => {
    log.calls.push(m);
    if (m === 'getRec') return over.getRec === undefined ? null : over.getRec;
    if (m === 'recStart') { nStart++; if (over.startDelay) await sleep(over.startDelay(nStart)); if (over.startFail && over.startFail(nStart)) return { ok: false, why: 'dir' }; return sink.start(a[0]); }
    if (m === 'recChunk') { if (over.chunkFail && over.chunkFail(a[0])) return { ok: false, why: 'write' }; return sink.chunk(a[0], a[1]); }
    if (m === 'recStop') return sink.stop(a[0]);
    return null;
  };
  const rec = R.createRecorder({ source, call, MediaRecorder: MR, minuteMs: over.minuteMs || 250, stopWaitMs: 200, onStop: i => log.stops.push(i), onCut: i => log.cuts.push(i) });
  return { rec, source, MR, sink, log };
}

(async () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'ytp-reccut-')), dir = path.join(tmp, 'v');
  const files = () => (fs.existsSync(dir) ? fs.readdirSync(dir).sort() : []);
  const clean = () => fs.rmSync(dir, { recursive: true, force: true });
  const names = (n) => { /* tên file có thể trùng giây → bộ ghi thêm -2, -3 */ return n; };

  assert.equal(R.CUT_MAX, 240); assert.equal(R.normCutMin(0), 0); assert.equal(R.normCutMin(-1), 0); assert.equal(R.normCutMin('x'), 0); assert.equal(R.normCutMin(undefined), 0); assert.equal(R.normCutMin(0.4), 0); assert.equal(R.normCutMin(30), 30); assert.equal(R.normCutMin(9999), 240); assert.equal(R.normCutMin('15'), 15);
  assert.ok(R.failText('cut').length > 10);
  console.log('21G.3 normCutMin / chữ báo: đạt');

  // đường chính: ghi qua 2 lần cắt → 3 file, dữ liệu đúng thứ tự, mỗi file đóng đàng hoàng
  { const t = mk(dir, { minuteMs: 200 }), s = await t.rec.start({ bps: 3000000, cutMin: 1 }); assert.equal(s.ok, true); assert.equal(s.cutMin, 1); assert.equal(s.bps, 3000000);
    const A = [buf(100, 1), buf(120, 2)], B = [buf(90, 3), buf(95, 4)], C = [buf(70, 5)];
    t.MR.made[0].emit(A[0]); t.MR.made[0].emit(A[1]); t.MR.made[0].tail = blobOf(buf(11, 9));
    await sleep(260);                                                            // qua mốc cắt đầu
    assert.equal(t.MR.made.length, 2, 'có MediaRecorder mới'); assert.deepEqual(t.MR.made[1].starts, [1000]); assert.equal(t.MR.made[1].opts.videoBitsPerSecond, 3000000, 'cùng chất lượng'); assert.equal(t.MR.made[0].state, 'inactive');
    assert.equal(t.log.cuts.length, 1); assert.equal(t.log.cuts[0].index, 2); assert.equal(t.log.cuts[0].file, s.file); assert.notEqual(t.log.cuts[0].next, s.file); assert.equal(t.log.cuts[0].bytes, 100 + 120 + 11);
    assert.ok(fs.readFileSync(s.file).equals(Buffer.concat([A[0], A[1], buf(11, 9)])), 'file 1 đủ dữ liệu + mảnh cuối, đã đóng');
    assert.equal(t.rec.state().running, true); assert.equal(t.rec.state().segs, 2); assert.equal(t.rec.state().file, t.log.cuts[0].next);
    t.MR.made[1].emit(B[0]); t.MR.made[1].emit(B[1]); t.MR.made[1].tail = blobOf(buf(7, 8));
    await sleep(40); const st = t.rec.state(); assert.equal(st.bytes, 90 + 95, 'bytes = file hiện tại'); assert.equal(st.total, 100 + 120 + 11 + 90 + 95, 'total = mọi file'); assert.ok(st.ms >= st.segMs && st.segMs < st.ms, 'segMs ngắn hơn ms');
    await sleep(160); assert.equal(t.MR.made.length, 3, 'cắt lần hai'); assert.equal(t.log.cuts.length, 2);
    t.MR.made[2].emit(C[0]); await sleep(10); t.MR.made[2].tail = blobOf(buf(5, 7));
    const d = await t.rec.stop();
    assert.equal(d.ok, true); assert.equal(d.why, 'user'); assert.equal(d.parts.length, 3); assert.equal(d.file, d.parts[2].file); assert.equal(d.bytes, 70 + 5); assert.equal(d.total, 100 + 120 + 11 + 90 + 95 + 7 + 70 + 5);
    assert.ok(fs.readFileSync(d.parts[1].file).equals(Buffer.concat([B[0], B[1], buf(7, 8)])), 'file 2 đúng'); assert.ok(fs.readFileSync(d.parts[2].file).equals(Buffer.concat([C[0], buf(5, 7)])), 'file 3 đúng');
    assert.equal(new Set(d.parts.map(p => p.file)).size, 3, 'ba file khác nhau'); assert.equal(files().length, 3); assert.equal(t.log.stops.length, 1, 'onStop đúng một lần cho cả phiên');
    assert.equal(t.source.owners.size, 0); assert.equal(t.source.releases, 1, 'luồng chỉ nhả một lần cuối phiên (cắt không nhả luồng)'); assert.equal(t.sink.state().active, false); assert.equal(t.rec.state().running, false);
    assert.deepEqual(t.log.calls.filter(c => c !== 'recChunk'), ['recStart', 'recStop', 'recStart', 'recStop', 'recStart', 'recStop'], 'mỗi file một cặp mở/đóng');
    clean(); }
  console.log('21G.3 tự cắt: 3 file, dữ liệu từng file khớp, luồng giữ nguyên suốt phiên: đạt');

  // mảnh của đoạn mới tới TRƯỚC khi file mới mở xong: đợi rồi ghi đúng thứ tự, không mất
  { const t = mk(dir, { startDelay: n => (n === 2 ? 80 : 0) }), s = await t.rec.start({ cutMin: 1 });
    t.MR.made[0].emit(buf(40, 1)); await sleep(290);                             // đang trong lúc cắt: recStart lần 2 còn trễ 80 ms
    assert.equal(t.MR.made.length, 2); const mr2 = t.MR.made[1]; mr2.emit(buf(30, 2)); mr2.emit(buf(31, 3)); await sleep(10);
    assert.equal(t.log.cuts.length, 0, 'chưa mở xong file mới');
    await sleep(150); assert.equal(t.log.cuts.length, 1); mr2.emit(buf(32, 4)); await sleep(20);
    const d = await t.rec.stop(); assert.equal(d.parts.length, 2); assert.ok(fs.readFileSync(d.parts[1].file).equals(Buffer.concat([buf(30, 2), buf(31, 3), buf(32, 4)])), 'mảnh tới sớm vẫn vào file mới, đúng thứ tự'); assert.equal(d.parts[0].bytes, 40); clean(); }
  console.log('21G.3 mảnh tới trước khi file mới mở xong được giữ lại, đúng thứ tự: đạt');

  // cắt xong rồi dừng ngay khi đoạn mới chưa có byte: file rỗng bị xoá, không nằm trong danh sách
  { const t = mk(dir), s = await t.rec.start({ cutMin: 1 }); t.MR.made[0].emit(buf(25, 1)); await sleep(310);
    assert.equal(t.log.cuts.length, 1); const next = t.log.cuts[0].next; assert.equal(files().length, 2);
    const d = await t.rec.stop(); assert.equal(d.parts.length, 1); assert.equal(d.file, s.file); assert.equal(d.bytes, 25); assert.equal(files().length, 1, 'file rỗng đã xoá'); assert.ok(!fs.existsSync(next)); clean(); }
  console.log('21G.3 dừng ngay sau khi cắt: không để file rỗng: đạt');

  // cutMin 0 hoặc không có: không bao giờ cắt
  { for (const cm of [0, undefined, -4, 'x']) { const t = mk(dir), s = await t.rec.start(cm === undefined ? {} : { cutMin: cm }); assert.equal(s.cutMin, 0); t.MR.made[0].emit(buf(10)); await sleep(260); assert.equal(t.MR.made.length, 1, 'không cắt: ' + cm); assert.equal(files().length, 1); const d = await t.rec.stop(); assert.equal(d.parts.length, 1); assert.equal(d.total, 10); clean(); } }
  console.log('21G.3 cutMin 0/lạ = không cắt: đạt');

  // dừng đúng lúc đang cắt: đợi cắt xong, đóng hết, một onStop
  { const t = mk(dir, { startDelay: n => (n === 2 ? 120 : 0) }), s = await t.rec.start({ cutMin: 1 }); t.MR.made[0].emit(buf(20, 1)); await sleep(290);   // đang cắt, chờ file mới
    t.MR.made[1].emit(buf(21, 2)); const d = await t.rec.stop();
    assert.equal(d.ok, true); assert.equal(d.parts.length, 2); assert.equal(d.parts[0].bytes, 20); assert.equal(d.parts[1].bytes, 21); assert.equal(t.log.stops.length, 1); assert.equal(t.sink.state().active, false); assert.equal(t.source.owners.size, 0); assert.equal(t.rec.state().running, false);
    await sleep(250); assert.equal(t.MR.made.length, 2, 'dừng rồi không cắt nữa (hẹn giờ đã huỷ)'); assert.equal(files().length, 2); clean(); }
  console.log('21G.3 dừng đúng lúc đang cắt: chờ cắt xong rồi đóng hết, không hẹn giờ mồ côi: đạt');

  // mở file mới khi cắt thất bại (mất ổ/thư mục): chốt phiên, why 'cut', file đã ghi còn nguyên, nhả luồng
  { const t = mk(dir, { startFail: n => n === 2 }), s = await t.rec.start({ cutMin: 1 }); t.MR.made[0].emit(buf(33, 1)); await sleep(330);
    assert.equal(t.log.stops.length, 1); assert.equal(t.log.stops[0].why, 'cut'); assert.equal(t.log.stops[0].parts.length, 1); assert.equal(t.log.stops[0].file, s.file); assert.equal(t.log.stops[0].total, 33);
    assert.equal(t.rec.state().running, false); assert.equal(t.source.owners.size, 0); assert.equal(t.MR.made[1].stops >= 1 || t.MR.made[1].state === 'inactive', true, 'MediaRecorder mới đã dừng'); assert.equal(files().length, 1); assert.equal(fs.statSync(s.file).size, 33); assert.equal(t.log.cuts.length, 0);
    assert.equal((await t.rec.start({})).ok, true, 'ghi lại được sau lỗi'); await t.rec.stop(); clean(); }
  // đoạn cũ ghi hỏng đúng lúc cắt → báo write
  { let n = 0; const t = mk(dir, { chunkFail: () => ++n === 2 }), s = await t.rec.start({ cutMin: 1 }); t.MR.made[0].emit(buf(10, 1)); t.MR.made[0].emit(buf(10, 2)); await sleep(330);
    assert.equal(t.log.stops.length, 1); assert.equal(t.log.stops[0].why, 'write'); assert.equal(t.rec.state().running, false); assert.equal(t.source.owners.size, 0); assert.equal(t.sink.state().active, false); assert.equal(t.log.stops[0].parts[0].bytes, 10, 'phần đã ghi còn'); clean(); }
  // MediaRecorder mới không tạo/chạy được lúc cắt: file hiện tại vẫn được đóng đàng hoàng
  { for (const over of [{ MR: makeMR({ ctorThrowAt: 2 }) }, { MR: makeMR({ startThrowAt: 2 }) }]) { const t = mk(dir, over), s = await t.rec.start({ cutMin: 1 }); t.MR.made[0].emit(buf(18, 1)); await sleep(310);
      assert.equal(t.log.stops.length, 1); assert.equal(t.log.stops[0].why, 'recorder'); assert.equal(t.log.stops[0].total, 18); assert.equal(fs.statSync(s.file).size, 18); assert.equal(t.sink.state().active, false); assert.equal(t.source.owners.size, 0); assert.equal(files().length, 1); clean(); } }
  console.log('21G.3 cắt thất bại (mở file / ghi hỏng / MediaRecorder lỗi): chốt phiên, giữ file đã ghi, nhả luồng: đạt');

  // mất luồng sau khi đã cắt: chốt đúng file hiện tại, báo lost, danh sách đủ
  { const t = mk(dir), s = await t.rec.start({ cutMin: 1 }); t.MR.made[0].emit(buf(12, 1)); await sleep(310); t.MR.made[1].emit(buf(13, 2)); await sleep(20); t.source.lose(); await sleep(60);
    assert.equal(t.log.stops.length, 1); assert.equal(t.log.stops[0].why, 'lost'); assert.equal(t.log.stops[0].parts.length, 2); assert.equal(t.log.stops[0].total, 25); assert.equal(t.rec.state().running, false); clean(); }
  console.log('21G.3 mất luồng sau khi đã cắt: báo lost, đủ các file: đạt');

  // startConfigured: đọc getRec ở main
  { let t = mk(dir, { getRec: { bps: 5000000, rec: { mbps: 5, cutMin: 2, dir: '' } } }), s = await t.rec.startConfigured(); assert.equal(s.ok, true); assert.equal(s.bps, 5000000); assert.equal(s.cutMin, 2); assert.equal(t.MR.made[0].opts.videoBitsPerSecond, 5000000); assert.ok(t.log.calls.indexOf('getRec') < t.log.calls.indexOf('recStart'), 'đọc cài đặt trước khi mở file'); await t.rec.stop(); clean();
    t = mk(dir, { getRec: null }); s = await t.rec.startConfigured(); assert.equal(s.ok, true); assert.equal(s.bps, 8000000, 'không đọc được cài đặt thì mặc định 8 Mbps'); assert.equal(s.cutMin, 0, 'và không cắt'); await t.rec.stop(); clean();
    t = mk(dir, { getRec: { bps: 'lạ', rec: { cutMin: 'lạ' } } }); s = await t.rec.startConfigured(); assert.equal(s.bps, 8000000); assert.equal(s.cutMin, 0); await t.rec.stop(); clean(); }
  console.log('21G.3 startConfigured đọc getRec (chất lượng + tự cắt), hỏng thì mặc định: đạt');

  // nhiều vòng cắt liên tục không rò (hẹn giờ, luồng, file)
  { const t = mk(dir, { minuteMs: 40 }), s = await t.rec.start({ cutMin: 1 }); for (let i = 0; i < 6; i++) { await sleep(55); const mr = t.MR.made[t.MR.made.length - 1]; mr.emit(buf(10 + i, i)); }
    const d = await t.rec.stop(); assert.ok(d.parts.length >= 4, 'cắt nhiều lần: ' + d.parts.length); assert.equal(files().length, d.parts.length); assert.equal(t.source.releases, 1); assert.equal(t.sink.state().active, false);
    const total = d.parts.reduce((a, p) => a + p.bytes, 0); assert.equal(d.total, total); assert.equal(fs.readdirSync(dir).reduce((a, f) => a + fs.statSync(path.join(dir, f)).size, 0), total, 'tổng dung lượng trên đĩa = tổng các mảnh'); clean(); }
  console.log('21G.3 cắt liên tục nhiều lần không rò: đạt');

  fs.rmSync(tmp, { recursive: true, force: true });
  console.log('reccut-test: ĐẠT');
})().catch(e => { console.error(e); process.exit(1); });
