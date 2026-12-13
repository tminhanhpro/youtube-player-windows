'use strict';
/**
 * U9.3 — NHÓM «BIẾN DẠNG (A)» của Video FX: 6 hiệu ứng đăng ký vào renderer/vfx.js (sledVfx.register, group 'distort'):
 * Mirror, Tile, Pixelate, Zoom & Rotate, Crop, Shake. Cả sáu chỉ DỜI điểm lấy mẫu (không đổi màu): mỗi hiệu ứng có MỘT bản GLSL (chạy trên GPU) và MỘT bản
 * tham chiếu bằng JS `ref[id](uv, p, env)` -> [u, v] (điểm trong ảnh gốc mà điểm ảnh ra uv lấy màu) hoặc null (trong suốt), cùng công thức, để test (vfx-distort-a-test)
 * kiểm bằng số và (vfx-distort-a-ui-test) so GPU với CPU từng điểm ảnh. uv.y = 0 là mép TRÊN. env = { t: giây, aspect: rộng/cao của ảnh }.
 *   mirror      Lật gương     mode 0…4 (0) · pos 0,1…0,9 (0,5)       0 Trái→Phải · 1 Phải→Trái · 2 Trên→Dưới · 3 Dưới→Trên · 4 Bốn góc (lấy phần trên-trái); trục lật ở `pos`. Phần phản chiếu gập lại (ping-pong) nên không bao giờ ra ngoài ảnh
 *   tile        Lát gạch      cols 1…8 (2) · rows 1…8 (2) · flip 0…1 (0)   chia khung thành cols×rows ô, mỗi ô chứa cả ảnh; flip ≥ 0,5: ô lẻ lật gương nên mép liền nhau
 *   pixelate    Vỡ hạt       cells 2…200 (40)                       số ô theo chiều ngang (làm tròn); ô vuông (số hàng = cells / tỉ lệ khung); mỗi ô lấy màu ở TÂM ô
 *   zoomrotate  Phóng & xoay  zoom 0,25…4 (1) · angle −180…180° (0) · cx 0…1 (0,5) · cy 0…1 (0,5) · edge 0…2 (0)   xoay quanh (cx, cy) có bù tỉ lệ khung nên không méo; góc dương = xoay theo chiều kim đồng hồ
 *   crop        Cắt khung    left/right/top/bottom 0…0,9 (0) · stretch 0…1 (1)   phần cắt theo tỉ lệ khung; tổng hai mép đối nhau bị kẹp ≤ 0,95; stretch ≥ 0,5: phần còn lại phóng đầy khung, ngược lại giữ nguyên vị trí và phần cắt trong suốt
 *   shake       Rung         amount 0…0,2 (0,03) · speed 0,5…30 (10) · rotate 0…15° (0) · edge 0…2 (1)   dời/xoay theo tổng hai sóng sin (không ngẫu nhiên → hai máy cho cùng hình); amount là tỉ lệ khung; hiệu ứng động
 * `edge` (zoomrotate, shake): phần lấy mẫu ra ngoài ảnh — 0 trong suốt · 1 kéo dãn mép · 2 lặp gương (làm tròn).
 */
