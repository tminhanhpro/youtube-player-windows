'use strict';
/**
 * GĐ19.1–19.2 — LED FX: nền động tạo bằng code (không cần file video). Khung chung + 5 nền (Sóng màu, Lưới neon, Plasma 160×90 ImageData, Aurora, Sao lấp lánh) + 3 hiệu ứng hạt nhóm Cưới (Cánh hoa hồng rơi, Hoa anh đào, Trái tim bay; 60 hạt, sprite vẽ sẵn).
 *
 * Một hiệu ứng là  { id, name, group, w, h, make(canvas, opts) -> { frame(t, dt), resize(w, h) } }
 *   - vẽ ở ĐỘ PHÂN GIẢI THẤP (canvas w×h của hiệu ứng) rồi CSS phóng to cho vừa khung; devicePixelRatio luôn coi là 1;
 *   - `t` = giây đã chạy (không tính lúc bị ẩn/tạm dừng), `dt` = giây kể từ khung trước (kẹp ≤ 0,1 để không nhảy vọt sau khi tạm dừng).
 *
 *   ytpFx.list() -> [{ id, name, group }]           ytpFx.get(id) -> định nghĩa | null        ytpFx.register(def)
 *   U11.12: ytpFx.clipList() -> [{ id, name, group }] (mọi hiệu ứng làm được clip nền) · ytpFx.canClip(id) · ytpFx.visualList() -> 5 nền đục của tab «Visual LED» (phủ bằng «screen»)
 *   ytpFx.normOpts(raw) -> { color:'#rrggbb', speed:0.2..3, beat?:true }                      (logic thuần, hỏng -> mặc định; `beat` chỉ có khi bật)
 *   ytpFx.createRunner({ now, raf, caf, hidden, fpsCap, windowMs, draw }) -> { start, stop, info, running }   (logic thuần: đồng hồ/raf nhận từ ngoài nên test bằng node)
 *   ytpFx.mount(host, fxId, opts, env?) -> { canvas, info(), setOpts(o), setDensity(d), beat(ev), pause(), resume(), destroy() } | null (id lạ)
 *     env (U11.1, tuỳ chọn) = { overlay:true, density:0.25..2, fpsCap } -> vẽ LỚP PHỦ nền trong suốt (chỉ hiệu ứng có overlay:true, xem overlayList()); không có env = clip nền y như cũ.
 *   ytpFx.createBeatGate() -> { feed(info) -> {n, beat, running}|null }   (19.5: lọc kênh 'kmix-beat' chỉ còn các nhịp thật)
 *   ytpFx.createPulse() -> { hit(strong), step(dt), level() }   (19.5: xung chớp sáng "theo nhịp", logic thuần)
 *
 * Giới hạn: tối đa FPS_CAP = 30 khung/giây; cửa sổ ẩn (document.hidden) thì KHÔNG vẽ; lỗi khi vẽ 3 khung liên tiếp thì tự dừng (không treo máy).
 * Đo FPS: `info().fps` = số khung THẬT đã vẽ trong cửa sổ trượt ~1 giây. Không đụng nhạc, hàng đợi, Bàn LED (R11): chỉ thêm một <canvas> vào khung host rồi gỡ khi destroy().
 */
