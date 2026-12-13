'use strict';
/**
 * U11.9 — Động cơ «LED viền»: khung ánh sáng chạy quanh mép màn Output. Một mẫu = một bảng thông số (JSON), không có mã vẽ riêng.
 * Là LỚP PHỦ trong suốt (chỉ viền được vẽ, giữa khung để trống) nên Program bên dưới vẫn thấy; chạy riêng một lớp, CÙNG LÚC với một mẫu LED Effect.
 *
 *   spec = {
 *     mode:    'chase' (các đoạn sáng đuổi nhau) | 'comet' (đầu sáng, đuôi mờ dần) | 'split' (hai đầu chạy ngược chiều từ giữa mép trên, gặp nhau ở giữa mép dưới)
 *            | 'breathe' (cả viền sáng-tối nhịp thở) | 'corner' (loé ở bốn góc, lệch pha) | 'solid' (viền sáng đều, màu trôi nhẹ) | 'flow' (dải màu chảy quanh viền)
 *            | 'dash' (vạch ngắn chạy như đèn chạy) | 'twinkle' (đèn dây nhấp nháy lệch pha) | 'wave' (sóng độ sáng chạy quanh viền),
 *     thick:   0,012..0,08 (độ dày viền theo cạnh NGẮN của khung),   count: 1..48 (số đoạn/đèn/sóng trên một vòng),   len: 0,05..1 (độ dài đoạn sáng theo chu kỳ của một đoạn),
 *     speed:   0..1,2 (vòng/giây; nhân với thanh Tốc độ),   dir: 'cw'|'ccw' (cùng/ngược chiều kim đồng hồ),
 *     glow:    0..1 (quầng sáng mềm toả ra phía trong),   rate: 0,1..2 (nhịp thở/loé/nhấp nháy, lần/giây — TRẦN 2 lần/giây, an toàn với người nhạy sáng),   depth: 0..1 (độ sâu sáng-tối),
 *     opacity: 0,2..1,   blend: 'add'|'normal',   palette: ['#rrggbb', …] (1..6 màu)
 *   }
 *
 *   ytpBorder.MODES / normSpec(raw) / make(spec)  -> make(canvas, opts, env) đúng khuôn của fx-gen (frame/resize/setOpts/setDensity)
 *   ytpBorder.define(fx, { id, name, group, color, spec, w?, h? })  -> đăng ký vào ytpFx (overlay:true, lot:true, tab:'LED viền')
 *
 * Cách vẽ: chia chu vi khung thành CELLS ô; mỗi ô tính (màu, độ sáng) theo kiểu của mẫu rồi tô một hình chữ nhật sát mép (không shadowBlur — nhẹ máy). Quầng sáng = lượt vẽ thứ hai rộng hơn, mờ hơn.
 * Vẽ ở độ phân giải thấp rồi CSS phóng to (như các hiệu ứng khác), ≤ 30 khung/giây nhờ bộ chạy của fx-gen. «Tôn trọng vùng của Map»: viền bám khung Output (đúng W×H đang đặt); Map LED cắt/xoay cả khung nên viền đi theo vùng đó.
 * Chọn màu khác màu mặc định của mẫu thì thay bảng màu bằng 3 sắc quanh màu chọn. Không nghe âm thanh, không bám BPM. Không đụng nhạc, Bàn LED, SMIX.
 */
