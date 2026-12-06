'use strict';
/**
 * GĐ18.7 — ĐỒNG HỒ NHỊP CỦA SMIX: nối `Kmix` (main/kmix.js) với `createBeat` (main/beat.js). LOGIC THUẦN (không Electron): đồng hồ và hẹn giờ nhận từ ngoài nên test bằng node.
 *
 *   const clk = createKmixClock({ kmix, active, onKmix, onBeat, now?, setTimer?, clearTimer? })
 *   clk.info()                       // { running, bpm, n, bar, beat, beatsPerBar, quant, pending, autoEvery }
 *   clk.setBpm(v) · clk.tap() · clk.half() · clk.double() · clk.resetTo1() · clk.run(on) · clk.setAuto(0|4|8|16) · clk.setQuant('none'|'beat'|'bar')
 *   clk.runCell(L, C) · clk.runCol(C) · clk.stopAll() · clk.dispose()
 *
 * Quy tắc:
 *  - BPM, "tự chuyển cột mỗi N nhịp", "bám nhịp" (quant) được LƯU trong store 'kmix' (qua Kmix). Đồng hồ chạy/dừng thì KHÔNG lưu: mở lại app là đồng hồ đang dừng.
 *  - Tự chuyển cột: cứ qua nhịp là bội của N thì chạy cột kế tiếp có clip (Kmix.nextCol), kể cả khi lỡ nhịp (beat.crossed). CHỈ khi đang có lớp chạy:
 *    sau "Dừng hết" thì yên lặng cho tới khi người dùng chạy một ô/cột (không tự bật lại hình vừa tắt).
 *  - U4.7 Autopilot từng lớp: lớp có `auto.every` > 0 thì mỗi N nhịp chuyển clip kế/trước/ngẫu nhiên trong hàng của lớp (kmix.autoStep). Cũng CHỈ khi lớp đang chạy clip và không tạm dừng; độc lập với «Tự chuyển cột».
 *  - Bám nhịp: bấm ô/cột khi đồng hồ đang chạy và quant ≠ 'none' thì lệnh xếp hàng, chạy ở nhịp / nhịp 1 của ô nhịp kế. Lỗi (ô trống, ngoài phạm vi) vẫn báo NGAY.
 *    Lệnh xếp hàng nhớ bộ clip lúc bấm. "Dừng hết" huỷ lệnh đang chờ. Đồng hồ dừng thì lệnh đang chờ chạy luôn (beat.stop).
 *  - Không ở chế độ SMIX (active() = false) thì đồng hồ tự dừng ở nhịp kế tiếp, không chuyển cột; lệnh đang chờ bị huỷ.
 *  - Mọi hàm ghi không ném lỗi: trả { reason } như Kmix (null = xong).
 */
const { createBeat, crossed } = require('./beat');

