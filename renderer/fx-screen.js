'use strict';
/**
 * U11.10 — Động cơ «Hiệu ứng màn»: hiệu ứng TOÀN KHUNG vẽ trong suốt lên trên Program (loé sáng, tối viền thở, glitch, quét dòng, chuyển sắc, sóng xung, tia xoay, đèn quét, lệch màu, tia tụ).
 * Mẫu = bảng thông số (JSON). LỚP PHỦ: không dịch/phóng/rung chính hình Program bên dưới, chỉ vẽ ánh sáng và màu lên trên (rung/zoom nhịp được diễn bằng tia tụ, sóng xung, glitch).
 *
 * AN TOÀN VỚI NGƯỜI NHẠY SÁNG (cứng trong động cơ, mẫu không vượt được):
 *   - peak (độ sáng THÊM tối đa của lớp phủ) ≤ PEAK_MAX = 0,35;  mọi nét vẽ có alpha ≤ peak (nhân độ phủ).
 *   - rate (số xung loé/giây) ≤ RATE_MAX = 2,5 (< 3 lần/giây); kéo thanh Tốc độ ×3 chỉ làm hình chuyển động nhanh hơn, nhịp xung bị kẹp lại ≤ 2,5/giây.
 *   - Kiểu có nhiều vòng sóng/tia: rate × count ≤ 3.   Không có nhiễu ngẫu nhiên đổi từng khung (glitch giữ nguyên hình trong một xung).
 *   - energy(spec, t, tr) = độ sáng thêm TRUNG BÌNH cả khung (peak × biên độ × độ phủ của kiểu) — test đo số lần lên-xuống của nó ≤ 3 lần/giây ở mọi mức Tốc độ.
 *
 *   ytpScreen.MODES / PEAK_MAX / RATE_MAX / normSpec(raw) / energy(spec, t, tr) / make(spec, defColor) / define(fx, {id,name,group,color,spec})
 *   Đăng ký: overlay:true, lot:true, tab:'Hiệu ứng màn' (lớp phủ riêng `fxsc`, chạy cùng LED Effect và LED viền).
 */
