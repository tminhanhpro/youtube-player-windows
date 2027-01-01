'use strict';
/**
 * U19.2c — Hộp Chat bên MÁY CHỦ (cửa sổ chính) nói chuyện với điện thoại đang kết nối remote.
 * Lõi tin nhắn/giới hạn tốc độ nằm ở main/chatcore.js (U19.2a), đường điện thoại + lệnh cửa sổ chủ ở U19.2b; file này chỉ lo HIỂN THỊ.
 *
 * Quy tắc (plan U19.2):
 *  - Mọi chữ của người khác chỉ gắn bằng textContent (không innerHTML) — tin điện thoại không bao giờ được chèn HTML.
 *  - Chỉ trong RAM: hộp này không lưu gì xuống đĩa/localStorage, không ghi nội dung tin ra log.
 *  - Chỉ FULL/SMIX: KARAOKE không có hộp (R15); hộp tự ẩn bằng CSS khi body có class m-karaoke và open() từ chối.
 *  - Không gọi IPC lúc khởi động: chỉ nghe kênh 'chat-msg' và hỏi `chatList` khi mở hộp / khi có báo đổi (đã đọc, xoá sạch).
 *
 *   fmtTime(at) · badgeText(n) · snippet(text, max) · normMsg(m) · addMsg(list, m) — hàm thuần (test bằng node)
 *   create({ doc, call, on, toast }) -> { open, close, toggle, isOpen, unread, messages, send, sync }
 *     call(method, args) = bridge.call (chatList / chatSend(text) / chatRead); on(channel, cb) = bridge.on; toast(msg)
 */
