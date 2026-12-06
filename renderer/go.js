'use strict';
/**
 * UX.2b — Nút GO (logic thuần, chạy được bằng node). Chỉ TÍNH trạng thái hiển thị từ bộ bài + trạng thái chạy đã có
 * (main/decks.js: getLive) và quyết định có cho bấm GO lúc này không; việc chạy lá bài là của `deckRunNext` (main/deckrun.js).
 *
 *   view(deck, live)        -> { status, label, hint, current, next, canGo, canBack, canSkip, left, total }
 *       status: 'none' (chưa chọn Kịch Bản) | 'empty' (bộ không có lá dùng được) | 'ready' (chưa chạy lá nào) | 'running' (đang giữa chừng) | 'end' (đã chạy hết)
 *       current / next: { id, label, icon, type } hoặc null
 *   createGate(cooldownMs, clock) -> { tryGo(), remaining(), setCooldown(ms), cooldown() }   chống bấm đúp lỡ tay
 *   clampCooldown(v)        -> số ms trong [0, 2000], mặc định 400
 *   isGoKey(e, ctx)         -> true khi phím Enter nên là GO (không phím bổ trợ, không lặp phím, không đang gõ chữ / đang ở nút / hộp thoại)
 */
(function (root) {
  const DEFAULT_COOLDOWN = 400, MAX_COOLDOWN = 2000;

  const clampCooldown = v => { const n = Number(v); return Number.isFinite(n) ? Math.max(0, Math.min(MAX_COOLDOWN, Math.round(n))) : DEFAULT_COOLDOWN; };
  const pick = c => (c ? { id: c.id, label: String(c.label || ''), icon: String(c.icon || ''), type: c.type } : null);
  const usable = c => !!c && c.type !== 'empty' && !c.missing;

  function view(deck, live) {
    const none = { status: 'none', label: 'CHỌN KỊCH BẢN', hint: 'chọn một Kịch Bản để chạy bằng GO', current: null, next: null, canGo: false, canBack: false, canSkip: false, left: 0, total: 0 };
    if (!deck || !Array.isArray(deck.cards)) return none;
    const cards = deck.cards, lv = live && typeof live === 'object' ? live : {};
    const played = Array.isArray(lv.played) ? lv.played : [];
    const total = cards.filter(usable).length, byId = id => cards.find(c => c.id === id) || null;
    const current = pick(lv.last ? byId(lv.last) : null), next = pick(lv.next ? byId(lv.next) : null);
    const left = cards.filter(c => usable(c) && !played.includes(c.id)).length;
    const base = { current, next, canBack: played.length > 0, canSkip: !!next, left, total };
    if (!total) return Object.assign(base, { status: 'empty', label: 'KỊCH BẢN TRỐNG', hint: 'bộ bài chưa có lá nào dùng được', canGo: false, canBack: false, canSkip: false });
    if (!next) return Object.assign(base, { status: 'end', label: 'HẾT KỊCH BẢN', hint: 'bấm Lùi một lá hoặc Đặt lại ở cửa sổ Kịch Bản để chạy lại', canGo: false });
    return Object.assign(base, { status: played.length ? 'running' : 'ready', label: 'GO', hint: 'chạy: ' + next.label, canGo: true });
  }

  function createGate(cooldownMs, clock) {
    let cd = clampCooldown(cooldownMs === undefined ? DEFAULT_COOLDOWN : cooldownMs), last = -Infinity;
    const now = typeof clock === 'function' ? clock : Date.now;
    return {
      tryGo() { const t = now(); if (t - last < cd) return false; last = t; return true; },
      remaining() { return Math.max(0, cd - (now() - last)); },
      setCooldown(ms) { cd = clampCooldown(ms); },
      cooldown: () => cd
    };
  }

  /** ctx = { dialogs: số hộp thoại đang mở, mode: 'KARAOKE'|'FULL'|'SMIX' } — Enter chỉ là GO ở FULL/SMIX (KARAOKE giữ nguyên, R15). */
  function isGoKey(e, ctx) {
    if (!e || e.key !== 'Enter' || e.repeat || e.ctrlKey || e.altKey || e.metaKey || e.shiftKey || e.defaultPrevented) return false;
    if (!ctx || (ctx.mode !== 'FULL' && ctx.mode !== 'SMIX') || (ctx.dialogs | 0) > 0) return false;
    const t = e.target, tag = t && t.tagName ? String(t.tagName).toUpperCase() : '';
    if (['INPUT', 'TEXTAREA', 'SELECT', 'BUTTON', 'A', 'SUMMARY'].includes(tag)) return false;
    if (t && (t.isContentEditable || (t.getAttribute && /^(button|menuitem|menuitemcheckbox|option|textbox|slider|tab|link|checkbox)$/.test(t.getAttribute('role') || '')))) return false;
    return true;
  }

  const api = { view, createGate, clampCooldown, isGoKey, DEFAULT_COOLDOWN, MAX_COOLDOWN };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.ytpGo = api;
})(typeof window !== 'undefined' ? window : globalThis);
