'use strict';
/**
 * U11.8a — Lô LED Effect «Vui nhộn» (28 mẫu), tự thiết kế bằng động cơ hạt (renderer/fx-particles.js). Mỗi mẫu = id + tên + màu + bảng thông số (spec), không có mã vẽ riêng.
 * Tất cả là LỚP PHỦ trong suốt chuyển động (≤ 30 khung/giây, trần 300 hạt). Nhóm hiển thị ở bảng LED FX: «Vui nhộn».
 * Mẫu thuộc lô (lot:true) chỉ có trong bảng LED FX / lớp phủ lên Program; chưa vào hộp chọn nền động của clip (U11.12 nối).
 * Không dùng lại reactions.js: đó là hiệu ứng «bắn một lần» điều khiển từ điện thoại; lô này là lớp phủ chạy liên tục theo bảng thông số nên dùng chung động cơ hạt cho nhẹ và đồng bộ với các lô khác.
 *
 * 28 mẫu: kim tuyến (5) · bóng bay (5) · nốt nhạc (4) · sao rơi sắc màu (4) · bong bóng xà phòng (3) · pháo giấy (3) · mặt cười (2) · dải ruy băng (2).
 * Dùng 2 sprite mới của U11.8a (smile, streamer); không thêm trường thông số mới.
 *
 *   ytpFxLotVuiNhon.LOT           -> [{ id, name, color, spec }]  (28)
 *   ytpFxLotVuiNhon.register(fx, P) -> số mẫu đã đăng ký   (dùng ở trình duyệt VÀ ở main để kiểm id)
 */
