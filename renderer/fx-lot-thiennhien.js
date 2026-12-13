'use strict';
/**
 * U11.7b — Lô LED Effect «Thiên nhiên» (30 mẫu), tự thiết kế bằng động cơ hạt (renderer/fx-particles.js). Mỗi mẫu = id + tên + màu + bảng thông số (spec), không có mã vẽ riêng.
 * Tất cả là LỚP PHỦ trong suốt chuyển động (≤ 30 khung/giây, trần 300 hạt). Nhóm hiển thị ở bảng LED FX: «Thiên nhiên».
 * Mẫu thuộc lô (lot:true) chỉ có trong bảng LED FX / lớp phủ lên Program; chưa vào hộp chọn nền động của clip (U11.12 nối).
 *
 * 30 mẫu: mưa (5) · tuyết (4) · lá rơi (4) · sao băng (4) · sương mù (3) · tia chớp (3) · sao bay (3) · thiên hà (4).
 * Dùng 6 sprite mới của U11.7b (raindrop, leaf, meteor, mist, bolt, galaxy) và trường tuỳ chọn `drift` (mưa xéo, sao băng chéo; angle = -atan(drift) để sprite nằm theo hướng rơi).
 * Tia chớp chỉ nhấp nháy MƯỢT (mỗi tia < 1 lần/giây, không chớp gắt) — an toàn cho người nhạy sáng.
 *
 *   ytpFxLotThienNhien.LOT           -> [{ id, name, color, spec }]  (30)
 *   ytpFxLotThienNhien.register(fx, P) -> số mẫu đã đăng ký   (dùng ở trình duyệt VÀ ở main để kiểm id)
 */
