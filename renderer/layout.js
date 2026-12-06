'use strict';
/**
 * UX.10a — BỐ CỤC (LOGIC THUẦN, không DOM/Electron/đĩa; dùng chung cho main/store.js, dashboard.js và Cài đặt).
 * Lưu ở `Settings.uiLayout` — tuỳ chọn của MÁY NÀY, theo từng chế độ (FULL, SMIX): KHÔNG đi theo file Dự án,
 * KHÔNG bị «Về mặc định» đụng (KEPT ở settingsreset.js). KARAOKE KHÔNG BAO GIỜ có bố cục riêng (R15): mọi hàm trả mặc định/không làm gì.
 *
 * Mọi kích thước tính theo «điểm thiết kế» (khung 1920 px, 1rem = 16 px — cùng thước với dashboard.src.css), nên co giãn theo cửa sổ như phần còn lại.
 * slot = { qc: cột Playlist (Hàng đợi) thu gọn, qw: bề rộng Hàng đợi | null, rw: bề rộng khối bên phải | null, cr: cao ô lưới clip | null,
 *          pw: bề rộng khung Preview của Bàn LED | null, lock: khoá kích thước, preset: id bố cục mẫu đang dùng | null }   (null = mặc định cũ)
 * state = { v:1, FULL: slot, SMIX: slot }
 *   defaults() · normalize(raw)            -> hợp lệ (giá trị lạ -> mặc định, ép khoảng, không ném lỗi — R4)
 *   slotOf(state, mode)                    -> bản sao slot của chế độ (KARAOKE: slot mặc định)
 *   canEdit(state, mode, ctx)              -> { ok, reason? }  reason: mode (KARAOKE) | locked | live (đang ĐANG DIỄN: tự khoá)
 *   edit(state, mode, patch, ctx)          -> { ok, state, reason? }  patch ⊂ {qc,qw,rw,cr,pw}; đổi tay thì `preset` về null
 *   setLock(state, mode, on)               -> state (khoá/mở khoá luôn được, trừ KARAOKE)
 *   applyPreset(state, mode, id, ctx)      -> { ok, state, preset?, reason? }   reset(state, mode, ctx) -> { ok, state, reason? }
 *   presetList() · presetKey(id)           -> [{id,label,desc,led}] · 'san-khau' -> 'SanKhau' (UX.10c: id nút ngăn CHUẨN BỊ = 'prepPreset' + presetKey)
 *   clampQ(qw, rw) · clampR(rw) · rwFromX(g) · qwFromX(g) · nudge(v, dir, big) · isDefault(slot)
 *   cssOf(slot)                            -> { qc:boolean, vars:{'--lay-rw'|'--lay-qw'|'--lay-cr'|'--lay-pw': 'N.NNrem'|'N.NNNrem'|'Npx'... | null} }
 */
