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
 *   ytpMapLed.splitZones(kind, size, opts) / applySplit(draft, kind, opts)   U7.2: chia nhanh Cánh–Giữa–Cánh · Trái–Phải · Dải chữ dưới · Lưới cột × hàng
 *   ytpMapLed.alignZones / distributeZones / moveGroup / pickRect / bbox      U7.3.b: căn, phân bố đều, dời nhóm, chọn khung
 *   ytpMapLed.shapeOf(z) / ZONE_SHAPES                U7.4: hình của vùng (rect = mặc định; xem renderer/zoneshape.js)
 *   ytpMapLed.histNew / histPush / histUndo / histRedo / snapOf / snapParse     U7.3.b: Hoàn tác / Làm lại
 */
(function (root) {
  const ZS = (typeof module !== 'undefined' && module.exports) ? require('./zoneshape') : root.sledZoneShape;   // U7.4: hình của vùng
  const shapeOf = z => (ZS && z ? ZS.normShape(z.shape) : 'rect');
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
  /** U7.8 — chế độ nội dung: 'zones' Theo vùng (mặc định, không ghi) · 'span' Trải dài (cùng luật main/outputs.js). */
  const CONTENT_MODES = [{ id: 'zones', name: 'Theo vùng' }, { id: 'span', name: 'Trải dài' }];
  const normContent = v => (v === 'span' ? 'span' : 'zones');
  /** Đặt chế độ nội dung cho bản nháp (trả bản mới; 'zones' = bỏ khoá content). */
  const withContent = (d, v) => { const o = { ...d }; if (normContent(v) === 'span') o.content = 'span'; else delete o.content; return o; };
  const draftOf = m => Object.assign(({ id: m.id, name: m.name, canvas: { w: m.canvas.w, h: m.canvas.h }, zones: m.zones.map(z => (shapeOf(z) === 'rect' ? { id: z.id, name: z.name, x: z.x, y: z.y, w: z.w, h: z.h } : { id: z.id, name: z.name, x: z.x, y: z.y, w: z.w, h: z.h, shape: shapeOf(z) })) }), m.content === 'span' ? { content: 'span' } : {});
  /** Đổi cỡ canvas của bản nháp: mọi vùng được kẹp lại cho vừa canvas mới. Cỡ không hợp lệ -> trả lại bản cũ. */
  function resizeCanvas(draft, w, h) {
    const size = normSize(w, h);
    if (!size) return draft;
    return { ...draft, canvas: size, zones: draft.zones.map(z => clampZone(z, size)) };
  }
  /** Chuỗi chuẩn để so hai bản nháp (đã sửa hay chưa). Tên được cắt/gọn như main làm. */
  const canon = d => JSON.stringify({ n: cleanName(d.name, ''), c: [d.canvas.w, d.canvas.h], z: d.zones.map(z => (shapeOf(z) === 'rect' ? [z.id, cleanName(z.name, z.id), z.x, z.y, z.w, z.h] : [z.id, cleanName(z.name, z.id), z.x, z.y, z.w, z.h, shapeOf(z)])), ...(d.content === 'span' ? { k: 'span' } : {}) });
  /** Hệ số thu phóng để canvas nằm gọn trong khung rộng×cao (chừa lề), tối đa 1,5. */
  function fitScale(availW, availH, size) {
    if (!(availW > 0) || !(availH > 0)) return 0.1;
    return Math.max(0.02, Math.min(1.5, availW / size.w, availH / size.h));
  }

  // ---------------------------------------------------------------- U7.2 — bộ chia nhanh
  /** Các kiểu chia nhanh: Cánh–Giữa–Cánh · Trái–Phải · Dải chữ dưới · Lưới cột × hàng. */
  const SPLIT_KINDS = Object.freeze(['wings', 'lr', 'bottom', 'grid']);
  const SPLIT_DEFAULTS = Object.freeze({ wing: 0.2, left: 0.5, band: 0.15 });
  const fracIn = (v, def, lo, hi) => { const n = num(v); return Number.isFinite(n) ? Math.max(lo, Math.min(hi, n)) : def; };
  /** Mốc chia đều `total` điểm ảnh thành `parts` phần: [0, ..., total]. Phần dư rải đều nên các phần lệch nhau tối đa 1 px và khít kín. */
  const cuts = (total, parts) => Array.from({ length: parts + 1 }, (_, i) => Math.round(i * total / parts));
  /** Vùng nằm trong canvas, id z1..zn. `list` = [[tên, x, y, w, h], ...]. Có cạnh < MIN_ZONE -> null. */
  function zonesOf(list) {
    const out = list.map((q, i) => ({ id: 'z' + (i + 1), name: q[0], x: q[1], y: q[2], w: q[3], h: q[4] }));
    return out.every(z => z.w >= MIN_ZONE && z.h >= MIN_ZONE) ? out : null;
  }
  /**
   * Chia canvas thành các vùng KHÍT KÍN, không chồng nhau (tổng diện tích = canvas).
   *   splitZones('wings',  size, { wing: 0.2 })        3 vùng: Cánh trái | Giữa | Cánh phải, mỗi cánh `wing` bề ngang (5%…45%)
   *   splitZones('lr',     size, { left: 0.5 })        2 vùng: Trái | Phải, Trái chiếm `left` (10%…90%)
   *   splitZones('bottom', size, { band: 0.15 })       2 vùng: Hình chính (trên) + Dải chữ (dưới, `band` bề cao, 5%…50%)
   *   splitZones('grid',   size, { cols, rows })       cols × rows ô (số nguyên ≥ 1), tổng ≤ MAX_ZONES, đánh tên "Ô hàng.cột"
   * Trả { ok, zones, error }: error 'KIND' (kiểu lạ) | 'SIZE' (canvas hỏng) | 'BAD' (cột/hàng không phải số nguyên ≥ 1) | 'TOO_MANY' (quá MAX_ZONES) | 'SMALL' (có vùng < MIN_ZONE).
   */
  function splitZones(kind, size, opts) {
    const fail = error => ({ ok: false, zones: [], error });
    const sz = size && normSize(size.w, size.h);
    if (!SPLIT_KINDS.includes(kind)) return fail('KIND');
    if (!sz) return fail('SIZE');
    const o = opts && typeof opts === 'object' ? opts : {};
    let list;
    if (kind === 'wings') {
      const wing = Math.max(MIN_ZONE, Math.round(sz.w * fracIn(o.wing, SPLIT_DEFAULTS.wing, 0.05, 0.45))), mid = sz.w - 2 * wing;
      list = [['Cánh trái', 0, 0, wing, sz.h], ['Giữa', wing, 0, mid, sz.h], ['Cánh phải', wing + mid, 0, wing, sz.h]];
    } else if (kind === 'lr') {
      const l = Math.max(MIN_ZONE, Math.round(sz.w * fracIn(o.left, SPLIT_DEFAULTS.left, 0.1, 0.9)));
      list = [['Trái', 0, 0, l, sz.h], ['Phải', l, 0, sz.w - l, sz.h]];
    } else if (kind === 'bottom') {
      const band = Math.max(MIN_ZONE, Math.round(sz.h * fracIn(o.band, SPLIT_DEFAULTS.band, 0.05, 0.5))), top = sz.h - band;
      list = [['Hình chính', 0, 0, sz.w, top], ['Dải chữ', 0, top, sz.w, band]];
    } else {
      const cols = num(o.cols), rows = num(o.rows);
      if (!Number.isInteger(cols) || !Number.isInteger(rows) || cols < 1 || rows < 1) return fail('BAD');
      if (cols * rows > MAX_ZONES) return fail('TOO_MANY');
      const xs = cuts(sz.w, cols), ys = cuts(sz.h, rows);
      list = [];
      for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) list.push(['Ô ' + (r + 1) + '.' + (c + 1), xs[c], ys[r], xs[c + 1] - xs[c], ys[r + 1] - ys[r]]);
    }
    const zones = zonesOf(list);
    return zones ? { ok: true, zones, error: null } : fail('SMALL');
  }
  /** Bản nháp chỉ có một vùng phủ kín canvas (chưa vẽ gì): chia nhanh không làm mất công sức nên không cần hỏi lại. */
  const isPristine = d => !!d && d.zones.length === 1 && d.zones[0].x === 0 && d.zones[0].y === 0 && d.zones[0].w === d.canvas.w && d.zones[0].h === d.canvas.h;
  /** Thay toàn bộ vùng của bản nháp bằng kết quả chia nhanh; canvas, tên, id Map giữ nguyên. Lỗi thì trả lại đúng bản cũ. */
  function applySplit(draft, kind, opts) {
    const r = splitZones(kind, draft.canvas, opts);
    return r.ok ? { ok: true, draft: { ...draft, zones: r.zones }, error: null } : { ok: false, draft, error: r.error };
  }
  /** Câu báo lỗi chia nhanh cho người dùng. */
  function splitError(code) {
    return ({
      KIND: 'Kiểu chia không hợp lệ.', SIZE: 'Cỡ canvas không hợp lệ.', BAD: 'Cột và hàng phải là số nguyên từ 1 trở lên.',
      TOO_MANY: 'Cột × hàng không được quá ' + MAX_ZONES + ' vùng.', SMALL: 'Canvas quá nhỏ để chia: mỗi vùng phải từ ' + MIN_ZONE + ' điểm ảnh mỗi cạnh.'
    })[code] || 'Không chia được.';
  }

  // ---------------------------------------------------------------- U7.3.a — công cụ xem: zoom, thước, lưới
  /** Mức phóng to/thu nhỏ có sẵn (% so với điểm ảnh thật; 100 = 1:1). */
  const ZOOM_LEVELS = Object.freeze([10, 25, 50, 75, 100, 150, 200, 300, 400, 800]);
  const MAX_VIEW_PX = 32000;                    // cạnh dài nhất của khung xem (CSS px): trình duyệt vẽ canvas 8K ở 800% vẫn ổn
  const GRID_STEPS = Object.freeze([0, 8, 16, 32]);   // 0 = tắt lưới
  const RULER_STEPS = Object.freeze([1, 2, 5, 10, 20, 50, 100, 200, 500, 1000, 2000, 5000]);
  /** Trần zoom (%) cho canvas này: không quá 800% và khung xem không dài quá MAX_VIEW_PX. */
  const zoomMax = size => Math.max(10, Math.min(800, Math.floor(MAX_VIEW_PX * 100 / Math.max(1, size.w, size.h))));
  /** Zoom (%) hợp lệ: số nguyên 10…trần của canvas; không phải số thì 100. */
  function clampZoom(pct, size) {
    const n = num(pct);
    return Number.isFinite(n) ? clampInt(n, 10, zoomMax(size)) : 100;
  }
  /** Bấm + (dir > 0) hoặc − (dir < 0): mức có sẵn kế tiếp so với `curPct`; hết mức thì giữ mức cuối. */
  function zoomStep(curPct, dir, size) {
    const lv = ZOOM_LEVELS.filter(v => v <= zoomMax(size)), cur = Number.isFinite(num(curPct)) ? num(curPct) : 100;
    if (dir > 0) return lv.find(v => v > cur + 0.5) || lv[lv.length - 1];
    const lower = lv.filter(v => v < cur - 0.5); return lower.length ? lower[lower.length - 1] : lv[0];
  }
  /** Lưới hợp lệ: 0 (tắt), 8, 16 hoặc 32; giá trị lạ -> 0. */
  const normGrid = v => (GRID_STEPS.includes(num(v)) ? num(v) : 0);
  /** Bước thước (điểm ảnh canvas) để hai vạch cách nhau ít nhất `minGap` px trên màn hình; k = hệ số zoom (0,1 = 10%…). */
  function rulerStep(k, minGap) {
    const gap = Number.isFinite(num(minGap)) && num(minGap) > 0 ? num(minGap) : 60, kk = Number.isFinite(num(k)) && num(k) > 0 ? num(k) : 1;
    return RULER_STEPS.find(s => s * kk >= gap) || RULER_STEPS[RULER_STEPS.length - 1];
  }
  /** Các vạch thước 0, step, 2·step… ≤ len. */
  function rulerTicks(len, step) {
    const out = [], n = Math.floor(Math.max(0, num(len) || 0) / Math.max(1, step));
    for (let i = 0; i <= n && i <= 2000; i++) out.push(i * step);
    return out;
  }
  const toGrid = (v, step) => Math.round(v / step) * step;
  /** Dời vùng: góc trái-trên làm tròn vào lưới `step`; giữ cỡ, kẹp trong canvas. step = 0 -> giữ nguyên. */
  function gridSnapMove(r, step, size) {
    const s = normGrid(step); if (!s) return r;
    return clampZone({ ...r, x: toGrid(r.x, s), y: toGrid(r.y, s) }, size);
  }
  /** Đổi cỡ: chỉ các mép ĐANG kéo ('n','s','e','w'…) làm tròn vào lưới; giữ MIN_ZONE và trong canvas. */
  function gridSnapResize(r, handle, step, size) {
    const s = normGrid(step), h = String(handle || ''); if (!s) return r;
    let l = r.x, t = r.y, rt = r.x + r.w, b = r.y + r.h;
    if (h.includes('w')) l = clampInt(toGrid(l, s), 0, rt - MIN_ZONE);
    if (h.includes('e')) rt = clampInt(toGrid(rt, s), l + MIN_ZONE, size.w);
    if (h.includes('n')) t = clampInt(toGrid(t, s), 0, b - MIN_ZONE);
    if (h.includes('s')) b = clampInt(toGrid(b, s), t + MIN_ZONE, size.h);
    return { ...r, x: l, y: t, w: rt - l, h: b - t };
  }

  // ---------------------------------------------------------------- U7.3.b — chọn nhiều, căn/phân bố đều, Hoàn tác/Làm lại
  /** Khung bao (x, y, w, h) của các vùng có id trong `ids`; không có vùng nào -> null. */
  function bbox(zones, ids) {
    const set = new Set(ids), list = (zones || []).filter(z => set.has(z.id));
    if (!list.length) return null;
    const l = Math.min(...list.map(z => z.x)), t = Math.min(...list.map(z => z.y)), r = Math.max(...list.map(z => z.x + z.w)), b = Math.max(...list.map(z => z.y + z.h));
    return { x: l, y: t, w: r - l, h: b - t };
  }
  /** Kiểu căn: 'left' | 'hcenter' | 'right' | 'top' | 'vmiddle' | 'bottom'. */
  const ALIGN_KINDS = Object.freeze(['left', 'hcenter', 'right', 'top', 'vmiddle', 'bottom']);
  /** Căn các vùng `ids` (≥ 2) theo khung bao của chúng; vùng khác giữ nguyên. Sai kiểu / < 2 vùng -> trả lại đúng mảng cũ. */
  function alignZones(zones, ids, kind, size) {
    const set = new Set(ids || []), bb = bbox(zones, ids);
    if (!ALIGN_KINDS.includes(kind) || !bb || (zones || []).filter(z => set.has(z.id)).length < 2) return zones;
    return zones.map(z => {
      if (!set.has(z.id)) return z;
      const n = { ...z };
      if (kind === 'left') n.x = bb.x; else if (kind === 'right') n.x = bb.x + bb.w - z.w; else if (kind === 'hcenter') n.x = Math.round(bb.x + (bb.w - z.w) / 2);
      else if (kind === 'top') n.y = bb.y; else if (kind === 'bottom') n.y = bb.y + bb.h - z.h; else n.y = Math.round(bb.y + (bb.h - z.h) / 2);
      return clampZone(n, size);
    });
  }
  /** Phân bố đều theo trục 'h' (ngang) hoặc 'v' (dọc): vùng đầu và cuối đứng yên, khoảng hở giữa các vùng bằng nhau (lệch tối đa 1 px do làm tròn). Cần ≥ 3 vùng. */
  function distributeZones(zones, ids, axis, size) {
    const set = new Set(ids || []), h = axis === 'h', list = (zones || []).filter(z => set.has(z.id));
    if ((axis !== 'h' && axis !== 'v') || list.length < 3) return zones;
    const pos = z => (h ? z.x : z.y), len = z => (h ? z.w : z.h);
    const order = [...list].sort((a, b) => pos(a) - pos(b));
    const first = order[0], last = order[order.length - 1], span = pos(last) + len(last) - pos(first);
    const gap = (span - order.reduce((s, z) => s + len(z), 0)) / (order.length - 1), at = new Map();
    let cur = pos(first);
    order.forEach((z, i) => { at.set(z.id, i === order.length - 1 ? pos(last) : Math.round(cur)); cur += len(z) + gap; });
    return zones.map(z => (at.has(z.id) ? clampZone(h ? { ...z, x: at.get(z.id) } : { ...z, y: at.get(z.id) }, size) : z));
  }
  /** Dời cả nhóm `ids` cùng (dx, dy): giữ nguyên vị trí tương đối, khung bao không ra ngoài canvas. */
  function moveGroup(zones, ids, dx, dy, size) {
    const bb = bbox(zones, ids); if (!bb) return zones;
    const set = new Set(ids), ddx = clampInt(dx, -bb.x, size.w - bb.w - bb.x), ddy = clampInt(dy, -bb.y, size.h - bb.h - bb.y);
    return zones.map(z => (set.has(z.id) ? { ...z, x: z.x + ddx, y: z.y + ddy } : z));
  }
  /** Chọn khung (kéo chuột trên nền): id các vùng giao với hình chữ nhật `rect` {x1, y1, x2, y2} (điểm ảnh canvas, thứ tự tuỳ ý). */
  function pickRect(zones, rect) {
    const x1 = Math.min(rect.x1, rect.x2), x2 = Math.max(rect.x1, rect.x2), y1 = Math.min(rect.y1, rect.y2), y2 = Math.max(rect.y1, rect.y2);
    return (zones || []).filter(z => z.x < x2 && z.x + z.w > x1 && z.y < y2 && z.y + z.h > y1).map(z => z.id);
  }
  // Lịch sử Hoàn tác/Làm lại: lưu ảnh chụp (chuỗi JSON) của canvas + vùng; không lưu tên cấu hình, không lưu zoom/lưới/khoá.
  const HIST_MAX = 100;
  const histNew = () => ({ undo: [], redo: [] });
  const snapOf = d => JSON.stringify({ c: [d.canvas.w, d.canvas.h], z: d.zones.map(z => (shapeOf(z) === 'rect' ? [z.id, z.name, z.x, z.y, z.w, z.h] : [z.id, z.name, z.x, z.y, z.w, z.h, shapeOf(z)])) });   // U7.4: hình ghi ở phần tử thứ 7, chỉ khi khác chữ nhật (ảnh chụp cũ vẫn đọc được)
  /** Ảnh chụp -> { canvas, zones } hoặc null nếu hỏng. */
  function snapParse(str) {
    try {
      const o = JSON.parse(str);
      if (!o || !Array.isArray(o.c) || o.c.length !== 2 || !o.c.every(Number.isFinite) || !Array.isArray(o.z)) return null;
      const zones = o.z.map(q => (Array.isArray(q) && typeof q[0] === 'string' && typeof q[1] === 'string' && q.length >= 6 && q.length <= 7 && q.slice(2, 6).every(Number.isFinite) ? (q[6] && ZS && ZS.normShape(q[6]) !== 'rect' ? { id: q[0], name: q[1], x: q[2], y: q[3], w: q[4], h: q[5], shape: ZS.normShape(q[6]) } : { id: q[0], name: q[1], x: q[2], y: q[3], w: q[4], h: q[5] }) : null));
      return zones.every(Boolean) ? { canvas: { w: o.c[0], h: o.c[1] }, zones } : null;
    } catch (e) { return null; }
  }
  /** Ghi trạng thái TRƯỚC khi sửa. Trùng ảnh chụp trên cùng thì bỏ qua. Sửa mới thì bỏ chuỗi Làm lại. Tối đa HIST_MAX bước. */
  function histPush(h, snap) {
    if (h.undo[h.undo.length - 1] !== snap) { h.undo.push(snap); if (h.undo.length > HIST_MAX) h.undo.shift(); }
    h.redo.length = 0; return h;
  }
  /** Hoàn tác: trả ảnh chụp cần khôi phục (và cất trạng thái hiện tại `cur` vào chuỗi Làm lại); hết bước -> null. */
  function histUndo(h, cur) { if (!h.undo.length) return null; const s = h.undo.pop(); h.redo.push(cur); return s; }
  function histRedo(h, cur) { if (!h.redo.length) return null; const s = h.redo.pop(); h.undo.push(cur); return s; }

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
    newZoneId, newZone, newMapId, newMapName, newDraft, draftOf, resizeCanvas, canon, CONTENT_MODES, normContent, withContent, fitScale, cleanName, cropText,
    SPLIT_KINDS, SPLIT_DEFAULTS, splitZones, isPristine, applySplit, splitError,
    ZOOM_LEVELS, MAX_VIEW_PX, GRID_STEPS, RULER_STEPS, zoomMax, clampZoom, zoomStep, normGrid, rulerStep, rulerTicks, gridSnapMove, gridSnapResize,
    ZONE_SHAPES: ZS ? ZS.SHAPES : [], shapeOf, ALIGN_KINDS, HIST_MAX, bbox, alignZones, distributeZones, moveGroup, pickRect, histNew, snapOf, snapParse, histPush, histUndo, histRedo
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.ytpMapLed = api;
})(typeof window !== 'undefined' ? window : globalThis);
