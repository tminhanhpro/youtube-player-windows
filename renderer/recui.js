'use strict';
// GĐ21G.4 — GHI HÌNH: logic thuần của hộp thoại (không DOM, không gọi main) để test bằng node.
//   MBPS_MIN/MBPS_MAX/CUT_MAX phải khớp main/recconf.js (test đối chiếu).
//   fmtDuration(ms)        -> "m:ss" hoặc "h:mm:ss"
//   fmtBytes(n)            -> "850 KB" · "12,3 MB" · "1,25 GB" (dấu phẩy thập phân kiểu Việt)
//   perHourBytes(mbps)     -> dung lượng ước tính 1 giờ (video + tiếng 128 kbps)
//   sizeHint(mbps, cutMin) -> chữ ước tính dưới ô chất lượng ("≈ 3,6 GB mỗi giờ · cắt mỗi 30 phút ≈ 1,8 GB một file")
//   stateText(st, busy)    -> { text, kind }  nhãn trạng thái; kind: idle | run | wait
//   menuSub(st)            -> chữ phụ của mục "Ghi hình…" trong menu LED ▾
//   warnings(opt)          -> [chữ] các cảnh báo cố định + cảnh báo theo bản ghi (opt.noAudio)
//   stopText(info, dir)    -> { text, kind } thông báo khi bản ghi kết thúc (kind: ok | bad)
//   cutText(info)          -> thông báo khi vừa tự cắt sang file mới
//   normNum(v, lo, hi, def)-> số nguyên trong khoảng (ô nhập)
(function (root) {
  const MBPS_MIN = 1, MBPS_MAX = 50, CUT_MAX = 240, ABPS = 128000;
  const pad = n => String(n).padStart(2, '0');
  const dec = (n, d) => n.toFixed(d).replace('.', ',');

  function fmtDuration(ms) {
    const s = Math.max(0, Math.floor((Number(ms) || 0) / 1000)), h = Math.floor(s / 3600), m = Math.floor(s % 3600 / 60), x = s % 60;
    return h > 0 ? h + ':' + pad(m) + ':' + pad(x) : m + ':' + pad(x);
  }
  function fmtBytes(n) {
    n = Math.max(0, Number(n) || 0);
    if (n < 1024 * 1024) return Math.round(n / 1024) + ' KB';
    if (n < 1024 * 1024 * 1024) return dec(n / 1048576, 1) + ' MB';
    return dec(n / 1073741824, 2) + ' GB';
  }
  const perSecBytes = mbps => (mbps * 1000000 + ABPS) / 8;
  const perHourBytes = mbps => perSecBytes(mbps) * 3600;
  function normNum(v, lo, hi, def) {
    const ok = (typeof v === 'number') || (typeof v === 'string' && v.trim() !== '');
    const n = ok ? Number(String(v).replace(',', '.')) : NaN;
    if (!Number.isFinite(n)) return def;
    return Math.min(hi, Math.max(lo, Math.round(n)));
  }
  function sizeHint(mbps, cutMin) {
    const m = normNum(mbps, MBPS_MIN, MBPS_MAX, 8), c = normNum(cutMin, 0, CUT_MAX, 0);
    let t = '≈ ' + fmtBytes(perHourBytes(m)) + ' mỗi giờ';
    if (c > 0) t += ' · cắt mỗi ' + c + ' phút ≈ ' + fmtBytes(perSecBytes(m) * c * 60) + ' một file'; else t += ' · không tự cắt: cả buổi là MỘT file';
    return t;
  }
  function stateText(st, busy) {
    if (busy) return { text: 'Đang bắt đầu ghi…', kind: 'wait' };
    if (!st || !st.running) return { text: 'Đang dừng', kind: 'idle' };
    let t = '● Đang ghi ' + fmtDuration(st.ms) + ' · ' + fmtBytes(st.total != null ? st.total : st.bytes);
    if ((st.segs || 1) > 1) t += ' · file ' + st.segs;
    return { text: t, kind: 'run' };
  }
  function menuSub(st) {
    if (st && st.running) return stateText(st, false).text;
    return 'Ghi màn LED kèm tiếng đang ra loa thành file video.';
  }
  function warnings(opt) {
    const w = [
      'Ghi đúng CỬA SỔ LED. Cửa sổ lớn hơn canvas LED thì file có cả phần đen xung quanh; nên đặt cửa sổ LED đúng cỡ canvas.',
      'Tiếng ghi vào file là tiếng đang ra loa của máy, KỂ CẢ tiếng hệ thống Windows (thông báo, ứng dụng khác).'
    ];
    if (opt && opt.noAudio) w.push('Bản ghi này KHÔNG có tiếng: máy không cho bắt tiếng hệ thống (loopback). Hình vẫn được ghi.');
    return w;
  }
  function stopText(info, dir) {
    const i = info && typeof info === 'object' ? info : {}, parts = Array.isArray(i.parts) ? i.parts : [];
    const n = parts.length, where = dir ? ' trong ' + dir : '';
    const saved = n ? 'Đã lưu ' + (n > 1 ? n + ' file' : '1 file') + ' (' + fmtBytes(i.total != null ? i.total : i.bytes) + ', ' + fmtDuration(i.ms) + ')' + where : '';
    switch (i.why) {
      case 'user': return n ? { text: saved, kind: 'ok' } : { text: 'Bản ghi quá ngắn nên không có file nào.', kind: 'bad' };
      case 'lost': return { text: 'Màn LED đã đóng nên bản ghi dừng.' + (n ? ' ' + saved : ''), kind: 'bad' };
      case 'write': return { text: 'Ghi file thất bại (đầy ổ đĩa hoặc mất ổ lưu?). Bản ghi đã dừng.' + (n ? ' ' + saved : ''), kind: 'bad' };
      case 'recorder': return { text: 'Bộ ghi hình gặp lỗi nên bản ghi dừng.' + (n ? ' ' + saved : ''), kind: 'bad' };
      case 'cut': return { text: 'Không mở được file mới khi tự cắt file nên bản ghi dừng.' + (n ? ' ' + saved : ''), kind: 'bad' };
      case 'mode': return { text: 'Đã dừng ghi hình vì chuyển sang KARAOKE.' + (n ? ' ' + saved : ''), kind: 'ok' };
      default: return { text: 'Bản ghi đã dừng.' + (n ? ' ' + saved : ''), kind: 'bad' };
    }
  }
  function cutText(info) {
    const i = info && typeof info === 'object' ? info : {};
    return 'Đã cắt file ' + ((i.index || 2) - 1) + ' (' + fmtBytes(i.bytes) + '), đang ghi file ' + (i.index || 2);
  }

  const api = { MBPS_MIN, MBPS_MAX, CUT_MAX, fmtDuration, fmtBytes, perHourBytes, normNum, sizeHint, stateText, menuSub, warnings, stopText, cutText };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.RecUI = api;
})(typeof window !== 'undefined' ? window : globalThis);
