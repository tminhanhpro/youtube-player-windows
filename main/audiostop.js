'use strict';
// T2.1: dừng MỌI âm thanh. Nhạc tạm dừng (giữ vị trí), hiệu ứng riêng tắt, video clip câm; hình trên LED giữ nguyên. Tự chạy dừng để không bật tiếng lại.
function stopAllAudio({ ctl, autorun, broadcast }) {
  try { if (autorun) autorun.stop(); } catch (e) { /* tự chạy lỗi không được cản việc tắt tiếng */ }
  ctl.fadeCancel(0);
  if (ctl.current) ctl.pause();
  broadcast('sfx-stop'); broadcast('audio-silence');
  return true;
}
module.exports = { stopAllAudio };
