'use strict';
/**
 * U9.2 — NHÓM «MÀU» của Video FX: 11 hiệu ứng đăng ký vào renderer/vfx.js (sledVfx.register). Mỗi hiệu ứng có MỘT bản GLSL (chạy trên GPU) và MỘT bản
 * tham chiếu bằng JS (`ref[id](rgb01, params)` -> rgb01) cùng công thức, để test (vfx-color-test) kiểm công thức bằng số và (vfx-color-ui-test) so GPU với CPU từng điểm ảnh.
 * Mọi hiệu ứng giữ nguyên alpha, tham số thiếu = mặc định, kẹp trong khoảng. Độ sáng nền BT.601: Y = 0,299 R + 0,587 G + 0,114 B.
 *   brightcontrast  Sáng/Tương phản   brightness −1…1 (0) · contrast −1…1 (0)       out = (c − 0,5)·(1 + contrast) + 0,5 + brightness
 *   huerotate       Xoay sắc độ       hue −180…180° (0)                              xoay trong không gian YIQ, chiều dương giống CSS hue-rotate (đỏ → lục ở +120°)
 *   saturation      Bão hoà           amount 0…2 (1)                                 mix(Y, c, amount)
 *   blackwhite      Đen trắng         amount 0…1 (1)                                 mix(c, Y, amount)
 *   sepia           Nâu cổ điển       amount 0…1 (1)                                 ma trận sepia chuẩn
 *   invert          Đảo màu           amount 0…1 (1)                                 mix(c, 1 − c, amount)
 *   colorize        Nhuộm màu         hue 0…360 (200) · sat 0…1 (0,6) · amount 0…1 (1)    mix(c, Y · hsv(hue, sat, 1), amount)
 *   duotone         Hai tông màu      shadow 0…360 (250) · light 0…360 (40) · sat 0…1 (0,8)   mix(hsv(shadow, sat, 0,2), hsv(light, 0,6·sat, 1), Y)
 *   rainbowmap      Bản đồ cầu vồng   shift 0…1 (0) · cycles 0,25…4 (1) · amount 0…1 (1)   mix(c, hsv(fract(shift + Y·cycles), 1, 1), amount)
 *   posterize       Giảm mức màu      levels 2…16 (4)                                out = min(1, floor(c·n) / (n − 1)), n = làm tròn(levels)
 *   threshold       Ngưỡng đen/trắng  level 0…1 (0,5) · soft 0…0,5 (0)              out = smoothstep(level, level + max(soft, 0,001), Y)
 */
