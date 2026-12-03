'use strict';
// GĐ15.8 — Quyền trình duyệt (main/perm.js). Không cần Electron, không cần mạng.
const assert = require('assert');
const P = require('../main/perm');

// isLocal: chỉ http://127.0.0.1[:cổng]
for (const u of ['http://127.0.0.1:4545/ui/dashboard.html', 'http://127.0.0.1/', 'http://127.0.0.1:1', 'http://127.0.0.1:4545']) assert.equal(P.isLocal(u), true, u);
for (const u of ['https://www.youtube.com/embed/x', 'http://localhost:4545/', 'http://127.0.0.1.evil.com/', 'http://evil.com/127.0.0.1', 'https://127.0.0.1:4545/', 'file:///C:/a.html', 'about:blank', '', null, undefined, 5, {}, 'khong-phai-url']) assert.equal(P.isLocal(u), false, String(u));
console.log('15.8 isLocal: đạt');

// allow: media chỉ cho trang của app; quyền khác giữ như cũ (cho phép)
assert.equal(P.allow('media', 'http://127.0.0.1:4545/ui/dashboard.html'), true);
assert.equal(P.allow('media', 'https://www.youtube.com/embed/x'), false, 'khung YouTube nhúng không được xin micro');
assert.equal(P.allow('media', ''), false);
for (const perm of ['fullscreen', 'clipboard-sanitized-write', 'clipboard-read', 'notifications', 'geolocation']) {
  assert.equal(P.allow(perm, 'http://127.0.0.1:4545/'), true, perm + ' (app)');
  assert.equal(P.allow(perm, 'https://www.youtube.com/'), true, perm + ' (YouTube): giữ hành vi cũ, không chặn thêm');
}
console.log('15.8 allow: đạt');

// install: gắn đúng hai handler, dùng requestingUrl hoặc url của webContents
let reqH, chkH; const ses = { setPermissionRequestHandler: f => { reqH = f; }, setPermissionCheckHandler: f => { chkH = f; } };
P.install(ses); assert.equal(typeof reqH, 'function'); assert.equal(typeof chkH, 'function');
const ask = (perm, details, wcUrl) => { let out; reqH({ getURL: () => wcUrl }, perm, v => { out = v; }, details); return out; };
assert.equal(ask('media', { requestingUrl: 'http://127.0.0.1:4545/ui/dashboard.html' }, 'x'), true);
assert.equal(ask('media', { requestingUrl: 'https://www.youtube.com/embed/x' }, 'http://127.0.0.1:4545/'), false, 'ưu tiên nơi xin quyền (iframe), không phải trang chứa nó');
assert.equal(ask('media', undefined, 'http://127.0.0.1:4545/ui/tv.html'), true, 'thiếu details thì dùng url cửa sổ');
assert.equal(ask('media', {}, 'https://evil.com/'), false);
assert.equal(ask('media', undefined, undefined), false, 'webContents hỏng: từ chối, không ném lỗi');
assert.equal(ask('fullscreen', { requestingUrl: 'https://www.youtube.com/' }, ''), true);
assert.equal(chkH(null, 'media', 'http://127.0.0.1:4545/', {}), true);
assert.equal(chkH(null, 'media', 'https://www.youtube.com/', {}), false);
assert.equal(chkH(null, 'media', '', { requestingUrl: 'http://127.0.0.1:4545/ui/dashboard.html' }), true);
assert.equal(chkH(null, 'media', '', {}), false);
assert.equal(chkH(null, 'fullscreen', 'https://www.youtube.com/', {}), true);
console.log('15.8 install (handler xin quyền + kiểm tra quyền): đạt');
