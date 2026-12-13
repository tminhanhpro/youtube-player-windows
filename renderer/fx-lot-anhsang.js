'use strict';
/**
 * U11.7a — Lô LED Effect «Ánh sáng» (30 mẫu), tự thiết kế bằng động cơ hạt (renderer/fx-particles.js). Mỗi mẫu = id + tên + màu + bảng thông số (spec), không có mã vẽ riêng.
 * Tất cả là LỚP PHỦ trong suốt chuyển động (≤ 30 khung/giây, trần 300 hạt). Nhóm hiển thị ở bảng LED FX: «Ánh sáng».
 * Mẫu thuộc lô (lot:true) chỉ có trong bảng LED FX / lớp phủ lên Program; chưa vào hộp chọn nền động của clip (U11.12 nối).
 *
 * 30 mẫu: quầng sáng (6) · vệt sáng lướt/rơi/bay (6) · bokeh (5) · lấp lánh (5) · bụi sáng (4) · loé sáng ống kính, tia nắng, vòng sáng (4).
 * Dùng 3 sprite mới của U11.7a (glow, streak, flare) và trường tuỳ chọn `angle` (vệt sáng lướt ngang = 1,57 rad).
 *
 *   ytpFxLotAnhSang.LOT           -> [{ id, name, color, spec }]  (30)
 *   ytpFxLotAnhSang.register(fx, P) -> số mẫu đã đăng ký   (dùng ở trình duyệt VÀ ở main để kiểm id)
 */
