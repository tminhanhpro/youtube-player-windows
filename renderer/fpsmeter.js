'use strict';
/**
 * GĐ18.8 — Đồng hồ FPS cho các lớp SMIX trên cửa sổ TV. Đếm số khung hình THẬT mà từng <video> đưa lên màn bằng `requestVideoFrameCallback`,
 * và nhịp vẽ của cả cửa sổ bằng `requestAnimationFrame`. Từ đó báo lớp nào đang "đuối" (quá tải giải mã/vẽ) để cửa sổ SMIX cảnh báo.
 *
 *   const m = createFpsMeter({ now, raf, caf, hidden, windowMs, warnRatio, warnRate, warnDrop, holdMs, clearMs })   // mọi tuỳ chọn đều có mặc định
 *   m.start() / m.stop()            bật/tắt đo (tắt thì không hẹn khung nào, không tốn máy)
 *   m.sync([{ id, el, playing }])   cập nhật danh sách video lớp (tự theo dõi video mới, bỏ video đã biến mất)
 *   m.measure() -> { raf, playing, hidden, layers:[{ id, fps, nominal, rate, drop, playing, bad }], rafBad }
 *
 * Một lớp bị coi là CHẬM tức thời khi đang chạy (playing, không tạm dừng, đã tải đủ dữ liệu) và một trong ba điều sau đúng:
 *   (1) số khung/giây thấp hơn `warnRatio` (75%) tốc độ gốc của clip (suy ra từ khoảng cách mediaTime giữa các khung; không biết thì so với 20 fps),
 *   (2) video chạy chậm hơn đồng hồ thật (mediaTime tiến < `warnRate` = 85% tốc độ thật),
 *   (3) trình duyệt bỏ > `warnDrop` = 15% khung (getVideoPlaybackQuality).
 * Chỉ báo BAD khi chậm liên tục ≥ `holdMs` (3 giây) và chỉ hết BAD khi ổn định ≥ `clearMs` (2 giây) để không nhấp nháy.
 * Cửa sổ TV đang ẩn/thu nhỏ (trình duyệt không vẽ) thì KHÔNG đánh giá gì (hidden:true), tránh báo oan.
 * Không đụng nhạc, hàng đợi, Bàn LED (R11): chỉ đọc video của các lớp SMIX.
 */
