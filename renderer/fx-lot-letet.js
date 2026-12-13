'use strict';
/**
 * U11.5 — Lô LED Effect «Lễ Tết» (30 mẫu), tự thiết kế bằng động cơ hạt (renderer/fx-particles.js). Mỗi mẫu = id + tên + màu + bảng thông số (spec), không có mã vẽ riêng.
 * Tất cả là LỚP PHỦ trong suốt chuyển động (≤ 30 khung/giây, trần 300 hạt). Nhóm hiển thị ở bảng LED FX: «Lễ Tết».
 * Mẫu thuộc lô (lot:true) chỉ có trong bảng LED FX / lớp phủ lên Program; chưa vào hộp chọn nền động của clip (U11.12 nối).
 *
 *   ytpFxLotLeTet.LOT           -> [{ id, name, color, spec }]  (30)
 *   ytpFxLotLeTet.register(fx, P) -> số mẫu đã đăng ký   (dùng ở trình duyệt VÀ ở main để kiểm id)
 */
(function (root) {
  const GROUP = 'Lễ Tết';
  const S = (sprite, o) => Object.assign({ sprite }, o);
  const LOT = [
    // ---- hoa mai, hoa đào
    { id: 'lt_mai_roi', name: 'Hoa mai vàng rơi', color: '#ffd21f', spec: S('blossom', { count: 60, size: [0.03, 0.055], speed: [0.06, 0.14], dir: 'down', wobble: 0.045, spin: 2, tumble: true, fade: true, glow: 0.2, palette: ['#ffd21f', '#ffe14d', '#f5b800'] }) },
    { id: 'lt_mai_gio', name: 'Mai vàng bay trong gió', color: '#ffd84a', spec: S('blossom', { count: 70, size: [0.025, 0.05], speed: [0.06, 0.12], dir: 'left', wobble: 0.06, spin: 2.4, tumble: true, opacity: [0.75, 1], palette: ['#ffd84a', '#ffe680', '#f2b705'] }) },
    { id: 'lt_mai_lunglinh', name: 'Mai vàng lung linh', color: '#ffcf33', spec: S('blossom', { count: 40, size: [0.03, 0.06], speed: [0.01, 0.025], dir: 'none', wobble: 0.03, spin: 0.5, twinkle: 0.6, glow: 0.55, blend: 'add', fade: true, opacity: [0.6, 1], palette: ['#ffcf33', '#ffe27a'] }) },
    { id: 'lt_dao_roi', name: 'Hoa đào hồng rơi', color: '#ff8fb1', spec: S('blossom', { count: 66, size: [0.028, 0.052], speed: [0.06, 0.13], dir: 'down', wobble: 0.05, spin: 2, tumble: true, fade: true, palette: ['#ff8fb1', '#ffb3c9', '#f56c96'] }) },
    { id: 'lt_dao_gio', name: 'Đào bay ngang', color: '#ff9ab8', spec: S('blossom', { count: 72, size: [0.022, 0.045], speed: [0.06, 0.12], dir: 'right', wobble: 0.055, spin: 2.6, tumble: true, opacity: [0.7, 1], palette: ['#ff9ab8', '#ffc2d4', '#f77ea4'] }) },
    { id: 'lt_dao_canh', name: 'Mưa cánh đào', color: '#ffa8c2', spec: S('petal', { count: 90, size: [0.02, 0.04], speed: [0.09, 0.18], dir: 'down', gravity: 0.1, wobble: 0.04, spin: 2.2, tumble: true, fade: true, palette: ['#ffa8c2', '#ffc9d8', '#ff86aa'] }) },
    // ---- pháo giấy đỏ vàng
    { id: 'lt_phaogiay_dovang', name: 'Pháo giấy đỏ vàng', color: '#e5322d', spec: S('confetti', { count: 150, size: [0.012, 0.026], speed: [0.18, 0.32], dir: 'down', gravity: 0.25, wobble: 0.03, spin: 6, tumble: true, opacity: [0.85, 1], palette: ['#e5322d', '#ffd54f', '#c41f1f', '#ffe58a'] }) },
    { id: 'lt_phaogiay_vangkim', name: 'Pháo giấy vàng kim', color: '#ffd54f', spec: S('confetti', { count: 140, size: [0.012, 0.024], speed: [0.15, 0.28], dir: 'down', gravity: 0.2, wobble: 0.03, spin: 5.5, tumble: true, glow: 0.2, palette: ['#ffd54f', '#f5b942', '#ffe9a8', '#e8b030'] }) },
    { id: 'lt_phaogiay_sao', name: 'Pháo giấy sao đỏ vàng', color: '#ff4d3a', spec: S('star', { count: 110, size: [0.018, 0.036], speed: [0.14, 0.26], dir: 'down', gravity: 0.2, wobble: 0.03, spin: 5, tumble: true, twinkle: 0.3, palette: ['#ff4d3a', '#ffd54f', '#ff8a3a', '#ffe58a'] }) },
    // ---- đèn lồng
    { id: 'lt_denlong_do', name: 'Đèn lồng đỏ bay lên', color: '#e5322d', spec: S('lantern', { count: 26, size: [0.04, 0.075], speed: [0.03, 0.07], dir: 'up', wobble: 0.03, spin: 0, glow: 0.55, fade: true, palette: ['#e5322d', '#ff4b3a', '#c41f1f'] }) },
    { id: 'lt_denlong_vang', name: 'Đèn lồng vàng lơ lửng', color: '#ffc13d', spec: S('lantern', { count: 22, size: [0.045, 0.08], speed: [0.008, 0.02], dir: 'none', wobble: 0.03, spin: 0, twinkle: 0.4, glow: 0.65, fade: true, palette: ['#ffc13d', '#ffd873', '#f5a623'] }) },
    { id: 'lt_denlong_mua', name: 'Mưa đèn lồng đỏ vàng', color: '#ff5a3c', spec: S('lantern', { count: 34, size: [0.03, 0.055], speed: [0.06, 0.12], dir: 'down', gravity: 0.1, wobble: 0.035, spin: 0.6, glow: 0.4, fade: true, palette: ['#ff5a3c', '#ffc13d', '#e5322d'] }) },
    // ---- bao lì xì, xu vàng
    { id: 'lt_lixi_roi', name: 'Bao lì xì rơi', color: '#d9261c', spec: S('envelope', { count: 36, size: [0.035, 0.065], speed: [0.07, 0.15], dir: 'down', gravity: 0.1, wobble: 0.04, spin: 1.8, tumble: true, fade: true, palette: ['#d9261c', '#ff3b2f', '#b81d15'] }) },
    { id: 'lt_lixi_bay', name: 'Bao lì xì bay lên', color: '#ef3a2d', spec: S('envelope', { count: 30, size: [0.035, 0.06], speed: [0.05, 0.11], dir: 'up', wobble: 0.04, spin: 1, glow: 0.3, fade: true, palette: ['#ef3a2d', '#ff6a4d', '#d9261c'] }) },
    { id: 'lt_xu_vang_roi', name: 'Mưa xu vàng', color: '#f5c542', spec: S('coin', { count: 70, size: [0.02, 0.04], speed: [0.12, 0.24], dir: 'down', gravity: 0.2, wobble: 0.025, spin: 4, tumble: true, glow: 0.25, palette: ['#f5c542', '#ffd96a', '#e0a82e'] }) },
    { id: 'lt_xu_lapla', name: 'Xu vàng lấp lánh', color: '#ffd96a', spec: S('coin', { count: 46, size: [0.022, 0.045], speed: [0.01, 0.03], dir: 'none', wobble: 0.03, spin: 1.5, tumble: true, twinkle: 0.7, glow: 0.5, blend: 'add', palette: ['#ffd96a', '#f5c542'] }) },
    // ---- vòng nhịp đỏ vàng
    { id: 'lt_vong_do', name: 'Vòng sáng đỏ', color: '#ff2d2d', spec: S('halo', { count: 30, size: [0.04, 0.12], speed: [0.005, 0.015], dir: 'none', wobble: 0.025, spin: 0, twinkle: 0.8, glow: 0.4, blend: 'add', opacity: [0.5, 1], palette: ['#ff2d2d', '#ff6a3d'] }) },
    { id: 'lt_vong_vang', name: 'Vòng nhịp vàng', color: '#ffd02e', spec: S('halo', { count: 30, size: [0.04, 0.12], speed: [0.005, 0.015], dir: 'none', wobble: 0.025, spin: 0, twinkle: 0.9, glow: 0.45, blend: 'add', opacity: [0.5, 1], palette: ['#ffd02e', '#ffe680'] }) },
    { id: 'lt_vong_dovang', name: 'Vòng nhịp đỏ vàng bay lên', color: '#ff5a2d', spec: S('halo', { count: 44, size: [0.03, 0.1], speed: [0.04, 0.1], dir: 'up', wobble: 0.03, spin: 0, twinkle: 0.6, glow: 0.35, blend: 'add', fade: true, opacity: [0.55, 1], palette: ['#ff2d2d', '#ffd02e', '#ff8a2d'] }) },
    // ---- trăng rằm, Trung thu
    { id: 'lt_trang_ram', name: 'Trăng rằm lơ lửng', color: '#fff2b8', spec: S('moon', { count: 18, size: [0.04, 0.1], speed: [0.004, 0.01], dir: 'none', wobble: 0.02, spin: 0, twinkle: 0.25, glow: 0.7, blend: 'add', opacity: [0.6, 1], palette: ['#fff2b8', '#ffe58a'] }) },
    { id: 'lt_trang_bay', name: 'Trăng vàng bay lên', color: '#ffe9a0', spec: S('moon', { count: 18, size: [0.035, 0.08], speed: [0.03, 0.07], dir: 'up', wobble: 0.03, spin: 0.3, glow: 0.55, fade: true, palette: ['#ffe9a0', '#fff4c8', '#ffd95e'] }) },
    { id: 'lt_sao_trungthu', name: 'Sao đêm trăng rằm', color: '#fff0a8', spec: S('star', { count: 60, size: [0.012, 0.032], speed: [0.005, 0.015], dir: 'none', wobble: 0.02, spin: 0.6, twinkle: 0.9, glow: 0.5, blend: 'add', palette: ['#fff0a8', '#ffffff', '#ffe27a'] }) },
    { id: 'lt_denlong_trungthu', name: 'Đèn lồng Trung thu', color: '#ffb338', spec: S('lantern', { count: 28, size: [0.04, 0.07], speed: [0.02, 0.05], dir: 'up', wobble: 0.04, spin: 0.2, glow: 0.6, fade: true, palette: ['#ffb338', '#ff6f3c', '#ffd873', '#e5322d'] }) },
    // ---- Giáng sinh
    { id: 'lt_tuyet_noel', name: 'Tuyết Giáng sinh', color: '#ffffff', spec: S('snow', { count: 100, size: [0.018, 0.042], speed: [0.04, 0.1], dir: 'down', wobble: 0.05, spin: 1.5, glow: 0.3, opacity: [0.7, 1], palette: ['#ffffff', '#dff1ff', '#f2f8ff'] }) },
    { id: 'lt_tuyet_gio', name: 'Bão tuyết bay ngang', color: '#e8f4ff', spec: S('snow', { count: 130, size: [0.015, 0.035], speed: [0.1, 0.2], dir: 'left', wobble: 0.04, spin: 2.5, opacity: [0.6, 1], palette: ['#e8f4ff', '#ffffff', '#cfe6ff'] }) },
    { id: 'lt_chuong_noel', name: 'Chuông Giáng sinh rơi', color: '#e5322d', spec: S('bell', { count: 30, size: [0.035, 0.065], speed: [0.06, 0.12], dir: 'down', wobble: 0.05, spin: 0.6, glow: 0.3, fade: true, palette: ['#e5322d', '#ffd54f', '#1f9d55', '#ffffff'] }) },
    { id: 'lt_hopqua_noel', name: 'Hộp quà rơi', color: '#d9261c', spec: S('gift', { count: 32, size: [0.035, 0.065], speed: [0.07, 0.14], dir: 'down', gravity: 0.1, wobble: 0.04, spin: 1.6, tumble: true, fade: true, palette: ['#d9261c', '#1f9d55', '#2f7fe0', '#ffb300'] }) },
    { id: 'lt_sao_noel', name: 'Sao Giáng sinh lấp lánh', color: '#ffe27a', spec: S('star', { count: 50, size: [0.02, 0.045], speed: [0.01, 0.03], dir: 'none', wobble: 0.025, spin: 0.8, twinkle: 0.7, glow: 0.6, blend: 'add', palette: ['#ffe27a', '#ffffff', '#ff6a5a', '#7ddc9a'] }) },
    // ---- giao thừa
    { id: 'lt_phao_giaothua', name: 'Pháo giao thừa rơi', color: '#e5322d', spec: S('firecracker', { count: 30, size: [0.03, 0.055], speed: [0.1, 0.2], dir: 'down', gravity: 0.15, wobble: 0.03, spin: 3, tumble: true, fade: true, palette: ['#e5322d', '#ff4b3a', '#c41f1f'] }) },
    { id: 'lt_kimtuyen_giaothua', name: 'Kim tuyến giao thừa', color: '#ffc83a', spec: S('glitter', { count: 150, size: [0.01, 0.024], speed: [0.04, 0.1], dir: 'up', wobble: 0.04, spin: 4, tumble: true, twinkle: 0.8, glow: 0.45, blend: 'add', palette: ['#ffc83a', '#ff4d3a', '#ffe9a8', '#ff8a2d'] }) }
  ];

  function register(fx, P) {
    if (!fx || typeof fx.register !== 'function' || !P || typeof P.define !== 'function') throw new Error('fx-lot-letet: thiếu ytpFx hoặc ytpParticles');
    for (const d of LOT) P.define(fx, { id: d.id, name: d.name, group: GROUP, color: d.color, spec: d.spec, lot: true });
    return LOT.length;
  }
  const api = { GROUP, LOT, register };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else { root.ytpFxLotLeTet = api; if (root.ytpFx && root.ytpParticles) register(root.ytpFx, root.ytpParticles); }
})(typeof window !== 'undefined' ? window : globalThis);
