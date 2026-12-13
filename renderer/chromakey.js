'use strict';
/**
 * U8.5 — TÁCH PHÔNG (chroma key) cho clip video/ảnh. Dùng chung cho Preview, Program (cửa sổ Output) — SMIX nối ở U8.6 — qua mixer.js.
 * Nhận cấu hình `key` trong bản kết xuất cfx của clip (xem main/clipfx.js): { on, type:'color', color:'#rrggbb', thresh 0..1, soft 0..1, spill 0..1 }.
 *
 * Công thức (MỘT nơi duy nhất, cả CPU lẫn shader đều sinh từ các hằng số dưới đây — test chroma-math-test so khớp từng điểm ảnh):
 *   Y = 0,299 R + 0,587 G + 0,114 B ;  Cb = 0,564 (B − Y) ;  Cr = 0,713 (R − Y)        (BT.601, mỗi kênh 0..1)
 *   d = khoảng cách (Cb,Cr) của điểm ảnh tới (Cb,Cr) của màu phông
 *   alpha = smoothstep(thresh, thresh + max(soft, 0,001), d)                           (d nhỏ = giống màu phông = trong suốt)
 *   Khử ám màu: bỏ đi `spill` × (phần sắc độ nằm cùng hướng với màu phông) khỏi (Cb,Cr) của MỌI điểm ảnh (điểm ảnh ngả xanh thì bớt xanh, màu da không đổi)
 *   Đầu ra nhân sẵn alpha (premultiplied) để chồng lên lớp dưới đúng.
 *
 *   sledChroma.supported()            máy có WebGL2 dựng được shader? (kết quả nhớ lại). Không có -> hình hiện bình thường, hộp ⚙ báo «Máy không có WebGL…»
 *   sledChroma.attach(el, wrap, cfx)  gắn bộ tách cho <video>/<img> `el` trong khung `wrap`: dựng <canvas class="mx-key"> ngay sau `el`, giấu `el` (video vẫn chạy/giải mã),
 *                                     vẽ mỗi khung video MỚI (tối đa ~30 khung/giây, R5) qua shader. Trả { canvas, update(cfx), destroy(), drawNow(), readPixels(), stats() } hoặc null
 *                                     (cfx không bật tách / không có WebGL / quá trần / lỗi dựng) — null nghĩa là phần tử hiện bình thường như cũ.
 *                                     Lỗi vẽ 3 lần liên tiếp, mất ngữ cảnh WebGL hoặc video không cho đọc (SecurityError) -> tự gỡ bộ tách, `el` hiện lại (không để màn đen giữa buổi).
 *   sledChroma.count()                số bộ tách đang chạy (trần MAX_KEYERS = 6; mỗi bộ một ngữ cảnh WebGL)
 *   Thuần (test bằng node): keyChroma(hex), process([r,g,b], key) -> { r,g,b (0..255, chưa nhân alpha), a (0..1) }, normKey(raw), fragSource(), VERT
 */