(function (root) {
  const MODES = ['flash', 'vignette', 'glitch', 'scan', 'wash', 'rings', 'rays', 'sweep', 'chroma', 'zoomlines'];
  const PEAK_MAX = 0.35, RATE_MAX = 2.5, TAU = Math.PI * 2;
  // độ phủ trung bình của mỗi kiểu (phần khung có ánh sáng thêm) — dùng cho energy()
  const COVER = { flash: 1, vignette: 0.45, glitch: 0.2, scan: 0.1, wash: 1, rings: 0.12, rays: 0.3, sweep: 0.18, chroma: 0.08, zoomlines: 0.2 };
  const PULSE = { flash: 1, glitch: 1, rings: 0, zoomlines: 1 };   // kiểu có xung (envelope nhọn rồi tắt dần)
  const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
  const num = (v, d) => { const n = typeof v === 'string' && v.trim() !== '' ? Number(v) : v; return typeof n === 'number' && Number.isFinite(n) ? n : d; };
  const r3 = v => Math.round(v * 1000) / 1000;
  const HEX = /^#[0-9a-fA-F]{6}$/;
  const frac = v => v - Math.floor(v);
  const toRgb = h => { const n = parseInt(h.slice(1), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; };
  const hash = i => { let x = (Math.floor(i) + 7) * 2654435761 >>> 0; x ^= x >>> 15; x = Math.imul(x, 2246822519) >>> 0; x ^= x >>> 13; return (x >>> 0) / 4294967296; };

  function normSpec(raw) {
    const s = raw && typeof raw === 'object' ? raw : {};
    let pal = Array.isArray(s.palette) ? s.palette.filter(c => typeof c === 'string' && HEX.test(c.trim())).map(c => c.trim().toLowerCase()).slice(0, 6) : [];
    if (!pal.length) pal = ['#ffffff'];
    const mode = MODES.includes(s.mode) ? s.mode : 'flash', count = Math.round(clamp(num(s.count, 3), 1, 12));
    let rate = clamp(num(s.rate, 0.5), 0.1, RATE_MAX);
    if (mode === 'rings') rate = Math.min(rate, 3 / count);   // số vòng sóng đi qua một điểm mỗi giây = rate × count ≤ 3
    return {
      mode, peak: r3(clamp(num(s.peak, 0.25), 0.05, PEAK_MAX)), rate: r3(Math.max(0.1, rate)), decay: r3(clamp(num(s.decay, 6), 2, 14)),
      count, speed: r3(clamp(num(s.speed, 0.3), 0, 1.2)), dir: s.dir === 'ccw' ? 'ccw' : 'cw', depth: r3(clamp(num(s.depth, 0.8), 0, 1)),
      thick: r3(clamp(num(s.thick, 0.04), 0.01, 0.2)), palette: pal
    };
  }
  /** Biên độ 0..1 của một kiểu tại đồng hồ nhịp tr (xung nhọn tắt dần cho flash/glitch/zoomlines, thở cho vignette, hằng cho các kiểu chỉ chuyển động). */
  function amp(spec, tr) {
    if (PULSE[spec.mode]) { const p = frac(tr * spec.rate), at = 0.04; return p < at ? p / at : Math.exp(-(p - at) * spec.decay); }
    if (spec.mode === 'vignette') return 1 - spec.depth + spec.depth * (0.5 + 0.5 * Math.sin(TAU * spec.rate * tr));
    return 1;
  }
  const energy = (spec, t, tr) => spec.peak * amp(spec, tr == null ? t : tr) * COVER[spec.mode];

  function make(rawSpec, defColor) {
    const spec = normSpec(rawSpec), base = HEX.test(String(defColor || '')) ? String(defColor).toLowerCase() : spec.palette[0];
    return function (canvas, opts) {
      const ctx = canvas.getContext('2d');
      let W = canvas.width, H = canvas.height, o = opts && typeof opts === 'object' ? opts : {}, pal = spec.palette.map(toRgb), clock = 0, rclock = 0;
      const pick = () => { const c = typeof o.color === 'string' && HEX.test(o.color) ? o.color.toLowerCase() : base; pal = (c === base ? spec.palette : [c]).map(toRgb); };
      pick();
      const sp = () => clamp(num(o.speed, 1), 0.2, 3), sg = spec.dir === 'ccw' ? -1 : 1;
      const col = (i, a) => { const c = pal[((Math.floor(i) % pal.length) + pal.length) % pal.length]; return 'rgba(' + c[0] + ',' + c[1] + ',' + c[2] + ',' + clamp(a, 0, spec.peak).toFixed(3) + ')'; };
      const colMix = (x, a) => { const n = pal.length, f = ((x % n) + n) % n, i = Math.floor(f), k = f - i, p = pal[i], q = pal[(i + 1) % n]; return 'rgba(' + Math.round(p[0] + (q[0] - p[0]) * k) + ',' + Math.round(p[1] + (q[1] - p[1]) * k) + ',' + Math.round(p[2] + (q[2] - p[2]) * k) + ',' + clamp(a, 0, spec.peak).toFixed(3) + ')'; };
      function frame(t, dt) {
        const d = num(dt, 0) > 0 ? dt : 0; clock += d * sp(); rclock += d * Math.min(sp(), RATE_MAX / spec.rate);
        ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = 1; ctx.clearRect(0, 0, W, H);
        ctx.globalCompositeOperation = 'lighter';
        const A = amp(spec, rclock), pk = spec.peak, idx = Math.floor(rclock * spec.rate), R = Math.hypot(W, H) / 2, cx = W / 2, cy = H / 2;
        switch (spec.mode) {
          case 'flash': ctx.fillStyle = col(idx, pk * A); ctx.fillRect(0, 0, W, H); break;
          case 'vignette': {
            const g = ctx.createRadialGradient(cx, cy, R * 0.35, cx, cy, R); g.addColorStop(0, col(idx, 0)); g.addColorStop(0.5, col(idx, 0)); g.addColorStop(1, col(idx, pk * A));
            ctx.fillStyle = g; ctx.fillRect(0, 0, W, H); break;
          }
          case 'glitch': {   // các dải ngang lệch trái/phải, cố định trong một xung (không nhiễu từng khung)
            for (let k = 0; k < spec.count; k++) {
              const h1 = hash(idx * 31 + k), h2 = hash(idx * 17 + k + 5), h3 = hash(idx * 13 + k + 11);
              const slot = H / spec.count, bh = Math.max(2, Math.min(Math.floor(slot * 0.8), Math.floor((0.015 + h2 * spec.thick) * H))), y = Math.floor(k * slot + h1 * (slot - bh)),   // mỗi dải một ô dọc riêng: không chồng nhau (cộng sáng ≤ peak)
                 bw = Math.floor((0.3 + h3 * 0.6) * W), x = Math.floor(hash(idx * 7 + k) * (W - bw)), sh = Math.floor((h2 - 0.5) * 0.06 * W);
              ctx.fillStyle = col(k, pk * A * 0.5); ctx.fillRect(x, y, bw, bh);   // hai nét chồng nhau cộng lại ≤ peak
              ctx.fillStyle = col(k + 1, pk * A * 0.5); ctx.fillRect(x + sh, y + 1, bw, bh);
            } break;
          }
          case 'scan': {
            const y = frac(sg * clock * spec.speed) * H, bh = Math.max(3, Math.round(H * spec.thick));
            const g = ctx.createLinearGradient(0, y - bh, 0, y + bh); g.addColorStop(0, col(0, 0)); g.addColorStop(0.5, col(0, pk * 0.8)); g.addColorStop(1, col(0, 0));
            ctx.fillStyle = g; ctx.fillRect(0, y - bh, W, bh * 2);
            ctx.fillStyle = col(0, pk * 0.2); for (let yy = 0; yy < H; yy += 4) ctx.fillRect(0, yy, W, 1); break;
          }
          case 'wash': ctx.fillStyle = colMix(sg * clock * spec.speed * pal.length, pk * (0.55 + 0.45 * spec.depth)); ctx.fillRect(0, 0, W, H); break;
          case 'rings': {
            ctx.lineWidth = Math.max(2, Math.round(H * spec.thick * 0.5));
            for (let k = 0; k < spec.count; k++) { const p = frac(rclock * spec.rate + k / spec.count), r = p * R; ctx.strokeStyle = col(k, pk * Math.pow(1 - p, 1.5)); ctx.beginPath(); ctx.arc(cx, cy, Math.max(1, r), 0, TAU); ctx.stroke(); }
            break;
          }
          case 'rays': {
            const half = Math.PI / (spec.count * 3.2);
            for (let k = 0; k < spec.count; k++) {
              const a = sg * clock * spec.speed * TAU + (k * TAU) / spec.count;
              ctx.fillStyle = col(k, pk * 0.8); ctx.beginPath(); ctx.moveTo(cx, cy); ctx.lineTo(cx + Math.cos(a - half) * R * 1.2, cy + Math.sin(a - half) * R * 1.2); ctx.lineTo(cx + Math.cos(a + half) * R * 1.2, cy + Math.sin(a + half) * R * 1.2); ctx.closePath(); ctx.fill();
            } break;
          }
          case 'sweep': {
            const si = Math.floor(clock * spec.speed), bw = W * (0.15 + spec.thick), p = frac(sg * clock * spec.speed), x = -bw + p * (W + 2 * bw), sk = H * 0.3;
            const g = ctx.createLinearGradient(x - bw, 0, x + bw, 0); g.addColorStop(0, col(si, 0)); g.addColorStop(0.5, col(si, pk)); g.addColorStop(1, col(si, 0));
            ctx.fillStyle = g; ctx.beginPath(); ctx.moveTo(x - bw + sk, 0); ctx.lineTo(x + bw + sk, 0); ctx.lineTo(x + bw - sk, H); ctx.lineTo(x - bw - sk, H); ctx.closePath(); ctx.fill(); break;
          }
          case 'chroma': {
            const off = Math.sin(clock * spec.speed * TAU) * W * 0.03, bw = Math.max(3, Math.round(W * spec.thick * 0.5));
            for (let k = 0; k < spec.count; k++) { const gx = (k + 0.5) / spec.count * W; ctx.fillStyle = col(0, pk * 0.5); ctx.fillRect(gx - bw + off, 0, bw, H); ctx.fillStyle = col(1, pk * 0.5); ctx.fillRect(gx - off, 0, bw, H); }
            break;
          }
          case 'zoomlines': {
            const n = spec.count * 8, p = frac(rclock * spec.rate), r0 = R * (0.3 + 0.3 * (1 - A)), r1 = R * 1.1;
            ctx.lineWidth = Math.max(1, Math.round(H * 0.006)); void p;
            for (let k = 0; k < n; k++) { const a = ((k + 0.3 * hash(k + 3)) / n) * TAU, r =   // góc đều + lệch nhỏ: tia không chồng nhau (cộng sáng ≤ peak)
               r0 + hash(k + 50) * R * 0.25; ctx.strokeStyle = col(k, pk * A); ctx.beginPath(); ctx.moveTo(cx + Math.cos(a) * r, cy + Math.sin(a) * r); ctx.lineTo(cx + Math.cos(a) * r1, cy + Math.sin(a) * r1); ctx.stroke(); }
            break;
          }
        }
        ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = 1;
      }
      return { frame, resize(w, h) { W = w; H = h; }, setOpts(n) { o = n && typeof n === 'object' ? n : {}; pick(); }, setDensity() {}, spec: () => spec, rateClock: () => rclock };
    };
  }
  function define(fx, d) {
    if (!fx || typeof fx.register !== 'function' || !d) throw new Error('fx-screen: thiếu ytpFx hoặc định nghĩa');
    const spec = normSpec(d.spec), color = d.color || spec.palette[0];
    fx.register({ id: d.id, name: d.name, group: d.group || 'Của tôi', overlay: true, lot: true, tab: 'Hiệu ứng màn', color, w: d.w || 480, h: d.h || 270, make: make(spec, color) });
  }
  const api = { MODES: MODES.slice(), PEAK_MAX, RATE_MAX, COVER, normSpec, amp, energy, make, define };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.ytpScreen = api;
})(typeof window !== 'undefined' ? window : globalThis);
