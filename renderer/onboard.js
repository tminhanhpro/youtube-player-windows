'use strict';
/**
 * UX.12b-1 — HƯỚNG DẪN LẦN ĐẦU (onboarding): LOGIC THUẦN (không DOM/Electron/đĩa; dùng chung cho main/store.js, main.js và renderer).
 * Chỉ FULL/SMIX, KHÔNG BAO GIỜ ở KARAOKE (R15). Lưu ở `Settings.onboarding` — tuỳ chọn của MÁY NÀY: KHÔNG đi theo file Dự án,
 * KHÔNG bị «Về mặc định» đụng (KEPT ở settingsreset.js), KHÔNG có đường từ điện thoại/remote (R3).
 *
 * state = { v:1, status:null|'pending'|'shown'|'asked'|'finished'|'skipped'|'declined', step:number, at:ISO|null }
 *   null      = chưa từng ghi gì → NGƯỜI DÙNG CŨ (đã có settings.json từ bản trước): hỏi «Xem hướng dẫn mới không?», không ép
 *   'pending' = máy MỚI (main ghi lúc tạo settings.json lần đầu): chạy hướng dẫn khi vào FULL/SMIX lần đầu
 *   'shown' / 'asked' = đã hiện (hướng dẫn / câu hỏi) → từ nay KHÔNG tự hiện lại, kể cả khi tắt app giữa chừng («chỉ hiện một lần»)
 *   'finished' | 'skipped' | 'declined' = kết cục
 *
 *   normalize(raw)                -> state hợp lệ (giá trị lạ -> mặc định, không ném lỗi — R4)
 *   markFresh(raw)                -> máy mới: status null -> 'pending'; đã có status thì giữ nguyên
 *   decide(state, mode)           -> 'tour' | 'ask' | 'none'  (KARAOKE luôn 'none'; 'KMIX' cũ = SMIX)
 *   begin(state, kind, now?)      -> state mới: 'tour' làm 'pending' -> 'shown'; 'ask' làm null -> 'asked'; còn lại giữ nguyên (xem lại bằng tay không đổi gì)
 *   finish(state, how, step?, now?) -> state mới với how ∈ finished|skipped|declined (how lạ -> không đổi; đã 'finished' thì không bị hạ xuống 'skipped')
 *   canReplay(mode)               -> true ở FULL/SMIX (xem lại ở Cài đặt → Thông tin; KARAOKE không có)
 *   plan(isShown)                 -> các bước hiện được (bước có `target` mà phần tử không hiện thì bỏ qua), đánh số n/of
 *   move(i, dir, len)             -> chỉ số mới; vượt cuối = -1 (xong); lùi quá đầu = 0
 *   hole(rect, pad, vp)           -> khung sáng quanh phần tử được chỉ vào (đệm `pad`, ép trong màn hình); rect rỗng/lạ -> null
 *   place(rect, card, vp, gap)    -> {left, top, side} vị trí thẻ chữ: dưới phần tử, không đủ chỗ thì trên, rồi bên cạnh; không có phần tử = giữa màn hình; luôn nằm trong màn hình
 */
