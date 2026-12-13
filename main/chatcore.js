'use strict';
// U19.2a — LÕI THUẦN của hộp Chat giữa máy chủ và điện thoại remote (không Electron, không mạng, không ghi đĩa — R3).
// Chỉ giữ trong RAM (tắt app là mất); không bao giờ ghi nội dung tin vào log. Giá trị lạ → ép về an toàn (R4).
//   clean(text)            -> chuỗi sạch: bỏ ký tự điều khiển/định dạng ẩn, gộp khoảng trắng, cắt ≤ MAX_LEN ký tự ('' nếu rỗng)
//   cleanName(name)        -> tên thiết bị ≤ 24 ký tự (mặc định «Điện thoại»)
//   createChat(opts)       -> { post, since, hostUnread, markHostRead, clear, size }
//     post(from, text, who, name) -> { ok:true, msg } | { ok:false, why:'EMPTY'|'RATE'|'BAD_FROM' }; from = 'host' | 'phone'; who = khoá giới hạn tốc độ (địa chỉ thiết bị); name = tên hiển thị (mặc định = who)
//     since(seq)            -> các tin có seq > seq (tối đa KEEP tin mới nhất); mỗi tin { seq, from, name, text, at }
//   Hiển thị: nơi dùng phải gắn bằng textContent (tuyệt đối không innerHTML) — lõi này KHÔNG «escape» vì không biết nơi hiển thị.
const MAX_LEN = 500, KEEP = 200, NAME_MAX = 24;
const RATE = { windowMs: 10000, phone: 5, phoneAll: 15, host: 10 };   // 5 tin/10 giây cho mỗi điện thoại (theo khoá), 15 tin/10 giây cho MỌI điện thoại cộng lại, 10 tin/10 giây cho máy chủ
const MAX_WHO = 64;                                      // số khoá giới hạn tốc độ nhớ cùng lúc (chống phình RAM)

// ký tự điều khiển (trừ xuống dòng/tab đã đổi thành dấu cách), định dạng ẩn (zero-width, đảo chiều văn bản), dấu tách dòng/đoạn Unicode
const STRIP = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F-\u009F\u200B-\u200F\u202A-\u202E\u2060-\u2064\u2066-\u2069\uFEFF]/g;
function clean(text) {
  if (typeof text !== 'string') return '';
  const s = text.replace(/[\r\n\t\u2028\u2029]+/g, ' ').replace(STRIP, '').replace(/ {2,}/g, ' ').trim();
  const cps = Array.from(s);   // cắt theo ký tự Unicode (không chẻ đôi emoji)
  return cps.length > MAX_LEN ? cps.slice(0, MAX_LEN).join('').trim() : s;
}
function cleanName(name) {
  const s = Array.from(clean(typeof name === 'string' ? name : '')).slice(0, NAME_MAX).join('').trim();
  return s || 'Điện thoại';
}
function createChat(opts) {
  const now = opts && typeof opts.now === 'function' ? opts.now : Date.now;
  const msgs = [], hits = new Map();   // hits: who -> [thời điểm các tin gần đây]
  let seq = 0, hostSeen = 0;
  // Mỗi tin phải qua 2 cửa: khoá riêng (từng điện thoại/máy chủ) và, với điện thoại, trần chung (chống đổi tên/địa chỉ để né). Bị chặn thì KHÔNG ghi nhận lượt nào.
  function limited(from, who) {
    const t = now(), keys = [[from + ':' + String(who == null ? '' : who).slice(0, 64), from === 'host' ? RATE.host : RATE.phone]];
    if (from === 'phone') keys.push(['phone:*', RATE.phoneAll]);
    const lists = keys.map(([k, cap]) => [k, cap, (hits.get(k) || []).filter(x => t - x < RATE.windowMs)]);
    if (lists.some(([, cap, l]) => l.length >= cap)) { for (const [k, , l] of lists) hits.set(k, l); return true; }
    for (const [k, , l] of lists) { l.push(t); hits.delete(k); hits.set(k, l); }   // đưa khoá lên cuối (mới dùng)
    while (hits.size > MAX_WHO) hits.delete(hits.keys().next().value);
    return false;
  }
  /** who = khoá giới hạn tốc độ (địa chỉ/máy); name = tên hiển thị (điện thoại tự đặt, chỉ để hiện — không dùng để giới hạn). */
  function post(from, text, who, name) {
    if (from !== 'host' && from !== 'phone') return { ok: false, why: 'BAD_FROM' };
    const t = clean(text); if (!t) return { ok: false, why: 'EMPTY' };
    if (limited(from, who)) return { ok: false, why: 'RATE' };
    const msg = { seq: ++seq, from, name: from === 'host' ? 'Máy chủ' : cleanName(name != null ? name : who), text: t, at: now() };
    msgs.push(msg); if (msgs.length > KEEP) msgs.splice(0, msgs.length - KEEP);
    return { ok: true, msg };
  }
  const since = n => { const k = Number(n); const s = isFinite(k) && k > 0 ? Math.floor(k) : 0; return msgs.filter(m => m.seq > s).map(m => Object.assign({}, m)); };
  return {
    post, since,
    hostUnread: () => msgs.filter(m => m.from === 'phone' && m.seq > hostSeen).length,
    markHostRead: () => { hostSeen = seq; },
    lastSeq: () => seq,
    clear: () => { msgs.length = 0; hits.clear(); hostSeen = seq; },   // seq không quay về 0 → máy khách cũ không nhận lại tin đã xoá
    size: () => msgs.length
  };
}
module.exports = { MAX_LEN, KEEP, NAME_MAX, RATE, clean, cleanName, createChat };
