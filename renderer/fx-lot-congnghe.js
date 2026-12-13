'use strict';
/**
 * U11.8b — Lô LED Effect «Công nghệ» (23 mẫu), tự thiết kế bằng động cơ hạt (renderer/fx-particles.js). Mỗi mẫu = id + tên + màu + bảng thông số (spec), không có mã vẽ riêng.
 * Tất cả là LỚP PHỦ trong suốt chuyển động (≤ 30 khung/giây, trần 300 hạt). Nhóm hiển thị ở bảng LED FX: «Công nghệ».
 * Mẫu thuộc lô (lot:true) chỉ có trong bảng LED FX / lớp phủ lên Program; chưa vào hộp chọn nền động của clip (U11.12 nối).
 *
 * 23 mẫu: synthwave (4) · radar (3) · mưa số (4) · laser lưới (4) · hạt dữ liệu (4) · lục giác công nghệ (4).
 * Dùng 6 sprite mới của U11.8b (digit, radar, grid, pixel, hex, sun) và các sprite có sẵn (streak, sparkle, laser, ripple); không thêm trường thông số mới.
 * Radar quét bằng `spin` (xoay đều), mưa số là cột chữ số 4 ký tự đầu sáng ở dưới. Không nghe âm thanh, không bám BPM.
 *
 *   ytpFxLotCongNghe.LOT           -> [{ id, name, color, spec }]  (23)
 *   ytpFxLotCongNghe.register(fx, P) -> số mẫu đã đăng ký   (dùng ở trình duyệt VÀ ở main để kiểm id)
 */
