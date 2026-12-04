'use strict';
// GĐ21R.2 — renderer/replaybuf.js (logic thuần, đồng hồ + hẹn giờ + MediaRecorder + nguồn capture GIẢ): đoạn 2 giây, vòng không vượt bufSec,
// chọn \"N giây vừa qua\" / từ mốc (mốc quá cũ bị từ chối), tắt thì giải phóng ngay, mất luồng, không rò hẹn giờ/Blob.
const assert = require('assert');
const RB = require('../renderer/replaybuf');

// ---- hạ tầng giả ----
function clockEnv() {
  let t = 1000000, id = 0; const timers = new Map();
  return {
    now: () => t, timers,
    setTimeout: (f, ms) => { const k = ++id; timers.set(k, { at: t + Math.max(0, ms), f }); return k; },
    clearTimeout: k => { timers.delete(k); },
    async tick(ms) {                                   // chạy các hẹn giờ đến hạn theo thứ tự, xả microtask giữa các lần
      const end = t + ms;
      for (;;) {
        let best = null, bk = null; for (const [k, v] of timers) if (v.at <= end && (!best || v.at < best.at)) { best = v; bk = k; }
        if (!best) break;
        timers.delete(bk); t = Math.max(t, best.at); best.f();
        for (let i = 0; i < 4; i++) await new Promise(r => setImmediate(r));
      }
      t = end; for (let i = 0; i < 4; i++) await new Promise(r => setImmediate(r));
    }
  };
}
function mrEnv(opts) {
  opts = opts || {};
  class FakeMR {
    constructor(stream, o) { if (opts.failNew && opts.failNew()) throw new Error('new'); this.stream = stream; this.opts = o; this.state = 'inactive'; FakeMR.all.push(this); }
    start() { if (opts.failStart && opts.failStart(this)) throw new Error('start'); if (this.state !== 'inactive') throw new Error('đã chạy'); this.state = 'recording'; }
    stop() {
      if (this.state === 'inactive') return; this.state = 'inactive';
      const lag = typeof opts.lagMs === 'function' ? opts.lagMs(this) : 0, later = lag > 0 ? f => setTimeout(f, lag) : queueMicrotask;   // lag = trễ THẬT (ms) của đoạn này
      later(() => {
        if (!opts.noData && this.ondataavailable) { const n = typeof opts.bytes === 'function' ? opts.bytes(this) : (opts.bytes || 1000); this.ondataavailable({ data: new Blob([Buffer.alloc(n)]) }); }
        if (!opts.hang && this.onstop) this.onstop();
      });
    }
    static isTypeSupported(m) { return (opts.types || ['video/mp4;codecs=avc1.640028,mp4a.40.2']).includes(m); }
  }
  FakeMR.all = [];
  return FakeMR;
}
function srcEnv(opts) {
  opts = opts || {};
  const s = { owners: new Map(), acquired: 0, released: [], stream: { id: 'S' } };
  s.acquire = async (owner, o) => { s.acquired++; if (opts.fail) return { ok: false, why: opts.fail }; s.owners.set(owner, o && o.onLost); return { ok: true, stream: s.stream, info: { audio: opts.audio !== false, width: 1920, height: 1080, fps: 30 } }; };
  s.release = owner => { s.released.push(owner); return s.owners.delete(owner); };
  s.lose = why => { const cbs = Array.from(s.owners.values()); s.owners.clear(); for (const cb of cbs) if (cb) cb(why || 'ended'); };
  return s;
}
function mk(o) {
  o = o || {}; const ck = clockEnv(), MR = mrEnv(o.mr), src = srcEnv(o.src), stops = [];
  const rb = RB.createReplayBuffer({ source: src, MediaRecorder: MR, Blob, now: ck.now, setTimeout: ck.setTimeout, clearTimeout: ck.clearTimeout, stopWaitMs: o.stopWaitMs || 50, onStop: i => stops.push(i) });
  return { ck, MR, src, stops, rb };
}
const live = MR => MR.all.filter(m => m.state === 'recording').length;

