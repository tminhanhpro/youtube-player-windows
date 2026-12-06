'use strict';
/**
 * UX.9a — Mức dùng lệnh + GHIM ra ngoài (LOGIC THUẦN, không DOM/Electron/đĩa; dùng chung cho main/store.js và dashboard.js).
 * Lưu ở `Settings.uiUsage` — tuỳ chọn của MÁY NÀY: KHÔNG đi theo file Dự án, KHÔNG bị «Về mặc định» đụng (KEPT ở settingsreset.js),
 * KHÔNG gửi đi đâu (không có đường từ điện thoại/remote). Chỉ lưu id lệnh + số lần bấm, không lưu nội dung gì của người dùng.
 *
 * state = { on:boolean (có hiện gợi ý ghim), pins:[id] (thứ tự ghim, ≤ PIN_MAX), counts:{id:n}, hinted:[id] (đã gợi ý rồi, mỗi lệnh một lần), since:ISO|null }
 *   normalize(raw)                       -> state hợp lệ (giá trị lạ -> mặc định, không ném lỗi — R4)
 *   bump(state, id, now?)                -> state mới (+1 lần dùng; id sai dạng thì không đổi)
 *   pinCheck(cmd, opts)                  -> null (ghim được) | 'unknown'|'tier1'|'danger'|'mode'|'context'   opts.hidden(id) = lệnh phụ thuộc ngữ cảnh
 *   pin(state, id, reg, opts)            -> { ok, state, reason? }  reason: unknown|tier1|danger|mode|context|already|full
 *   unpin(state, id) · isPinned(state, id) · togglePin(state, id, reg, opts)
 *   pinned(state, reg, mode)             -> [cmd] theo thứ tự ghim, chỉ lệnh còn đăng ký và hợp chế độ (KARAOKE: luôn rỗng — R15)
 *   suggest(state, reg, opts)            -> { cmd, count } | null   lệnh Tầng 2/3 dùng ≥ THRESHOLD lần, chưa ghim, chưa từng gợi ý; còn chỗ ghim
 *   dismiss(state, id)                   -> đánh dấu đã gợi ý (một lần) · setOn(state, on) · clearStats(state) (xoá đếm + «đã gợi ý», GIỮ ghim)
 *   top(state, reg, n)                   -> [{ cmd, count }] dùng nhiều nhất · shortLabel(label) · hintText(cmd, count)
 *   menuFor(state, cmd, reg, mode, opts) -> null | { action:'pin'|'unpin', label, disabled?, why? }  (mục menu chuột phải — UX.9b)
 * reg = sổ lệnh UX.1 (renderer/commands.js): cần reg.get(id) và reg.list({mode}).
 */
