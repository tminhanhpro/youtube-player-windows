'use strict';
/**
 * UX.8 — Tìm lệnh nhanh (Ctrl+Shift+P). Logic thuần + bộ điều khiển hộp thoại mỏng.
 * Đọc từ sổ lệnh UX.1 (renderer/commands.js); KHÔNG tự chạy gì ngoài `opts.run(id)` do dashboard.js đưa vào
 * (đi qua reg.run nên luật ĐANG DIỄN và lệnh `danger` vẫn áp dụng).
 *
 *   fold(s)                       -> chữ thường, bỏ dấu tiếng Việt (đ → d), ký tự lạ → khoảng trắng
 *   search(cmds, q, opts)         -> [{ cmd, score }] xếp hạng; opts: { limit=12, recent:[id], exclude:Set }
 *                                    q rỗng → lệnh dùng gần đây, rồi lệnh Tầng 2/3 (việc nằm sâu); không khớp → []
 *   hidden(id)                    -> lệnh phụ thuộc ngữ cảnh (menu chuột phải của clip, nút chỉ có nghĩa trong ô tìm bài) KHÔNG hiện
 *   create(opts) / mount(opts)    -> bộ điều khiển DOM (mount chỉ chạy trong trình duyệt)
 * Không có ở KARAOKE (R15): mount().open() từ chối khi opts.getMode() === 'KARAOKE'.
 */
