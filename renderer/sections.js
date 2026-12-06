'use strict';
/**
 * UX.2c — «Đoạn» của buổi tiệc & gợi ý nút theo đoạn (LOGIC THUẦN, chạy được bằng node; main và renderer cùng dùng).
 *
 * Mỗi lá bài trong Kịch Bản có thể có trường `section` (id đoạn, tuỳ chọn — R2: thiếu = không đánh dấu). Đoạn hiệu lực của một lá là
 * đoạn của chính nó, nếu không có thì thừa hưởng đoạn của lá đứng trước (chỉ cần đánh dấu lá ĐẦU mỗi đoạn). Lá trước mọi dấu = không đoạn.
 * Cấu hình (của MÁY NÀY, không đi theo file Dự án, không bị «Về mặc định» đụng): { on, sections:[{ id, name, hints:[mã lệnh] }] }.
 * Gợi ý CHỈ hiện nút liên quan; KHÔNG tự bấm, KHÔNG tự đổi bố cục. Mã lệnh lấy từ sổ lệnh (renderer/commands.js); mã không có trong
 * sổ / không chạy ở chế độ hiện tại thì bị bỏ qua khi hiện.
 *
 *   defaults()                       -> cấu hình mẫu (7 đoạn: Đón khách · Khai tiệc · Phát biểu · Nghi lễ · Cắt bánh · Tiệc/Karaoke · Kết thúc)
 *   normalize(raw)                   -> cấu hình hợp lệ (giá trị lạ -> mặc định, không ném lỗi — R4); tối đa MAX_SECTIONS đoạn, MAX_HINTS gợi ý/đoạn
 *   cleanId(v) -> id hợp lệ | ''     · nameOf(cfg, id) -> tên | ''
 *   addSection(cfg, name) · renameSection(cfg, id, name) · removeSection(cfg, id) · setHints(cfg, id, ids) · setOn(cfg, on) · resetSections(cfg)
 *                                    -> bản mới đã chuẩn hoá (không sửa bản cũ); addSection trả { cfg, id } hoặc { cfg, id: null } khi đã đủ
 *   effective(deck, cfg)             -> { [cardId]: sectionId | null } (có thừa hưởng; id không còn trong cấu hình = null)
 *   outline(deck, cfg)               -> [{ id, name, count, first }] theo thứ tự xuất hiện trong bộ bài
 *   pick(deck, live, cfg, override)  -> { id, name, source:'override'|'current'|'next' } | null — đoạn đang chạy (hoặc sắp chạy)
 *   labelOf(cmdId, fallback)         -> nhãn ngắn của nút gợi ý · HINT_LABELS = các lệnh được chọn khi sửa bảng gợi ý
 *   hintsFor(cfg, sectionId, available) -> [mã lệnh] đã lọc theo `available` (mảng hoặc Set), bỏ trùng, tối đa MAX_HINTS
 */