(function (root) {
  const MAX_LEN = 500, KEEP = 200, NAME_MAX = 24;
  const pad = n => (n < 10 ? '0' : '') + n;

  /** «HH:MM» theo giờ máy; '' nếu thời điểm lạ. */
  function fmtTime(at) {
    const d = new Date(Number(at));
    return isFinite(d.getTime()) ? pad(d.getHours()) + ':' + pad(d.getMinutes()) : '';
  }
  /** Số tin chưa đọc trên huy hiệu: '' (không có) · '1'…'9' · '9+'. */
  function badgeText(n) {
    const k = Math.floor(Number(n));
    return k > 0 ? (k > 9 ? '9+' : String(k)) : '';
  }
  /** Rút gọn theo ký tự Unicode (không chẻ đôi emoji), thêm «…» khi cắt. */
  function snippet(text, max) {
    const cps = Array.from(String(text == null ? '' : text)), m = max > 0 ? Math.floor(max) : 40;
    return cps.length > m ? cps.slice(0, m - 1).join('').trim() + '…' : cps.join('');
  }
  /** Ép một tin từ main về dạng an toàn; sai dạng → null. Không «escape» (nơi hiển thị dùng textContent). */
  function normMsg(m) {
    if (!m || typeof m !== 'object') return null;
    const seq = Math.floor(Number(m.seq)); if (!(seq > 0)) return null;
    const from = m.from === 'host' ? 'host' : m.from === 'phone' ? 'phone' : null; if (!from) return null;
    const text = typeof m.text === 'string' ? Array.from(m.text).slice(0, MAX_LEN).join('') : ''; if (!text) return null;
    const name = Array.from(typeof m.name === 'string' && m.name ? m.name : (from === 'host' ? 'Máy chủ' : 'Điện thoại')).slice(0, NAME_MAX).join('');
    const at = Number(m.at);
    return { seq, from, name, text, at: isFinite(at) ? at : 0 };
  }
  /** Thêm tin vào danh sách nếu mới hơn tin cuối (chống trùng khi vừa nhận kênh báo vừa nhận kết quả gửi). Trả danh sách mới (hoặc chính danh sách cũ nếu bỏ qua). */
  function addMsg(list, m) {
    const n = normMsg(m); if (!n) return list;
    const last = list.length ? list[list.length - 1].seq : 0; if (n.seq <= last) return list;
    const out = list.concat([n]); return out.length > KEEP ? out.slice(out.length - KEEP) : out;
  }

  function create(opt) {
    const doc = (opt && opt.doc) || root.document, call = opt && opt.call, on = opt && opt.on, toast = (opt && opt.toast) || function () {};
    const body = doc.body, $ = id => doc.getElementById(id);
    let msgs = [], unread = 0, box = null, log = null, input = null, opener = null, sending = false, syncing = null;

    // S9.2k: KARAOKE bố cục mới (≥1280 px) có Chat; Cổ điển thì không (R15)
    const newLayout = () => body.classList.contains('kn') && !!root.matchMedia && root.matchMedia('(min-width:1280px)').matches;
    const karaoke = () => body.classList.contains('m-karaoke') && !newLayout();
    const isOpen = () => !!box && !box.hidden && !karaoke();
    const ask = async (m, a) => { try { return typeof call === 'function' ? await call(m, a) : null; } catch (e) { return null; } };

    function setUnread(n) {
      unread = Math.max(0, Math.floor(Number(n)) || 0); const t = badgeText(unread);
      const bd = $('prepChatBadge'); if (bd) { bd.textContent = t; bd.hidden = !t; }
      const pb = $('prepBtn'); if (pb) { if (t) pb.dataset.unread = t; else delete pb.dataset.unread; }   // chữ trên nút CHUẨN BỊ hiện bằng CSS ::after (không đổi textContent của nút)
    }
    function markRead() { setUnread(0); ask('chatRead'); }

    function render(stick) {
      if (!log) return;
      const near = log.scrollHeight - log.scrollTop - log.clientHeight < 60;
      log.textContent = '';
      if (!msgs.length) {
        const e = doc.createElement('div'); e.className = 'chatempty'; e.textContent = 'Chưa có tin nào. Điện thoại đã kết nối remote sẽ nhắn ở đây.'; log.appendChild(e);
        return;
      }
      for (const m of msgs) {
        const row = doc.createElement('div'); row.className = 'chatmsg' + (m.from === 'host' ? ' me' : ''); row.dataset.seq = String(m.seq);
        const meta = doc.createElement('div'); meta.className = 'chatmeta'; meta.textContent = (m.from === 'host' ? 'Bạn' : m.name) + (fmtTime(m.at) ? ' · ' + fmtTime(m.at) : '');
        const txt = doc.createElement('div'); txt.className = 'chattxt'; txt.textContent = m.text;
        row.appendChild(meta); row.appendChild(txt); log.appendChild(row);
      }
      if (stick || near) log.scrollTop = log.scrollHeight;
    }

    function build() {
      if (box) return;
      box = doc.createElement('section'); box.id = 'chatBox'; box.className = 'chatbox'; box.hidden = true;
      box.setAttribute('role', 'dialog'); box.setAttribute('aria-label', 'Chat với điện thoại');
      const head = doc.createElement('div'); head.className = 'chathead';
      const title = doc.createElement('b'); title.textContent = 'Chat với điện thoại';
      const x = doc.createElement('button'); x.type = 'button'; x.className = 'chatx nav'; x.setAttribute('aria-label', 'Đóng hộp Chat'); x.title = 'Đóng (Esc)'; x.textContent = '✕';
      head.appendChild(title); head.appendChild(x);
      log = doc.createElement('div'); log.className = 'chatlog'; log.setAttribute('role', 'log'); log.setAttribute('aria-live', 'polite');
      const hint = doc.createElement('div'); hint.className = 'chathint'; hint.textContent = 'Chỉ điện thoại đã kết nối remote thấy tin. Tin chỉ lưu trong bộ nhớ, tắt app là mất.';
      const row = doc.createElement('div'); row.className = 'chatrow';
      input = doc.createElement('input'); input.type = 'text'; input.className = 'chatin nav'; input.maxLength = MAX_LEN; input.autocomplete = 'off';
      input.placeholder = 'Nhắn cho điện thoại…'; input.setAttribute('aria-label', 'Tin nhắn gửi điện thoại');
      const go = doc.createElement('button'); go.type = 'button'; go.className = 'chatsend nav'; go.textContent = 'Gửi';
      row.appendChild(input); row.appendChild(go);
      box.appendChild(head); box.appendChild(log); box.appendChild(hint); box.appendChild(row); body.appendChild(box);
      x.onclick = () => close();
      go.onclick = () => send();
      // Phím trong hộp không lọt ra phím tắt của app (Space/M/L/số…); chỉ Esc đóng, Enter gửi (bỏ qua Enter đang gõ dấu tiếng Việt/IME).
      box.addEventListener('keydown', e => {
        e.stopPropagation();
        if (e.key === 'Escape') { e.preventDefault(); close(); }
        else if (e.key === 'Enter' && e.target === input && !e.isComposing && e.keyCode !== 229) { e.preventDefault(); send(); }
      });
      box.addEventListener('keyup', e => e.stopPropagation());
    }

    /** Hỏi main danh sách tin hiện có (dùng khi mở hộp và khi có báo «đã đọc/xoá sạch»). */
    function sync() {
      if (syncing) return syncing;
      syncing = (async () => {
        const r = await ask('chatList');
        if (r && Array.isArray(r.msgs)) {
          let l = []; for (const m of r.msgs) l = addMsg(l, m); msgs = l;
          if (isOpen()) { setUnread(0); render(true); } else setUnread(r.unread);
        }
        return !!(r && Array.isArray(r.msgs));
      })().finally(() => { syncing = null; });
      return syncing;
    }

    async function send() {
      if (!input || sending) return false;
      const text = input.value.trim(); if (!text) return false;
      sending = true;
      try {
        const r = await ask('chatSend', [text]);
        if (r && r.ok) { input.value = ''; msgs = addMsg(msgs, r.msg); render(true); return true; }
        if (r && r.why === 'RATE') toast('Gửi nhanh quá — đợi vài giây rồi gửi tiếp');
        else if (r && r.why === 'EMPTY') input.value = '';
        else toast('Không gửi được tin');
        return false;
      } finally { sending = false; if (isOpen()) input.focus(); }
    }

    function open() {
      if (karaoke()) return false;
      build(); opener = doc.activeElement; box.hidden = false; render(true); markRead();
      sync().then(() => { if (isOpen()) input.focus({ preventScroll: true }); });
      input.focus({ preventScroll: true });
      return true;
    }
    function close() {
      if (!box || box.hidden) return;
      box.hidden = true;
      if (opener && opener !== body && opener.isConnected && opener.getClientRects().length) { try { opener.focus({ preventScroll: true }); } catch (e) { /* bỏ qua */ } }
      opener = null;
    }

    if (typeof on === 'function') on('chat-msg', d => {
      if (!d || typeof d !== 'object') return;
      const m = normMsg(d.msg);
      if (!m) { sync(); return; }                                   // báo «đã đọc» / «xoá sạch» (không kèm tin) → hỏi lại cho khớp
      const before = msgs; msgs = addMsg(msgs, m);
      if (msgs === before) return;                                    // tin đã có (trùng)
      if (isOpen()) { render(); if (m.from === 'phone') markRead(); }
      else {
        setUnread(Number(d.unread));
        if (m.from === 'phone' && !karaoke()) toast('💬 ' + m.name + ': ' + snippet(m.text, 40), 3500);
      }
    });

    return { open, close, toggle: () => (isOpen() ? (close(), false) : open()), isOpen, unread: () => unread, messages: () => msgs.slice(), send, sync };
  }

  const api = { MAX_LEN, KEEP, NAME_MAX, fmtTime, badgeText, snippet, normMsg, addMsg, create };
  root.ytpChatUi = api;
  if (typeof module === 'object' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
