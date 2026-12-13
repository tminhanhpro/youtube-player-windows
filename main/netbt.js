'use strict';
// U16.4 — Bluetooth khi Wi-Fi kém (logic thuần; test: scripts/net-bluetooth-test.js, dữ liệu giả).
// KHÔNG viết driver: chỉ nhận diện bộ điều hợp mạng Bluetooth (tên giao diện chứa «Bluetooth») mà Windows tự tạo khi điện thoại
// chia sẻ kết nối Bluetooth và máy tính tham gia «mạng cá nhân», rồi hiện địa chỉ riêng + QR + hướng dẫn.
const rc = require('./remotecfg');

/** Các bộ điều hợp Bluetooth (đã lọc IPv4 hợp lệ) từ os.networkInterfaces() hoặc dữ liệu giả. */
const findBluetooth = nets => rc.listAdapters(nets).filter(a => a.kind === 'bluetooth');

/** Địa chỉ Bluetooth cần nghe THÊM (cùng cổng) ngoài địa chỉ chính: loại trùng IP. */
function extraHosts(adapters, mainIp) {
  const out = [];
  for (const a of Array.isArray(adapters) ? adapters : []) if (a && a.kind === 'bluetooth' && rc.isIPv4(a.ip) && a.ip !== mainIp && !out.includes(a.ip)) out.push(a.ip);
  return out;
}

/** Mục hiển thị: mỗi bộ điều hợp Bluetooth một địa chỉ + địa chỉ QR (kèm token). `listening` = máy chủ đang thật sự nghe ở địa chỉ đó. */
function describe(adapters, port, token, listeningHosts) {
  const ls = Array.isArray(listeningHosts) ? listeningHosts : [];
  return (Array.isArray(adapters) ? adapters : []).filter(a => a && a.kind === 'bluetooth' && rc.isIPv4(a.ip)).map(a => ({
    name: a.name, ip: a.ip, listening: ls.includes(a.ip), url: rc.hostUrl(a.ip, port), qrUrl: rc.qrUrl(a.ip, port, token)
  }));
}

/** 4 bước hướng dẫn (hiện cả khi chưa thấy bộ điều hợp). */
const GUIDE = Object.freeze([
  'Bật Bluetooth trên máy tính và điện thoại, rồi ghép đôi hai máy (Cài đặt → Bluetooth → Thêm thiết bị).',
  'Trên điện thoại, bật chia sẻ kết nối qua Bluetooth (Android: Cài đặt → Điểm phát sóng & chia sẻ → Chia sẻ Bluetooth). iPhone thường không nối được theo cách này.',
  'Trên máy tính: Bảng điều khiển → Thiết bị và máy in → bấm chuột phải vào điện thoại → Kết nối bằng → Điểm truy cập (tham gia mạng cá nhân).',
  'Quay lại đây bấm «Quét lại mạng». Khi thấy địa chỉ Bluetooth, mở địa chỉ đó hoặc quét QR bằng điện thoại.'
]);

module.exports = { findBluetooth, extraHosts, describe, GUIDE };
