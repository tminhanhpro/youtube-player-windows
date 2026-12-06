'use strict';
/**
 * UX.11a — THANH TRÊN: nhãn chữ, gom «… Thêm», nhãn phím tắt, kiểu mở menu (LOGIC THUẦN, không DOM/Electron/đĩa; dùng chung cho main/store.js và dashboard.js).
 * Chỉ áp cho FULL/SMIX — KARAOKE giữ thanh trên như cũ (R15): mọi hàm ở đây trả «không làm gì» khi mode = KARAOKE hoặc lạ.
 * Lưu ở `Settings.uiTopbar` — tuỳ chọn của MÁY NÀY: KHÔNG đi theo file Dự án (R2), KHÔNG bị «Về mặc định» đụng (KEPT), KHÔNG có đường từ điện thoại.
 *
 * state = { labels:boolean (hiện chữ cạnh biểu tượng khi đủ chỗ), openBy:'click'|'hover'|'context' (cách mở thêm các menu ở thanh trên) }
 *   normalize(raw) · defaults() · setLabels(state,on) · setOpenBy(state,v)
 *   triggers(state)                    -> { click:true, hover:bool, context:bool }   bấm trái LUÔN mở được; chọn «di chuột»/«chuột phải» là THÊM cách mở, không thay thế
 *   rank(items, usage)                 -> [id] từ «giữ lâu nhất» đến «gom vào Thêm đầu tiên»: Tầng nhỏ trước, rồi dùng nhiều trước, rồi thứ tự gốc.
 *                                         items = [{id, tier, base?}]; usage = state của renderer/usage.js (counts) hoặc null
 *   plan(input)                        -> { labels, hide:[id], overflow:[id], fits }   (xem bên dưới)
 *   keyLabel(hotkey) · withKey(label, hotkey) · rowsFor(ids, reg)
 *   MENUS · action(state, mode, evt, isOpen) -> 'open'|'close'|'none'   (UX.11e) quyết định khi rê chuột / bấm chuột phải lên nút mở menu ở thanh trên (xem dưới)
 *
 * plan(input): input = { avail, fixed, gap?, savers:[{id,w}], tools:[{id,wLabel,wIcon}] (đã xếp theo rank), moreW, labels }
 *   Thang rút gọn (mỗi nấc chỉ làm khi nấc trước vẫn chưa vừa):
 *     1) giữ chữ + hiện đủ, 2) ẩn dần các mục «chữ phụ» (savers, theo thứ tự đưa vào: tên app, chữ trạng thái…), 3) bỏ chữ cạnh biểu tượng,
 *     4) gom từng nút công cụ vào «… Thêm» — nút xếp CUỐI rank đi trước — cho tới khi vừa. Luôn trả kết quả, không ném lỗi (R4).
 *   fits=false khi gom hết vẫn tràn (cửa sổ quá hẹp): vẫn trả cách gần vừa nhất.
 */