(async () => {
  // 1) hằng số + chuẩn hoá
  assert.equal(RB.SEG_MS, 2000); assert.equal(RB.BUF_MIN, 10); assert.equal(RB.BUF_MAX, 60); assert.equal(RB.BUF_DEF, 30);
  assert.equal(RB.normBufSec(undefined), 30); assert.equal(RB.normBufSec('x'), 30); assert.equal(RB.normBufSec(5), 10); assert.equal(RB.normBufSec(999), 60); assert.equal(RB.normBufSec('45'), 45); assert.equal(RB.normBufSec(null), 30); assert.equal(RB.normBufSec([]), 30);
  assert.equal(RB.normBps(undefined), 8000000); assert.equal(RB.normBps(1), 1000000); assert.equal(RB.normBps(1e9), 20000000);
  console.log('21R.2 hằng số + chuẩn hoá (bufSec 10–60 mặc định 30, bps 1–20 Mbps mặc định 8): đạt');

  // 2) bắt đầu: xin luồng owner 'replay', MediaRecorder đầu tiên chạy ngay, MP4 avc1, thông số truyền đúng
  { const { ck, MR, src, rb } = mk();
    const s = await rb.start({ bufSec: 30, bps: 4000000 });
    assert.equal(s.ok, true, JSON.stringify(s)); assert.equal(s.ext, 'mp4'); assert.equal(s.audio, true); assert.equal(s.segMs, 2000); assert.equal(s.bufSec, 30);
    assert.deepEqual(Array.from(src.owners.keys()), ['replay']); assert.equal(MR.all.length, 1); assert.equal(MR.all[0].state, 'recording'); assert.strictEqual(MR.all[0].stream, src.stream);
    assert.equal(MR.all[0].opts.videoBitsPerSecond, 4000000); assert.equal(MR.all[0].opts.mimeType, 'video/mp4;codecs=avc1.640028,mp4a.40.2');
    assert.equal(rb.state().running, true); assert.equal(rb.state().segs, 0); assert.equal(rb.state().maxSegs, 15);
    assert.equal((await rb.start()).why, 'running', 'đang chạy thì không bật đôi');
    await rb.stop(); assert.equal(ck.timers.size, 0);
  }
  { const { MR, rb } = mk({ mr: { types: ['video/webm'] } }); const s = await rb.start(); assert.equal(s.ok, true); assert.equal(s.ext, 'webm', 'không có H.264 thì WebM'); assert.equal(MR.all[0].opts.mimeType, 'video/webm'); await rb.stop(); }
  console.log('21R.2 bắt đầu: owner replay, MP4/WebM, thông số MediaRecorder: đạt');

  // 3) xoay đoạn: sau 7 giây có 3 đoạn xong + 1 đang chạy; đoạn mới chạy TRƯỚC khi đoạn cũ dừng; mỗi đoạn một MediaRecorder riêng
  { const { ck, MR, rb } = mk();
    await rb.start({ bufSec: 30 });
    await ck.tick(1999); assert.equal(rb.state().segs, 0, 'chưa đủ 2 giây thì chưa có đoạn nào');
    await ck.tick(1); assert.equal(MR.all.length, 2); assert.equal(rb.state().segs, 1); assert.equal(rb.state().sec, 2);
    await ck.tick(5000); const st = rb.state();
    assert.equal(st.segs, 3); assert.equal(MR.all.length, 4, '4 MediaRecorder khác nhau'); assert.equal(live(MR), 1, 'chỉ 1 đoạn đang chạy tại một lúc (sau khi xoay xong)');
    assert.equal(st.ms, 6000); assert.equal(st.sec, 6); assert.equal(st.bytes, 3000);
    assert.ok(MR.all.every((m, i) => i === 0 || MR.all[i - 1] !== m), 'mỗi đoạn một đối tượng riêng');
    // thứ tự thời gian đúng
    const sel = rb.select({ lastSec: 60 }); assert.equal(sel.ok, true); assert.equal(sel.segs.length, 3);
    for (let i = 1; i < sel.segs.length; i++) assert.ok(sel.segs[i].t0 >= sel.segs[i - 1].t0, 'đoạn xếp đúng thứ tự thời gian');
    await rb.stop();
  }
  // đoạn mới chạy trước khi đoạn cũ dừng (không hụt)
  { const order = []; const ck = clockEnv(), MR = mrEnv(), src = srcEnv();
    const Orig = MR.prototype.start, OrigStop = MR.prototype.stop;
    MR.prototype.start = function () { order.push('start' + MR.all.indexOf(this)); return Orig.call(this); };
    MR.prototype.stop = function () { order.push('stop' + MR.all.indexOf(this)); return OrigStop.call(this); };
    const rb = RB.createReplayBuffer({ source: src, MediaRecorder: MR, Blob, now: ck.now, setTimeout: ck.setTimeout, clearTimeout: ck.clearTimeout, stopWaitMs: 50 });
    await rb.start(); await ck.tick(2000); await rb.stop();
    assert.deepEqual(order.slice(0, 3), ['start0', 'start1', 'stop0'], 'start đoạn mới → rồi mới stop đoạn cũ: ' + order.join(','));
  }
  console.log('21R.2 xoay đoạn 2 giây: mỗi đoạn một MediaRecorder, đoạn mới chạy trước khi đoạn cũ dừng, đúng thứ tự: đạt');

  // 3b) đoạn đầu đóng CHẬM hơn đoạn sau: vào vòng vẫn đúng thứ tự thời gian (không đảo)
  { const { ck, MR, rb } = mk({ stopWaitMs: 1e9, mr: { lagMs: m => (MR_idx(m) === 0 ? 30 : 0) } });   // hẹn giờ chờ là đồng hồ GIẢ nên đặt rất lớn để không hết hạn khi tick
    function MR_idx(m) { return m.constructor.all.indexOf(m); }
    await rb.start({ bufSec: 30 }); await ck.tick(4000);
    await new Promise(r => setTimeout(r, 200)); for (let i = 0; i < 6; i++) await new Promise(r => setImmediate(r));
    const sel = rb.select({ lastSec: 60 }); assert.equal(sel.ok, true); assert.equal(sel.segs.length, 2, 'cả hai đoạn đều vào vòng');
    assert.ok(sel.segs[0].t0 < sel.segs[1].t0, 'đoạn cũ vào trước dù đóng chậm hơn: ' + JSON.stringify(sel.segs.map(s => s.t0)));
    await rb.stop(); }
  console.log('21R.2 đoạn đóng chậm vẫn vào vòng đúng thứ tự thời gian: đạt');

  // 4) vòng: không bao giờ vượt bufSec (chạy 10 phút), đoạn cũ bị bỏ; hẹn giờ không dồn
  for (const bufSec of [10, 30, 60]) {
    const { ck, rb } = mk(); await rb.start({ bufSec }); let max = 0;
    for (let i = 0; i < 300; i++) { await ck.tick(2000); const st = rb.state(); max = Math.max(max, st.segs); assert.ok(st.ms <= bufSec * 1000 + 1, 'ms ≤ bufSec: ' + st.ms); }
    assert.equal(max, Math.ceil(bufSec / 2), 'đầy rồi thì giữ đúng ' + Math.ceil(bufSec / 2) + ' đoạn'); assert.equal(rb.state().segs, Math.ceil(bufSec / 2));
    assert.equal(rb.state().bytes, rb.state().segs * 1000, 'byte khớp số đoạn còn giữ (đoạn bị bỏ đã trừ)');
    assert.equal(ck.timers.size, 1, 'luôn đúng một hẹn giờ xoay'); await rb.stop(); assert.equal(ck.timers.size, 0);
  }
  { const { ck, rb } = mk(); await rb.start({ bufSec: 10 }); await ck.tick(20000); const a = rb.state().oldestAt; await ck.tick(2000); assert.ok(rb.state().oldestAt > a, 'đoạn cũ nhất tiến lên khi vòng quay'); await rb.stop(); }
  console.log('21R.2 vòng: 10 phút liên tục vẫn không vượt bufSec (10/30/60), byte khớp, một hẹn giờ: đạt');

  // 5) hẹn giờ bị trễ lớn (cửa sổ ẩn bị làm chậm): không bắn dồn nhiều đoạn một lúc
  { const { ck, MR, rb } = mk(); await rb.start({ bufSec: 30 });
    ck.timers.forEach(v => { v.at += 20000; });         // hẹn giờ bị trễ 20 giây
    await ck.tick(22000); const n = MR.all.length;
    assert.ok(n <= 3, 'trễ lâu cũng chỉ xoay một lần rồi hẹn lại, không dồn: ' + n); await rb.stop(); }
  console.log('21R.2 hẹn giờ trễ: không bắn dồn: đạt');

  // 6) trần RAM: bitrate cao vẫn không vượt MAX_BYTES (giữ ít nhất 1 đoạn)
  { const big = Math.floor(RB.MAX_BYTES / 4) + 1000; const { ck, rb } = mk({ mr: { bytes: big } }); await rb.start({ bufSec: 60 });
    for (let i = 0; i < 10; i++) await ck.tick(2000);
    const st = rb.state(); assert.ok(st.bytes <= RB.MAX_BYTES, 'byte ≤ trần: ' + st.bytes); assert.equal(st.segs, 3, 'trần RAM cắt còn 3 đoạn (mỗi đoạn > 1/4 trần)'); await rb.stop(); }
  console.log('21R.2 trần RAM: bitrate cao vẫn không vượt MAX_BYTES: đạt');

  // 7) đoạn ngắn (< 0,5 giây) hoặc rỗng bị bỏ
  { const { ck, rb } = mk({ mr: { noData: true } }); await rb.start(); await ck.tick(6000); assert.equal(rb.state().segs, 0, 'không có dữ liệu thì không có đoạn'); await rb.stop(); }
  { const { ck, rb } = mk(); await rb.start({ bufSec: 30 }); await ck.tick(6000); assert.equal(rb.state().segs, 3);
    assert.equal(rb.clear(), 3, 'clear trả số đoạn đã xoá'); assert.equal(rb.state().segs, 0); assert.equal(rb.state().bytes, 0); assert.equal(rb.state().running, true, 'clear không tắt bộ đệm');
    await ck.tick(2000); assert.equal(rb.state().segs, 1, 'sau clear đệm lại từ đầu'); await rb.stop(); assert.equal(rb.clear(), 0, 'tắt rồi clear = 0'); }
  console.log('21R.2 đoạn rỗng bị bỏ: đạt');

  // 8) select lastSec: làm tròn LÊN theo đoạn 2 giây, bộ đệm chưa đủ thì short
  { const { ck, rb } = mk(); await rb.start({ bufSec: 30 });
    assert.equal(rb.select({ lastSec: 5 }).why, 'empty', 'chưa có đoạn nào'); assert.equal(rb.select({ lastSec: 5 }).ok, false);
    await ck.tick(2000); let s = rb.select({ lastSec: 5 }); assert.equal(s.ok, true); assert.equal(s.blobs.length, 1); assert.equal(s.short, true, 'mới có 2 giây mà xin 5 giây');
    await ck.tick(8000); s = rb.select({ lastSec: 5 }); assert.equal(s.blobs.length, 3, '5 giây → 3 đoạn (6 giây)'); assert.equal(s.ms, 6000); assert.equal(s.short, false);
    s = rb.select({ lastSec: 10 }); assert.equal(s.blobs.length, 5); assert.equal(s.ms, 10000);
    s = rb.select({ lastSec: 4 }); assert.equal(s.blobs.length, 2); s = rb.select({ lastSec: 2 }); assert.equal(s.blobs.length, 1);
    s = rb.select({ lastSec: 9999 }); assert.equal(s.blobs.length, 5, 'xin quá nhiều thì lấy hết những gì có'); assert.ok(s.blobs.every(b => b instanceof Blob));
    assert.equal(rb.state().segs, 5, 'chọn không làm đổi bộ đệm');
    await rb.stop(); }
  console.log('21R.2 chọn N giây vừa qua: làm tròn lên theo đoạn, thiếu thì short, không đổi bộ đệm: đạt');

  // 9) select fromTs: mốc trong khoảng, mốc quá cũ bị từ chối, mốc quá mới thì đợi, không có mốc
  { const { ck, rb } = mk(); await rb.start({ bufSec: 10 });
    assert.equal(rb.select({}).why, 'nomark'); assert.equal(rb.select({ fromTs: 'x' }).why, 'nomark'); assert.equal(rb.select({ fromTs: NaN }).why, 'nomark');
    const t0 = ck.now();
    assert.equal(rb.select({ fromTs: t0 }).why, 'empty', 'mốc mới đặt, chưa có đoạn nào');
    await ck.tick(1000); const mark = ck.now();                                  // mốc nằm trong đoạn đầu (t0..t0+2000)
    await ck.tick(1500);                                                          // 2500 ms: có 1 đoạn xong, đoạn 2 đang chạy
    assert.equal(rb.select({ fromTs: ck.now() - 100 }).why, 'wait', 'mốc nằm trong đoạn đang ghi dở');
    let s = rb.select({ fromTs: mark }); assert.equal(s.ok, true, JSON.stringify(s.why)); assert.equal(s.blobs.length, 1, 'phát từ ĐOẠN chứa mốc');
    await ck.tick(30000);                                                         // vòng đã quay: 5 đoạn × 2 giây
    s = rb.select({ fromTs: mark }); assert.equal(s.ok, false); assert.equal(s.why, 'old', 'mốc đã rớt khỏi bộ đệm: từ chối, không phát bậy'); assert.equal(s.text, 'Điểm đánh dấu đã quá cũ.'); assert.equal(s.blobs, undefined);
    const keep = rb.state().oldestAt; s = rb.select({ fromTs: keep }); assert.equal(s.ok, true); assert.equal(s.blobs.length, 5, 'mốc đúng đầu bộ đệm: lấy cả 5 đoạn');
    s = rb.select({ fromTs: keep - 1 }); assert.equal(s.why, 'old', 'sớm hơn đoạn cũ nhất 1 ms cũng là quá cũ');
    s = rb.select({ fromTs: ck.now() - 3000 }); assert.equal(s.ok, true); assert.ok(s.blobs.length >= 1 && s.blobs.length <= 2);
    assert.equal(rb.select({ fromTs: ck.now() + 5000 }).why, 'wait', 'mốc ở tương lai: đợi');
    await rb.stop(); assert.equal(rb.select({ fromTs: ck.now() }).why, 'off'); assert.equal(rb.select({ lastSec: 5 }).why, 'off'); }
  console.log('21R.2 chọn từ mốc: trong khoảng ok, quá cũ bị từ chối (không phát bậy), quá mới thì đợi, tắt thì off: đạt');

  // 10) tắt (stop): GIẢI PHÓNG ngay, nhả luồng đúng owner, không hẹn giờ mồ côi, đoạn đang chạy được dừng, onStop đúng một lần
  { const { ck, MR, src, stops, rb } = mk(); await rb.start({ bufSec: 30 }); await ck.tick(8000);
    assert.equal(rb.state().segs, 4);
    const p = rb.stop(); assert.equal(rb.state().running, false, 'giải phóng ngay (trước khi await xong)'); assert.equal(rb.state().segs, 0); assert.equal(rb.state().bytes, 0);
    const r = await p; assert.equal(r.ok, true); assert.equal(r.why, 'user'); assert.equal(r.segs, 4); assert.equal(r.bytes, 4000);
    assert.equal(ck.timers.size, 0, 'không còn hẹn giờ mồ côi'); assert.equal(live(MR), 0, 'không còn MediaRecorder nào đang chạy'); assert.deepEqual(src.released, ['replay']); assert.equal(src.owners.size, 0);
    assert.equal(stops.length, 1); assert.equal(stops[0].why, 'user'); assert.equal(stops[0].segs, 4);
    assert.equal((await rb.stop()).why, 'idle', 'tắt lần hai: idle, không báo thêm'); assert.equal(stops.length, 1);
    await ck.tick(10000); assert.equal(rb.state().segs, 0, 'tắt rồi thì bộ đệm không tự đầy lại'); assert.equal(MR.all.length, 5);
    const s2 = await rb.start({ bufSec: 10 }); assert.equal(s2.ok, true, 'bật lại được ngay'); assert.equal(rb.state().segs, 0, 'bật lại bắt đầu từ bộ đệm trống'); await rb.stop(); }
  // tắt đúng lúc một đoạn đang đóng (MediaRecorder trễ): đoạn đó KHÔNG lọt vào bộ đệm sau khi đã tắt
  { const ck = clockEnv(), src = srcEnv(); const MR = mrEnv();
    const rb = RB.createReplayBuffer({ source: src, MediaRecorder: MR, Blob, now: ck.now, setTimeout: ck.setTimeout, clearTimeout: ck.clearTimeout, stopWaitMs: 50 });
    await rb.start({ bufSec: 30 }); ck.timers.forEach(v => { v.at = ck.now(); });
    // chạy hẹn giờ xoay (đoạn cũ bắt đầu đóng bằng microtask) rồi tắt NGAY, trước khi microtask xong
    const t = Array.from(ck.timers.entries())[0]; ck.timers.delete(t[0]); t[1].f(); const p = rb.stop(); await p;
    for (let i = 0; i < 6; i++) await new Promise(r => setImmediate(r)); assert.equal(rb.state().segs, 0, 'tắt rồi thì bộ đệm vẫn trống dù đoạn đóng muộn'); assert.equal(live(MR), 0); assert.equal(ck.timers.size, 0); }
  // MediaRecorder treo (không bao giờ 'stop'): tắt vẫn xong nhờ giới hạn chờ
  { const { ck, rb, src } = mk({ mr: { hang: true } }); await rb.start(); await ck.tick(4000); const p = rb.stop(); await ck.tick(100); const r = await Promise.race([p, new Promise(res => setTimeout(() => res('treo'), 500))]); assert.notEqual(r, 'treo', 'MediaRecorder treo không làm tắt kẹt'); assert.deepEqual(src.released, ['replay']); }
  console.log('21R.2 tắt: giải phóng ngay, nhả luồng, không hẹn giờ mồ côi, đóng muộn vẫn thấy trống, MediaRecorder treo không kẹt, bật lại được: đạt');

  // 11) mất luồng (đóng màn LED): bộ đệm xoá sạch, onStop 'lost' đúng một lần, không hẹn giờ mồ côi
  { const { ck, MR, src, stops, rb } = mk(); await rb.start(); await ck.tick(6000); assert.equal(rb.state().segs, 3);
    src.lose('ended'); for (let i = 0; i < 6; i++) await new Promise(r => setImmediate(r));
    assert.equal(rb.state().running, false); assert.equal(rb.state().segs, 0, 'mất luồng thì bộ đệm sạch'); assert.equal(stops.length, 1); assert.equal(stops[0].why, 'lost'); assert.equal(stops[0].segs, 3);
    assert.equal(ck.timers.size, 0); assert.equal(live(MR), 0); assert.equal(rb.select({ lastSec: 5 }).why, 'off');
    const s2 = await rb.start(); assert.equal(s2.ok, true, 'sau khi mất luồng bật lại được'); await rb.stop(); }
  console.log('21R.2 mất luồng: bộ đệm sạch, báo lost đúng một lần, bật lại được: đạt');

  // 12) lỗi: không xin được luồng · không có định dạng · MediaRecorder lỗi lúc tạo / lúc xoay / onerror
  { const { src, rb, MR } = mk({ src: { fail: 'notv' } }); const s = await rb.start(); assert.equal(s.ok, false); assert.equal(s.why, 'notv'); assert.ok(/Chưa mở màn LED/.test(s.text)); assert.equal(MR.all.length, 0); assert.equal(rb.state().running, false); assert.equal(src.owners.size, 0); }
  { const { src, rb } = mk({ mr: { types: [] } }); const s = await rb.start(); assert.equal(s.why, 'mime'); assert.equal(src.acquired, 0, 'không có định dạng thì chưa xin luồng'); }
  { const { src, rb } = mk({ mr: { failNew: () => true } }); const s = await rb.start(); assert.equal(s.ok, false); assert.equal(s.why, 'recorder'); assert.deepEqual(src.released, ['replay'], 'hỏng lúc tạo thì nhả luồng'); assert.equal(rb.state().running, false); }
  { let n = 0; const { ck, src, stops, rb } = mk({ mr: { failStart: () => ++n > 1 } }); await rb.start(); await ck.tick(2000);
    assert.equal(rb.state().running, false, 'xoay hỏng thì dừng'); assert.equal(stops.length, 1); assert.equal(stops[0].why, 'recorder'); assert.deepEqual(src.released, ['replay']); assert.equal(ck.timers.size, 0); }
  { const { ck, MR, stops, rb } = mk(); await rb.start(); await ck.tick(2000); MR.all[MR.all.length - 1].onerror(); for (let i = 0; i < 6; i++) await new Promise(r => setImmediate(r));
    assert.equal(rb.state().running, false); assert.equal(stops.length, 1); assert.equal(stops[0].why, 'recorder'); assert.equal(rb.state().segs, 0); assert.equal(ck.timers.size, 0); }
  // hai người dùng nguồn: tắt replay thì luồng của Ghi hình vẫn sống (chỉ nhả owner 'replay')
  { const { src, rb } = mk(); src.owners.set('record', null); await rb.start(); await rb.stop(); assert.ok(src.owners.has('record'), 'owner record còn nguyên'); assert.deepEqual(src.released, ['replay']); }
  console.log('21R.2 lỗi (không luồng / không định dạng / MediaRecorder lỗi) → dừng gọn, nhả luồng, báo đúng lý do: đạt');

  // 13) chữ báo
  for (const w of ['off', 'empty', 'old', 'wait', 'nomark', 'running', 'busy', 'mime', 'recorder', 'lost', 'xyz']) assert.ok(RB.failText(w).length > 5, 'có chữ báo: ' + w);
  assert.equal(RB.failText('old'), 'Điểm đánh dấu đã quá cũ.');
  console.log('replaybuf-test: ĐẠT');
})().catch(e => { console.error(e); process.exit(1); });