(function (root) {
  const GROUP = 'Vui nhộn';
  const S = (sprite, o) => Object.assign({ sprite }, o);
  const RAINBOW = ['#ff5a7a', '#ffb23d', '#ffe83a', '#3dff9a', '#3db8ff', '#b05cff'];
  const GLIT = o => S('glitter', Object.assign({ count: 80, size: [0.026, 0.05], speed: [0.08, 0.25], dir: 'down', wobble: 0.03, spin: 3, twinkle: 0.6, glow: 0.35, opacity: [0.8, 1], blend: 'add' }, o));
  const BALL = o => S('balloon', Object.assign({ count: 26, size: [0.05, 0.09], speed: [0.06, 0.16], dir: 'up', wobble: 0.04, spin: 0, swing: 0.25, rate: 0.8, angle: 0, opacity: [0.9, 1] }, o));
  const NOTE = o => S('note', Object.assign({ count: 30, size: [0.045, 0.075], speed: [0.06, 0.16], dir: 'up', wobble: 0.05, spin: 0, swing: 0.35, rate: 1.1, angle: 0, glow: 0.3, opacity: [0.85, 1] }, o));
  const STAR = o => S('star', Object.assign({ count: 50, size: [0.022, 0.05], speed: [0.1, 0.24], dir: 'down', wobble: 0.025, spin: 2, twinkle: 0.4, glow: 0.35, opacity: [0.85, 1], blend: 'add' }, o));
  const BUB = o => S('bubble', Object.assign({ count: 40, size: [0.03, 0.07], speed: [0.05, 0.14], dir: 'up', wobble: 0.05, spin: 0.3, twinkle: 0.15, opacity: [0.65, 0.95], blend: 'screen' }, o));
  const CONF = o => S('confetti', Object.assign({ count: 80, size: [0.026, 0.045], speed: [0.1, 0.26], dir: 'down', wobble: 0.04, spin: 4, tumble: true, opacity: [0.9, 1] }, o));
  const SMILE = o => S('smile', Object.assign({ count: 22, size: [0.055, 0.09], speed: [0.08, 0.18], dir: 'up', wobble: 0.04, spin: 0.8, opacity: [0.9, 1] }, o));
  const STREAM = o => S('streamer', Object.assign({ count: 26, size: [0.04, 0.065], stretch: 2.2, speed: [0.08, 0.2], dir: 'down', wobble: 0.04, spin: 2, tumble: true, opacity: [0.9, 1] }, o));
  const LOT = [
    // ---- kim tuyến
    { id: 'vn_kimtuyen_vang', name: 'Kim tuyến vàng bạc rơi', color: '#ffd23d', spec: GLIT({ palette: ['#ffd23d', '#fff2b0', '#e8e8f0'] }) },
    { id: 'vn_kimtuyen_cauvong', name: 'Kim tuyến cầu vồng', color: '#ff5a7a', spec: GLIT({ count: 100, palette: RAINBOW }) },
    { id: 'vn_kimtuyen_hongtim', name: 'Kim tuyến hồng tím mộng mơ', color: '#ff7ad9', spec: GLIT({ palette: ['#ff7ad9', '#c58cff', '#ffc2f0'] }) },
    { id: 'vn_kimtuyen_bang', name: 'Kim tuyến xanh băng lấp lánh', color: '#7af3ff', spec: GLIT({ count: 70, twinkle: 0.85, glow: 0.5, palette: ['#7af3ff', '#ffffff', '#3dc8ff'] }) },
    { id: 'vn_kimtuyen_nhanh', name: 'Mưa kim tuyến đồng rơi nhanh', color: '#ff9a3d', spec: GLIT({ count: 110, speed: [0.3, 0.6], size: [0.02, 0.038], palette: ['#ff9a3d', '#ffd36b', '#d9742a'] }) },
    // ---- bóng bay
    { id: 'vn_bongbay_nhieu', name: 'Bóng bay nhiều màu bay lên', color: '#ff6b6b', spec: BALL({ palette: RAINBOW }) },
    { id: 'vn_bongbay_hong', name: 'Bóng bay đỏ hồng lãng mạn', color: '#ff4d8d', spec: BALL({ palette: ['#ff4d8d', '#ff7a9c', '#e0245e', '#ffb3c6'] }) },
    { id: 'vn_bongbay_xanh', name: 'Bóng bay xanh trời nhẹ nhàng', color: '#4db8ff', spec: BALL({ count: 22, speed: [0.05, 0.12], palette: ['#4db8ff', '#8fd8ff', '#2f7fe0'] }) },
    { id: 'vn_bongbay_vang', name: 'Bóng bay vàng cam rực rỡ', color: '#ffb23d', spec: BALL({ count: 28, palette: ['#ffb23d', '#ffd23d', '#ff7a3d'] }) },
    { id: 'vn_bongbay_to', name: 'Bóng bay to lơ lửng chậm', color: '#b05cff', spec: BALL({ count: 12, size: [0.09, 0.15], speed: [0.03, 0.07], swing: 0.18, palette: ['#b05cff', '#ff5a9a', '#3db8ff', '#ffd23d'] }) },
    // ---- nốt nhạc
    { id: 'vn_notnhac_nhieu', name: 'Nốt nhạc nhiều màu bay lên', color: '#3dff9a', spec: NOTE({ palette: RAINBOW }) },
    { id: 'vn_notnhac_vang', name: 'Nốt nhạc vàng kim bay cao', color: '#ffc933', spec: NOTE({ count: 26, speed: [0.1, 0.22], palette: ['#ffd23d', '#ffe98a', '#ffb300'] }) },
    { id: 'vn_notnhac_xanh', name: 'Nốt nhạc xanh trôi ngang', color: '#5aa8ff', spec: NOTE({ dir: 'right', speed: [0.05, 0.14], swing: 0.45, palette: ['#4db8ff', '#8fd8ff', '#7a8cff'] }) },
    { id: 'vn_notnhac_hong', name: 'Nốt nhạc hồng tím nhảy múa', color: '#e07aff', spec: NOTE({ count: 32, size: [0.05, 0.085], swing: 0.7, rate: 2, palette: ['#ff7ad9', '#c58cff', '#ffb3e6'] }) },
    // ---- sao rơi sắc màu
    { id: 'vn_saoroi_nhieu', name: 'Sao rơi nhiều sắc màu', color: '#ffe83a', spec: STAR({ palette: RAINBOW }) },
    { id: 'vn_saoroi_vang', name: 'Mưa sao vàng nhỏ dày', color: '#ffe066', spec: STAR({ count: 80, size: [0.022, 0.04], speed: [0.14, 0.3], palette: ['#ffd23d', '#fff2b0', '#ffb300'] }) },
    { id: 'vn_saoroi_xanhhong', name: 'Sao rơi xanh hồng lấp lánh', color: '#ff8fd9', spec: STAR({ twinkle: 0.8, glow: 0.5, palette: ['#ff7ad9', '#7af3ff', '#ffffff'] }) },
    { id: 'vn_saoroi_to', name: 'Sao to xoay rơi chậm', color: '#ff8a2b', spec: STAR({ count: 20, size: [0.05, 0.09], speed: [0.05, 0.12], spin: 1.2, palette: ['#ff9a3d', '#ffd23d', '#ff5a7a', '#3dff9a'] }) },
    // ---- bong bóng xà phòng
    { id: 'vn_bongbong_trong', name: 'Bong bóng xà phòng bay lên', color: '#bfe6ff', spec: BUB({ palette: ['#bfe6ff', '#ffffff', '#d9c8ff'] }) },
    { id: 'vn_bongbong_cau', name: 'Bong bóng bảy sắc lấp lánh', color: '#ff9ad9', spec: BUB({ count: 46, twinkle: 0.4, glow: 0.25, palette: ['#ff9ad9', '#9ad9ff', '#ffe89a', '#9affc8', '#c9a8ff'] }) },
    { id: 'vn_bongbong_to', name: 'Bong bóng to trôi chậm', color: '#8fd8ff', spec: BUB({ count: 16, size: [0.07, 0.13], speed: [0.03, 0.08], wobble: 0.06, palette: ['#8fd8ff', '#c7e9ff', '#ffffff'] }) },
    // ---- pháo giấy
    { id: 'vn_phaogiay_roi', name: 'Pháo giấy nhiều màu rơi', color: '#3db8ff', spec: CONF({ palette: RAINBOW }) },
    { id: 'vn_phaogiay_vang', name: 'Mưa pháo giấy vàng kim', color: '#ffbf1f', spec: CONF({ count: 100, speed: [0.16, 0.34], palette: ['#ffd23d', '#ffe98a', '#ffb300', '#ffffff'] }) },
    { id: 'vn_phaogiay_neon', name: 'Pháo giấy neon thổi ngang', color: '#3dffd0', spec: CONF({ dir: 'left', speed: [0.2, 0.45], spin: 5, palette: ['#3dff9a', '#ff3dd0', '#3dd8ff', '#ffe83a'] }) },
    // ---- mặt cười
    { id: 'vn_matcuoi_bay', name: 'Mặt cười vàng bay lên', color: '#ffdd33', spec: SMILE({ palette: ['#ffd23d', '#ffe36b'] }) },
    { id: 'vn_matcuoi_mua', name: 'Mưa mặt cười nhiều màu', color: '#ffa64d', spec: SMILE({ dir: 'down', count: 26, speed: [0.1, 0.22], spin: 1.4, palette: ['#ffd23d', '#ff9a3d', '#ff7ad9', '#7af3ff'] }) },
    // ---- dải ruy băng
    { id: 'vn_ruyban_nhieu', name: 'Ruy băng xoắn nhiều màu rơi', color: '#ff5ab0', spec: STREAM({ palette: RAINBOW }) },
    { id: 'vn_ruyban_vang', name: 'Ruy băng vàng đỏ lễ hội', color: '#ffa31f', spec: STREAM({ count: 30, size: [0.036, 0.058], stretch: 2.8, speed: [0.12, 0.28], palette: ['#ffb23d', '#ff4d4d', '#ffe83a', '#ffffff'] }) }
  ];

  function register(fx, P) {
    if (!fx || typeof fx.register !== 'function' || !P || typeof P.define !== 'function') throw new Error('fx-lot-vuinhon: thiếu ytpFx hoặc ytpParticles');
    for (const d of LOT) P.define(fx, { id: d.id, name: d.name, group: GROUP, color: d.color, spec: d.spec, lot: true });
    return LOT.length;
  }
  const api = { GROUP, LOT, register };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else { root.ytpFxLotVuiNhon = api; if (root.ytpFx && root.ytpParticles) register(root.ytpFx, root.ytpParticles); }
})(typeof window !== 'undefined' ? window : globalThis);