(function (root) {
  const V = typeof module !== 'undefined' && module.exports ? require('./vfx') : root.sledVfx;
  const Y3 = [0.299, 0.587, 0.114];
  const clamp01 = v => Math.min(1, Math.max(0, v));
  const luma = c => Y3[0] * c[0] + Y3[1] * c[1] + Y3[2] * c[2];
  const mix = (a, b, t) => a + (b - a) * t;
  const fract = x => x - Math.floor(x);
  const smooth = (e0, e1, x) => { const t = clamp01((x - e0) / (e1 - e0)); return t * t * (3 - 2 * t); };
  /** h 0..1, s, v -> [r,g,b] 0..1 (cùng công thức với hsv2rgb của shader). */
  function hsv(h, s, v) {
    const f = k => { const p = Math.abs(fract(h + k) * 6 - 3); return v * mix(1, clamp01(p - 1), s); };
    return [f(0), f(2 / 3), f(1 / 3)];
  }
  const HSV_LIB = 'vec3 hsv2rgb(vec3 c){ vec3 p = abs(fract(c.xxx + vec3(0.0, 2.0 / 3.0, 1.0 / 3.0)) * 6.0 - 3.0); return c.z * mix(vec3(1.0), clamp(p - 1.0, 0.0, 1.0), c.y); }';
  const LUMA = 'dot(c.rgb, vec3(0.299, 0.587, 0.114))';
  const P = (key, label, min, max, def) => ({ key, label, min, max, def });

  const DEFS = [
    { id: 'brightcontrast', name: 'Sáng / Tương phản', params: [P('brightness', 'Độ sáng', -1, 1, 0), P('contrast', 'Tương phản', -1, 1, 0)],
      glsl: 'vec4 c = texture(uTex, uv); return vec4(clamp((c.rgb - 0.5) * (1.0 + uP[1]) + 0.5 + uP[0], 0.0, 1.0), c.a);',
      ref: (c, p) => c.map(v => clamp01((v - 0.5) * (1 + p[1]) + 0.5 + p[0])) },
    { id: 'huerotate', name: 'Xoay sắc độ', params: [P('hue', 'Sắc độ (°)', -180, 180, 0)],
      glsl: 'vec4 c = texture(uTex, uv); float a = radians(uP[0]), cs = cos(a), sn = sin(a);\n  float y = ' + LUMA + ', i = dot(c.rgb, vec3(0.596, -0.274, -0.322)), q = dot(c.rgb, vec3(0.211, -0.523, 0.312));\n  float i2 = i * cs + q * sn, q2 = q * cs - i * sn;\n  return vec4(clamp(vec3(y + 0.956 * i2 + 0.621 * q2, y - 0.272 * i2 - 0.647 * q2, y - 1.106 * i2 + 1.703 * q2), 0.0, 1.0), c.a);',
      ref: (c, p) => { const a = p[0] * Math.PI / 180, cs = Math.cos(a), sn = Math.sin(a), y = luma(c), i = 0.596 * c[0] - 0.274 * c[1] - 0.322 * c[2], q = 0.211 * c[0] - 0.523 * c[1] + 0.312 * c[2], i2 = i * cs + q * sn, q2 = q * cs - i * sn;
        return [y + 0.956 * i2 + 0.621 * q2, y - 0.272 * i2 - 0.647 * q2, y - 1.106 * i2 + 1.703 * q2].map(clamp01); } },
    { id: 'saturation', name: 'Bão hoà màu', params: [P('amount', 'Mức', 0, 2, 1)],
      glsl: 'vec4 c = texture(uTex, uv); return vec4(clamp(mix(vec3(' + LUMA + '), c.rgb, uP[0]), 0.0, 1.0), c.a);',
      ref: (c, p) => { const y = luma(c); return c.map(v => clamp01(mix(y, v, p[0]))); } },
    { id: 'blackwhite', name: 'Đen trắng', params: [P('amount', 'Mức', 0, 1, 1)],
      glsl: 'vec4 c = texture(uTex, uv); return vec4(mix(c.rgb, vec3(' + LUMA + '), uP[0]), c.a);',
      ref: (c, p) => { const y = luma(c); return c.map(v => mix(v, y, p[0])); } },
    { id: 'sepia', name: 'Nâu cổ điển', params: [P('amount', 'Mức', 0, 1, 1)],
      glsl: 'vec4 c = texture(uTex, uv); vec3 s = vec3(dot(c.rgb, vec3(0.393, 0.769, 0.189)), dot(c.rgb, vec3(0.349, 0.686, 0.168)), dot(c.rgb, vec3(0.272, 0.534, 0.131)));\n  return vec4(mix(c.rgb, clamp(s, 0.0, 1.0), uP[0]), c.a);',
      ref: (c, p) => { const s = [0.393 * c[0] + 0.769 * c[1] + 0.189 * c[2], 0.349 * c[0] + 0.686 * c[1] + 0.168 * c[2], 0.272 * c[0] + 0.534 * c[1] + 0.131 * c[2]].map(clamp01); return c.map((v, i) => mix(v, s[i], p[0])); } },
    { id: 'invert', name: 'Đảo màu', params: [P('amount', 'Mức', 0, 1, 1)],
      glsl: 'vec4 c = texture(uTex, uv); return vec4(mix(c.rgb, 1.0 - c.rgb, uP[0]), c.a);',
      ref: (c, p) => c.map(v => mix(v, 1 - v, p[0])) },
    { id: 'colorize', name: 'Nhuộm màu', params: [P('hue', 'Sắc độ (°)', 0, 360, 200), P('sat', 'Độ đậm', 0, 1, 0.6), P('amount', 'Mức', 0, 1, 1)], lib: HSV_LIB,
      glsl: 'vec4 c = texture(uTex, uv); vec3 t = hsv2rgb(vec3(uP[0] / 360.0, uP[1], 1.0));\n  return vec4(mix(c.rgb, ' + LUMA + ' * t, uP[2]), c.a);',
      ref: (c, p) => { const t = hsv(p[0] / 360, p[1], 1), y = luma(c); return c.map((v, i) => mix(v, y * t[i], p[2])); } },
    { id: 'duotone', name: 'Hai tông màu', params: [P('shadow', 'Tông tối (°)', 0, 360, 250), P('light', 'Tông sáng (°)', 0, 360, 40), P('sat', 'Độ đậm', 0, 1, 0.8)], lib: HSV_LIB,
      glsl: 'vec4 c = texture(uTex, uv); vec3 sh = hsv2rgb(vec3(uP[0] / 360.0, uP[2], 0.2)), li = hsv2rgb(vec3(uP[1] / 360.0, uP[2] * 0.6, 1.0));\n  return vec4(mix(sh, li, ' + LUMA + '), c.a);',
      ref: (c, p) => { const sh = hsv(p[0] / 360, p[2], 0.2), li = hsv(p[1] / 360, p[2] * 0.6, 1), y = luma(c); return sh.map((v, i) => mix(v, li[i], y)); } },
    { id: 'rainbowmap', name: 'Bản đồ cầu vồng', params: [P('shift', 'Lệch', 0, 1, 0), P('cycles', 'Số vòng', 0.25, 4, 1), P('amount', 'Mức', 0, 1, 1)], lib: HSV_LIB,
      glsl: 'vec4 c = texture(uTex, uv); vec3 r = hsv2rgb(vec3(fract(uP[0] + ' + LUMA + ' * uP[1]), 1.0, 1.0));\n  return vec4(mix(c.rgb, r, uP[2]), c.a);',
      ref: (c, p) => { const r = hsv(fract(p[0] + luma(c) * p[1]), 1, 1); return c.map((v, i) => mix(v, r[i], p[2])); } },
    { id: 'posterize', name: 'Giảm mức màu', params: [P('levels', 'Số mức', 2, 16, 4)],
      glsl: 'vec4 c = texture(uTex, uv); float n = max(2.0, floor(uP[0] + 0.5));\n  return vec4(min(vec3(1.0), floor(c.rgb * n) / (n - 1.0)), c.a);',
      ref: (c, p) => { const n = Math.max(2, Math.floor(p[0] + 0.5)); return c.map(v => Math.min(1, Math.floor(v * n) / (n - 1))); } },
    { id: 'threshold', name: 'Ngưỡng đen / trắng', params: [P('level', 'Ngưỡng', 0, 1, 0.5), P('soft', 'Độ mềm', 0, 0.5, 0)],
      glsl: 'vec4 c = texture(uTex, uv); float v = smoothstep(uP[0], uP[0] + max(uP[1], 0.001), ' + LUMA + ');\n  return vec4(vec3(v), c.a);',
      ref: (c, p) => { const v = smooth(p[0], p[0] + Math.max(p[1], 0.001), luma(c)); return [v, v, v]; } }
  ];

  const ref = {}, ids = [];
  for (const d of DEFS) { ref[d.id] = d.ref; ids.push(d.id); if (V) V.register({ id: d.id, name: d.name, group: 'color', params: d.params, glsl: d.glsl, lib: d.lib }); }
  /** Chạy bản tham chiếu: rgb 0..255 + tham số (đối tượng, thiếu = mặc định, kẹp) -> rgb 0..255 (làm tròn). */
  function apply(id, rgb255, p) {
    const def = V && V.get(id); if (!def || !ref[id]) return null;
    const out = ref[id](rgb255.map(v => v / 255), V.resolveParams(def, p));
    return out.map(v => Math.round(clamp01(v) * 255));
  }
  const api = { IDS: ids, ref, apply, hsv, luma };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.sledVfxColor = api;
})(typeof window !== 'undefined' ? window : globalThis);
