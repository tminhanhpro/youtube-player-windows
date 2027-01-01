'use strict';
// GĐ21R.3 — PHÁT LẠI (Replay): logic thuần của hộp thoại (không DOM, không gọi main) để test bằng node.
//   BUF_MIN/BUF_MAX/BUF_DEF/RATES/RATE_DEF phải khớp main/replayconf.js và renderer/replaybuf.js (test đối chiếu).
//   fmtRate(r)              -> "0,5×"
//   normBufSec(v, def)      -> số nguyên 10..60 (ô nhập)
//   normRate(v, def)        -> một trong RATES gần nhất
//   ramHint(bufSec)         -> chữ ước tính RAM/CPU dưới ô số giây ("≈ 31 MB RAM cho 30 giây ở 8 Mbps...")
//   bufferLabel(st)         -> "Đã có trong bộ đệm: 12 giây (tối đa 30)" · "Bộ đệm đang tắt"
//   stateText(st, busy)     -> { text, kind }  nhãn đầu hộp; kind: idle | run | wait
//   menuSub(st)             -> chữ phụ của mục "Phát lại…" trong menu LED ▾
//   markText(mark, st, now) -> chữ dòng "Điểm đánh dấu": chưa có · cách đây N giây · đã quá cũ
//   btnState(st)            -> { mark, from, last5, last10: { disabled, title } }  nút nào bấm được (mờ kèm lời giải thích khi bộ đệm tắt)
//   offNote()               -> dòng giải thích dưới 4 nút khi bộ đệm đang tắt
//   pickText(kind, sel, rate) -> thông báo khi chọn xong đoạn để phát ("Phát lại 5 giây vừa qua · 3 đoạn (6 giây) · 0,5×")
//   failText(why)           -> chữ báo lỗi (lý do của bộ đệm + lý do gửi lên LED: nolayer · notv · nomode · toomany · toobig · badseg · nostream)
//   stopText(info)          -> thông báo khi bộ đệm tự dừng (mất màn LED, lỗi bộ ghi, rời FULL)
(function (root) {
  const BUF_MIN = 10, BUF_MAX = 60, BUF_DEF = 30, RATES = [0.25, 0.5, 0.75, 1], RATE_DEF = 0.5, BPS_DEF = 8, ABPS = 128000;
  let RU = null;
  try { RU = (typeof module !== 'undefined' && module.exports && typeof require === 'function') ? require('./recui') : root.RecUI; } catch (e) { RU = root.RecUI || null; }
  const fmtBytes = n => (RU && RU.fmtBytes ? RU.fmtBytes(n) : Math.round((Number(n) || 0) / 1048576) + ' MB');
  const dec = (n, d) => n.toFixed(d).replace('.', ',');

  const fmtRate = r => dec(Number(r), r === 0.25 || r === 0.75 ? 2 : 1).replace(/,0$/, '') + '×';
  function numOf(v) {
    if (typeof v === 'string' && v.trim() === '') return NaN;
    if (typeof v !== 'number' && typeof v !== 'string') return NaN;
    return Number(typeof v === 'string' ? v.replace(',', '.') : v);
  }
  function normBufSec(v, def) { const n = numOf(v); return Number.isFinite(n) ? Math.min(BUF_MAX, Math.max(BUF_MIN, Math.round(n))) : (def != null ? def : BUF_DEF); }
  function normRate(v, def) {
    const n = numOf(v); if (!Number.isFinite(n)) return def != null ? def : RATE_DEF;
    let best = RATES[0]; for (const r of RATES) if (Math.abs(r - n) < Math.abs(best - n)) best = r; return best;
  }
  function ramHint(bufSec) {
    const s = normBufSec(bufSec), bytes = (BPS_DEF * 1000000 + ABPS) / 8 * s;
    return '≈ ' + fmtBytes(bytes) + ' RAM cho ' + s + ' giây ở ' + BPS_DEF + ' Mbps. Bật bộ đệm tốn thêm CPU, máy yếu có thể giật.';
  }
  const secOf = st => Math.max(0, Math.round(Number(st && st.sec) || 0));
  function bufferLabel(st) {
    if (!st || !st.running) return 'Bộ đệm đang tắt';
    return 'Đã có trong bộ đệm: ' + secOf(st) + ' giây' + (st.bufSec ? ' (tối đa ' + st.bufSec + ')' : '');
  }
  function stateText(st, busy) {
    if (busy) return { text: 'Đang bật bộ đệm…', kind: 'wait' };
    if (!st || !st.running) return { text: 'Đang tắt', kind: 'idle' };
    return { text: '● Đang đệm · ' + secOf(st) + ' giây', kind: 'run' };
  }
  function menuSub(st) {
    if (st && st.running) return '● Đang đệm · ' + secOf(st) + ' giây';
    return 'Chiếu lại chậm vài giây vừa qua của màn LED.';
  }
  function markText(mark, st, now) {
    if (!(typeof mark === 'number' && Number.isFinite(mark))) return 'Điểm đánh dấu: chưa có';
    if (st && st.running && st.oldestAt && mark < st.oldestAt) return 'Điểm đánh dấu: đã quá cũ (đã rớt khỏi bộ đệm)';
    const s = Math.max(0, Math.round(((Number.isFinite(now) ? now : Date.now()) - mark) / 1000));
    return 'Điểm đánh dấu: cách đây ' + s + ' giây';
  }
  function offNote() { return 'Bật bộ đệm (cần đang mở màn LED) để dùng 4 nút này.'; }
  function btnState(st) {
    const on = !!(st && st.running), why = on ? '' : 'Bật bộ đệm phát lại trước (cần đang mở màn LED)';
    const b = title => ({ disabled: !on, title: on ? title : why });
    return {
      mark: b('Lưu mốc thời gian ngay lúc này'),
      from: b('Chiếu lại chậm từ mốc đã đánh dấu tới giờ'),
      last5: b('Chiếu lại chậm 5 giây vừa qua (làm tròn lên theo đoạn 2 giây)'),
      last10: b('Chiếu lại chậm 10 giây vừa qua (làm tròn lên theo đoạn 2 giây)')
    };
  }
  function pickText(kind, sel, rate) {
    const n = sel && Array.isArray(sel.segs) ? sel.segs.length : 0, sec = Math.round((sel && sel.ms || 0) / 1000);
    const what = kind === 'mark' ? 'từ điểm đánh dấu' : kind === 'last5' ? '5 giây vừa qua' : '10 giây vừa qua';
    let t = 'Phát lại ' + what + ' · ' + n + ' đoạn (' + sec + ' giây) · ' + fmtRate(rate);
    if (sel && sel.short) t += ' · bộ đệm chưa đủ nên phát phần đang có';
    return t;
  }
  function failText(why) {
    switch (why) {
      case 'off': return 'Bộ đệm phát lại đang tắt.';
      case 'license': return 'Phát lại là tính năng Pro. Hãy dùng thử hoặc nhập Key.';
      case 'empty': return 'Bộ đệm chưa có hình, đợi vài giây.';
      case 'old': return 'Điểm đánh dấu đã quá cũ.';
      case 'wait': return 'Điểm đánh dấu còn quá mới, đợi tối đa 2 giây rồi bấm lại.';
      case 'nomark': return 'Chưa đánh dấu điểm.';
      case 'nolayer': return 'Màn LED chưa có lớp phát lại.';
      case 'notv': return 'Chưa mở màn LED nên không chiếu lại được.';
      case 'nomode': return 'Phát lại chỉ dùng ở chế độ FULL hoặc SMIX.';
      case 'toomany': case 'toobig': return 'Đoạn phát lại quá lớn để gửi lên màn LED, hãy giảm số giây bộ đệm.';
      case 'badseg': case 'args': return 'Đoạn phát lại không hợp lệ, đợi vài giây rồi bấm lại.';
      case 'nostream': return 'Không đưa được đoạn phát lại lên màn LED.';
      case 'running': return 'Bộ đệm phát lại đang chạy rồi.';
      case 'busy': return 'Đang bật bộ đệm phát lại, đợi một chút.';
      case 'mime': return 'Máy này không ghi được định dạng video nào (thiếu bộ mã MP4/WebM).';
      case 'recorder': return 'Bộ ghi hình gặp lỗi nên bộ đệm phát lại dừng.';
      case 'lost': return 'Màn LED đã đóng nên bộ đệm phát lại dừng.';
      default: return 'Không bật được bộ đệm phát lại.';
    }
  }
  function stopText(info) {
    const i = info && typeof info === 'object' ? info : {};
    switch (i.why) {
      case 'user': return { text: 'Đã tắt bộ đệm phát lại, bộ nhớ đã được giải phóng.', kind: 'ok' };
      case 'mode': return { text: 'Đã tắt bộ đệm phát lại vì rời chế độ FULL.', kind: 'ok' };
      case 'lost': return { text: failText('lost'), kind: 'bad' };
      case 'recorder': return { text: failText('recorder'), kind: 'bad' };
      default: return { text: 'Bộ đệm phát lại đã dừng.', kind: 'bad' };
    }
  }

  const api = { BUF_MIN, BUF_MAX, BUF_DEF, RATES, RATE_DEF, fmtRate, normBufSec, normRate, ramHint, bufferLabel, stateText, menuSub, markText, offNote, btnState, pickText, failText, stopText };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.ReplayUI = api;
})(typeof window !== 'undefined' ? window : globalThis);
