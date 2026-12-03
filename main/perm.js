'use strict';
// GĐ15.8 — Quyền trình duyệt. Chỉ trang của chính app (http://127.0.0.1) được xin micro/camera ('media'):
// cần để nút "Hiện tên thiết bị âm thanh" thấy được tên loa/tai nghe và để tìm bằng giọng nói.
// Khung YouTube nhúng (trang của người khác) bị từ chối 'media'. Quyền khác giữ NGUYÊN như trước (Electron mặc định cho phép), không đổi hành vi cũ.
// Logic thuần (test được bằng node, không cần Electron); install() chỉ gắn vào session.

/** true nếu url (hoặc origin) là trang cục bộ của app: http://127.0.0.1[:cổng]. */
function isLocal(url) {
  try { const u = new URL(String(url || '')); return u.protocol === 'http:' && u.hostname === '127.0.0.1'; } catch (e) { return false; }
}

/** Quyết định cho một quyền. 'media' chỉ cho trang cục bộ; quyền khác cho như cũ. */
function allow(permission, url) {
  if (permission === 'media') return isLocal(url);
  return true;
}

/** Gắn vào session Electron: handler xin quyền + handler kiểm tra quyền (enumerateDevices dùng cái sau để hiện nhãn). */
function install(ses) {
  ses.setPermissionRequestHandler((wc, permission, callback, details) => {
    let url = details && details.requestingUrl; if (!url) { try { url = wc.getURL(); } catch (e) { url = ''; } }
    callback(allow(permission, url));
  });
  ses.setPermissionCheckHandler((wc, permission, origin, details) => allow(permission, origin || (details && details.requestingUrl) || ''));
}

module.exports = { isLocal, allow, install };
