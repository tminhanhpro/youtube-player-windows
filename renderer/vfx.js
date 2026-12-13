'use strict';
/**
 * U9.1 — KHUNG SHADER cho HIỆU ỨNG VIDEO theo lớp SMIX (Video FX). U9.1 chỉ dựng KHUNG: sổ đăng ký hiệu ứng, chuỗi tối đa 4 hiệu ứng mỗi lớp, bộ vẽ WebGL2 nhiều lượt.
 * Các hiệu ứng thật (Màu · Biến dạng) đăng ký ở U9.2–U9.4 bằng `sledVfx.register(def)`; chưa đăng ký hiệu ứng nào thì mọi lớp vẫn là <video> như cũ.
 *
 * Dữ liệu (lưu trong `layer.fx` của kmix, tuỳ chọn — R2): mảng ≤ 4 mục `{ id, on?:false, p?:{ khoá: số } }`. Thiếu/hỏng = không hiệu ứng. Id lạ (chưa đăng ký) được GIỮ trong dữ liệu nhưng bộ vẽ bỏ qua.
 *
 * Phần THUẦN (kiểm bằng node):
 *   normList(raw)              chuẩn hoá hình dạng (không cần sổ đăng ký): id hợp lệ, ≤ 4 mục, `on:false` chỉ ghi khi tắt, `p` ≤ 8 khoá số hữu hạn. Hỏng -> [].
 *   register(def) -> bool      def = { id, name, group:'color'|'distort', params:[{key,label,min,max,def}], glsl, animated? }. glsl = thân hàm `vec4 fx(vec2 uv)` (tuỳ chọn `lib` = hàm phụ GLSL đặt trước nó) (đọc `texture(uTex, uv)`, uniform `uP[i]` theo thứ tự params,
 *                              `uTime` giây, `uRes` px; uv.y = 0 là mép TRÊN của hình). Trùng id / def hỏng -> false.
 *   get(id) · list() · unregister(id)
 *   resolveParams(def, p)      -> mảng số đúng thứ tự params, kẹp min..max, thiếu = giá trị mặc định
 *   plan(list)                 -> [{ def, params:[…], animated }] — chỉ các mục đang bật và đã đăng ký, tối đa 4
 *   signature(list)            chuỗi so sánh hai danh sách (đổi chuỗi = phải đặt lại bộ vẽ)
 *   fragSource(def) · VERT     mã shader (GLSL ES 3.00)
 * Phần cần trình duyệt (WebGL2):
 *   supported()                máy dựng được shader WebGL2? (nhớ kết quả)
 *   attach(el, wrap, list, { cfx })  gắn bộ vẽ cho <video>/<img> `el` trong khung `wrap`: dựng <canvas class="mx-vfx"> ngay sau `el`, giấu `el` (video vẫn chạy/giải mã), vẽ chuỗi hiệu ứng
 *                              qua các lượt shader (lượt 1 đọc video, lượt cuối ra canvas, giữa là hai ảnh đệm). Tối đa ~30 khung/giây (R5), cửa sổ ẩn thì không vẽ.
 *                              Trả { canvas, update(list,cfx), destroy(), isDead(), stats(), meter, drawNow(), readPixels() } hoặc null (không hiệu ứng nào dùng được / không WebGL / quá trần MAX_CTL / lỗi dựng).
 *                              Hiệu ứng nào dịch shader hỏng -> bỏ riêng hiệu ứng đó, các hiệu ứng khác vẫn chạy. Lỗi VẼ 3 khung liên tiếp / mất ngữ cảnh / nguồn không đọc được -> tự gỡ cả bộ vẽ, `el` hiện lại (không để màn đen), và gọi opts.onFail(lý do).
 *   count()                    số bộ vẽ đang chạy (trần MAX_CTL = 6; mỗi bộ một ngữ cảnh WebGL)
 *   `meter` của bộ vẽ          vật giả có requestVideoFrameCallback/readyState/paused/… để đồng hồ FPS của SMIX (fpsmeter.js) đo số khung hiệu ứng THẬT đưa lên màn
 */
