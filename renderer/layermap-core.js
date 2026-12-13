'use strict';
// U6.1 — Mapping TỪNG LỚP (mô hình dữ liệu + toán, thuần, không cần Electron).
// layer.map = { x, y, w, h (điểm ảnh trong canvas LED), rot? (độ), corners? [8 số: x0,y0,x1,y1,x2,y2,x3,y3 = TL,TR,BR,BL, điểm ảnh TƯƠNG ĐỐI hộp w×h],
//               crop? {l,t,r,b} (0..0.9, tỉ lệ cạnh), radius? (px), border? {w 0..50, color '#rrggbb'}, input? {x,y,w,h} (0..1, vùng của video nguồn) }.
// Thiếu `map` (hoặc không hợp lệ) = lớp đi đường cũ (R2). Giá trị lạ -> ép về an toàn hoặc bỏ, KHÔNG ném lỗi (R4).
// U6.2: file chạy được cả ở Node (require) lẫn trong cửa sổ Output (<script src="layermap-core.js"> -> window.LayerMap); bọc IIFE để không đụng biến toàn cục của script khác.
(function (root) {
const MAX_PX = 16384, MAX_BORDER = 50, MAX_CROP = 0.9, MIN_INPUT = 0.01;
const ALIGNS = Object.freeze(['left', 'centerH', 'right', 'top', 'centerV', 'bottom', 'middle']);
const isNum = v => typeof v === 'number' && Number.isFinite(v);
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const r2 = v => Math.round(v * 100) / 100, r6 = v => Math.round(v * 1e6) / 1e6;

/** Chuẩn hoá một map. Không phải object hoặc thiếu/sai x,y,w,h -> null (= không có Mapping riêng). Chỉ giữ trường khác mặc định. */
function normMap(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  if (![raw.x, raw.y, raw.w, raw.h].every(isNum)) return null;
  const m = { x: r2(clamp(raw.x, -MAX_PX, MAX_PX)), y: r2(clamp(raw.y, -MAX_PX, MAX_PX)), w: r2(clamp(raw.w, 1, MAX_PX)), h: r2(clamp(raw.h, 1, MAX_PX)) };
  if (isNum(raw.rot)) { let d = raw.rot % 360; if (d > 180) d -= 360; if (d <= -180) d += 360; d = r2(d); if (d !== 0) m.rot = d; }
  if (Array.isArray(raw.corners) && raw.corners.length === 8 && raw.corners.every(isNum)) {
    const c = raw.corners.map(v => r2(clamp(v, -MAX_PX, MAX_PX)));
    const dflt = [0, 0, m.w, 0, m.w, m.h, 0, m.h];
    if (quadOk(c) && c.some((v, i) => Math.abs(v - dflt[i]) > 1e-9)) m.corners = c;
  }
  if (raw.crop && typeof raw.crop === 'object') {
    let l = isNum(raw.crop.l) ? clamp(raw.crop.l, 0, MAX_CROP) : 0, t = isNum(raw.crop.t) ? clamp(raw.crop.t, 0, MAX_CROP) : 0;
    let r = isNum(raw.crop.r) ? clamp(raw.crop.r, 0, MAX_CROP) : 0, b = isNum(raw.crop.b) ? clamp(raw.crop.b, 0, MAX_CROP) : 0;
    if (l + r > MAX_CROP) { const k = MAX_CROP / (l + r); l *= k; r *= k; }
    if (t + b > MAX_CROP) { const k = MAX_CROP / (t + b); t *= k; b *= k; }
    if (l || t || r || b) m.crop = { l: r6(l), t: r6(t), r: r6(r), b: r6(b) };
  }
  if (isNum(raw.radius)) { const rad = r2(clamp(raw.radius, 0, Math.min(m.w, m.h) / 2)); if (rad > 0) m.radius = rad; }
  if (raw.border && typeof raw.border === 'object' && isNum(raw.border.w)) {
    const w = r2(clamp(raw.border.w, 0, MAX_BORDER));
    if (w > 0) m.border = { w, color: typeof raw.border.color === 'string' && /^#[0-9a-fA-F]{6}$/.test(raw.border.color) ? raw.border.color.toLowerCase() : '#ffffff' };
  }
  if (raw.input && typeof raw.input === 'object' && [raw.input.x, raw.input.y, raw.input.w, raw.input.h].every(isNum)) {
    const w = clamp(raw.input.w, MIN_INPUT, 1), h = clamp(raw.input.h, MIN_INPUT, 1), x = clamp(raw.input.x, 0, 1 - w), y = clamp(raw.input.y, 0, 1 - h);
    if (x !== 0 || y !== 0 || w !== 1 || h !== 1) m.input = { x: r6(x), y: r6(y), w: r6(w), h: r6(h) };
  }
  return m;
}

/** Tứ giác hợp lệ cho corner pin: lồi và không suy biến (4 mũi tên cùng chiều, không thẳng hàng). */
function quadOk(c) {
  if (!Array.isArray(c) || c.length !== 8 || !c.every(isNum)) return false;
  let sign = 0;
  for (let i = 0; i < 4; i++) {
    const ax = c[(i * 2 + 2) % 8] - c[i * 2], ay = c[(i * 2 + 3) % 8] - c[i * 2 + 1];
    const bx = c[(i * 2 + 4) % 8] - c[(i * 2 + 2) % 8], by = c[(i * 2 + 5) % 8] - c[(i * 2 + 3) % 8];
    const cr = ax * by - ay * bx;
    if (Math.abs(cr) < 1e-6) return false;
    const s = cr > 0 ? 1 : -1; if (sign && s !== sign) return false; sign = s;
  }
  return true;
}

/** Căn hộp vào canvas {w,h}: left|centerH|right (đổi x) · top|centerV|bottom (đổi y) · middle (giữa cả hai). Trả bản mới; tên lạ/canvas lạ -> trả y nguyên. Tính theo hộp w×h (không tính xoay). */
function alignTo(map, where, canvas) {
  const m = normMap(map); if (!m) return null;
  if (!ALIGNS.includes(where) || !canvas || !isNum(canvas.w) || !isNum(canvas.h) || canvas.w <= 0 || canvas.h <= 0) return m;
  const o = { ...m };
  if (where === 'left') o.x = 0; else if (where === 'centerH' || where === 'middle') o.x = (canvas.w - m.w) / 2; else if (where === 'right') o.x = canvas.w - m.w;
  if (where === 'top') o.y = 0; else if (where === 'centerV' || where === 'middle') o.y = (canvas.h - m.h) / 2; else if (where === 'bottom') o.y = canvas.h - m.h;
  return normMap(o);   // corners đi theo hộp (toạ độ tương đối) nên không cần dời
}

/** Đổi cỡ theo phần trăm, GIỮ TỈ LỆ và giữ nguyên tâm hộp. pct 100 = y nguyên; ép 1..1000 %. corners/radius co giãn theo. */
function scalePercent(map, pct) {
  const m = normMap(map); if (!m || !isNum(pct)) return m;
  const k = clamp(pct, 1, 1000) / 100;
  const w = clamp(m.w * k, 1, MAX_PX), h = clamp(m.h * k, 1, MAX_PX), kx = w / m.w, ky = h / m.h;
  const o = { ...m, x: m.x + (m.w - w) / 2, y: m.y + (m.h - h) / 2, w, h };
  if (m.corners) o.corners = m.corners.map((v, i) => v * (i % 2 ? ky : kx));
  if (m.radius) o.radius = m.radius * Math.min(kx, ky);
  return normMap(o);
}

/**
 * Phép chiếu (homography) 3×3 đưa hộp (0,0)-(w,h) lên tứ giác `corners` (TL,TR,BR,BL, điểm ảnh tương đối hộp). Trả mảng 9 số theo hàng [a,b,c, d,e,f, g,h,1],
 * hoặc null nếu tứ giác không hợp lệ (không lồi / suy biến) hoặc w,h không hợp lệ. corners rỗng -> tứ giác mặc định = chính hộp (ma trận đơn vị).
 */
function homography(corners, w, h) {
  if (!isNum(w) || !isNum(h) || w <= 0 || h <= 0) return null;
  const c = corners == null ? [0, 0, w, 0, w, h, 0, h] : corners;
  if (!quadOk(c)) return null;
  const [x0, y0, x1, y1, x2, y2, x3, y3] = c;
  const dx1 = x1 - x2, dx2 = x3 - x2, dx3 = x0 - x1 + x2 - x3, dy1 = y1 - y2, dy2 = y3 - y2, dy3 = y0 - y1 + y2 - y3;
  let g = 0, hh = 0;
  if (Math.abs(dx3) > 1e-9 || Math.abs(dy3) > 1e-9) {
    const den = dx1 * dy2 - dy1 * dx2; if (Math.abs(den) < 1e-12) return null;
    g = (dx3 * dy2 - dy3 * dx2) / den; hh = (dx1 * dy3 - dy1 * dx3) / den;
  }
  const a = x1 - x0 + g * x1, b = x3 - x0 + hh * x3, d = y1 - y0 + g * y1, e = y3 - y0 + hh * y3;
  const H = [a / w, b / h, x0, d / w, e / h, y0, g / w, hh / h, 1];   // hộp (px) -> tứ giác (px)
  return H.every(Number.isFinite) ? H : null;
}
/** Áp ma trận lên một điểm (dùng để kiểm). */
function applyH(H, x, y) { const z = H[6] * x + H[7] * y + H[8]; return { x: (H[0] * x + H[1] * y + H[2]) / z, y: (H[3] * x + H[4] * y + H[5]) / z }; }
/** Ma trận 3×3 -> chuỗi CSS `matrix3d(...)` (cột trước, dùng với transform-origin: 0 0). H lạ -> ''. */
function matrix3d(H) {
  if (!Array.isArray(H) || H.length !== 9 || !H.every(isNum)) return '';
  const [a, b, c, d, e, f, g, h, i] = H, n = v => String(r6(v));
  return 'matrix3d(' + [a, d, 0, g, b, e, 0, h, 0, 0, 1, 0, c, f, 0, i].map(n).join(',') + ')';
}

/** U6.3 — Mapping mặc định của một lớp = phủ kín canvas {w,h}. Canvas lạ -> null. */
function fullMap(canvas) {
  if (!canvas || !isNum(canvas.w) || !isNum(canvas.h) || canvas.w <= 0 || canvas.h <= 0) return null;
  return normMap({ x: 0, y: 0, w: canvas.w, h: canvas.h });
}

/**
 * U6.3 — Đặt hộp (x,y,w,h theo điểm ảnh). `patch` chỉ cần các trường muốn đổi.
 * opts.keepRatio: đổi w (hoặc h) thì cạnh kia đổi theo, giữ nguyên tỉ lệ và giữ tâm hộp.
 * opts.reset: true = xoá xoay + 4 góc (ô số X/Y/Rộng/Cao: Enter áp là hộp thẳng, bỏ xoay/kéo góc).
 * Không reset: đổi w/h thì 4 góc (toạ độ tương đối hộp) co giãn theo để hình không méo. Map lạ -> null.
 */
function setBox(map, patch, opts) {
  const m = normMap(map); if (!m || !patch || typeof patch !== 'object') return m;
  const o = opts || {}, n = { ...m };
  let w = isNum(patch.w) ? clamp(patch.w, 1, MAX_PX) : m.w, h = isNum(patch.h) ? clamp(patch.h, 1, MAX_PX) : m.h;
  if (o.keepRatio) {
    if (isNum(patch.w) && !isNum(patch.h)) h = clamp(m.h * (w / m.w), 1, MAX_PX);
    else if (isNum(patch.h) && !isNum(patch.w)) w = clamp(m.w * (h / m.h), 1, MAX_PX);
  }
  n.w = w; n.h = h;
  n.x = isNum(patch.x) ? patch.x : (o.keepRatio && (w !== m.w || h !== m.h) && !isNum(patch.x) ? m.x + (m.w - w) / 2 : m.x);
  n.y = isNum(patch.y) ? patch.y : (o.keepRatio && (w !== m.w || h !== m.h) && !isNum(patch.y) ? m.y + (m.h - h) / 2 : m.y);
  if (o.reset) { delete n.rot; delete n.corners; }
  else if (m.corners) { const kx = w / m.w, ky = h / m.h; n.corners = m.corners.map((v, i) => v * (i % 2 ? ky : kx)); }
  if (n.radius) n.radius = Math.min(n.radius, Math.min(w, h) / 2);
  return normMap(n);
}

/** U6.3 — Đặt góc xoay (độ, -180..180). 0 = bỏ xoay. Map lạ -> null. */
function setRot(map, deg) {
  const m = normMap(map); if (!m || !isNum(deg)) return m;
  const n = { ...m }; if (deg === 0) delete n.rot; else n.rot = deg;
  return normMap(n);
}

/** U6.3 — Số cho các thanh trượt theo % canvas: Ngang % = x/W, Dọc % = y/H, Rộng % = w/W, Cao % = h/H (làm tròn 0,1). */
function percentView(map, canvas) {
  const m = normMap(map); if (!m || !canvas || !isNum(canvas.w) || !isNum(canvas.h) || canvas.w <= 0 || canvas.h <= 0) return null;
  const p = v => Math.round(v * 10) / 10;
  return { x: p(m.x / canvas.w * 100), y: p(m.y / canvas.h * 100), w: p(m.w / canvas.w * 100), h: p(m.h / canvas.h * 100), rot: m.rot || 0 };
}
/** U6.3 — Ngược lại: % canvas -> điểm ảnh (cho `setBox`). which = 'x'|'y'|'w'|'h'. */
function fromPercent(which, pct, canvas) {
  if (!canvas || !isNum(pct) || !isNum(canvas.w) || !isNum(canvas.h)) return null;
  const base = which === 'x' || which === 'w' ? canvas.w : which === 'y' || which === 'h' ? canvas.h : 0;
  return base > 0 ? Math.round(pct / 100 * base * 100) / 100 : null;
}

/** U6.3 — Đưa MỘT mục về mặc định (↺): x|y = 0, w|h = cỡ canvas, rot = 0. Mục lạ -> y nguyên. */
function resetField(map, which, canvas) {
  const m = normMap(map); if (!m) return m;
  if (which === 'rot') return setRot(m, 0);
  const f = fullMap(canvas); if (!f || !['x', 'y', 'w', 'h'].includes(which)) return m;
  return setBox(m, { [which]: f[which] });
}

/**
 * U6.4 — Đặt cắt mép (tỉ lệ cạnh hộp 0..0.9). `patch` có thể chỉ một vài cạnh {l,t,r,b}; số lạ bị bỏ qua.
 * Cặp trái+phải (hoặc trên+dưới) không được vượt 0,9: cạnh VỪA ĐỔI bị hạ xuống cho vừa, cạnh kia giữ nguyên.
 * Cả 4 về 0 = bỏ `crop`. Map lạ -> null.
 */
function setCrop(map, patch) {
  const m = normMap(map); if (!m || !patch || typeof patch !== 'object') return m;
  const c = { l: 0, t: 0, r: 0, b: 0, ...(m.crop || {}) };
  const OPP = { l: 'r', r: 'l', t: 'b', b: 't' };
  for (const k of ['l', 't', 'r', 'b']) {
    if (!isNum(patch[k])) continue;
    c[k] = Math.min(clamp(patch[k], 0, MAX_CROP), Math.max(0, MAX_CROP - c[OPP[k]]));
  }
  const n = { ...m }; if (c.l || c.t || c.r || c.b) n.crop = c; else delete n.crop;
  return normMap(n);
}

/** U6.4 — Đặt bo góc (điểm ảnh, 0 = bỏ). Ép 0..nửa cạnh ngắn của hộp. Map lạ -> null. */
function setRadius(map, px) {
  const m = normMap(map); if (!m || !isNum(px)) return m;
  const n = { ...m }; if (px <= 0) delete n.radius; else n.radius = px;
  return normMap(n);
}

/** U6.4 — Bo góc tối đa cho hộp (nửa cạnh ngắn), cho thanh trượt. Map lạ -> 0. */
function maxRadius(map) { const m = normMap(map); return m ? r2(Math.min(m.w, m.h) / 2) : 0; }

/** U6.4 — ↺ một mục của tab Cắt mép: 'l'|'t'|'r'|'b' -> cạnh đó về 0; 'radius' -> bỏ bo góc; 'all' -> bỏ cả cắt lẫn bo. Mục lạ -> y nguyên. */
function resetCropField(map, which) {
  const m = normMap(map); if (!m) return m;
  if (which === 'radius') return setRadius(m, 0);
  if (['l', 't', 'r', 'b'].includes(which)) return setCrop(m, { [which]: 0 });
  if (which === 'all') { const n = { ...m }; delete n.crop; delete n.radius; return normMap(n); }
  return m;
}

/**
 * U6.4 — Phần hộp tràn ra ngoài khung LED, tính theo TỈ LỆ cạnh hộp {l,t,r,b} (0 = không tràn).
 * Chỉ tính được khi hộp thẳng (không xoay, không kéo góc): ngược lại -> null (không có cạnh thẳng để "dính").
 */
function overflow(map, canvas) {
  const m = normMap(map); if (!m || !canvas || !isNum(canvas.w) || !isNum(canvas.h) || canvas.w <= 0 || canvas.h <= 0) return null;
  if (m.rot || m.corners) return null;
  const k = v => (v > 0 ? Math.min(MAX_CROP, r6(v)) : 0);
  return { l: k(-m.x / m.w), t: k(-m.y / m.h), r: k((m.x + m.w - canvas.w) / m.w), b: k((m.y + m.h - canvas.h) / m.h) };
}

/**
 * U6.4 — «Căn mép Output» (dính cạnh khung): cắt đúng phần hộp tràn ra ngoài khung để mép hình nằm sát mép khung.
 * edge = 'l'|'t'|'r'|'b' hoặc 'all'. Cạnh không tràn thì giữ nguyên (không bớt cắt đã có). Hộp xoay/kéo góc hoặc khung lạ -> y nguyên.
 */
function cropToCanvas(map, canvas, edge) {
  const m = normMap(map); if (!m) return m;
  const ov = overflow(m, canvas); if (!ov) return m;
  const edges = edge === 'all' ? ['l', 't', 'r', 'b'] : ['l', 't', 'r', 'b'].includes(edge) ? [edge] : [];
  const patch = {}; for (const k of edges) if (ov[k] > 0) patch[k] = ov[k];
  return Object.keys(patch).length ? setCrop(m, patch) : m;
}

const DEFAULT_BORDER_W = 4, BORDER_COLOR_RE = /^#[0-9a-fA-F]{6}$/;

/**
 * U6.5 — Đặt viền. `patch` = { w?: 0..50 (px), color?: '#rrggbb' }. w <= 0 = bỏ viền. Chưa có viền mà chỉ chọn MÀU thì bật viền DEFAULT_BORDER_W px (R9: để thấy ngay màu vừa chọn).
 * Màu lạ bị bỏ qua (giữ màu cũ, hoặc trắng nếu chưa có viền). Map lạ -> null.
 */
function setBorder(map, patch) {
  const m = normMap(map); if (!m || !patch || typeof patch !== 'object') return m;
  const had = m.border || null, okColor = typeof patch.color === 'string' && BORDER_COLOR_RE.test(patch.color);
  const color = okColor ? patch.color.toLowerCase() : (had ? had.color : '#ffffff');
  const w = isNum(patch.w) ? clamp(patch.w, 0, MAX_BORDER) : (had ? had.w : (okColor ? DEFAULT_BORDER_W : 0));
  const n = { ...m }; if (w > 0) n.border = { w, color }; else delete n.border;
  return normMap(n);
}
/** U6.5 — ↺ viền: 'w' hoặc 'all' -> bỏ viền; 'color' -> màu về trắng (giữ độ dày). Mục lạ -> y nguyên. */
function resetBorderField(map, which) {
  const m = normMap(map); if (!m) return m;
  if (which === 'w' || which === 'all') { const n = { ...m }; delete n.border; return normMap(n); }
  if (which === 'color') return m.border ? setBorder(m, { color: '#ffffff' }) : m;
  return m;
}

/**
 * U6.5 — Đặt vùng nguồn (Input Mapping). `patch` = { x?, y?, w?, h? } theo TỈ LỆ 0..1 của khung hình video nguồn. Trường thiếu giữ nguyên (mặc định cả khung 0,0,1,1).
 * Rộng/Cao ≥ 0,01; x,y bị kẹp để vùng không tràn ra ngoài khung hình nguồn. Về đúng cả khung = bỏ `input`. Map lạ -> null.
 */
function setInput(map, patch) {
  const m = normMap(map); if (!m || !patch || typeof patch !== 'object') return m;
  const c = { x: 0, y: 0, w: 1, h: 1, ...(m.input || {}) };
  for (const k of ['x', 'y', 'w', 'h']) if (isNum(patch[k])) c[k] = patch[k];
  const n = { ...m, input: c };
  return normMap(n);
}
/** U6.5 — Vùng nguồn đang dùng (đủ 4 số, mặc định cả khung). Map lạ -> null. */
function inputOf(map) { const m = normMap(map); return m ? { x: 0, y: 0, w: 1, h: 1, ...(m.input || {}) } : null; }
/** U6.5 — Số cho ô gõ: % khung hình nguồn, làm tròn 0,1. */
function inputView(map) { const i = inputOf(map); if (!i) return null; const p = v => Math.round(v * 1000) / 10; return { x: p(i.x), y: p(i.y), w: p(i.w), h: p(i.h) }; }
/** U6.5 — Về cả khung hình nguồn (bỏ `input`). */
function resetInput(map) { const m = normMap(map); if (!m) return m; const n = { ...m }; delete n.input; return normMap(n); }
/** U6.5 — Mẫu nhanh: 'left'|'right'|'top'|'bottom' (nửa khung) · 'center' (giữa, 50 %) · 'all'. Tên lạ -> y nguyên. */
function inputPreset(map, name) {
  const P = { left: { x: 0, y: 0, w: 0.5, h: 1 }, right: { x: 0.5, y: 0, w: 0.5, h: 1 }, top: { x: 0, y: 0, w: 1, h: 0.5 }, bottom: { x: 0, y: 0.5, w: 1, h: 0.5 }, center: { x: 0.25, y: 0.25, w: 0.5, h: 0.5 }, all: { x: 0, y: 0, w: 1, h: 1 } };
  const m = normMap(map); if (!m || !P[name]) return m;
  return setInput(m, P[name]);
}
/**
 * U6.5 — Kéo khung vùng nguồn trên khung hình tĩnh. `start` = vùng lúc bấm chuột {x,y,w,h}, p0 = điểm bấm, p1 = điểm hiện tại (đều 0..1 của khung hình).
 * mode: 'move' dời cả khung (kẹp trong khung hình) · 'nw'|'ne'|'sw'|'se' kéo góc (góc đối diện đứng yên, lật qua thì tự đổi chiều) · 'new' vẽ khung mới từ p0 tới p1.
 * Trả vùng mới đã chuẩn hoá {x,y,w,h}; đầu vào lạ -> null. Rộng/Cao tối thiểu 0,01.
 */
function dragInput(start, mode, p0, p1) {
  const ok = o => o && isNum(o.x) && isNum(o.y);
  if (!start || ![start.x, start.y, start.w, start.h].every(isNum) || !ok(p0) || !ok(p1)) return null;
  const c01 = v => clamp(v, 0, 1), box = (ax, ay, bx, by) => {
    const x0 = Math.min(ax, bx), x1 = Math.max(ax, bx), y0 = Math.min(ay, by), y1 = Math.max(ay, by);
    const w = Math.max(MIN_INPUT, x1 - x0), h = Math.max(MIN_INPUT, y1 - y0), x = clamp(x0, 0, 1 - w), y = clamp(y0, 0, 1 - h);
    return { x: r6(x), y: r6(y), w: r6(w), h: r6(h) };
  };
  const dx = p1.x - p0.x, dy = p1.y - p0.y, s = start, sx1 = s.x + s.w, sy1 = s.y + s.h;
  if (mode === 'move') { const w = clamp(s.w, MIN_INPUT, 1), h = clamp(s.h, MIN_INPUT, 1); return { x: r6(clamp(s.x + dx, 0, 1 - w)), y: r6(clamp(s.y + dy, 0, 1 - h)), w: r6(w), h: r6(h) }; }
  if (mode === 'new') return box(c01(p0.x), c01(p0.y), c01(p1.x), c01(p1.y));
  if (mode === 'nw') return box(c01(s.x + dx), c01(s.y + dy), sx1, sy1);
  if (mode === 'ne') return box(s.x, c01(s.y + dy), c01(sx1 + dx), sy1);
  if (mode === 'sw') return box(c01(s.x + dx), s.y, sx1, c01(sy1 + dy));
  if (mode === 'se') return box(s.x, s.y, c01(sx1 + dx), c01(sy1 + dy));
  return null;
}

/**
 * U6.6 — Hình học để kéo trực tiếp trên Preview. Thứ tự dựng hình giống bộ vẽ Output (kmixlayers.layerMapStyle): điểm trong hộp -> 4 góc kéo (corners) -> xoay quanh tâm hộp -> dời (x,y).
 * Mọi toạ độ "canvas" là điểm ảnh của khung LED.
 */
function defaultCorners(m) { return [0, 0, m.w, 0, m.w, m.h, 0, m.h]; }
/** 4 góc TL,TR,BR,BL của hộp trong toạ độ canvas, sau khi kéo góc + xoay + dời: [{x,y} ×4]. Map lạ -> null. */
function cornerCanvasPoints(map) {
  const m = normMap(map); if (!m) return null;
  const c = m.corners || defaultCorners(m), cx = m.w / 2, cy = m.h / 2, a = (m.rot || 0) * Math.PI / 180, co = Math.cos(a), si = Math.sin(a), pts = [];
  for (let i = 0; i < 4; i++) { const px = c[i * 2] - cx, py = c[i * 2 + 1] - cy; pts.push({ x: m.x + cx + px * co - py * si, y: m.y + cy + px * si + py * co }); }
  return pts;
}
/** Điểm canvas -> toạ độ trong hộp (ngược của dời + xoay; chưa tính kéo góc). Map lạ hoặc số lạ -> null. */
function canvasToLocal(map, X, Y) {
  const m = normMap(map); if (!m || !isNum(X) || !isNum(Y)) return null;
  const cx = m.w / 2, cy = m.h / 2, a = -(m.rot || 0) * Math.PI / 180, co = Math.cos(a), si = Math.sin(a), px = X - m.x - cx, py = Y - m.y - cy;
  return { x: cx + px * co - py * si, y: cy + px * si + py * co };
}
/**
 * Kéo MỘT góc (i = 0 TL, 1 TR, 2 BR, 3 BL) tới điểm canvas (X,Y) — corner pin. Tứ giác mới mà lõm/chéo/thẳng hàng thì KHÔNG đổi (trả bản chuẩn hoá của map cũ).
 * Kéo trả đúng góc hình chữ nhật = bỏ `corners` (normMap lo). Tham số lạ -> y nguyên.
 */
function setCornerAt(map, i, X, Y) { const m = normMap(map); return pinCorner(m, i, X, Y) || m; }
/** Như setCornerAt nhưng trả null khi tứ giác mới không hợp lệ (lõm/chéo/thẳng) hoặc tham số lạ — để giao diện biết mà giữ vị trí cũ. */
function pinCorner(map, i, X, Y) {
  const m = normMap(map); if (!m || !Number.isInteger(i) || i < 0 || i > 3) return null;
  const q = canvasToLocal(m, X, Y); if (!q) return null;
  const c = (m.corners || defaultCorners(m)).slice(); c[i * 2] = q.x; c[i * 2 + 1] = q.y;
  if (!quadOk(c)) return null;
  return normMap({ ...m, corners: c });
}
/** Dời hộp theo (dx,dy) điểm ảnh canvas. Số lạ -> y nguyên. */
function moveBy(map, dx, dy) {
  const m = normMap(map); if (!m || !isNum(dx) || !isNum(dy)) return m;
  return normMap({ ...m, x: m.x + dx, y: m.y + dy });
}
/** Bỏ 4 góc đã kéo (hộp thẳng lại), giữ vị trí/cỡ/xoay và mọi thứ khác. */
function clearCorners(map) { const m = normMap(map); if (!m) return m; const n = { ...m }; delete n.corners; return normMap(n); }
/** Điểm (X,Y) có nằm trong tứ giác `pts` ([{x,y}×4])? Dùng để chọn "kéo cả hộp". */
function pointInQuad(pts, X, Y) {
  if (!Array.isArray(pts) || pts.length !== 4 || !isNum(X) || !isNum(Y)) return false;
  let sign = 0;
  for (let i = 0; i < 4; i++) {
    const a = pts[i], b = pts[(i + 1) % 4], cr = (b.x - a.x) * (Y - a.y) - (b.y - a.y) * (X - a.x);
    if (Math.abs(cr) < 1e-9) continue; const sg = cr > 0 ? 1 : -1; if (sign && sg !== sign) return false; sign = sg;
  }
  return true;
}

/**
 * U6.6 — Lịch sử Hoàn tác / Làm lại trong phiên của hộp Mapping (hàm thuần). Mỗi mục = { id: lớp, before: map|null, after: map|null }.
 * push: bỏ qua mục không đổi gì; xoá hàng Làm lại; giữ tối đa `max` (mặc định 50) mục mới nhất. undo/redo trả { entry, hist } hoặc null khi hết.
 */
const HIST_MAX = 50;
const sameMap = (a, b) => JSON.stringify(a == null ? null : normMap(a)) === JSON.stringify(b == null ? null : normMap(b));
function histNew() { return { undo: [], redo: [] }; }
function histPush(h, id, before, after, max) {
  const hh = h && Array.isArray(h.undo) && Array.isArray(h.redo) ? h : histNew();
  if (typeof id !== 'string' || !id || sameMap(before, after)) return hh;
  const cap = isNum(max) && max >= 1 ? Math.floor(max) : HIST_MAX;
  const undo = hh.undo.concat([{ id, before: before == null ? null : normMap(before), after: after == null ? null : normMap(after) }]);
  return { undo: undo.slice(-cap), redo: [] };
}
function histUndo(h) { if (!h || !h.undo || !h.undo.length) return null; const e = h.undo[h.undo.length - 1]; return { entry: e, hist: { undo: h.undo.slice(0, -1), redo: h.redo.concat([e]) } }; }
function histRedo(h) { if (!h || !h.redo || !h.redo.length) return null; const e = h.redo[h.redo.length - 1]; return { entry: e, hist: { undo: h.undo.concat([e]), redo: h.redo.slice(0, -1) } }; }

const api = { MAX_PX, MAX_BORDER, MAX_CROP, ALIGNS, normMap, quadOk, alignTo, scalePercent, homography, applyH, matrix3d, fullMap, setBox, setRot, percentView, fromPercent, resetField, setCrop, setRadius, maxRadius, resetCropField, overflow, cropToCanvas, DEFAULT_BORDER_W, setBorder, resetBorderField, setInput, inputOf, inputView, resetInput, inputPreset, dragInput, defaultCorners, cornerCanvasPoints, canvasToLocal, setCornerAt, pinCorner, moveBy, clearCorners, pointInQuad, HIST_MAX, histNew, histPush, histUndo, histRedo };
if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.LayerMap = api;
})(typeof window !== 'undefined' ? window : globalThis);
