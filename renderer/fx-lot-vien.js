'use strict';
/**
 * U11.9 — Lô «LED viền» (30 mẫu), tự thiết kế bằng động cơ viền (renderer/fx-border.js). Mỗi mẫu = id + tên + nhóm + màu + bảng thông số (spec), không có mã vẽ riêng.
 * Tất cả là LỚP PHỦ trong suốt chuyển động, chỉ vẽ viền quanh mép khung Output; nằm ở tab «LED viền» của bảng LED FX và chạy CÙNG LÚC với một mẫu LED Effect.
 * Mẫu thuộc lô chỉ có trong bảng LED FX / lớp phủ viền lên Program; không vào hộp nền động của clip.
 *
 * 30 mẫu: đuổi đèn (5) · sao chổi (3) · chia hai chiều (3) · thở (4) · góc loé (3) · viền sáng (3) · chuyển màu (3) · đèn chạy (2) · đèn dây (3) · sóng (1).
 * Nhịp thở/loé/nhấp nháy ≤ 2 lần/giây (trần của động cơ) — không chớp gắt. Không nghe âm thanh, không bám BPM.
 *
 *   ytpFxLotVien.LOT              -> [{ id, name, group, color, spec }]  (30)
 *   ytpFxLotVien.register(fx, B)  -> số mẫu đã đăng ký   (dùng ở trình duyệt VÀ ở main để kiểm id)
 */
