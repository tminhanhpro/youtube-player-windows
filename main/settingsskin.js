'use strict';
// S8.1 — đoạn mã main chạy trong cửa sổ Cài đặt, Thư viện Video và SMIX để trang theo chế độ (FULL/SMIX dùng token S1, KARAOKE giữ nguyên) và sáng/tối.
// Trang Cài đặt không phải gọi thêm lệnh IPC nào. Giá trị lạ ép về KARAOKE / tối (R4).
function script(mode, theme) {
  const m = mode === 'FULL' ? 'FULL' : mode === 'SMIX' || mode === 'KMIX' ? 'SMIX' : 'KARAOKE';
  return `document.body.classList.toggle('m-full',${m === 'FULL'});document.body.classList.toggle('m-kmix',${m === 'SMIX'});`
    + `document.documentElement.${theme === 'light' ? "setAttribute('data-theme','light')" : "removeAttribute('data-theme')"};`;
}
module.exports = { script };
