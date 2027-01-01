'use strict';
// S2.1: nút ─ ▢ ✕ của thanh tiêu đề tự vẽ. Chỉ cửa sổ chính gọi được (R3).
const CMDS = {
  winState: () => ({ frameless: true }),
  winMin: w => { w.minimize(); return true; },
  winMax: w => { if (w.isMaximized()) w.unmaximize(); else w.maximize(); return true; },
  winClose: w => { w.close(); return true; }
};
// Trả undefined nếu không phải lệnh cửa sổ; null nếu người gọi không phải cửa sổ chính.
function handle(method, sender, win) {
  if (!Object.prototype.hasOwnProperty.call(CMDS, method)) return undefined;
  if (!win || win.isDestroyed() || sender !== win.webContents) return null;
  return CMDS[method](win);
}
module.exports = { handle };
