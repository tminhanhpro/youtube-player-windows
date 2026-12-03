'use strict';
/**
 * GĐ17.6 — Logic thuần của cửa sổ Map LED (không DOM, test được bằng node). Cùng luật với main/outputs.js
 * (vùng ≥ 16 px, nằm trong canvas, số nguyên) nhưng thêm phần chỉ cần khi SOẠN: dời/đổi cỡ theo chuột và phím, hít mép (snap), vùng mới, tên/id mới.
 *   ytpMapLed.moveZone(z, dx, dy, size)              dời, giữ cỡ, kẹp trong canvas
 *   ytpMapLed.resizeZone(z, 'se', dx, dy, size)      kéo một mép/góc ('n','s','e','w','ne','nw','se','sw'), tối thiểu MIN_ZONE
 *   ytpMapLed.snapTargets(zones, exceptId, size)     các đường mép để hít vào (mép canvas + mép các vùng khác)
 *   ytpMapLed.snapMove(r, targets, thr) / snapResize(r, handle, targets, thr, size)
 *   ytpMapLed.newZone(zones, size) / newZoneId(zones) / newMapId(maps, rnd) / newMapName(maps)
 *   ytpMapLed.keyStep(key, shift, alt)               phím mũi tên -> { dx, dy, resize }
 */
