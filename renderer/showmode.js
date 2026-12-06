'use strict';
/**
 * UX.6 — Chế độ ĐANG DIỄN / CHUẨN BỊ. LOGIC THUẦN (không DOM, không Electron); giao diện nối ở dashboard.js (UX.6b).
 * Đây cũng là cơ chế «Khóa show» dùng chung với U7.8 (không làm hai cái): `isLive()` = đang khoá.
 *
 *   create({ holdMs }) -> sm
 *   sm.isLive() · sm.setLive(on) · sm.setPinned(ids) · sm.holdMs
 *   sm.classify(cmd, mode) -> 'free' | 'hide' | 'hold'
 *        CHUẨN BỊ: mọi lệnh 'free'.   ĐANG DIỄN: Tầng 1 'free' · lệnh nguy hiểm (danger/confirm) hoặc mở Cài đặt 'hold'
 *        (phải GIỮ nút holdMs mới chạy) · còn lại Tầng 2/3 'hide' (ẩn, không chạy).
 *        Lệnh khẩn cấp (blackout, standby) LUÔN 'free' (R13). KARAOKE: luôn 'free' (R15 — ĐANG DIỄN không áp dụng).
 *   sm.run(reg, id, ctx) -> { ok, reason? }   reason: 'unknown' | 'live-hidden' | 'hold' | các lý do của reg.run
 *        'hold' = cần ctx.held === true (đã giữ đủ). Giữ đủ được tính là đã xác nhận (ctx.confirmed) cho lệnh `confirm`.
 *   sm.hotkeyVerdict(reg, hotkey, mode) -> 'free' | 'hide' | 'hold'   (Ctrl+O khi ĐANG DIỄN -> 'hold')
 *   createHold({ ms }) -> h : bộ đếm giữ nút, thời gian đưa vào (test được)
 *        h.begin(key, t) · h.progress(t) -> 0..1 · h.tick(t) -> true đúng MỘT lần khi giữ đủ · h.cancel() · h.key() · h.active()
 */
(function (root) {
  const DEFAULT_HOLD_MS = 1500, MIN_HOLD_MS = 500, MAX_HOLD_MS = 5000;
  const EMERGENCY = ['blackout', 'standby'];
  const LEAVE_IDS = ['show-mode'];   // UX.6b: công tắc CHUẨN BỊ ⇄ ĐANG DIỄN — vào bằng 1 cú bấm, RỜI ĐANG DIỄN phải giữ (R13: lệnh Tầng 1 không được đánh dấu danger nên xếp riêng)
  const SETTINGS_IDS = ['settings-app', 'settings-win'];   // mở cửa sổ Cài đặt: nơi đổi độ phân giải, Về mặc định, Hoàn tác... -> phải giữ

  const normHoldMs = v => { const n = Number(v); return Number.isFinite(n) ? Math.min(MAX_HOLD_MS, Math.max(MIN_HOLD_MS, Math.round(n))) : DEFAULT_HOLD_MS; };

  function create(opts) {
    let live = false, pinned = new Set();
    const holdMs = normHoldMs(opts && opts.holdMs !== undefined ? opts.holdMs : DEFAULT_HOLD_MS);
    const sm = {
      holdMs,
      isLive: () => live,
      setLive(on) { live = on === true; return live; },
      setPinned(ids) { pinned = new Set(Array.isArray(ids) ? ids.filter(x => typeof x === 'string') : []); },   // UX.9b: lệnh Tầng 2/3 người dùng đã GHIM ra ngoài = dùng được khi ĐANG DIỄN (lệnh nguy hiểm/Cài đặt không ghim được nên vẫn 'hold')
      classify(cmd, mode) {
        if (!live || !cmd || mode === 'KARAOKE') return 'free';
        if (EMERGENCY.includes(cmd.id)) return 'free';
        if (cmd.danger || cmd.confirm || cmd.sec || SETTINGS_IDS.includes(cmd.id) || LEAVE_IDS.includes(cmd.id)) return 'hold';
        return cmd.tier === 1 || pinned.has(cmd.id) ? 'free' : 'hide';
      },
      run(reg, id, ctx) {
        ctx = ctx || {}; const c = reg && reg.get ? reg.get(id) : null;
        if (!c) return { ok: false, reason: 'unknown' };
        const v = sm.classify(c, ctx.mode);
        if (v === 'hide') return { ok: false, reason: 'live-hidden' };
        if (v === 'hold') { if (ctx.held !== true) return { ok: false, reason: 'hold' }; return reg.run(id, Object.assign({}, ctx, { confirmed: true })); }
        return reg.run(id, ctx);
      },
      hotkeyVerdict(reg, hotkey, mode) {
        const c = reg && reg.list ? reg.list().find(x => x.hotkey === hotkey) : null;
        return c ? sm.classify(c, mode) : 'free';
      }
    };
    return sm;
  }

  function createHold(opts) {
    const ms = normHoldMs(opts && opts.ms !== undefined ? opts.ms : DEFAULT_HOLD_MS);
    let k = '', t0 = 0, on = false, fired = false;
    return {
      ms,
      begin(key, t) { k = String(key || ''); t0 = Number(t) || 0; on = true; fired = false; },
      active: () => on,
      key: () => (on ? k : ''),
      progress(t) { if (!on) return 0; return Math.max(0, Math.min(1, ((Number(t) || 0) - t0) / ms)); },
      tick(t) { if (!on || fired) return false; if (((Number(t) || 0) - t0) >= ms) { fired = true; return true; } return false; },
      cancel() { on = false; fired = false; k = ''; }
    };
  }

  const api = { DEFAULT_HOLD_MS, MIN_HOLD_MS, MAX_HOLD_MS, EMERGENCY, SETTINGS_IDS, LEAVE_IDS, normHoldMs, create, createHold };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.ytpShowMode = api;
})(typeof window !== 'undefined' ? window : globalThis);