(function (root) {
  const GROUP = 'Ánh sáng';
  const S = (sprite, o) => Object.assign({ sprite }, o);
  const RAINBOW = ['#ff5a7a', '#ffb23d', '#ffe83a', '#3dff9a', '#3db8ff', '#b05cff'];
  const H = 1.57;   // xoay sprite dọc thành nằm ngang
  // nền chung theo kiểu: quầng mềm cộng sáng; vệt sáng kéo dài; bokeh nổi; lấp lánh nhấp nháy tại chỗ; bụi nhỏ li ti
  const GLOW = o => S('glow', Object.assign({ count: 16, size: [0.11, 0.22], speed: [0.02, 0.06], dir: 'up', wobble: 0.03, spin: 0, twinkle: 0.3, fade: true, opacity: [0.6, 1], blend: 'add' }, o));
  const STREAK = o => S('streak', Object.assign({ count: 14, size: [0.035, 0.07], stretch: 5, speed: [0.3, 0.7], dir: 'right', angle: H, wobble: 0.004, spin: 0, twinkle: 0.2, opacity: [0.5, 1], blend: 'add' }, o));
  const BOKEH = o => S('bokeh', Object.assign({ count: 36, size: [0.05, 0.12], speed: [0.01, 0.03], dir: 'up', wobble: 0.03, spin: 0, twinkle: 0.5, fade: true, opacity: [0.4, 0.9], blend: 'add' }, o));
  const SPARK = o => S('sparkle', Object.assign({ count: 90, size: [0.016, 0.04], dir: 'none', wobble: 0.012, spin: 0.5, twinkle: 0.9, glow: 0.35, opacity: [0.6, 1], blend: 'add' }, o));
  const DUST = o => S('glow', Object.assign({ count: 120, size: [0.011, 0.026], speed: [0.02, 0.06], dir: 'up', wobble: 0.02, spin: 0, twinkle: 0.6, fade: true, opacity: [0.7, 1], blend: 'add' }, o));
  const LOT = [
    // ---- quầng sáng mềm
    { id: 'as_quang_vang', name: 'Quầng sáng vàng nổi lên', color: '#ffd36b', spec: GLOW({ palette: ['#ffd36b', '#ffe9a8', '#ffb83d'] }) },
    { id: 'as_quang_trang', name: 'Quầng sáng trắng thở', color: '#ffffff', spec: GLOW({ count: 12, size: [0.1, 0.2], dir: 'none', wobble: 0.02, pulse: 0.55, rate: 0.7, fade: false, palette: ['#ffffff', '#e8f1ff'] }) },
    { id: 'as_quang_xanh', name: 'Quầng sáng xanh biển trôi ngang', color: '#3da8ff', spec: GLOW({ dir: 'right', palette: ['#3da8ff', '#7ac8ff', '#1f6fe0'] }) },
    { id: 'as_quang_hong', name: 'Quầng sáng hồng đào rơi nhẹ', color: '#ff8fb1', spec: GLOW({ dir: 'down', palette: ['#ff8fb1', '#ffb3c9', '#ff6b95'] }) },
    { id: 'as_quang_tim', name: 'Quầng sáng tím mơ thở', color: '#a678ff', spec: GLOW({ count: 14, dir: 'none', pulse: 0.5, rate: 0.9, fade: false, palette: ['#a678ff', '#c9a8ff', '#7c4dff'] }) },
    { id: 'as_quang_nhieumau', name: 'Quầng sáng nhiều màu trôi', color: '#3dd5ff', spec: GLOW({ count: 20, dir: 'left', speed: [0.015, 0.045], palette: RAINBOW }) },
    // ---- vệt sáng
    { id: 'as_vet_trang', name: 'Vệt sáng trắng lướt ngang', color: '#e6f0ff', spec: STREAK({ palette: ['#ffffff', '#dfeaff'] }) },
    { id: 'as_vet_vang', name: 'Vệt sáng vàng kim lướt', color: '#ffc84a', spec: STREAK({ count: 12, speed: [0.2, 0.5], opacity: [0.4, 0.9], palette: ['#ffc84a', '#ffe08a', '#f5a623'] }) },
    { id: 'as_vet_xanh', name: 'Vệt sáng xanh băng lướt ngược', color: '#6fd0ff', spec: STREAK({ dir: 'left', size: [0.03, 0.06], stretch: 6, palette: ['#6fd0ff', '#a8e4ff', '#3a9cff'] }) },
    { id: 'as_vet_cheo_hong', name: 'Vệt sáng hồng chéo', color: '#ff6fa8', spec: STREAK({ angle: 0.9, speed: [0.25, 0.55], palette: ['#ff6fa8', '#ff9ec7', '#e0457f'] }) },
    { id: 'as_vet_roi_vang', name: 'Vệt sáng vàng rơi nhanh', color: '#ffdb70', spec: STREAK({ count: 40, size: [0.014, 0.026], stretch: 5, dir: 'down', angle: 0, speed: [0.5, 1], fade: true, opacity: [0.6, 1], palette: ['#ffdb70', '#fff0b0', '#ffc233'] }) },
    { id: 'as_vet_len_cam', name: 'Vệt sáng cam bay lên', color: '#ff9a3d', spec: STREAK({ count: 36, size: [0.014, 0.026], stretch: 5, dir: 'up', angle: 0, speed: [0.3, 0.7], fade: true, opacity: [0.6, 1], palette: ['#ff9a3d', '#ffc27a', '#ff6b2e'] }) },
    // ---- bokeh
    { id: 'as_bokeh_vang', name: 'Bokeh vàng ấm nổi lên', color: '#ffb347', spec: BOKEH({ palette: ['#ffd36b', '#ffb347', '#fff0b0'] }) },
    { id: 'as_bokeh_trang', name: 'Bokeh trắng bay ngang chậm', color: '#f2f6ff', spec: BOKEH({ count: 30, size: [0.06, 0.13], dir: 'right', speed: [0.01, 0.025], palette: ['#ffffff', '#e4eeff', '#cfe0ff'] }) },
    { id: 'as_bokeh_xanh', name: 'Bokeh xanh lam rơi', color: '#3db8ff', spec: BOKEH({ dir: 'down', speed: [0.015, 0.04], palette: ['#3db8ff', '#7adaff', '#2d7bff'] }) },
    { id: 'as_bokeh_hong', name: 'Bokeh hồng pastel to', color: '#ffa6c9', spec: BOKEH({ count: 26, size: [0.08, 0.17], opacity: [0.35, 0.8], palette: ['#ffa6c9', '#ffc9de', '#ff86b4'] }) },
    { id: 'as_bokeh_nhieumau', name: 'Bokeh nhiều màu lấp lánh', color: '#b05cff', spec: BOKEH({ count: 44, dir: 'none', wobble: 0.04, twinkle: 0.85, fade: false, palette: RAINBOW }) },
    // ---- lấp lánh
    { id: 'as_lap_vang', name: 'Lấp lánh vàng kim', color: '#ffd23d', spec: SPARK({ palette: ['#ffd23d', '#ffe98a', '#ffb300'] }) },
    { id: 'as_lap_bac', name: 'Lấp lánh bạc', color: '#d5deee', spec: SPARK({ count: 100, palette: ['#ffffff', '#d5deee', '#a9bbd6'] }) },
    { id: 'as_lap_xanh', name: 'Lấp lánh xanh băng', color: '#7af3ff', spec: SPARK({ twinkle: 0.8, spin: 0.8, palette: ['#7af3ff', '#bff9ff', '#3dc8ff'] }) },
    { id: 'as_lap_hong', name: 'Lấp lánh hồng ngọt', color: '#ff7ad9', spec: SPARK({ count: 80, size: [0.018, 0.04], palette: ['#ff7ad9', '#ffb3ec', '#ff4dc4'] }) },
    { id: 'as_lap_nhieumau', name: 'Sao lấp lánh nhiều màu', color: '#ffe83a', spec: S('star', { count: 70, size: [0.016, 0.038], dir: 'none', wobble: 0.01, spin: 0.7, twinkle: 0.9, glow: 0.4, blend: 'add', opacity: [0.6, 1], palette: RAINBOW }) },
    // ---- bụi sáng
    { id: 'as_bui_vang', name: 'Bụi sáng vàng bay lên', color: '#ffcf4a', spec: DUST({ palette: ['#ffcf4a', '#ffe58a', '#ffb300'] }) },
    { id: 'as_bui_trang', name: 'Bụi sáng trắng trôi ngang', color: '#fafcff', spec: DUST({ count: 110, dir: 'right', speed: [0.015, 0.045], palette: ['#ffffff', '#e8f0ff'] }) },
    { id: 'as_bui_xanh', name: 'Bụi sáng xanh lơ lửng', color: '#4ad8ff', spec: DUST({ count: 100, dir: 'none', wobble: 0.03, twinkle: 0.8, fade: false, palette: ['#4ad8ff', '#9ae9ff', '#2d9cff'] }) },
    { id: 'as_bui_hong', name: 'Bụi sáng hồng rơi chậm', color: '#ff8ad0', spec: DUST({ count: 100, dir: 'down', speed: [0.015, 0.045], palette: ['#ff8ad0', '#ffc2e8', '#ff5cbb'] }) },
    // ---- loé sáng ống kính, tia nắng, vòng sáng
    { id: 'as_flare_vang', name: 'Loé sáng ống kính vàng', color: '#ffc233', spec: S('flare', { count: 10, size: [0.11, 0.2], dir: 'none', wobble: 0.025, spin: 0.3, pulse: 0.6, rate: 0.8, glow: 0.2, opacity: [0.5, 1], blend: 'add', palette: ['#ffc233', '#ffe08a', '#ffa000'] }) },
    { id: 'as_flare_luot', name: 'Loé sáng xanh trắng lướt qua', color: '#9fd0ff', spec: S('flare', { count: 10, size: [0.1, 0.18], dir: 'right', speed: [0.05, 0.12], wobble: 0.015, spin: 0.2, pulse: 0.35, rate: 1, fade: true, opacity: [0.6, 1], blend: 'add', palette: ['#ffffff', '#9fd0ff', '#6fb1ff'] }) },
    { id: 'as_tia_nang', name: 'Tia nắng ấm buổi sớm', color: '#ffe08a', spec: S('ray', { count: 10, size: [0.2, 0.25], zoom: 3.5, dir: 'none', wobble: 0, spin: 0.25, pulse: 0.35, rate: 0.5, row: 'center', opacity: [0.025, 0.06], blend: 'add', palette: ['#fff1c2', '#ffe08a', '#ffd36b'] }) },
    { id: 'as_vong_sang', name: 'Vòng sáng lan toả', color: '#ffe9b0', spec: S('halo', { count: 20, size: [0.04, 0.14], dir: 'none', wobble: 0.02, spin: 0, pulse: 0.7, rate: 1, twinkle: 0.3, glow: 0.4, blend: 'add', opacity: [0.5, 1], palette: ['#ffe9b0', '#fff6d8', '#ffd36b'] }) }
  ];

  function register(fx, P) {
    if (!fx || typeof fx.register !== 'function' || !P || typeof P.define !== 'function') throw new Error('fx-lot-anhsang: thiếu ytpFx hoặc ytpParticles');
    for (const d of LOT) P.define(fx, { id: d.id, name: d.name, group: GROUP, color: d.color, spec: d.spec, lot: true });
    return LOT.length;
  }
  const api = { GROUP, LOT, register };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else { root.ytpFxLotAnhSang = api; if (root.ytpFx && root.ytpParticles) register(root.ytpFx, root.ytpParticles); }
})(typeof window !== 'undefined' ? window : globalThis);
