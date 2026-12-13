'use strict';
/**
 * U11.2 — Động cơ hạt theo dữ liệu cho LED FX. Một hiệu ứng = một bảng thông số (JSON), không cần viết mã vẽ riêng.
 *
 *   spec = {
 *     sprite:  'petal'|'heart'|'star'|'snow'|'bokeh'|'glitter'|'balloon'|'lantern'|'ring'|'note'|'bubble'|'sparkle' (+ các sprite của lô Cưới/Lễ Tết, + U11.6: 'beam'|'laser'|'disco'|'spot'|'bar'|'ripple'|'ray', + U11.7a: 'glow'|'streak'|'flare', + U11.7b: 'raindrop'|'leaf'|'meteor'|'mist'|'bolt'|'galaxy', + U11.8a: 'smile'|'streamer', + U11.8b: 'digit'|'radar'|'grid'|'pixel'|'hex'|'sun'),
 *     count:   10..300 (số hạt ở mật độ 1; nhân với mật độ, trần TOÀN CỤC 300 hạt),
 *     size:    [min, max] theo bề ngang khung (0,005..0,25),
 *     speed:   [min, max] theo chiều cao khung mỗi giây (0..1,5),
 *     dir:     'down'|'up'|'left'|'right'|'none'   (hướng trôi; 'none' = lơ lửng tại chỗ, chỉ lắc/nhấp nháy),
 *     gravity: -1..1 (gia tốc thêm theo hướng trôi, khung/giây²; âm = chậm dần, kẹp không cho chạy ngược),
 *     wobble:  0..0,1 (biên độ lắc ngang/dọc),   spin: 0..8 (rad/giây tối đa),   tumble: bool (lật mặt như cánh hoa),
 *     twinkle: 0..1 (nhấp nháy độ mờ),   fade: bool (mờ dần ở hai mép đi vào/đi ra),   opacity: [min, max] 0..1,
 *     glow:    0..1 (quầng sáng vẽ SẴN vào sprite — không dùng shadowBlur mỗi khung cho nhẹ máy),
 *     blend:   'normal'|'add'|'screen',
 *     palette: ['#rrggbb', …] (tối đa 6; rỗng = lấy theo màu chọn, lệch sắc độ nhẹ),
 *     bg:      'dark'|'none'  (khi làm CLIP nền; lớp phủ luôn trong suốt)
 *   U11.6 (lô «Sân khấu») thêm 7 trường, tất cả TUỲ CHỌN (thiếu = như cũ):
 *     stretch: 0,2..12 (kéo dài sprite theo chiều dọc: tia, laser, thanh equalizer),   zoom: 1..6 (nhân kích thước đều hai chiều: tia tâm phủ cả khung),
 *     pulse:   0..1 (co giãn theo NHỊP RIÊNG của mẫu — 0 = không; không bám BPM SMIX, không nghe âm thanh),   rate: 0,2..6 (tần số nhịp riêng / lắc, lần mỗi giây tương đối; nhân với thanh Tốc độ),
 *     axis:    'both'|'y' (pulse co giãn cả hai chiều hay chỉ chiều cao — thanh equalizer),   swing: 0..1,5 (rad; quét qua lại quanh trục sprite — moving head, tia quét),
 *     row:     'none'|'top'|'bottom'|'middle'|'center' (xếp hạt thành hàng ở mép trên / mép dưới / giữa khung hoặc dồn về tâm; bottom thì sprite neo ở đáy)
 *   U11.7a (lô «Ánh sáng») thêm 1 trường TUỲ CHỌN (thiếu/null = như cũ):
 *     angle:   -3,2..3,2 rad (góc cố định của sprite thay cho góc ngẫu nhiên; vệt sáng lướt ngang dùng 1,57 để xoay sprite dọc thành nằm ngang). null = góc ngẫu nhiên như trước
 *   U11.7b (lô «Thiên nhiên») thêm 1 trường TUỲ CHỌN (thiếu = 0 = như cũ):
 *     drift:   -1,5..1,5 (độ xiên khi dir = 'down'|'up': mỗi đơn vị đi dọc thì đi ngang thêm chừng ấy — mưa xéo, sao băng chéo; hạt ra mép bên thì sinh lại ở mép đối diện). Sprite dọc muốn nằm theo hướng rơi thì đặt angle = -atan(drift)
 *   }
 *
 *   ytpParticles.SPRITES                -> danh sách tên sprite
 *   ytpParticles.normSpec(raw)          -> spec đã ép khoảng (giá trị lạ -> an toàn, R4)
 *   ytpParticles.make(spec)             -> make(canvas, opts, env) đúng khuôn của fx-gen (frame/resize/setOpts/setDensity/particles)
 *                                          env.overlay = lớp phủ trong suốt; env.density 0,25..2; env.tint = true thì bỏ bảng màu của mẫu, tô theo opts.color
 *   ytpParticles.define(fx, { id, name, group, color, spec, w?, h?, lot? })   -> đăng ký vào ytpFx (overlay:true) — dùng ở các lô mẫu U11.4+ (lot:true = chỉ ở bảng LED FX, chưa vào hộp chọn nền động của clip)
 *
 * Khung chạy: dùng lại bộ chạy của fx-gen (≤ 30 khung/giây, cửa sổ ẩn thì không vẽ, lỗi 3 khung liên tiếp thì tự dừng). Hạt ra khỏi khung thì sinh lại ở mép vào.
 * Sprite vẽ một lần vào canvas 64×64 cho từng màu, mỗi khung chỉ drawImage. Không đụng nhạc, Bàn LED, SMIX.
 */