(function (root) {
  const fold = s => String(s == null ? '' : s).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd')
    .replace(/[^a-z0-9+\-]+/g, ' ').replace(/\s+/g, ' ').trim();

  // Từ đồng nghĩa / tên gọi ngoài đời (đã bỏ dấu khi so khớp). Chỉ để gõ nhanh, không đổi nhãn hiển thị.
  const ALIASES = {
    blackout: 'black out den man hinh tat man hinh khan cap', standby: 'man cho standby cho', 'led-open': 'mo led mo tv mo man hinh lon output',
    'led-close': 'dong led tat led tat tv', ftb: 'fade to black ve den', 'karaoke-led': 'chuyen karaoke led doi karaoke',
    cut: 'cat chuyen ngay', fade: 'mo dan chuyen mem', 'quick-play': 'phat nhanh',
    'led-replay': 'replay xem lai phat lai man led', 'song-replay': 'phat lai bai hat lai tu dau', cheer: 'co vu hieu ung phao giay',
    banner: 'chu chao mung loi chao welcome', mc: 'mc noi ha nhac nho nhac', 'fade-music': 'fade out tat dan nhac',
    'tpl-edit': 'mau cuoi template soan mau thiep', 'tpl-event': 'mau cuoi thong tin le cuoi co dau chu re ten', 'tpl-add': 'mau cuoi template dat mau',
    'map-led': 'mapping vung led ban do', testpattern: 'test pattern thu man hinh luoi', 'prep-test': 'test pattern thu man hinh luoi',
    download: 'tai san offline tai ve tai nhac yt-dlp', library: 'nhac trong may thu vien offline', fav: 'yeu thich favorite tim',
    deck: 'kich ban deck bo bai', sfx: 'hieu ung rieng am thanh', 'prep-check': 'kiem tra truoc gio g preflight truoc khi dien',
    prep: 'chuan bi truoc gio', 'show-mode': 'dang dien chuan bi khoa live', record: 'ghi hinh quay man hinh recording', live: 'phat truc tiep stream youtube facebook',
    autorun: 'tu chay tu dong auto', 'autorun-toggle': 'tu chay bat tat auto', 'reset-defaults': 've mac dinh reset cai lai', 'settings-app': 'cai dat setting',
    'settings-win': 'cai dat setting', 'proj-new': 'du an moi new', 'proj-save': 'luu du an save', 'proj-open': 'mo du an open', 'proj-undo': 'hoan tac mo du an undo',
    'proj-pack': 'luu kem file dong goi du an', 'out-toggle': 'bat output tat output xuat man hinh', 'out-fs': 'toan man hinh thu fullscreen',
    longview: 'long view xem xa hang cho bai sap toi', qr: 'ma qr dien thoai remote ket noi', theme: 'sang toi dark light giao dien',
    go: 'tiep theo next chay la bai', 'go-back': 'lui la', 'go-skip': 'bo qua la', 'go-stop': 'dung hieu ung nhac'
  };
  const EXCLUDE = new Set(['clip-loop', 'clip-audio', 'clip-tpl', 'clip-fx', 'clip-cam', 'clip-fxopt', 'clip-rename', 'clip-del',   // menu chuột phải của một clip: cần chuột đã trỏ vào clip
    'search-clear', 'search-go', 'search-more', 'chip-clear', 'tbar-slot', 'fade-opts']);                              // nút phụ của ô tìm bài / T-Bar: tìm bằng lệnh không có nghĩa
  const hidden = id => EXCLUDE.has(id);

  function prep(c) {
    const label = fold(c.label), id = fold(c.id), words = label.split(' ').filter(Boolean), alias = fold(ALIASES[c.id] || '');
    return { label, id, idSp: id.replace(/-/g, ' ').trim(), words, alias, aliasWords: alias.split(' ').filter(Boolean), group: fold(c.group || ''),
      initials: words.map(w => w[0]).join(''), packed: label.replace(/ /g, '') };
  }
  const subseq = (t, s) => { let i = 0; for (const ch of s) { if (ch === t[i]) i++; if (i === t.length) return true; } return false; };

  function scoreToken(t, f) {
    let best = 0; const up = n => { if (n > best) best = n; };
    if (f.id === t || f.idSp === t) up(130); else if (f.id.startsWith(t) || f.idSp.startsWith(t)) up(105);
    if (f.idSp.split(' ').some(w => w.startsWith(t))) up(92);                          // «replay» ~ song-replay: một phần của id cũng tính
    const wi = f.words.findIndex(w => w.startsWith(t));
    if (wi >= 0) up(100 - Math.min(wi, 5) * 3); else if (f.label.includes(t)) up(70);
    if (f.aliasWords.some(w => w.startsWith(t))) up(80); else if (f.alias.includes(t)) up(50);
    if (f.group === t || f.group.startsWith(t)) up(20);
    if (t.length >= 2 && f.initials.startsWith(t)) up(60);                            // viết tắt: «tm» → Tải Về Máy… «kt» → Kiểm Tra
    if (best === 0 && t.length >= 3 && subseq(t, f.packed)) up(25);                    // gõ thiếu chữ: «cuoi» ~ «cuoi»; «blkout» ~ «blackout»
    if (best === 0 && t.length >= 3 && subseq(t, f.id.replace(/[- ]/g, ''))) up(25);
    return best;
  }

  function search(cmds, q, opts) {
    opts = opts || {}; const limit = opts.limit > 0 ? Math.floor(opts.limit) : 12, ex = opts.exclude instanceof Set ? opts.exclude : null;
    const list = (Array.isArray(cmds) ? cmds : []).filter(c => c && typeof c.id === 'string' && typeof c.label === 'string' && !hidden(c.id) && !(ex && ex.has(c.id)));
    const query = fold(q);
    if (!query) {
      const rec = [...new Set(Array.isArray(opts.recent) ? opts.recent : [])].map(id => list.find(c => c.id === id)).filter(Boolean);
      const seen = new Set(rec.map(c => c.id)), deep = list.filter(c => !seen.has(c.id) && c.tier >= 2);
      return rec.concat(deep).slice(0, limit).map((cmd, i) => ({ cmd, score: 1000 - i }));
    }
    const toks = query.split(' ').filter(Boolean), out = [];
    list.forEach((cmd, order) => {
      const f = prep(cmd); let total = 0;
      for (const t of toks) { const s = scoreToken(t, f); if (!s) return; total += s; }
      if (toks.length > 1) { if (f.label.includes(query)) total += 40; else if (f.alias.includes(query)) total += 30; }
      if (f.label === query || f.idSp === query) total += 200; else if (f.label.startsWith(query)) total += 60;
      out.push({ cmd, score: total, order });
    });
    out.sort((a, b) => b.score - a.score || (a.cmd.tier || 9) - (b.cmd.tier || 9) || a.order - b.order);
    return out.slice(0, limit).map(o => ({ cmd: o.cmd, score: o.score }));
  }

  // ------------------------------------------------------------------ bộ điều khiển DOM (chỉ trong trình duyệt)
  /**
   * opts: { doc, reg, getMode(), run(id, ctx) -> {ok,reason}, confirm(cmd, go), toast(msg), onOpen(), onClose(), blocked?(cmd) -> 'hold'|'hide'|null }
   */
  function create(opts) {
    const doc = opts.doc, recent = []; let el = null, input = null, listEl = null, items = [], sel = 0, prevFocus = null;
    const isOpen = () => !!el;
    const mode = () => (opts.getMode ? opts.getMode() : 'FULL');
    function visible() {
      const m = mode(); return opts.reg.list({ mode: m });
    }
    function draw() {
      const res = search(visible(), input.value, { recent, limit: 12 }); items = res.map(r => r.cmd); sel = Math.min(sel, Math.max(0, items.length - 1));
      listEl.innerHTML = '';
      if (!items.length) { const e = doc.createElement('div'); e.className = 'cpal-empty'; e.textContent = 'Không có lệnh nào khớp «' + input.value.trim() + '»'; listEl.appendChild(e); return; }
      items.forEach((c, i) => {
        const b = doc.createElement('div'); b.className = 'cpal-item' + (i === sel ? ' sel' : ''); b.setAttribute('role', 'option'); b.setAttribute('aria-selected', String(i === sel)); b.dataset.cmd = c.id;
        const t = doc.createElement('span'); t.className = 'cpal-t'; t.textContent = c.label; b.appendChild(t);
        const g = doc.createElement('span'); g.className = 'cpal-g'; g.textContent = (c.group || '') + ' · Tầng ' + c.tier; b.appendChild(g);
        const tags = []; if (c.hotkey) tags.push(c.hotkey); if (c.danger || c.confirm) tags.push('hỏi lại'); const bl = opts.blocked ? opts.blocked(c) : null; if (bl) tags.push(bl === 'hold' ? '🔒 giữ nút' : '🔒 đang diễn');
        if (tags.length) { const k = doc.createElement('span'); k.className = 'cpal-k'; k.textContent = tags.join(' · '); b.appendChild(k); }
        b.onmousedown = e => e.preventDefault();
        b.onclick = () => { sel = i; choose(); };
        b.onmousemove = () => { if (sel !== i) { sel = i; mark(); } };
        listEl.appendChild(b);
      });
    }
    function mark() {
      [...listEl.querySelectorAll('.cpal-item')].forEach((b, i) => { b.classList.toggle('sel', i === sel); b.setAttribute('aria-selected', String(i === sel)); if (i === sel && b.scrollIntoView) b.scrollIntoView({ block: 'nearest' }); });
    }
    function choose() {
      const c = items[sel]; if (!c) return;
      close();
      const go = ctx => {
        const r = opts.run(c.id, Object.assign({ mode: mode() }, ctx || {}));
        if (r && r.ok) { const i = recent.indexOf(c.id); if (i >= 0) recent.splice(i, 1); recent.unshift(c.id); recent.length = Math.min(recent.length, 6); }
        else if (opts.toast) opts.toast('Không chạy được «' + c.label + '» (' + ((r && r.reason) || 'lỗi') + ')');
      };
      if (c.confirm && opts.confirm) opts.confirm(c, () => go({ confirmed: true })); else go();   // lệnh nguy hiểm: luôn hỏi lại (R13); khẩn cấp không có `confirm` nên chạy ngay
    }
    function onKey(e) {
      if (!el) return;
      if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); close(); return; }
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); e.stopPropagation(); if (items.length) { sel = (sel + (e.key === 'ArrowDown' ? 1 : -1) + items.length) % items.length; mark(); } return; }
      if (e.key === 'Enter') { e.preventDefault(); e.stopPropagation(); if (!e.repeat) choose(); return; }
      if (e.key === 'Tab') { e.preventDefault(); e.stopPropagation(); }
    }
    function open() {
      if (isOpen()) return false;
      if (mode() === 'KARAOKE') return false;                                     // R15
      prevFocus = doc.activeElement;
      el = doc.createElement('div'); el.className = 'cpal-ov'; el.setAttribute('role', 'dialog'); el.setAttribute('aria-label', 'Tìm lệnh');
      const box = doc.createElement('div'); box.className = 'cpal'; el.appendChild(box);
      input = doc.createElement('input'); input.type = 'text'; input.className = 'cpal-in'; input.placeholder = 'Gõ tên lệnh… (không dấu cũng được: black, replay, mau cuoi, tai san)'; input.setAttribute('aria-label', 'Tìm lệnh'); input.autocomplete = 'off'; input.spellcheck = false;
      box.appendChild(input);
      listEl = doc.createElement('div'); listEl.className = 'cpal-list'; listEl.setAttribute('role', 'listbox'); box.appendChild(listEl);
      const hint = doc.createElement('div'); hint.className = 'cpal-hint'; hint.textContent = '↑↓ chọn · Enter chạy · Esc đóng'; box.appendChild(hint);
      el.addEventListener('mousedown', e => { if (e.target === el) { e.preventDefault(); close(); } });
      input.addEventListener('input', () => { sel = 0; draw(); });
      doc.addEventListener('keydown', onKey, true);
      doc.body.appendChild(el); if (opts.onOpen) opts.onOpen(); sel = 0; draw(); input.focus();
      return true;
    }
    function close() {
      if (!el) return false;
      doc.removeEventListener('keydown', onKey, true); el.remove(); el = input = listEl = null; items = [];
      if (opts.onClose) opts.onClose();
      if (prevFocus && prevFocus.isConnected && prevFocus.focus) prevFocus.focus({ preventScroll: true }); prevFocus = null;
      return true;
    }
    return { open, close, isOpen, toggle: () => (isOpen() ? close() : open()), recent: () => recent.slice() };
  }

  const api = { fold, search, hidden, create, ALIASES };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.ytpPalette = api;
})(typeof window !== 'undefined' ? window : globalThis);
