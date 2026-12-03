'use strict';
/**
 * GĐ18.2 — ĐỒNG HỒ NHỊP (BPM) của KMIX. LOGIC THUẦN: không Electron, đồng hồ và hẹn giờ nhận từ ngoài nên test bằng node với đồng hồ giả.
 *
 *   const b = createBeat({ onBeat(ev) {…}, bpm:120, beatsPerBar:4, now, setTimer, clearTimer })
 *   b.start() · b.stop() · b.setBpm(v) · b.half() · b.double() · b.tap() · b.resetTo1() · b.setQuant('none'|'beat'|'bar')
 *   b.queue(fn)   // lệnh của người dùng: quant 'none' chạy ngay; 'beat' chạy ở nhịp kế; 'bar' chạy ở nhịp 1 của ô nhịp kế (đồng hồ đang tắt thì chạy ngay)
 *   ev = { n, bar, beat, at, late, skipped, prev }   // n đếm từ 1; bar từ 1; beat 1..beatsPerBar; skipped = số nhịp bị lỡ vì máy đứng
 *
 * BÙ TRÔI: nhịp thứ k LUÔN nằm đúng tại  neo + (k - nNeo) × chu kỳ  (không cộng dồn từ lần hẹn giờ trước), nên setTimeout trễ vài ms
 * ở từng nhịp cũng không làm cả bài lệch dần. Máy đứng quá một nhịp thì nhảy thẳng tới nhịp đúng giờ (không bắn dồn một loạt nhịp), báo `skipped`.
 * Đổi BPM giữa chừng giữ nguyên pha: neo dời về nhịp vừa phát, chu kỳ mới tính từ đó.
 */
const BPM_MIN = 30, BPM_MAX = 300, BPM_DEF = 120;
const TAP_KEEP = 4;          // trung vị của 4 lần gõ gần nhất
const TAP_GAP_MS = 2000;     // gõ cách nhau quá 2 giây = bắt đầu lượt gõ mới
const QUANTS = ['none', 'beat', 'bar'];

const clampBpm = v => Math.min(BPM_MAX, Math.max(BPM_MIN, Math.round(Number(v) * 10) / 10));
const isNum = v => (typeof v === 'number' && Number.isFinite(v)) || (typeof v === 'string' && v.trim() !== '' && Number.isFinite(Number(v)));

/** Trung vị (số chẵn phần tử: trung bình hai số giữa). */
function median(a) { const s = a.slice().sort((x, y) => x - y), m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; }
/** BPM từ các thời điểm gõ (ms): trung vị khoảng cách của tối đa TAP_KEEP lần gõ gần nhất; < 2 lần gõ -> null. Kết quả kẹp 30–300. */
function bpmFromTaps(taps) {
  const t = (taps || []).filter(x => typeof x === 'number' && Number.isFinite(x)).slice(-TAP_KEEP);
  if (t.length < 2) return null;
  const gaps = []; for (let i = 1; i < t.length; i++) gaps.push(t[i] - t[i - 1]);
  const m = median(gaps); return m > 0 ? clampBpm(60000 / m) : null;
}
/** Có nhịp nào là bội của `every` trong khoảng (prev, n]? (every = 0 -> không bao giờ). Dùng cho "tự chuyển cột mỗi N nhịp" kể cả khi lỡ nhịp. */
function crossed(prev, n, every) {
  const e = Math.floor(Number(every)); if (!(e > 0) || !(n > prev)) return false;
  return Math.floor(n / e) > Math.floor(Math.max(0, prev) / e);
}