(function (root) {
  const MODES = ['FULL', 'SMIX'];
  const FRAME_W = 1856, GAP = 16, DEF_RW = 520, DEF_CR = 52, DEF_PW = 160;        // khung 1920 − 2×32 lề; khoảng cách giữa cột; mặc định cũ
  const LIM = { rw: [400, 760], qw: [240, 640], cr: [44, 96], pw: [160, 320], minResults: 520 };
  const STEP = 16, STEP_BIG = 64;
  /** Bố cục mẫu (không đổi bố cục mặc định; `led` = tự mở Bàn LED khi áp ở FULL). */
  const PRESETS = {
    'karaoke-lon': { label: 'Karaoke lớn', desc: 'Cột tìm bài rộng: khối bên phải gọn lại, Hàng đợi vừa phải.', qc: false, qw: 300, rw: 440, cr: null, pw: null, led: false },
    'cuoi': { label: 'Cưới', desc: 'Lưới clip lớn, Hàng đợi thu gọn, Bàn LED mở sẵn.', qc: true, qw: null, rw: 560, cr: 64, pw: null, led: true },
    'san-khau': { label: 'Sân khấu', desc: 'Bàn LED lớn (Preview + ô clip to), Hàng đợi thu gọn.', qc: true, qw: null, rw: 600, cr: 76, pw: 224, led: true }
  };

  const hasPreset = id => typeof id === 'string' && Object.prototype.hasOwnProperty.call(PRESETS, id);   // không tra qua prototype ('__proto__', 'constructor'…)
  const slot = () => ({ qc: false, qw: null, rw: null, cr: null, pw: null, lock: false, preset: null });
  const defaults = () => ({ v: 1, FULL: slot(), SMIX: slot() });
  const num = (x, lo, hi) => { if (typeof x !== 'number' && !(typeof x === 'string' && x.trim() !== '')) return null; const n = Math.round(Number(x)); return Number.isFinite(n) ? Math.min(hi, Math.max(lo, n)) : null; };   // chỉ nhận số / chuỗi số (mảng rỗng, true, {} … không phải số 0)
  const isObj = o => o && typeof o === 'object' && !Array.isArray(o);
  const clampR = rw => num(rw, LIM.rw[0], LIM.rw[1]);
  /** Bề rộng Hàng đợi tối đa để cột tìm bài (results) còn ≥ minResults khi khối phải rộng `rw`. */
  const maxQ = rw => Math.min(LIM.qw[1], FRAME_W - GAP - (clampR(rw === null || rw === undefined ? DEF_RW : rw)) - GAP - LIM.minResults);
  const clampQ = (qw, rw) => { const n = num(qw, LIM.qw[0], LIM.qw[1]); return n === null ? null : Math.min(n, Math.max(LIM.qw[0], maxQ(rw))); };

  function normSlot(raw) {
    const o = isObj(raw) ? raw : {}, s = slot();
    s.qc = o.qc === true; s.lock = o.lock === true;
    s.rw = o.rw === null || o.rw === undefined ? null : clampR(o.rw);
    s.qw = o.qw === null || o.qw === undefined ? null : clampQ(o.qw, s.rw);
    s.cr = o.cr === null || o.cr === undefined ? null : num(o.cr, LIM.cr[0], LIM.cr[1]);
    s.pw = o.pw === null || o.pw === undefined ? null : num(o.pw, LIM.pw[0], LIM.pw[1]);
    s.preset = hasPreset(o.preset) ? o.preset : null;
    return s;
  }
  function normalize(raw) { const o = isObj(raw) ? raw : {}, out = defaults(); for (const m of MODES) out[m] = normSlot(o[m]); return out; }
  const slotOf = (state, mode) => (MODES.includes(mode) ? normalize(state)[mode] : slot());

  function canEdit(state, mode, ctx) {
    if (!MODES.includes(mode)) return { ok: false, reason: 'mode' };
    if (ctx && ctx.live === true) return { ok: false, reason: 'live' };
    if (slotOf(state, mode).lock) return { ok: false, reason: 'locked' };
    return { ok: true };
  }
  function edit(state, mode, patch, ctx) {
    const st = normalize(state), c = canEdit(st, mode, ctx); if (!c.ok) return { ok: false, state: st, reason: c.reason };
    const s = st[mode], p = isObj(patch) ? patch : {};
    if (typeof p.qc === 'boolean') s.qc = p.qc;
    if ('rw' in p) s.rw = p.rw === null ? null : (clampR(p.rw) === null ? s.rw : clampR(p.rw));
    if ('qw' in p) s.qw = p.qw === null ? null : (clampQ(p.qw, s.rw) === null ? s.qw : clampQ(p.qw, s.rw));
    if ('cr' in p) s.cr = p.cr === null ? null : (num(p.cr, LIM.cr[0], LIM.cr[1]) === null ? s.cr : num(p.cr, LIM.cr[0], LIM.cr[1]));
    if ('pw' in p) s.pw = p.pw === null ? null : (num(p.pw, LIM.pw[0], LIM.pw[1]) === null ? s.pw : num(p.pw, LIM.pw[0], LIM.pw[1]));
    if (s.qw !== null) s.qw = clampQ(s.qw, s.rw);                       // đổi rw làm qw vượt trần thì kéo qw xuống
    s.preset = null;                                                    // chỉnh tay = không còn là bố cục mẫu nguyên bản
    return { ok: true, state: st };
  }
  function setLock(state, mode, on) { const st = normalize(state); if (MODES.includes(mode)) st[mode].lock = on === true; return st; }
  function applyPreset(state, mode, id, ctx) {
    const st = normalize(state), c = canEdit(st, mode, ctx); if (!c.ok) return { ok: false, state: st, reason: c.reason };
    if (!hasPreset(id)) return { ok: false, state: st, reason: 'unknown' };
    const p = PRESETS[id]; if (!p) return { ok: false, state: st, reason: 'unknown' };
    const s = st[mode]; s.qc = p.qc; s.qw = p.qw; s.rw = p.rw; s.cr = p.cr; s.pw = p.pw; s.preset = id; s.qw = s.qw === null ? null : clampQ(s.qw, s.rw);
    return { ok: true, state: st, preset: Object.assign({ id }, p) };
  }
  function reset(state, mode, ctx) {
    const st = normalize(state), c = canEdit(st, mode, ctx); if (!c.ok) return { ok: false, state: st, reason: c.reason };
    st[mode] = slot(); return { ok: true, state: st };
  }
  const isDefault = s => { const n = normSlot(s); return !n.qc && n.qw === null && n.rw === null && n.cr === null && n.pw === null && !n.preset; };

  // ---- hình học kéo thanh chia (px màn hình -> điểm thiết kế). remPx = font-size gốc (1rem), g.x = toạ độ con trỏ.
  const toDesign = (px, remPx) => (remPx > 0 ? (px * 16) / remPx : NaN);
  /** Kéo thanh chia giữa phần giữa và khối phải: khối phải rộng = (mép phải khung − con trỏ − nửa khoảng cách). */
  function rwFromX(g) { const v = toDesign(g.bodyRight - g.x, g.remPx) - GAP / 2; return Number.isFinite(v) ? clampR(v) : null; }
  /** Kéo thanh chia giữa cột tìm bài và Hàng đợi: Hàng đợi rộng = (mép phải khung giữa − con trỏ − nửa khoảng cách). */
  function qwFromX(g, rw) { const v = toDesign(g.centerRight - g.x, g.remPx) - GAP / 2; return Number.isFinite(v) ? clampQ(v, rw) : null; }
  const nudge = (v, dir, big) => (Number(v) || 0) + (dir < 0 ? -1 : 1) * (big ? STEP_BIG : STEP);

  const rem = v => (Math.round((v / 16) * 10000) / 10000) + 'rem';
  function cssOf(s) {
    const n = normSlot(s);
    return { qc: n.qc, vars: { '--lay-rw': n.rw === null ? null : rem(n.rw), '--lay-qw': n.qw === null ? null : rem(n.qw), '--lay-cr': n.cr === null ? null : rem(n.cr), '--lay-pw': n.pw === null ? null : rem(n.pw) } };
  }

  /** UX.10c — danh sách bố cục mẫu cho nút/menu: [{id,label,desc,led}] (thứ tự cố định). */
  const presetList = () => Object.keys(PRESETS).map(id => ({ id, label: PRESETS[id].label, desc: PRESETS[id].desc, led: PRESETS[id].led === true }));
  /** Tên rút gọn id → hậu tố id nút/lệnh: 'san-khau' → 'San-khau'… dùng cho id phần tử (prepPreset + CamelCase). */
  const presetKey = id => String(id).split('-').map(x => x.charAt(0).toUpperCase() + x.slice(1)).join('');

  const api = { MODES, FRAME_W, GAP, DEF_RW, DEF_CR, DEF_PW, LIM, STEP, STEP_BIG, PRESETS, presetList, presetKey, defaults, normalize, slotOf, canEdit, edit, setLock, applyPreset, reset, isDefault, clampQ, clampR, maxQ, rwFromX, qwFromX, nudge, cssOf };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.ytpLayout = api;
})(typeof window !== 'undefined' ? window : globalThis);
