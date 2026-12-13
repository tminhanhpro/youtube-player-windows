'use strict';
/**
 * U7.4 — Hình của vùng LED (mặt nạ). LOGIC THUẦN (không DOM), dùng chung: main/outputs.js (chuẩn hoá), bộ vẽ Output (mixer.js, kmixlayers.js),
 * cửa sổ Map LED và test bằng node.
 *
 *   zone.shape = 'rect' (mặc định) | 'round' | 'ellipse' | 'hex' | 'oct' | 'tri' | 'diamond' | 'star' | 'heart' | 'lotus'
 *
 * Hình luôn nội tiếp trong hình chữ nhật của vùng (x,y,w,h không đổi; chỉ phần nằm trong hình mới hiện nội dung).
 * Thiếu / giá trị lạ = 'rect' = hành vi cũ (R2, R4). Tên + hình dạng do mình tự thiết kế (đa giác tính bằng công thức, không chép mẫu của app khác).
 *
 *   sledZoneShape.SHAPES / IDS / DEFAULT       danh sách { id, name } và id hợp lệ
 *   sledZoneShape.normShape(v)                 id hợp lệ hoặc 'rect'
 *   sledZoneShape.clipPath(shape)              chuỗi CSS clip-path theo % (không phụ thuộc cỡ vùng); 'rect' -> ''
 *   sledZoneShape.applyClip(style, shape)      gán style.clipPath (rect -> xoá)
 *   sledZoneShape.unitPoints(shape)            [[u,v]...] trong 0..1 cho hình đa giác; null cho rect/round/ellipse
 *   sledZoneShape.tracePath(ctx, shape, x, y, w, h)   vẽ đường viền hình lên canvas 2D (dùng khi cần)
 *   sledZoneShape.spanMaskSvg(zones, w, h) / spanMaskCss(zones, w, h)   U7.8: mặt nạ «Trải dài» (hợp các vùng) cho cả canvas
 */
