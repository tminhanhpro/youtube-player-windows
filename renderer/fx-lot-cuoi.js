'use strict';
/**
 * U11.4 — Lô LED Effect «Cưới» (30 mẫu), tự thiết kế bằng động cơ hạt (renderer/fx-particles.js). Mỗi mẫu = id + tên + màu + bảng thông số (spec), không có mã vẽ riêng.
 * Tất cả là LỚP PHỦ trong suốt chuyển động (≤ 30 khung/giây, trần 300 hạt). Nhóm hiển thị ở bảng LED FX: «Cưới».
 * Mẫu thuộc lô (lot:true) chỉ có trong bảng LED FX / lớp phủ lên Program; chưa vào hộp chọn nền động của clip (U11.12 nối).
 *
 *   ytpFxLotCuoi.LOT           -> [{ id, name, color, spec }]  (30)
 *   ytpFxLotCuoi.register(fx, P) -> số mẫu đã đăng ký   (fx = ytpFx / fx-gen, P = ytpParticles / fx-particles; dùng ở trình duyệt VÀ ở main để kiểm id)
 * Trình duyệt: nạp sau fx-gen.js + fx-particles.js là tự đăng ký. Trong node: require rồi gọi register.
 */
(function (root) {
  const GROUP = 'Cưới';
  const S = (sprite, o) => Object.assign({ sprite }, o);
  const LOT = [
    // ---- cánh hoa
    { id: 'cw_canhhoa_hong', name: 'Cánh hoa hồng phấn', color: '#f4a3b8', spec: S('petal', { count: 70, size: [0.025, 0.045], speed: [0.06, 0.14], dir: 'down', wobble: 0.045, spin: 2, tumble: true, fade: true, opacity: [0.8, 1], palette: ['#f4a3b8', '#f8c4d2', '#ec8aa5'] }) },
    { id: 'cw_canhhoa_trang', name: 'Cánh hoa trắng', color: '#ffffff', spec: S('petal', { count: 64, size: [0.025, 0.045], speed: [0.05, 0.12], dir: 'down', wobble: 0.04, spin: 1.8, tumble: true, fade: true, glow: 0.25, opacity: [0.75, 1], palette: ['#ffffff', '#f6f1ea', '#fdeef2'] }) },
    { id: 'cw_anhdao_ngang', name: 'Anh đào bay ngang', color: '#ffc1d3', spec: S('petal', { count: 80, size: [0.02, 0.04], speed: [0.05, 0.1], dir: 'left', wobble: 0.06, spin: 2.5, tumble: true, opacity: [0.7, 1], palette: ['#ffc1d3', '#ffd9e4', '#f7a8c0'] }) },
    { id: 'cw_canhhoa_do', name: 'Cánh hoa đỏ nhung', color: '#b3122a', spec: S('petal', { count: 56, size: [0.03, 0.055], speed: [0.07, 0.15], dir: 'down', gravity: 0.1, wobble: 0.035, spin: 1.6, tumble: true, fade: true, palette: ['#b3122a', '#8f0d22', '#d1243f'] }) },
    { id: 'cw_canhhoa_champagne', name: 'Cánh hoa champagne', color: '#f1dcae', spec: S('petal', { count: 60, size: [0.025, 0.045], speed: [0.05, 0.11], dir: 'down', wobble: 0.05, spin: 1.4, tumble: true, fade: true, glow: 0.3, palette: ['#f1dcae', '#e8c98a', '#fbeccb'] }) },
    // ---- trái tim
    { id: 'cw_tim_bay_len', name: 'Tim hồng bay lên', color: '#ff6b9d', spec: S('heart', { count: 45, size: [0.03, 0.06], speed: [0.05, 0.12], dir: 'up', wobble: 0.04, spin: 0.6, fade: true, opacity: [0.6, 0.95], palette: ['#ff6b9d', '#ff8fb8', '#ff4d8d'] }) },
    { id: 'cw_mua_tim_do', name: 'Mưa tim đỏ', color: '#e63950', spec: S('heart', { count: 60, size: [0.025, 0.05], speed: [0.08, 0.16], dir: 'down', gravity: 0.15, wobble: 0.03, spin: 1.2, fade: true, palette: ['#e63950', '#ff5a6e', '#c91f3a'] }) },
    { id: 'cw_tim_lo_lung', name: 'Tim lơ lửng lấp lánh', color: '#c9a7ff', spec: S('heart', { count: 40, size: [0.025, 0.05], speed: [0.01, 0.03], dir: 'none', wobble: 0.03, spin: 0.5, twinkle: 0.6, glow: 0.5, fade: true, opacity: [0.6, 1], palette: ['#c9a7ff', '#ffb3d9', '#a8c5ff'] }) },
    { id: 'cw_tim_vang', name: 'Tim vàng ánh kim', color: '#ffd36b', spec: S('heart', { count: 42, size: [0.025, 0.05], speed: [0.04, 0.1], dir: 'up', wobble: 0.035, spin: 0.7, fade: true, glow: 0.7, blend: 'add', opacity: [0.55, 0.95], palette: ['#ffd36b', '#ffe29a', '#f5b942'] }) },
    { id: 'cw_tim_doi_mau', name: 'Tim hồng – đỏ – trắng', color: '#ff4d8d', spec: S('heart', { count: 70, size: [0.022, 0.05], speed: [0.06, 0.14], dir: 'up', wobble: 0.045, spin: 0.8, fade: true, opacity: [0.7, 1], palette: ['#ff4d8d', '#e63950', '#ffffff', '#ffb3c9'] }) },
    // ---- nhẫn, chuông
    { id: 'cw_nhan_roi', name: 'Nhẫn vàng rơi', color: '#f2d27a', spec: S('ring', { count: 24, size: [0.04, 0.07], speed: [0.06, 0.12], dir: 'down', wobble: 0.03, spin: 1.5, glow: 0.4, fade: true, palette: ['#f2d27a', '#ffe9a8'] }) },
    { id: 'cw_nhan_lo_lung', name: 'Nhẫn lơ lửng', color: '#f2d27a', spec: S('ring', { count: 18, size: [0.04, 0.075], speed: [0.01, 0.02], dir: 'none', wobble: 0.03, spin: 0.4, twinkle: 0.5, glow: 0.6, fade: true, palette: ['#f2d27a', '#d9e8ff'] }) },
    { id: 'cw_chuong_cuoi', name: 'Chuông cưới rơi', color: '#f3d17a', spec: S('bell', { count: 26, size: [0.04, 0.07], speed: [0.06, 0.12], dir: 'down', wobble: 0.05, spin: 0.5, glow: 0.35, fade: true, palette: ['#f3d17a', '#e8bf5a', '#fbe6a6'] }) },
    { id: 'cw_chuong_bac', name: 'Chuông bạc bay lên', color: '#dfe6ee', spec: S('bell', { count: 22, size: [0.04, 0.065], speed: [0.04, 0.09], dir: 'up', wobble: 0.04, spin: 0.4, glow: 0.3, fade: true, palette: ['#dfe6ee', '#c8d3e0', '#f2f6fa'] }) },
    // ---- bướm
    { id: 'cw_buom_hong', name: 'Bướm hồng', color: '#ff8fb8', spec: S('butterfly', { count: 28, size: [0.04, 0.07], speed: [0.05, 0.1], dir: 'up', wobble: 0.07, spin: 0.4, tumble: true, fade: true, palette: ['#ff8fb8', '#ffb3d1', '#f56fa3'] }) },
    { id: 'cw_buom_vang', name: 'Bướm vàng', color: '#ffc94d', spec: S('butterfly', { count: 26, size: [0.04, 0.07], speed: [0.05, 0.1], dir: 'right', wobble: 0.07, spin: 0.4, tumble: true, palette: ['#ffc94d', '#ffe08a', '#f5a623'] }) },
    { id: 'cw_buom_xanh', name: 'Bướm xanh', color: '#6ec1ff', spec: S('butterfly', { count: 26, size: [0.04, 0.07], speed: [0.05, 0.1], dir: 'left', wobble: 0.07, spin: 0.4, tumble: true, palette: ['#6ec1ff', '#a6dcff', '#4aa3e8'] }) },
    // ---- đèn lồng
    { id: 'cw_denlong_giay', name: 'Đèn lồng giấy bay lên', color: '#ffb35a', spec: S('lantern', { count: 24, size: [0.04, 0.07], speed: [0.03, 0.07], dir: 'up', wobble: 0.03, spin: 0, glow: 0.5, fade: true, opacity: [0.8, 1], palette: ['#ffb35a', '#ffc77d', '#ff9d3a'] }) },
    { id: 'cw_denlong_do', name: 'Đèn lồng đỏ cưới', color: '#e5322d', spec: S('lantern', { count: 22, size: [0.04, 0.07], speed: [0.03, 0.07], dir: 'up', wobble: 0.03, spin: 0, glow: 0.45, fade: true, palette: ['#e5322d', '#ff5a3c', '#c41f1f'] }) },
    // ---- bụi sáng, sao, bokeh
    { id: 'cw_bui_vang', name: 'Bụi vàng lấp lánh', color: '#ffd77a', spec: S('glitter', { count: 150, size: [0.008, 0.02], speed: [0.02, 0.06], dir: 'down', wobble: 0.03, spin: 3, tumble: true, twinkle: 0.8, glow: 0.4, blend: 'add', palette: ['#ffd77a', '#ffe9b0', '#f5b942'] }) },
    { id: 'cw_bui_sao_bac', name: 'Bụi sao bạc', color: '#e6eefc', spec: S('sparkle', { count: 90, size: [0.01, 0.03], speed: [0.005, 0.015], dir: 'none', wobble: 0.02, spin: 0.6, twinkle: 0.9, glow: 0.5, blend: 'add', fade: true, palette: ['#e6eefc', '#ffffff', '#cfe0ff'] }) },
    { id: 'cw_sao_vang_roi', name: 'Sao vàng rơi', color: '#ffd54f', spec: S('star', { count: 40, size: [0.02, 0.04], speed: [0.07, 0.15], dir: 'down', wobble: 0.025, spin: 2, twinkle: 0.4, glow: 0.5, fade: true, palette: ['#ffd54f', '#ffe382', '#ffc107'] }) },
    { id: 'cw_bokeh_vang', name: 'Bokeh vàng ấm', color: '#ffcf70', spec: S('bokeh', { count: 36, size: [0.05, 0.14], speed: [0.01, 0.04], dir: 'up', wobble: 0.02, spin: 0, twinkle: 0.5, blend: 'add', opacity: [0.3, 0.7], palette: ['#ffcf70', '#ffe2a0', '#ffb347'] }) },
    { id: 'cw_bokeh_hong', name: 'Bokeh hồng', color: '#ff9fc0', spec: S('bokeh', { count: 30, size: [0.06, 0.15], speed: [0.005, 0.015], dir: 'none', wobble: 0.025, spin: 0, twinkle: 0.7, blend: 'screen', opacity: [0.3, 0.7], palette: ['#ff9fc0', '#ffc2d6', '#ff7aa8'] }) },
    // ---- bong bóng
    { id: 'cw_bongbong_xaphong', name: 'Bong bóng xà phòng', color: '#bfe6ff', spec: S('bubble', { count: 36, size: [0.025, 0.07], speed: [0.04, 0.1], dir: 'up', wobble: 0.05, spin: 0, fade: true, opacity: [0.5, 0.9], palette: ['#bfe6ff', '#ffd0f0', '#d4ffe6'] }) },
    { id: 'cw_gon_bongbong', name: 'Gợn bong bóng', color: '#ffd0e6', spec: S('bubble', { count: 40, size: [0.03, 0.08], speed: [0.005, 0.012], dir: 'none', wobble: 0.04, spin: 0, twinkle: 0.8, fade: true, opacity: [0.4, 0.9], palette: ['#ffd0e6', '#d0e6ff', '#fff2c8'] }) },
    // ---- pháo giấy
    { id: 'cw_phaogiay_tim', name: 'Pháo giấy tim', color: '#ff4d8d', spec: S('heart', { count: 140, size: [0.02, 0.04], speed: [0.15, 0.3], dir: 'down', gravity: 0.3, wobble: 0.03, spin: 5, tumble: true, opacity: [0.85, 1], palette: ['#ff4d8d', '#e63950', '#ffd54f', '#ffffff', '#b18cff'] }) },
    { id: 'cw_phaogiay_kimtuyen', name: 'Pháo giấy kim tuyến', color: '#ffd54f', spec: S('confetti', { count: 150, size: [0.012, 0.026], speed: [0.18, 0.32], dir: 'down', gravity: 0.25, wobble: 0.03, spin: 6, tumble: true, opacity: [0.85, 1], palette: ['#ffd54f', '#f7b7c8', '#ffffff', '#f1dcae', '#e8c98a'] }) },
    // ---- hoa
    { id: 'cw_hoa_sen', name: 'Hoa sen nổi', color: '#ff9ec2', spec: S('lotus', { count: 20, size: [0.05, 0.1], speed: [0.02, 0.05], dir: 'up', wobble: 0.03, spin: 0, glow: 0.3, fade: true, palette: ['#ff9ec2', '#ffc2d8', '#f77fa9'] }) },
    { id: 'cw_hoa_nam_canh', name: 'Hoa năm cánh rơi', color: '#ffd1dc', spec: S('flower', { count: 55, size: [0.03, 0.055], speed: [0.05, 0.12], dir: 'down', wobble: 0.05, spin: 2, tumble: true, fade: true, palette: ['#ffd1dc', '#ffffff', '#ffd9c0', '#f7a8c0'] }) }
  ];

  function register(fx, P) {
    if (!fx || typeof fx.register !== 'function' || !P || typeof P.define !== 'function') throw new Error('fx-lot-cuoi: thiếu ytpFx hoặc ytpParticles');
    for (const d of LOT) P.define(fx, { id: d.id, name: d.name, group: GROUP, color: d.color, spec: d.spec, lot: true });
    return LOT.length;
  }
  const api = { GROUP, LOT, register };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else { root.ytpFxLotCuoi = api; if (root.ytpFx && root.ytpParticles) register(root.ytpFx, root.ytpParticles); }
})(typeof window !== 'undefined' ? window : globalThis);
