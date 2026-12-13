'use strict';
/**
 * U11.10 — Lô «Hiệu ứng màn» (30 mẫu), động cơ renderer/fx-screen.js. Lớp phủ toàn khung trong suốt lên Program; chạy cùng LED Effect và LED viền (lớp riêng `fxsc`).
 * 10 kiểu × 3 mẫu: loé sáng · tối viền thở · glitch · quét dòng · chuyển sắc · sóng xung · tia xoay · đèn quét · lệch màu · tia tụ.
 * AN TOÀN: độ sáng thêm ≤ 0,35, xung ≤ 2,5 lần/giây (động cơ ép cứng) — xem fx-screen.js và «Cảnh báo người nhạy sáng» trong HUONG_DAN_WINDOWS.md. Không nghe âm thanh, không bám BPM.
 */
(function (root) {
  const M = (mode, o) => Object.assign({ mode }, o);
  const LOT = [
    { id: 'mn_loe_trang', name: 'Loé sáng trắng nhịp chậm', group: 'Sân khấu', color: '#ffffff', spec: M('flash', { peak: 0.28, rate: 0.5, decay: 7, palette: ['#ffffff'] }) },
    { id: 'mn_loe_vang', name: 'Loé sáng vàng kim', group: 'Cưới', color: '#ffd36b', spec: M('flash', { peak: 0.26, rate: 0.4, decay: 6, palette: ['#ffd36b', '#fff0a8'] }) },
    { id: 'mn_loe_mau', name: 'Loé đổi màu mỗi nhịp', group: 'Vui nhộn', color: '#ff4da6', spec: M('flash', { peak: 0.25, rate: 0.8, decay: 8, palette: ['#ff4da6', '#35e0ff', '#ffd23d', '#3dff9a'] }) },
    { id: 'mn_toi_do', name: 'Tối viền thở đỏ', group: 'Lễ Tết', color: '#ff2a2a', spec: M('vignette', { peak: 0.33, rate: 0.35, depth: 0.7, palette: ['#ff2a2a'] }) },
    { id: 'mn_toi_tim', name: 'Tối viền thở tím', group: 'Sân khấu', color: '#9a5cff', spec: M('vignette', { peak: 0.33, rate: 0.45, depth: 0.75, palette: ['#9a5cff'] }) },
    { id: 'mn_toi_vang', name: 'Quầng viền vàng ấm', group: 'Cưới', color: '#ffc04d', spec: M('vignette', { peak: 0.3, rate: 0.3, depth: 0.6, palette: ['#ffc04d'] }) },
    { id: 'mn_glitch_cyan', name: 'Glitch dải lam hồng', group: 'Công nghệ', color: '#35e0ff', spec: M('glitch', { peak: 0.3, rate: 0.9, decay: 9, count: 5, thick: 0.05, palette: ['#35e0ff', '#ff2fa0'] }) },
    { id: 'mn_glitch_luc', name: 'Glitch dải xanh lá', group: 'Công nghệ', color: '#3dff9a', spec: M('glitch', { peak: 0.3, rate: 0.7, decay: 8, count: 6, thick: 0.04, palette: ['#3dff9a', '#b8ff6b'] }) },
    { id: 'mn_glitch_do', name: 'Glitch đỏ trắng gắt', group: 'Sân khấu', color: '#ff3d3d', spec: M('glitch', { peak: 0.32, rate: 1, decay: 10, count: 4, thick: 0.06, palette: ['#ff3d3d', '#ffffff'] }) },
    { id: 'mn_quet_xanh', name: 'Quét dòng xanh', group: 'Công nghệ', color: '#35e0ff', spec: M('scan', { peak: 0.3, speed: 0.18, thick: 0.05, palette: ['#35e0ff'] }) },
    { id: 'mn_quet_luc', name: 'Quét dòng xanh lá kiểu radar', group: 'Thiên nhiên', color: '#3dff9a', spec: M('scan', { peak: 0.28, speed: 0.12, dir: 'ccw', thick: 0.06, palette: ['#3dff9a'] }) },
    { id: 'mn_quet_vang', name: 'Quét dòng vàng chậm', group: 'Ánh sáng', color: '#ffcf6b', spec: M('scan', { peak: 0.26, speed: 0.1, thick: 0.08, palette: ['#ffcf6b'] }) },
    { id: 'mn_sac_hoanghon', name: 'Chuyển sắc hoàng hôn', group: 'Thiên nhiên', color: '#ff7a3d', spec: M('wash', { peak: 0.2, speed: 0.05, depth: 0.6, palette: ['#ff7a3d', '#ff3d7a', '#8a3dff', '#ffb23d'] }) },
    { id: 'mn_sac_daiduong', name: 'Chuyển sắc đại dương', group: 'Thiên nhiên', color: '#2f86ff', spec: M('wash', { peak: 0.2, speed: 0.06, depth: 0.6, palette: ['#2f86ff', '#35e0ff', '#3dffb8'] }) },
    { id: 'mn_sac_cauvong', name: 'Chuyển sắc cầu vồng', group: 'Vui nhộn', color: '#ff4d4d', spec: M('wash', { peak: 0.18, speed: 0.04, depth: 0.5, palette: ['#ff4d4d', '#ffb23d', '#ffe83a', '#3dff9a', '#35a8ff', '#c05cff'] }) },
    { id: 'mn_song_trang', name: 'Sóng xung trắng lan ra', group: 'Ánh sáng', color: '#dff0ff', spec: M('rings', { peak: 0.3, rate: 0.3, count: 3, thick: 0.05, palette: ['#dff0ff'] }) },
    { id: 'mn_song_hong', name: 'Sóng xung hồng tim', group: 'Cưới', color: '#ff6fae', spec: M('rings', { peak: 0.3, rate: 0.35, count: 2, thick: 0.06, palette: ['#ff6fae', '#ff9ccb'] }) },
    { id: 'mn_song_lam', name: 'Sóng xung lam điện', group: 'Công nghệ', color: '#35e0ff', spec: M('rings', { peak: 0.3, rate: 0.4, count: 4, thick: 0.04, palette: ['#35e0ff', '#7ab8ff'] }) },
    { id: 'mn_tia_vang', name: 'Tia sáng vàng xoay', group: 'Lễ Tết', color: '#ffc83d', spec: M('rays', { peak: 0.25, speed: 0.05, count: 8, palette: ['#ffc83d', '#fff0a8'] }) },
    { id: 'mn_tia_cau', name: 'Tia sáng sân khấu nhiều màu', group: 'Sân khấu', color: '#ff2fa0', spec: M('rays', { peak: 0.25, speed: 0.08, dir: 'ccw', count: 6, palette: ['#ff2fa0', '#35e0ff', '#ffd23d'] }) },
    { id: 'mn_tia_trang', name: 'Tia sáng trắng lấp lánh', group: 'Cưới', color: '#ffffff', spec: M('rays', { peak: 0.22, speed: 0.04, count: 12, palette: ['#ffffff'] }) },
    { id: 'mn_den_trang', name: 'Đèn quét trắng', group: 'Ánh sáng', color: '#ffffff', spec: M('sweep', { peak: 0.3, speed: 0.15, thick: 0.05, palette: ['#ffffff'] }) },
    { id: 'mn_den_vang', name: 'Đèn quét vàng ngược chiều', group: 'Lễ Tết', color: '#ffcf6b', spec: M('sweep', { peak: 0.3, speed: 0.12, dir: 'ccw', thick: 0.08, palette: ['#ffcf6b', '#ffb23d'] }) },
    { id: 'mn_den_mau', name: 'Đèn quét đổi màu', group: 'Vui nhộn', color: '#ff4da6', spec: M('sweep', { peak: 0.28, speed: 0.2, thick: 0.06, palette: ['#ff4da6', '#35e0ff', '#3dff9a'] }) },
    { id: 'mn_lech_dx', name: 'Lệch màu đỏ xanh', group: 'Công nghệ', color: '#ff3d3d', spec: M('chroma', { peak: 0.3, speed: 0.25, count: 2, thick: 0.04, palette: ['#ff3d3d', '#35e0ff'] }) },
    { id: 'mn_lech_tim', name: 'Lệch màu hồng lục', group: 'Vui nhộn', color: '#ff2fa0', spec: M('chroma', { peak: 0.3, speed: 0.3, count: 3, thick: 0.03, palette: ['#ff2fa0', '#3dff9a'] }) },
    { id: 'mn_lech_vang', name: 'Lệch màu vàng tím', group: 'Sân khấu', color: '#ffd23d', spec: M('chroma', { peak: 0.28, speed: 0.2, count: 1, thick: 0.05, palette: ['#ffd23d', '#9a5cff'] }) },
    { id: 'mn_tu_trang', name: 'Tia tụ trắng theo nhịp', group: 'Sân khấu', color: '#ffffff', spec: M('zoomlines', { peak: 0.3, rate: 0.6, decay: 5, count: 5, palette: ['#ffffff'] }) },
    { id: 'mn_tu_vang', name: 'Tia tụ vàng kim', group: 'Lễ Tết', color: '#ffc83d', spec: M('zoomlines', { peak: 0.3, rate: 0.5, decay: 5, count: 6, palette: ['#ffc83d', '#fff0a8'] }) },
    { id: 'mn_tu_lam', name: 'Tia tụ lam điện', group: 'Công nghệ', color: '#35e0ff', spec: M('zoomlines', { peak: 0.3, rate: 0.7, decay: 6, count: 4, palette: ['#35e0ff', '#7ab8ff'] }) }
  ];
  function register(fx, S) {
    if (!fx || typeof fx.register !== 'function' || !S || typeof S.define !== 'function') throw new Error('fx-lot-man: thiếu ytpFx hoặc ytpScreen');
    for (const d of LOT) S.define(fx, { id: d.id, name: d.name, group: d.group, color: d.color, spec: d.spec });
    return LOT.length;
  }
  const api = { LOT, register };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else { root.ytpFxLotMan = api; if (root.ytpFx && root.ytpScreen) register(root.ytpFx, root.ytpScreen); }
})(typeof window !== 'undefined' ? window : globalThis);