(function (root) {
  const GROUP = 'Thiên nhiên';
  const S = (sprite, o) => Object.assign({ sprite }, o);
  const RAINBOW = ['#ff5a7a', '#ffb23d', '#ffe83a', '#3dff9a', '#3db8ff', '#b05cff'];
  const RAIN = o => S('raindrop', Object.assign({ count: 90, size: [0.012, 0.022], stretch: 5, speed: [0.7, 1.2], dir: 'down', angle: 0, wobble: 0, spin: 0, twinkle: 0.15, opacity: [0.75, 1], blend: 'add' }, o));
  const SNOW = o => S('snow', Object.assign({ count: 70, size: [0.014, 0.03], speed: [0.04, 0.1], dir: 'down', wobble: 0.04, spin: 0.6, twinkle: 0.2, opacity: [0.75, 1], blend: 'add' }, o));
  const LEAF = o => S('leaf', Object.assign({ count: 34, size: [0.04, 0.07], speed: [0.06, 0.14], dir: 'down', wobble: 0.06, spin: 1.6, tumble: true, opacity: [0.85, 1] }, o));
  const METEOR = o => S('meteor', Object.assign({ count: 12, size: [0.03, 0.055], stretch: 3.8, speed: [0.7, 1.3], dir: 'down', wobble: 0, spin: 0, twinkle: 0, fade: true, opacity: [0.75, 1], blend: 'add' }, o));
  const MIST = o => S('mist', Object.assign({ count: 12, size: [0.18, 0.25], speed: [0.01, 0.03], dir: 'right', wobble: 0.03, spin: 0, twinkle: 0, opacity: [0.28, 0.5], blend: 'screen' }, o));
  const BOLT = o => S('bolt', Object.assign({ count: 10, size: [0.05, 0.11], stretch: 2.6, dir: 'none', angle: 0, wobble: 0.01, spin: 0, twinkle: 1, glow: 0.3, opacity: [0.75, 1], blend: 'add' }, o));
  const STAR = o => S('star', Object.assign({ count: 50, size: [0.02, 0.045], speed: [0.05, 0.2], dir: 'left', wobble: 0.015, spin: 0.8, twinkle: 0.6, glow: 0.35, opacity: [0.7, 1], blend: 'add' }, o));
  const GALAXY = o => S('galaxy', Object.assign({ count: 10, size: [0.08, 0.18], dir: 'none', wobble: 0.02, spin: 0.35, twinkle: 0.2, opacity: [0.6, 1], blend: 'add' }, o));
  const LOT = [
    // ---- mưa
    { id: 'tn_mua_xanh', name: 'Mưa xanh rơi thẳng', color: '#7ac8ff', spec: RAIN({ palette: ['#7ac8ff', '#bfe6ff'] }) },
    { id: 'tn_mua_nang', name: 'Mưa nặng hạt xéo', color: '#5aa9ff', spec: RAIN({ count: 140, size: [0.011, 0.02], speed: [0.9, 1.4], drift: 0.35, angle: -0.34, palette: ['#5aa9ff', '#9ccfff', '#ffffff'] }) },
    { id: 'tn_mua_bac', name: 'Mưa bạc lấp lánh nhẹ', color: '#dfe8f5', spec: RAIN({ count: 80, speed: [0.5, 0.9], drift: -0.15, angle: 0.15, twinkle: 0.4, palette: ['#ffffff', '#dfe8f5', '#b9c8de'] }) },
    { id: 'tn_mua_phun', name: 'Mưa phùn li ti', color: '#a8d4ff', spec: RAIN({ count: 150, size: [0.008, 0.013], stretch: 4, speed: [0.4, 0.7], opacity: [0.55, 0.95], palette: ['#a8d4ff', '#d4eaff'] }) },
    { id: 'tn_mua_dem', name: 'Mưa đêm xanh tím xéo', color: '#8a7dff', spec: RAIN({ count: 110, drift: 0.2, angle: -0.2, palette: ['#8a7dff', '#b3a9ff', '#5ad0ff'] }) },
    // ---- tuyết
    { id: 'tn_tuyet_nhe', name: 'Tuyết rơi nhẹ', color: '#ffffff', spec: SNOW({ palette: ['#ffffff', '#e3f1ff'] }) },
    { id: 'tn_tuyet_bao', name: 'Bão tuyết thổi ngang', color: '#d6ecff', spec: SNOW({ count: 120, size: [0.012, 0.026], speed: [0.35, 0.8], dir: 'left', wobble: 0.03, spin: 1.5, palette: ['#ffffff', '#d6ecff'] }) },
    { id: 'tn_tuyet_lap', name: 'Tuyết lấp lánh xanh băng', color: '#8fd8ff', spec: SNOW({ count: 60, glow: 0.5, twinkle: 0.7, palette: ['#bfefff', '#ffffff', '#8fd8ff'] }) },
    { id: 'tn_tuyet_to', name: 'Bông tuyết to rơi chậm', color: '#c7e3ff', spec: SNOW({ count: 22, size: [0.04, 0.075], speed: [0.03, 0.07], spin: 0.4, tumble: true, twinkle: 0.1, palette: ['#ffffff', '#c7e3ff'] }) },
    // ---- lá rơi
    { id: 'tn_la_vang', name: 'Lá vàng mùa thu rơi', color: '#f2b134', spec: LEAF({ palette: ['#f2b134', '#e08a1e', '#ffd36b'] }) },
    { id: 'tn_la_do', name: 'Lá đỏ phong rơi', color: '#d9442b', spec: LEAF({ count: 30, palette: ['#d9442b', '#ff7a3d', '#a8321f'] }) },
    { id: 'tn_la_xanh', name: 'Lá xanh non bay ngang', color: '#5fcf6b', spec: LEAF({ dir: 'right', speed: [0.03, 0.08], size: [0.036, 0.06], palette: ['#5fcf6b', '#9be37a', '#2fa84a'] }) },
    { id: 'tn_la_thu', name: 'Lá thu nhiều màu cuốn', color: '#ff9a3d', spec: LEAF({ count: 40, dir: 'left', speed: [0.08, 0.2], spin: 2.6, palette: ['#f2b134', '#d9442b', '#ff7a3d', '#8a5a2b', '#c9a227', '#7a9a2b'] }) },
    // ---- sao băng
    { id: 'tn_saobang_trang', name: 'Sao băng trắng vụt qua', color: '#ffffff', spec: METEOR({ count: 10, drift: 0.5, angle: -0.46, palette: ['#ffffff', '#cfe3ff'] }) },
    { id: 'tn_saobang_vang', name: 'Sao băng vàng kim', color: '#ffd36b', spec: METEOR({ count: 10, drift: 0.8, angle: -0.67, palette: ['#ffd36b', '#ffe9a8', '#ffb83d'] }) },
    { id: 'tn_saobang_xanh', name: 'Sao băng xanh lam ngược chiều', color: '#6fc3ff', spec: METEOR({ count: 12, drift: -0.5, angle: 0.46, palette: ['#6fc3ff', '#a8dcff', '#3a9cff'] }) },
    { id: 'tn_mua_saobang', name: 'Mưa sao băng nhiều màu', color: '#b05cff', spec: METEOR({ count: 28, size: [0.022, 0.04], speed: [0.8, 1.4], drift: 0.6, angle: -0.54, palette: RAINBOW }) },
    // ---- sương mù
    { id: 'tn_suong_trang', name: 'Sương mù trắng trôi', color: '#e8eef7', spec: MIST({ palette: ['#e8eef7', '#ffffff'] }) },
    { id: 'tn_suong_xanh', name: 'Sương mù xanh đêm trôi ngược', color: '#5f8fff', spec: MIST({ dir: 'left', opacity: [0.3, 0.5], palette: ['#5f8fff', '#8fb2ff', '#3a63d6'] }) },
    { id: 'tn_suong_hong', name: 'Sương mù hồng tím lơ lửng', color: '#d58cff', spec: MIST({ dir: 'none', wobble: 0.05, fade: true, pulse: 0.3, rate: 0.4, palette: ['#d58cff', '#ffa6d9', '#a678ff'] }) },
    // ---- tia chớp
    { id: 'tn_chop_trang', name: 'Tia chớp trắng xanh', color: '#cfe6ff', spec: BOLT({ palette: ['#cfe6ff', '#ffffff'] }) },
    { id: 'tn_chop_tim', name: 'Tia chớp tím điện', color: '#b57cff', spec: BOLT({ count: 10, size: [0.06, 0.12], palette: ['#b57cff', '#d9b8ff', '#8a4dff'] }) },
    { id: 'tn_chop_vang', name: 'Tia chớp vàng cam', color: '#ffc94a', spec: BOLT({ count: 10, size: [0.05, 0.1], stretch: 3, palette: ['#ffc94a', '#ffe08a', '#ff9a3d'] }) },
    // ---- sao bay
    { id: 'tn_saobay_nhieu', name: 'Sao bay nhiều màu', color: '#ffe83a', spec: STAR({ palette: RAINBOW }) },
    { id: 'tn_saobay_vang', name: 'Sao bay vàng lên trời', color: '#ffd23d', spec: S('sparkle', { count: 60, size: [0.024, 0.05], speed: [0.04, 0.14], dir: 'up', wobble: 0.02, spin: 0.6, twinkle: 0.7, glow: 0.3, fade: true, opacity: [0.7, 1], blend: 'add', palette: ['#ffd23d', '#ffe98a', '#ffb300'] }) },
    { id: 'tn_saobay_xanh', name: 'Sao bay xanh băng trôi ngang', color: '#7af3ff', spec: STAR({ count: 45, dir: 'right', speed: [0.03, 0.12], palette: ['#7af3ff', '#bff9ff', '#3dc8ff'] }) },
    // ---- thiên hà
    { id: 'tn_thienha_tim', name: 'Thiên hà xoáy tím', color: '#a678ff', spec: GALAXY({ palette: ['#a678ff', '#c9a8ff', '#7c4dff'] }) },
    { id: 'tn_thienha_xanh', name: 'Thiên hà xoáy xanh lam', color: '#3da8ff', spec: GALAXY({ count: 12, size: [0.07, 0.15], spin: 0.6, palette: ['#3da8ff', '#7ac8ff', '#1f6fe0'] }) },
    { id: 'tn_thienha_vang', name: 'Thiên hà xoáy vàng hồng', color: '#ffb36b', spec: GALAXY({ count: 10, size: [0.09, 0.2], spin: 0.25, opacity: [0.5, 0.95], palette: ['#ffb36b', '#ff8fb1', '#ffe0a8'] }) },
    { id: 'tn_bui_sao', name: 'Bụi sao thiên hà lấp lánh', color: '#b7a8ff', spec: S('glow', { count: 140, size: [0.012, 0.028], speed: [0.01, 0.04], dir: 'left', wobble: 0.015, spin: 0, twinkle: 0.8, opacity: [0.7, 1], blend: 'add', palette: ['#ffffff', '#b7a8ff', '#8fd0ff'] }) }
  ];

  function register(fx, P) {
    if (!fx || typeof fx.register !== 'function' || !P || typeof P.define !== 'function') throw new Error('fx-lot-thiennhien: thiếu ytpFx hoặc ytpParticles');
    for (const d of LOT) P.define(fx, { id: d.id, name: d.name, group: GROUP, color: d.color, spec: d.spec, lot: true });
    return LOT.length;
  }
  const api = { GROUP, LOT, register };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else { root.ytpFxLotThienNhien = api; if (root.ytpFx && root.ytpParticles) register(root.ytpFx, root.ytpParticles); }
})(typeof window !== 'undefined' ? window : globalThis);