(function (root) {
  const THRESHOLD = 8, PIN_MAX = 5, MAX_KEYS = 300, COUNT_CAP = 99999, MAX_LABEL = 22;
  const ID_OK = /^[a-z0-9][a-z0-9+\-]{0,39}$/;
  const PIN_MODES = ['FULL', 'SMIX'];   // ghim chỉ có ở FULL/SMIX — KARAOKE giữ nguyên giao diện cũ (R15)

  const defaults = () => ({ on: true, pins: [], counts: {}, hinted: [], since: null });
  const okId = id => typeof id === 'string' && ID_OK.test(id);
  const okDate = s => typeof s === 'string' && s.length <= 40 && !Number.isNaN(Date.parse(s));

  function normalize(raw) {
    const o = raw && typeof raw === 'object' && !Array.isArray(raw) ? raw : {}, out = defaults();
    if (typeof o.on === 'boolean') out.on = o.on;
    if (Array.isArray(o.pins)) for (const id of o.pins) if (okId(id) && !out.pins.includes(id) && out.pins.length < PIN_MAX) out.pins.push(id);
    if (o.counts && typeof o.counts === 'object' && !Array.isArray(o.counts)) {
      const rows = [];
      for (const k of Object.keys(o.counts)) { const n = Math.floor(Number(o.counts[k])); if (okId(k) && Number.isFinite(n) && n > 0) rows.push([k, Math.min(n, COUNT_CAP)]); }
      rows.sort((a, b) => b[1] - a[1]);                                         // quá trần thì giữ các lệnh dùng nhiều nhất
      for (const [k, n] of rows.slice(0, MAX_KEYS)) out.counts[k] = n;
    }
    if (Array.isArray(o.hinted)) for (const id of o.hinted) if (okId(id) && !out.hinted.includes(id) && out.hinted.length < MAX_KEYS) out.hinted.push(id);
    if (okDate(o.since)) out.since = new Date(o.since).toISOString();
    return out;
  }

  function bump(state, id, now) {
    const s = normalize(state);
    if (!okId(id)) return s;
    s.counts[id] = Math.min((s.counts[id] || 0) + 1, COUNT_CAP);
    if (!s.since) { const d = now instanceof Date && !Number.isNaN(now.getTime()) ? now : new Date(); s.since = d.toISOString(); }
    return normalize(s);                                                         // chuẩn hoá lại để giữ trần số khoá
  }

  function pinCheck(cmd, opts) {
    if (!cmd || typeof cmd !== 'object') return 'unknown';
    if (cmd.tier === 1) return 'tier1';                                          // đã ở ngoài mặt rồi
    if (cmd.danger || cmd.confirm) return 'danger';                              // R13: việc nguy hiểm/phải hỏi lại không bao giờ ra ngoài mặt
    if (!Array.isArray(cmd.modes) || !PIN_MODES.some(m => cmd.modes.includes(m))) return 'mode';
    if (opts && typeof opts.hidden === 'function' && opts.hidden(cmd.id)) return 'context';   // menu chuột phải của clip, nút phụ của ô tìm bài…
    return null;
  }
  const isPinned = (state, id) => normalize(state).pins.includes(id);

  function pin(state, id, reg, opts) {
    const s = normalize(state);
    const why = pinCheck(reg && typeof reg.get === 'function' ? reg.get(id) : null, opts);
    if (why) return { ok: false, state: s, reason: why };
    if (s.pins.includes(id)) return { ok: false, state: s, reason: 'already' };
    if (s.pins.length >= PIN_MAX) return { ok: false, state: s, reason: 'full' };
    s.pins.push(id);
    return { ok: true, state: s };
  }
  function unpin(state, id) { const s = normalize(state); s.pins = s.pins.filter(p => p !== id); return s; }
  function togglePin(state, id, reg, opts) { return isPinned(state, id) ? { ok: true, state: unpin(state, id), unpinned: true } : pin(state, id, reg, opts); }

  function pinned(state, reg, mode) {
    if (!PIN_MODES.includes(mode) || !reg || typeof reg.get !== 'function') return [];
    return normalize(state).pins.map(id => reg.get(id)).filter(c => c && Array.isArray(c.modes) && c.modes.includes(mode));
  }

  function suggest(state, reg, opts) {
    const s = normalize(state), o = opts || {}, mode = o.mode, thr = Number(o.threshold) > 0 ? Math.floor(Number(o.threshold)) : THRESHOLD;
    if (!s.on || !PIN_MODES.includes(mode) || !reg || typeof reg.list !== 'function' || s.pins.length >= PIN_MAX) return null;
    let best = null;
    for (const cmd of reg.list({ mode })) {
      if (cmd.tier < 2 || s.pins.includes(cmd.id) || s.hinted.includes(cmd.id) || pinCheck(cmd, o)) continue;
      const n = s.counts[cmd.id] || 0;
      if (n >= thr && (!best || n > best.count)) best = { cmd, count: n };
    }
    return best;
  }
  function dismiss(state, id) { const s = normalize(state); if (okId(id) && !s.hinted.includes(id)) s.hinted.push(id); return normalize(s); }
  function setOn(state, on) { const s = normalize(state); if (typeof on === 'boolean') s.on = on; return s; }
  function clearStats(state) { const s = normalize(state); s.counts = {}; s.hinted = []; s.since = null; return s; }

  function top(state, reg, n) {
    const s = normalize(state), lim = n > 0 ? Math.floor(n) : 5;
    return Object.keys(s.counts).map(id => ({ cmd: reg && reg.get ? reg.get(id) : null, count: s.counts[id] })).filter(r => r.cmd)
      .sort((a, b) => b.count - a.count || (a.cmd.id < b.cmd.id ? -1 : 1)).slice(0, lim);
  }

  /** Nhãn gọn cho nút ghim: bỏ phần trong ngoặc, bỏ dấu ▸ ▾ … ở cuối, cắt ở MAX_LABEL ký tự. */
  function shortLabel(label) {
    let t = String(label == null ? '' : label).replace(/\s*[(（][^)）]*[)）]/g, '').replace(/[\s…▸▾⇄.]+$/u, '').replace(/\s+/g, ' ').trim();
    if (!t) t = String(label == null ? '' : label).trim();
    return t.length > MAX_LABEL ? t.slice(0, MAX_LABEL - 1).trimEnd() + '…' : t;
  }
  /** Mục menu chuột phải cho một lệnh: null = không hiện gì (Tầng 1, nguy hiểm, ngữ cảnh, KARAOKE…) · {action:'pin'|'unpin', label, disabled?, why?}. */
  function menuFor(state, cmd, reg, mode, opts) {
    if (!cmd || !PIN_MODES.includes(mode) || !Array.isArray(cmd.modes) || !cmd.modes.includes(mode)) return null;
    const s = normalize(state), name = shortLabel(cmd.label);
    if (s.pins.includes(cmd.id)) return { action: 'unpin', label: 'Bỏ ghim «' + name + '»' };
    if (pinCheck(cmd, opts)) return null;
    if (s.pins.length >= PIN_MAX) return { action: 'pin', label: 'Ghim ra ngoài «' + name + '»', disabled: true, why: 'Đã ghim đủ ' + PIN_MAX + ' nút — bỏ ghim một nút trước' };
    return { action: 'pin', label: 'Ghim ra ngoài «' + name + '»' };
  }
  const hintText = (cmd, count) => 'Bạn dùng «' + shortLabel(cmd && cmd.label) + '» ' + count + ' lần — ghim ra ngoài?';

  const api = { THRESHOLD, PIN_MAX, MAX_KEYS, COUNT_CAP, MAX_LABEL, PIN_MODES, defaults, normalize, bump, pinCheck, pin, unpin, isPinned, togglePin, pinned, suggest, dismiss, setOn, clearStats, top, shortLabel, menuFor, hintText };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.ytpUsage = api;
})(typeof window !== 'undefined' ? window : globalThis);
