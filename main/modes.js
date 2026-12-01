'use strict';
// Chế độ giao diện (GĐ11): đọc/đổi chế độ, báo cho các cửa sổ. Không phụ thuộc Electron nên test được bằng node.
const { UI_MODES } = require('./store');

/**
 * @param settings  đối tượng Settings (có uiMode)
 * @param onChange  gọi khi chế độ thật sự đổi: (mode, prev) => broadcast('mode', mode). `prev` là chế độ trước đó:
 *                  GĐ13 dùng để tự về Karaoke khi rời FULL/KMIX đang chiếu clip, GĐ18 dùng để đóng cửa sổ KMIX khi rời KMIX.
 *
 * R11: file này CHỈ ghi uiMode + gọi onChange. Cấm require controller/player/mixer/screen ở đây (test mode-keep-test.js kiểm).
 */
function createModeApi(settings, onChange) {
  return {
    get: () => settings.uiMode,
    // Giá trị lạ: giữ nguyên chế độ hiện tại (không âm thầm nhảy về KARAOKE), không báo. Cùng chế độ: không báo lại.
    set(m) {
      if (typeof m !== 'string' || !UI_MODES.includes(m)) return settings.uiMode;
      if (m === settings.uiMode) return m;
      const prev = settings.uiMode;
      settings.uiMode = m;
      if (onChange) onChange(m, prev);
      return m;
    }
  };
}

module.exports = { createModeApi };
