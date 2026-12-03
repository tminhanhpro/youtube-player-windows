'use strict';
/**
 * Lưới clip LED (GĐ14.1): tối đa 8 tab, mỗi tab 12 ô (bảng 4×3). Mỗi ô trống (null) hoặc chứa một clip.
 *   store 'clips' = { tabs: [ { id:'t…', name, color:'#rrggbb', slots:[clip|null ×12] } ] }
 *   clip = { id:'k…', type:'local'|'image'|'fx'|'tpl', name, loop, audio, rate, + file | fxId,params | tplId }
 *     local – video trong máy (đường dẫn tuyệt đối, đuôi video)
 *     image – hình trong máy (đường dẫn tuyệt đối, đuôi hình)
 *     fx    – nền LED tạo bằng code (GĐ19): lưu id hiệu ứng + params { color, speed } (renderer/fx-gen.js); id lạ (hiệu ứng không còn) thì gắn cờ `missing`
 *     tpl   – template cưới (GĐ16), chỉ lưu id template
 * Chỉ lo LƯU TRỮ và KIỂM TRA DỮ LIỆU (mẫu như decks.js). Việc đưa clip lên LED ở mixer.js / main.js, giao diện ở dashboard.js.
 * Lá thiếu file KHÔNG báo lỗi lúc đọc, chỉ gắn cờ `missing` (giao diện hiện "Bị mất", báo khi bấm).
 * Không phụ thuộc Electron nên kiểm thử được bằng node.
 */
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { clean } = require('./util');
const { bgKindOf } = require('./localfiles');
const FX = require('../renderer/fx-gen');   // GĐ19.4: danh sách hiệu ứng + chuẩn hoá màu/tốc độ (logic thuần, không cần DOM)

const KEY = 'clips';
const MAX_TABS = 8;
const SLOTS = 12;
const MAX_TAB_NAME = 20;
const MAX_CLIP_NAME = 40;
const DEFAULT_TAB_COUNT = 3;
const TAB_COLORS = ['#e53935', '#1e88e5', '#43a047', '#fb8c00', '#8e24aa', '#00acc1', '#fdd835', '#6d4c41'];
const TYPES = ['local', 'image', 'fx', 'tpl'];
const RATE_MIN = 0.25, RATE_MAX = 4;
const TAB_ID_OK = /^t[A-Za-z0-9_-]{4,14}$/;
const CLIP_ID_OK = /^k[A-Za-z0-9_-]{4,14}$/;
const REF_ID_OK = /^[A-Za-z0-9_-]{1,40}$/;   // id hiệu ứng / template (do GĐ16, GĐ19 cấp)
const COLOR_OK = /^#[0-9a-fA-F]{6}$/;

const newTabId = () => 't' + crypto.randomBytes(6).toString('base64url');
const newClipId = () => 'k' + crypto.randomBytes(6).toString('base64url');

function fileExists(p) { try { return fs.statSync(p).isFile(); } catch (e) { return false; } }
const isAbs = p => typeof p === 'string' && p.length > 0 && p.length <= 1024 && path.isAbsolute(p);
/** Ép về khoảng cho phép; số hỏng -> mặc định (như duckLevel). */
function cleanRate(v) { const n = Number(v); return Number.isFinite(n) ? Math.min(RATE_MAX, Math.max(RATE_MIN, Math.round(n * 100) / 100)) : 1; }
const lowerName = s => String(s).toLocaleLowerCase('vi');

/** Tham số hiệu ứng của clip `fx` (GĐ19.4–19.5): { color:'#rrggbb', speed:0,2..3, beat?:true }. Hỏng/thiếu -> màu mặc định RIÊNG của hiệu ứng (nhóm Cưới có màu riêng) + tốc độ 1. */
function fxParams(fxId, raw) {
  const def = FX.get(String(fxId)), o = FX.normOpts(raw, def ? def.color : undefined);
  return o.beat ? { color: o.color, speed: o.speed, beat: true } : { color: o.color, speed: o.speed };   // 19.5: `beat` chỉ có khi bật
}