(function (root) {
  const STATUSES = Object.freeze(['pending', 'shown', 'asked', 'finished', 'skipped', 'declined']);
  const HOW = Object.freeze(['finished', 'skipped', 'declined']);
  const MODES = Object.freeze(['FULL', 'SMIX']);
  const MAX_STEP = 20;

  /** 5 bước (bản phác UX.0b): chọn chế độ · hàng khẩn cấp · GO + Kịch Bản · ngăn Chuẩn bị + Kiểm trước giờ G · Ctrl+Shift+P. `target` = bộ chọn CSS của phần tử được chỉ vào (null = giữa màn hình). */
  const STEPS = Object.freeze([
    Object.freeze({ id: 'mode', target: '#modeBtn', title: 'Chọn chế độ làm việc', text: 'KARAOKE giữ nguyên như cũ. FULL thêm Bàn LED và lưới clip, SMIX thêm nhiều lớp chồng nhau. Đổi chế độ bất cứ lúc nào ở nút này — nhạc không bị ngắt.' }),
    Object.freeze({ id: 'show', target: '#showBar', alt: Object.freeze({ target: '#cmdBar', title: 'Lệnh sân khấu', text: 'Mở LED, Màn chờ, Tắt LED… nằm ngay trên thanh trên, bấm một lần là chạy.' }), title: 'Hàng lệnh khẩn cấp', text: 'BLACKOUT, MÀN CHỜ, FTB, REPLAY, CỔ VŨ… chỉ một cú bấm, không hỏi lại. Bấm BLACKOUT lần nữa là trở về đúng hình trước đó.' }),
    Object.freeze({ id: 'go', target: '#goBar', alt: Object.freeze({ target: '#cmdMore', title: 'Nút GO và Kịch Bản', text: 'Bấm «Thêm» → «Hiện dải Kịch bản GO · Ghim». Chọn một Kịch Bản rồi bấm GO để chạy từng lá bài theo thứ tự buổi tiệc.' }), title: 'Nút GO và Kịch Bản', text: 'Chọn một Kịch Bản (danh sách các việc theo buổi tiệc), rồi bấm GO hoặc phím Enter để chạy từng lá bài. Ô «TIẾP THEO» cho biết lá sắp chạy.' }),
    Object.freeze({ id: 'prep', target: '#prepBtn', title: 'Ngăn CHUẨN BỊ', text: 'Việc làm trước giờ diễn nằm ở đây: soạn mẫu, tải sẵn bài, test pattern và «Kiểm tra trước khi diễn» (màn Output, file thiếu, mạng, ổ đĩa, âm lượng…).' }),
    Object.freeze({ id: 'palette', target: null, title: 'Tìm lệnh nhanh', text: 'Nhấn Ctrl+Shift+P rồi gõ tên lệnh, không cần dấu: «black», «replay», «mau cuoi», «tai san»… Lệnh nguy hiểm vẫn hỏi lại trước khi chạy.' })
  ]);

  const ASK = Object.freeze({ title: 'Xem hướng dẫn giao diện mới?', text: 'Bản này sắp xếp lại nút: lệnh khẩn cấp ở ngoài, việc chuẩn bị gom vào ngăn CHUẨN BỊ, thêm nút GO. Xem nhanh 5 bước (khoảng 1 phút)? Bạn luôn xem lại được ở Cài đặt → Thông tin.', yes: 'Xem hướng dẫn', no: 'Để sau — không hỏi lại' });

  const normMode = m => (m === 'KMIX' ? 'SMIX' : (m === 'KARAOKE' || m === 'FULL' || m === 'SMIX' ? m : null));
  const defaults = () => ({ v: 1, status: null, step: 0, at: null });
  const isoOrNull = v => { if (typeof v !== 'string' || !v) return null; const t = Date.parse(v); return Number.isFinite(t) ? new Date(t).toISOString() : null; };

  function normalize(raw) {
    const o = raw && typeof raw === 'object' && !Array.isArray(raw) ? raw : {};
    const status = typeof o.status === 'string' && STATUSES.includes(o.status) ? o.status : null;
    let step = Number(o.step); step = Number.isFinite(step) ? Math.min(MAX_STEP, Math.max(0, Math.floor(step))) : 0;
    return { v: 1, status, step: status ? step : 0, at: status ? isoOrNull(o.at) : null };
  }
  function markFresh(raw, now) {
    const s = normalize(raw);
    return s.status ? s : { v: 1, status: 'pending', step: 0, at: stamp(now) };
  }
  const stamp = now => { const d = now instanceof Date ? now : new Date(); return Number.isFinite(d.getTime()) ? d.toISOString() : null; };

  function decide(state, mode) {
    const m = normMode(mode);
    if (!m || !MODES.includes(m)) return 'none';             // KARAOKE (R15) và chế độ lạ: không bao giờ hiện
    const s = normalize(state);
    if (s.status === 'pending') return 'tour';
    if (s.status === null) return 'ask';
    return 'none';
  }
  function begin(state, kind, now) {
    const s = normalize(state);
    if (kind === 'tour' && s.status === 'pending') return Object.assign(s, { status: 'shown', step: 0, at: stamp(now) });
    if (kind === 'ask' && s.status === null) return Object.assign(s, { status: 'asked', step: 0, at: stamp(now) });
    return s;
  }
  function finish(state, how, step, now) {
    const s = normalize(state);
    if (!HOW.includes(how)) return s;
    let n = Number(step); n = Number.isFinite(n) ? Math.min(MAX_STEP, Math.max(0, Math.floor(n))) : s.step;
    if (s.status === 'finished') return s;                     // xem lại rồi bỏ qua không làm mất «đã xem xong»
    if (how === 'declined' && s.status !== 'asked' && s.status !== null) return s;   // «Để sau» chỉ hợp lệ với câu hỏi
    return { v: 1, status: how, step: n, at: stamp(now) };
  }
  const canReplay = mode => { const m = normMode(mode); return m === 'FULL' || m === 'SMIX'; };

  function plan(isShown) {
    const ok = typeof isShown === 'function' ? isShown : () => true;
    // S11.7e: khung Console ẩn hàng cũ → chỉ vào chỗ thay thế (`alt`) với chữ khớp chỗ đó
    const out = STEPS.map(st => (!st.target || ok(st.target) ? st : st.alt && ok(st.alt.target) ? Object.assign({}, st, st.alt) : null)).filter(Boolean);
    return out.map((st, i) => Object.assign({}, st, { n: i + 1, of: out.length }));
  }
  function move(i, dir, len) {
    const L = Math.max(0, Math.floor(Number(len) || 0)), at = Math.floor(Number(i) || 0);
    if (!L) return -1;
    const to = at + (dir < 0 ? -1 : 1);
    if (to >= L) return -1;
    return Math.max(0, to);
  }

  const num = (v, d) => { const n = Number(v); return Number.isFinite(n) ? n : (d || 0); };
  const vpOf = vp => ({ w: Math.max(0, num(vp && vp.w)), h: Math.max(0, num(vp && vp.h)) });
  const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
  function rectOf(r) {
    if (!r || typeof r !== 'object') return null;
    const l = num(r.left, num(r.x)), t = num(r.top, num(r.y)), w = num(r.width), h = num(r.height);
    return w > 0 && h > 0 ? { l, t, w, h } : null;
  }
  function hole(rect, pad, vp) {
    const r = rectOf(rect), V = vpOf(vp), p = Math.max(0, num(pad, 6));
    if (!r || !V.w || !V.h) return null;
    const l = clamp(r.l - p, 0, V.w), t = clamp(r.t - p, 0, V.h);
    const rr = clamp(r.l + r.w + p, 0, V.w), bb = clamp(r.t + r.h + p, 0, V.h);
    return rr > l && bb > t ? { left: Math.round(l), top: Math.round(t), width: Math.round(rr - l), height: Math.round(bb - t) } : null;
  }
  function place(rect, card, vp, gap) {
    const V = vpOf(vp), g = Math.max(0, num(gap, 14)), M = 8;
    const cw = Math.min(Math.max(0, num(card && card.w)), V.w), ch = Math.min(Math.max(0, num(card && card.h)), V.h);
    const mid = () => ({ left: Math.round((V.w - cw) / 2), top: Math.round((V.h - ch) / 2), side: 'center' });
    const r = rectOf(rect); if (!r) return mid();
    const cx = clamp(r.l + r.w / 2 - cw / 2, M, Math.max(M, V.w - cw - M));
    if (r.t + r.h + g + ch <= V.h - M) return { left: Math.round(cx), top: Math.round(r.t + r.h + g), side: 'below' };
    if (r.t - g - ch >= M) return { left: Math.round(cx), top: Math.round(r.t - g - ch), side: 'above' };
    const top = clamp(r.t, M, Math.max(M, V.h - ch - M));
    if (r.l + r.w + g + cw <= V.w - M) return { left: Math.round(r.l + r.w + g), top: Math.round(top), side: 'right' };
    if (r.l - g - cw >= M) return { left: Math.round(r.l - g - cw), top: Math.round(top), side: 'left' };
    return mid();
  }

  const api = { STATUSES, HOW, MODES, STEPS, ASK, MAX_STEP, defaults, normalize, markFresh, decide, begin, finish, canReplay, plan, move, hole, place };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.ytpOnboard = api;
})(typeof window !== 'undefined' ? window : globalThis);
