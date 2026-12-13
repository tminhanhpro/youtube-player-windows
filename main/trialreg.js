'use strict';
// U21.1c — đăng ký dùng thử (thuần, test bằng node). Chỉ thu họ tên + số điện thoại khi người dùng bấm,
// và chỉ khi đã cấu hình nơi nhận https. Hàng đợi lưu cục bộ; không ghi nội dung vào log.
const fs = require('fs');
const MAX_Q = 5, MAX_TRY = 50;
const read = f => { try { const j = JSON.parse(fs.readFileSync(f, 'utf8')); return j && Array.isArray(j.q) ? j : { q: [], done: false }; } catch (e) { return { q: [], done: false }; } };
const write = (f, s) => fs.writeFileSync(f, JSON.stringify(s));
const clean = s => String(s == null ? '' : s).replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim();
function validate(info) {
  const name = clean(info && info.name).slice(0, 80), phone = clean(info && info.phone);
  if (name.length < 2) return { ok: false, message: 'Nhập họ tên (ít nhất 2 ký tự).' };
  if (!/^\+?[0-9 .\-()]{8,20}$/.test(phone) || phone.replace(/\D/g, '').length < 8 || phone.replace(/\D/g, '').length > 15) return { ok: false, message: 'Số điện thoại chưa đúng (8–15 chữ số).' };
  return { ok: true, name, phone };
}
const configured = cfg => !!(cfg && /^https:\/\/[^\s]+$/i.test(String(cfg.url || '')) && clean(cfg.to));
const notice = cfg => configured(cfg) ? 'Họ tên và số điện thoại sẽ được gửi về ' + clean(cfg.to) + ' để liên hệ hỗ trợ dùng thử và mua bản quyền. Không gửi thông tin nào khác.' : '';
function state(file, cfg) { const s = read(file); return { enabled: configured(cfg), notice: notice(cfg), pending: s.q.length, done: !!s.done }; }
// Người dùng bấm «Dùng thử»: kiểm, xếp hàng (không gửi ở đây).
function enqueue(file, cfg, info, machine, now = Date.now()) {
  if (!configured(cfg)) return { ok: false, reason: 'NOENDPOINT', message: 'Chưa cấu hình nơi nhận; không thu thông tin.' };
  const v = validate(info); if (!v.ok) return v;
  const s = read(file); if (s.done || s.q.length) return { ok: true, again: true };
  if (s.q.length >= MAX_Q) return { ok: false, message: 'Hàng đợi đầy.' };
  s.q.push({ name: v.name, phone: v.phone, machine: clean(machine).slice(0, 40), ts: now, tries: 0 });
  try { write(file, s); } catch (e) { return { ok: false, message: 'Không lưu được.' }; }
  return { ok: true };
}
// Gửi lại những gì còn trong hàng đợi. post(url, bodyString) → Promise<số mã HTTP>. Lỗi/offline → giữ lại.
async function flush(file, cfg, post) {
  if (!configured(cfg)) return { sent: 0, pending: read(file).q.length };
  const s = read(file); let sent = 0;
  while (s.q.length) {
    const it = s.q[0];
    let code = 0;
    try { code = await post(cfg.url, JSON.stringify({ name: it.name, phone: it.phone, machine: it.machine, ts: it.ts })); } catch (e) { code = 0; }
    if (code >= 200 && code < 300) { s.q.shift(); sent++; s.done = true; continue; }
    it.tries = (it.tries || 0) + 1;
    if (code >= 400 && code < 500 && code !== 408 && code !== 429 || it.tries >= MAX_TRY) s.q.shift();   // nơi nhận từ chối hẳn → bỏ, không gửi mãi
    break;
  }
  try { write(file, s); } catch (e) { /* bỏ qua */ }
  return { sent, pending: s.q.length };
}
module.exports = { validate, configured, notice, state, enqueue, flush };
