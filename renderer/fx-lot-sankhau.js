'use strict';
/**
 * U11.6 — Lô LED Effect «Sân khấu» (30 mẫu), tự thiết kế bằng động cơ hạt (renderer/fx-particles.js). Mỗi mẫu = id + tên + màu + bảng thông số (spec), không có mã vẽ riêng.
 * Tất cả là LỚP PHỦ trong suốt chuyển động (≤ 30 khung/giây, trần 300 hạt). Nhóm hiển thị ở bảng LED FX: «Sân khấu».
 * Mẫu thuộc lô (lot:true) chỉ có trong bảng LED FX / lớp phủ lên Program; chưa vào hộp chọn nền động của clip (U11.12 nối).
 *
 * LƯU Ý VỀ NHỊP: «nhịp» của các mẫu này (equalizer, vòng nhịp, gợn sóng, tia tâm thở) là NHỊP RIÊNG của mẫu (tần số chỉnh bằng thanh Tốc độ),
 * KHÔNG bám nhịp BPM của SMIX và KHÔNG nghe được âm thanh của YouTube/máy — app không đọc được âm thanh đang phát. Nối nhịp BPM thật là bước riêng (chưa làm).
 *
 *   ytpFxLotSanKhau.LOT           -> [{ id, name, color, spec }]  (30)
 *   ytpFxLotSanKhau.register(fx, P) -> số mẫu đã đăng ký   (dùng ở trình duyệt VÀ ở main để kiểm id)
 */