(function (root) {
  const MIN_ZONE = 16, MAX_ZONES = 12, MAX_MAPS = 10, NAME_MAX = 30;
  const CANVAS_MIN = 16, CANVAS_MAX_W = 16384, CANVAS_MAX_H = 8192, CANVAS_MAX_AREA = 7680 * 4320;
  const ID_OK = /^[A-Za-z0-9_-]{1,24}$/;

  const num = v => (typeof v === 'number' ? v : typeof v === 'string' && v.trim() !== '' ? Number(v) : NaN);
  const clampInt = (v, lo, hi) => Math.max(lo, Math.min(hi, Math.round(v)));

  /** Cỡ canvas W×H -> { w, h } hợp lệ hoặc null nếu không phải số (giống outputs.normSize). */
  function normSize(w, h) {
    w = num(w); h = num(h);
    if (!Number.isFinite(w) || !Number.isFinite(h)) return null;
    w = clampInt(w, CANVAS_MIN, CANVAS_MAX_W); h = clampInt(h, CANVAS_MIN, CANVAS_MAX_H);
    if (w * h > CANVAS_MAX_AREA) { const k = Math.sqrt(CANVAS_MAX_AREA / (w * h)); w = Math.max(CANVAS_MIN, Math.floor(w * k)); h = Math.max(CANVAS_MIN, Math.floor(h * k)); }
    return { w, h };
  }
  /** Kéo vùng vào canvas: giữ cỡ, chỉ dời; cỡ quá lớn thì thu, quá nhỏ thì nâng lên MIN_ZONE (giống outputs.clampZone). */
  function clampZone(z, size) {
    const w = clampInt(z.w, MIN_ZONE, size.w), h = clampInt(z.h, MIN_ZONE, size.h);
    return { ...z, w, h, x: clampInt(z.x, 0, size.w - w), y: clampInt(z.y, 0, size.h - h) };
  }
  const overlaps = (a, b) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
  function overlapPairs(zones) {
    const out = [];
    for (let i = 0; i < zones.length; i++) for (let j = i + 1; j < zones.length; j++) if (overlaps(zones[i], zones[j])) out.push([zones[i].id, zones[j].id]);
    return out;
  }

  // ---------------------------------------------------------------- dời / đổi cỡ
  /** Dời vùng theo (dx, dy) điểm ảnh canvas, giữ cỡ, không ra ngoài canvas. */
  function moveZone(z, dx, dy, size) {
    return clampZone({ ...z, x: Math.round(z.x + dx), y: Math.round(z.y + dy) }, size);
  }
  /** Kéo mép/góc `handle` (chuỗi con của 'nsew', ví dụ 'se', 'w') theo (dx, dy). Mép đối diện đứng yên; cạnh không nhỏ hơn MIN_ZONE, không ra ngoài canvas. */
  function resizeZone(z, handle, dx, dy, size) {
    const h = String(handle || '');
    let l = z.x, t = z.y, r = z.x + z.w, b = z.y + z.h;
    if (h.includes('w')) l = clampInt(l + dx, 0, r - MIN_ZONE);
    if (h.includes('e')) r = clampInt(r + dx, l + MIN_ZONE, size.w);
    if (h.includes('n')) t = clampInt(t + dy, 0, b - MIN_ZONE);
    if (h.includes('s')) b = clampInt(b + dy, t + MIN_ZONE, size.h);
    return { ...z, x: l, y: t, w: r - l, h: b - t };
  }

  // ---------------------------------------------------------------- hít mép (snap)
  /** Các đường để hít vào: mép canvas + mép (trái/phải, trên/dưới) mọi vùng khác. */
  function snapTargets(zones, exceptId, size) {
    const xs = new Set([0, size.w]), ys = new Set([0, size.h]);
    for (const z of zones || []) { if (z.id === exceptId) continue; xs.add(z.x); xs.add(z.x + z.w); ys.add(z.y); ys.add(z.y + z.h); }
    return { xs: [...xs], ys: [...ys] };
  }
  /** Giá trị gần nhất trong `list` cách `v` không quá `thr`; không có thì null. */
  function nearest(v, list, thr) {
    let best = null, bd = thr + 1e-9;
    for (const t of list) { const d = Math.abs(v - t); if (d < bd) { bd = d; best = t; } }
    return best;
  }
  /** Dời vùng r đã tính: mép trái hoặc phải (trên hoặc dưới) lại gần một đường thì hít vào đường đó. Mép nào gần hơn thắng. */
  function snapMove(r, targets, thr) {
    let x = r.x, y = r.y;
    const l = nearest(r.x, targets.xs, thr), rr = nearest(r.x + r.w, targets.xs, thr);
    if (l != null && (rr == null || Math.abs(r.x - l) <= Math.abs(r.x + r.w - rr))) x = l; else if (rr != null) x = rr - r.w;
    const t = nearest(r.y, targets.ys, thr), bb = nearest(r.y + r.h, targets.ys, thr);
    if (t != null && (bb == null || Math.abs(r.y - t) <= Math.abs(r.y + r.h - bb))) y = t; else if (bb != null) y = bb - r.h;
    return { ...r, x, y };
  }
  /** Chỉ các mép ĐANG kéo mới hít; vẫn giữ MIN_ZONE và trong canvas. */
  function snapResize(r, handle, targets, thr, size) {
    const h = String(handle || '');
    let l = r.x, t = r.y, rt = r.x + r.w, b = r.y + r.h, v;
    if (h.includes('w') && (v = nearest(l, targets.xs, thr)) != null) l = clampInt(v, 0, rt - MIN_ZONE);
    if (h.includes('e') && (v = nearest(rt, targets.xs, thr)) != null) rt = clampInt(v, l + MIN_ZONE, size.w);
    if (h.includes('n') && (v = nearest(t, targets.ys, thr)) != null) t = clampInt(v, 0, b - MIN_ZONE);
    if (h.includes('s') && (v = nearest(b, targets.ys, thr)) != null) b = clampInt(v, t + MIN_ZONE, size.h);
    return { ...r, x: l, y: t, w: rt - l, h: b - t };
  }

  /** Phím mũi tên -> bước: 1 điểm ảnh (Shift = 10); Alt = đổi cỡ thay vì dời. Phím khác -> null. */
  function keyStep(key, shift, alt) {
    const k = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[key];
    if (!k) return null;
    const n = shift ? 10 : 1;
    return { dx: k[0] * n, dy: k[1] * n, resize: !!alt };
  }
  /** Đổi cỡ bằng phím: Alt+→ rộng thêm, Alt+↓ cao thêm (mép trái/trên đứng yên). */
  const resizeByKey = (z, step, size) => resizeZone(z, 'se', step.dx, step.dy, size);

  // ---------------------------------------------------------------- vùng / bản mới
  const cleanName = (v, def) => { const s = typeof v === 'string' ? v.replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, NAME_MAX) : ''; return s || def; };
  /** id vùng chưa dùng: z1, z2, ... */
  function newZoneId(zones) {
    const used = new Set((zones || []).map(z => z.id));
    for (let i = 1; i < 1000; i++) if (!used.has('z' + i)) return 'z' + i;
    return 'z' + Date.now().toString(36).slice(-8);
  }
  /** Vùng mới: 1/4 bề ngang × 1/2 bề cao canvas (tối thiểu MIN_ZONE), xếp bậc thang để không đè hẳn lên vùng cũ. null nếu đã đủ MAX_ZONES. */
  function newZone(zones, size) {
    zones = zones || [];
    if (zones.length >= MAX_ZONES) return null;
    const id = newZoneId(zones), n = zones.length;
    const z = clampZone({ id, name: 'Vùng ' + (n + 1), x: 24 * n, y: 24 * n, w: Math.round(size.w / 4), h: Math.round(size.h / 2) }, size);
    return z;
  }
  /** id Map: m_ + 8 ký tự (≤ 24, đúng ID_OK), không trùng. rnd() cho phép test cố định. */
  function newMapId(maps, rnd) {
    const used = new Set((maps || []).map(m => m.id)), r = typeof rnd === 'function' ? rnd : Math.random;
    for (let i = 0; i < 50; i++) { const id = 'm_' + Math.floor(r() * 36 ** 8).toString(36).padStart(8, '0'); if (!used.has(id)) return id; }
    return 'm_' + Date.now().toString(36).slice(-8);
  }
  /** Tên Map mới chưa dùng: "Cấu hình 1", "Cấu hình 2"... (không phân biệt hoa/thường). */
  function newMapName(maps) {
    const used = new Set((maps || []).map(m => String(m.name).toLowerCase()));
    for (let i = 1; i < 1000; i++) if (!used.has(('Cấu hình ' + i).toLowerCase())) return 'Cấu hình ' + i;
    return 'Cấu hình';
  }
  /** Bản nháp mới: canvas 1920×1080, một vùng toàn canvas. */
  function newDraft(maps, rnd) {
    const size = { w: 1920, h: 1080 };
    return { id: newMapId(maps, rnd), name: newMapName(maps), canvas: size, zones: [{ id: 'z_full', name: 'Toàn màn', x: 0, y: 0, w: size.w, h: size.h }] };
  }
  /** Sao chép sâu một Map thành bản nháp (không dùng chung tham chiếu với dữ liệu từ main). */
  const draftOf = m => ({ id: m.id, name: m.name, canvas: { w: m.canvas.w, h: m.canvas.h }, zones: m.zones.map(z => ({ id: z.id, name: z.name, x: z.x, y: z.y, w: z.w, h: z.h })) });
  /** Đổi cỡ canvas của bản nháp: mọi vùng được kẹp lại cho vừa canvas mới. Cỡ không hợp lệ -> trả lại bản cũ. */
  function resizeCanvas(draft, w, h) {
    const size = normSize(w, h);
    if (!size) return draft;
    return { ...draft, canvas: size, zones: draft.zones.map(z => clampZone(z, size)) };
  }
  /** Chuỗi chuẩn để so hai bản nháp (đã sửa hay chưa). Tên được cắt/gọn như main làm. */
  const canon = d => JSON.stringify({ n: cleanName(d.name, ''), c: [d.canvas.w, d.canvas.h], z: d.zones.map(z => [z.id, cleanName(z.name, z.id), z.x, z.y, z.w, z.h]) });
  /** Hệ số thu phóng để canvas nằm gọn trong khung rộng×cao (chừa lề), tối đa 1,5. */
  function fitScale(availW, availH, size) {
    if (!(availW > 0) || !(availH > 0)) return 0.1;
    return Math.max(0.02, Math.min(1.5, availW / size.w, availH / size.h));
  }

  /** 17.10 — như outputs.cropWarning nhưng chỉ lấy câu cảnh báo (cho bản nháp đang soạn): null nếu vừa/thiếu dữ liệu. */
  function cropText(size, display) {
    const ok = v => v && typeof v === 'object' && Number.isFinite(v.w) && Number.isFinite(v.h) && v.w > 0 && v.h > 0;
    if (!ok(size) || !ok(display)) return null;
    const w = Math.round(size.w), h = Math.round(size.h), dw = Math.round(display.w), dh = Math.round(display.h);
    const cw = Math.max(0, w - dw), ch = Math.max(0, h - dh);
    if (!cw && !ch) return null;
    const parts = []; if (cw) parts.push('bên phải ' + cw + ' điểm ảnh'); if (ch) parts.push('phía dưới ' + ch + ' điểm ảnh');
    return 'Canvas ' + w + ' × ' + h + ' lớn hơn màn LED ' + dw + ' × ' + dh + ': ' + parts.join(' và ') + ' nằm ngoài màn nên bị cắt, bộ xử lý LED không nhận được. Giảm canvas xuống không quá ' + dw + ' × ' + dh + ' hoặc kiểm tra lại độ phân giải màn LED trong Windows.';
  }

  const api = {
    MIN_ZONE, MAX_ZONES, MAX_MAPS, NAME_MAX, ID_OK,
    normSize, clampZone, overlaps, overlapPairs, moveZone, resizeZone, snapTargets, snapMove, snapResize, keyStep, resizeByKey,
    newZoneId, newZone, newMapId, newMapName, newDraft, draftOf, resizeCanvas, canon, fitScale, cleanName, cropText
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.ytpMapLed = api;
})(typeof window !== 'undefined' ? window : globalThis);