(function (root) {
  const V = typeof module !== 'undefined' && module.exports ? require('./vfx') : root.sledVfx;
  const clamp01 = v => Math.min(1, Math.max(0, v));
  const mod = (x, y) => x - y * Math.floor(x / y);
  const fold = x => 1 - Math.abs(1 - mod(x, 2));            // gập lặp: …0→1→0→1… (ping-pong), giống GLSL
  const rnd = v => Math.floor(v + 0.5);
  const P = (key, label, min, max, def) => ({ key, label, min, max, def });
  const GLSL_FOLD = 'float vfold(float x){ return 1.0 - abs(1.0 - mod(x, 2.0)); }';
  /** Lấy mẫu có xử lý ra ngoài ảnh (e = tham số edge). Cần uTex nên chỉ dùng được SAU khai báo uniform (fragSource đặt `lib` đúng chỗ). */
  const GLSL_EDGE = GLSL_FOLD + '\nvec4 sampleEdge(vec2 s, float e){\n  if (e < 0.5) { if (s.x < 0.0 || s.x > 1.0 || s.y < 0.0 || s.y > 1.0) return vec4(0.0); return texture(uTex, s); }\n  if (e < 1.5) return texture(uTex, clamp(s, 0.0, 1.0));\n  return texture(uTex, vec2(vfold(s.x), vfold(s.y)));\n}';
  /** Bản JS của sampleEdge: trả điểm lấy mẫu sau xử lý, hoặc null (trong suốt). */
  function edge(s, e) {
    const m = e < 0.5 ? 0 : e < 1.5 ? 1 : 2;
    if (m === 0) return (s[0] < 0 || s[0] > 1 || s[1] < 0 || s[1] > 1) ? null : s;
    if (m === 1) return [clamp01(s[0]), clamp01(s[1])];
    return [fold(s[0]), fold(s[1])];
  }
  const EDGE_P = P('edge', 'Phần ngoài ảnh (0 trong suốt · 1 kéo mép · 2 gương)', 0, 2, 0);
  /** Quay (d: toạ độ đã nhân tỉ lệ, y xuống) theo góc a RAD ngược lại để tìm điểm nguồn; dương = ảnh xoay theo chiều kim đồng hồ. */
  const unrot = (d, a) => { const cs = Math.cos(a), sn = Math.sin(a); return [d[0] * cs + d[1] * sn, -d[0] * sn + d[1] * cs]; };
  const SHAKE_W = 6.28318530718;

  const DEFS = [
    { id: 'mirror', name: 'Lật gương', params: [P('mode', 'Kiểu (0 T→P · 1 P→T · 2 Trên→Dưới · 3 Dưới→Trên · 4 Bốn góc)', 0, 4, 0), P('pos', 'Vị trí trục', 0.1, 0.9, 0.5)], lib: GLSL_FOLD,
      glsl: 'float m = floor(uP[0] + 0.5), s = uP[1]; vec2 q = uv;\n  if (m < 0.5 || m > 3.5) q.x = uv.x <= s ? uv.x : vfold(2.0 * s - uv.x);\n  else if (m < 1.5) q.x = uv.x >= s ? uv.x : vfold(2.0 * s - uv.x);\n  if (m > 1.5 && m < 2.5 || m > 3.5) q.y = uv.y <= s ? uv.y : vfold(2.0 * s - uv.y);\n  else if (m > 2.5 && m < 3.5) q.y = uv.y >= s ? uv.y : vfold(2.0 * s - uv.y);\n  return texture(uTex, q);',
      ref: (uv, p) => {
        const m = rnd(p[0]), s = p[1]; let [u, v] = uv;
        if (m === 0 || m === 4) u = uv[0] <= s ? uv[0] : fold(2 * s - uv[0]); else if (m === 1) u = uv[0] >= s ? uv[0] : fold(2 * s - uv[0]);
        if (m === 2 || m === 4) v = uv[1] <= s ? uv[1] : fold(2 * s - uv[1]); else if (m === 3) v = uv[1] >= s ? uv[1] : fold(2 * s - uv[1]);
        return [u, v];
      } },
    { id: 'tile', name: 'Lát gạch', params: [P('cols', 'Số cột', 1, 8, 2), P('rows', 'Số hàng', 1, 8, 2), P('flip', 'Lật gương ô lẻ (0/1)', 0, 1, 0)],
      glsl: 'vec2 n = floor(vec2(uP[0], uP[1]) + 0.5); vec2 t = uv * n; vec2 f = fract(t);\n  if (uP[2] > 0.5) { vec2 k = mod(floor(t), 2.0); f = mix(f, 1.0 - f, k); }\n  return texture(uTex, f);',
      ref: (uv, p) => {
        const nx = rnd(p[0]), ny = rnd(p[1]), tx = uv[0] * nx, ty = uv[1] * ny; let fx = tx - Math.floor(tx), fy = ty - Math.floor(ty);
        if (p[2] > 0.5) { if (mod(Math.floor(tx), 2) === 1) fx = 1 - fx; if (mod(Math.floor(ty), 2) === 1) fy = 1 - fy; }
        return [fx, fy];
      } },
    { id: 'pixelate', name: 'Vỡ hạt (pixel hoá)', params: [P('cells', 'Số ô theo chiều ngang', 2, 200, 40)],
      glsl: 'float nx = floor(uP[0] + 0.5); vec2 n = vec2(nx, nx * uRes.y / uRes.x);\n  return texture(uTex, min((floor(uv * n) + 0.5) / n, vec2(1.0)));',
      ref: (uv, p, env) => { const nx = rnd(p[0]), ny = nx / env.aspect; return [Math.min(1, (Math.floor(uv[0] * nx) + 0.5) / nx), Math.min(1, (Math.floor(uv[1] * ny) + 0.5) / ny)]; } },
    { id: 'zoomrotate', name: 'Phóng & xoay', params: [P('zoom', 'Phóng to', 0.25, 4, 1), P('angle', 'Góc xoay (°)', -180, 180, 0), P('cx', 'Tâm ngang', 0, 1, 0.5), P('cy', 'Tâm dọc', 0, 1, 0.5), EDGE_P], lib: GLSL_EDGE,
      glsl: 'float a = radians(uP[1]), cs = cos(a), sn = sin(a), asp = uRes.x / uRes.y; vec2 c = vec2(uP[2], uP[3]);\n  vec2 d = (uv - c) * vec2(asp, 1.0);\n  vec2 r = vec2(d.x * cs + d.y * sn, -d.x * sn + d.y * cs) / uP[0];\n  return sampleEdge(vec2(r.x / asp, r.y) + c, uP[4]);',
      ref: (uv, p, env) => {
        const c = [p[2], p[3]], r = unrot([(uv[0] - c[0]) * env.aspect, uv[1] - c[1]], p[1] * Math.PI / 180);
        return edge([r[0] / p[0] / env.aspect + c[0], r[1] / p[0] + c[1]], p[4]);
      } },
    { id: 'crop', name: 'Cắt khung', params: [P('left', 'Cắt mép trái', 0, 0.9, 0), P('right', 'Cắt mép phải', 0, 0.9, 0), P('top', 'Cắt mép trên', 0, 0.9, 0), P('bottom', 'Cắt mép dưới', 0, 0.9, 0), P('stretch', 'Phóng đầy khung (0/1)', 0, 1, 1)],
      glsl: 'float l = uP[0], r = uP[1], t = uP[2], b = uP[3]; float sx = l + r, sy = t + b;\n  if (sx > 0.95) { l *= 0.95 / sx; r *= 0.95 / sx; }\n  if (sy > 0.95) { t *= 0.95 / sy; b *= 0.95 / sy; }\n  if (uP[4] > 0.5) return texture(uTex, vec2(l + uv.x * (1.0 - l - r), t + uv.y * (1.0 - t - b)));\n  if (uv.x < l || uv.x > 1.0 - r || uv.y < t || uv.y > 1.0 - b) return vec4(0.0);\n  return texture(uTex, uv);',
      ref: (uv, p) => {
        let [l, r, t, b] = p; const sx = l + r, sy = t + b;
        if (sx > 0.95) { l *= 0.95 / sx; r *= 0.95 / sx; } if (sy > 0.95) { t *= 0.95 / sy; b *= 0.95 / sy; }
        if (p[4] > 0.5) return [l + uv[0] * (1 - l - r), t + uv[1] * (1 - t - b)];
        return (uv[0] < l || uv[0] > 1 - r || uv[1] < t || uv[1] > 1 - b) ? null : uv;
      } },
    { id: 'shake', name: 'Rung', animated: true, params: [P('amount', 'Biên độ', 0, 0.2, 0.03), P('speed', 'Tốc độ (Hz)', 0.5, 30, 10), P('rotate', 'Xoay rung (°)', 0, 15, 0), P('edge', 'Phần ngoài ảnh (0 trong suốt · 1 kéo mép · 2 gương)', 0, 2, 1)], lib: GLSL_EDGE,
      glsl: 'float w = 6.28318530718 * uP[1] * uTime;\n  vec2 off = uP[0] * vec2(sin(w) + 0.5 * sin(2.31 * w + 1.3), sin(1.37 * w + 0.7) + 0.5 * sin(2.9 * w + 2.1)) / 1.5;\n  float a = radians(uP[2]) * sin(1.7 * w + 0.3), cs = cos(a), sn = sin(a), asp = uRes.x / uRes.y;\n  vec2 d = (uv - 0.5) * vec2(asp, 1.0);\n  vec2 r = vec2(d.x * cs + d.y * sn, -d.x * sn + d.y * cs);\n  return sampleEdge(vec2(r.x / asp, r.y) + 0.5 + off, uP[3]);',
      ref: (uv, p, env) => {
        const w = SHAKE_W * p[1] * env.t, off = [p[0] * (Math.sin(w) + 0.5 * Math.sin(2.31 * w + 1.3)) / 1.5, p[0] * (Math.sin(1.37 * w + 0.7) + 0.5 * Math.sin(2.9 * w + 2.1)) / 1.5];
        const a = p[2] * Math.PI / 180 * Math.sin(1.7 * w + 0.3), r = unrot([(uv[0] - 0.5) * env.aspect, uv[1] - 0.5], a);
        return edge([r[0] / env.aspect + 0.5 + off[0], r[1] + 0.5 + off[1]], p[3]);
      } }
  ];

  const ref = {}, ids = [];
  for (const d of DEFS) { ref[d.id] = d.ref; ids.push(d.id); if (V) V.register({ id: d.id, name: d.name, group: 'distort', params: d.params, glsl: d.glsl, lib: d.lib, animated: d.animated === true }); }
  /** Chạy bản tham chiếu: uv 0..1 + tham số (đối tượng, thiếu = mặc định, kẹp) + env { t, aspect } -> [u, v] điểm lấy mẫu trong ảnh gốc, hoặc null (điểm ra trong suốt). */
  function apply(id, uv, p, env) {
    const def = V && V.get(id); if (!def || !ref[id]) return undefined;
    const e = Object.assign({ t: 0, aspect: 1 }, env || {});
    return ref[id](uv, V.resolveParams(def, p), e);
  }
  const api = { IDS: ids, ref, apply, fold, edge, GLSL_EDGE, GLSL_FOLD };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.sledVfxDistortA = api;
})(typeof window !== 'undefined' ? window : globalThis);