function createKmixClock(o) {
  o = o || {};
  const kmix = o.kmix; if (!kmix) throw new Error('createKmixClock: thiếu kmix');
  const active = typeof o.active === 'function' ? o.active : () => true;
  const onKmix = typeof o.onKmix === 'function' ? o.onKmix : () => {};
  const onBeat = typeof o.onBeat === 'function' ? o.onBeat : () => {};
  const s0 = kmix.get();
  const beat = createBeat({
    bpm: s0.bpm, quant: s0.quant, now: o.now, setTimer: o.setTimer, clearTimer: o.clearTimer,
    onBeat: handleBeat
  });

  function info() { return { ...beat.state(), autoEvery: kmix.get().autoEvery }; }
  function notify() { try { onBeat(info()); } catch (e) { /* bỏ qua */ } }
  function changed() { try { onKmix(); } catch (e) { /* bỏ qua */ } }

  const snap = () => new Map(kmix.runningList().map(x => [x.layerId, x.clipId + '|' + x.col]));

  function handleBeat(ev) {
    if (!active()) { beat.cancelPending(); beat.stop(); notify(); return; }
    const before = snap();
    let moved = false;
    if (crossed(ev.prev, ev.n, kmix.get().autoEvery) && kmix.runningList().length) {
      const r = kmix.nextCol(); if (r.reason === null) moved = true;
    }
    // U4.7: Autopilot từng lớp (mỗi N nhịp). Lớp vừa bị «Tự chuyển cột» đổi clip ở CHÍNH nhịp này thì bỏ qua nhịp này (không chuyển hai lần liền).
    for (const a of kmix.autoBeatLayers()) {
      if (!crossed(ev.prev, ev.n, a.every)) continue;
      const now = kmix.runningList().find(x => x.layerId === a.id);
      if (now && before.get(a.id) !== now.clipId + '|' + now.col) continue;
      if (kmix.autoStep(a.id).reason === null) moved = true;
    }
    if (moved) changed();
    notify();
  }

  const quantNow = () => { const st = beat.state(); return st.running ? st.quant : 'none'; };
  /** Chạy ngay, hoặc xếp hàng chờ nhịp. `check` kiểm trước (không chạy), `go` chạy thật. */
  function gated(check, go) {
    const c = check(); if (c.reason) return c;
    const q = quantNow();
    if (q === 'none') { const r = go(); if (r.reason === null) changed(); return r; }
    beat.queue(() => { if (!active()) return;   // beat.js chạy lệnh chờ TRƯỚC khi báo nhịp: rời SMIX rồi thì lệnh cuối cũng không chạy
      const r = go(); if (r && r.reason === null) changed(); });
    notify();
    return { reason: null, queued: q };
  }

  return {
    info,
    setBpm(v) {
      const r = kmix.setBpm(v); if (r.reason) return r;
      beat.setBpm(r.bpm); notify(); return r;
    },
    /** Gõ nhịp: lần 1 chỉ ghi nhận (bpm: null); từ lần 2 đặt BPM theo trung vị 4 lần gõ gần nhất và (đồng hồ chưa chạy) bắt đầu chạy. */
    tap() {
      const v = beat.tap();
      if (v == null) { notify(); return { reason: null, bpm: null }; }
      const r = kmix.setBpm(v); notify();
      return { reason: null, bpm: r.reason ? v : r.bpm };
    },
    half() { const v = beat.half(); const r = kmix.setBpm(v); notify(); return { reason: null, bpm: r.reason ? v : r.bpm }; },
    double() { const v = beat.double(); const r = kmix.setBpm(v); notify(); return { reason: null, bpm: r.reason ? v : r.bpm }; },
    /** "Về nhịp 1": nhịp này thành nhịp 1 của ô nhịp mới; chưa chạy thì bắt đầu chạy. */
    resetTo1() { beat.resetTo1(); notify(); return { reason: null }; },
    /** on = true: chạy nhịp; false: "Dừng hình" (đồng hồ dừng, không tự chuyển cột nữa, hình đang chiếu giữ nguyên). */
    run(on) { if (on) beat.start(); else beat.stop(); notify(); return { reason: null, running: beat.state().running }; },
    setAuto(v) { const r = kmix.setAutoEvery(v); if (!r.reason) notify(); return r; },
    setQuant(v) { const r = kmix.setQuant(v); if (r.reason) return r; beat.setQuant(r.quant); notify(); return r; },

    runCell(L, C) {
      const deckId = kmix.get().deck;
      return gated(() => kmix.checkCell(L, C, deckId), () => kmix.runCell(L, C, deckId));
    },
    runCol(C) {
      const deckId = kmix.get().deck;
      return gated(() => kmix.checkCol(C, deckId), () => kmix.runCol(C, deckId));
    },
    /** "Dừng hết": dừng mọi lớp VÀ huỷ lệnh đang chờ nhịp (không để lệnh cũ bật lại hình). */
    stopAll() {
      const had = beat.cancelPending();
      const r = kmix.stopAll(); changed(); if (had) notify();
      return r;
    },
    /** U4.2: đổi cấu trúc lớp (xoá / đổi chỗ / nhân bản) thì lệnh đang chờ nhịp (đã nhớ theo số thứ tự lớp) có thể trỏ nhầm lớp -> huỷ chúng. Trả true nếu có lệnh bị huỷ. */
    cancelPending() { const had = beat.cancelPending(); if (had) notify(); return !!had; },
    dispose() { beat.cancelPending(); beat.stop(); }
  };
}

module.exports = { createKmixClock };
