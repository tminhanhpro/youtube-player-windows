'use strict';
// UX.4a — ĐÈN GHI / LIVE ngoài mặt (Tầng 1): logic thuần, không DOM, không gọi main (test bằng node).
//   Chỉ hiện khi đang chạy; bấm vào đèn = dừng nhưng PHẢI hỏi xác nhận (dừng nhầm giữa buổi phát trực tiếp là mất luồng — R13).
//   fmtClock(ms)            -> "mm:ss" hoặc "h:mm:ss"
//   recLamp(st)             -> { show, text, tip, kind:'rec' }                 st = trạng thái bộ ghi ({running, ms})
//   liveLamp(ls, st)        -> { show, text, tip, kind:'live'|'wait'|'hold' }  ls = trạng thái bộ phát ({running, ms}), st = trạng thái từ main ({status, liveMs})
//   view(o)                 -> { rec, live, any, key }                         o = { rec, live, liveStatus }; key đổi khi chữ/kiểu đổi (để khỏi vẽ lại thừa)
//   stopAsk(kind)           -> { title, lines[], yes, no } | null              nội dung hộp xác nhận ('rec' | 'live'); nút an toàn là «no» (mặc định lấy tiêu điểm)
// KHÔNG nhận / in ra khoá luồng ở bất cứ hàm nào.
(function (root) {
  const pad = n => String(n).padStart(2, '0');
  const obj = v => (v && typeof v === 'object' ? v : {});

  function fmtClock(ms) {
    const s = Math.max(0, Math.floor((Number(ms) || 0) / 1000)), h = Math.floor(s / 3600), m = Math.floor(s % 3600 / 60), x = s % 60;
    return h > 0 ? h + ':' + pad(m) + ':' + pad(x) : pad(m) + ':' + pad(x);
  }

  function recLamp(st) {
    const s = obj(st);
    if (s.running !== true) return { show: false, text: '', tip: '', kind: 'rec' };
    return { show: true, text: '● GHI ' + fmtClock(s.ms), tip: 'Đang ghi hình. Bấm để dừng (sẽ hỏi lại cho chắc).', kind: 'rec' };
  }

  function liveLamp(ls, st) {
    const l = obj(ls), s = obj(st);
    if (l.running !== true) return { show: false, text: '', tip: '', kind: 'live' };
    if (s.status === 'retrying') return { show: true, text: '● LIVE · NỐI LẠI', tip: 'Mất kết nối, đang tự nối lại. Bấm để dừng hẳn (sẽ hỏi lại cho chắc).', kind: 'hold' };
    if (s.status === 'live') return { show: true, text: '● LIVE ' + fmtClock(Number(s.liveMs) > 0 ? s.liveMs : l.ms), tip: 'Đang phát trực tiếp. Bấm để dừng (sẽ hỏi lại cho chắc).', kind: 'live' };
    return { show: true, text: '● LIVE · KẾT NỐI', tip: 'Đang kết nối tới YouTube. Bấm để dừng (sẽ hỏi lại cho chắc).', kind: 'wait' };
  }

  function view(o) {
    const x = obj(o), rec = recLamp(x.rec), live = liveLamp(x.live, x.liveStatus);
    return { rec, live, any: rec.show || live.show, key: [rec.show, rec.text, live.show, live.text, live.kind].join('|') };
  }

  function stopAsk(kind) {
    if (kind === 'rec') return { title: 'Dừng ghi hình?', lines: ['File đã ghi được giữ lại. Muốn ghi tiếp phải bắt đầu một bản ghi mới (file mới).'], yes: 'Dừng ghi', no: 'Tiếp tục ghi' };
    if (kind === 'live') return { title: 'Dừng phát trực tiếp?', lines: ['Buổi phát trên YouTube sẽ kết thúc. Bắt đầu lại thì luồng bị ngắt một lúc và người xem phải chờ nối lại.'], yes: 'Dừng phát', no: 'Tiếp tục phát' };
    return null;
  }

  const api = { fmtClock, recLamp, liveLamp, view, stopAsk };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.ytpLamps = api;
})(typeof window !== 'undefined' ? window : globalThis);