(function (root) {
  const SHAPES = Object.freeze([
    { id: 'rect', name: 'Chữ nhật' },
    { id: 'round', name: 'Bo góc' },
    { id: 'ellipse', name: 'Elip' },
    { id: 'hex', name: 'Lục giác' },
    { id: 'oct', name: 'Bát giác' },
    { id: 'tri', name: 'Tam giác' },
    { id: 'diamond', name: 'Thoi' },
    { id: 'star', name: 'Sao 5 cánh' },
    { id: 'heart', name: 'Trái tim' },
    { id: 'lotus', name: 'Hoa sen' }
  ].map(Object.freeze));
  const IDS = Object.freeze(SHAPES.map(s => s.id));
  const DEFAULT = 'rect';
  const ROUND_PCT = 18;   // bán kính bo góc (% cạnh)

  const normShape = v => (typeof v === 'string' && IDS.includes(v) ? v : DEFAULT);
  const r4 = n => Math.round(n * 10000) / 10000;

  /** Đưa một dãy điểm bất kỳ về khít khung 0..1 (kéo giãn theo từng trục) để hình luôn chạm bốn cạnh vùng. */
  function fit01(pts) {
    let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
    for (const [x, y] of pts) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
    const sx = x1 - x0 || 1, sy = y1 - y0 || 1;
    return pts.map(([x, y]) => [r4((x - x0) / sx), r4((y - y0) / sy)]);
  }
  function star() {
    const out = [];
    for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + i * Math.PI / 5, r = i % 2 ? 0.382 : 1; out.push([Math.cos(a) * r, Math.sin(a) * r]); }
    return fit01(out);
  }
  function heart() {
    const out = [], N = 48;
    for (let i = 0; i < N; i++) {
      const t = (i / N) * 2 * Math.PI;
      out.push([16 * Math.pow(Math.sin(t), 3), -(13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t))]);
    }
    return fit01(out);
  }
  function lotus() {   // 5 cánh nhọn toả quanh tâm, đỉnh cánh chính hướng lên
    const out = [], N = 80;
    for (let i = 0; i < N; i++) {
      const t = (i / N) * 2 * Math.PI, r = 0.42 + 0.58 * Math.pow(Math.abs(Math.cos(2.5 * t)), 1.6);
      out.push([r * Math.sin(t), -r * Math.cos(t)]);
    }
    return fit01(out);
  }
  const POLY = {
    hex: [[0.25, 0], [0.75, 0], [1, 0.5], [0.75, 1], [0.25, 1], [0, 0.5]],
    oct: [[0.2929, 0], [0.7071, 0], [1, 0.2929], [1, 0.7071], [0.7071, 1], [0.2929, 1], [0, 0.7071], [0, 0.2929]],
    tri: [[0.5, 0], [1, 1], [0, 1]],
    diamond: [[0.5, 0], [1, 0.5], [0.5, 1], [0, 0.5]],
    star: star(), heart: heart(), lotus: lotus()
  };

  /** Điểm của hình đa giác (0..1) — bản sao, sửa không ảnh hưởng gốc. rect/round/ellipse/lạ -> null. */
  function unitPoints(shape) { const p = POLY[normShape(shape)]; return p ? p.map(q => q.slice()) : null; }

  const pc = n => (Math.round(n * 10000) / 100) + '%';
  const CLIP = { round: 'inset(0 round ' + ROUND_PCT + '%)', ellipse: 'ellipse(50% 50% at 50% 50%)' };
  for (const id of Object.keys(POLY)) CLIP[id] = 'polygon(' + POLY[id].map(([x, y]) => pc(x) + ' ' + pc(y)).join(',') + ')';

  /** CSS clip-path của hình ('' cho chữ nhật/lạ = không cắt). */
  const clipPath = shape => CLIP[normShape(shape)] || '';
  function applyClip(style, shape) { if (style) style.clipPath = clipPath(shape); }

  function tracePath(ctx, shape, x, y, w, h) {
    const s = normShape(shape); ctx.beginPath();
    if (s === 'rect') { ctx.rect(x, y, w, h); return; }
    if (s === 'ellipse') { ctx.ellipse(x + w / 2, y + h / 2, w / 2, h / 2, 0, 0, Math.PI * 2); return; }
    if (s === 'round') {
      const rx = w * ROUND_PCT / 100, ry = h * ROUND_PCT / 100;
      ctx.moveTo(x + rx, y); ctx.lineTo(x + w - rx, y); ctx.ellipse(x + w - rx, y + ry, rx, ry, 0, -Math.PI / 2, 0);
      ctx.lineTo(x + w, y + h - ry); ctx.ellipse(x + w - rx, y + h - ry, rx, ry, 0, 0, Math.PI / 2);
      ctx.lineTo(x + rx, y + h); ctx.ellipse(x + rx, y + h - ry, rx, ry, 0, Math.PI / 2, Math.PI);
      ctx.lineTo(x, y + ry); ctx.ellipse(x + rx, y + ry, rx, ry, 0, Math.PI, Math.PI * 1.5); ctx.closePath(); return;
    }
    POLY[s].forEach(([u, v], i) => (i ? ctx.lineTo(x + u * w, y + v * h) : ctx.moveTo(x + u * w, y + v * h))); ctx.closePath();
  }

  /**
   * U7.8 — «Trải dài»: mặt nạ SVG của CẢ nhóm vùng (hợp các vùng, đúng hình từng vùng) trên khung canvas w×h. Nội dung chạy cả canvas, chỉ phần
   * nằm trong vùng hiện ra, chỗ hở giữa các vùng đen. Trả chuỗi SVG (viewBox = canvas, kéo giãn theo khung nên đúng ở mọi cỡ xem).
   * Không có vùng hợp lệ / canvas lạ -> ''.
   */
  function spanMaskSvg(zones, w, h) {
    if (!(w > 0) || !(h > 0) || !Array.isArray(zones)) return '';
    const n = v => Math.round(Number(v) * 100) / 100, out = [];
    for (const z of zones) {
      if (!z || ![z.x, z.y, z.w, z.h].every(v => typeof v === 'number' && isFinite(v)) || !(z.w > 0) || !(z.h > 0)) continue;
      const s = normShape(z.shape);
      if (s === 'rect') out.push('<rect x="' + n(z.x) + '" y="' + n(z.y) + '" width="' + n(z.w) + '" height="' + n(z.h) + '"/>');
      else if (s === 'ellipse') out.push('<ellipse cx="' + n(z.x + z.w / 2) + '" cy="' + n(z.y + z.h / 2) + '" rx="' + n(z.w / 2) + '" ry="' + n(z.h / 2) + '"/>');
      else if (s === 'round') out.push('<rect x="' + n(z.x) + '" y="' + n(z.y) + '" width="' + n(z.w) + '" height="' + n(z.h) + '" rx="' + n(z.w * ROUND_PCT / 100) + '" ry="' + n(z.h * ROUND_PCT / 100) + '"/>');
      else out.push('<polygon points="' + POLY[s].map(([u, v]) => n(z.x + u * z.w) + ',' + n(z.y + v * z.h)).join(' ') + '"/>');
    }
    if (!out.length) return '';
    return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ' + n(w) + ' ' + n(h) + '" preserveAspectRatio="none"><g fill="#fff">' + out.join('') + '</g></svg>';
  }
  /** Giá trị CSS `mask-image` cho mặt nạ trên ('' nếu không có). */
  function spanMaskCss(zones, w, h) { const s = spanMaskSvg(zones, w, h); return s ? 'url("data:image/svg+xml,' + encodeURIComponent(s) + '")' : ''; }

  const api = { SHAPES, IDS, DEFAULT, ROUND_PCT, normShape, unitPoints, clipPath, applyClip, tracePath, spanMaskSvg, spanMaskCss };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.sledZoneShape = api;
})(typeof window !== 'undefined' ? window : globalThis);