(function (root) {
  const GROUP = 'Công nghệ';
  const S = (sprite, o) => Object.assign({ sprite }, o);
  const NEON = ['#ff2fa0', '#35e0ff', '#9a5cff', '#ffe83a'];
  const SUN = o => S('sun', Object.assign({ count: 10, size: [0.07, 0.15], dir: 'none', wobble: 0.015, spin: 0, pulse: 0.12, rate: 0.7, angle: 0, opacity: [0.8, 1], blend: 'add' }, o));
  const RADAR = o => S('radar', Object.assign({ count: 10, size: [0.08, 0.16], dir: 'none', wobble: 0.02, spin: 1.6, twinkle: 0, opacity: [0.75, 1], blend: 'add' }, o));
  const RAIN = o => S('digit', Object.assign({ count: 60, size: [0.026, 0.045], stretch: 2.2, speed: [0.25, 0.6], dir: 'down', wobble: 0, spin: 0, angle: 0, twinkle: 0.1, opacity: [0.7, 1], blend: 'add' }, o));
  const LASER = o => S('laser', Object.assign({ count: 18, size: [0.02, 0.032], stretch: 8, speed: [0.05, 0.14], dir: 'right', wobble: 0, spin: 0, angle: 0, twinkle: 0.1, glow: 0.2, opacity: [0.8, 1], blend: 'add' }, o));
  const GRID = o => S('grid', Object.assign({ count: 16, size: [0.07, 0.14], dir: 'none', wobble: 0.03, spin: 0.3, pulse: 0.25, rate: 0.9, twinkle: 0.25, opacity: [0.6, 1], blend: 'add' }, o));
  const PIX = o => S('pixel', Object.assign({ count: 90, size: [0.02, 0.036], speed: [0.08, 0.3], dir: 'up', wobble: 0.01, spin: 0, angle: 0, twinkle: 0.5, glow: 0.3, opacity: [0.75, 1], blend: 'add' }, o));
  const HEX = o => S('hex', Object.assign({ count: 24, size: [0.04, 0.09], speed: [0.03, 0.09], dir: 'none', wobble: 0.03, spin: 0.5, twinkle: 0.3, glow: 0.2, opacity: [0.7, 1], blend: 'add' }, o));
  const LOT = [
    // ---- synthwave
    { id: 'cn_synth_matroi', name: 'Synthwave mặt trời hồng cam lơ lửng', color: '#ff3d9a', spec: SUN({ palette: ['#ff3d9a', '#ffb23d', '#ff6a3d'] }) },
    { id: 'cn_synth_luoi', name: 'Synthwave lưới tím rơi', color: '#9a5cff', spec: GRID({ count: 14, dir: 'down', speed: [0.15, 0.3], pulse: 0, spin: 0, palette: ['#9a5cff', '#ff2fa0', '#35e0ff'] }) },
    { id: 'cn_synth_sao', name: 'Synthwave sao neon trôi ngang', color: '#35e0ff', spec: S('sparkle', { count: 50, size: [0.03, 0.06], speed: [0.06, 0.2], dir: 'left', wobble: 0.01, spin: 1, twinkle: 0.7, glow: 0.4, opacity: [0.75, 1], blend: 'add', palette: NEON }) },
    { id: 'cn_synth_vet', name: 'Synthwave vệt neon chạy ngang', color: '#ff2fa0', spec: S('streak', { count: 26, size: [0.022, 0.04], stretch: 5, speed: [0.5, 1], dir: 'left', wobble: 0, spin: 0, angle: 1.57, twinkle: 0, glow: 0.2, opacity: [0.75, 1], blend: 'add', palette: ['#ff2fa0', '#35e0ff', '#9a5cff'] }) },
    // ---- radar
    { id: 'cn_radar_xanh', name: 'Radar quét xanh lục', color: '#3dff7a', spec: RADAR({ palette: ['#3dff7a', '#8fffb3'] }) },
    { id: 'cn_radar_cam', name: 'Radar quét cam hổ phách', color: '#ffa31f', spec: RADAR({ size: [0.1, 0.18], spin: 1, palette: ['#ffa31f', '#ffd36b'] }) },
    { id: 'cn_radar_sonar', name: 'Sonar gợn sóng xanh lam', color: '#35c8ff', spec: S('ripple', { count: 10, size: [0.1, 0.2], dir: 'none', wobble: 0.04, spin: 0, pulse: 0.8, rate: 0.9, twinkle: 0.2, opacity: [0.7, 1], blend: 'add', palette: ['#35c8ff', '#8fe3ff', '#ffffff'] }) },
    // ---- mưa số
    { id: 'cn_mua_so_xanh', name: 'Mưa số ma trận xanh lục', color: '#3dff7a', spec: RAIN({ palette: ['#3dff7a', '#9dffb8', '#1fc95a'] }) },
    { id: 'cn_mua_so_lam', name: 'Mưa số xanh lam lạnh', color: '#35c8ff', spec: RAIN({ count: 50, speed: [0.2, 0.5], palette: ['#35c8ff', '#9ae4ff', '#2f86ff'] }) },
    { id: 'cn_mua_so_do', name: 'Mưa số đỏ cảnh báo', color: '#ff3d4d', spec: RAIN({ count: 70, speed: [0.35, 0.8], palette: ['#ff3d4d', '#ff8a8a', '#d11f2f'] }) },
    { id: 'cn_mua_so_tim', name: 'Mưa số tím neon chậm', color: '#b05cff', spec: RAIN({ count: 44, size: [0.03, 0.05], speed: [0.12, 0.3], palette: ['#b05cff', '#d9b8ff', '#ff2fa0'] }) },
    // ---- laser lưới
    { id: 'cn_laser_doc', name: 'Laser xanh lục quét dọc', color: '#3dff7a', spec: LASER({ palette: ['#3dff7a', '#9dffb8'] }) },
    { id: 'cn_laser_ngang', name: 'Laser đỏ quét ngang', color: '#ff3d4d', spec: LASER({ dir: 'down', angle: 1.57, speed: [0.06, 0.16], palette: ['#ff3d4d', '#ff8a8a'] }) },
    { id: 'cn_laser_cheo', name: 'Laser hồng cyan quét chéo', color: '#ff2fa0', spec: LASER({ count: 20, angle: 0.78, drift: 0, palette: ['#ff2fa0', '#35e0ff'] }) },
    { id: 'cn_laser_luoi', name: 'Lưới laser xanh lam nhấp nháy', color: '#35a8ff', spec: GRID({ palette: ['#35a8ff', '#8fd0ff', '#ffffff'] }) },
    // ---- hạt dữ liệu
    { id: 'cn_data_xanh', name: 'Hạt dữ liệu xanh bay lên', color: '#3dffb8', spec: PIX({ palette: ['#3dffb8', '#9dffe0', '#35e0ff'] }) },
    { id: 'cn_data_cam', name: 'Dòng dữ liệu cam trôi ngang', color: '#ff9a3d', spec: PIX({ dir: 'right', speed: [0.1, 0.35], size: [0.018, 0.032], palette: ['#ff9a3d', '#ffd36b', '#ff5a3d'] }) },
    { id: 'cn_data_nhiphan', name: 'Ô nhị phân nhấp nháy tím', color: '#a678ff', spec: PIX({ count: 110, dir: 'none', speed: [0.01, 0.04], wobble: 0.02, twinkle: 0.9, palette: ['#a678ff', '#ff2fa0', '#35e0ff'] }) },
    { id: 'cn_data_roi', name: 'Mưa điểm ảnh trắng xanh', color: '#bfefff', spec: PIX({ dir: 'down', count: 100, speed: [0.2, 0.5], palette: ['#bfefff', '#ffffff', '#7ac8ff'] }) },
    // ---- lục giác công nghệ
    { id: 'cn_hex_xanh', name: 'Lục giác xanh lơ lửng', color: '#35e0ff', spec: HEX({ palette: ['#35e0ff', '#9aeeff', '#2f86ff'] }) },
    { id: 'cn_hex_tim', name: 'Lục giác tím xoay chậm', color: '#9a5cff', spec: HEX({ count: 18, size: [0.06, 0.12], spin: 0.9, pulse: 0.2, rate: 0.8, palette: ['#9a5cff', '#d9b8ff', '#ff2fa0'] }) },
    { id: 'cn_hex_vang', name: 'Lục giác vàng bay lên', color: '#ffd23d', spec: HEX({ dir: 'up', speed: [0.06, 0.16], wobble: 0.02, palette: ['#ffd23d', '#ffe98a', '#ffa31f'] }) },
    { id: 'cn_hex_do', name: 'Mưa lục giác đỏ cam', color: '#ff5a3d', spec: HEX({ dir: 'down', count: 30, size: [0.03, 0.07], speed: [0.1, 0.25], palette: ['#ff5a3d', '#ff9a3d', '#ffd36b'] }) }
  ];

  function register(fx, P) {
    if (!fx || typeof fx.register !== 'function' || !P || typeof P.define !== 'function') throw new Error('fx-lot-congnghe: thiếu ytpFx hoặc ytpParticles');
    for (const d of LOT) P.define(fx, { id: d.id, name: d.name, group: GROUP, color: d.color, spec: d.spec, lot: true });
    return LOT.length;
  }
  const api = { GROUP, LOT, register };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else { root.ytpFxLotCongNghe = api; if (root.ytpFx && root.ytpParticles) register(root.ytpFx, root.ytpParticles); }
})(typeof window !== 'undefined' ? window : globalThis);