(function (root) {
  const M = (mode, o) => Object.assign({ mode }, o);
  const GOLD = ['#ffcf6b', '#ffb23d'], PINK = ['#ff6fae', '#ff9ccb'], WHITE = ['#ffffff', '#cfe6ff'], WARM = ['#fff0c8', '#ffd98a'];
  const LOT = [
    // ---- đuổi đèn
    { id: 'vn_dui_vang', name: 'Đuổi đèn vàng ấm', group: 'Cưới', color: '#ffcf6b', spec: M('chase', { count: 6, len: 0.4, speed: 0.22, thick: 0.03, glow: 0.6, palette: GOLD }) },
    { id: 'vn_dui_trang', name: 'Đuổi đèn trắng lấp lánh', group: 'Cưới', color: '#ffffff', spec: M('chase', { count: 14, len: 0.3, speed: 0.3, thick: 0.024, glow: 0.5, palette: WHITE }) },
    { id: 'vn_dui_hong', name: 'Đuổi đèn hồng', group: 'Cưới', color: '#ff6fae', spec: M('chase', { count: 8, len: 0.45, speed: 0.26, dir: 'ccw', thick: 0.03, glow: 0.6, palette: PINK }) },
    { id: 'vn_dui_dovang', name: 'Đuổi đèn đỏ vàng xen kẽ', group: 'Lễ Tết', color: '#ff2a2a', spec: M('chase', { count: 10, len: 0.5, speed: 0.28, thick: 0.034, glow: 0.5, palette: ['#ff2a2a', '#ffd23d'] }) },
    { id: 'vn_dui_xanh', name: 'Đuổi đèn xanh neon', group: 'Công nghệ', color: '#35e0ff', spec: M('chase', { count: 5, len: 0.28, speed: 0.4, thick: 0.026, glow: 0.7, palette: ['#35e0ff', '#2f86ff'] }) },
    // ---- sao chổi
    { id: 'vn_choi_lam', name: 'Sao chổi lam chạy quanh', group: 'Sân khấu', color: '#35e0ff', spec: M('comet', { count: 2, len: 0.8, speed: 0.35, thick: 0.034, glow: 0.7, palette: ['#35e0ff', '#7ab8ff'] }) },
    { id: 'vn_choi_hong', name: 'Sao chổi hồng ngược chiều', group: 'Sân khấu', color: '#ff2fa0', spec: M('comet', { count: 3, len: 0.7, speed: 0.3, dir: 'ccw', thick: 0.034, glow: 0.7, palette: ['#ff2fa0', '#ff8fd0'] }) },
    { id: 'vn_choi_kim', name: 'Sao chổi vàng kim', group: 'Lễ Tết', color: '#ffc83d', spec: M('comet', { count: 1, len: 0.9, speed: 0.22, thick: 0.038, glow: 0.8, palette: ['#ffc83d', '#fff0a8'] }) },
    // ---- chia hai chiều
    { id: 'vn_chia_tim', name: 'Hai tia tím hồng gặp nhau', group: 'Sân khấu', color: '#9a5cff', spec: M('split', { count: 2, len: 0.6, speed: 0.3, thick: 0.032, glow: 0.7, palette: ['#9a5cff', '#ff2fa0'] }) },
    { id: 'vn_chia_cam', name: 'Hai tia cam đỏ ôm khung', group: 'Lễ Tết', color: '#ff7a2a', spec: M('split', { count: 3, len: 0.5, speed: 0.34, thick: 0.03, glow: 0.6, palette: ['#ff7a2a', '#ff3d3d'] }) },
    { id: 'vn_chia_luc', name: 'Hai tia xanh lá chạy xuống', group: 'Thiên nhiên', color: '#3dff9a', spec: M('split', { count: 2, len: 0.55, speed: 0.26, thick: 0.03, glow: 0.6, palette: ['#3dff9a', '#b8ff6b'] }) },
    // ---- thở
    { id: 'vn_tho_vang', name: 'Viền thở vàng ấm', group: 'Cưới', color: '#ffcf6b', spec: M('breathe', { rate: 0.35, depth: 0.7, thick: 0.034, glow: 0.8, palette: GOLD }) },
    { id: 'vn_tho_hong', name: 'Viền thở hồng phấn', group: 'Cưới', color: '#ff9ccb', spec: M('breathe', { rate: 0.4, depth: 0.65, thick: 0.034, glow: 0.8, palette: ['#ff9ccb', '#ffb8d9'] }) },
    { id: 'vn_tho_lo', name: 'Viền thở xanh lơ', group: 'Ánh sáng', color: '#6fd8ff', spec: M('breathe', { rate: 0.3, depth: 0.7, thick: 0.034, glow: 0.8, palette: ['#6fd8ff', '#9ae7ff'] }) },
    { id: 'vn_tho_trang', name: 'Viền thở trắng ấm', group: 'Ánh sáng', color: '#fff0c8', spec: M('breathe', { rate: 0.5, depth: 0.55, thick: 0.03, glow: 0.7, palette: WARM }) },
    // ---- góc loé
    { id: 'vn_goc_vang', name: 'Bốn góc loé vàng', group: 'Cưới', color: '#ffd36b', spec: M('corner', { rate: 0.6, depth: 0.8, len: 1, thick: 0.034, glow: 0.8, palette: ['#ffd36b', '#fff0a8'] }) },
    { id: 'vn_goc_tim', name: 'Bốn góc loé tím hồng', group: 'Vui nhộn', color: '#c05cff', spec: M('corner', { rate: 0.8, depth: 0.8, len: 1, thick: 0.034, glow: 0.8, palette: ['#c05cff', '#ff5cc8'] }) },
    { id: 'vn_goc_xanh', name: 'Bốn góc loé xanh điện', group: 'Công nghệ', color: '#3de0ff', spec: M('corner', { rate: 1, depth: 0.85, len: 0.9, thick: 0.03, glow: 0.8, palette: ['#3de0ff', '#7affd9'] }) },
    // ---- viền sáng
    { id: 'vn_sang_vang', name: 'Viền vàng ấm', group: 'Ánh sáng', color: '#ffb84d', spec: M('solid', { speed: 0.05, depth: 0.5, thick: 0.03, glow: 0.7, palette: ['#ffb84d', '#ffd98a'] }) },
    { id: 'vn_sang_hong', name: 'Viền hồng', group: 'Cưới', color: '#ff5fa2', spec: M('solid', { speed: 0.05, depth: 0.5, thick: 0.03, glow: 0.7, palette: ['#ff5fa2', '#ff9ccb'] }) },
    { id: 'vn_sang_lanh', name: 'Viền trắng lạnh', group: 'Ánh sáng', color: '#dff0ff', spec: M('solid', { speed: 0.06, depth: 0.6, thick: 0.026, glow: 0.6, palette: ['#dff0ff', '#ffffff'] }) },
    // ---- chuyển màu
    { id: 'vn_chay_cauvong', name: 'Dải cầu vồng chảy quanh', group: 'Vui nhộn', color: '#ff4d4d', spec: M('flow', { count: 1, speed: 0.12, thick: 0.034, glow: 0.6, palette: ['#ff4d4d', '#ffb23d', '#ffe83a', '#3dff9a', '#35a8ff', '#c05cff'] }) },
    { id: 'vn_chay_hoanghon', name: 'Dải hoàng hôn chảy quanh', group: 'Thiên nhiên', color: '#ff7a3d', spec: M('flow', { count: 1, speed: 0.1, thick: 0.034, glow: 0.7, palette: ['#ff7a3d', '#ff3d7a', '#8a3dff', '#ffb23d'] }) },
    { id: 'vn_chay_daiduong', name: 'Dải đại dương chảy quanh', group: 'Thiên nhiên', color: '#2f86ff', spec: M('flow', { count: 2, speed: 0.08, dir: 'ccw', thick: 0.034, glow: 0.7, palette: ['#2f86ff', '#35e0ff', '#3dffb8'] }) },
    // ---- đèn chạy
    { id: 'vn_vach_vang', name: 'Đèn chạy vàng', group: 'Lễ Tết', color: '#ffd23d', spec: M('dash', { count: 32, len: 0.5, speed: 0.2, thick: 0.026, glow: 0.4, palette: ['#ffd23d'] }) },
    { id: 'vn_vach_sankhau', name: 'Đèn chạy sân khấu hồng xanh', group: 'Sân khấu', color: '#ff2fa0', spec: M('dash', { count: 40, len: 0.5, speed: 0.3, thick: 0.026, glow: 0.4, palette: ['#ff2fa0', '#35e0ff'] }) },
    // ---- đèn dây
    { id: 'vn_day_vang', name: 'Đèn dây vàng ấm nhấp nháy', group: 'Lễ Tết', color: '#ffc04d', spec: M('twinkle', { count: 30, len: 0.45, rate: 0.9, depth: 0.8, thick: 0.03, glow: 0.7, palette: ['#ffc04d'] }) },
    { id: 'vn_day_mau', name: 'Đèn dây nhiều màu', group: 'Vui nhộn', color: '#ff4d6d', spec: M('twinkle', { count: 28, len: 0.45, rate: 1, depth: 0.8, thick: 0.03, glow: 0.7, palette: ['#ff4d6d', '#ffd23d', '#3dff9a', '#35a8ff', '#c05cff'] }) },
    { id: 'vn_day_trang', name: 'Đèn dây trắng lấp lánh', group: 'Cưới', color: '#ffffff', spec: M('twinkle', { count: 36, len: 0.4, rate: 0.8, depth: 0.85, thick: 0.026, glow: 0.7, palette: ['#ffffff', '#fff0c8'] }) },
    // ---- sóng
    { id: 'vn_song_tim', name: 'Sóng sáng tím hồng', group: 'Sân khấu', color: '#b45cff', spec: M('wave', { count: 5, speed: 0.15, depth: 0.85, thick: 0.034, glow: 0.7, palette: ['#b45cff', '#ff5cc8'] }) }
  ];

  function register(fx, B) {
    if (!fx || typeof fx.register !== 'function' || !B || typeof B.define !== 'function') throw new Error('fx-lot-vien: thiếu ytpFx hoặc ytpBorder');
    for (const d of LOT) B.define(fx, { id: d.id, name: d.name, group: d.group, color: d.color, spec: d.spec });
    return LOT.length;
  }
  const api = { LOT, register };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else { root.ytpFxLotVien = api; if (root.ytpFx && root.ytpBorder) register(root.ytpFx, root.ytpBorder); }
})(typeof window !== 'undefined' ? window : globalThis);