(function (root) {
  const MAX_FX = 4, MAX_PARAMS = 8, MAX_CTL = 6, MIN_GAP_MS = 32, FAIL_MAX = 3, MAX_CANVAS_W = 1920;
  const ID_OK = /^[a-z][a-z0-9_-]{0,31}$/, KEY_OK = /^[a-z][A-Za-z0-9_]{0,15}$/;
  const isNum = v => typeof v === 'number' && Number.isFinite(v);

  // ------------------------------------------------------------------ dữ liệu thuần
  function normList(raw) {
    if (!Array.isArray(raw)) return [];
    const out = [];
    for (const r of raw) {
      if (out.length >= MAX_FX) break;
      if (!r || typeof r !== 'object' || Array.isArray(r) || typeof r.id !== 'string' || !ID_OK.test(r.id)) continue;
      const e = { id: r.id };
      if (r.on === false) e.on = false;
      if (r.p && typeof r.p === 'object' && !Array.isArray(r.p)) {
        const p = {}; let n = 0;
        for (const k of Object.keys(r.p)) { if (n >= MAX_PARAMS) break; if (KEY_OK.test(k) && isNum(r.p[k])) { p[k] = Math.max(-1e6, Math.min(1e6, r.p[k])); n++; } }
        if (n) e.p = p;
      }
      out.push(e);
    }
    return out;
  }
  const signature = list => JSON.stringify(normList(list));

  const registry = new Map();
  function validDef(d) {
    if (!d || typeof d !== 'object' || typeof d.id !== 'string' || !ID_OK.test(d.id) || typeof d.glsl !== 'string' || !d.glsl.trim() || d.glsl.length > 4000) return false;
    if (d.lib != null && (typeof d.lib !== 'string' || d.lib.length > 2000)) return false;
    if (d.params != null) {
      if (!Array.isArray(d.params) || d.params.length > MAX_PARAMS) return false;
      const seen = new Set();
      for (const q of d.params) { if (!q || !KEY_OK.test(String(q.key)) || seen.has(q.key) || ![q.min, q.max, q.def].every(isNum) || q.min > q.max || q.def < q.min || q.def > q.max) return false; seen.add(q.key); }
    }
    return true;
  }
  function register(def) {
    if (!validDef(def) || registry.has(def.id)) return false;
    registry.set(def.id, Object.freeze({ id: def.id, name: String(def.name || def.id), group: def.group === 'distort' ? 'distort' : 'color', params: Object.freeze((def.params || []).map(q => Object.freeze({ key: q.key, label: String(q.label || q.key), min: q.min, max: q.max, def: q.def }))), glsl: def.glsl, lib: def.lib || '', animated: def.animated === true }));
    return true;
  }
  const unregister = id => registry.delete(id);
  const get = id => registry.get(id) || null;
  const list = () => [...registry.values()];

  function resolveParams(def, p) {
    const src = p && typeof p === 'object' ? p : {};
    return def.params.map(q => { const v = src[q.key]; return isNum(v) ? Math.min(q.max, Math.max(q.min, v)) : q.def; });
  }
  function plan(raw) {
    const out = [];
    for (const e of normList(raw)) {
      if (e.on === false) continue;
      const def = registry.get(e.id); if (!def) continue;
      out.push({ id: e.id, def, params: resolveParams(def, e.p), animated: def.animated });
    }
    return out;
  }

  const VERT = '#version 300 es\nuniform float uScreen;\nout vec2 vUv;\nvoid main(){ vec2 p = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2); vUv = vec2(p.x, mix(p.y, 1.0 - p.y, uScreen)); gl_Position = vec4(p * 2.0 - 1.0, 0.0, 1.0); }\n';
  /** uv.y = 0 là mép trên của hình ở MỌI lượt: ảnh đệm được ghi ngược (hàng 0 = mép trên), canvas hiện ra thì lật lại (uScreen = 1). */
  function fragSource(def) {
    return '#version 300 es\nprecision highp float;\nuniform sampler2D uTex;\nuniform float uTime;\nuniform vec2 uRes;\nuniform float uP[' + MAX_PARAMS + '];\nin vec2 vUv;\nout vec4 o;\n' +
      (def.lib ? def.lib + '\n' : '') + 'vec4 fx(vec2 uv){\n' + def.glsl + '\n}\n' +
      'void main(){ o = fx(vUv); }\n';
  }

  // ------------------------------------------------------------------ WebGL2
  let supportedCache = null, live = 0, lastError = '';
  const hasDom = () => typeof document !== 'undefined' && !!document.createElement;
  const ctx = canvas => { try { return canvas.getContext('webgl2', { alpha: true, premultipliedAlpha: true, antialias: false, depth: false, stencil: false, preserveDrawingBuffer: false }); } catch (e) { return null; } };
  function compile(gl, type, src) {
    const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) { const m = gl.getShaderInfoLog(s) || 'shader'; gl.deleteShader(s); throw new Error(m); }
    return s;
  }
  function program(gl, def) {
    const p = gl.createProgram(), v = compile(gl, gl.VERTEX_SHADER, VERT), f = compile(gl, gl.FRAGMENT_SHADER, fragSource(def));
    gl.attachShader(p, v); gl.attachShader(p, f); gl.linkProgram(p); gl.deleteShader(v); gl.deleteShader(f);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) { const m = gl.getProgramInfoLog(p) || 'link'; gl.deleteProgram(p); throw new Error(m); }
    return p;
  }
  function supported() {
    if (supportedCache !== null) return supportedCache;
    supportedCache = false;
    if (!hasDom()) return false;
    try {
      const c = document.createElement('canvas'); c.width = c.height = 2;
      const gl = ctx(c);
      if (gl) { const p = program(gl, { glsl: 'return texture(uTex, uv);' }); gl.deleteProgram(p); supportedCache = true; const lc = gl.getExtension('WEBGL_lose_context'); if (lc) lc.loseContext(); }
    } catch (e) { supportedCache = false; lastError = String(e && e.message || e).slice(0, 120); }
    return supportedCache;
  }

  function attach(el, wrap, rawList, opts) {
    opts = opts || {};
    if (!el || !wrap || !el.tagName || (el.tagName !== 'VIDEO' && el.tagName !== 'IMG')) return null;
    if (!plan(rawList).length || live >= MAX_CTL || !supported()) return null;
    const isVideo = el.tagName === 'VIDEO', doc = el.ownerDocument || document;
    if (!el.getAttribute('src') && !el.crossOrigin) el.crossOrigin = 'anonymous';   // đọc điểm ảnh vào WebGL cần nguồn cùng gốc/CORS (proxy cục bộ có header CORS)
    const canvas = doc.createElement('canvas'); canvas.className = 'mx-vfx'; canvas.setAttribute('aria-hidden', 'true'); canvas.width = canvas.height = 2;
    canvas.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;display:block;object-fit:cover';
    const gl = ctx(canvas); if (!gl) return null;

    const S = { dead: false, fails: 0, frames: 0, w: 0, h: 0, t0: nowMs(), last: 0, dirty: true, vfh: 0, raf: 0, timer: 0, reason: '', sig: '', steps: [], bad: new Set(), progs: new Map(), cfx: opts.cfx || null };
    let srcTex = null, vao = null, fbo = null, ping = [null, null], pw = 0, ph = 0;
    try {
      vao = gl.createVertexArray(); gl.bindVertexArray(vao);
      srcTex = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, srcTex); texDefaults(gl);
      fbo = gl.createFramebuffer();
    } catch (e) { lastError = String(e && e.message || e).slice(0, 120); return null; }

    function texDefaults(g) {
      g.texParameteri(g.TEXTURE_2D, g.TEXTURE_MIN_FILTER, g.LINEAR); g.texParameteri(g.TEXTURE_2D, g.TEXTURE_MAG_FILTER, g.LINEAR);
      g.texParameteri(g.TEXTURE_2D, g.TEXTURE_WRAP_S, g.CLAMP_TO_EDGE); g.texParameteri(g.TEXTURE_2D, g.TEXTURE_WRAP_T, g.CLAMP_TO_EDGE);
    }
    function ensurePing(w, h) {
      if (pw === w && ph === h && ping[0]) return;
      for (let i = 0; i < 2; i++) {
        if (!ping[i]) { ping[i] = gl.createTexture(); }
        gl.bindTexture(gl.TEXTURE_2D, ping[i]); texDefaults(gl);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
      }
      pw = w; ph = h;
    }
    /** Dựng lại chuỗi theo danh sách: dịch shader từng hiệu ứng, cái nào hỏng thì bỏ riêng cái đó. */
    function build(rawL) {
      const steps = [];
      for (const st of plan(rawL)) {
        if (S.bad.has(st.id)) continue;
        let prog = S.progs.get(st.id);
        if (!prog) {
          try {
            const p = program(gl, st.def);
            prog = { p, uTex: gl.getUniformLocation(p, 'uTex'), uTime: gl.getUniformLocation(p, 'uTime'), uRes: gl.getUniformLocation(p, 'uRes'), uP: gl.getUniformLocation(p, 'uP[0]'), uScreen: gl.getUniformLocation(p, 'uScreen') };
            S.progs.set(st.id, prog);
          } catch (e) { S.bad.add(st.id); lastError = ('vfx ' + st.id + ': ' + (e && e.message || e)).slice(0, 160); continue; }
        }
        steps.push({ id: st.id, prog, params: st.params, animated: st.animated });
      }
      S.steps = steps; S.sig = signature(rawL); S.dirty = true;
      return steps.length > 0;
    }
    if (!build(rawList)) { release(); return null; }

    live++;
    el.parentNode === wrap ? wrap.insertBefore(canvas, el.nextSibling) : wrap.appendChild(canvas);
    const cf = root.sledClipFx; if (cf && cf.apply && S.cfx) cf.apply(canvas, S.cfx);   // cùng khung hình / màu / vị trí / cắt như phần tử gốc
    const prevVis = el.style.visibility; el.style.visibility = 'hidden';                 // video vẫn chạy và giải mã bình thường

    function release() {
      try { for (const o of S.progs.values()) gl.deleteProgram(o.p); S.progs.clear(); } catch (e) { /* ignore */ }
      try { if (srcTex) gl.deleteTexture(srcTex); ping.forEach(t => t && gl.deleteTexture(t)); if (fbo) gl.deleteFramebuffer(fbo); if (vao) gl.deleteVertexArray(vao); } catch (e) { /* ignore */ }
      try { const lc = gl.getExtension('WEBGL_lose_context'); if (lc) lc.loseContext(); } catch (e) { /* ignore */ }
    }
    function nowMs() { return typeof performance !== 'undefined' ? performance.now() : Date.now(); }

    const cbs = new Set(); let cbId = 0; const cbMap = new Map();   // vật đo FPS (khai báo trước khi vẽ khung đầu)
    // ---- một khung
    function setup(prog, tex, w, h, screen, t, params) {
      gl.useProgram(prog.p); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, tex);
      gl.uniform1i(prog.uTex, 0); gl.uniform1f(prog.uTime, t); gl.uniform2f(prog.uRes, w, h); gl.uniform1f(prog.uScreen, screen ? 1 : 0);
      const arr = new Float32Array(MAX_PARAMS); params.forEach((v, i) => { arr[i] = v; }); gl.uniform1fv(prog.uP, arr);
    }
    function paint(tFix) {
      const iw = isVideo ? el.videoWidth : el.naturalWidth, ih = isVideo ? el.videoHeight : el.naturalHeight;
      if (!iw || !ih || (isVideo && el.readyState < 2) || !S.steps.length) return false;
      const cw = Math.min(iw, MAX_CANVAS_W), chh = Math.max(1, Math.round(ih * cw / iw));
      if (S.w !== cw || S.h !== chh) { canvas.width = S.w = cw; canvas.height = S.h = chh; }
      const t = isNum(tFix) ? tFix : (nowMs() - S.t0) / 1000;   // tFix chỉ để test (thời gian cố định)
      gl.bindVertexArray(vao); gl.disable(gl.BLEND);
      gl.bindTexture(gl.TEXTURE_2D, srcTex);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, el);
      const n = S.steps.length; let from = srcTex;
      if (n > 1) ensurePing(cw, chh);
      for (let i = 0; i < n; i++) {
        const last = i === n - 1, st = S.steps[i];
        if (last) { gl.bindFramebuffer(gl.FRAMEBUFFER, null); } else { gl.bindFramebuffer(gl.FRAMEBUFFER, fbo); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, ping[i % 2], 0); }
        gl.viewport(0, 0, cw, chh);
        setup(st.prog, from, cw, chh, last, t, st.params);
        if (last) { gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT); }
        gl.drawArrays(gl.TRIANGLES, 0, 3);
        from = ping[i % 2];
      }
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      S.frames++; S.fails = 0; S.dirty = false; S.lastDrawVT = isVideo ? el.currentTime : 0;
      emit();
      return true;
    }
    function step() {
      if (S.dead) return;
      try { paint(); }
      catch (e) {
        S.fails++; S.errs = (S.errs || []).concat(String(e && e.message || e).slice(0, 80));
        const sec = e && (e.name === 'SecurityError' || /tainted|cross-origin/i.test(String(e.message)));
        if (sec) fail('security'); else if (S.fails >= FAIL_MAX) fail('error');
      }
    }
    function fail(reason) { if (S.dead) return; S.reason = reason; lastError = reason; destroy(); if (typeof opts.onFail === 'function') { try { opts.onFail(reason); } catch (e) { /* ignore */ } } }
    function destroy() {
      if (S.dead) return;
      S.dead = true; live = Math.max(0, live - 1);
      try { if (S.vfh && el.cancelVideoFrameCallback) el.cancelVideoFrameCallback(S.vfh); } catch (e) { /* ignore */ }
      if (S.raf && typeof cancelAnimationFrame === 'function') cancelAnimationFrame(S.raf);
      clearInterval(S.timer); S.raf = S.timer = S.vfh = 0;
      el.removeEventListener('load', markDirty); canvas.removeEventListener('webglcontextlost', onLost);
      release();
      if (canvas.parentNode) canvas.parentNode.removeChild(canvas);
      el.style.visibility = prevVis;
    }
    const onLost = e => { try { e.preventDefault(); } catch (x) { /* ignore */ } fail('contextlost'); };
    const markDirty = () => { S.dirty = true; };
    canvas.addEventListener('webglcontextlost', onLost);

    // ---- vòng vẽ: video vẽ khi có khung mới (hoặc hiệu ứng có chuyển động), hình tĩnh chỉ vẽ khi đổi; ≤ ~30 khung/giây
    const hidden = () => !!(doc && doc.hidden);
    const animated = () => S.steps.some(s => s.animated);
    function tick(ts) {
      S.raf = 0; if (S.dead) return;
      const now = typeof ts === 'number' ? ts : nowMs();
      if (now - S.last >= MIN_GAP_MS && !hidden()) {
        const want = animated() || S.dirty || (isVideo && !el.paused && el.currentTime !== S.lastDrawVT);
        if (want) { S.last = now; step(); }
      }
      if (!S.dead) schedule();
    }
    function schedule() {
      if (typeof requestAnimationFrame === 'function') S.raf = requestAnimationFrame(tick);
      else S.timer = S.timer || setInterval(() => tick(nowMs()), 33);
    }
    if (isVideo && typeof el.requestVideoFrameCallback === 'function') { const f = () => { if (S.dead) return; S.dirty = true; S.vfh = el.requestVideoFrameCallback(f); }; S.vfh = el.requestVideoFrameCallback(f); }
    if (!isVideo) el.addEventListener('load', markDirty);
    schedule();
    step();

    // ---- vật giả cho đồng hồ FPS: mỗi khung hiệu ứng đưa lên màn = một «khung video»
    function emit() { if (!cbs.size) return; const meta = { mediaTime: isVideo ? el.currentTime : S.frames / 30 }; for (const cb of [...cbs]) { cbs.delete(cb); try { cb(nowMs(), meta); } catch (e) { /* ignore */ } } }
    const meter = {
      requestVideoFrameCallback(cb) { const id = ++cbId; const w = (a, b) => { cbMap.delete(id); cb(a, b); }; cbMap.set(id, w); cbs.add(w); return id; },
      cancelVideoFrameCallback(id) { const w = cbMap.get(id); if (w) { cbs.delete(w); cbMap.delete(id); } },
      get readyState() { return isVideo ? el.readyState : 4; }, get seeking() { return isVideo ? el.seeking : false; }, get paused() { return isVideo ? el.paused : false; }, get ended() { return isVideo ? el.ended : false; },
      getVideoPlaybackQuality() { return isVideo && el.getVideoPlaybackQuality ? el.getVideoPlaybackQuality() : { droppedVideoFrames: 0, totalVideoFrames: 0 }; }
    };

    return {
      canvas, el, meter,
      /** Đổi danh sách hiệu ứng tại chỗ. Không còn hiệu ứng dùng được -> gỡ bộ vẽ (hình gốc hiện lại), trả false. */
      update(rawL, cfx) {
        if (S.dead) return false;
        if (cfx !== undefined) { S.cfx = cfx; if (cf && cf.apply) cf.apply(canvas, cfx); }
        if (signature(rawL) !== S.sig) { if (!build(rawL)) { destroy(); return false; } }
        S.dirty = true; return true;
      },
      drawNow(tFix) { if (S.dead) return false; try { return paint(tFix); } catch (e) { return false; } },   // tFix (giây) tuỳ chọn — để test cố định thời gian cho hiệu ứng động
      /** Đọc lại điểm ảnh vừa vẽ — CHỈ để test (gọi ngay sau drawNow, cùng một nhịp). Hàng đầu = đáy ảnh (readPixels của GL). */
      readPixels() { const out = new Uint8Array(S.w * S.h * 4); gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.readPixels(0, 0, S.w, S.h, gl.RGBA, gl.UNSIGNED_BYTE, out); return { w: S.w, h: S.h, data: out }; },
      destroy, isDead: () => S.dead, sig: () => S.sig,
      stats: () => ({ errs: S.errs || [], frames: S.frames, fails: S.fails, reason: S.reason, w: S.w, h: S.h, steps: S.steps.map(s => s.id), bad: [...S.bad] })
    };
  }

  const api = { MAX_FX, MAX_PARAMS, MAX_CTL, MIN_GAP_MS, FAIL_MAX, normList, signature, register, unregister, get, list, resolveParams, plan, VERT, fragSource, supported, resetSupported() { supportedCache = null; }, attach, count: () => live, lastError: () => lastError };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.sledVfx = api;
})(typeof window !== 'undefined' ? window : globalThis);