/**
 * Gộp bản vá tham số vào tham số hiện có của clip nền động (19.5). Giá trị HỎNG trong bản vá bị bỏ qua và giữ cái đang có (màu không phải #rgb/#rrggbb, tốc độ không phải số),
 * để một lệnh lỗi không xoá mất màu người dùng đã chọn. Số hợp lệ nhưng ngoài khoảng thì ép 0,2–3 (fxParams làm tiếp). `beat` chỉ đổi khi bản vá có nhắc tới; true = bật, mọi giá trị khác = tắt.
 */
function mergeFxParams(cur, patch) {
  const out = { ...(cur && typeof cur === 'object' ? cur : {}) };
  if (/^#([0-9a-f]{3}|[0-9a-f]{6})$/i.test(typeof patch.color === 'string' ? patch.color.trim() : '')) out.color = patch.color;
  if ((typeof patch.speed === 'number' || (typeof patch.speed === 'string' && patch.speed.trim() !== '')) && Number.isFinite(Number(patch.speed))) out.speed = patch.speed;
  if (patch.beat !== undefined) out.beat = patch.beat === true;
  return out;
}

/** Phần "nội dung" của clip (loại + tham chiếu). Trả về null nếu không hợp lệ. */
function parseRef(o) {
  if (!o || typeof o !== 'object') return null;
  switch (o.type) {
    case 'local': return isAbs(o.file) && bgKindOf(o.file) === 'video' ? { type: 'local', file: o.file } : null;
    case 'image': return isAbs(o.file) && bgKindOf(o.file) === 'image' ? { type: 'image', file: o.file } : null;
    case 'fx': return REF_ID_OK.test(String(o.fxId == null ? '' : o.fxId)) ? { type: 'fx', fxId: String(o.fxId), params: fxParams(o.fxId, o.params) } : null;
    case 'tpl': return typeof o.tplId === 'string' && REF_ID_OK.test(o.tplId) ? { type: 'tpl', tplId: o.tplId } : null;
    default: return null;
  }
}

/** Đường dẫn file -> nguồn clip theo đuôi file (video -> local, hình -> image); đuôi khác hoặc đường dẫn tương đối -> null. */
function srcFromPath(p) {
  if (!isAbs(p)) return null;
  const k = bgKindOf(p);
  return k === 'video' ? { type: 'local', file: p } : k === 'image' ? { type: 'image', file: p } : null;
}

function defaultName(ref) {
  if (ref.file) return clean(path.basename(ref.file, path.extname(ref.file)).replace(/[_]+/g, ' '), MAX_CLIP_NAME) || 'Clip';
  if (ref.type === 'fx') { const d = FX.get(ref.fxId); return d ? clean(d.name, MAX_CLIP_NAME) : 'Nền LED'; }
  return 'Template';
}

/** Làm sạch một clip đã lưu; null nếu hỏng (thiếu id, loại lạ, thiếu nội dung). */
function sanitizeClip(o) {
  if (!o || typeof o !== 'object' || !CLIP_ID_OK.test(String(o.id || ''))) return null;
  const ref = parseRef(o);
  if (!ref) return null;
  return {
    id: String(o.id), ...ref,
    name: clean(o.name, MAX_CLIP_NAME) || defaultName(ref),
    loop: o.loop !== false,     // mặc định lặp (clip nền LED)
    audio: o.audio === true,    // mặc định tắt tiếng (quyết định kiến trúc 4)
    rate: cleanRate(o.rate === undefined ? 1 : o.rate)
  };
}

/** Làm sạch một tab: luôn đủ SLOTS ô (thừa cắt, thiếu thêm null), ô hỏng thành null, clip trùng id chỉ giữ cái đầu. */
function sanitizeTab(o, index, seenClips) {
  if (!o || typeof o !== 'object' || !TAB_ID_OK.test(String(o.id || ''))) return null;
  const raw = Array.isArray(o.slots) ? o.slots : [];
  const slots = [];
  for (let i = 0; i < SLOTS; i++) {
    const c = sanitizeClip(raw[i]);
    if (c && !(seenClips && seenClips.has(c.id))) { if (seenClips) seenClips.add(c.id); slots.push(c); } else slots.push(null);
  }
  return {
    id: String(o.id), name: clean(o.name, MAX_TAB_NAME) || 'Tab ' + (index + 1),
    color: COLOR_OK.test(String(o.color || '')) ? String(o.color).toLowerCase() : TAB_COLORS[index % TAB_COLORS.length], slots
  };
}

/** Trùng tên (không phân biệt hoa thường) thì thêm " 2", " 3"… cho tới khi hết trùng (chỉ dùng khi dữ liệu đã lưu bị trùng). */
function uniqueName(name, taken) {
  let n = name, k = 2;
  while (taken.has(lowerName(n))) { const suffix = ' ' + k++; n = name.slice(0, MAX_TAB_NAME - suffix.length).trim() + suffix; }
  return n;
}

function blankTab(index, name) {
  return { id: newTabId(), name: name || 'Tab ' + (index + 1), color: TAB_COLORS[index % TAB_COLORS.length], slots: new Array(SLOTS).fill(null) };
}

class Clips {
  /**
   * @param store đối tượng có get(k, d) / set(k, v)
   * @param opts  { tplHas(id) => bool } (tuỳ chọn, GĐ16.10): để biết mẫu Template mà clip `tpl` trỏ tới còn tồn tại không (chưa nối thì coi mọi mẫu là còn)
   */
  constructor(store, opts) { this.store = store; this.tplHas = opts && typeof opts.tplHas === 'function' ? opts.tplHas : null; }

  /** Đọc + làm sạch. Chưa có dữ liệu (hoặc hỏng hết) -> tạo và lưu 3 tab mặc định. */
  _load() {
    const raw = this.store.get(KEY, null);
    const tabs = [], ids = new Set(), names = new Set(), clips = new Set();
    for (const o of raw && Array.isArray(raw.tabs) ? raw.tabs : []) {
      if (tabs.length >= MAX_TABS) break;
      const t = sanitizeTab(o, tabs.length, clips);
      if (!t || ids.has(t.id)) continue;
      t.name = uniqueName(t.name, names); names.add(lowerName(t.name)); ids.add(t.id);
      tabs.push(t);
    }
    if (!tabs.length) {   // id tab sinh ngẫu nhiên nên phải lưu ngay, không thì mỗi lần đọc ra một id khác
      for (let i = 0; i < DEFAULT_TAB_COUNT; i++) tabs.push(blankTab(i));
      this._save(tabs);
    }
    return tabs;
  }
  _save(tabs) { this.store.set(KEY, { tabs }); }

  _viewClip(c) {
    if (!c) return null;
    let missing = false;
    if (c.file) missing = !fileExists(c.file);
    else if (c.type === 'tpl') { try { missing = this.tplHas ? !this.tplHas(c.tplId) : false; } catch (e) { missing = true; } }   // 16.10: mẫu đã bị xoá -> "Bị mất"
    else if (c.type === 'fx') missing = !FX.get(c.fxId);   // 19.4: hiệu ứng không còn trong app (bản cũ/mới) -> "Bị mất", không phát được
    return { ...c, missing };
  }
  _viewTab(t) {
    const slots = t.slots.map(c => this._viewClip(c));
    return { id: t.id, name: t.name, color: t.color, slots, count: slots.filter(Boolean).length, missingCount: slots.filter(c => c && c.missing).length };
  }

  /** Cho giao diện: { tabs:[…], max:{tabs, slots} }. */
  list() { return { tabs: this._load().map(t => this._viewTab(t)), max: { tabs: MAX_TABS, slots: SLOTS } }; }
  getTab(tabId) { const t = this._load().find(x => x.id === String(tabId)); return t ? this._viewTab(t) : null; }

  /** Tìm clip theo id trong mọi tab -> { tabId, index, clip } hoặc null (nút GO / điện thoại / Kịch bản chỉ gửi clipId). */
  find(clipId) {
    const id = String(clipId);
    for (const t of this._load()) {
      const i = t.slots.findIndex(c => c && c.id === id);
      if (i >= 0) return { tabId: t.id, index: i, clip: this._viewClip(t.slots[i]) };
    }
    return null;
  }

  /**
   * Clip KẾ TIẾP trong cùng tab (14.7, để tải sẵn): đi từ ô sau clip `clipId` tới cuối tab rồi vòng về đầu tab; bỏ ô trống, clip fx/tpl (chưa có file để phát)
   * và clip bị mất file. Không có clip nào khác -> null. Trả về clip đã qua _viewClip (có `missing`).
   */
  nextAfter(clipId) {
    const f = this.find(clipId); if (!f) return null;
    const t = this._load().find(x => x.id === f.tabId); if (!t) return null;
    for (let k = 1; k < t.slots.length; k++) {
      const c = t.slots[(f.index + k) % t.slots.length];
      if (!c || !c.file || (c.type !== 'local' && c.type !== 'image')) continue;
      const v = this._viewClip(c);
      if (!v.missing) return v;
    }
    return null;
  }

  /** Ô trống đầu tiên của tab (14.10: tải xong tự đặt vào đây) -> chỉ số hoặc -1 (tab đầy / không có tab). */
  firstEmpty(tabId) { const t = this._load().find(x => x.id === String(tabId)); return t ? t.slots.findIndex(c => !c) : -1; }

  // ---------------------------------------------------------------- tab
  /**
   * Thêm tab. Tên rỗng thì tự đặt "Tab N" (N nhỏ nhất chưa dùng). Trả về { tab, reason }: reason = null | 'FULL' | 'DUP_NAME'.
   */
  tabAdd(name, color) {
    const tabs = this._load();
    if (tabs.length >= MAX_TABS) return { tab: null, reason: 'FULL' };
    const taken = new Set(tabs.map(t => lowerName(t.name)));
    let nm = clean(name, MAX_TAB_NAME);
    if (nm) { if (taken.has(lowerName(nm))) return { tab: null, reason: 'DUP_NAME' }; }
    else { let k = 1; while (taken.has(lowerName('Tab ' + k))) k++; nm = 'Tab ' + k; }
    const t = blankTab(tabs.length, nm);
    if (COLOR_OK.test(String(color || ''))) t.color = String(color).toLowerCase();
    tabs.push(t); this._save(tabs);
    return { tab: this._viewTab(t), reason: null };
  }

  /** Đổi tên / màu tab. Tên rỗng thì giữ tên cũ; trùng tên tab khác -> 'DUP_NAME'. Trả về { tab, reason }: null | 'NO_TAB' | 'DUP_NAME'. */
  tabUpdate(tabId, patch) {
    const tabs = this._load(), i = tabs.findIndex(x => x.id === String(tabId));
    if (i < 0) return { tab: null, reason: 'NO_TAB' };
    if (!patch || typeof patch !== 'object') return { tab: this._viewTab(tabs[i]), reason: null };
    const next = { ...tabs[i] };
    if (patch.name !== undefined) {
      const nm = clean(patch.name, MAX_TAB_NAME);
      if (nm) {
        if (tabs.some((t, j) => j !== i && lowerName(t.name) === lowerName(nm))) return { tab: null, reason: 'DUP_NAME' };
        next.name = nm;
      }
    }
    if (patch.color !== undefined && COLOR_OK.test(String(patch.color))) next.color = String(patch.color).toLowerCase();
    tabs[i] = next; this._save(tabs);
    return { tab: this._viewTab(next), reason: null };
  }
  tabRename(tabId, name) { return this.tabUpdate(tabId, { name }); }

  /** Xoá tab (cùng mọi clip trong đó). Luôn còn ít nhất 1 tab: xoá tab cuối -> 'LAST'. Trả về { ok, reason }: null | 'NO_TAB' | 'LAST'. */
  tabRemove(tabId) {
    const tabs = this._load(), i = tabs.findIndex(x => x.id === String(tabId));
    if (i < 0) return { ok: false, reason: 'NO_TAB' };
    if (tabs.length <= 1) return { ok: false, reason: 'LAST' };
    tabs.splice(i, 1); this._save(tabs);
    return { ok: true, reason: null };
  }

  tabMove(tabId, to) {
    const tabs = this._load(), i = tabs.findIndex(x => x.id === String(tabId));
    if (i < 0) return false;
    const [t] = tabs.splice(i, 1);
    tabs.splice(Math.max(0, Math.min(tabs.length, Number(to) | 0)), 0, t);
    this._save(tabs); return true;
  }

  // ---------------------------------------------------------------- clip
  _slotIndex(v) { const n = Number(v); return Number.isInteger(n) && n >= 0 && n < SLOTS ? n : -1; }

  /**
   * Đặt clip mới vào ô `index` của tab (ô đã có clip thì bị thay). src: { type, file | fxId | tplId, name?, loop?, audio?, rate? }.
   * id luôn do app tạo, không nhận từ ngoài. Trả về { clip, reason }: null | 'NO_TAB' | 'BAD_SLOT' | 'INVALID'.
   */
  clipSet(tabId, index, src) {
    const tabs = this._load(), t = tabs.find(x => x.id === String(tabId));
    if (!t) return { clip: null, reason: 'NO_TAB' };
    const at = this._slotIndex(index);
    if (at < 0) return { clip: null, reason: 'BAD_SLOT' };
    const c = sanitizeClip({ ...(src && typeof src === 'object' ? src : {}), id: newClipId() });
    if (!c) return { clip: null, reason: 'INVALID' };
    t.slots[at] = c; this._save(tabs);
    return { clip: this._viewClip(c), index: at, reason: null };
  }

  /**
   * Thả/chọn nhiều file vào lưới (14.3): file đầu vào ô `index` (thay clip cũ nếu có), các file sau vào các ô TRỐNG kế tiếp (vòng lại đầu tab).
   * File sai định dạng bị bỏ (skipped), hết chỗ thì bỏ phần còn lại (full). Tối đa 12 file mỗi lần.
   * Trả về { added:[{index, clip}], skipped, full, reason }: reason = null | 'NO_TAB' | 'BAD_SLOT'.
   */
  clipFill(tabId, index, paths) {
    const tabs = this._load(), t = tabs.find(x => x.id === String(tabId));
    if (!t) return { added: [], skipped: 0, full: 0, reason: 'NO_TAB' };
    const at = this._slotIndex(index);
    if (at < 0) return { added: [], skipped: 0, full: 0, reason: 'BAD_SLOT' };
    const srcs = []; let skipped = 0;
    for (const p of (Array.isArray(paths) ? paths : []).slice(0, SLOTS)) { const s = srcFromPath(p); if (s) srcs.push(s); else skipped++; }
    const added = []; let full = 0;
    srcs.forEach((src, k) => {
      let slot = k === 0 ? at : -1;
      if (k > 0) for (let d = 1; d < SLOTS; d++) { const j = (at + d) % SLOTS; if (!t.slots[j]) { slot = j; break; } }
      if (slot < 0) { full++; return; }
      const c = sanitizeClip({ ...src, id: newClipId() });
      if (!c) { skipped++; return; }
      t.slots[slot] = c; added.push({ index: slot, clip: this._viewClip(c) });
    });
    if (added.length) this._save(tabs);
    return { added, skipped, full, reason: null };
  }

  /** Sửa tên / loop / audio / rate (và `params` màu/tốc độ/theo nhịp của clip nền động) của clip ở ô. Không đổi nội dung (file/loại). Trả về { clip, reason }: null | 'NO_TAB' | 'BAD_SLOT' | 'EMPTY'. */
  clipUpdate(tabId, index, patch) {
    const tabs = this._load(), t = tabs.find(x => x.id === String(tabId));
    if (!t) return { clip: null, reason: 'NO_TAB' };
    const at = this._slotIndex(index);
    if (at < 0) return { clip: null, reason: 'BAD_SLOT' };
    const cur = t.slots[at];
    if (!cur) return { clip: null, reason: 'EMPTY' };
    const p = patch && typeof patch === 'object' ? patch : {};
    const next = sanitizeClip({
      ...cur,
      name: p.name !== undefined ? (clean(p.name, MAX_CLIP_NAME) || cur.name) : cur.name,
      loop: p.loop !== undefined ? p.loop === true : cur.loop,
      audio: p.audio !== undefined ? p.audio === true : cur.audio,
      rate: p.rate !== undefined ? p.rate : cur.rate,
      // 19.5: clip nền động đổi màu/tốc độ/theo nhịp TẠI CHỖ (giữ id + tên). Gộp với tham số cũ nên đổi riêng một mục không làm mất mục khác;
      // `beat` không có trong bản vá = giữ nguyên; beat:false = tắt (khoá bị gỡ khỏi dữ liệu).
      ...(cur.type === 'fx' && p.params && typeof p.params === 'object' && !Array.isArray(p.params) ? { params: mergeFxParams(cur.params, p.params) } : {})
    });
    t.slots[at] = next; this._save(tabs);
    return { clip: this._viewClip(next), reason: null };
  }

  /** Xoá clip khỏi ô (ô thành trống). Trả về { ok, reason }: null | 'NO_TAB' | 'BAD_SLOT' | 'EMPTY'. */
  clipClear(tabId, index) {
    const tabs = this._load(), t = tabs.find(x => x.id === String(tabId));
    if (!t) return { ok: false, reason: 'NO_TAB' };
    const at = this._slotIndex(index);
    if (at < 0) return { ok: false, reason: 'BAD_SLOT' };
    if (!t.slots[at]) return { ok: false, reason: 'EMPTY' };
    t.slots[at] = null; this._save(tabs);
    return { ok: true, reason: null };
  }

  /**
   * Kéo clip từ (tabId, from) sang (toTabId, to), cùng tab hoặc khác tab. Ô đích có clip thì HOÁN ĐỔI hai ô; đích trống thì chuyển.
   * Trả về { ok, reason }: null | 'NO_TAB' | 'BAD_SLOT' | 'EMPTY' (ô nguồn trống).
   */
  clipMove(tabId, from, toTabId, to) {
    const tabs = this._load(), a = tabs.find(x => x.id === String(tabId)), b = tabs.find(x => x.id === String(toTabId));
    if (!a || !b) return { ok: false, reason: 'NO_TAB' };
    const i = this._slotIndex(from), j = this._slotIndex(to);
    if (i < 0 || j < 0) return { ok: false, reason: 'BAD_SLOT' };
    if (!a.slots[i]) return { ok: false, reason: 'EMPTY' };
    if (a === b && i === j) return { ok: true, reason: null };
    const tmp = b.slots[j]; b.slots[j] = a.slots[i]; a.slots[i] = tmp;
    this._save(tabs);
    return { ok: true, reason: null };
  }
}

module.exports = { Clips, srcFromPath, sanitizeClip, fxParams, sanitizeTab, MAX_TABS, SLOTS, MAX_TAB_NAME, MAX_CLIP_NAME, DEFAULT_TAB_COUNT, TAB_COLORS, TYPES, RATE_MIN, RATE_MAX };