(function (root) {
  const FPS_CAP = 30, WINDOW_MS = 1000, DT_MAX = 0.1, MAX_ERRORS = 3;
  const ID_OK = /^[A-Za-z0-9_-]{1,40}$/;   // cùng quy tắc với fxId của clip (main/clips.js)
  const SPEED_MIN = 0.2, SPEED_MAX = 3, COLOR_DEF = '#18a0ff', SPEED_DEF = 1;

  const num = (v, d) => (typeof v === 'number' && Number.isFinite(v) ? v : d);
  const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));

  function normOpts(raw, defColor) {
    const o = raw && typeof raw === 'object' ? raw : {};
    let c = typeof o.color === 'string' ? o.color.trim() : '';
    if (/^#[0-9a-fA-F]{3}$/.test(c)) c = '#' + c[1] + c[1] + c[2] + c[2] + c[3] + c[3];
    if (!/^#[0-9a-fA-F]{6}$/.test(c)) c = typeof defColor === 'string' && /^#[0-9a-fA-F]{6}$/.test(defColor) ? defColor : COLOR_DEF;
    const sp = typeof o.speed === 'string' && o.speed.trim() !== '' ? Number(o.speed) : o.speed;
    const r = { color: c.toLowerCase(), speed: Math.round(clamp(num(sp, SPEED_DEF), SPEED_MIN, SPEED_MAX) * 100) / 100 };
    if (o.beat === true) r.beat = true;   // 19.5: "theo nhịp" — chỉ có mặt khi BẬT (tắt = không có khoá, nên dữ liệu/id cũ giữ nguyên)
    return r;
  }
  /** '#rrggbb' -> { h:0..360, s:0..1, l:0..1 } */
  function hsl(hex) {
    const n = parseInt(normOpts({ color: hex }).color.slice(1), 16), r = ((n >> 16) & 255) / 255, g = ((n >> 8) & 255) / 255, b = (n & 255) / 255;
    const mx = Math.max(r, g, b), mn = Math.min(r, g, b), l = (mx + mn) / 2, d = mx - mn;
    let h = 0, s = 0;
    if (d > 0) {
      s = d / (1 - Math.abs(2 * l - 1));
      h = mx === r ? ((g - b) / d) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4;
      h = (h * 60 + 360) % 360;
    }
    return { h, s, l };
  }

  /**
   * Bộ chạy khung: giới hạn fpsCap, bỏ qua khi hidden(), đo FPS thật, tự dừng khi lỗi liên tiếp.
   * draw(t, dt) do hiệu ứng cung cấp. raf(cb) gọi cb(ts ms).
   */
  function createRunner(o) {
    o = o || {};
    const raf = o.raf, caf = o.caf || (() => {}), hidden = o.hidden || (() => false), draw = o.draw || (() => {});
    const cap = clamp(num(o.fpsCap, FPS_CAP), 1, FPS_CAP), interval = 1000 / cap, windowMs = num(o.windowMs, WINDOW_MS);
    if (typeof raf !== 'function') throw new Error('createRunner: thiếu raf');
    let handle = null, on = false, lastTs = null, t = 0, errors = 0, stopped = '';
    const stamps = [];   // mốc thời gian các khung ĐÃ VẼ trong cửa sổ trượt
    let total = 0;

    function tick(ts) {
      handle = null; if (!on) return;
      handle = raf(tick);
      if (hidden()) { lastTs = null; stamps.length = 0; return; }   // ẩn: không vẽ, quên mốc để khi hiện lại dt không vọt
      if (lastTs == null) { lastTs = ts; return; }
      const gap = ts - lastTs;
      if (gap < interval - 2) return;                                // chưa tới lượt: giữ trần 30 khung/giây
      lastTs = ts;
      const dt = Math.min(DT_MAX, gap / 1000); t += dt;
      try { draw(t, dt); errors = 0; } catch (e) {
        errors++; if (errors >= MAX_ERRORS) { stopped = String(e && e.message || e); on = false; if (handle != null) { caf(handle); handle = null; } return; }
        return;
      }
      total++; stamps.push(ts);
      while (stamps.length && ts - stamps[0] > windowMs) stamps.shift();
    }
    return {
      start() { if (on) return; on = true; stopped = ''; errors = 0; lastTs = null; handle = raf(tick); },
      stop() { on = false; if (handle != null) { caf(handle); handle = null; } lastTs = null; stamps.length = 0; },
      running: () => on,
      info(nowTs) {
        let fps = 0;
        if (stamps.length >= 2) { const span = stamps[stamps.length - 1] - stamps[0]; fps = span > 0 ? Math.round((stamps.length - 1) * 10000 / span) / 10 : 0; }
        return { fps, frames: total, t: Math.round(t * 100) / 100, running: on, hidden: !!hidden(), cap, error: stopped };
      }
    };
  }

  // ---------------------------------------------------------------- hiệu ứng: Sóng màu
  /** Sóng màu: nền tối + 5 lớp sóng sin chồng nhau (cộng sáng), màu chủ đạo xoay nhẹ theo từng lớp. 960×540. */
  function makeWave(canvas, opts) {
    const ctx = canvas.getContext('2d'); let W = canvas.width, H = canvas.height, o = normOpts(opts), base = hsl(o.color);
    const LAYERS = 5;
    function frame(t, dt) {
      const s = o.speed * t;
      ctx.globalCompositeOperation = 'source-over';
      const bg = ctx.createLinearGradient(0, 0, 0, H);
      bg.addColorStop(0, 'hsl(' + Math.round(base.h) + ',60%,6%)'); bg.addColorStop(1, 'hsl(' + Math.round((base.h + 40) % 360) + ',60%,10%)');
      ctx.fillStyle = bg; ctx.fillRect(0, 0, W, H);
      ctx.globalCompositeOperation = 'lighter';
      for (let i = 0; i < LAYERS; i++) {
        const k = i / (LAYERS - 1), hue = (base.h + (k - 0.5) * 60 + 360) % 360;
        const amp = H * (0.07 + 0.05 * k), mid = H * (0.35 + 0.3 * k), f = (2 + i * 0.7) * Math.PI / W * 2, ph = s * (0.9 + 0.35 * i) + i * 1.7;
        ctx.beginPath(); ctx.moveTo(0, H);
        for (let x = 0; x <= W; x += 8) ctx.lineTo(x, mid + Math.sin(x * f + ph) * amp + Math.sin(x * f * 2.3 - ph * 0.6) * amp * 0.35);
        ctx.lineTo(W, H); ctx.closePath();
        const g = ctx.createLinearGradient(0, mid - amp, 0, H);
        g.addColorStop(0, 'hsla(' + Math.round(hue) + ',' + Math.round(40 + base.s * 50) + '%,55%,0.55)'); g.addColorStop(1, 'hsla(' + Math.round(hue) + ',70%,25%,0)');
        ctx.fillStyle = g; ctx.fill();
      }
      ctx.globalCompositeOperation = 'source-over';
    }
    return { frame, resize(w, h) { W = w; H = h; }, setOpts(n) { o = normOpts(n); base = hsl(o.color); } };
  }

  // ---------------------------------------------------------------- hiệu ứng: Lưới neon
  /** Lưới neon: sàn lưới phối cảnh chạy về phía người xem, vầng sáng ở chân trời. Mỗi đường vẽ hai nét (rộng mờ + mảnh sáng) để có vầng sáng mà không dùng shadowBlur (nặng). 960×540. */
  function makeGrid(canvas, opts) {
    const ctx = canvas.getContext('2d'); let W = canvas.width, H = canvas.height, o = normOpts(opts), base = hsl(o.color);
    const NV = 18, NH = 12;
    function frame(t) {
      const hz = H * 0.45, vx = W / 2, hue = Math.round(base.h), hue2 = Math.round((base.h + 60) % 360);
      ctx.globalCompositeOperation = 'source-over';
      const bg = ctx.createLinearGradient(0, 0, 0, H);
      bg.addColorStop(0, 'hsl(' + hue2 + ',70%,5%)'); bg.addColorStop(0.45, 'hsl(' + hue + ',70%,16%)'); bg.addColorStop(0.4501, 'hsl(' + hue + ',60%,4%)'); bg.addColorStop(1, 'hsl(' + hue + ',60%,7%)');
      ctx.fillStyle = bg; ctx.fillRect(0, 0, W, H);
      const gl = ctx.createLinearGradient(0, hz - H * 0.18, 0, hz); gl.addColorStop(0, 'hsla(' + hue + ',100%,60%,0)'); gl.addColorStop(1, 'hsla(' + hue + ',100%,60%,0.45)');
      ctx.fillStyle = gl; ctx.fillRect(0, hz - H * 0.18, W, H * 0.18);
      ctx.lineCap = 'round';
      const strokeAll = (w, a) => { ctx.lineWidth = w; ctx.strokeStyle = 'hsla(' + hue + ',100%,' + (w > 3 ? 55 : 72) + '%,' + a + ')'; ctx.stroke(); };
      // đường dọc: toả ra từ điểm tụ
      ctx.beginPath();
      for (let i = -NV; i <= NV; i++) { ctx.moveTo(vx + i * 6, hz); ctx.lineTo(vx + i * W * 0.11, H); }
      strokeAll(5, 0.18); strokeAll(1.5, 0.9);
      // đường ngang: càng gần càng thưa, chạy về phía người xem
      const ph = (o.speed * t * 0.35) % 1;
      ctx.beginPath();
      for (let j = 0; j < NH; j++) { const k = (j + ph) / NH, y = hz + (H - hz) * k * k; ctx.moveTo(0, y); ctx.lineTo(W, y); }
      strokeAll(5, 0.18); strokeAll(1.5, 0.9);
      // mặt trời nhỏ trên chân trời
      ctx.globalCompositeOperation = 'lighter';
      const sg = ctx.createRadialGradient(vx, hz, 0, vx, hz, H * 0.22); sg.addColorStop(0, 'hsla(' + hue2 + ',100%,70%,0.55)'); sg.addColorStop(1, 'hsla(' + hue2 + ',100%,50%,0)');
      ctx.fillStyle = sg; ctx.fillRect(vx - H * 0.22, hz - H * 0.22, H * 0.44, H * 0.22);
      ctx.globalCompositeOperation = 'source-over';
    }
    return { frame, resize(w, h) { W = w; H = h; }, setOpts(n) { o = normOpts(n); base = hsl(o.color); } };
  }

  // ---------------------------------------------------------------- hiệu ứng: Plasma
  /** Plasma: tổng bốn sóng sin theo toạ độ, tô bằng bảng màu 256 ô. Vẽ ở 160×90 bằng ImageData rồi phóng to (làm mịn bởi CSS). */
  function makePlasma(canvas, opts) {
    const ctx = canvas.getContext('2d'); let W = canvas.width, H = canvas.height, o = normOpts(opts), base = hsl(o.color);
    let img = ctx.createImageData(W, H), dist = null; const pal = new Uint8ClampedArray(256 * 3);
    function buildPal() {
      for (let i = 0; i < 256; i++) {
        const k = i / 255, h = (base.h + Math.sin(k * Math.PI * 2) * 50 + 360) % 360, l = 0.2 + 0.45 * (0.5 + 0.5 * Math.sin(k * Math.PI * 2 - 1));
        const c = (1 - Math.abs(2 * l - 1)) * 0.9, x = c * (1 - Math.abs(((h / 60) % 2) - 1)), m = l - c / 2; let r = 0, g = 0, b = 0;
        if (h < 60) { r = c; g = x; } else if (h < 120) { r = x; g = c; } else if (h < 180) { g = c; b = x; } else if (h < 240) { g = x; b = c; } else if (h < 300) { r = x; b = c; } else { r = c; b = x; }
        pal[i * 3] = (r + m) * 255; pal[i * 3 + 1] = (g + m) * 255; pal[i * 3 + 2] = (b + m) * 255;
      }
    }
    function buildDist() { dist = new Float32Array(W * H); for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) dist[y * W + x] = Math.sqrt((x - W / 2) * (x - W / 2) + (y - H / 2) * (y - H / 2)); }
    buildPal(); buildDist();
    function frame(t) {
      const s = o.speed * t, d = img.data, sx = 9 / W * 8, sy = 9 / H * 8;   // tần số theo cỡ nên đổi cỡ vẫn cùng hình
      let p = 0;
      for (let y = 0; y < H; y++) {
        const a2 = Math.sin(y * sy * 0.18 + s * 1.3);
        for (let x = 0; x < W; x++, p += 4) {
          const v = Math.sin(x * sx * 0.16 + s) + a2 + Math.sin((x * sx + y * sy) * 0.09 + s * 0.7) + Math.sin(dist[y * W + x] * sx * 0.17 - s * 1.1);
          const i = (((v + 4) / 8) * 255) | 0, q = i * 3;
          d[p] = pal[q]; d[p + 1] = pal[q + 1]; d[p + 2] = pal[q + 2]; d[p + 3] = 255;
        }
      }
      ctx.putImageData(img, 0, 0);
    }
    return { frame, resize(w, h) { W = w; H = h; img = ctx.createImageData(W, H); buildDist(); }, setOpts(n) { o = normOpts(n); base = hsl(o.color); buildPal(); } };
  }

  // ---------------------------------------------------------------- hiệu ứng: Aurora
  /** Aurora: ba tấm màn sáng uốn lượn trên nền trời đêm, cộng sáng chồng lên nhau, kèm ít sao mờ. 960×540. */
  function makeAurora(canvas, opts) {
    const ctx = canvas.getContext('2d'); let W = canvas.width, H = canvas.height, o = normOpts(opts), base = hsl(o.color);
    const stars = []; let seed = 7; const rnd = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
    for (let i = 0; i < 50; i++) stars.push({ x: rnd(), y: rnd() * 0.6, a: 0.2 + rnd() * 0.5, f: 1 + rnd() * 2 });
    function frame(t) {
      const s = o.speed * t, hue = Math.round(base.h);
      ctx.globalCompositeOperation = 'source-over';
      const bg = ctx.createLinearGradient(0, 0, 0, H); bg.addColorStop(0, 'hsl(' + ((hue + 20) % 360) + ',55%,4%)'); bg.addColorStop(1, 'hsl(' + hue + ',50%,9%)');
      ctx.fillStyle = bg; ctx.fillRect(0, 0, W, H);
      for (const st of stars) { ctx.fillStyle = 'rgba(255,255,255,' + (st.a * (0.6 + 0.4 * Math.sin(s * st.f + st.x * 40))).toFixed(2) + ')'; ctx.fillRect(st.x * W, st.y * H, 2, 2); }
      ctx.globalCompositeOperation = 'lighter';
      for (let i = 0; i < 3; i++) {
        const k = i / 2, h = Math.round((base.h + (k - 0.5) * 80 + 360) % 360), top = H * (0.12 + 0.1 * k), bottom = H * (0.62 + 0.08 * k);
        ctx.beginPath(); ctx.moveTo(0, bottom);
        for (let x = 0; x <= W; x += 12) {
          const w1 = Math.sin(x * 0.006 + s * 0.45 + i * 2) , w2 = Math.sin(x * 0.015 - s * 0.8 + i), y = top + (w1 * 0.6 + w2 * 0.4) * H * 0.12 + H * 0.08 * Math.sin(s * 0.3 + i);
          ctx.lineTo(x, y);
        }
        ctx.lineTo(W, bottom); ctx.closePath();
        const g = ctx.createLinearGradient(0, top - H * 0.1, 0, bottom);
        g.addColorStop(0, 'hsla(' + h + ',90%,60%,0.0)'); g.addColorStop(0.25, 'hsla(' + h + ',90%,60%,0.5)'); g.addColorStop(1, 'hsla(' + h + ',90%,40%,0)');
        ctx.fillStyle = g; ctx.fill();
      }
      ctx.globalCompositeOperation = 'source-over';
    }
    return { frame, resize(w, h) { W = w; H = h; }, setOpts(n) { o = normOpts(n); base = hsl(o.color); } };
  }

  // ---------------------------------------------------------------- hiệu ứng: Sao lấp lánh
  /** Sao lấp lánh: 140 ngôi sao nhấp nháy lệch pha (vài ngôi lớn có tia chữ thập), trôi chậm sang trái. Vị trí sinh bằng bộ số giả ngẫu nhiên cố định nên lần nào cũng giống nhau. 960×540. */
  function makeStars(canvas, opts) {
    const ctx = canvas.getContext('2d'); let W = canvas.width, H = canvas.height, o = normOpts(opts), base = hsl(o.color);
    const N = 140, stars = []; let seed = 12345; const rnd = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
    for (let i = 0; i < N; i++) stars.push({ x: rnd(), y: rnd(), r: i % 14 === 0 ? 3 + rnd() * 2 : 1 + rnd() * 1.6, f: 0.8 + rnd() * 2.4, p: rnd() * 6.28, d: 0.3 + rnd() * 0.7, warm: rnd() < 0.3 });
    function frame(t) {
      const s = o.speed * t, hue = Math.round(base.h);
      ctx.globalCompositeOperation = 'source-over';
      const bg = ctx.createRadialGradient(W / 2, H / 2, 0, W / 2, H / 2, Math.max(W, H) * 0.7); bg.addColorStop(0, 'hsl(' + hue + ',55%,10%)'); bg.addColorStop(1, 'hsl(' + hue + ',55%,2%)');
      ctx.fillStyle = bg; ctx.fillRect(0, 0, W, H);
      ctx.globalCompositeOperation = 'lighter';
      for (const st of stars) {
        const tw = 0.5 + 0.5 * Math.sin(s * st.f + st.p), a = 0.15 + 0.85 * tw * tw;
        const x = (((st.x - s * 0.01 * st.d) % 1) + 1) % 1 * W, y = st.y * H;
        ctx.fillStyle = st.warm ? 'hsla(45,100%,80%,' + a.toFixed(2) + ')' : 'hsla(' + hue + ',80%,88%,' + a.toFixed(2) + ')';
        ctx.fillRect(x - st.r / 2, y - st.r / 2, st.r, st.r);
        if (st.r > 3) { const L = st.r * (3 + 3 * tw); ctx.fillRect(x - L, y - 0.5, L * 2, 1); ctx.fillRect(x - 0.5, y - L, 1, L * 2); }
      }
      ctx.globalCompositeOperation = 'source-over';
    }
    return { frame, resize(w, h) { W = w; H = h; }, setOpts(n) { o = normOpts(n); base = hsl(o.color); } };
  }

  // ---------------------------------------------------------------- nhóm Cưới: bộ hạt (cánh hoa hồng rơi, hoa anh đào, trái tim bay)
  const PARTICLES = 60;   // số hạt cố định cho mọi hiệu ứng hạt
  const PARTICLES_OV_MAX = 120, DENSITY_MIN = 0.25, DENSITY_MAX = 2, DENSITY_DEF = 1;   // U11.1: lớp phủ đổi được mật độ
  function normDensity(v) { const n = typeof v === 'string' && v.trim() !== '' ? Number(v) : v; return Math.round(clamp(num(n, DENSITY_DEF), DENSITY_MIN, DENSITY_MAX) * 100) / 100; }
  const hslS = (h, sat, l, a) => 'hsla(' + Math.round(((h % 360) + 360) % 360) + ',' + Math.round(sat) + '%,' + Math.round(clamp(l, 0, 100)) + '%,' + (a == null ? 1 : a) + ')';
  const newCanvas = (host, w, h) => { const d = (host && host.ownerDocument) || (typeof document !== 'undefined' ? document : null); const c = d.createElement('canvas'); c.width = w; c.height = h; return c; };

  /** Hình vẽ sẵn (sprite) 64×64 cho từng loại hạt, tô theo sắc độ `h` và độ sáng lệch `dl`. Vẽ một lần, khung hình chỉ drawImage. */
  const SPRITES = {
    petal(g, h, dl) {   // cánh hoa hồng: giọt nước, sáng ở một bên
      const s = 28; g.translate(32, 32);
      const gr = g.createLinearGradient(-s * 0.6, -s, s * 0.6, s); gr.addColorStop(0, hslS(h, 85, 52 + dl)); gr.addColorStop(1, hslS(h, 90, 24 + dl));
      g.fillStyle = gr; g.beginPath(); g.moveTo(0, -s); g.bezierCurveTo(s * 0.95, -s * 0.5, s * 0.8, s * 0.6, 0, s); g.bezierCurveTo(-s * 0.8, s * 0.6, -s * 0.95, -s * 0.5, 0, -s); g.closePath(); g.fill();
      g.strokeStyle = hslS(h, 80, 62 + dl, 0.35); g.lineWidth = 1.5; g.beginPath(); g.moveTo(0, -s * 0.8); g.quadraticCurveTo(s * 0.1, 0, 0, s * 0.8); g.stroke();
    },
    sakura(g, h, dl) {  // hoa anh đào 5 cánh có khía ở đầu cánh
      const s = 28; g.translate(32, 32);
      for (let i = 0; i < 5; i++) {
        g.save(); g.rotate(i * Math.PI * 2 / 5);
        const gr = g.createLinearGradient(0, 0, 0, -s); gr.addColorStop(0, hslS(h, 80, 62 + dl)); gr.addColorStop(1, hslS(h, 85, 88 + dl * 0.3));
        g.fillStyle = gr; g.beginPath(); g.moveTo(0, 0); g.bezierCurveTo(-s * 0.55, -s * 0.35, -s * 0.45, -s * 1.0, -s * 0.08, -s * 0.92); g.lineTo(0, -s * 0.78); g.lineTo(s * 0.08, -s * 0.92); g.bezierCurveTo(s * 0.45, -s * 1.0, s * 0.55, -s * 0.35, 0, 0); g.closePath(); g.fill();
        g.restore();
      }
      g.fillStyle = hslS(h, 80, 45 + dl); g.beginPath(); g.arc(0, 0, 3, 0, Math.PI * 2); g.fill();
    },
    heart(g, h, dl) {   // trái tim bóng
      const s = 26; g.translate(32, 34);
      const gr = g.createRadialGradient(-s * 0.35, -s * 0.3, 2, 0, 0, s * 1.3); gr.addColorStop(0, hslS(h, 95, 75 + dl)); gr.addColorStop(1, hslS(h, 90, 45 + dl));
      g.fillStyle = gr; g.beginPath(); g.moveTo(0, s * 0.9); g.bezierCurveTo(-s * 1.3, s * 0.1, -s * 0.8, -s * 0.9, 0, -s * 0.35); g.bezierCurveTo(s * 0.8, -s * 0.9, s * 1.3, s * 0.1, 0, s * 0.9); g.closePath(); g.fill();
    }
  };
  const VARIANT_DL = [0, -9, 8];

  /** Khung chung cho hiệu ứng hạt. kind: sprite; fall: +1 rơi xuống / -1 bay lên; bg(hue, base) tô nền; init/step cấu hình riêng từng loại. */
  function makeParticles(cfg) {
    // U11.1: env.overlay = vẽ làm LỚP PHỦ (nền trong suốt, không tô nền/quầng) để chồng lên Program; env.density 0,25..2 = số hạt ×(60·mật độ), tối đa 120.
    // Không có env (clip nền như cũ) -> đúng 60 hạt, cùng hạt giống, cùng nền: hình y hệt trước (R1).
    return function (canvas, opts, env) {
      const ov = !!(env && env.overlay === true);
      let dens = ov ? normDensity(env && env.density) : 1;
      const ctx = canvas.getContext('2d'); let W = canvas.width, H = canvas.height, o = normOpts(opts, cfg.color), base = hsl(o.color);
      let seed = cfg.seed; const rnd = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
      let sprites = [];
      function build() {
        sprites = VARIANT_DL.map((dl, i) => { const c = newCanvas(canvas, 64, 64), g = c.getContext('2d'); g.save(); SPRITES[cfg.sprite](g, base.h + (i - 1) * cfg.hueJitter, dl); g.restore(); return c; });
      }
      const ps = [];
      const spawn = (p, first) => {
        p.x = rnd(); p.y = first ? rnd() : (cfg.fall > 0 ? -0.08 - rnd() * 0.1 : 1.08 + rnd() * 0.1);
        p.v = cfg.vMin + rnd() * (cfg.vMax - cfg.vMin); p.amp = 0.01 + rnd() * 0.035; p.f = 0.4 + rnd() * 0.9; p.ph = rnd() * 6.283;
        p.rot = rnd() * 6.283; p.vr = (rnd() - 0.5) * cfg.spin; p.size = cfg.sMin + rnd() * (cfg.sMax - cfg.sMin); p.var = (rnd() * 3) | 0; p.tum = rnd() * 6.283; p.tf = 0.8 + rnd() * 1.6;
        return p;
      };
      for (let i = 0; i < (ov ? PARTICLES_OV_MAX : PARTICLES); i++) ps.push(spawn({}, true));
      build();
      const shown = () => (ov ? Math.max(1, Math.min(ps.length, Math.round(PARTICLES * dens))) : ps.length);
      let clock = 0;
      function frame(t, dt) {
        const k = o.speed * dt; clock += k;
        ctx.globalCompositeOperation = 'source-over';
        if (ov) ctx.clearRect(0, 0, W, H);   // U11.1: lớp phủ trong suốt — Program bên dưới vẫn thấy
        else { const bg = ctx.createLinearGradient(0, 0, 0, H); const c = cfg.bg(base.h); bg.addColorStop(0, c[0]); bg.addColorStop(1, c[1]); ctx.fillStyle = bg; ctx.fillRect(0, 0, W, H); }
        if (cfg.glow && !ov) { const gl = ctx.createRadialGradient(W / 2, H * 0.55, 0, W / 2, H * 0.55, H * 0.8); gl.addColorStop(0, hslS(base.h, 90, 50, 0.22)); gl.addColorStop(1, hslS(base.h, 90, 50, 0)); ctx.fillStyle = gl; ctx.fillRect(0, 0, W, H); }
        const nShow = shown();
        for (let pi = 0; pi < nShow; pi++) {
          const p = ps[pi];
          p.y += cfg.fall * p.v * k; p.rot += p.vr * k; p.tum += p.tf * k;
          if (cfg.fall > 0 ? p.y > 1.1 : p.y < -0.1) spawn(p, false);
          const x = (p.x + Math.sin(clock * p.f + p.ph) * p.amp + (cfg.drift || 0) * clock) , xs = (((x % 1) + 1) % 1) * W, y = p.y * H;
          const px = p.size * W;
          let a = 1, sx = 1, sc = 1;
          if (cfg.tumble) sx = 0.3 + 0.7 * Math.abs(Math.cos(p.tum));
          if (cfg.pulse) sc = 1 + 0.1 * Math.sin(clock * 3 + p.ph);
          if (cfg.fade) a = clamp(Math.min(p.y / 0.25, (1.05 - p.y) / 0.1), 0, 1) * 0.95;
          if (a <= 0.01) continue;
          ctx.save(); ctx.globalAlpha = a; ctx.translate(xs, y); ctx.rotate(cfg.upright ? Math.sin(clock * p.f + p.ph) * 0.35 : p.rot); ctx.scale(sx * sc, sc);
          ctx.drawImage(sprites[p.var], -px / 2, -px / 2, px, px); ctx.restore();
        }
        ctx.globalAlpha = 1;
      }
      return { frame, resize(w, h) { W = w; H = h; }, setOpts(n) { o = normOpts(n, cfg.color); base = hsl(o.color); build(); }, particles: () => ps.slice(0, shown()).map(p => ({ x: p.x, y: p.y })), setDensity(d) { if (ov) dens = normDensity(d); } };
    };
  }
  const makePetals = makeParticles({ sprite: 'petal', color: '#d3122f', seed: 101, hueJitter: 8, fall: 1, vMin: 0.07, vMax: 0.16, spin: 3, sMin: 0.018, sMax: 0.036, tumble: true, drift: 0.004, bg: h => [hslS(h, 55, 5), hslS(h + 10, 60, 11)] });
  const makeSakura = makeParticles({ sprite: 'sakura', color: '#ffb0c4', seed: 202, hueJitter: 6, fall: 1, vMin: 0.04, vMax: 0.1, spin: 2, sMin: 0.02, sMax: 0.04, tumble: true, drift: -0.006, bg: h => [hslS(h, 35, 9), hslS(h + 15, 40, 16)] });
  const makeHearts = makeParticles({ sprite: 'heart', color: '#ff4d8d', seed: 303, hueJitter: 10, fall: -1, vMin: 0.06, vMax: 0.14, spin: 0, sMin: 0.02, sMax: 0.05, pulse: true, fade: true, upright: true, glow: true, bg: h => [hslS(h, 55, 6), hslS(h, 60, 13)] });


  // ---------------------------------------------------------------- 19.5: theo nhịp
  /**
   * Xung chớp sáng theo nhịp (logic thuần). hit(strong): nhịp đầu ô nhịp (strong) chớp mạnh 1,0, nhịp thường 0,6. step(dt): giảm tuyến tính về 0 trong PULSE_SEC.
   * Nhịp dồn (nhịp mới tới khi xung cũ chưa tắt) lấy MAX chứ không cộng dồn nên không bao giờ cháy sáng quá mức.
   */
  const PULSE_SEC = 0.4, PULSE_STRONG = 1, PULSE_WEAK = 0.6, FLASH_MAX = 0.24;
  function createPulse() {
    let v = 0;
    return {
      hit(strong) { v = Math.max(v, strong ? PULSE_STRONG : PULSE_WEAK); },
      step(dt) { v = Math.max(0, v - (num(dt, 0) > 0 ? dt : 0) / PULSE_SEC); return v; },
      level: () => v,
      reset() { v = 0; }
    };
  }

  /**
   * Cổng nhịp (logic thuần): kênh 'kmix-beat' còn phát khi đổi BPM/bật/tắt chứ không chỉ khi có nhịp, nên chỉ cho qua khi ĐỒNG HỒ ĐANG CHẠY và số nhịp `n` đã đổi.
   * feed(info) -> { n, beat, running:true } | null.  info = { running, n, beat } (đúng dạng main/kmixclock.js info()).
   */
  function createBeatGate() {
    let last = 0;
    return {
      feed(info) {
        if (!info || typeof info !== 'object' || info.running !== true) { last = 0; return null; }   // dừng: quên nhịp cũ, bật lại thì nhịp đầu chớp ngay
        const n = Math.floor(Number(info.n)); if (!(n >= 1) || n === last) return null;
        last = n; const b = Math.floor(Number(info.beat)); return { n, beat: b >= 1 ? b : 1, running: true };
      },
      reset() { last = 0; }
    };
  }

  const REG = new Map();
  function register(def) {
    if (!def || typeof def !== 'object' || !ID_OK.test(String(def.id)) || typeof def.make !== 'function' || typeof def.name !== 'string' || !def.name) throw new Error('fx: định nghĩa hiệu ứng không hợp lệ');
    if (REG.has(def.id)) throw new Error('fx: trùng id ' + def.id);
    REG.set(def.id, Object.freeze({ id: def.id, name: def.name, group: String(def.group || 'Nền'), overlay: def.overlay === true, lot: def.lot === true, visual: def.visual === true && def.overlay !== true, tab: typeof def.tab === 'string' ? def.tab.slice(0, 24) : '', color: normOpts({ color: def.color }).color, w: Math.max(16, Math.round(num(def.w, 960))), h: Math.max(16, Math.round(num(def.h, 540))), make: def.make }));
  }
  register({ id: 'wave', visual: true, name: 'Sóng màu', group: 'Nền', w: 960, h: 540, make: makeWave });
  register({ id: 'grid', visual: true, name: 'Lưới neon', group: 'Nền', w: 960, h: 540, make: makeGrid });
  register({ id: 'plasma', visual: true, name: 'Plasma', group: 'Nền', w: 160, h: 90, make: makePlasma });
  register({ id: 'aurora', visual: true, name: 'Aurora', group: 'Nền', w: 960, h: 540, make: makeAurora });
  register({ id: 'stars', visual: true, name: 'Sao lấp lánh', group: 'Nền', w: 960, h: 540, make: makeStars });
  register({ id: 'petals', overlay: true, name: 'Cánh hoa hồng rơi', group: 'Cưới', color: '#d3122f', w: 960, h: 540, make: makePetals });
  register({ id: 'sakura', overlay: true, name: 'Hoa anh đào', group: 'Cưới', color: '#ffb0c4', w: 960, h: 540, make: makeSakura });
  register({ id: 'hearts', overlay: true, name: 'Trái tim bay', group: 'Cưới', color: '#ff4d8d', w: 960, h: 540, make: makeHearts });

  // U11.4: mẫu thuộc các LÔ LED FX (lot:true) chỉ có trong overlayList()/get(); list() (hộp chọn nền động cho clip) giữ nguyên 8 nền cũ cho tới U11.12.
  const list = () => [...REG.values()].filter(d => !d.lot).map(d => ({ id: d.id, name: d.name, group: d.group }));
  /** U11.12: hiệu ứng làm được CLIP NỀN (hộp chọn nền động + Generators của Browser SMIX): 8 nền cũ + mọi mẫu tab «LED Effect» của các lô (hạt; khi làm clip thì vẽ trên nền tối riêng).
   *  Mẫu «LED viền» / «Hiệu ứng màn» KHÔNG làm clip (chỉ có nghĩa khi phủ lên hình khác); mẫu «Của tôi» là file, đã có đường Thư viện riêng. list() giữ nguyên 8 nền (dữ liệu cũ, test cũ). */
  const clipOk = d => !!d && !d.tab;
  const canClip = id => clipOk(get(id));
  const clipList = () => [...REG.values()].filter(clipOk).map(d => ({ id: d.id, name: d.name, group: d.group }));
  /** U11.12: tab «Visual LED» của bảng LED FX = các nền ĐỤC (visual:true) phủ lên Program bằng hoà trộn «screen» (chỗ đen thành trong suốt, chỗ sáng cộng lên hình). */
  const visualList = () => [...REG.values()].filter(d => d.visual).map(d => ({ id: d.id, name: d.name, group: d.group, color: d.color, tab: 'Visual LED', visual: true }));
  const get = id => (typeof id === 'string' && REG.has(id) ? REG.get(id) : null);
  /** U11.1: các hiệu ứng vẽ được làm LỚP PHỦ trong suốt trên Program (hiện là 3 hiệu ứng hạt; U11.2 thêm động cơ hạt theo dữ liệu). */
  const overlayList = () => [...REG.values()].filter(d => d.overlay).map(d => ({ id: d.id, name: d.name, group: d.group, color: d.color, ...(d.tab ? { tab: d.tab } : {}) }));   // U11.9: `tab` chỉ có ở mẫu «LED viền» (thiếu = tab LED Effect như cũ)

  /** Gắn hiệu ứng vào host (phần tử DOM). Canvas phủ kín host, kéo giãn bằng CSS (pixel thô — đúng ý nền LED). */
  function mount(host, fxId, opts, env) {
    const def = get(fxId); if (!def || !host) return null;
    const ov0 = !!(env && env.overlay === true); if (ov0 && !def.overlay && !def.visual) return null;   // U11.1: nền đục không phủ lên Program được — trừ nền «Visual LED» (U11.12: vẽ đục, cửa sổ hoà «screen»)
    const ov = ov0 && def.overlay;
    const doc = host.ownerDocument || document, cv = doc.createElement('canvas');
    cv.width = def.w; cv.height = def.h; cv.className = 'fxgen'; cv.dataset.fx = def.id; if (ov0 && def.visual) cv.dataset.visual = '1';
    cv.style.cssText = 'position:absolute;left:0;top:0;width:100%;height:100%;display:block;image-rendering:auto;pointer-events:none';
    host.appendChild(cv);
    let cur = normOpts(opts, def.color);
    let inst = def.make(cv, cur, ov ? { overlay: true, density: env.density } : undefined);
    const pulse = createPulse(); let flashes = 0;
    const win = doc.defaultView || root;
    /** Chớp sáng theo nhịp: phủ một lớp màu chủ đạo cộng sáng lên khung vừa vẽ (chung cho mọi hiệu ứng, không đụng mã vẽ riêng). Chỉ chạy khi bật `beat`. */
    function flash(dt) {
      const k = pulse.step(dt); if (!cur.beat || k <= 0.01) return;
      let g = null; try { g = cv.getContext('2d'); } catch (e) { g = null; } if (!g) return;
      const prev = g.globalCompositeOperation; g.globalCompositeOperation = 'lighter';
      g.fillStyle = 'rgba(' + parseInt(cur.color.slice(1, 3), 16) + ',' + parseInt(cur.color.slice(3, 5), 16) + ',' + parseInt(cur.color.slice(5, 7), 16) + ',' + (k * FLASH_MAX).toFixed(3) + ')';
      g.fillRect(0, 0, cv.width, cv.height); g.globalCompositeOperation = prev; flashes++;
    }
    const runner = createRunner({
      fpsCap: env && env.fpsCap,
      raf: cb => win.requestAnimationFrame(cb), caf: h => win.cancelAnimationFrame(h), hidden: () => !!doc.hidden,
      draw: (t, dt) => { inst.frame(t, dt); flash(dt); }
    });
    inst.frame(0, 0);   // khung đầu ngay, không để canvas trống
    runner.start();
    return {
      canvas: cv, info: () => ({ ...runner.info(), beat: !!cur.beat, flashes, pulse: Math.round(pulse.level() * 100) / 100 }), pause: () => runner.stop(), resume: () => runner.start(),
      setOpts(n) { cur = normOpts(n, def.color); if (!cur.beat) pulse.reset(); if (inst.setOpts) inst.setOpts(cur); },
      /** Một nhịp từ đồng hồ BPM (kênh 'kmix-beat', đã qua cổng nhịp): ev = { beat, running:true }. Không bật `beat` / sự kiện không ghi rõ running:true thì bỏ qua. */
      setDensity(d) { if (ov && inst.setDensity) inst.setDensity(d); },
      beat(ev) { if (!cur.beat || !ev || typeof ev !== 'object' || ev.running !== true) return; pulse.hit(ev.beat === 1); },
      destroy() { runner.stop(); cv.remove(); inst = { frame() {}, resize() {} }; }
    };
  }

  const api = { FPS_CAP, SPEED_MIN, SPEED_MAX, COLOR_DEF, PULSE_SEC, FLASH_MAX, DENSITY_MIN, DENSITY_MAX, DENSITY_DEF, normDensity, overlayList, list, clipList, canClip, visualList, get, register, normOpts, createRunner, createPulse, createBeatGate, mount, hsl };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.ytpFx = api;
})(typeof window !== 'undefined' ? window : globalThis);
