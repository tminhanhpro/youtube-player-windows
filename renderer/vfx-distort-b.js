'use strict';
/**
 * U9.4 — NHÓM «BIẾN DẠNG (B)» của Video FX: 6 hiệu ứng đăng ký vào renderer/vfx.js (sledVfx.register, group 'distort'):
 * Kaleidoscope, Twirl, Wave Warp, Ripple, Fish Eye, Tunnel. Như nhóm (A), chỉ DỜI điểm lấy mẫu; mỗi hiệu ứng có MỘT bản GLSL và MỘT bản tham chiếu JS `ref[id](uv, p, env)` -> [u, v] | null
 * cùng công thức (xem vfx-distort-a.js: `edge`, env = { t, aspect }, uv.y = 0 là mép trên). Mọi phép đo khoảng cách/xoay đều BÙ TỈ LỆ KHUNG (vòng tròn vẫn tròn ở 16:9 hay màn LED dài);
 * bán kính tính theo CHIỀU CAO khung (0,5 = nửa chiều cao). Dùng lại `sampleEdge` / `vfold` của nhóm (A) nên nạp SAU vfx-distort-a.js.
 *   kaleido   Kính vạn hoa  segments 2…16 (6) · angle −180…180° (0) · zoom 0,25…4 (1) · edge 0…2 (2)    chia khung thành `segments` múi quanh tâm, lấy một múi rồi gập gương sang các múi còn lại; angle xoay nội dung trong múi
 *   twirl     Xoáy          angle −720…720° (180) · radius 0,05…1,5 (0,5) · cx, cy 0…1 (0,5) · edge 0…2 (1)   xoay tăng dần về tâm: góc = angle·(1 − r/radius)² (ngoài bán kính giữ nguyên); dương = chiều kim đồng hồ
 *   wavewarp  Sóng uốn      ampx 0…0,15 (0,02) · ampy 0…0,15 (0) · freq 1…30 (8) · speed −4…4 (0,5) · edge 0…2 (1)   dịch ngang theo sin của chiều dọc (ampx) và dịch dọc theo sin của chiều ngang (ampy); freq = số sóng/khung; speed = chu kỳ/giây; hiệu ứng động
 *   ripple    Gợn nước      amp 0…0,08 (0,02) · wavelength 0,02…0,5 (0,1) · speed −2…2 (0,6) · decay 0…8 (2) · cx, cy 0…1 (0,5) · edge 0…2 (1)   sóng toả tròn từ tâm, yếu dần theo exp(−decay·r); speed dương = sóng chạy ra ngoài; hiệu ứng động
 *   fisheye   Mắt cá        strength −1…1 (0,6) · radius 0,1…1,5 (0,7) · cx, cy 0…1 (0,5) · edge 0…2 (1)   dương = phồng (phóng to tâm), âm = thắt; trong bán kính: nguồn = d·(1 − strength·(1 − (r/radius)²)), mép bán kính liền mạch
 *   tunnel    Đường hầm     arms 1…8 (2) · depth 0,02…1 (0,15) · speed −3…3 (0,4) · spin −1…1 (0,1)   dựng đường hầm quanh tâm: góc → trục ngang của ảnh (lặp `arms` lần, gập gương), 1/khoảng cách → trục dọc (chạy theo speed, xoay theo spin); luôn lấp đầy khung; hiệu ứng động
 */