(function (root) {
  const BT601 = Object.freeze({ kr: 0.299, kg: 0.587, kb: 0.114, cb: 0.564, cr: 0.713 });
  const DEFAULT_KEY = Object.freeze({ on: false, type: 'color', color: '#00ff00', thresh: 0.18, soft: 0.12, spill: 0.5 });
  const MAX_KEYERS = 6;          // trần số bộ tách cùng lúc (mỗi bộ = 1 ngữ cảnh WebGL)
  const MAX_CANVAS_W = 1920;     // canvas tối đa 1920 rộng (video 4K vẫn tách nhẹ; GPU tự co giãn khi hiện)
  const MIN_GAP_MS = 30;         // ≤ ~30 khung/giây (R5)
  const FAIL_MAX = 3;            // lỗi vẽ liên tiếp tối đa
  const COLOR_OK = /^#[0-9a-fA-F]{6}$/;

  const clamp = (v, lo, hi, d) => { const n = typeof v === 'string' && v.trim() === '' ? NaN : Number(v); return Number.isFinite(n) ? Math.min(hi, Math.max(lo, Math.round(n * 100) / 100)) : d; };
  const obj = o => (o && typeof o === 'object' && !Array.isArray(o) ? o : {});
  /** Chuẩn hoá lại cấu hình (cùng luật main/clipfx.js normKey — test so khớp). */
  function normKey(raw) {
    const o = obj(raw), d = DEFAULT_KEY;
    return { on: o.on === true, type: 'color', color: COLOR_OK.test(String(o.color == null ? '' : o.color)) ? String(o.color).toLowerCase() : d.color, thresh: clamp(o.thresh, 0, 1, d.thresh), soft: clamp(o.soft, 0, 1, d.soft), spill: clamp(o.spill, 0, 1, d.spill) };
  }

  const smooth = (e0, e1, x) => { const t = Math.min(1, Math.max(0, (x - e0) / (e1 - e0))); return t * t * (3 - 2 * t); };
  const ycc = (r, g, b) => { const y = BT601.kr * r + BT601.kg * g + BT601.kb * b; return { y, cb: (b - y) * BT601.cb, cr: (r - y) * BT601.cr }; };
  /** (Cb,Cr) của màu phông '#rrggbb'. */
  function keyChroma(hex) {
    const k = normKey({ color: hex }).color, v = [1, 3, 5].map(i => parseInt(k.slice(i, i + 2), 16) / 255), c = ycc(v[0], v[1], v[2]);
    return { cb: c.cb, cr: c.cr };
  }
  /** Một điểm ảnh (r,g,b 0..255) qua bộ tách: { r, g, b (0..255, CHƯA nhân alpha), a (0..1) }. Y hệt shader (làm bằng số thực 64 bit nên lệch tối đa ±1–2/255). */
  function process(rgb, keyRaw) {
    const k = normKey(keyRaw), kc = keyChroma(k.color);
    const c = ycc(rgb[0] / 255, rgb[1] / 255, rgb[2] / 255);
    let cb = c.cb, cr = c.cr;
    const d = Math.hypot(cb - kc.cb, cr - kc.cr), soft = Math.max(k.soft, 0.001);
    const a = smooth(k.thresh, k.thresh + soft, d);
    const kl = Math.hypot(kc.cb, kc.cr);
    if (kl > 1e-4 && k.spill > 0) {
      const ucb = kc.cb / kl, ucr = kc.cr / kl, pr = Math.max(0, cb * ucb + cr * ucr);
      cb -= k.spill * pr * ucb; cr -= k.spill * pr * ucr;
    }
    const R = c.y + cr / BT601.cr, B = c.y + cb / BT601.cb, G = (c.y - BT601.kr * R - BT601.kb * B) / BT601.kg;
    const q = v => Math.min(255, Math.max(0, v * 255));
    return { r: q(R), g: q(G), b: q(B), a };
  }

  const f = n => { const s = String(n); return s.indexOf('.') >= 0 ? s : s + '.0'; };   // GLSL cần dấu chấm thập phân
  const VERT = '#version 300 es\nout vec2 vUv;\nvoid main(){ vec2 p = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2); vUv = vec2(p.x, 1.0 - p.y); gl_Position = vec4(p * 2.0 - 1.0, 0.0, 1.0); }\n';
  /** Shader mảnh — sinh từ BT601 nên khớp process() ở trên. */
  function fragSource() {
    return '#version 300 es\nprecision highp float;\nuniform sampler2D uTex;\nuniform vec2 uKey;\nuniform vec3 uP;\nin vec2 vUv;\nout vec4 o;\n' +
      'void main(){\n' +
      '  vec3 c = texture(uTex, vUv).rgb;\n' +
      '  float y = dot(c, vec3(' + f(BT601.kr) + ', ' + f(BT601.kg) + ', ' + f(BT601.kb) + '));\n' +
      '  vec2 ch = vec2((c.b - y) * ' + f(BT601.cb) + ', (c.r - y) * ' + f(BT601.cr) + ');\n' +
      '  float d = distance(ch, uKey);\n' +
      '  float soft = max(uP.y, 0.001);\n' +
      '  float a = smoothstep(uP.x, uP.x + soft, d);\n' +
      '  float kl = length(uKey);\n' +
      '  if (kl > 0.0001 && uP.z > 0.0) { vec2 ku = uKey / kl; float pr = max(0.0, dot(ch, ku)); ch -= uP.z * pr * ku; }\n' +
      '  float r = y + ch.y / ' + f(BT601.cr) + ';\n' +
      '  float b = y + ch.x / ' + f(BT601.cb) + ';\n' +
      '  float g = (y - ' + f(BT601.kr) + ' * r - ' + f(BT601.kb) + ' * b) / ' + f(BT601.kg) + ';\n' +
      '  o = vec4(clamp(vec3(r, g, b), 0.0, 1.0) * a, a);\n' +
      '}\n';
  }

  // ------------------------------------------------------------------ phần cần trình duyệt (WebGL2)
  let supportedCache = null, live = 0, lastError = '';
  function compile(gl, type, src) {
    const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) { const m = gl.getShaderInfoLog(s) || 'shader'; gl.deleteShader(s); throw new Error(m); }
    return s;
  }
  function program(gl) {
    const p = gl.createProgram(), v = compile(gl, gl.VERTEX_SHADER, VERT), fs = compile(gl, gl.FRAGMENT_SHADER, fragSource());
    gl.attachShader(p, v); gl.attachShader(p, fs); gl.linkProgram(p); gl.deleteShader(v); gl.deleteShader(fs);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) { const m = gl.getProgramInfoLog(p) || 'link'; gl.deleteProgram(p); throw new Error(m); }
    return p;
  }
  const hasDom = () => typeof document !== 'undefined' && !!document.createElement;
  function ctx(canvas) { try { return canvas.getContext('webgl2', { alpha: true, premultipliedAlpha: true, antialias: false, depth: false, stencil: false, preserveDrawingBuffer: false }); } catch (e) { return null; } }

  /** Có WebGL2 và dựng được shader không? (thử một lần rồi nhớ). */
  function supported() {
    if (supportedCache !== null) return supportedCache;
    supportedCache = false;
    if (!hasDom()) return false;
    try {
      const c = document.createElement('canvas'); c.width = c.height = 2;
      const gl = ctx(c);
      if (gl) { const p = program(gl); gl.deleteProgram(p); supportedCache = true; const lc = gl.getExtension('WEBGL_lose_context'); if (lc) lc.loseContext(); }
    } catch (e) { supportedCache = false; lastError = String(e && e.message || e).slice(0, 120); }
    return supportedCache;
  }
  const resetSupported = () => { supportedCache = null; };   // cho test

  function attach(el, wrap, cfx) {
    const c0 = obj(cfx), key0 = c0.key && c0.key.on === true ? normKey(c0.key) : null;
    if (!key0 || !el || !wrap || (el.tagName !== 'VIDEO' && el.tagName !== 'IMG')) return null;
    if (live >= MAX_KEYERS || !supported()) return null;
    const isVideo = el.tagName === 'VIDEO', doc = el.ownerDocument || document;
    // Đọc điểm ảnh vào WebGL cần nguồn "cùng gốc" hoặc có CORS: video/ảnh đi qua proxy cục bộ (có header CORS) nên đặt crossOrigin TRƯỚC khi có src.
    if (!el.getAttribute('src') && !el.crossOrigin) el.crossOrigin = 'anonymous';
    const canvas = doc.createElement('canvas'); canvas.className = 'mx-key'; canvas.setAttribute('aria-hidden', 'true'); canvas.width = 2; canvas.height = 2;
    canvas.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;display:block;object-fit:cover';
    const gl = ctx(canvas); if (!gl) return null;
    let prog = null, tex = null, uKey = null, uP = null, vao = null;
    try {
      prog = program(gl); uKey = gl.getUniformLocation(prog, 'uKey'); uP = gl.getUniformLocation(prog, 'uP');
      vao = gl.createVertexArray(); tex = gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D, tex);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      gl.useProgram(prog); gl.uniform1i(gl.getUniformLocation(prog, 'uTex'), 0); gl.bindVertexArray(vao);
    } catch (e) { lastError = String(e && e.message || e).slice(0, 120); return null; }

    const S = { dead: false, fails: 0, last: 0, frames: 0, handle: 0, timer: 0, key: key0, w: 0, h: 0, reason: '' };
    live++;
    el.parentNode === wrap ? wrap.insertBefore(canvas, el.nextSibling) : wrap.appendChild(canvas);
    const fx = root.sledClipFx; if (fx && fx.apply) fx.apply(canvas, c0);   // cùng khung hình / màu / vị trí / cắt như phần tử gốc
    const prevVis = el.style.visibility; el.style.visibility = 'hidden';   // video vẫn chạy và giải mã bình thường

    function setUniforms() {
      const kc = keyChroma(S.key.color);
      gl.uniform2f(uKey, kc.cb, kc.cr); gl.uniform3f(uP, S.key.thresh, S.key.soft, S.key.spill);
    }
    function paint() {
      const iw = isVideo ? el.videoWidth : el.naturalWidth, ih = isVideo ? el.videoHeight : el.naturalHeight;
      if (!iw || !ih || (isVideo && el.readyState < 2)) return false;
      const cw = Math.min(iw, MAX_CANVAS_W), chh = Math.max(1, Math.round(ih * cw / iw));
      if (S.w !== cw || S.h !== chh) { canvas.width = S.w = cw; canvas.height = S.h = chh; }
      gl.viewport(0, 0, cw, chh);
      gl.bindTexture(gl.TEXTURE_2D, tex);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, el);
      setUniforms();
      gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT); gl.drawArrays(gl.TRIANGLES, 0, 3);
      S.frames++; S.fails = 0; return true;
    }
    function step() {
      if (S.dead) return;
      try { paint(); }
      catch (e) {
        S.fails++;
        const sec = e && (e.name === 'SecurityError' || /tainted|cross-origin/i.test(String(e.message)));
        if (sec) fail('security'); else if (S.fails >= FAIL_MAX) fail('error');
      }
    }
    function fail(reason) {   // gỡ bộ tách, hiện lại phần tử gốc: tách phông hỏng thì hình vẫn lên bình thường
      if (S.dead) return; S.reason = reason; lastError = reason; destroy();
    }
    function destroy() {
      if (S.dead && !canvas.parentNode) return;
      S.dead = true; live = Math.max(0, live - 1);
      try { if (S.handle && el.cancelVideoFrameCallback) el.cancelVideoFrameCallback(S.handle); } catch (e) { /* ignore */ }
      clearInterval(S.timer); S.handle = S.timer = 0;
      el.removeEventListener('load', onLoad); canvas.removeEventListener('webglcontextlost', onLost);
      try { const lc = gl.getExtension('WEBGL_lose_context'); if (lc) lc.loseContext(); } catch (e) { /* ignore */ }
      if (canvas.parentNode) canvas.parentNode.removeChild(canvas);
      el.style.visibility = prevVis;
    }
    const onLost = e => { try { e.preventDefault(); } catch (x) { /* ignore */ } fail('contextlost'); };
    const onLoad = () => step();
    canvas.addEventListener('webglcontextlost', onLost);

    if (isVideo) {
      const hidden = () => !!(doc && doc.hidden);
      if (typeof el.requestVideoFrameCallback === 'function') {
        const tick = () => {
          if (S.dead) return;
          const now = (typeof performance !== 'undefined' ? performance.now() : Date.now());
          if (now - S.last >= MIN_GAP_MS && !hidden()) { S.last = now; step(); }
          if (!S.dead) S.handle = el.requestVideoFrameCallback(tick);
        };
        S.handle = el.requestVideoFrameCallback(tick);
      } else {
        let lastT = -1;
        S.timer = setInterval(() => { if (hidden()) return; const t = el.currentTime; if (t !== lastT) { lastT = t; step(); } }, 33);
      }
      if (el.readyState >= 2) step();
    } else if (el.complete && el.naturalWidth) step();
    else el.addEventListener('load', onLoad);

    return {
      canvas,
      update(cfx2) {
        if (S.dead) return false;
        const c = obj(cfx2), k = c.key && c.key.on === true ? normKey(c.key) : null;
        if (!k) { destroy(); return false; }
        S.key = k; if (fx && fx.apply) fx.apply(canvas, c); step(); return true;
      },
      drawNow() { if (S.dead) return false; try { return paint(); } catch (e) { return false; } },
      /** Đọc lại điểm ảnh (đã nhân alpha) vừa vẽ — CHỈ để test (phải gọi ngay sau drawNow, cùng một nhịp). */
      readPixels() { const out = new Uint8Array(S.w * S.h * 4); gl.readPixels(0, 0, S.w, S.h, gl.RGBA, gl.UNSIGNED_BYTE, out); return { w: S.w, h: S.h, data: out }; },
      destroy,
      isDead: () => S.dead,
      stats: () => ({ frames: S.frames, fails: S.fails, reason: S.reason, w: S.w, h: S.h })
    };
  }

  const api = { BT601, DEFAULT_KEY, MAX_KEYERS, MAX_CANVAS_W, MIN_GAP_MS, normKey, keyChroma, process, VERT, fragSource, supported, resetSupported, attach, count: () => live, lastError: () => lastError };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.sledChroma = api;
})(typeof window !== 'undefined' ? window : globalThis);
