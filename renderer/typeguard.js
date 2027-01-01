'use strict';
/**
 * T8.1 — Khoá phím khi lỡ gõ chữ lúc ĐANG DIỄN. LOGIC THUẦN (không DOM); nối ở dashboard.js.
 * Gõ một ký tự không phải phím lệnh (ngoài ô nhập) → khoá M, O, W, L, Space trong 1,5 giây; gõ tiếp ký tự lạ thì tính lại từ đầu.
 * Giới hạn: chữ ĐẦU của từ nếu là M/O/W/L vẫn chạy (lúc đó chưa biết là đang gõ chữ).
 *
 *   create({ lockMs }) -> g
 *   g.keydown(ev, ctx, now) -> { block, started }   ctx: { live, typing, assigned } (assigned = phím đã gán trong phím tắt tuỳ chỉnh)
 *   g.keyup(ev) · g.locked(now) · g.reset()
 */
(function (root) {
  const LOCK_MS = 1500;
  const GUARDED = ['m', 'o', 'w', 'l', ' '];
  const COMMAND = ['1', '2', '3', '4', '5', '6', '7', '8', '9', 'f', 'i', '/', '+', '=', '-'];   // phím lệnh khác: không tính là gõ chữ
  const PASS = { block: false, started: false };

  function create(opts) {
    const lockMs = opts && opts.lockMs > 0 ? opts.lockMs : LOCK_MS;
    let until = 0;
    const held = new Set();   // phím đã bị chặn và còn đang giữ: chặn cả tín hiệu lặp
    const idOf = e => String(e.code || e.key || '').toLowerCase();
    return {
      locked: now => now < until,
      reset() { until = 0; held.clear(); },
      keyup(e) { held.delete(idOf(e)); },
      keydown(e, ctx, now) {
        if (!ctx || !ctx.live) { until = 0; held.clear(); return PASS; }
        const id = idOf(e), k = String(e.key || '');
        if (e.repeat && held.has(id)) return { block: true, started: false };
        if (ctx.typing || e.ctrlKey || e.altKey || e.metaKey) return PASS;
        const low = k.toLowerCase();
        if (GUARDED.includes(low)) {
          if (e.repeat || now >= until) return PASS;   // đã nhận từ trước (đang giữ M để hạ nhạc) thì cho lặp tiếp
          held.add(id); return { block: true, started: false };
        }
        const stray = k === 'Process' || k === 'Dead' || (k.length === 1 && !COMMAND.includes(low));
        if (!stray || ctx.assigned) return PASS;
        const started = now >= until;
        until = now + lockMs;
        return { block: false, started };
      }
    };
  }

  const api = { LOCK_MS, GUARDED, COMMAND, create };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.ytpTypeGuard = api;
})(typeof window !== 'undefined' ? window : globalThis);