(function (root) {
  const V = typeof module !== 'undefined' && module.exports ? require('./vfx') : root.sledVfx;
  const A = typeof module !== 'undefined' && module.exports ? require('./vfx-distort-a') : root.sledVfxDistortA;
  const mod = (x, y) => x - y * Math.floor(x / y);
  const fract = x => x - Math.floor(x);
  const rnd = v => Math.floor(v + 0.5);
  const rad = d => d * Math.PI / 180;
  const TAU = 6.28318530718;
  const P = (key, label, min, max, def) => ({ key, label, min, max, def });
  const EDGE = (def) => P('edge', 'Phần ngoài ảnh (0 trong suốt · 1 kéo mép · 2 gương)', 0, 2, def);
  const unrot = (d, a) => { const cs = Math.cos(a), sn = Math.sin(a); return [d[0] * cs + d[1] * sn, -d[0] * sn + d[1] * cs]; };
  const ang = d => (Math.abs(d[0]) + Math.abs(d[1]) > 0 ? Math.atan2(d[1], d[0]) : 0);
  const ABOUT = 'float asp = uRes.x / uRes.y;';

  const DEFS = [
    { id: 'kaleido', name: 'Kính vạn hoa', params: [P('segments', 'Số múi', 2, 16, 6), P('angle', 'Xoay nội dung (°)', -180, 180, 0), P('zoom', 'Phóng to', 0.25, 4, 1), EDGE(2)], lib: A.GLSL_EDGE,
      glsl: ABOUT + '\n  float n = floor(uP[0] + 0.5), seg = ' + TAU + ' / n;\n  vec2 d = (uv - 0.5) * vec2(asp, 1.0); float r = length(d);\n  float a = (abs(d.x) + abs(d.y) > 0.0) ? mod(atan(d.y, d.x), seg) : 0.0;\n  a = a > seg * 0.5 ? seg - a : a; a += radians(uP[1]);\n  vec2 q = r * vec2(cos(a), sin(a)) / uP[2];\n  return sampleEdge(vec2(q.x / asp, q.y) + 0.5, uP[3]);',
      ref: (uv, p, env) => {
        const n = rnd(p[0]), seg = TAU / n, d = [(uv[0] - 0.5) * env.aspect, uv[1] - 0.5], r = Math.hypot(d[0], d[1]);
        let a = (Math.abs(d[0]) + Math.abs(d[1]) > 0) ? mod(Math.atan2(d[1], d[0]), seg) : 0; a = a > seg * 0.5 ? seg - a : a; a += rad(p[1]);
        const q = [r * Math.cos(a) / p[2], r * Math.sin(a) / p[2]];
        return A.edge([q[0] / env.aspect + 0.5, q[1] + 0.5], p[3]);
      } },
    { id: 'twirl', name: 'Xoáy', params: [P('angle', 'Góc xoáy ở tâm (°)', -720, 720, 180), P('radius', 'Bán kính', 0.05, 1.5, 0.5), P('cx', 'Tâm ngang', 0, 1, 0.5), P('cy', 'Tâm dọc', 0, 1, 0.5), EDGE(1)], lib: A.GLSL_EDGE,
      glsl: ABOUT + '\n  vec2 c = vec2(uP[2], uP[3]); vec2 d = (uv - c) * vec2(asp, 1.0);\n  float t = clamp(1.0 - length(d) / uP[1], 0.0, 1.0), a = radians(uP[0]) * t * t, cs = cos(a), sn = sin(a);\n  vec2 s = vec2(d.x * cs + d.y * sn, -d.x * sn + d.y * cs);\n  return sampleEdge(vec2(s.x / asp, s.y) + c, uP[4]);',
      ref: (uv, p, env) => {
        const c = [p[2], p[3]], d = [(uv[0] - c[0]) * env.aspect, uv[1] - c[1]], t = Math.min(1, Math.max(0, 1 - Math.hypot(d[0], d[1]) / p[1])), s = unrot(d, rad(p[0]) * t * t);
        return A.edge([s[0] / env.aspect + c[0], s[1] + c[1]], p[4]);
      } },
    { id: 'wavewarp', name: 'Sóng uốn', animated: true, params: [P('ampx', 'Biên độ ngang', 0, 0.15, 0.02), P('ampy', 'Biên độ dọc', 0, 0.15, 0), P('freq', 'Số sóng / khung', 1, 30, 8), P('speed', 'Tốc độ (chu kỳ/giây)', -4, 4, 0.5), EDGE(1)], lib: A.GLSL_EDGE,
      glsl: 'float ph = uP[3] * uTime;\n  vec2 s = uv + vec2(uP[0] * sin(' + TAU + ' * fract(uP[2] * uv.y + ph)), uP[1] * sin(' + TAU + ' * fract(uP[2] * uv.x + ph)));\n  return sampleEdge(s, uP[4]);',
      ref: (uv, p, env) => {
        const ph = p[3] * env.t;
        return A.edge([uv[0] + p[0] * Math.sin(TAU * fract(p[2] * uv[1] + ph)), uv[1] + p[1] * Math.sin(TAU * fract(p[2] * uv[0] + ph))], p[4]);
      } },
    { id: 'ripple', name: 'Gợn nước', animated: true, params: [P('amp', 'Biên độ', 0, 0.08, 0.02), P('wavelength', 'Bước sóng', 0.02, 0.5, 0.1), P('speed', 'Tốc độ (chu kỳ/giây)', -2, 2, 0.6), P('decay', 'Tắt dần theo khoảng cách', 0, 8, 2), P('cx', 'Tâm ngang', 0, 1, 0.5), P('cy', 'Tâm dọc', 0, 1, 0.5), EDGE(1)], lib: A.GLSL_EDGE,
      glsl: ABOUT + '\n  vec2 c = vec2(uP[4], uP[5]); vec2 d = (uv - c) * vec2(asp, 1.0); float r = length(d);\n  vec2 dir = r > 0.00001 ? d / r : vec2(0.0);\n  float w = uP[0] * sin(' + TAU + ' * (r / uP[1] - fract(uP[2] * uTime))) * exp(-uP[3] * r);\n  vec2 s = d + dir * w;\n  return sampleEdge(vec2(s.x / asp, s.y) + c, uP[6]);',
      ref: (uv, p, env) => {
        const c = [p[4], p[5]], d = [(uv[0] - c[0]) * env.aspect, uv[1] - c[1]], r = Math.hypot(d[0], d[1]), dir = r > 0.00001 ? [d[0] / r, d[1] / r] : [0, 0];
        const w = p[0] * Math.sin(TAU * (r / p[1] - fract(p[2] * env.t))) * Math.exp(-p[3] * r), s = [d[0] + dir[0] * w, d[1] + dir[1] * w];
        return A.edge([s[0] / env.aspect + c[0], s[1] + c[1]], p[6]);
      } },
    { id: 'fisheye', name: 'Mắt cá', params: [P('strength', 'Độ phồng (âm = thắt)', -1, 1, 0.6), P('radius', 'Bán kính', 0.1, 1.5, 0.7), P('cx', 'Tâm ngang', 0, 1, 0.5), P('cy', 'Tâm dọc', 0, 1, 0.5), EDGE(1)], lib: A.GLSL_EDGE,
      glsl: ABOUT + '\n  vec2 c = vec2(uP[2], uP[3]); vec2 d = (uv - c) * vec2(asp, 1.0); float p = length(d) / uP[1];\n  vec2 s = d * (p < 1.0 ? 1.0 - uP[0] * (1.0 - p * p) : 1.0);\n  return sampleEdge(vec2(s.x / asp, s.y) + c, uP[4]);',
      ref: (uv, p, env) => {
        const c = [p[2], p[3]], d = [(uv[0] - c[0]) * env.aspect, uv[1] - c[1]], q = Math.hypot(d[0], d[1]) / p[1], f = q < 1 ? 1 - p[0] * (1 - q * q) : 1;
        return A.edge([d[0] * f / env.aspect + c[0], d[1] * f + c[1]], p[4]);
      } },
    { id: 'tunnel', name: 'Đường hầm', animated: true, params: [P('arms', 'Số lần lặp quanh tâm', 1, 8, 2), P('depth', 'Độ sâu', 0.02, 1, 0.15), P('speed', 'Tốc độ bay (chu kỳ/giây)', -3, 3, 0.4), P('spin', 'Xoay (vòng/giây)', -1, 1, 0.1)], lib: A.GLSL_FOLD,
      glsl: ABOUT + '\n  float n = floor(uP[0] + 0.5); vec2 d = (uv - 0.5) * vec2(asp, 1.0); float r = max(length(d), 0.0001);\n  float th = (abs(d.x) + abs(d.y) > 0.0) ? atan(d.y, d.x) : 0.0;\n  float a = fract(th / ' + TAU + ' * n + uP[3] * uTime), z = fract(uP[1] / r - uP[2] * uTime);\n  return texture(uTex, vec2(vfold(2.0 * a), vfold(2.0 * z)));',
      ref: (uv, p, env) => {
        const n = rnd(p[0]), d = [(uv[0] - 0.5) * env.aspect, uv[1] - 0.5], r = Math.max(Math.hypot(d[0], d[1]), 0.0001);
        const a = fract(ang(d) / TAU * n + p[3] * env.t), z = fract(p[1] / r - p[2] * env.t);
        return [A.fold(2 * a), A.fold(2 * z)];
      } }
  ];

  const ref = {}, ids = [];
  for (const d of DEFS) { ref[d.id] = d.ref; ids.push(d.id); if (V) V.register({ id: d.id, name: d.name, group: 'distort', params: d.params, glsl: d.glsl, lib: d.lib, animated: d.animated === true }); }
  /** Chạy bản tham chiếu: uv 0..1 + tham số (đối tượng, thiếu = mặc định, kẹp) + env { t, aspect } -> [u, v] điểm lấy mẫu trong ảnh gốc, hoặc null (điểm ra trong suốt). */
  function apply(id, uv, p, env) {
    const def = V && V.get(id); if (!def || !ref[id]) return undefined;
    return ref[id](uv, V.resolveParams(def, p), Object.assign({ t: 0, aspect: 1 }, env || {}));
  }
  const api = { IDS: ids, ref, apply };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.sledVfxDistortB = api;
})(typeof window !== 'undefined' ? window : globalThis);
