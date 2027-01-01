'use strict';
// GĐ21A.3 — TỰ CHẠY: logic thuần của hộp thoại (không DOM, không gọi main) để test bằng node.
//   Dữ liệu: cfg = { items:[{clipId, sec}], fx, loop, shuffle } (đúng như main/autorun.js); view = trạng thái main gửi (kênh `autorun`).
//   MAX_ITEMS / SEC_MAX phải khớp main/autorun.js (test đối chiếu).
//   FX_OPTIONS            danh sách chuyển cảnh = QUICK_FX của main (nhãn tiếng Việt; 'tbar' = "Theo ô T-Bar" như ảnh KLED)
//   clipsFlat(clipsData)  -> [{ id, name, type, missing, tab }] theo thứ tự lưới (bỏ ô trống)
//   addOne(items, id)     -> { items, added }              (<= MAX_ITEMS; trùng clip vẫn cho thêm, vd. xen kẽ hai clip)
//   addAll(items, clips)  -> { items, added, left }        (left = số clip không vừa vì đủ MAX_ITEMS)
//   removeAt / moveItem(items, i, dir) / setSec(items, i, v) / clearAll   (không sửa mảng cũ, trả mảng mới)
//   rowInfo(item, byId)   -> { name, type, missing, gone, hold }  hold = chữ giải thích thời gian giữ (sec = 0 thì "Chạy hết video" hoặc "10 giây")
//   statusText(view)      -> { text, kind }  kind: idle | run | hold | wait | info | bad  (nhãn trạng thái "Đang dừng / Đang chạy")
//   startFailText(reason) -> chữ báo khi Bắt đầu / Sang mục kế bị từ chối
//   skipText(name, why)   -> chữ báo khi một mục bị bỏ qua
// 21A.4 — chạy cả BỘ BÀI (Kịch bản): main gửi thêm view.source ('list'|'deck'), deckId, deckName, cardId, ignored
//   deckRows(deck, byClip) -> [{ id, name, type, icon, eligible, missing, hold }]   mỗi lá của bộ; eligible = lá clip / tpl (chỉ hai loại này tự chạy); hold = chữ giải thích
//   deckSummary(deck)      -> { total, runnable, ignored }
//   deckOptionText(deck)   -> chữ cho ô chọn nguồn ("Bộ bài: Tên (n lá chạy được)")
//   cardHold(card, byClip) -> chữ thời gian giữ của một lá (holdSec; 0: video chạy hết hoặc 10 giây)
(function (root) {
  const MAX_ITEMS = 50, SEC_MAX = 600, DEFAULT_HOLD_SEC = 10;
  const FX_OPTIONS = [['tbar', 'Theo ô T-Bar'], ['cut', 'Cut'], ['fade', 'Fade'], ['merge', 'Merge'], ['wipe', 'Wipe'], ['cubezoom', 'CubeZoom'], ['stinger1', 'Stinger 1'], ['stinger2', 'Stinger 2']];

  function normSec(v) {
    const ok = (typeof v === 'number') || (typeof v === 'string' && v.trim() !== '');
    const n = ok ? Number(String(v).replace(',', '.')) : NaN;
    if (!Number.isFinite(n)) return 0;
    return Math.round(Math.min(SEC_MAX, Math.max(0, n)) * 10) / 10;
  }
  const arr = v => (Array.isArray(v) ? v : []);

  function clipsFlat(d) {
    const out = [];
    for (const t of arr(d && d.tabs)) for (const c of arr(t && t.slots)) if (c && typeof c.id === 'string') out.push({ id: c.id, name: String(c.name == null ? '' : c.name), type: String(c.type || 'local'), missing: c.missing === true, loop: c.loop === true, tab: String(t.name || '') });
    return out;
  }
  function addOne(items, id) {
    const a = arr(items).slice();
    if (typeof id !== 'string' || !id || a.length >= MAX_ITEMS) return { items: a, added: 0 };
    a.push({ clipId: id, sec: 0 });
    return { items: a, added: 1 };
  }
  function addAll(items, clips) {
    const a = arr(items).slice(); let added = 0, left = 0;
    for (const c of arr(clips)) { if (a.length >= MAX_ITEMS) { left++; continue; } a.push({ clipId: c.id, sec: 0 }); added++; }
    return { items: a, added, left };
  }
  const removeAt = (items, i) => arr(items).filter((_, k) => k !== i);
  function moveItem(items, i, dir) {
    const a = arr(items).slice(), j = i + (dir < 0 ? -1 : 1);
    if (i < 0 || i >= a.length || j < 0 || j >= a.length) return a;
    [a[i], a[j]] = [a[j], a[i]]; return a;
  }
  function setSec(items, i, v) { const a = arr(items).map(x => ({ clipId: x.clipId, sec: x.sec })); if (a[i]) a[i].sec = normSec(v); return a; }
  const clearAll = () => [];

  function rowInfo(item, byId) {
    const c = byId && byId[item && item.clipId] || null, sec = normSec(item && item.sec);
    let hold;
    if (sec > 0) hold = 'Giữ ' + String(sec).replace('.', ',') + ' giây';
    else if (c && c.type === 'local' && c.loop !== true) hold = 'Chạy hết video';
    else hold = 'Giữ ' + DEFAULT_HOLD_SEC + ' giây';
    return { name: c ? c.name : 'Clip đã bị xoá', type: c ? c.type : 'local', missing: !!(c && c.missing), gone: !c, hold };
  }

  function statusText(v) {
    v = v && typeof v === 'object' ? v : {};
    const deck = v.source === 'deck';
    if (v.running) {
      const pos = (v.index >= 0 ? v.index + 1 : 0) + '/' + (v.total || 0), who = deck ? ' bộ "' + (v.deckName || 'bài') + '"' : '';
      if (v.holding) return { text: 'Đang chạy' + who + ' (' + pos + '): đang chờ MC thả phím M rồi sang mục kế', kind: 'hold' };
      if (v.waitingEnded) return { text: 'Đang chạy' + who + ' (' + pos + '): chờ video chạy hết', kind: 'wait' };
      return { text: 'Đang chạy' + who + ' (' + pos + ')' + (v.cycle > 0 ? ' · vòng ' + (v.cycle + 1) : ''), kind: 'run' };
    }
    switch (v.reason) {
      case 'done': return { text: deck ? 'Đã chạy hết các lá của bộ bài' : 'Đã chạy hết danh sách', kind: 'info' };
      case 'nothing': return { text: deck ? 'Đã dừng: không lá nào chạy được (clip hoặc mẫu bị mất?)' : 'Đã dừng: không có mục nào chạy được (file bị mất?)', kind: 'bad' };
      case 'karaoke': return { text: 'Đã dừng: có bài karaoke mới', kind: 'info' };
      case 'nomode': return { text: 'Đã dừng: chế độ KARAOKE không có Bàn LED', kind: 'info' };
      case 'stopped': return { text: 'Đã dừng', kind: 'idle' };
      default: return { text: 'Đang dừng', kind: 'idle' };
    }
  }
  function startFailText(reason) {
    switch (reason) {
      case 'empty': return 'Chưa có mục nào để chạy: thêm clip vào danh sách trước';
      case 'nodeck': return 'Bộ bài này không còn: chọn lại bộ bài';
      case 'nocards': return 'Bộ bài chưa có lá clip hoặc mẫu nào để tự chạy (nhạc, chữ, hiệu ứng và ô trống không tự chạy)';
      case 'nomode': return 'Chế độ KARAOKE không có Bàn LED: chuyển sang FULL hoặc SMIX để tự chạy';
      case 'mc': return 'MC đang bấm M: thả phím M rồi thử lại';
      case 'running': return 'Đang tự chạy rồi';
      case 'idle': return 'Chưa tự chạy';
      case 'LICENSE': return 'Tự chạy là tính năng Pro. Hãy dùng thử hoặc nhập Key.';
      default: return 'Không bắt đầu được';
    }
  }
  const skipText = (name, why, source) => source === 'deck'
    ? 'Tự chạy bỏ qua lá "' + (name || 'không còn') + '": ' + (why === 'take' ? 'không đưa lên LED được' : 'clip hoặc mẫu bị mất')
    : 'Tự chạy bỏ qua "' + (name || 'clip không còn') + '": ' + (why === 'take' ? 'không đưa lên LED được' : 'file bị mất');

  // ---- 21A.4: chạy cả bộ bài
  const RUN_TYPES = ['clip', 'tpl'], KIND_TEXT = { sfx: 'hiệu ứng', local: 'nhạc', yt: 'nhạc YouTube', banner: 'chữ chào mừng', empty: 'ô trống' };
  function cardHold(card, byClip) {
    const sec = normSec(card && card.holdSec);
    if (sec > 0) return 'Giữ ' + String(sec).replace('.', ',') + ' giây';
    const c = card && card.type === 'clip' && byClip ? byClip[card.clipId] : null;
    if (c && c.type === 'local' && c.loop !== true) return 'Chạy hết video';
    return 'Giữ ' + DEFAULT_HOLD_SEC + ' giây';
  }
  function deckRows(deck, byClip) {
    return arr(deck && deck.cards).map(c => {
      const eligible = RUN_TYPES.includes(c && c.type);
      return { id: String(c && c.id || ''), name: String(c && c.label || ''), type: String(c && c.type || ''), icon: String(c && c.icon || ''), eligible, missing: !!(c && c.missing), hold: eligible ? cardHold(c, byClip) : 'Không tự chạy (' + (KIND_TEXT[c && c.type] || 'loại khác') + ')' };
    });
  }
  function deckSummary(deck) {
    const rows = deckRows(deck, null), runnable = rows.filter(r => r.eligible).length;
    return { total: rows.length, runnable, ignored: rows.length - runnable };
  }
  const deckOptionText = deck => 'Bộ bài: ' + String(deck && deck.name || 'Bộ bài') + ' (' + deckSummary(deck).runnable + ' lá chạy được)';

  const api = { MAX_ITEMS, SEC_MAX, FX_OPTIONS, normSec, clipsFlat, addOne, addAll, removeAt, moveItem, setSec, clearAll, rowInfo, statusText, startFailText, skipText, cardHold, deckRows, deckSummary, deckOptionText };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.AutoRunUI = api;
})(typeof window !== 'undefined' ? window : this);