(function (root) {
  const OPEN_BY = ['click', 'hover', 'context'], MODES = ['FULL', 'SMIX'];
  const HOVER_OPEN_MS = 250, HOVER_CLOSE_MS = 400;
  const defaults = () => ({ labels: true, openBy: 'click' });
  const isObj = o => o && typeof o === 'object' && !Array.isArray(o);
  const okId = id => typeof id === 'string' && /^[a-z0-9][a-z0-9+\-]{0,39}$/.test(id);

  function normalize(raw) {
    const o = isObj(raw) ? raw : {}, out = defaults();
    if (typeof o.labels === 'boolean') out.labels = o.labels;
    if (typeof o.openBy === 'string' && OPEN_BY.includes(o.openBy)) out.openBy = o.openBy;
    return out;
  }
  const setLabels = (st, on) => Object.assign(normalize(st), { labels: on === true });
  const setOpenBy = (st, v) => { const s = normalize(st); if (typeof v === 'string' && OPEN_BY.includes(v)) s.openBy = v; return s; };
  const active = mode => MODES.includes(mode);
  function triggers(st, mode) {
    const s = normalize(st);
    if (mode !== undefined && !active(mode)) return { click: true, hover: false, context: false };   // KARAOKE: như cũ (R15)
    return { click: true, hover: s.openBy === 'hover', context: s.openBy === 'context' };
  }

  function rank(items, usage) {
    if (!Array.isArray(items)) return [];
    const counts = usage && isObj(usage.counts) ? usage.counts : {}, seen = new Set(), rows = [];
    items.forEach((it, i) => {
      if (!isObj(it) || !okId(it.id) || seen.has(it.id)) return; seen.add(it.id);
      const tier = [1, 2, 3].includes(it.tier) ? it.tier : 3, n = Math.floor(Number(counts[it.id])) || 0, base = Number.isFinite(it.base) ? it.base : i;
      rows.push({ id: it.id, tier, n: n > 0 ? n : 0, base });
    });
    rows.sort((a, b) => a.tier - b.tier || b.n - a.n || a.base - b.base);
    return rows.map(r => r.id);
  }

  const w = x => (Number.isFinite(x) && x > 0 ? x : 0);
  function plan(input) {
    const o = isObj(input) ? input : {}, avail = w(o.avail), fixed = w(o.fixed), gap = w(o.gap), moreW = w(o.moreW), wantLabels = o.labels !== false;
    const savers = (Array.isArray(o.savers) ? o.savers : []).filter(s => isObj(s) && okId(s.id)).map(s => ({ id: s.id, w: w(s.w) }));
    const tools = (Array.isArray(o.tools) ? o.tools : []).filter(t => isObj(t) && okId(t.id)).map(t => ({ id: t.id, wl: w(t.wLabel), wi: w(t.wIcon) }));
    const sum = (arr, f) => arr.reduce((a, x) => a + f(x), 0);
    const need = (k, labels, keep, more) => fixed - sum(savers.slice(0, k), s => s.w) + sum(tools.slice(0, keep), t => (labels ? t.wl : t.wi)) + gap * (keep + (more ? 1 : 0)) + (more ? moreW : 0);
    for (const labels of wantLabels ? [true, false] : [false]) for (let k = 0; k <= savers.length; k++)
      if (need(k, labels, tools.length, false) <= avail) return { labels, hide: savers.slice(0, k).map(s => s.id), overflow: [], fits: true };
    const hide = savers.map(s => s.id);                                       // gom nút: ẩn hết chữ phụ, chỉ còn biểu tượng
    for (let keep = tools.length - 1; keep >= 0; keep--)
      if (need(savers.length, false, keep, true) <= avail) return { labels: false, hide, overflow: tools.slice(keep).map(t => t.id), fits: true };
    return { labels: false, hide, overflow: tools.map(t => t.id), fits: need(savers.length, false, 0, true) <= avail };
  }

  /** Nhãn phím cho người đọc: 'Ctrl+Shift+P' giữ nguyên; một ký tự in hoa; '+'/'-' viết rõ; rỗng/lạ -> ''. */
  function keyLabel(hotkey) {
    if (typeof hotkey !== 'string') return '';
    const t = hotkey.trim().slice(0, 24); if (!t) return '';
    if (t === '+') return '+'; if (t === '-') return '−';
    return t.split('+').map(p => (p.length === 1 ? p.toUpperCase() : p.charAt(0).toUpperCase() + p.slice(1))).join('+');
  }
  const withKey = (label, hotkey) => { const k = keyLabel(hotkey); return String(label == null ? '' : label) + (k ? ' (' + k + ')' : ''); };

  /** Các dòng trong «… Thêm»: [{id, label, hotkey, el}] theo đúng thứ tự `ids`; id không còn đăng ký thì bỏ. reg.get(id) (sổ lệnh UX.1). */
  function rowsFor(ids, reg) {
    const out = [];
    if (!Array.isArray(ids) || !reg || typeof reg.get !== 'function') return out;
    for (const id of ids) { const c = okId(id) ? reg.get(id) : null; if (c) out.push({ id: c.id, label: String(c.label || c.id), hotkey: keyLabel(c.hotkey), el: c.el || null }); }
    return out;
  }

  /** UX.11e — 5 menu ở thanh trên được áp «mở bằng di chuột / chuột phải» (nút → khung menu). KARAOKE không bao giờ áp (R15). */
  const MENUS = [
    { id: 'prep', btn: 'prepBtn', pop: 'prepPop' }, { id: 'led', btn: 'ledSys', pop: 'ledSysMenu' }, { id: 'mode', btn: 'modeBtn', pop: 'modeMenu' },
    { id: 'cats', btn: 'catBtn', pop: 'catMenu' }, { id: 'more', btn: 'tMore', pop: 'tMorePop' }
  ];
  /**
   * Việc cần làm khi có sự kiện lên nút mở menu. evt: 'enter' (chuột vào nút) · 'leave' (chuột rời cả nút lẫn khung menu, đã chờ HOVER_CLOSE_MS) · 'context' (bấm chuột phải).
   * Bấm trái do chính nút xử lý như cũ (không qua đây). «di chuột»/«chuột phải» là THÊM cách mở: chỉ ĐÚNG kiểu đang chọn mới có tác dụng; KARAOKE/chế độ lạ/sự kiện lạ → 'none'.
   *   enter  : kiểu «di chuột» và menu đang đóng → 'open'          leave  : kiểu «di chuột» và menu đang mở → 'close'
   *   context: kiểu «chuột phải» → menu đóng thì 'open', đang mở thì 'close' (bấm phải lần nữa để đóng)
   */
  function action(st, mode, evt, isOpen) {
    const t = triggers(st, mode), open = isOpen === true;
    if (evt === 'enter') return t.hover && !open ? 'open' : 'none';
    if (evt === 'leave') return t.hover && open ? 'close' : 'none';
    if (evt === 'context') return t.context ? (open ? 'close' : 'open') : 'none';
    return 'none';
  }

  const api = { MENUS, action, OPEN_BY, MODES, HOVER_OPEN_MS, HOVER_CLOSE_MS, defaults, normalize, setLabels, setOpenBy, triggers, rank, plan, keyLabel, withKey, rowsFor };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.ytpTopbar = api;
})(typeof window !== 'undefined' ? window : globalThis);