function createBeat(o) {
  o = o || {};
  const perf = typeof performance !== 'undefined' ? performance : require('perf_hooks').performance;
  const now = typeof o.now === 'function' ? o.now : () => perf.now();
  const setTimer = typeof o.setTimer === 'function' ? o.setTimer : (f, ms) => setTimeout(f, ms);
  const clearTimer = typeof o.clearTimer === 'function' ? o.clearTimer : h => clearTimeout(h);
  const onBeat = typeof o.onBeat === 'function' ? o.onBeat : () => {};
  const bpb = Math.max(1, Math.min(16, Math.floor(Number(o.beatsPerBar)) || 4));
  let bpm = isNum(o.bpm) ? clampBpm(o.bpm) : BPM_DEF;
  let running = false, timer = null;
  let anchorT = 0, anchorN = 0;   // nhịp anchorN nằm đúng tại anchorT
  let lastN = 0;                  // nhịp cuối đã phát (0 = chưa phát nhịp nào)
  let quant = QUANTS.includes(o.quant) ? o.quant : 'none';
  let taps = [];
  let pending = [];               // lệnh đang chờ nhịp: { fn, mode }

  const period = () => 60000 / bpm;
  const timeOf = k => anchorT + (k - anchorN) * period();
  const barOf = n => Math.floor((n - 1) / bpb) + 1, beatOf = n => ((n - 1) % bpb) + 1;

  function runPending(n) {
    if (!pending.length) return;
    const due = [], keep = [];
    for (const p of pending) (p.mode === 'beat' || beatOf(n) === 1 ? due : keep).push(p);
    pending = keep;
    for (const p of due) { try { p.fn(); } catch (e) { /* một lệnh hỏng không làm đứng đồng hồ */ } }
  }
  function emit(n, at, skipped) {
    const prev = lastN; lastN = n;
    runPending(n);   // lệnh xếp hàng chạy TRƯỚC khi báo nhịp: lệnh đổi cột rồi tới nhịp tự chuyển cột cùng lúc thì lệnh người dùng đi trước
    try { onBeat({ n, bar: barOf(n), beat: beatOf(n), at, late: Math.max(0, Math.round((now() - at) * 100) / 100), skipped: skipped || 0, prev }); } catch (e) { /* bỏ qua */ }
  }
  function schedule() {
    if (!running) return;
    clearTimer(timer); timer = null;
    const k = lastN + 1, delay = Math.max(0, timeOf(k) - now());
    timer = setTimer(tick, delay);
  }
  function tick() {
    timer = null; if (!running) return;
    const t = now();
    let k = lastN + 1;
    if (t >= timeOf(k)) {
      // nhịp đúng giờ gần nhất (k lớn hơn nếu máy đứng quá một nhịp): nhảy tới đó, không bắn dồn
      const due = anchorN + Math.floor((t - anchorT) / period() + 1e-9);
      const skipped = Math.max(0, due - k); k = Math.max(k, due);
      emit(k, timeOf(k), skipped);
    }
    schedule();
  }

  function start() {
    if (running) return false;
    running = true; anchorT = now(); anchorN = 1; lastN = 0;
    emit(1, anchorT, 0); schedule();   // bấm bắt đầu = nhịp 1 ngay lúc đó
    return true;
  }
  function stop() {
    if (!running) return false;
    running = false; clearTimer(timer); timer = null; lastN = 0; anchorN = 0;
    const left = pending; pending = []; for (const p of left) { try { p.fn(); } catch (e) { /* bỏ qua */ } }   // đồng hồ tắt: lệnh đang chờ chạy luôn, không treo mãi
    return true;
  }
  /** Giữ pha: neo dời về nhịp vừa phát rồi mới đổi chu kỳ. */
  function setBpm(v) {
    if (!isNum(v)) return bpm;
    if (running && lastN > 0) { anchorT = timeOf(lastN); anchorN = lastN; }
    bpm = clampBpm(v);
    if (running) schedule();
    return bpm;
  }
  function tap(at) {
    const t = typeof at === 'number' && Number.isFinite(at) ? at : now();
    if (taps.length && t - taps[taps.length - 1] > TAP_GAP_MS) taps = [];
    taps.push(t); if (taps.length > TAP_KEEP) taps = taps.slice(-TAP_KEEP);
    const v = bpmFromTaps(taps);
    if (v == null) return null;
    setBpm(v); if (!running) start();   // gõ lần 2 trở đi: đồng hồ chạy theo nhịp vừa gõ
    return bpm;
  }
  /** "Về nhịp 1": nhịp này trở thành nhịp 1 của ô nhịp mới (chưa chạy thì bắt đầu chạy). */
  function resetTo1() {
    if (!running) { start(); return true; }
    anchorT = now(); anchorN = 1; lastN = 0;
    emit(1, anchorT, 0); schedule();
    return true;
  }
  function queue(fn) {
    if (typeof fn !== 'function') return { queued: false, ran: false };
    if (quant === 'none' || !running) { try { fn(); } catch (e) { /* bỏ qua */ } return { queued: false, ran: true }; }
    pending.push({ fn, mode: quant }); return { queued: true, ran: false };
  }

  return {
    start, stop, setBpm, tap, resetTo1, queue,
    half: () => setBpm(bpm / 2), double: () => setBpm(bpm * 2),
    setQuant(q) { if (QUANTS.includes(q)) quant = q; return quant; },
    cancelPending() { const n = pending.length; pending = []; return n; },
    resetTaps() { taps = []; },
    state: () => ({ running, bpm, n: lastN, bar: lastN ? barOf(lastN) : 0, beat: lastN ? beatOf(lastN) : 0, quant, pending: pending.length, beatsPerBar: bpb }),
    /** Thời điểm (theo đồng hồ của `now`) của nhịp thứ k, theo neo hiện tại. */
    timeOf
  };
}

module.exports = { createBeat, bpmFromTaps, crossed, median, clampBpm, BPM_MIN, BPM_MAX, BPM_DEF, TAP_KEEP, TAP_GAP_MS, QUANTS };