(function (root) {
  const MAX_SECTIONS = 12, MAX_HINTS = 6, MAX_NAME = 24;
  const ID_OK = /^[a-z0-9][a-z0-9-]{0,23}$/, CMD_OK = /^[a-z0-9][a-z0-9+\-]{0,39}$/;
  const DEFAULT_SECTIONS = Object.freeze([
    { id: 'don-khach', name: 'Đón khách', hints: ['banner', 'play', 'standby'] },
    { id: 'khai-tiec', name: 'Khai tiệc', hints: ['banner', 'cheer', 'fade-music'] },
    { id: 'phat-bieu', name: 'Phát biểu', hints: ['mc', 'banner', 'standby'] },
    { id: 'nghi-le', name: 'Nghi lễ', hints: ['tpl-event', 'mc', 'standby'] },
    { id: 'cat-banh', name: 'Cắt bánh', hints: ['led-replay', 'cheer', 'ftb'] },
    { id: 'tiec-karaoke', name: 'Tiệc / Karaoke', hints: ['karaoke-led', 'next', 'cheer'] },
    { id: 'ket-thuc', name: 'Kết thúc', hints: ['fade-music', 'banner', 'blackout'] }
  ]);

  // Nhãn ngắn cho nút gợi ý và danh sách lệnh người dùng được chọn khi sửa bảng gợi ý (Cài đặt → Giao diện). Chỉ lệnh KHÔNG nguy hiểm, KHÔNG cần xác nhận.
  const HINT_LABELS = Object.freeze({ banner: 'Chữ chào mừng', play: 'Phát / Dừng', next: 'Bài tiếp', mc: 'MC nói', 'fade-music': 'Fade nhạc', standby: 'Màn chờ', blackout: 'Blackout', cheer: 'Cổ vũ',
    'led-replay': 'Replay', ftb: 'FTB', 'karaoke-led': 'Karaoke ↔ LED', 'tpl-event': 'Mẫu cưới', autorun: 'Tự chạy', cut: 'CUT', fade: 'FADE', 'map-led': 'Map LED', 'go-stop': 'Dừng hiệu ứng & nhạc' });
  const labelOf = (id, fallback) => HINT_LABELS[id] || String(fallback || id);
  const cleanId = v => (typeof v === 'string' && ID_OK.test(v) ? v : '');
  const cleanName = v => Array.from(String(v == null ? '' : v).replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim()).slice(0, MAX_NAME).join('');
  const cleanHints = v => { const out = []; for (const h of Array.isArray(v) ? v : []) if (typeof h === 'string' && CMD_OK.test(h) && !out.includes(h)) { out.push(h); if (out.length >= MAX_HINTS) break; } return out; };
  const clone = o => JSON.parse(JSON.stringify(o));

  function defaults() { return { on: true, sections: clone(DEFAULT_SECTIONS) }; }

  function normalize(raw) {
    const o = raw && typeof raw === 'object' && !Array.isArray(raw) ? raw : {};
    const on = typeof o.on === 'boolean' ? o.on : true;
    if (!Array.isArray(o.sections)) return { on, sections: clone(DEFAULT_SECTIONS) };
    const sections = [], seen = new Set();
    for (const s of o.sections) {
      if (!s || typeof s !== 'object') continue;
      const id = cleanId(s.id); if (!id || seen.has(id)) continue;
      const def = DEFAULT_SECTIONS.find(d => d.id === id), name = cleanName(s.name) || (def ? def.name : '');
      if (!name) continue;
      seen.add(id); sections.push({ id, name, hints: s.hints === undefined && def ? def.hints.slice() : cleanHints(s.hints) });
      if (sections.length >= MAX_SECTIONS) break;
    }
    return { on, sections: sections.length ? sections : clone(DEFAULT_SECTIONS) };
  }

  const find = (cfg, id) => (cfg && Array.isArray(cfg.sections) ? cfg.sections.find(s => s.id === id) || null : null);
  const nameOf = (cfg, id) => { const s = find(cfg, id); return s ? s.name : ''; };

  function addSection(cfg, name) {
    const c = normalize(cfg), nm = cleanName(name);
    if (!nm || c.sections.length >= MAX_SECTIONS) return { cfg: c, id: null };
    let id; do { id = 'x' + Math.floor(Math.random() * 0xffffff).toString(16).padStart(6, '0'); } while (c.sections.some(s => s.id === id));
    c.sections.push({ id, name: nm, hints: [] });
    return { cfg: c, id };
  }
  function renameSection(cfg, id, name) { const c = normalize(cfg), s = find(c, id), nm = cleanName(name); if (s && nm) s.name = nm; return c; }
  function removeSection(cfg, id) { const c = normalize(cfg); if (c.sections.length > 1) c.sections = c.sections.filter(s => s.id !== id); return c; }
  function setHints(cfg, id, ids) { const c = normalize(cfg), s = find(c, id); if (s) s.hints = cleanHints(ids); return c; }
  function setOn(cfg, on) { const c = normalize(cfg); if (typeof on === 'boolean') c.on = on; return c; }
  function resetSections(cfg) { return { on: normalize(cfg).on, sections: clone(DEFAULT_SECTIONS) }; }

  function effective(deck, cfg) {
    const out = {}; let cur = null;
    for (const c of deck && Array.isArray(deck.cards) ? deck.cards : []) {
      const own = cleanId(c && c.section); if (own) cur = own;
      out[c.id] = cur && find(cfg, cur) ? cur : null;
    }
    return out;
  }
  function outline(deck, cfg) {
    const eff = effective(deck, cfg), out = [];
    for (const c of deck && Array.isArray(deck.cards) ? deck.cards : []) {
      const id = eff[c.id]; if (!id) continue;
      const last = out[out.length - 1];
      if (last && last.id === id) last.count++; else out.push({ id, name: nameOf(cfg, id), count: 1, first: c.id });
    }
    return out;
  }
  function pick(deck, live, cfg, override) {
    const ov = cleanId(override);
    if (ov && find(cfg, ov)) return { id: ov, name: nameOf(cfg, ov), source: 'override' };
    if (!deck || !Array.isArray(deck.cards)) return null;
    const eff = effective(deck, cfg), lv = live && typeof live === 'object' ? live : {};
    for (const [key, src] of [['last', 'current'], ['next', 'next']]) { const id = lv[key] ? eff[lv[key]] : null; if (id) return { id, name: nameOf(cfg, id), source: src }; }
    return null;
  }
  function hintsFor(cfg, sectionId, available) {
    const s = find(cfg, sectionId); if (!s) return [];
    const av = available instanceof Set ? available : new Set(Array.isArray(available) ? available : []);
    return cleanHints(s.hints).filter(h => av.has(h));
  }

  const api = { MAX_SECTIONS, MAX_HINTS, MAX_NAME, DEFAULT_SECTIONS, HINT_LABELS, labelOf, defaults, normalize, cleanId, nameOf, addSection, renameSection, removeSection, setHints, setOn, resetSections, effective, outline, pick, hintsFor };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.ytpSections = api;
})(typeof window !== 'undefined' ? window : globalThis);