(function (root) {
  const GROUP = 'Sân khấu';
  const S = (sprite, o) => Object.assign({ sprite }, o);
  const RAINBOW = ['#ff3b3b', '#ff9a2e', '#ffe83a', '#3dff7a', '#3db8ff', '#b05cff'];
  // nền chung theo kiểu: tia/đèn rọi treo ở mép trên và quét qua lại; laser xoay; thanh equalizer đứng ở mép dưới; vòng/gợn co giãn tại chỗ
  const BEAM = o => S('beam', Object.assign({ count: 10, size: [0.05, 0.09], stretch: 10, dir: 'none', wobble: 0, spin: 0, row: 'top', swing: 0.6, rate: 0.5, opacity: [0.35, 0.7], blend: 'add' }, o));
  const SPOT = o => S('spot', Object.assign({ count: 10, size: [0.07, 0.1], stretch: 8, dir: 'none', wobble: 0, spin: 0, row: 'top', swing: 0.8, rate: 0.7, opacity: [0.4, 0.75], blend: 'add' }, o));
  const LASER = o => S('laser', Object.assign({ count: 12, size: [0.012, 0.02], stretch: 12, zoom: 2, dir: 'none', wobble: 0, spin: 0, row: 'top', swing: 0.9, rate: 0.9, opacity: [0.7, 1], blend: 'add' }, o));
  const RAY = o => S('ray', Object.assign({ count: 10, size: [0.2, 0.25], zoom: 3.5, dir: 'none', wobble: 0, spin: 0.5, row: 'center', opacity: [0.07, 0.16], blend: 'add' }, o));
  // U22.1b: tia tâm cộng sáng 10–24 hình gần phủ kín khung -> tốn nhất nhóm. Vẽ trên canvas 480×270 (CSS phóng to), còn 1/4 số điểm ảnh; tia vốn mờ nên nhìn gần như không đổi.
  const NHE = { w: 480, h: 270 };
  const EQ = o => S('bar', Object.assign({ count: 40, size: [0.018, 0.026], stretch: 9, dir: 'none', wobble: 0, spin: 0, row: 'bottom', pulse: 0.85, axis: 'y', rate: 2.4, opacity: [0.8, 1], blend: 'add', glow: 0.15 }, o));
  const LOT = [
    // ---- tia sáng quét (treo từ mép trên)
    { id: 'sk_tia_trang', name: 'Tia sáng trắng quét', color: '#ffffff', spec: BEAM({ palette: ['#ffffff', '#e6f0ff'] }) },
    { id: 'sk_tia_xanh', name: 'Tia sáng xanh dương quét', color: '#3a8dff', spec: BEAM({ swing: 0.7, rate: 0.6, palette: ['#3a8dff', '#6fb1ff', '#2257d6'] }) },
    { id: 'sk_tia_dohong', name: 'Tia sáng đỏ hồng quét', color: '#ff3d7f', spec: BEAM({ swing: 0.55, rate: 0.8, palette: ['#ff3d7f', '#ff6b4a', '#e0245e'] }) },
    { id: 'sk_tia_vang', name: 'Tia sáng vàng ấm quét', color: '#ffc84a', spec: BEAM({ count: 12, swing: 0.5, rate: 0.45, opacity: [0.3, 0.6], palette: ['#ffc84a', '#ffdf8a', '#f5a623'] }) },
    { id: 'sk_tia_bay_sac', name: 'Tia sáng bảy sắc', color: '#ff4d4d', spec: BEAM({ count: 14, swing: 0.8, rate: 0.7, palette: RAINBOW }) },
    // ---- laser
    { id: 'sk_laser_xanhla', name: 'Laser xanh lá quét', color: '#2dff6a', spec: LASER({ palette: ['#2dff6a', '#7dffa6'] }) },
    { id: 'sk_laser_do', name: 'Laser đỏ quét nhanh', color: '#ff2a2a', spec: LASER({ swing: 1.1, rate: 1.8, count: 14, palette: ['#ff2a2a', '#ff6a5a'] }) },
    { id: 'sk_laser_tim', name: 'Laser tím xoay tâm', color: '#b44dff', spec: LASER({ row: 'center', spin: 0.45, swing: 0, count: 10, zoom: 2.4, palette: ['#b44dff', '#d58aff'] }) },
    { id: 'sk_laser_nhieumau', name: 'Laser nhiều màu xoay', color: '#3db8ff', spec: LASER({ row: 'center', spin: 0.9, swing: 0, count: 12, zoom: 2.4, palette: RAINBOW }) },
    { id: 'sk_laser_luoi', name: 'Laser lưới nhấp nháy', color: '#19e6ff', spec: S('laser', { count: 44, size: [0.01, 0.018], stretch: 5, dir: 'none', wobble: 0.01, spin: 0.35, pulse: 0.55, axis: 'y', rate: 1.2, twinkle: 0.4, opacity: [0.6, 1], blend: 'add', palette: ['#19e6ff', '#7af3ff', '#2d9cff'] }) },
    // ---- đèn disco
    { id: 'sk_disco_xoay', name: 'Quả cầu disco lơ lửng', color: '#c9d3e8', spec: S('disco', { count: 10, size: [0.05, 0.1], dir: 'none', wobble: 0.025, spin: 1.2, glow: 0.45, opacity: [0.8, 1], palette: ['#c9d3e8', '#e8eefc', '#9fb0d0'] }) },
    { id: 'sk_disco_mua', name: 'Mưa quả cầu disco', color: '#e3e9f7', spec: S('disco', { count: 16, size: [0.035, 0.07], speed: [0.06, 0.13], dir: 'down', wobble: 0.03, spin: 2, tumble: true, glow: 0.35, fade: true, palette: ['#e3e9f7', '#ffd0f4', '#c5e4ff'] }) },
    { id: 'sk_disco_sao', name: 'Sao disco nhấp nháy', color: '#ff7ad9', spec: S('sparkle', { count: 100, size: [0.015, 0.04], dir: 'none', wobble: 0.02, spin: 0.6, twinkle: 0.9, glow: 0.4, blend: 'add', palette: ['#ff7ad9', '#6fd0ff', '#fff07a', '#b48cff'] }) },
    { id: 'sk_disco_bokeh', name: 'Bokeh sàn nhảy', color: '#ff3df0', spec: S('bokeh', { count: 40, size: [0.06, 0.14], speed: [0.01, 0.04], dir: 'up', wobble: 0.03, spin: 0, twinkle: 0.55, blend: 'add', opacity: [0.5, 1], palette: ['#ff3df0', '#3dd5ff', '#ffe03d', '#7d4dff'] }) },
    // ---- moving head
    { id: 'sk_mh_trang', name: 'Moving head trắng', color: '#ffffff', spec: SPOT({ palette: ['#ffffff', '#dfeaff'] }) },
    { id: 'sk_mh_damau', name: 'Moving head đa sắc', color: '#ff3d7f', spec: SPOT({ count: 12, palette: ['#ff3d7f', '#3da5ff', '#ffd23d', '#3dff8a'] }) },
    { id: 'sk_mh_nhanh', name: 'Moving head quét nhanh', color: '#8a5cff', spec: SPOT({ swing: 1.1, rate: 2.2, palette: ['#8a5cff', '#b48cff', '#5c8aff'] }) },
    { id: 'sk_mh_cheo', name: 'Cặp đèn rọi chéo ấm', color: '#ff9a3d', spec: SPOT({ count: 10, stretch: 10, swing: 0.35, rate: 0.4, size: [0.06, 0.09], palette: ['#ff9a3d', '#ffd23d', '#ff6b3d'] }) },
    // ---- tia tâm
    { id: 'sk_tiatam_vang', name: 'Tia tâm vàng xoay', color: '#ffd23d', w: NHE.w, h: NHE.h, spec: RAY({ palette: ['#ffd23d', '#ffe98a', '#ffb300'] }) },
    { id: 'sk_tiatam_dohong', name: 'Tia tâm đỏ hồng', color: '#ff3d6b', w: NHE.w, h: NHE.h, spec: RAY({ spin: 0.7, palette: ['#ff3d6b', '#ff6a3d', '#e0245e'] }) },
    { id: 'sk_tiatam_cauvong', name: 'Tia tâm cầu vồng', color: '#3db8ff', w: NHE.w, h: NHE.h, spec: RAY({ spin: 0.8, count: 12, palette: RAINBOW }) },
    { id: 'sk_tiatam_tho', name: 'Tia tâm nhịp thở', color: '#7dd3ff', w: NHE.w, h: NHE.h, spec: RAY({ spin: 0.3, pulse: 0.5, rate: 1.2, opacity: [0.09, 0.2], palette: ['#7dd3ff', '#ffffff', '#4aa8ff'] }) },
    // ---- equalizer (nhịp riêng, thanh ở mép dưới)
    { id: 'sk_eq_xanh', name: 'Equalizer xanh lá', color: '#2dff6a', spec: EQ({ palette: ['#2dff6a', '#7dffa6', '#19c24f'] }) },
    { id: 'sk_eq_cauvong', name: 'Equalizer cầu vồng', color: '#3db8ff', spec: EQ({ count: 50, palette: RAINBOW }) },
    { id: 'sk_eq_hongtim', name: 'Equalizer hồng tím', color: '#ff4dd2', spec: EQ({ rate: 2.9, palette: ['#ff4dd2', '#b44dff', '#ff7ae6'] }) },
    { id: 'sk_eq_dovang', name: 'Equalizer đỏ vàng cao', color: '#ff5a2d', spec: EQ({ count: 36, stretch: 12, rate: 2, palette: ['#ff5a2d', '#ffd02e', '#ff2d2d'] }) },
    // ---- vòng nhịp, gợn sóng
    { id: 'sk_vongnhip_trang', name: 'Vòng nhịp trắng', color: '#ffffff', spec: S('halo', { count: 24, size: [0.05, 0.14], dir: 'none', wobble: 0.02, spin: 0, pulse: 0.6, rate: 1.6, twinkle: 0.4, glow: 0.3, blend: 'add', opacity: [0.5, 1], palette: ['#ffffff', '#dfeaff'] }) },
    { id: 'sk_vongnhip_damau', name: 'Vòng nhịp đa sắc', color: '#ff3db8', spec: S('halo', { count: 30, size: [0.04, 0.13], dir: 'none', wobble: 0.025, spin: 0, pulse: 0.8, rate: 1.1, glow: 0.3, blend: 'add', opacity: [0.55, 1], palette: RAINBOW }) },
    { id: 'sk_gonsong_xanh', name: 'Gợn sóng xanh ngọc', color: '#19e6ff', spec: S('ripple', { count: 18, size: [0.08, 0.2], dir: 'none', wobble: 0.015, spin: 0, pulse: 0.7, rate: 0.8, blend: 'add', opacity: [0.5, 1], palette: ['#19e6ff', '#7af3ff', '#2d9cff'] }) },
    { id: 'sk_gonsong_hongtim', name: 'Gợn sóng hồng tím', color: '#e04dff', spec: S('ripple', { count: 18, size: [0.08, 0.2], dir: 'none', wobble: 0.015, spin: 0, pulse: 0.75, rate: 1, blend: 'add', opacity: [0.5, 1], palette: ['#e04dff', '#ff7ae6', '#8a5cff'] }) }
  ];

  function register(fx, P) {
    if (!fx || typeof fx.register !== 'function' || !P || typeof P.define !== 'function') throw new Error('fx-lot-sankhau: thiếu ytpFx hoặc ytpParticles');
    for (const d of LOT) P.define(fx, { id: d.id, name: d.name, group: GROUP, color: d.color, spec: d.spec, lot: true, w: d.w, h: d.h });
    return LOT.length;
  }
  const api = { GROUP, LOT, register };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else { root.ytpFxLotSanKhau = api; if (root.ytpFx && root.ytpParticles) register(root.ytpFx, root.ytpParticles); }
})(typeof window !== 'undefined' ? window : globalThis);
