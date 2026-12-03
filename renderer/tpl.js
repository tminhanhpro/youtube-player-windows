'use strict';
/**
 * GĐ16.3 — Vẽ Template cưới từ JSON (mẫu ĐÃ điền chữ ở main, xem main/templates.js resolve()).
 * Dùng chung cho cửa sổ TV/LED, ô Preview, trình soạn và xuất PNG (cùng một đoạn code nên hình giống nhau).
 *
 *   const tpl = createTpl(container, { loop:true, timeScale:1, seed:1 });
 *   await tpl.apply(mauDaDien);   // vẽ; promise xong khi font + bố cục sẵn sàng (cũng phát sự kiện 'tpl-ready' trên container)
 *   tpl.clear();  tpl.destroy();  tpl.go(i);  tpl.pause();  tpl.resume();
 *
 * Khung ảo 1920×1080 rồi `scale(k)` cho vừa (contain) mọi cửa sổ; nền và hiệu ứng phủ kín cửa sổ nên không có viền hở khi tỉ lệ khác 16:9.
 * Toạ độ x,y = TÂM lớp (% khung); w = % chiều rộng; h, size (cỡ chữ), strokeW = % chiều cao.
 * An toàn: chữ chỉ đặt bằng textContent; màu phải là hex, số bị ép vào khoảng; kiểu lạ bị bỏ — không dựng CSS/HTML từ dữ liệu mẫu.
 * Hiệu ứng nền (lấp lánh, bokeh, cánh hoa): canvas 2D, 40–80 hạt, 30 fps, độ phân giải trong 960×540, dừng khi cửa sổ ẩn.
 */
