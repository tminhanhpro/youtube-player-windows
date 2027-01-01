'use strict';
// UX.4b — CÔNG TẮC TỰ CHẠY ▶/⏸ ngoài mặt (Tầng 1): logic thuần, không DOM, không gọi main (test bằng node).
//   Đang dừng → bấm = bắt đầu bằng danh sách ô clip (hoặc bộ bài đã chọn ở hộp Tự chạy); danh sách rỗng → mở hộp Tự chạy để cấu hình.
//   Đang chạy → bấm = dừng. Hộp Tự chạy vẫn mở được từ LED ▾ và bằng chuột phải vào nút.
//   view(v)                -> { on, icon, label, sub, title, aria, key }   v = trạng thái Tự chạy từ main (kênh `autorun`)
//   plan(o)                -> { act:'stop' } | { act:'start', deckId } | { act:'config', why:'empty' }    o = { running, items (số mục danh sách), deckId }
//   failText(reason)       -> chữ báo khi bắt đầu / dừng bị từ chối
//   opensDialog(reason)    -> true nếu lý do đó cần mở hộp Tự chạy để người dùng sửa (danh sách rỗng, bộ bài mất, bộ bài không có lá chạy được)
//   startedText(r, deckId) -> chữ báo khi bắt đầu được
// Không đọc / không in bất cứ khoá bí mật nào.
(function (root) {
  const obj = v => (v && typeof v === 'object' ? v : {});
  const cnt = v => (Number.isFinite(Number(v)) && Number(v) > 0 ? Math.floor(Number(v)) : 0);
  const HINT = 'Chuột phải = mở hộp Tự chạy (danh sách, chuyển cảnh, lặp).';

  function view(v) {
    const s = obj(v);
    if (s.running === true) {
      const pos = (s.index >= 0 ? cnt(s.index) + 1 : 0) + '/' + cnt(s.total);
      const sub = s.holding ? pos + ' · chờ MC' : pos + ' · bấm = dừng';
      return { on: true, icon: '⏸', label: 'TỰ CHẠY', sub, title: 'Đang tự chạy (' + pos + '). Bấm để dừng. ' + HINT, aria: 'Tự chạy đang bật, bấm để dừng', key: 'on|' + sub };
    }
    return { on: false, icon: '▶', label: 'TỰ CHẠY', sub: 'bấm = bắt đầu', title: 'Bắt đầu Tự chạy: các ô clip lần lượt lên LED. ' + HINT, aria: 'Tự chạy đang tắt, bấm để bắt đầu', key: 'off' };
  }

  function plan(o) {
    const x = obj(o);
    if (x.running === true) return { act: 'stop' };
    if (typeof x.deckId === 'string' && x.deckId) return { act: 'start', deckId: x.deckId };
    if (cnt(x.items) > 0) return { act: 'start', deckId: '' };
    return { act: 'config', why: 'empty' };
  }

  function failText(reason) {
    switch (reason) {
      case 'empty': return 'Chưa có mục nào để tự chạy: thêm clip vào danh sách (hộp Tự chạy vừa mở)';
      case 'nodeck': return 'Bộ bài đã chọn không còn: chọn lại trong hộp Tự chạy';
      case 'nocards': return 'Bộ bài chưa có lá clip hoặc mẫu nào để tự chạy: xem hộp Tự chạy';
      case 'nomode': return 'Chế độ KARAOKE không có Bàn LED: chuyển sang FULL hoặc SMIX để tự chạy';
      case 'mc': return 'MC đang bấm M: thả phím M rồi thử lại';
      case 'running': return 'Đang tự chạy rồi';
      case 'idle': return 'Tự chạy đã dừng sẵn';
      case 'LICENSE': return 'Tự chạy là tính năng Pro. Hãy dùng thử hoặc nhập Key.';
      default: return 'Không bật / tắt được Tự chạy';
    }
  }
  const opensDialog = reason => reason === 'empty' || reason === 'nodeck' || reason === 'nocards';

  function startedText(r, deckId) {
    const ig = cnt(obj(r).ignored);
    return (deckId ? 'Tự chạy bắt đầu (bộ bài)' : 'Tự chạy bắt đầu') + (ig ? ' · bỏ qua ' + ig + ' lá không tự chạy được' : '');
  }

  const api = { view, plan, failText, opensDialog, startedText };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.ytpAutoSwitch = api;
})(typeof window !== 'undefined' ? window : globalThis);