(function (root) {
  const DEF = Object.freeze({ windowMs: 2000, warnRatio: 0.75, warnRate: 0.85, warnDrop: 0.15, holdMs: 3000, clearMs: 2000, absFps: 20, minWindowMs: 1000, rafBadFps: 20 });
  const MAX_TRACK = 12;

  const num = (v, d) => (typeof v === 'number' && Number.isFinite(v) ? v : d);
  const r1 = v => Math.round(v * 10) / 10;
  const median = a => { if (!a.length) return null; const s = a.slice().sort((x, y) => x - y), m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };

  /** Cổng "giữ rồi mới báo, ổn rồi mới tắt": update(slow, t) -> bad. */
  function makeGate(holdMs, clearMs) {
    let slowSince = null, okSince = null, bad = false;
    return {
      update(slow, t) {
        if (slow) { okSince = null; if (slowSince == null) slowSince = t; if (t - slowSince >= holdMs) bad = true; }
        else { slowSince = null; if (okSince == null) okSince = t; if (bad && t - okSince >= clearMs) bad = false; }
        return bad;
      },
      reset() { slowSince = null; okSince = null; bad = false; },
      bad: () => bad
    };
  }

  function createFpsMeter(o) {
    o = o || {};
    const cfg = Object.assign({}, DEF);
    for (const k of Object.keys(DEF)) if (typeof o[k] === 'number' && Number.isFinite(o[k]) && o[k] > 0) cfg[k] = o[k];
    const now = o.now || (() => performance.now());
    const raf = o.raf || (typeof requestAnimationFrame === 'function' ? requestAnimationFrame.bind(root) : null);
    const caf = o.caf || (typeof cancelAnimationFrame === 'function' ? cancelAnimationFrame.bind(root) : null);
    const isHidden = o.hidden || (() => typeof document !== 'undefined' && document.visibilityState === 'hidden');
    const recs = new Map();   // id -> bản ghi theo dõi một video
    let running = false, rafH = 0, rafFrames = [], rafSince = 0;
    const rafGate = makeGate(cfg.holdMs, cfg.clearMs);

    function trim(arr, t) { const lim = t - cfg.windowMs; let i = 0; while (i < arr.length && arr[i].t < lim) i++; if (i) arr.splice(0, i); }

    function quality(el) {
      try { if (el && typeof el.getVideoPlaybackQuality === 'function') { const q = el.getVideoPlaybackQuality(); if (q && Number.isFinite(q.totalVideoFrames)) return { dropped: q.droppedVideoFrames || 0, total: q.totalVideoFrames }; } } catch (e) { /* ignore */ }
      return null;
    }

    function startRec(id, el) {
      const rec = { id, el, frames: [], qs: [], since: now(), playing: false, gate: makeGate(cfg.holdMs, cfg.clearMs), api: typeof el.requestVideoFrameCallback === 'function', h: 0, dead: false };
      if (rec.api) {
        const loop = (_t, meta) => {
          if (rec.dead) return;
          const t = now();
          rec.frames.push({ t, mt: meta && Number.isFinite(meta.mediaTime) ? meta.mediaTime : null });
          if (rec.frames.length > 400) rec.frames.splice(0, rec.frames.length - 400);
          try { rec.h = el.requestVideoFrameCallback(loop); } catch (e) { rec.api = false; }
        };
        try { rec.h = el.requestVideoFrameCallback(loop); } catch (e) { rec.api = false; }
      }
      return rec;
    }
    function stopRec(rec) {
      rec.dead = true;
      try { if (rec.h && rec.el && typeof rec.el.cancelVideoFrameCallback === 'function') rec.el.cancelVideoFrameCallback(rec.h); } catch (e) { /* ignore */ }
    }
    function resetWindow(rec) { rec.frames.length = 0; rec.qs.length = 0; rec.since = now(); rec.gate.reset(); }

    function rafLoop() { if (!running) return; rafFrames.push({ t: now() }); trim(rafFrames, now()); rafH = raf(rafLoop); }

    function start() {
      if (running) return; running = true;
      rafFrames = []; rafSince = now(); rafGate.reset();
      if (raf) rafH = raf(rafLoop);
    }
    function stop() {
      running = false;
      if (rafH && caf) { try { caf(rafH); } catch (e) { /* ignore */ } }
      rafH = 0; rafFrames = [];
      for (const r of recs.values()) stopRec(r);
      recs.clear();
    }

    function sync(list) {
      if (!running) return;
      const want = new Map();
      for (const x of Array.isArray(list) ? list : []) {
        if (!x || typeof x.id !== 'string' || !x.el || want.size >= MAX_TRACK) continue;
        want.set(x.id, x);
      }
      for (const [id, r] of [...recs]) { const w = want.get(id); if (!w || w.el !== r.el) { stopRec(r); recs.delete(id); } }
      for (const [id, x] of want) {
        let r = recs.get(id);
        if (!r) { r = startRec(id, x.el); recs.set(id, r); }
        const pl = x.playing === true;
        if (pl !== r.playing) { r.playing = pl; resetWindow(r); }   // vừa chạy lại/vừa tạm dừng: đo lại từ đầu (không tính lúc nghỉ)
      }
    }

    /** Thống kê một lớp trong cửa sổ đo gần nhất. */
    function stats(rec, t) {
      trim(rec.frames, t);
      const q = quality(rec.el); if (q) { rec.qs.push({ t, dropped: q.dropped, total: q.total }); trim(rec.qs, t); }
      const span = Math.min(cfg.windowMs, t - rec.since);
      const out = { fps: null, nominal: null, rate: null, drop: null };
      if (!rec.api || span < cfg.minWindowMs) return out;
      out.fps = r1(rec.frames.length * 1000 / span);
      // tốc độ gốc: khoảng cách mediaTime điển hình giữa hai khung liên tiếp (bỏ qua chỗ lặp clip, mediaTime nhảy lùi)
      const ds = [], f = rec.frames; let mtAdv = 0, wall = 0;
      for (let i = 1; i < f.length; i++) {
        if (f[i].mt == null || f[i - 1].mt == null) continue;
        const d = f[i].mt - f[i - 1].mt;
        if (d > 0 && d < 1) { ds.push(d); mtAdv += d; wall += (f[i].t - f[i - 1].t) / 1000; }
      }
      const md = median(ds);
      if (md && md > 0) out.nominal = r1(Math.min(240, 1 / md));
      if (wall > 0.5) out.rate = Math.round(mtAdv / wall * 100) / 100;
      if (rec.qs.length >= 2) { const a = rec.qs[0], b = rec.qs[rec.qs.length - 1], tot = b.total - a.total; if (tot >= 30) out.drop = Math.round(Math.max(0, b.dropped - a.dropped) / tot * 100) / 100; }
      return out;
    }

    function measure() {
      const t = now(), hid = !!isHidden();
      trim(rafFrames, t);
      const rspan = Math.min(cfg.windowMs, t - rafSince);
      const rafFps = running && !hid && rspan >= cfg.minWindowMs ? r1(rafFrames.length * 1000 / rspan) : null;
      const layers = []; let playing = 0;
      for (const rec of recs.values()) {
        const el = rec.el, st = stats(rec, t);
        const ready = !!el && el.readyState >= 3 && !el.seeking && !el.paused && !el.ended;   // đủ dữ liệu và thật sự đang chạy (đang tải/tua thì không tính là quá tải)
        const live = rec.playing && ready && !hid;
        if (rec.playing) playing++;
        let slow = false;
        if (live && st.fps != null) {
          const ref = st.nominal != null ? Math.min(st.nominal, rafFps != null && rafFps > 0 ? Math.max(rafFps, 1) * 1.05 : Infinity) : cfg.absFps;
          if (st.fps < ref * cfg.warnRatio) slow = true;
          if (st.rate != null && st.rate < cfg.warnRate) slow = true;
          if (st.drop != null && st.drop > cfg.warnDrop) slow = true;
        }
        if (!live) rec.gate.reset();   // không đo được lúc này (đang tải/tua/ẩn/tạm dừng): không đổ lỗi cho lớp
        const bad = live ? rec.gate.update(slow, t) : false;
        layers.push({ id: rec.id, fps: st.fps, nominal: st.nominal, rate: st.rate, drop: st.drop, playing: rec.playing, bad });
      }
      // cả cửa sổ vẽ quá chậm trong khi có video đang chạy
      const rafSlow = rafFps != null && playing > 0 && rafFps < cfg.rafBadFps;
      const rafBad = hid || playing === 0 ? (rafGate.reset(), false) : rafGate.update(rafSlow, t);
      return { raf: rafFps, playing, hidden: hid, layers, rafBad };
    }

    return { start, stop, sync, measure, running: () => running, tracked: () => [...recs.keys()], config: () => Object.assign({}, cfg) };
  }

  const api = { createFpsMeter, makeGate, DEFAULTS: DEF };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.createFpsMeter = createFpsMeter;
})(typeof window !== 'undefined' ? window : globalThis);