(function (root) {
  const MODES = ['chase', 'comet', 'split', 'breathe', 'corner', 'solid', 'flow', 'dash', 'twinkle', 'wave'];
  const CELLS = 480, RATE_MAX = 2, TAU = Math.PI * 2;
  const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
  const num = (v, d) => { const n = typeof v === 'string' && v.trim() !== '' ? Number(v) : v; return typeof n === 'number' && Number.isFinite(n) ? n : d; };
  const r3 = v => Math.round(v * 1000) / 1000;
  const HEX = /^#[0-9a-fA-F]{6}$/;
  const frac = v => v - Math.floor(v);

  function normSpec(raw) {
    const s = raw && typeof raw === 'object' ? raw : {};
    let pal = Array.isArray(s.palette) ? s.palette.filter(c => typeof c === 'string' && HEX.test(c.trim())).map(c => c.trim().toLowerCase()).slice(0, 6) : [];
    if (!pal.length) pal = ['#ffd27a'];
    return {
      mode: MODES.includes(s.mode) ? s.mode : 'chase',
      thick: r3(clamp(num(s.thick, 0.03), 0.012, 0.08)),
      count: Math.round(clamp(num(s.count, 4), 1, 48)),
      len: r3(clamp(num(s.len, 0.4), 0.05, 1)),
      speed: r3(clamp(num(s.speed, 0.25), 0, 1.2)),
      dir: s.dir === 'ccw' ? 'ccw' : 'cw',
      glow: r3(clamp(num(s.glow, 0.5), 0, 1)),
      rate: r3(clamp(num(s.rate, 0.5), 0.1, RATE_MAX)),
      depth: r3(clamp(num(s.depth, 0.7), 0, 1)),
      opacity: r3(clamp(num(s.opacity, 1), 0.2, 1)),
      blend: s.blend === 'normal' ? 'normal' : 'add',
      palette: pal
    };
  }
  const toRgb = h => { const n = parseInt(h.slice(1), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; };
  function hslHex(h, s, l) { const k = n => (n + h / 30) % 12, a = s * Math.min(l, 1 - l), f = n => l - a * Math.max(-1, Math.min(k(n) - 3, Math.min(9 - k(n), 1))); return '#' + [f(0), f(8), f(4)].map(v => Math.round(v * 255).toString(16).padStart(2, '0')).join(''); }
  /** 3 sắc quanh màu chọn (khi người dùng đổi màu). */
  function tintPalette(hex) {
    const [r, g, b] = toRgb(hex).map(v => v / 255), mx = Math.max(r, g, b), mn = Math.min(r, g, b), l = (mx + mn) / 2, d = mx - mn;
    let h = 0, s = 0;
    if (d > 0) { s = d / (1 - Math.abs(2 * l - 1)); h = mx === r ? ((g - b) / d) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4; h = (h * 60 + 360) % 360; }
    return [[0, 0], [-14, 0.08], [14, -0.06]].map(([dh, dl]) => hslHex((h + dh + 360) % 360, s, clamp(l + dl, 0.08, 0.95)));
  }
  const hashCell = i => { let x = (i + 1) * 2654435761 >>> 0; x ^= x >>> 15; x = Math.imul(x, 2246822519) >>> 0; x ^= x >>> 13; return (x >>> 0) / 4294967296; };

  /**
   * Độ sáng + chỉ số màu của một ô theo kiểu mẫu. u = vị trí trên chu vi 0..1 (bắt đầu ở góc trên-trái, đi theo chiều kim đồng hồ),
   * t = đồng hồ CHUYỂN ĐỘNG (giây, đã nhân thanh Tốc độ), tr = đồng hồ NHỊP (thở/loé/nhấp nháy; chạy chậm lại khi thanh Tốc độ làm nhịp vượt RATE_MAX nên không bao giờ chớp > 2 lần/giây). tr bỏ trống = t.
   * Trả { a: 0..1, c: số thực chỉ số màu (nội suy giữa các màu) }.  (Hàm thuần — test đo tần số chớp trực tiếp từ đây.)
   */
  function cellValue(spec, u, t, W, H, tr) {
    if (tr == null) tr = t;
    const sg = spec.dir === 'ccw' ? -1 : 1, mv = sg * t * spec.speed, n = spec.count;
    switch (spec.mode) {
      case 'chase': case 'dash': {
        const ph = frac((u - mv) * n), on = spec.mode === 'dash' ? (ph < spec.len ? 1 : 0) : (ph < spec.len ? (ph < 0.12 * spec.len ? ph / (0.12 * spec.len) : ph > 0.88 * spec.len ? (spec.len - ph) / (0.12 * spec.len) : 1) : 0);
        return { a: on, c: Math.floor((u - mv) * n) };
      }
      case 'comet': {
        const ph = frac((mv - u) * n), a = ph < spec.len ? Math.pow(1 - ph / spec.len, 1.6) : 0;   // đầu ở ph = 0, đuôi kéo về phía sau
        return { a, c: Math.floor((mv - u) * n) };
      }
      case 'split': {
        const w = Math.abs(u - 0.5) * 2, ph = frac((w - spec.speed * t) * n), a = ph < spec.len ? Math.pow(1 - ph / spec.len, 1.4) : 0;
        return { a, c: Math.floor((w - spec.speed * t) * n) };
      }
      case 'breathe': {
        const k = 0.5 + 0.5 * Math.sin(TAU * spec.rate * tr);
        return { a: 1 - spec.depth + spec.depth * k, c: (u + 0.03 * t) * Math.max(1, spec.palette.length) };
      }
      case 'corner': {
        const P = 2 * (W + H), cs = [0, W / P, (W + H) / P, (2 * W + H) / P];
        let a = 0;
        for (let j = 0; j < 4; j++) {
          let d = Math.abs(u - cs[j]); d = Math.min(d, 1 - d);
          const sz = spec.len * 0.06, flare = Math.exp(-d / Math.max(0.005, sz)), k = 0.5 + 0.5 * Math.sin(TAU * spec.rate * tr + j * 1.57);
          a = Math.max(a, flare * (1 - spec.depth + spec.depth * k));
        }
        return { a, c: Math.floor(u * 4 + 0.5) };
      }
      case 'solid': return { a: 1 - 0.18 * spec.depth * (0.5 + 0.5 * Math.sin(TAU * (u * 2 - sg * t * spec.speed * 2))), c: (u - mv) * Math.max(1, spec.palette.length) };
      case 'flow': return { a: 1, c: (u * Math.max(1, n) - sg * t * spec.speed * Math.max(1, n)) };
      case 'twinkle': {
        const idx = Math.floor(u * n), cu = (idx + 0.5) / n, within = frac(u * n);
        if (within > spec.len) return { a: 0, c: idx };
        const ph = hashCell(idx) * TAU, k = 0.5 + 0.5 * Math.sin(TAU * spec.rate * tr * (0.6 + hashCell(idx + 99) * 0.8) + ph);
        void cu; return { a: (1 - spec.depth) * 0.6 + spec.depth * k * k, c: idx };
      }
      case 'wave': {
        const k = 0.5 + 0.5 * Math.sin(TAU * (u * n - mv * n));
        return { a: 1 - spec.depth + spec.depth * Math.pow(k, 1.5), c: (u - mv) * Math.max(1, spec.palette.length) };
      }
      default: return { a: 0, c: 0 };
    }
  }
  /** Màu (r,g,b) nội suy ở chỉ số thực c trên bảng màu tuần hoàn; 'chase'/'dash'/'twinkle'/'corner' dùng chỉ số nguyên nên không trộn. */
  function colorAt(rgb, c, smooth) {
    const n = rgb.length; if (n === 1) return rgb[0];
    if (!smooth) return rgb[((Math.floor(c) % n) + n) % n];
    const f = ((c % n) + n) % n, i = Math.floor(f), k = f - i, a = rgb[i], b = rgb[(i + 1) % n];
    return [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k];
  }
  const SMOOTH = { breathe: true, solid: true, flow: true, wave: true, comet: false, split: false, chase: false, dash: false, twinkle: false, corner: false };

  function make(rawSpec, defColor) {
    const spec = normSpec(rawSpec), base = HEX.test(String(defColor || '')) ? String(defColor).toLowerCase() : spec.palette[0];
    return function (canvas, opts) {
      const ctx = canvas.getContext('2d');
      let W = canvas.width, H = canvas.height, o = opts && typeof opts === 'object' ? opts : {}, rgb = spec.palette.map(toRgb), clock = 0, rclock = 0;
      const pick = () => { const c = typeof o.color === 'string' && HEX.test(o.color) ? o.color.toLowerCase() : base; rgb = (c === base ? spec.palette : tintPalette(c)).map(toRgb); };
      pick();
      const sp = () => clamp(num(o.speed, 1), 0.2, 3);
      let last = 0;
      function frame(t, dt) {
        const d = num(dt, 0) > 0 ? dt : 0; clock += d * sp(); rclock += d * Math.min(sp(), RATE_MAX / spec.rate); last = clock;   // nhịp: tốc độ ×1..3 chỉ làm nhanh viền chạy; nhịp thở/loé luôn ≤ RATE_MAX (2 lần/giây) hoặc tần số của mẫu (nếu thấp hơn, tăng tốc tới trần)
        ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = 1;
        ctx.clearRect(0, 0, W, H);
        ctx.globalCompositeOperation = spec.blend === 'add' ? 'lighter' : 'source-over';
        const th = Math.max(2, Math.round(Math.min(W, H) * spec.thick)), P = 2 * (W + H), smooth = SMOOTH[spec.mode];
        const passes = spec.glow > 0 ? [[2.6, 0.2 * spec.glow], [1, 1]] : [[1, 1]];
        for (const [wm, am] of passes) {
          const tw = Math.round(th * wm);
          for (let i = 0; i < CELLS; i++) {
            const u = (i + 0.5) / CELLS, v = cellValue(spec, u, clock, W, H, rclock);
            const a = clamp(v.a, 0, 1) * spec.opacity * am; if (a < 0.02) continue;
            const col = colorAt(rgb, v.c, smooth), s0 = i * P / CELLS, s1 = (i + 1) * P / CELLS, sm = (s0 + s1) / 2;
            ctx.fillStyle = 'rgba(' + (col[0] | 0) + ',' + (col[1] | 0) + ',' + (col[2] | 0) + ',' + a.toFixed(3) + ')';
            // ô liền nhau, KHÔNG chồng mép (chồng mép cộng sáng 2 lần thành vạch); ô nằm ở cạnh nào do điểm giữa quyết định
            if (sm < W) { const x = Math.round(s0); ctx.fillRect(x, 0, Math.round(s1) - x, tw); }                                              // cạnh trên: trái → phải
            else if (sm < W + H) { const y = Math.round(s0 - W); ctx.fillRect(W - tw, y, tw, Math.round(s1 - W) - y); }                    // cạnh phải: trên → dưới
            else if (sm < 2 * W + H) { const x = Math.round(W - (s1 - W - H)); ctx.fillRect(x, H - tw, Math.round(W - (s0 - W - H)) - x, tw); }   // cạnh dưới: phải → trái
            else { const y = Math.round(H - (s1 - 2 * W - H)); ctx.fillRect(0, y, tw, Math.round(H - (s0 - 2 * W - H)) - y); }                  // cạnh trái: dưới → trên
          }
        }
        ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = 1;
      }
      return {
        frame, resize(w, h) { W = w; H = h; },
        setOpts(n) { o = n && typeof n === 'object' ? n : {}; pick(); },
        setDensity() { /* viền không có mật độ */ },
        spec: () => spec, clock: () => last, rateClock: () => rclock
      };
    };
  }
  /** Đăng ký một mẫu viền vào ytpFx: phủ được lên Program, nằm ở tab «LED viền», không vào hộp nền động của clip (lot:true). Canvas 480×270 (viền chỉ cần độ phân giải thấp). */
  function define(fx, d) {
    if (!fx || typeof fx.register !== 'function' || !d) throw new Error('fx-border: thiếu ytpFx hoặc định nghĩa');
    const spec = normSpec(d.spec), color = d.color || spec.palette[0];
    fx.register({ id: d.id, name: d.name, group: d.group || 'Của tôi', overlay: true, lot: true, tab: 'LED viền', color, w: d.w || 480, h: d.h || 270, make: make(spec, color) });
  }
  const api = { MODES: MODES.slice(), CELLS, RATE_MAX, normSpec, make, define, cellValue, tintPalette };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.ytpBorder = api;
})(typeof window !== 'undefined' ? window : globalThis);