(function () {
  const W = 1920, H = 1080, FADE_MS = 600, OV_W = 960, OV_H = 540, FRAME_MS = 1000 / 30;
  /** Font → danh sách family CSS (có font dự phòng). Phải trùng danh sách FONTS của main/templates.js (có test kiểm). Font nhúng .woff2 ở GĐ16.4. */
  const FONT_STACK = {
    Cormorant: '"Cormorant Garamond","Cormorant",Georgia,"Times New Roman",serif',
    GreatVibes: '"Great Vibes","Segoe Script","Brush Script MT",cursive',
    PlayfairDisplay: '"Playfair Display",Georgia,"Times New Roman",serif',
    DancingScript: '"Dancing Script","Segoe Script","Brush Script MT",cursive',
    Pacifico: '"Pacifico","Segoe Script",cursive',
    Lobster: '"Lobster","Segoe Script",cursive',
    Montserrat: '"Montserrat","Segoe UI",Arial,sans-serif',
    BeVietnamPro: '"Be Vietnam Pro","Segoe UI",Arial,sans-serif'
  };
  const DEFAULT_FONT = 'BeVietnamPro';
  const OVERLAY_N = { 'sparkle-gold': 60, 'sparkle-white': 60, bokeh: 40, petals: 45 };
  const HEX = /^#([0-9a-f]{3}|[0-9a-f]{6}|[0-9a-f]{8})$/i;
  const NS = 'http://www.w3.org/2000/svg';

  const col = (v, d) => (typeof v === 'string' && HEX.test(v) ? v : d);
  const num = (v, d, lo, hi) => { const n = typeof v === 'number' ? v : (typeof v === 'string' && v.trim() !== '' ? Number(v) : NaN); return Number.isFinite(n) ? Math.min(hi, Math.max(lo, n)) : d; };
  const px = n => Math.round(n * 100) / 100 + 'px';
  function mulberry32(a) { return function () { a |= 0; a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

  function injectStyle() {
    if (document.getElementById('tp-style')) return;
    const st = document.createElement('style'); st.id = 'tp-style';
    st.textContent =
      '.tp{position:absolute;inset:0;overflow:hidden;pointer-events:none;background:#000}' +
      '.tp-bg,.tp-pat,.tp-ov{position:absolute;inset:0;width:100%;height:100%}' +
      '.tp-stage{position:absolute;left:50%;top:50%;width:' + W + 'px;height:' + H + 'px;transform-origin:center center}' +
      '.tp-scene{position:absolute;inset:0;opacity:0;transition:opacity ' + FADE_MS + 'ms ease}' +
      '.tp-scene.on{opacity:1}' +
      '.tp-l{position:absolute}' +
      '.tp-t{white-space:pre-line;word-break:break-word;overflow-wrap:anywhere;margin:0}' +
      '.tp-sh{display:block;overflow:visible}';
    document.head.appendChild(st);
    // GĐ16.4: font nhúng (renderer/fonts/fonts.css). Chỉ nạp khi trang chạy qua http(s) (cửa sổ app, xuất PNG); trang thử about:blank bỏ qua.
    if (/^https?:$/.test(location.protocol) && !document.getElementById('tp-fonts')) {
      const lk = document.createElement('link'); lk.id = 'tp-fonts'; lk.rel = 'stylesheet'; lk.href = window.createTpl.FONTS_URL; document.head.appendChild(lk);
    }
  }

  // ---------------------------------------------------------------- hiệu ứng nền bằng canvas
  function makeOverlay(kind, canvas, seed) {
    canvas.width = OV_W; canvas.height = OV_H;
    const ctx = canvas.getContext('2d'), rnd = mulberry32(seed || 1), N = OVERLAY_N[kind] || 50;
    const P = Array.from({ length: N }, () => ({ x: rnd(), y: rnd(), r: rnd(), ph: rnd() * 6.2832, sp: 0.5 + rnd() * 1.5, a: 0.5 + rnd() * 0.5, c: rnd() }));
    let t = 0;
    function star(x, y, s) {   // sao 4 cánh (4 đường cong lõm)
      ctx.beginPath(); ctx.moveTo(x, y - s);
      ctx.quadraticCurveTo(x, y, x + s, y); ctx.quadraticCurveTo(x, y, x, y + s);
      ctx.quadraticCurveTo(x, y, x - s, y); ctx.quadraticCurveTo(x, y, x, y - s); ctx.fill();
    }
    function step(dt) {
      t += dt / 1000;
      ctx.clearRect(0, 0, OV_W, OV_H);
      for (const p of P) {
        if (kind === 'sparkle-gold' || kind === 'sparkle-white') {
          const a = Math.pow(Math.max(0, Math.sin(t * p.sp * 1.6 + p.ph)), 2) * p.a;
          if (a < 0.02) continue;
          ctx.fillStyle = kind === 'sparkle-gold' ? 'rgba(245,214,128,' + a.toFixed(3) + ')' : 'rgba(255,255,255,' + a.toFixed(3) + ')';
          star(p.x * OV_W, p.y * OV_H, 2 + p.r * 7);
        } else if (kind === 'bokeh') {
          p.y -= dt * 0.000012 * p.sp; if (p.y < -0.1) p.y = 1.1;
          const r = 8 + p.r * 30, a = (0.05 + 0.13 * p.a) * (0.6 + 0.4 * Math.sin(t * 0.6 * p.sp + p.ph));
          ctx.fillStyle = (p.c < 0.5 ? 'rgba(255,225,160,' : 'rgba(255,255,255,') + a.toFixed(3) + ')';
          ctx.beginPath(); ctx.arc(p.x * OV_W, p.y * OV_H, r, 0, 6.2832); ctx.fill();
        } else if (kind === 'petals') {
          p.y += dt * 0.00005 * p.sp; p.x += Math.sin(t * 0.8 * p.sp + p.ph) * dt * 0.000012;
          if (p.y > 1.08) { p.y = -0.08; p.x = (p.x + 0.37) % 1; }
          ctx.save(); ctx.translate(p.x * OV_W, p.y * OV_H); ctx.rotate(t * 0.7 * p.sp + p.ph);
          ctx.fillStyle = p.c < 0.5 ? 'rgba(255,196,214,' + (0.55 + 0.35 * p.a).toFixed(3) + ')' : 'rgba(255,240,244,' + (0.5 + 0.35 * p.a).toFixed(3) + ')';
          ctx.beginPath(); ctx.ellipse(0, 0, 4 + p.r * 5, 2.2 + p.r * 2.5, 0, 0, 6.2832); ctx.fill(); ctx.restore();
        }
      }
    }
    return { step, count: N };
  }

  // ---------------------------------------------------------------- nền + hoạ tiết
  function bgCss(bg) {
    const cs = (Array.isArray(bg && bg.colors) ? bg.colors : []).map(c => col(c, null)).filter(Boolean).slice(0, 4);
    if (!cs.length) cs.push('#000000');
    const type = cs.length === 1 ? 'solid' : (bg.type === 'radial' ? 'radial' : bg.type === 'solid' ? 'solid' : 'gradient');
    if (type === 'solid') return { backgroundColor: cs[0], backgroundImage: 'none' };
    if (type === 'radial') return { backgroundColor: cs[cs.length - 1], backgroundImage: 'radial-gradient(circle at 50% 45%,' + cs.join(',') + ')' };
    return { backgroundColor: cs[0], backgroundImage: 'linear-gradient(' + Math.round(num(bg.angle, 160, 0, 360)) + 'deg,' + cs.join(',') + ')' };
  }
  function patternCss(name, k) {
    const f = n => (Math.max(1, n * k)).toFixed(2) + 'px', white = a => 'rgba(255,255,255,' + a + ')';
    switch (name) {
      case 'dots': return { backgroundImage: 'radial-gradient(circle at 50% 50%,' + white(0.13) + ' 0,' + white(0.13) + ' ' + f(3) + ',transparent ' + f(4) + ')', backgroundSize: f(48) + ' ' + f(48) };
      case 'stripes': return { backgroundImage: 'repeating-linear-gradient(45deg,' + white(0.06) + ' 0,' + white(0.06) + ' ' + f(18) + ',transparent ' + f(18) + ',transparent ' + f(36) + ')', backgroundSize: 'auto' };
      case 'diamonds': return { backgroundImage: 'linear-gradient(45deg,' + white(0.07) + ' 25%,transparent 25%,transparent 75%,' + white(0.07) + ' 75%),linear-gradient(-45deg,' + white(0.07) + ' 25%,transparent 25%,transparent 75%,' + white(0.07) + ' 75%)', backgroundSize: f(64) + ' ' + f(64) };
      case 'lines': return { backgroundImage: 'repeating-linear-gradient(0deg,' + white(0.06) + ' 0,' + white(0.06) + ' ' + f(2) + ',transparent ' + f(2) + ',transparent ' + f(26) + ')', backgroundSize: 'auto' };
      default: return null;
    }
  }

  // ---------------------------------------------------------------- lớp chữ / hình
  function placeStyle(el, l, w, h, extraTransform) {
    el.style.left = px(num(l.x, 50, 0, 100) / 100 * W); el.style.top = px(num(l.y, 50, 0, 100) / 100 * H);
    el.style.width = px(w); if (h != null) el.style.height = px(h);
    el.style.transform = 'translate(-50%,-50%)' + (extraTransform || '') + ' rotate(' + num(l.rotate, 0, -180, 180) + 'deg)';
    el.style.opacity = String(num(l.opacity, 1, 0, 1));
  }
  function textLayer(l) {
    const fam = FONT_STACK[l.font] ? l.font : DEFAULT_FONT, size = num(l.size, 4, 0.5, 40) / 100 * H;
    const el = document.createElement('div'); el.className = 'tp-l'; el.dataset.id = String(l.id || '');
    const t = document.createElement('div'); t.className = 'tp-t';
    t.textContent = String(l.text == null ? '' : l.text);                                  // chữ thường, không bao giờ là HTML
    t.style.fontFamily = FONT_STACK[fam]; t.style.fontSize = px(size); t.style.color = col(l.color, '#ffffff');
    t.style.textAlign = ['left', 'center', 'right'].includes(l.align) ? l.align : 'center';
    t.style.letterSpacing = num(l.spacing, 0, -0.1, 1) + 'em'; t.style.lineHeight = String(num(l.lineHeight, 1.2, 0.8, 2.5));
    t.style.fontWeight = l.bold === true ? '700' : '400'; t.style.fontStyle = l.italic === true ? 'italic' : 'normal';
    if (l.shadow === true) t.style.textShadow = '0 4px 14px rgba(0,0,0,.55)';
    el.appendChild(t);
    placeStyle(el, l, num(l.w, 80, 1, 100) / 100 * W, null);
    return el;
  }
  function shapeLayer(l) {
    const shape = ['frame', 'rect', 'ellipse', 'line', 'diamond'].includes(l.shape) ? l.shape : null;
    if (!shape) return null;
    const w = num(l.w, 50, 1, 100) / 100 * W, h = num(l.h, 50, 0.1, 100) / 100 * H, sw = num(l.strokeW, 0.3, 0, 5) / 100 * H;
    let stroke = col(l.stroke, null), fill = col(l.fill, null);
    if (!stroke && !fill) { if (shape === 'frame' || shape === 'line') stroke = '#ffffff'; else fill = '#ffffff'; }
    const el = document.createElement('div'); el.className = 'tp-l'; el.dataset.id = String(l.id || '');
    const svg = document.createElementNS(NS, 'svg'); svg.setAttribute('class', 'tp-sh'); svg.setAttribute('width', w); svg.setAttribute('height', h); svg.setAttribute('viewBox', '0 0 ' + w + ' ' + h);
    let g; const i = sw / 2, rad = num(l.radius, 0, 0, 50) / 100 * Math.min(w, h);
    if (shape === 'frame' || shape === 'rect') { g = document.createElementNS(NS, 'rect'); g.setAttribute('x', i); g.setAttribute('y', i); g.setAttribute('width', Math.max(0, w - sw)); g.setAttribute('height', Math.max(0, h - sw)); g.setAttribute('rx', rad); }
    else if (shape === 'ellipse') { g = document.createElementNS(NS, 'ellipse'); g.setAttribute('cx', w / 2); g.setAttribute('cy', h / 2); g.setAttribute('rx', Math.max(0, w / 2 - i)); g.setAttribute('ry', Math.max(0, h / 2 - i)); }
    else if (shape === 'line') { g = document.createElementNS(NS, 'line'); g.setAttribute('x1', 0); g.setAttribute('y1', h / 2); g.setAttribute('x2', w); g.setAttribute('y2', h / 2); }
    else { g = document.createElementNS(NS, 'polygon'); g.setAttribute('points', [w / 2, i, w - i, h / 2, w / 2, h - i, i, h / 2].join(' ')); }
    g.setAttribute('fill', shape === 'line' ? 'none' : (fill || 'none')); g.setAttribute('stroke', stroke || 'none'); g.setAttribute('stroke-width', sw); g.setAttribute('stroke-linejoin', 'round');
    svg.appendChild(g); el.appendChild(svg);
    placeStyle(el, l, w, h);
    return el;
  }

  // ---------------------------------------------------------------- bộ vẽ
  window.createTpl = function (container, opts) {
    opts = opts || {};
    injectStyle();
    const root = document.createElement('div'); root.className = 'tp';
    const bgEl = document.createElement('div'); bgEl.className = 'tp-bg';
    const patEl = document.createElement('div'); patEl.className = 'tp-pat';
    const stage = document.createElement('div'); stage.className = 'tp-stage';
    root.append(bgEl, patEl, stage); container.appendChild(root);

    let k = 1, cur = null, scenes = [], msList = [], idx = 0, timer = null, playing = opts.loop !== false, token = 0, destroyed = false;
    let ov = null, ovCanvas = null, raf = 0, last = 0, running = false, frames = 0, drawn = 0, ro = null;
    const timeScale = num(opts.timeScale, 1, 0.01, 100);

    function layout() {
      const cw = root.clientWidth, ch = root.clientHeight;
      if (!cw || !ch) return;
      k = Math.min(cw / W, ch / H);
      stage.style.transform = 'translate(-50%,-50%) scale(' + k + ')';
      const p = cur && patternCss(cur.bg && cur.bg.pattern, k);
      patEl.style.backgroundImage = p ? p.backgroundImage : 'none'; patEl.style.backgroundSize = p ? p.backgroundSize : 'auto';
    }
    if (typeof ResizeObserver === 'function') { ro = new ResizeObserver(layout); ro.observe(root); }

    function show(i) { idx = i; scenes.forEach((s, j) => s.classList.toggle('on', j === i)); if (opts.onScene) opts.onScene(i); }
    function schedule() {
      clearTimeout(timer); timer = null;
      if (destroyed || !playing || scenes.length < 2) return;
      timer = setTimeout(() => { show((idx + 1) % scenes.length); schedule(); }, Math.max(20, msList[idx] * timeScale));
    }

    function tick(ts) {
      raf = 0;
      if (!running || document.hidden || !ov) return;           // cửa sổ ẩn: dừng hẳn, visibilitychange sẽ chạy lại
      if (ts - last >= FRAME_MS - 1) { ov.step(Math.min(100, last ? ts - last : FRAME_MS)); last = ts; frames++; }
      raf = requestAnimationFrame(tick);
    }
    function run() { if (running && !raf && ov && !document.hidden) { last = 0; raf = requestAnimationFrame(tick); } }
    const onVis = () => { if (!document.hidden) run(); };
    document.addEventListener('visibilitychange', onVis);

    function dropOverlay() { running = false; if (raf) cancelAnimationFrame(raf); raf = 0; ov = null; if (ovCanvas) ovCanvas.remove(); ovCanvas = null; }
    function clear() {
      token++; clearTimeout(timer); timer = null; dropOverlay();
      stage.textContent = ''; scenes = []; msList = []; cur = null; idx = 0;
      bgEl.style.backgroundImage = 'none'; bgEl.style.backgroundColor = '#000'; patEl.style.backgroundImage = 'none';
    }

    /** Vẽ mẫu đã điền. Trả Promise xong khi font + bố cục sẵn sàng. Mẫu hỏng (không có scenes) -> vẽ trống, không văng lỗi. */
    function apply(t) {
      clear();
      const my = token;
      if (!t || typeof t !== 'object' || !Array.isArray(t.scenes) || !t.scenes.length) return Promise.resolve(false);
      cur = t;
      const b = bgCss(t.bg); bgEl.style.backgroundColor = b.backgroundColor; bgEl.style.backgroundImage = b.backgroundImage;
      const fonts = new Set(), samples = {};
      t.scenes.slice(0, 6).forEach(sc => {
        const s = document.createElement('div'); s.className = 'tp-scene';
        for (const l of Array.isArray(sc && sc.layers) ? sc.layers.slice(0, 40) : []) {
          if (!l || typeof l !== 'object') continue;
          const el = l.type === 'text' ? textLayer(l) : l.type === 'shape' ? shapeLayer(l) : null;
          if (!el) continue;
          s.appendChild(el);
          if (l.type === 'text') { const f = FONT_STACK[l.font] ? l.font : DEFAULT_FONT; fonts.add(f); samples[f] = (samples[f] || '') + String(l.text || ''); }
        }
        stage.appendChild(s); scenes.push(s); msList.push(num(sc && sc.ms, 8000, 1500, 60000));
      });
      const kind = t.bg && OVERLAY_N[t.bg.overlay] ? t.bg.overlay : null;
      if (kind) {
        ovCanvas = document.createElement('canvas'); ovCanvas.className = 'tp-ov'; root.appendChild(ovCanvas);
        ov = makeOverlay(kind, ovCanvas, opts.seed); running = opts.animate !== false; ov.step(0); drawn++; run();
      }
      layout(); show(0); schedule();
      // chờ font (nếu đã nhúng) rồi hai khung hình cho bố cục ổn định
      const loads = document.fonts && document.fonts.load ? [...fonts].map(f => document.fonts.load('32px ' + FONT_STACK[f].split(',')[0], samples[f].slice(0, 60)).catch(() => null)) : [];
      return Promise.all(loads).then(() => (document.fonts && document.fonts.ready) || null).then(() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)))).then(() => {
        if (my !== token || destroyed) return false;
        layout(); container.dispatchEvent(new CustomEvent('tpl-ready', { detail: { id: t.id || null } }));
        return true;
      });
    }

    return {
      apply, clear, root, stage,
      go(i) { if (scenes.length && i >= 0 && i < scenes.length) { show(i); schedule(); } },
      pause() { playing = false; clearTimeout(timer); timer = null; running = false; if (raf) cancelAnimationFrame(raf); raf = 0; },
      resume() { playing = opts.loop !== false; schedule(); if (ov) { running = true; run(); } },
      scale() { return k; }, sceneIndex() { return idx; }, sceneCount() { return scenes.length; }, current() { return cur; },
      overlayInfo() { return ov ? { kind: cur.bg.overlay, count: ov.count, width: ovCanvas.width, height: ovCanvas.height, running: running && !document.hidden } : null; },
      /** Cho test: chạy một bước hiệu ứng ngay (không chờ khung hình). */
      overlayStep(ms) { if (ov) { ov.step(ms == null ? FRAME_MS : ms); drawn++; } },
      frames() { return frames; }, drawn() { return drawn; },
      destroy() { destroyed = true; clear(); if (ro) ro.disconnect(); document.removeEventListener('visibilitychange', onVis); root.remove(); }
    };
  };
  window.createTpl.FONTS_URL = '/ui/fonts/fonts.css'; window.createTpl.FONT_STACK = FONT_STACK; window.createTpl.W = W; window.createTpl.H = H;
})();
