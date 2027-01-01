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
    BeVietnamPro: '"Be Vietnam Pro","Segoe UI",Arial,sans-serif',
    Charm: '"Charm","Segoe Script","Brush Script MT",cursive',
    Mali: '"Mali","Segoe Script","Brush Script MT",cursive',
    Itim: '"Itim","Segoe Script","Brush Script MT",cursive',
    Pangolin: '"Pangolin","Segoe Script","Brush Script MT",cursive',
    PatrickHand: '"Patrick Hand","Segoe Script","Brush Script MT",cursive',
    Sriracha: '"Sriracha","Segoe Script","Brush Script MT",cursive',
    Pattaya: '"Pattaya","Segoe Script","Brush Script MT",cursive',
    AmaticSC: '"Amatic SC","Segoe Script","Brush Script MT",cursive',
    SansitaSwashed: '"Sansita Swashed","Segoe Script","Brush Script MT",cursive',
    Lora: '"Lora",Georgia,"Times New Roman",serif',
    Merriweather: '"Merriweather",Georgia,"Times New Roman",serif',
    NotoSerif: '"Noto Serif",Georgia,"Times New Roman",serif',
    NotoSerifDisplay: '"Noto Serif Display",Georgia,"Times New Roman",serif',
    CrimsonPro: '"Crimson Pro",Georgia,"Times New Roman",serif',
    EBGaramond: '"EB Garamond",Georgia,"Times New Roman",serif',
    Spectral: '"Spectral",Georgia,"Times New Roman",serif',
    PlayfairDisplaySC: '"Playfair Display SC",Georgia,"Times New Roman",serif',
    SourceSerif4: '"Source Serif 4",Georgia,"Times New Roman",serif',
    Literata: '"Literata",Georgia,"Times New Roman",serif',
    Vollkorn: '"Vollkorn",Georgia,"Times New Roman",serif',
    Alegreya: '"Alegreya",Georgia,"Times New Roman",serif',
    CormorantInfant: '"Cormorant Infant",Georgia,"Times New Roman",serif',
    CormorantSC: '"Cormorant SC",Georgia,"Times New Roman",serif',
    Roboto: '"Roboto","Segoe UI",Arial,sans-serif',
    OpenSans: '"Open Sans","Segoe UI",Arial,sans-serif',
    Nunito: '"Nunito","Segoe UI",Arial,sans-serif',
    Quicksand: '"Quicksand","Segoe UI",Arial,sans-serif',
    Raleway: '"Raleway","Segoe UI",Arial,sans-serif',
    Barlow: '"Barlow","Segoe UI",Arial,sans-serif',
    WorkSans: '"Work Sans","Segoe UI",Arial,sans-serif',
    JosefinSans: '"Josefin Sans","Segoe UI",Arial,sans-serif',
    Lexend: '"Lexend","Segoe UI",Arial,sans-serif',
    Inter: '"Inter","Segoe UI",Arial,sans-serif',
    Mulish: '"Mulish","Segoe UI",Arial,sans-serif',
    Sarabun: '"Sarabun","Segoe UI",Arial,sans-serif',
    ReadexPro: '"Readex Pro","Segoe UI",Arial,sans-serif',
    SourceSans3: '"Source Sans 3","Segoe UI",Arial,sans-serif',
    Archivo: '"Archivo","Segoe UI",Arial,sans-serif',
    NotoSans: '"Noto Sans","Segoe UI",Arial,sans-serif',
    IBMPlexSans: '"IBM Plex Sans","Segoe UI",Arial,sans-serif',
    Bangers: '"Bangers","Segoe UI",Arial,sans-serif',
    Anton: '"Anton","Segoe UI",Arial,sans-serif',
    Oswald: '"Oswald","Segoe UI",Arial,sans-serif',
    Chonburi: '"Chonburi","Segoe UI",Arial,sans-serif',
    YesevaOne: '"Yeseva One","Segoe UI",Arial,sans-serif',
    Lemonada: '"Lemonada","Segoe UI",Arial,sans-serif',
    Comfortaa: '"Comfortaa","Segoe UI",Arial,sans-serif',
    Exo2: '"Exo 2","Segoe UI",Arial,sans-serif',
    ChakraPetch: '"Chakra Petch","Segoe UI",Arial,sans-serif',
    Baloo2: '"Baloo 2","Segoe UI",Arial,sans-serif'
  };
  const DEFAULT_FONT = 'BeVietnamPro';
  const OVERLAY_N = { 'sparkle-gold': 60, 'sparkle-white': 60, bokeh: 40, petals: 45 };
  const HEX = /^#([0-9a-f]{3}|[0-9a-f]{6}|[0-9a-f]{8})$/i;
  const NS = 'http://www.w3.org/2000/svg';

  const col = (v, d) => (typeof v === 'string' && HEX.test(v) ? v : d);
  const num = (v, d, lo, hi) => { const n = typeof v === 'number' ? v : (typeof v === 'string' && v.trim() !== '' ? Number(v) : NaN); return Number.isFinite(n) ? Math.min(hi, Math.max(lo, n)) : d; };
  const px = n => Math.round(n * 100) / 100 + 'px';

  // U12.4 — kiểu tô chữ. Bảng màu ánh kim cố định (không lấy CSS từ dữ liệu mẫu); 'grad' = color → color2 theo gradAngle.
  const PAINTS = ['solid', 'gold', 'silver', 'rose', 'grad'];
  const METAL = {
    gold: { stops: ['#fff6c4', '#f3d27a', '#c8952e', '#fbe7a6', '#a8721c'], edge: 'rgba(92,58,8,.55)' },
    silver: { stops: ['#ffffff', '#e4e8ee', '#9ba3ad', '#f5f7fa', '#7a828c'], edge: 'rgba(40,46,56,.5)' },
    rose: { stops: ['#ffe6de', '#f0b6a5', '#b9705d', '#f8d2c6', '#98523f'], edge: 'rgba(84,34,24,.5)' }
  };
  /** Kiểu CSS cho phần chữ của một lớp. Trả {color, backgroundImage, clip, filter, stroke, textShadow, pad}. Thuần — test được bằng node. */
  function paintCss(l) {
    l = l || {};
    const paint = PAINTS.includes(l.paint) ? l.paint : 'solid', c1 = col(l.color, '#ffffff');
    const o = { paint, color: c1, backgroundImage: '', clip: false, filter: '', stroke: '', textShadow: '', pad: false };
    if (paint === 'solid') {
      if (l.shadow === true) o.textShadow = '0 4px 14px rgba(0,0,0,.55)';
      if (l.edge === true) o.stroke = '0.025em rgba(0,0,0,.6)';
      return o;
    }
    // chữ tô nền: chữ trong suốt + background-clip:text; bóng phải là filter (text-shadow sẽ lộ qua chữ trong suốt)
    o.color = 'transparent'; o.clip = true; o.pad = true;
    if (paint === 'grad') {
      const c2 = col(l.color2, '#ffd27a');
      o.backgroundImage = 'linear-gradient(' + Math.round(num(l.gradAngle, 90, 0, 360)) + 'deg,' + c1 + ',' + c2 + ')';
      if (l.edge === true) o.stroke = '0.02em rgba(0,0,0,.45)';
    } else {
      const m = METAL[paint];
      o.backgroundImage = 'linear-gradient(180deg,' + m.stops[0] + ' 0%,' + m.stops[1] + ' 24%,' + m.stops[2] + ' 50%,' + m.stops[3] + ' 66%,' + m.stops[4] + ' 100%)';
      if (l.edge === true) o.stroke = '0.02em ' + m.edge;
    }
    if (l.shadow === true) o.filter = 'drop-shadow(0 0.04em 0.06em rgba(0,0,0,.5))';   // bóng nhẹ theo đường viền chữ
    return o;
  }

  // U12.4b.a — hiệu ứng xuất hiện theo lớp: layer.anim = { in, delay, dur, loop }. Phần tính thuần (test bằng node); phần vẽ nằm ở createTpl.
  const ANIMS = ['none', 'fade', 'slide-left', 'slide-right', 'slide-up', 'slide-down', 'zoom', 'type', 'glow', 'shimmer'];
  const ANIM_TEXT_ONLY = ['type', 'shimmer'];          // lớp hình không có chữ/ánh kim để gõ hay quét
  const ANIM_SLIDE = 160, ANIM_HOLD = 2000, ANIM_OUT = 500;   // trượt từ cách 160 px (khung ảo) · nghỉ khi lặp · mờ đi trước khi lặp lại
  /** Chuẩn hoá anim của lớp -> {in, delay, dur, loop}; thiếu/lạ -> {in:'none'} (không hiệu ứng, như mẫu cũ). */
  function animNorm(a, type) {
    if (!a || typeof a !== 'object' || !ANIMS.includes(a.in) || a.in === 'none') return { in: 'none', delay: 0, dur: 1000, loop: false };
    if (type !== 'text' && ANIM_TEXT_ONLY.includes(a.in)) return { in: 'none', delay: 0, dur: 1000, loop: false };
    return { in: a.in, delay: Math.round(num(a.delay, 0, 0, 20000)), dur: Math.round(num(a.dur, 1000, 100, 10000)), loop: a.loop === true };
  }
  const easeOut = p => 1 - Math.pow(1 - p, 3);
  /** Trạng thái của lớp tại thời điểm t (ms kể từ khi cảnh hiện). Trả {op,dx,dy,sc,chars,glow,shim}: op nhân vào độ mờ, dx/dy px, sc phóng, chars 0–1 (gõ chữ), glow 0–1, shim 0–1|null (vệt sáng). */
  function animState(a, t) {
    const s = { op: 1, dx: 0, dy: 0, sc: 1, chars: 1, glow: 0, shim: null };
    if (!a || a.in === 'none') return s;
    t = Number.isFinite(t) ? t : 0;
    let u = t - a.delay, fade = 1;
    if (a.loop && u >= 0) {
      const cyc = a.dur + ANIM_HOLD + ANIM_OUT; u = u % cyc;
      if (u > a.dur + ANIM_HOLD && a.in !== 'shimmer') fade = 1 - (u - a.dur - ANIM_HOLD) / ANIM_OUT;
    }
    const sh = a.in === 'shimmer';
    if (u < 0) {   // chưa tới giờ: trạng thái ban đầu (shimmer luôn thấy chữ, chỉ chưa có vệt)
      if (sh) return s;
      s.op = 0;
    }
    const p = u < 0 ? 0 : Math.min(1, u / a.dur), e = easeOut(p), rest = 1 - e;
    switch (a.in) {
      case 'fade': s.op = e; break;
      case 'slide-left': s.op = e; s.dx = -ANIM_SLIDE * rest; break;
      case 'slide-right': s.op = e; s.dx = ANIM_SLIDE * rest; break;
      case 'slide-up': s.op = e; s.dy = ANIM_SLIDE * rest; break;
      case 'slide-down': s.op = e; s.dy = -ANIM_SLIDE * rest; break;
      case 'zoom': s.op = e; s.sc = 0.6 + 0.4 * e; break;
      case 'type': s.chars = p; break;
      case 'glow': s.op = Math.min(1, p * 3); s.glow = p >= 1 ? 0 : Math.sin(Math.PI * Math.pow(p, 0.7)); break;
      case 'shimmer': s.shim = (u < 0 || (p >= 1 && !a.loop)) ? null : p; break;
    }
    s.op *= fade;
    return s;
  }
  /** Còn đang chạy ở thời điểm t không (lặp = luôn chạy). Dùng để dừng vòng vẽ khi mọi hiệu ứng đã xong. */
  const animBusy = (a, t) => !!a && a.in !== 'none' && (a.loop || t < a.delay + a.dur);
  /** Tách chữ thành các cụm ký tự (dấu kết hợp đi cùng chữ đứng trước) cho hiệu ứng gõ chữ. */
  function charGroups(str) {
    const out = [];
    for (const ch of Array.from(String(str == null ? '' : str))) { if (out.length && /^\p{M}$/u.test(ch)) out[out.length - 1] += ch; else out.push(ch); }
    return out;
  }
  if (typeof window === 'undefined' && typeof module !== 'undefined' && module.exports) { module.exports = { PAINTS, METAL, paintCss, ANIMS, animNorm, animState, animBusy, charGroups, ANIM_SLIDE, ANIM_HOLD, ANIM_OUT }; return; }

  function mulberry32(a) { return function () { a |= 0; a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

  function injectStyle() {
    if (document.getElementById('tp-style')) return;
    const st = document.createElement('style'); st.id = 'tp-style';
    st.textContent =
      '.tp{position:absolute;inset:0;overflow:hidden;pointer-events:none;background:#000}' +
      '.tp-bg,.tp-pat,.tp-ov{position:absolute;inset:0;width:100%;height:100%}' +
      '.tp-amb{position:absolute;inset:0;overflow:hidden;pointer-events:none}' +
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
      const u = document.createElement('link'); u.rel = 'stylesheet'; u.href = '/ui/fonts-user/user.css'; document.head.appendChild(u);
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
    userFont(l.font);
    const fam = FONT_STACK[l.font] ? l.font : DEFAULT_FONT, size = num(l.size, 4, 0.5, 40) / 100 * H;
    const el = document.createElement('div'); el.className = 'tp-l'; el.dataset.id = String(l.id || '');
    const t = document.createElement('div'); t.className = 'tp-t';
    t.textContent = String(l.text == null ? '' : l.text);                                  // chữ thường, không bao giờ là HTML
    t.style.fontFamily = FONT_STACK[fam]; t.style.fontSize = px(size); t.style.color = col(l.color, '#ffffff');
    t.style.textAlign = ['left', 'center', 'right'].includes(l.align) ? l.align : 'center';
    t.style.letterSpacing = num(l.spacing, 0, -0.1, 1) + 'em'; t.style.lineHeight = String(num(l.lineHeight, 1.2, 0.8, 2.5));
    t.style.fontWeight = l.bold === true ? '700' : '400'; t.style.fontStyle = l.italic === true ? 'italic' : 'normal';
    if (l.upper === true) t.style.textTransform = 'uppercase';
    applyPaint(t, l);
    el.appendChild(t);
    placeStyle(el, l, num(l.w, 80, 1, 100) / 100 * W, null);
    return el;
  }
  /** U12.4: gắn kiểu tô lên phần tử chữ. Chữ tô nền được nới 0,3em (lề âm bù lại) để dấu tiếng Việt và nét lượn không bị cắt mất nền. */
  function applyPaint(t, l) {
    if (animNorm(l.anim, 'text').in === 'shimmer' && (!l.paint || l.paint === 'solid')) l = Object.assign({}, l, { paint: 'grad', color2: col(l.color, '#ffffff'), gradAngle: 90 });   // vệt sáng cần chữ tô nền: một màu = gradient hai màu giống nhau
    const p = paintCss(l);
    t.dataset.paint = p.paint; t.style.color = p.color;
    if (p.textShadow) t.style.textShadow = p.textShadow;
    if (p.stroke) t.style.webkitTextStroke = p.stroke;
    if (p.clip) {
      t.style.backgroundImage = p.backgroundImage; t.style.webkitBackgroundClip = 'text'; t.style.backgroundClip = 'text';
      t.style.webkitTextFillColor = 'transparent';
    }
    if (p.filter) t.style.filter = p.filter;
    if (p.pad) {   // ôm sát chữ để dải màu trải đúng trên chữ (không trên cả khung rộng), vẫn giữ căn trái/giữa/phải
      const a = t.style.textAlign;
      t.style.padding = '0.3em'; t.style.width = 'fit-content'; t.style.maxWidth = 'calc(100% + 0.6em)';
      t.style.margin = a === 'left' ? '-0.3em auto -0.3em -0.3em' : a === 'right' ? '-0.3em -0.3em -0.3em auto' : '-0.3em auto';
    }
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

  /** U12.2b.c — lớp ảnh: một <img> đúng chỗ. Ảnh chưa có trong kho / lỗi tải / trang không phải http thì để ô trống (R4), không văng lỗi. */
  const IMG_ID = /^I_[0-9a-f]{10}$/, IMG_FIT = ['contain', 'cover', 'fill'];
  function imageLayer(l) {
    if (!l || typeof l.src !== 'string' || !IMG_ID.test(l.src)) return null;
    const w = num(l.w, 50, 1, 100) / 100 * W, h = num(l.h, 50, 0.1, 100) / 100 * H;
    const el = document.createElement('div'); el.className = 'tp-l'; el.dataset.id = String(l.id || '');
    const fit = IMG_FIT.includes(l.fit) ? l.fit : 'contain';
    el.style.overflow = 'hidden'; el.style.borderRadius = px(num(l.radius, 0, 0, 50) / 100 * Math.min(w, h));
    if (/^http/.test(location.protocol)) {
      const im = document.createElement('img'); im.className = 'tp-im'; im.alt = ''; im.draggable = false;
      im.style.cssText = 'display:block;width:100%;height:100%;object-fit:' + fit + ';pointer-events:none';
      im.addEventListener('error', () => { im.style.visibility = 'hidden'; });
      im.src = '/ui/tplimg/' + l.src;
      el.appendChild(im);
    }
    placeStyle(el, l, w, h);
    return el;
  }

  // ---------------------------------------------------------------- bộ vẽ
  // U12.2a: font nạp từ máy (U_xxxxxxxxxx, khai báo trong /ui/fonts-user/user.css); thiếu font thì rơi về font mặc định
  function userFont(id) {
    if (/^U_[0-9a-f]{10}$/.test(id) && !FONT_STACK[id]) FONT_STACK[id] = '"' + id + '",' + FONT_STACK[DEFAULT_FONT];
    else return;
    if (/^http/.test(location.protocol)) { const k = document.createElement('link'); k.rel = 'stylesheet'; k.href = '/ui/fonts-user/user.css?f=' + id; document.head.appendChild(k); }
  }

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
    let sceneAnims = [], animCur = [], sceneT0 = 0, animFrozen = null;
    let ambHost = null, ambH = null;   // U12.4b.b: nền động = LED FX phủ (động cơ hạt) vẽ DƯỚI chữ   // U12.4b.a: hiệu ứng theo lớp, mỗi cảnh một danh sách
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

    function show(i) {
      idx = i; scenes.forEach((s, j) => s.classList.toggle('on', j === i)); if (opts.onScene) opts.onScene(i);
      animCur = sceneAnims[i] || []; sceneT0 = performance.now(); animFrozen = null;
      if (animCur.length) { stepAnims(sceneT0); run(); }
    }
    // ---- U12.4b.a: vẽ hiệu ứng xuất hiện của từng lớp (opacity/translate/scale/filter trên phần tử lớp; chữ gõ = ẩn/hiện từng cụm ký tự)
    function setupAnim(el, l, kind) {
      const a = animNorm(l.anim, kind);
      if (a.in === 'none' || opts.animate === false) return null;
      const r = { el, a, base: num(l.opacity, 1, 0, 1), spans: null, shown: -1, t: null, lastShim: -2 };
      if (kind === 'text') {
        r.t = el.querySelector('.tp-t');
        if (a.in === 'type') {
          const groups = charGroups(r.t.textContent); r.t.textContent = '';
          r.spans = groups.map(g => { if (/^\s+$/.test(g)) { r.t.appendChild(document.createTextNode(g)); return null; } const sp = document.createElement('span'); sp.textContent = g; r.t.appendChild(sp); return sp; });
          r.total = r.spans.filter(Boolean).length;
        } else if (a.in === 'shimmer') {   // vệt sáng = lớp nền thứ nhất của chữ tô nền, rộng 3 lần chữ, trượt qua
          const base = r.t.style.backgroundImage || 'none';
          r.t.style.backgroundImage = 'linear-gradient(100deg,transparent 40%,rgba(255,255,255,.95) 50%,transparent 60%),' + base;
          r.t.style.backgroundSize = '300% 100%,100% 100%'; r.t.style.backgroundRepeat = 'no-repeat,no-repeat'; r.t.style.backgroundPosition = '100% 0,0 0';
        }
      }
      return r;
    }
    function paintAnim(r, t) {
      const s = animState(r.a, t), st = r.el.style;
      st.opacity = String(Math.round(r.base * s.op * 1000) / 1000);
      st.translate = s.dx || s.dy ? px(s.dx) + ' ' + px(s.dy) : 'none'; st.scale = s.sc !== 1 ? String(Math.round(s.sc * 1000) / 1000) : 'none';
      st.filter = s.glow > 0.01 ? 'brightness(' + (1 + 0.9 * s.glow).toFixed(3) + ') drop-shadow(0 0 ' + (26 * s.glow).toFixed(1) + 'px rgba(255,236,170,' + (0.9 * s.glow).toFixed(3) + '))' : '';
      if (r.spans) {
        const n = Math.round(s.chars * r.total); if (n !== r.shown) { let c = 0; for (const sp of r.spans) if (sp) sp.style.visibility = c++ < n ? 'visible' : 'hidden'; r.shown = n; }
      }
      if (r.a.in === 'shimmer') { const v = s.shim == null ? -1 : Math.round((1 - s.shim) * 1000) / 10; if (v !== r.lastShim) { r.t.style.backgroundPosition = (s.shim == null ? '100' : v) + '% 0,0 0'; r.lastShim = v; } }
    }
    /** Vẽ hiệu ứng của cảnh đang hiện tại thời điểm `now` (ms của đồng hồ trang). Trả true nếu còn hiệu ứng đang chạy. */
    function stepAnims(now) {
      const t = (animFrozen != null ? animFrozen : (now - sceneT0)) / timeScale; let busy = false;
      for (const r of animCur) { paintAnim(r, t); if (animBusy(r.a, t)) busy = true; }
      return busy;
    }
    function schedule() {
      clearTimeout(timer); timer = null;
      if (destroyed || !playing || scenes.length < 2) return;
      timer = setTimeout(() => { show((idx + 1) % scenes.length); schedule(); }, Math.max(20, msList[idx] * timeScale));
    }

    function tick(ts) {
      raf = 0;
      if (!running || document.hidden || (!ov && !animCur.length)) return;           // cửa sổ ẩn: dừng hẳn, visibilitychange sẽ chạy lại
      let busy = !!ov;
      if (ts - last >= FRAME_MS - 1) { if (ov) ov.step(Math.min(100, last ? ts - last : FRAME_MS)); if (animCur.length && animFrozen == null && stepAnims(ts)) busy = true; last = ts; frames++; }
      else busy = true;
      if (busy) raf = requestAnimationFrame(tick);    // không còn nền động và mọi hiệu ứng chữ đã xong -> nghỉ hẳn (cảnh kế gọi run() lại)
    }
    function run() { if (running && !raf && (ov || animCur.length) && !document.hidden) { last = 0; raf = requestAnimationFrame(tick); } }
    const onVis = () => { if (!document.hidden) run(); };
    document.addEventListener('visibilitychange', onVis);

    function dropOverlay() { running = false; if (raf) cancelAnimationFrame(raf); raf = 0; ov = null; if (ovCanvas) ovCanvas.remove(); ovCanvas = null; }
    function dropAmbient() { if (ambH) { try { ambH.destroy(); } catch (e) { /* bỏ qua */ } } ambH = null; if (ambHost) ambHost.remove(); ambHost = null; }
    /** Gắn nền động của mẫu. Không có ytpFx (trang không nạp hiệu ứng), id đã mất khỏi app, hay animate:false (trình soạn, xuất PNG) -> bỏ qua, không lỗi. */
    function mountAmbient(a) {
      const FX = typeof window !== 'undefined' ? window.ytpFx : null;
      if (!a || typeof a !== 'object' || typeof a.fxId !== 'string' || opts.animate === false || !FX || typeof FX.mount !== 'function') return;
      const p = a.params && typeof a.params === 'object' ? a.params : {};
      ambHost = document.createElement('div'); ambHost.className = 'tp-amb'; root.insertBefore(ambHost, stage);
      try { ambH = FX.mount(ambHost, a.fxId, { color: p.color, speed: p.speed }, { overlay: true, density: p.density, fpsCap: 30 }); } catch (e) { ambH = null; }
      if (!ambH) { ambHost.remove(); ambHost = null; }
    }
    function clear() {
      token++; clearTimeout(timer); timer = null; dropOverlay(); dropAmbient();
      stage.textContent = ''; scenes = []; msList = []; cur = null; idx = 0; sceneAnims = []; animCur = []; animFrozen = null;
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
        const s = document.createElement('div'); s.className = 'tp-scene'; const sa = [];
        for (const l of Array.isArray(sc && sc.layers) ? sc.layers.slice(0, 40) : []) {
          if (!l || typeof l !== 'object') continue;
          const el = l.type === 'text' ? textLayer(l) : l.type === 'shape' ? shapeLayer(l) : l.type === 'image' ? imageLayer(l) : null;
          if (!el) continue;
          if (l.hidden === true) el.style.display = 'none';
          s.appendChild(el);
          const ar = setupAnim(el, l, l.type === 'text' ? 'text' : 'shape'); if (ar) sa.push(ar);
          if (l.type === 'text') { userFont(l.font); const f = FONT_STACK[l.font] ? l.font : DEFAULT_FONT; fonts.add(f); samples[f] = (samples[f] || '') + String(l.text || ''); }
        }
        stage.appendChild(s); scenes.push(s); sceneAnims.push(sa); msList.push(num(sc && sc.ms, 8000, 1500, 60000));
      });
      const kind = t.bg && OVERLAY_N[t.bg.overlay] ? t.bg.overlay : null;
      running = opts.animate !== false;
      if (kind) {
        ovCanvas = document.createElement('canvas'); ovCanvas.className = 'tp-ov'; root.appendChild(ovCanvas);
        ov = makeOverlay(kind, ovCanvas, opts.seed); ov.step(0); drawn++; run();
      }
      mountAmbient(t.ambient);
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
      pause() { playing = false; clearTimeout(timer); timer = null; running = false; if (raf) cancelAnimationFrame(raf); raf = 0; if (ambH) ambH.pause(); },
      resume() { playing = opts.loop !== false; schedule(); if ((ov || animCur.length) && opts.animate !== false) { running = true; run(); } if (ambH) ambH.resume(); },
      /** Cho test/xem thử: đặt hiệu ứng của cảnh đang hiện đứng yên ở thời điểm `ms` (kể từ lúc cảnh hiện, chưa nhân timeScale); null = chạy tiếp theo đồng hồ. */
      animAt(ms) { if (ms == null) { if (animFrozen != null) { sceneT0 = performance.now() - animFrozen; animFrozen = null; run(); } return; } animFrozen = Number(ms) * timeScale; stepAnims(0); },
      animCount() { return animCur.length; },
      /** Nền động đang gắn? -> { fxId, running, fps } hoặc null. */
      ambientInfo() { if (!ambH) return null; const i = ambH.info(); return { fxId: cur && cur.ambient ? cur.ambient.fxId : '', running: !!i.running, fps: i.fps || 0 }; },
      scale() { return k; }, sceneIndex() { return idx; }, sceneCount() { return scenes.length; }, current() { return cur; },
      overlayInfo() { return ov ? { kind: cur.bg.overlay, count: ov.count, width: ovCanvas.width, height: ovCanvas.height, running: running && !document.hidden } : null; },
      /** Cho test: chạy một bước hiệu ứng ngay (không chờ khung hình). */
      overlayStep(ms) { if (ov) { ov.step(ms == null ? FRAME_MS : ms); drawn++; } },
      frames() { return frames; }, drawn() { return drawn; },
      destroy() { destroyed = true; clear(); if (ro) ro.disconnect(); document.removeEventListener('visibilitychange', onVis); root.remove(); }
    };
  };
  window.createTpl.FONTS_URL = '/ui/fonts/fonts.css'; window.createTpl.PAINTS = PAINTS; window.createTpl.ANIMS = ANIMS; window.createTpl.animState = animState; window.createTpl.paintCss = paintCss; window.createTpl.FONT_STACK = FONT_STACK; window.createTpl.W = W; window.createTpl.H = H;
})();
