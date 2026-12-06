'use strict';
/**
 * U3.2 — Tuỳ chọn «Thanh trạng thái dưới đáy» (LOGIC THUẦN, không Electron/đĩa).
 * Lưu theo từng chế độ: { KARAOKE:false, FULL:true, SMIX:true } (mặc định: bật ở FULL/SMIX, tắt ở KARAOKE để giữ giao diện cũ — R1).
 *   normalize(raw)        -> { KARAOKE, FULL, SMIX } (giá trị lạ -> mặc định, không ném lỗi — R4; chỉ đúng `true`/`false` được nhận)
 *   isOn(raw, mode)       -> bool  (mode lạ, kể cả 'KMIX' cũ, được chuẩn hoá như normMode: 'KMIX' -> 'SMIX')
 *   setMode(raw, mode, on)-> bản mới đã chuẩn hoá (mode lạ -> không đổi gì)
 * Là tuỳ chọn hiển thị của MÁY NÀY: không đi theo file Dự án, KHÔNG bị «Về mặc định» đụng (nằm trong KEPT của settingsreset.js).
 */
const MODES = Object.freeze(['KARAOKE', 'FULL', 'SMIX']);
const DEFAULTS = Object.freeze({ KARAOKE: false, FULL: true, SMIX: true });

const normMode = m => (m === 'KMIX' ? 'SMIX' : (MODES.includes(m) ? m : null));

function normalize(raw) {
  const o = raw && typeof raw === 'object' && !Array.isArray(raw) ? raw : {};
  const out = {};
  for (const m of MODES) out[m] = typeof o[m] === 'boolean' ? o[m] : DEFAULTS[m];
  return out;
}
function isOn(raw, mode) {
  const m = normMode(mode);
  return m ? normalize(raw)[m] : false;
}
function setMode(raw, mode, on) {
  const out = normalize(raw), m = normMode(mode);
  if (m && typeof on === 'boolean') out[m] = on;
  return out;
}

module.exports = { MODES, DEFAULTS, normMode, normalize, isOn, setMode };
