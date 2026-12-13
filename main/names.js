'use strict';
// U23.2 — tên thư mục/nhật ký: máy mới dùng tên mới, máy cũ giữ dữ liệu cũ.
const fs = require('fs'), path = require('path');
const NEW = 'SLED Control Center', OLD = 'Youtube Player';
function mediaDir(base, exists = fs.existsSync) {
  const old = path.join(String(base || ''), OLD);
  return exists(old) ? old : path.join(String(base || ''), NEW);
}
/** Trả đường dẫn log; log cũ được đổi tên một lần, đổi không được thì ghi tiếp log cũ. */
function logPath(dir) {
  const now = path.join(dir, 'sled-control-center.log'), old = path.join(dir, 'youtube-player.log');
  if (!fs.existsSync(now) && fs.existsSync(old)) { try { fs.renameSync(old, now); } catch { return old; } }
  return now;
}
module.exports = { mediaDir, logPath, NEW, OLD };