(function (root) {
  const MAX_PARTICLES = 300, SP = 64;
  const SPRITES = ['petal', 'heart', 'star', 'snow', 'bokeh', 'glitter', 'balloon', 'lantern', 'ring', 'note', 'bubble', 'sparkle', 'bell', 'butterfly', 'lotus', 'flower', 'confetti', 'blossom', 'envelope', 'gift', 'moon', 'coin', 'halo', 'firecracker', 'beam', 'laser', 'disco', 'spot', 'bar', 'ripple', 'ray', 'glow', 'streak', 'flare', 'raindrop', 'leaf', 'meteor', 'mist', 'bolt', 'galaxy', 'smile', 'streamer', 'digit', 'radar', 'grid', 'pixel', 'hex', 'sun'];
  const DIRS = ['down', 'up', 'left', 'right', 'none'], ROWS = ['none', 'top', 'bottom', 'middle', 'center'], BLENDS = { normal: 'source-over', add: 'lighter', screen: 'screen' };
  const num = (v, d) => { const n = typeof v === 'string' && v.trim() !== '' ? Number(v) : v; return typeof n === 'number' && Number.isFinite(n) ? n : d; };
  const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
  const hexOk = c => typeof c === 'string' && /^#[0-9a-fA-F]{6}$/.test(c.trim());
  function range(v, d, lo, hi) {
    const a = Array.isArray(v) ? v : [v, v];
    let x = clamp(num(a[0], d[0]), lo, hi), y = clamp(num(a[1], d[1]), lo, hi);
    if (x > y) { const t = x; x = y; y = t; }
    return [Math.round(x * 10000) / 10000, Math.round(y * 10000) / 10000];
  }
  function normSpec(raw) {
    const s = raw && typeof raw === 'object' ? raw : {};
    return {
      sprite: SPRITES.includes(s.sprite) ? s.sprite : 'sparkle',
      count: Math.round(clamp(num(s.count, 80), 10, MAX_PARTICLES)),
      size: range(s.size, [0.015, 0.035], 0.005, 0.25),
      speed: range(s.speed, [0.05, 0.12], 0, 1.5),
      dir: DIRS.includes(s.dir) ? s.dir : 'down',
      gravity: clamp(num(s.gravity, 0), -1, 1),
      wobble: clamp(num(s.wobble, 0.02), 0, 0.1),
      spin: clamp(num(s.spin, 1), 0, 8),
      tumble: s.tumble === true,
      twinkle: clamp(num(s.twinkle, 0), 0, 1),
      fade: s.fade === true,
      opacity: range(s.opacity, [0.85, 1], 0, 1),
      glow: clamp(num(s.glow, 0), 0, 1),
      blend: BLENDS[s.blend] ? s.blend : 'normal',
      palette: (Array.isArray(s.palette) ? s.palette : []).filter(hexOk).slice(0, 6).map(c => c.trim().toLowerCase()),
      bg: s.bg === 'none' ? 'none' : 'dark',
      stretch: Math.round(clamp(num(s.stretch, 1), 0.2, 12) * 100) / 100,
      zoom: Math.round(clamp(num(s.zoom, 1), 1, 6) * 100) / 100,
      pulse: clamp(num(s.pulse, 0), 0, 1),
      rate: Math.round(clamp(num(s.rate, 1.5), 0.2, 6) * 100) / 100,
      axis: s.axis === 'y' ? 'y' : 'both',
      swing: clamp(num(s.swing, 0), 0, 1.5),
      row: ROWS.includes(s.row) ? s.row : 'none',
      angle: Number.isFinite(num(s.angle, NaN)) ? Math.round(clamp(num(s.angle, 0), -3.2, 3.2) * 100) / 100 : null,
      drift: Math.round(clamp(num(s.drift, 0), -1.5, 1.5) * 100) / 100
    };
  }

  // ---------------------------------------------------------------- sprite (vẽ một lần)
  function rgb(hex) { const n = parseInt(hex.slice(1), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; }
  function shade(hex, k) { const [r, g, b] = rgb(hex), f = v => Math.round(clamp(k >= 0 ? v + (255 - v) * k : v * (1 + k), 0, 255)); return 'rgb(' + f(r) + ',' + f(g) + ',' + f(b) + ')'; }
  function rgba(hex, a) { const [r, g, b] = rgb(hex); return 'rgba(' + r + ',' + g + ',' + b + ',' + a + ')'; }
  /** Pha trắng k (0..1) rồi trả 'rgba(...)' với độ mờ a — dùng cho gradient sprite (shade() trả chuỗi rgb nên không đưa vào rgba()). */
  function lite(hex, k, a) { const [r, g, b] = rgb(hex), f = v => Math.round(v + (255 - v) * k); return 'rgba(' + f(r) + ',' + f(g) + ',' + f(b) + ',' + a + ')'; }
  function starPath(g, n, ro, ri) { g.beginPath(); for (let i = 0; i < n * 2; i++) { const r = i % 2 ? ri : ro, a = -Math.PI / 2 + i * Math.PI / n; g.lineTo(Math.cos(a) * r, Math.sin(a) * r); } g.closePath(); }
  function heartPath(g, s) { g.beginPath(); g.moveTo(0, s * 0.9); g.bezierCurveTo(-s * 1.3, s * 0.1, -s * 0.8, -s * 0.9, 0, -s * 0.35); g.bezierCurveTo(s * 0.8, -s * 0.9, s * 1.3, s * 0.1, 0, s * 0.9); g.closePath(); }
  const DRAW = {   // g đã translate về tâm (32,32); c = màu '#rrggbb'; mọi hình nằm trong bán kính ~24 để chừa chỗ quầng sáng
    petal(g, c) { const s = 22, gr = g.createLinearGradient(-s, -s, s, s); gr.addColorStop(0, shade(c, 0.35)); gr.addColorStop(1, shade(c, -0.45)); g.fillStyle = gr; g.beginPath(); g.moveTo(0, -s); g.bezierCurveTo(s * 0.95, -s * 0.5, s * 0.8, s * 0.6, 0, s); g.bezierCurveTo(-s * 0.8, s * 0.6, -s * 0.95, -s * 0.5, 0, -s); g.fill(); },
    heart(g, c) { const s = 20, gr = g.createRadialGradient(-s * 0.35, -s * 0.3, 2, 0, 0, s * 1.3); gr.addColorStop(0, shade(c, 0.5)); gr.addColorStop(1, shade(c, -0.2)); g.fillStyle = gr; heartPath(g, s); g.fill(); },
    star(g, c) { g.fillStyle = shade(c, 0.2); starPath(g, 5, 22, 9); g.fill(); g.fillStyle = shade(c, 0.7); starPath(g, 5, 9, 4); g.fill(); },
    snow(g, c) { g.strokeStyle = shade(c, 0.6); g.lineWidth = 3; g.lineCap = 'round'; for (let i = 0; i < 6; i++) { g.save(); g.rotate(i * Math.PI / 3); g.beginPath(); g.moveTo(0, 0); g.lineTo(0, -21); g.moveTo(0, -12); g.lineTo(-6, -17); g.moveTo(0, -12); g.lineTo(6, -17); g.stroke(); g.restore(); } },
    bokeh(g, c) { const gr = g.createRadialGradient(0, 0, 0, 0, 0, 24); gr.addColorStop(0, rgba(c, 0.55)); gr.addColorStop(0.7, rgba(c, 0.35)); gr.addColorStop(0.92, rgba(c, 0.6)); gr.addColorStop(1, rgba(c, 0)); g.fillStyle = gr; g.beginPath(); g.arc(0, 0, 24, 0, Math.PI * 2); g.fill(); },
    glitter(g, c) { g.fillStyle = shade(c, 0.3); g.beginPath(); g.moveTo(0, -14); g.lineTo(10, 0); g.lineTo(0, 14); g.lineTo(-10, 0); g.closePath(); g.fill(); g.fillStyle = 'rgba(255,255,255,0.75)'; g.beginPath(); g.moveTo(0, -14); g.lineTo(5, -2); g.lineTo(-2, -2); g.closePath(); g.fill(); },
    balloon(g, c) { const gr = g.createRadialGradient(-6, -10, 2, 0, -4, 20); gr.addColorStop(0, shade(c, 0.6)); gr.addColorStop(1, shade(c, -0.25)); g.fillStyle = gr; g.beginPath(); g.ellipse(0, -5, 15, 19, 0, 0, Math.PI * 2); g.fill(); g.beginPath(); g.moveTo(-3, 14); g.lineTo(3, 14); g.lineTo(0, 18); g.closePath(); g.fill(); g.strokeStyle = 'rgba(255,255,255,0.6)'; g.lineWidth = 1.2; g.beginPath(); g.moveTo(0, 18); g.quadraticCurveTo(4, 23, 0, 28); g.stroke(); },
    lantern(g, c) { const gr = g.createRadialGradient(0, 0, 2, 0, 0, 20); gr.addColorStop(0, shade(c, 0.7)); gr.addColorStop(1, shade(c, -0.3)); g.fillStyle = gr; g.beginPath(); g.ellipse(0, 0, 16, 18, 0, 0, Math.PI * 2); g.fill(); g.fillStyle = '#e8b04a'; g.fillRect(-8, -22, 16, 5); g.fillRect(-8, 17, 16, 5); g.strokeStyle = shade(c, -0.4); g.lineWidth = 1.5; for (const x of [-8, 0, 8]) { g.beginPath(); g.moveTo(x, -17); g.quadraticCurveTo(x * 1.9, 0, x, 17); g.stroke(); } },
    ring(g, c) { g.lineWidth = 5; g.strokeStyle = shade(c, 0.15); g.beginPath(); g.arc(0, 4, 14, 0, Math.PI * 2); g.stroke(); g.strokeStyle = 'rgba(255,255,255,0.55)'; g.lineWidth = 1.5; g.beginPath(); g.arc(0, 4, 14, -2.6, -1.4); g.stroke(); g.fillStyle = '#dff6ff'; g.beginPath(); g.moveTo(0, -18); g.lineTo(7, -11); g.lineTo(0, -6); g.lineTo(-7, -11); g.closePath(); g.fill(); },
    note(g, c) { g.fillStyle = shade(c, 0.25); g.beginPath(); g.ellipse(-6, 12, 8, 6, -0.4, 0, Math.PI * 2); g.fill(); g.fillRect(0, -20, 3.5, 33); g.beginPath(); g.moveTo(3.5, -20); g.quadraticCurveTo(18, -14, 14, 0); g.quadraticCurveTo(14, -10, 3.5, -11); g.closePath(); g.fill(); },
    bubble(g, c) { g.strokeStyle = rgba(c, 0.8); g.lineWidth = 2; g.beginPath(); g.arc(0, 0, 20, 0, Math.PI * 2); g.stroke(); const gr = g.createRadialGradient(0, 0, 10, 0, 0, 20); gr.addColorStop(0, rgba(c, 0.02)); gr.addColorStop(1, rgba(c, 0.25)); g.fillStyle = gr; g.fill(); g.fillStyle = 'rgba(255,255,255,0.8)'; g.beginPath(); g.ellipse(-8, -9, 5, 3, -0.7, 0, Math.PI * 2); g.fill(); },
    sparkle(g, c) { g.fillStyle = shade(c, 0.55); starPath(g, 4, 22, 3.5); g.fill(); g.fillStyle = '#ffffff'; g.beginPath(); g.arc(0, 0, 3, 0, Math.PI * 2); g.fill(); },
    // ---- U11.4 (lô «Cưới»): chuông, bướm, hoa sen, hoa năm cánh, mảnh giấy pháo
    bell(g, c) { const gr = g.createLinearGradient(-16, -16, 16, 16); gr.addColorStop(0, shade(c, 0.55)); gr.addColorStop(1, shade(c, -0.3)); g.fillStyle = gr; g.beginPath(); g.moveTo(-19, 12); g.bezierCurveTo(-14, 10, -12, 2, -12, -6); g.bezierCurveTo(-12, -17, 12, -17, 12, -6); g.bezierCurveTo(12, 2, 14, 10, 19, 12); g.closePath(); g.fill(); g.fillStyle = shade(c, -0.2); g.beginPath(); g.arc(0, -18, 3.5, 0, Math.PI * 2); g.fill(); g.fillStyle = shade(c, 0.25); g.beginPath(); g.arc(0, 16.5, 4.2, 0, Math.PI * 2); g.fill(); g.strokeStyle = 'rgba(255,255,255,0.5)'; g.lineWidth = 1.6; g.beginPath(); g.moveTo(-7, 7); g.quadraticCurveTo(-8, -3, -4, -9); g.stroke(); },
    butterfly(g, c) {
      for (const s of [-1, 1]) {
        g.save(); g.scale(s, 1);
        g.fillStyle = shade(c, 0.1); g.beginPath(); g.moveTo(1, -1); g.bezierCurveTo(8, -24, 25, -21, 23, -7); g.bezierCurveTo(22, -1, 11, 2, 1, 0); g.closePath(); g.fill();
        g.fillStyle = shade(c, -0.22); g.beginPath(); g.moveTo(1, 1); g.bezierCurveTo(11, 2, 23, 8, 17, 19); g.bezierCurveTo(11, 23, 4, 13, 1, 4); g.closePath(); g.fill();
        g.fillStyle = 'rgba(255,255,255,0.65)'; g.beginPath(); g.arc(14, -11, 3.4, 0, Math.PI * 2); g.fill(); g.beginPath(); g.arc(10, 11, 2.2, 0, Math.PI * 2); g.fill();
        g.restore();
      }
      g.fillStyle = shade(c, -0.6); g.beginPath(); g.ellipse(0, 0, 2.2, 11, 0, 0, Math.PI * 2); g.fill();
      g.strokeStyle = shade(c, -0.6); g.lineWidth = 1.3; g.beginPath(); g.moveTo(0, -10); g.quadraticCurveTo(-3, -17, -7, -19); g.moveTo(0, -10); g.quadraticCurveTo(3, -17, 7, -19); g.stroke();
    },
    lotus(g, c) {
      g.save(); g.translate(0, 4);
      const pet = (a, len, w) => { g.save(); g.rotate(a); const gr = g.createLinearGradient(0, 8, 0, -len); gr.addColorStop(0, shade(c, -0.1)); gr.addColorStop(1, shade(c, 0.7)); g.fillStyle = gr; g.beginPath(); g.moveTo(0, 8); g.bezierCurveTo(w, 0, w * 0.7, -len * 0.8, 0, -len); g.bezierCurveTo(-w * 0.7, -len * 0.8, -w, 0, 0, 8); g.fill(); g.restore(); };
      pet(-1.15, 17, 9); pet(1.15, 17, 9); pet(-0.58, 21, 10); pet(0.58, 21, 10); pet(0, 24, 10);
      g.fillStyle = '#ffd54f'; g.beginPath(); g.ellipse(0, 7, 6.5, 2.4, 0, 0, Math.PI * 2); g.fill(); g.restore();
    },
    flower(g, c) {
      for (let i = 0; i < 5; i++) { g.save(); g.rotate(i * Math.PI * 2 / 5); const gr = g.createRadialGradient(0, -12, 1, 0, -12, 11); gr.addColorStop(0, shade(c, 0.65)); gr.addColorStop(1, shade(c, -0.05)); g.fillStyle = gr; g.beginPath(); g.ellipse(0, -12, 8, 11, 0, 0, Math.PI * 2); g.fill(); g.restore(); }
      g.fillStyle = '#ffcf4a'; g.beginPath(); g.arc(0, 0, 5.5, 0, Math.PI * 2); g.fill(); g.fillStyle = '#c98a1a'; for (let i = 0; i < 5; i++) { g.beginPath(); g.arc(Math.cos(i * 1.2566) * 2.6, Math.sin(i * 1.2566) * 2.6, 0.9, 0, Math.PI * 2); g.fill(); }
    },
    // ---- U11.5 (lô «Lễ Tết»): hoa mai/đào, bao lì xì, hộp quà, trăng, đồng xu, vòng sáng, pháo
    blossom(g, c) {
      for (let i = 0; i < 5; i++) { g.save(); g.rotate(i * Math.PI * 2 / 5 - Math.PI / 2); const gr = g.createRadialGradient(0, -12, 1, 0, -12, 12); gr.addColorStop(0, shade(c, 0.55)); gr.addColorStop(1, shade(c, -0.08)); g.fillStyle = gr; g.beginPath(); g.arc(0, -12, 9.5, 0, Math.PI * 2); g.fill(); g.restore(); }
      g.fillStyle = shade(c, -0.45); g.beginPath(); g.arc(0, 0, 4.2, 0, Math.PI * 2); g.fill(); g.strokeStyle = '#ffe9a0'; g.lineWidth = 1.2; for (let i = 0; i < 6; i++) { const a = i * 1.047; g.beginPath(); g.moveTo(0, 0); g.lineTo(Math.cos(a) * 8, Math.sin(a) * 8); g.stroke(); g.fillStyle = '#ffe9a0'; g.beginPath(); g.arc(Math.cos(a) * 8, Math.sin(a) * 8, 1.3, 0, Math.PI * 2); g.fill(); }
    },
    envelope(g, c) { g.fillStyle = shade(c, -0.05); g.fillRect(-13, -19, 26, 38); g.fillStyle = shade(c, -0.3); g.beginPath(); g.moveTo(-13, -19); g.lineTo(13, -19); g.lineTo(0, -3); g.closePath(); g.fill(); g.strokeStyle = '#ffd54f'; g.lineWidth = 1.6; g.strokeRect(-11, -17, 22, 34); g.fillStyle = '#ffd54f'; g.beginPath(); g.arc(0, 7, 5.5, 0, Math.PI * 2); g.fill(); g.fillStyle = shade(c, -0.3); g.fillRect(-1.2, 3.5, 2.4, 7); g.fillRect(-3.5, 6, 7, 2.2); },
    gift(g, c) { g.fillStyle = shade(c, 0); g.fillRect(-15, -7, 30, 24); g.fillStyle = shade(c, -0.25); g.fillRect(-17, -13, 34, 8); g.fillStyle = '#ffe9a0'; g.fillRect(-3, -13, 6, 30); g.fillRect(-17, -10, 34, 3); g.strokeStyle = '#ffe9a0'; g.lineWidth = 2.4; g.beginPath(); g.moveTo(0, -13); g.bezierCurveTo(-12, -26, -17, -14, -3, -13); g.moveTo(0, -13); g.bezierCurveTo(12, -26, 17, -14, 3, -13); g.stroke(); },
    moon(g, c) { const gr = g.createRadialGradient(-6, -6, 2, 0, 0, 22); gr.addColorStop(0, shade(c, 0.7)); gr.addColorStop(1, shade(c, -0.1)); g.fillStyle = gr; g.beginPath(); g.arc(0, 0, 20, 0, Math.PI * 2); g.fill(); g.fillStyle = 'rgba(0,0,0,0.08)'; for (const [x, y, r] of [[-6, -5, 4], [7, 6, 5], [5, -9, 2.6], [-8, 9, 2.4]]) { g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fill(); } },
    coin(g, c) { const gr = g.createLinearGradient(-16, -16, 16, 16); gr.addColorStop(0, shade(c, 0.6)); gr.addColorStop(1, shade(c, -0.25)); g.fillStyle = gr; g.beginPath(); g.arc(0, 0, 19, 0, Math.PI * 2); g.fill(); g.strokeStyle = shade(c, -0.4); g.lineWidth = 2; g.beginPath(); g.arc(0, 0, 15, 0, Math.PI * 2); g.stroke(); g.fillStyle = 'rgba(0,0,0,0.35)'; g.fillRect(-5, -5, 10, 10); },
    halo(g, c) { g.lineWidth = 4; g.strokeStyle = shade(c, 0.1); g.beginPath(); g.arc(0, 0, 19, 0, Math.PI * 2); g.stroke(); g.lineWidth = 1.5; g.strokeStyle = 'rgba(255,255,255,0.6)'; g.beginPath(); g.arc(0, 0, 14, 0, Math.PI * 2); g.stroke(); },
    firecracker(g, c) { g.fillStyle = shade(c, -0.1); g.fillRect(-6, -14, 12, 28); g.fillStyle = '#ffd54f'; g.fillRect(-6, -14, 12, 4); g.fillRect(-6, 10, 12, 4); g.fillStyle = 'rgba(255,255,255,0.3)'; g.fillRect(-4, -9, 3, 18); g.strokeStyle = '#8b5a2b'; g.lineWidth = 1.6; g.beginPath(); g.moveTo(0, -14); g.quadraticCurveTo(5, -20, 1, -23); g.stroke(); g.fillStyle = '#ffb300'; starPath(g, 4, 5, 1.6); g.save(); g.translate(1, -23); g.fill(); g.restore(); },
    confetti(g, c) { g.fillStyle = shade(c, 0.15); g.fillRect(-6, -17, 12, 17); g.fillStyle = shade(c, -0.25); g.fillRect(-6, 0, 12, 17); g.fillStyle = 'rgba(255,255,255,0.35)'; g.fillRect(-6, -17, 3, 34); },
    // ---- U11.6 (lô «Sân khấu»): tia sáng, laser, quả cầu disco, đèn rọi, thanh equalizer, gợn sóng, tia tâm. beam/spot: gốc ở TÂM sprite, toả xuống dưới (xoay quanh gốc); laser/ray đối xứng quanh tâm
    beam(g, c) { const gr = g.createLinearGradient(0, 0, 0, 31); gr.addColorStop(0, lite(c, 0.6, 0.95)); gr.addColorStop(0.55, rgba(c, 0.5)); gr.addColorStop(1, rgba(c, 0)); g.fillStyle = gr; g.beginPath(); g.moveTo(-3, 0); g.lineTo(3, 0); g.lineTo(9, 31); g.lineTo(-9, 31); g.closePath(); g.fill(); g.fillStyle = 'rgba(255,255,255,0.55)'; g.beginPath(); g.moveTo(-1, 0); g.lineTo(1, 0); g.lineTo(2.5, 22); g.lineTo(-2.5, 22); g.closePath(); g.fill(); },
    laser(g, c) { g.lineCap = 'round'; g.strokeStyle = rgba(c, 0.3); g.lineWidth = 8; g.beginPath(); g.moveTo(0, -29); g.lineTo(0, 29); g.stroke(); g.strokeStyle = shade(c, 0.35); g.lineWidth = 3.2; g.beginPath(); g.moveTo(0, -29); g.lineTo(0, 29); g.stroke(); g.strokeStyle = '#ffffff'; g.lineWidth = 1.3; g.beginPath(); g.moveTo(0, -29); g.lineTo(0, 29); g.stroke(); },
    disco(g, c) {
      const gr = g.createRadialGradient(-6, -7, 2, 0, 0, 20); gr.addColorStop(0, shade(c, 0.75)); gr.addColorStop(1, shade(c, -0.35)); g.fillStyle = gr; g.beginPath(); g.arc(0, 0, 19, 0, Math.PI * 2); g.fill();
      g.strokeStyle = 'rgba(255,255,255,0.4)'; g.lineWidth = 0.9; for (const rx of [5, 11, 16]) { g.beginPath(); g.ellipse(0, 0, rx, 19, 0, 0, Math.PI * 2); g.stroke(); } for (const k of [-12, -6, 0, 6, 12]) { const hw = Math.sqrt(361 - k * k); g.beginPath(); g.moveTo(-hw, k); g.lineTo(hw, k); g.stroke(); }
      g.fillStyle = '#ffffff'; for (const [x, y, r] of [[-8, -9, 2.2], [6, -4, 1.8], [-2, 6, 2], [9, 8, 1.5], [-11, 3, 1.4]]) { g.fillRect(x - r, y - r, r * 2, r * 2); }
      g.strokeStyle = shade(c, -0.2); g.lineWidth = 1.6; g.beginPath(); g.moveTo(0, -19); g.lineTo(0, -30); g.stroke();
    },
    spot(g, c) { const gr = g.createLinearGradient(0, 0, 0, 31); gr.addColorStop(0, lite(c, 0.55, 0.9)); gr.addColorStop(1, rgba(c, 0.04)); g.fillStyle = gr; g.beginPath(); g.moveTo(-2.5, 0); g.lineTo(2.5, 0); g.lineTo(14, 31); g.lineTo(-14, 31); g.closePath(); g.fill(); g.fillStyle = shade(c, 0.7); g.beginPath(); g.arc(0, 0, 4, 0, Math.PI * 2); g.fill(); g.fillStyle = 'rgba(255,255,255,0.8)'; g.beginPath(); g.arc(0, 0, 1.8, 0, Math.PI * 2); g.fill(); },
    bar(g, c) { for (let i = 0; i < 6; i++) { const y = 29 - i * 10; g.fillStyle = shade(c, 0.5 - i * 0.12); g.fillRect(-9, y - 8, 18, 8); } g.fillStyle = 'rgba(255,255,255,0.35)'; g.fillRect(-9, -30, 4, 60); },
    ripple(g, c) { for (const [r, w, a] of [[22, 2.6, 0.95], [15, 1.9, 0.6], [8, 1.3, 0.35]]) { g.strokeStyle = lite(c, 0.25 * a, a); g.lineWidth = w; g.beginPath(); g.arc(0, 0, r, 0, Math.PI * 2); g.stroke(); } },
    ray(g, c) { for (let i = 0; i < 12; i++) { const len = i % 2 ? 19 : 29, gr = g.createLinearGradient(0, 0, 0, -len); gr.addColorStop(0, lite(c, 0.7, 0.95)); gr.addColorStop(1, rgba(c, 0)); g.save(); g.rotate(i * Math.PI / 6); g.fillStyle = gr; g.beginPath(); g.moveTo(-2.4, 0); g.lineTo(2.4, 0); g.lineTo(0.4, -len); g.lineTo(-0.4, -len); g.closePath(); g.fill(); g.restore(); } g.fillStyle = '#ffffff'; g.beginPath(); g.arc(0, 0, 2.6, 0, Math.PI * 2); g.fill(); },
    // ---- U11.7a (lô «Ánh sáng»): quầng sáng mềm, vệt sáng (hình thoi dọc, xoay bằng angle thành nằm ngang), loé sáng ống kính
    glow(g, c) { const gr = g.createRadialGradient(0, 0, 0, 0, 0, 26); gr.addColorStop(0, lite(c, 0.8, 0.95)); gr.addColorStop(0.22, rgba(c, 0.62)); gr.addColorStop(0.55, rgba(c, 0.2)); gr.addColorStop(1, rgba(c, 0)); g.fillStyle = gr; g.beginPath(); g.arc(0, 0, 26, 0, Math.PI * 2); g.fill(); },
    streak(g, c) { const gr = g.createLinearGradient(0, -29, 0, 29); gr.addColorStop(0, rgba(c, 0)); gr.addColorStop(0.5, lite(c, 0.55, 0.95)); gr.addColorStop(1, rgba(c, 0)); g.fillStyle = gr; g.beginPath(); g.moveTo(0, -29); g.quadraticCurveTo(5.5, 0, 0, 29); g.quadraticCurveTo(-5.5, 0, 0, -29); g.closePath(); g.fill(); g.strokeStyle = 'rgba(255,255,255,0.65)'; g.lineWidth = 1.1; g.lineCap = 'round'; g.beginPath(); g.moveTo(0, -17); g.lineTo(0, 17); g.stroke(); },
    flare(g, c) {
      const gr = g.createRadialGradient(0, 0, 0, 0, 0, 20); gr.addColorStop(0, lite(c, 0.85, 0.95)); gr.addColorStop(0.35, rgba(c, 0.5)); gr.addColorStop(1, rgba(c, 0)); g.fillStyle = gr; g.beginPath(); g.arc(0, 0, 20, 0, Math.PI * 2); g.fill();
      const hz = g.createLinearGradient(-29, 0, 29, 0); hz.addColorStop(0, rgba(c, 0)); hz.addColorStop(0.5, lite(c, 0.7, 0.9)); hz.addColorStop(1, rgba(c, 0)); g.fillStyle = hz; g.beginPath(); g.moveTo(-29, 0); g.lineTo(0, -1.8); g.lineTo(29, 0); g.lineTo(0, 1.8); g.closePath(); g.fill();
      const vt = g.createLinearGradient(0, -19, 0, 19); vt.addColorStop(0, rgba(c, 0)); vt.addColorStop(0.5, lite(c, 0.7, 0.8)); vt.addColorStop(1, rgba(c, 0)); g.fillStyle = vt; g.beginPath(); g.moveTo(0, -19); g.lineTo(1.4, 0); g.lineTo(0, 19); g.lineTo(-1.4, 0); g.closePath(); g.fill();
      g.strokeStyle = rgba(c, 0.4); g.lineWidth = 1.3; g.beginPath(); g.arc(0, 0, 14, 0, Math.PI * 2); g.stroke(); g.fillStyle = '#ffffff'; g.beginPath(); g.arc(0, 0, 2.8, 0, Math.PI * 2); g.fill();
    },
    // ---- U11.7b (lô «Thiên nhiên»): giọt mưa, lá, sao băng, mảng sương, tia chớp, thiên hà xoáy. Giọt mưa/sao băng: ĐẦU ở phía dưới (+y), đuôi mờ dần lên trên — xoay bằng angle theo hướng rơi.
    raindrop(g, c) { const gr = g.createLinearGradient(0, -29, 0, 26); gr.addColorStop(0, rgba(c, 0)); gr.addColorStop(0.7, rgba(c, 0.55)); gr.addColorStop(1, lite(c, 0.6, 0.95)); g.strokeStyle = gr; g.lineWidth = 3.4; g.lineCap = 'round'; g.beginPath(); g.moveTo(0, -29); g.lineTo(0, 25); g.stroke(); g.fillStyle = lite(c, 0.75, 0.95); g.beginPath(); g.arc(0, 25, 2.6, 0, Math.PI * 2); g.fill(); },
    leaf(g, c) { const gr = g.createLinearGradient(-12, -20, 12, 20); gr.addColorStop(0, shade(c, 0.3)); gr.addColorStop(1, shade(c, -0.35)); g.fillStyle = gr; g.beginPath(); g.moveTo(0, -25); g.bezierCurveTo(19, -12, 17, 11, 0, 24); g.bezierCurveTo(-17, 11, -19, -12, 0, -25); g.closePath(); g.fill(); g.strokeStyle = shade(c, 0.55); g.lineWidth = 1.5; g.lineCap = 'round'; g.beginPath(); g.moveTo(0, -20); g.lineTo(0, 27); g.stroke(); g.lineWidth = 1; g.beginPath(); for (const y of [-10, -1, 8]) { g.moveTo(0, y); g.lineTo(-7, y - 6); g.moveTo(0, y); g.lineTo(7, y - 6); } g.stroke(); },
    meteor(g, c) { const gr = g.createLinearGradient(0, -29, 0, 17); gr.addColorStop(0, rgba(c, 0)); gr.addColorStop(0.75, rgba(c, 0.45)); gr.addColorStop(1, lite(c, 0.7, 0.95)); g.fillStyle = gr; g.beginPath(); g.moveTo(0, -29); g.lineTo(5, 15); g.lineTo(-5, 15); g.closePath(); g.fill(); const hg = g.createRadialGradient(0, 17, 0, 0, 17, 11); hg.addColorStop(0, '#ffffff'); hg.addColorStop(0.35, lite(c, 0.7, 0.9)); hg.addColorStop(1, rgba(c, 0)); g.fillStyle = hg; g.beginPath(); g.arc(0, 17, 11, 0, Math.PI * 2); g.fill(); },
    mist(g, c) { for (const [x, y, r, a] of [[-9, 3, 21, 0.3], [9, -3, 20, 0.3], [0, 9, 19, 0.26], [-3, -8, 18, 0.24]]) { const gr = g.createRadialGradient(x, y, 0, x, y, r); gr.addColorStop(0, lite(c, 0.25, a)); gr.addColorStop(0.6, rgba(c, a * 0.45)); gr.addColorStop(1, rgba(c, 0)); g.fillStyle = gr; g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fill(); } },
    bolt(g, c) { const pts = [[4, -29], [-5, -12], [3, -8], [-4, 8], [4, 12], [-3, 29]]; g.lineJoin = 'round'; g.lineCap = 'round'; for (const [w, col] of [[9, rgba(c, 0.25)], [4.5, rgba(c, 0.7)], [2.2, lite(c, 0.8, 1)], [0.9, '#ffffff']]) { g.strokeStyle = col; g.lineWidth = w; g.beginPath(); pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.stroke(); } g.strokeStyle = rgba(c, 0.5); g.lineWidth = 1.6; g.beginPath(); g.moveTo(-4, 8); g.lineTo(-12, 16); g.lineTo(-10, 24); g.stroke(); },
    galaxy(g, c) { const cg = g.createRadialGradient(0, 0, 0, 0, 0, 26); cg.addColorStop(0, rgba(c, 0.32)); cg.addColorStop(1, rgba(c, 0)); g.fillStyle = cg; g.beginPath(); g.arc(0, 0, 26, 0, Math.PI * 2); g.fill(); for (let arm = 0; arm < 2; arm++) for (let i = 0; i < 46; i++) { const t = i / 46, a = arm * Math.PI + t * 4.2, r = 3 + t * 23, x = Math.cos(a) * r, y = Math.sin(a) * r * 0.62; g.fillStyle = i % 5 === 0 ? 'rgba(255,255,255,' + (0.9 - t * 0.5).toFixed(2) + ')' : lite(c, 0.35 - t * 0.2, (0.85 - t * 0.6).toFixed(2)); g.beginPath(); g.arc(x, y, 1.9 - t * 1.1, 0, Math.PI * 2); g.fill(); } const kg = g.createRadialGradient(0, 0, 0, 0, 0, 7); kg.addColorStop(0, '#ffffff'); kg.addColorStop(0.5, lite(c, 0.7, 0.85)); kg.addColorStop(1, rgba(c, 0)); g.fillStyle = kg; g.beginPath(); g.arc(0, 0, 7, 0, Math.PI * 2); g.fill(); },
    // ---- U11.8a (lô «Vui nhộn»): mặt cười, dải ruy băng xoắn
    smile(g, c) { const gr = g.createRadialGradient(-6, -7, 2, 0, 0, 22); gr.addColorStop(0, shade(c, 0.6)); gr.addColorStop(1, shade(c, -0.12)); g.fillStyle = gr; g.beginPath(); g.arc(0, 0, 20, 0, Math.PI * 2); g.fill(); g.strokeStyle = shade(c, -0.55); g.lineWidth = 1.6; g.beginPath(); g.arc(0, 0, 20, 0, Math.PI * 2); g.stroke(); g.fillStyle = shade(c, -0.7); g.beginPath(); g.ellipse(-7, -5, 2.6, 3.6, 0, 0, Math.PI * 2); g.fill(); g.beginPath(); g.ellipse(7, -5, 2.6, 3.6, 0, 0, Math.PI * 2); g.fill(); g.strokeStyle = shade(c, -0.7); g.lineWidth = 2.6; g.lineCap = 'round'; g.beginPath(); g.arc(0, 2, 11, 0.25, Math.PI - 0.25); g.stroke(); g.fillStyle = 'rgba(255,120,150,0.35)'; g.beginPath(); g.arc(-12, 5, 3.2, 0, Math.PI * 2); g.fill(); g.beginPath(); g.arc(12, 5, 3.2, 0, Math.PI * 2); g.fill(); },
    streamer(g, c) { g.lineCap = 'round'; g.lineJoin = 'round'; for (const [w, col] of [[7, shade(c, -0.25)], [4.5, shade(c, 0.1)]]) { g.strokeStyle = col; g.lineWidth = w; g.beginPath(); g.moveTo(0, -28); g.bezierCurveTo(14, -20, -14, -10, 0, -1); g.bezierCurveTo(14, 8, -14, 17, 0, 28); g.stroke(); } g.strokeStyle = 'rgba(255,255,255,0.55)'; g.lineWidth = 1.2; g.beginPath(); g.moveTo(-1, -27); g.bezierCurveTo(12, -20, -12, -10, -1, -1); g.stroke(); },
    // ---- U11.8b (lô «Công nghệ»): cột chữ số (đầu sáng ở dưới, đuôi mờ dần lên trên), radar (quét xoay theo spin), ô lưới, điểm ảnh, lục giác, mặt trời synthwave
    digit(g, c) { const n = parseInt(c.slice(1), 16), H = '0123456789ABCDEF'; g.font = 'bold 15px monospace'; g.textAlign = 'center'; g.textBaseline = 'middle'; for (let i = 0; i < 4; i++) { const y = -22 + i * 15, a = 0.18 + 0.82 * (i / 3) * (i / 3 + 0.25); g.fillStyle = i === 3 ? '#ffffff' : lite(c, 0.15 + i * 0.12, Math.min(1, a)); g.fillText(H[(n >> (i * 4 + 1)) & 15], 0, y); } },
    radar(g, c) { g.strokeStyle = rgba(c, 0.55); g.lineWidth = 1.6; for (const r of [24, 16, 8]) { g.beginPath(); g.arc(0, 0, r, 0, Math.PI * 2); g.stroke(); } g.strokeStyle = rgba(c, 0.35); g.lineWidth = 1; g.beginPath(); g.moveTo(-25, 0); g.lineTo(25, 0); g.moveTo(0, -25); g.lineTo(0, 25); g.stroke(); for (let k = 0; k < 14; k++) { g.fillStyle = rgba(c, 0.5 * (1 - k / 14)); g.beginPath(); g.moveTo(0, 0); g.arc(0, 0, 24, -k * 0.09 - 0.09, -k * 0.09); g.closePath(); g.fill(); } g.strokeStyle = lite(c, 0.7, 1); g.lineWidth = 1.8; g.beginPath(); g.moveTo(0, 0); g.lineTo(24, 0); g.stroke(); g.fillStyle = '#ffffff'; for (const [x, y] of [[-10, -12], [13, 9]]) { g.beginPath(); g.arc(x, y, 1.8, 0, Math.PI * 2); g.fill(); } },
    grid(g, c) { g.strokeStyle = lite(c, 0.3, 0.9); g.lineWidth = 1.4; g.strokeRect(-22, -22, 44, 44); g.strokeStyle = rgba(c, 0.7); g.lineWidth = 1; g.beginPath(); for (const k of [-11, 0, 11]) { g.moveTo(k, -22); g.lineTo(k, 22); g.moveTo(-22, k); g.lineTo(22, k); } g.stroke(); g.fillStyle = '#ffffff'; for (const [x, y] of [[-22, -22], [22, -22], [-22, 22], [22, 22]]) { g.beginPath(); g.arc(x, y, 2, 0, Math.PI * 2); g.fill(); } },
    pixel(g, c) { g.fillStyle = rgba(c, 0.35); g.fillRect(-14, -14, 28, 28); g.fillStyle = shade(c, 0.15); g.fillRect(-10, -10, 20, 20); g.fillStyle = lite(c, 0.75, 0.95); g.fillRect(-10, -10, 20, 5); g.fillStyle = '#ffffff'; g.fillRect(-10, -10, 6, 6); },
    hex(g, c) { const path = r => { g.beginPath(); for (let i = 0; i < 6; i++) { const a = i * Math.PI / 3 - Math.PI / 6; g.lineTo(Math.cos(a) * r, Math.sin(a) * r); } g.closePath(); }; path(21); g.fillStyle = rgba(c, 0.18); g.fill(); g.lineJoin = 'round'; g.strokeStyle = rgba(c, 0.5); g.lineWidth = 6; g.stroke(); g.strokeStyle = lite(c, 0.55, 1); g.lineWidth = 2.4; g.stroke(); path(12); g.strokeStyle = rgba(c, 0.55); g.lineWidth = 1.2; g.stroke(); },
    sun(g, c) { const gr = g.createLinearGradient(0, -24, 0, 24); gr.addColorStop(0, lite(c, 0.75, 1)); gr.addColorStop(1, shade(c, -0.1)); g.fillStyle = gr; g.beginPath(); g.arc(0, 0, 24, 0, Math.PI * 2); g.fill(); g.save(); g.globalCompositeOperation = 'destination-out'; for (const [y, h] of [[2, 1.4], [8, 2.4], [14, 3.4], [20, 4.4]]) g.fillRect(-26, y, 52, h); g.restore(); }
  };
  function bake(doc, sprite, color, glow) {
    const c = doc.createElement('canvas'); c.width = SP; c.height = SP; const g = c.getContext('2d');
    g.save(); g.translate(SP / 2, SP / 2);
    if (glow > 0) { const gr = g.createRadialGradient(0, 0, 0, 0, 0, SP / 2); gr.addColorStop(0, rgba(color, 0.55 * glow)); gr.addColorStop(1, rgba(color, 0)); g.fillStyle = gr; g.fillRect(-SP / 2, -SP / 2, SP, SP); }
    DRAW[sprite](g, color); g.restore(); return c;
  }
  /** Bảng màu thực dùng: bảng của mẫu, hoặc (tint / mẫu không có bảng) 3 sắc lệch nhẹ quanh màu chọn. */
  function colorsFor(spec, color, tint, hsl) {
    if (spec.palette.length && !tint) return spec.palette;
    const base = /^#[0-9a-f]{6}$/i.test(color) ? color.toLowerCase() : '#ffffff';
    if (typeof hsl !== 'function') return [base];
    const { h, s, l } = hsl(base), out = [];
    for (const [dh, dl] of [[0, 0], [-12, 0.08], [12, -0.08]]) out.push(hslHex((h + dh + 360) % 360, s, clamp(l + dl, 0.05, 0.95)));
    return out;
  }
  function hslHex(h, s, l) { const k = n => (n + h / 30) % 12, a = s * Math.min(l, 1 - l), f = n => l - a * Math.max(-1, Math.min(k(n) - 3, Math.min(9 - k(n), 1))); return '#' + [f(0), f(8), f(4)].map(v => Math.round(v * 255).toString(16).padStart(2, '0')).join(''); }

  // ---------------------------------------------------------------- động cơ
  function make(rawSpec) {
    const spec = normSpec(rawSpec);
    return function (canvas, opts, env) {
      const fx = root.ytpFx;
      const ctx = canvas.getContext('2d'), doc = canvas.ownerDocument || (typeof document !== 'undefined' ? document : null);
      const ov = !!(env && env.overlay === true), tint = !!(env && env.tint === true);
      let W = canvas.width, H = canvas.height;
      const normO = o => (fx && fx.normOpts ? fx.normOpts(o, (spec.palette[0] || '#ffffff')) : { color: '#ffffff', speed: 1 });
      const normD = d => (fx && fx.normDensity ? fx.normDensity(d) : clamp(num(d, 1), 0.25, 2));
      let o = normO(opts), dens = normD(env && env.density), sprites = [];
      let seed = 7919; for (const ch of JSON.stringify(spec)) seed = (seed * 31 + ch.charCodeAt(0)) >>> 0;
      const rnd = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
      const build = () => { sprites = colorsFor(spec, o.color, tint, fx && fx.hsl).map(c => bake(doc, spec.sprite, c, spec.glow)); };
      const cap = Math.min(MAX_PARTICLES, Math.round(spec.count * 2));
      const shown = () => clamp(Math.round(spec.count * dens), 1, cap);
      const lerp = (r, t) => r[0] + (r[1] - r[0]) * t;
      const ps = [];
      function spawn(p, first) {
        const d = spec.dir, edge = 0.06 + rnd() * 0.08;
        p.x = rnd(); p.y = rnd();
        if (spec.row !== 'none') { p.x = spec.row === 'center' ? 0.5 : (0.07 + (p.i || 0) * 0.6180339887) % 1; p.y = spec.row === 'top' ? 0.02 : spec.row === 'bottom' ? 0.985 : 0.5; if (spec.row === 'center') p.y = 0.5; }
        if (!first && spec.row === 'none') { if (d === 'down') p.y = -edge; else if (d === 'up') p.y = 1 + edge; else if (d === 'right') p.x = -edge; else if (d === 'left') p.x = 1 + edge; }
        p.v = lerp(spec.speed, rnd()); p.a = 0; p.size = lerp(spec.size, rnd()); p.op = lerp(spec.opacity, rnd());
        p.ph = rnd() * 6.283; p.wf = 0.4 + rnd() * 1.1; p.rot = spec.angle !== null ? spec.angle : spec.row === 'top' || spec.row === 'bottom' || spec.row === 'middle' ? 0 : rnd() * 6.283; p.vr = (rnd() * 2 - 1) * spec.spin; p.tum = rnd() * 6.283; p.tf = 0.8 + rnd() * 1.6;
        p.tw = 1.5 + rnd() * 3; p.ci = (rnd() * 1e6) | 0; p.life = 0;
        return p;
      }
      for (let i = 0; i < cap; i++) ps.push(spawn({ i }, true));
      build();
      const gco = BLENDS[spec.blend];
      let clock = 0;
      function out(p) {
        const m = 0.2;
        switch (spec.dir) { case 'down': return p.y > 1 + m; case 'up': return p.y < -m; case 'right': return p.x > 1 + m; case 'left': return p.x < -m; default: return false; }
      }
      function frame(t, dt) {
        const k = o.speed * (num(dt, 0) > 0 ? dt : 0); clock += k;
        ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = 1;
        if (ov || spec.bg === 'none') ctx.clearRect(0, 0, W, H);
        else { const hue = fx && fx.hsl ? fx.hsl(o.color).h : 0, bg = ctx.createLinearGradient(0, 0, 0, H); bg.addColorStop(0, 'hsl(' + Math.round(hue) + ',45%,5%)'); bg.addColorStop(1, 'hsl(' + Math.round(hue + 12) + ',50%,11%)'); ctx.fillStyle = bg; ctx.fillRect(0, 0, W, H); }
        ctx.globalCompositeOperation = gco;
        const n = shown(), nsp = sprites.length;
        for (let i = 0; i < n; i++) {
          const p = ps[i];
          p.a += spec.gravity * k; const v = Math.max(0, p.v + p.a), step = v * k; p.life += k;
          if (spec.dir === 'down') p.y += step; else if (spec.dir === 'up') p.y -= step; else if (spec.dir === 'right') p.x += step * H / W; else if (spec.dir === 'left') p.x -= step * H / W;
          if (spec.drift !== 0 && (spec.dir === 'down' || spec.dir === 'up')) { p.x += step * spec.drift * H / W; if (p.x > 1.1) p.x -= 1.2; else if (p.x < -0.1) p.x += 1.2; }
          p.rot += p.vr * k; p.tum += p.tf * k; if (spec.swing > 0) p.sw = Math.sin(clock * spec.rate * p.wf + p.ph) * spec.swing;
          if (out(p)) { spawn(p, false); continue; }
          const wob = Math.sin(clock * p.wf + p.ph) * spec.wobble, horiz = spec.dir === 'left' || spec.dir === 'right';
          let x = p.x + (horiz ? 0 : wob), y = p.y + (horiz ? wob * W / H : 0);
          if (spec.dir === 'none') { x = p.x + Math.sin(clock * p.wf * 0.6 + p.ph) * spec.wobble; y = p.y + Math.cos(clock * p.wf * 0.5 + p.ph) * spec.wobble; }
          let a = p.op;
          if (spec.twinkle > 0) a *= 1 - spec.twinkle * (0.5 + 0.5 * Math.sin(clock * p.tw + p.ph));
          if (spec.fade) { const e = spec.dir === 'down' ? Math.min(p.y / 0.15, (1.05 - p.y) / 0.15) : spec.dir === 'up' ? Math.min((1 - p.y) / 0.15, (p.y + 0.05) / 0.15) : spec.dir === 'none' ? Math.min(1, p.life * 2) : 1; a *= clamp(e, 0, 1); }
          if (a <= 0.01) continue;
          let pw = p.size * W * spec.zoom, ph = pw * spec.stretch;
          if (spec.pulse > 0) { const f = 1 - spec.pulse * (0.5 + 0.5 * Math.sin(clock * spec.rate * p.tw + p.ph)); if (spec.axis === 'y') ph *= f; else { pw *= f; ph *= f; } }
          const sx = spec.tumble ? 0.3 + 0.7 * Math.abs(Math.cos(p.tum)) : 1, rot = p.rot + (p.sw || 0);
          ctx.globalAlpha = a;
          ctx.setTransform(sx * Math.cos(rot), sx * Math.sin(rot), -Math.sin(rot), Math.cos(rot), x * W, y * H);
          ctx.drawImage(sprites[p.ci % nsp], -pw / 2, spec.row === 'bottom' ? -ph : -ph / 2, pw, ph);
        }
        ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
      }
      return {
        frame, resize(w, h) { W = w; H = h; },
        setOpts(nOpts) { const prev = o.color; o = normO(nOpts); if (o.color !== prev && (tint || !spec.palette.length)) build(); },
        setDensity(d) { dens = normD(d); },
        particles: () => ps.slice(0, shown()).map(p => ({ x: p.x, y: p.y })),
        spec: () => spec, colors: () => colorsFor(spec, o.color, tint, fx && fx.hsl)
      };
    };
  }
  /** Đăng ký một hiệu ứng hạt vào ytpFx (luôn phủ được lên Program; cũng dùng làm clip nền với bg 'dark'). */
  function define(fx, d) {
    if (!fx || typeof fx.register !== 'function' || !d) throw new Error('fx-particles: thiếu ytpFx hoặc định nghĩa');
    const spec = normSpec(d.spec);
    fx.register({ id: d.id, name: d.name, group: d.group || 'Của tôi', overlay: true, lot: d.lot === true, color: d.color || spec.palette[0] || '#ffffff', w: d.w || 960, h: d.h || 540, make: make(spec) });
  }
  const api = { SPRITES: SPRITES.slice(), MAX_PARTICLES, normSpec, make, define, colorsFor };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.ytpParticles = api;
})(typeof window !== 'undefined' ? window : globalThis);
