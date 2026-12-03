'use strict';
// GĐ15.4 — Đồng hồ mức tiếng cho popup Master: mô hình thuần (test được bằng node) + hàm vẽ canvas.
// Mô hình: nhận mức { peak, rms, ok } (dBFS) ~10 lần/giây; hiển thị: thanh LIVE rơi mượt, vạch PEAK giữ 1,5 giây rồi rơi xuống.
(function (root) {
  const FLOOR = -60, HOLD_MS = 1500, FALL_DB_S = 24;   // thang hiển thị -60..0 dB; thanh rơi 24 dB/giây
  const clampDb = v => (Number.isFinite(v) ? Math.min(0, Math.max(-90, v)) : -90);

  function createMeterModel(opts) {
    const holdMs = (opts && opts.holdMs) || HOLD_MS;
    let live = -90, rms = -90, ok = false, lastT = null;
    let hold = -90, holdT = 0;   // hold: PEAK giữ `holdMs` rồi rơi dần xuống bằng mức LIVE
    function tick(now) {
      const dt = lastT == null ? 0 : Math.max(0, (now - lastT) / 1000); lastT = now;
      if (dt > 0) { live = Math.max(-90, live - FALL_DB_S * dt); rms = Math.max(-90, rms - FALL_DB_S * dt); }
      if (hold > -90 && now - holdT > holdMs) { hold = Math.max(live, hold - FALL_DB_S * dt); if (hold <= live) { hold = live; holdT = now; } }
    }
    return {
      /** Nhận một mẫu đo mới. ok=false (không đo được) thì cho thanh rơi về sàn, không giữ số cũ. */
      push(d, now) {
        tick(now);
        ok = !!(d && d.ok);
        const pk = ok ? clampDb(d.peak) : -90, rm = ok ? clampDb(d.rms) : -90;
        if (pk > live) live = pk;
        if (rm > rms) rms = rm;
        if (pk >= hold) { hold = pk; holdT = now; }
      },
      /** Trạng thái để vẽ tại thời điểm `now`. */
      view(now) {
        tick(now);
        return { live, rms, hold, ok, clip: hold >= -1 };
      },
      reset() { live = rms = hold = -90; ok = false; lastT = null; holdT = 0; },
      get holdMs() { return holdMs; }
    };
  }

  /** 0 (sàn) … 1 (0 dB) */
  const dbToFrac = db => Math.min(1, Math.max(0, (db - FLOOR) / -FLOOR));
  const fmtDb = db => (db <= -89 ? '−∞' : (db > -0.05 ? '0.0' : db.toFixed(1).replace('-', '−')));

  /** Vẽ thanh dọc: nền, vạch chia, thanh RMS mờ, thanh LIVE (đỉnh), vạch PEAK. Màu: xanh → vàng (-18) → đỏ (-6). */
  function drawMeter(canvas, v, theme) {
    const w = canvas.width, h = canvas.height, g = canvas.getContext('2d'); if (!g) return;
    const th = theme || {};
    g.clearRect(0, 0, w, h);
    g.fillStyle = th.bg || '#0b0b12'; g.fillRect(0, 0, w, h);
    const y = db => Math.round(h - dbToFrac(db) * h);
    const grad = g.createLinearGradient(0, h, 0, 0);
    grad.addColorStop(0, '#2ecc71'); grad.addColorStop(dbToFrac(-18), '#2ecc71'); grad.addColorStop(dbToFrac(-12), '#ffd54f');
    grad.addColorStop(dbToFrac(-6), '#ffb300'); grad.addColorStop(dbToFrac(-3), '#ff1744'); grad.addColorStop(1, '#ff1744');
    if (v.ok || v.live > -89) {
      g.globalAlpha = 0.35; g.fillStyle = grad; g.fillRect(0, y(v.rms), w, h - y(v.rms));   // RMS mờ phía sau
      g.globalAlpha = 1; g.fillStyle = grad; const bw = Math.round(w * 0.55); g.fillRect(Math.round((w - bw) / 2), y(v.live), bw, h - y(v.live));   // LIVE
    }
    g.fillStyle = th.tick || '#ffffff55';
    for (const t of [0, -6, -12, -24, -40]) g.fillRect(0, Math.min(h - 1, y(t)), Math.round(w * 0.2), 1);
    if (v.hold > -89) { g.fillStyle = v.clip ? '#ff1744' : (th.peak || '#ffffff'); g.fillRect(0, Math.min(h - 2, y(v.hold)), w, Math.max(2, Math.round(h / 130))); }
  }

  const api = { createMeterModel, drawMeter, dbToFrac, fmtDb, FLOOR, HOLD_MS };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.ytpMeter = api;
})(typeof window !== 'undefined' ? window : globalThis);
