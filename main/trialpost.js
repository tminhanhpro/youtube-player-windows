'use strict';
/**
 * U21.1c — gửi đăng ký dùng thử, trả mã HTTP. Google Apps Script trả 302 sau khi đã chạy doPost:
 * đi theo MỘT lần bằng GET và chỉ coi là xong khi đọc được {"ok":true}; nếu không thì trả 500 để gửi lại sau.
 */
function post(url, body, request = require('https').request) {
  const call = (u, method, data) => new Promise((resolve, reject) => {
    const headers = data ? { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(data) } : {};
    const req = request(u, { method, timeout: 10000, headers }, r => {
      let text = '';
      r.on('data', c => { if (text.length < 4096) text += c; });
      r.on('end', () => resolve({ code: r.statusCode, location: r.headers && r.headers.location, text }));
    });
    req.on('timeout', () => req.destroy(new Error('timeout'))); req.on('error', reject); req.end(data);
  });
  const https = s => { const u = new URL(s); if (u.protocol !== 'https:') throw new Error('https'); return u; };
  return (async () => {
    const first = await call(https(url), 'POST', body);
    if (first.code !== 302 && first.code !== 303) return first.code;
    const next = await call(https(first.location), 'GET');
    let ok = false; try { ok = JSON.parse(next.text).ok === true; } catch (e) { /* trang lỗi */ }
    return next.code === 200 && ok ? 200 : 500;
  })();
}
module.exports = { post };
