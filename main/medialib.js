'use strict';
/**
 * Kho "Thư viện Video & Nhóm" (U10.1) — LOGIC THUẦN, không phụ thuộc Electron, chưa nối giao diện (U10.2) và chưa nối vào store.
 * Thư viện là KHO NGUỒN để kéo vào ô lưới / ô SMIX; lưới 12 ô × 8 tab của `clips.js` giữ nguyên.
 *   lib   = { v:1, items:[item…], groups:[{id:'g…', name}…] }
 *   item  = { id:'m…', name, type:'video'|'image'|'fx'|'tpl'|'color'|'cam',
 *             + file (video/image, đường dẫn tuyệt đối) | fxId | tplId | color ('#rrggbb') | deviceId (cam),
 *             duration? (giây, chỉ video), groupId? , trim?:{in?,out?} (giây, chỉ video), companions?:[{layer,clipId}] }
 * Quy ước (R2/R4): khoá tuỳ chọn chỉ được GHI khi khác mặc định; giá trị lạ ép về an toàn, không ném lỗi.
 * Mọi hàm thay đổi trả về BẢN MỚI ({ lib, … }), không sửa bản đưa vào. Không xoá file thật ở bất kỳ đâu ("xoá khỏi thư viện" chỉ bỏ dòng).
 * `missing` KHÔNG được lưu: tính lúc đọc bằng annotate()/findMissing() (file video/ảnh không còn, hiệu ứng/mẫu không còn).
 * Kho thuộc về MÁY (như `localFiles`), không đi theo file Dự án — khi nối store ở U10.2 sẽ đưa vào KEPT của settingsreset.js.
 */
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { clean, norm } = require('./util');
const { bgKindOf } = require('./localfiles');

const VERSION = 1;
const MAX_ITEMS = 2000, MAX_GROUPS = 50, MAX_NAME = 80, MAX_GROUP_NAME = 40, MAX_COMP = 4;
const MAX_LAYER = 8;                    // chỉ số lớp SMIX 0…7 (kmix.js: tối đa 8 lớp)
const MAX_SECONDS = 360000;             // 100 giờ — trần cho thời lượng/điểm cắt
const SCAN_DEPTH = 6, SCAN_FILES = 5000;   // như LocalLibrary: độ sâu và số file tối đa khi dò thư mục
const SKIP_DIR = /^(\$recycle\.bin|system volume information|node_modules|\.|__macosx)/i;
const TYPES = ['video', 'image', 'fx', 'tpl', 'color', 'cam'];
const ITEM_ID_OK = /^m[A-Za-z0-9_-]{4,14}$/, GROUP_ID_OK = /^g[A-Za-z0-9_-]{4,14}$/;
const REF_ID_OK = /^[A-Za-z0-9_-]{1,40}$/;               // id hiệu ứng / mẫu / clip (do các giai đoạn khác cấp)
const DEVICE_OK = /^[A-Za-z0-9_\-:.{}@]{1,200}$/;        // deviceId của enumerateDevices
const has = (o, k) => Object.prototype.hasOwnProperty.call(o, k);
const isObj = o => !!o && typeof o === 'object' && !Array.isArray(o);

const newItemId = () => 'm' + crypto.randomBytes(6).toString('base64url');
const newGroupId = () => 'g' + crypto.randomBytes(6).toString('base64url');
const idMaker = (opts, kind) => (opts && typeof opts.newId === 'function' ? () => String(opts.newId(kind)) : kind === 'group' ? newGroupId : newItemId);

const isAbs = p => typeof p === 'string' && p.length > 0 && p.length <= 1024 && path.isAbsolute(p);
const fileKey = p => path.normalize(String(p)).toLowerCase();   // so trùng không phân biệt hoa/thường (Windows)
const round2 = n => Math.round(n * 100) / 100;
const num = (v, lo, hi) => { const n = typeof v === 'number' ? v : (typeof v === 'string' && v.trim() !== '' ? Number(v) : NaN); return Number.isFinite(n) ? Math.min(hi, Math.max(lo, n)) : NaN; };
const clone = v => JSON.parse(JSON.stringify(v));

function empty() { return { v: VERSION, items: [], groups: [] }; }

/** Màu #rgb / #rrggbb -> '#rrggbb' chữ thường, hỏng -> null. */
function normColor(c) {
  const s = typeof c === 'string' ? c.trim().toLowerCase() : '';
  if (/^#[0-9a-f]{6}$/.test(s)) return s;
  if (/^#[0-9a-f]{3}$/.test(s)) return '#' + s[1] + s[1] + s[2] + s[2] + s[3] + s[3];
  return null;
}

/** Điểm cắt { in?, out? } theo giây (chỉ ghi khoá khác mặc định: in>0, out>0). Hỏng/ngược nhau/ngoài thời lượng -> null. */
function normTrim(raw, duration) {
  if (!isObj(raw)) return null;
  let a = num(raw.in, 0, MAX_SECONDS), b = num(raw.out, 0, MAX_SECONDS);
  if (!(a > 0)) a = 0;
  if (!(b > 0)) b = NaN;
  if (Number.isFinite(b) && b <= a + 0.1) return null;                 // đoạn cắt phải dài hơn 0,1 giây
  if (duration > 0) {
    if (a >= duration - 0.1) return null;                              // bắt đầu sát/quá cuối clip
    if (Number.isFinite(b) && b >= duration - 0.05) b = NaN;           // kết thúc sát cuối = "tới hết"
  }
  const t = {};
  if (a > 0) t.in = round2(a);
  if (Number.isFinite(b)) t.out = round2(b);
  return Object.keys(t).length ? t : null;
}

/** Danh sách clip phát kèm [{layer 0…7, clipId}] (≤ 4, bỏ trùng, lớp ngoài khoảng/không nguyên bị bỏ). Chống vòng lặp A↔B là việc của U10.4. */
function normCompanions(raw) {
  if (!Array.isArray(raw)) return null;
  const out = [], seen = new Set();
  for (const c of raw) {
    if (!isObj(c) || out.length >= MAX_COMP) continue;
    const layer = typeof c.layer === 'number' ? c.layer : (typeof c.layer === 'string' && c.layer.trim() !== '' ? Number(c.layer) : NaN), id = typeof c.clipId === 'string' ? c.clipId : '';
    if (!Number.isInteger(layer) || layer < 0 || layer >= MAX_LAYER || !REF_ID_OK.test(id)) continue;   // lớp ngoài 0…7 bị BỎ (không kẹp: kẹp sẽ chạy nhầm sang lớp khác)
    const L = layer, k = L + ':' + id;
    if (seen.has(k)) continue;
    seen.add(k); out.push({ layer: L, clipId: id });
  }
  return out.length ? out : null;
}

/** Khoá so trùng của một mục (cùng loại + cùng nguồn). */
function keyOf(it) {
  switch (it.type) {
    case 'video': case 'image': return 'f:' + fileKey(it.file);
    case 'fx': return 'x:' + it.fxId;
    case 'tpl': return 't:' + it.tplId;
    case 'color': return 'c:' + it.color;
    case 'cam': return 'm:' + it.deviceId;
    default: return null;
  }
}

/** Mục sạch từ dữ liệu thô (chưa có id). Trả null nếu không hợp lệ. `groupIds` = Set các nhóm đang có (nhóm lạ -> bỏ khoá groupId). */
function build(o, groupIds) {
  if (!isObj(o) || !TYPES.includes(o.type)) return null;
  const it = { type: o.type };
  let defName;
  switch (o.type) {
    case 'video': case 'image':
      if (!isAbs(o.file) || bgKindOf(o.file) !== o.type) return null;
      it.file = o.file; defName = path.basename(o.file, path.extname(o.file)); break;
    case 'fx': if (!REF_ID_OK.test(String(o.fxId == null ? '' : o.fxId))) return null; it.fxId = String(o.fxId); defName = it.fxId; break;
    case 'tpl': if (!REF_ID_OK.test(String(o.tplId == null ? '' : o.tplId))) return null; it.tplId = String(o.tplId); defName = it.tplId; break;
    case 'color': { const c = normColor(o.color); if (!c) return null; it.color = c; defName = c; break; }
    case 'cam': if (!DEVICE_OK.test(String(o.deviceId == null ? '' : o.deviceId))) return null; it.deviceId = String(o.deviceId); defName = 'Camera'; break;
  }
  it.name = clean(o.name, MAX_NAME) || clean(defName, MAX_NAME) || o.type;
  if (o.type === 'video') {
    const d = num(o.duration, 0, MAX_SECONDS);
    if (d > 0) it.duration = round2(d);
    const t = normTrim(o.trim, it.duration);
    if (t) it.trim = t;
  }
  const comp = normCompanions(o.companions);
  if (comp) it.companions = comp;
  if (typeof o.groupId === 'string' && groupIds && groupIds.has(o.groupId)) it.groupId = o.groupId;
  return it;
}

/** Chuẩn hoá toàn bộ kho từ giá trị lưu/tệp: bỏ mục hỏng/trùng, nhóm trùng id/tên, cắt trần 2000 mục / 50 nhóm. Không bao giờ ném lỗi. */
function normalize(raw) {
  const lib = empty();
  if (!isObj(raw)) return lib;
  const gnames = new Set(), gids = new Set();
  for (const g of Array.isArray(raw.groups) ? raw.groups : []) {
    if (lib.groups.length >= MAX_GROUPS || !isObj(g) || typeof g.id !== 'string' || !GROUP_ID_OK.test(g.id) || gids.has(g.id)) continue;
    const name = clean(g.name, MAX_GROUP_NAME), f = norm(name);
    if (!name || gnames.has(f)) continue;
    gids.add(g.id); gnames.add(f); lib.groups.push({ id: g.id, name });
  }
  const ids = new Set(), keys = new Set();
  for (const o of Array.isArray(raw.items) ? raw.items : []) {
    if (lib.items.length >= MAX_ITEMS) break;
    const it = build(o, gids);
    if (!it || typeof o.id !== 'string' || !ITEM_ID_OK.test(o.id) || ids.has(o.id)) continue;
    const k = keyOf(it);
    if (keys.has(k)) continue;
    ids.add(o.id); keys.add(k);
    lib.items.push({ id: o.id, ...it });
  }
  return lib;
}

/** Ghi: ép về chuẩn trước. */
const serialize = lib => JSON.stringify(normalize(lib));

// ---- thêm / xoá / sửa mục ----

/** Bảng tra dùng chung khi thêm: nhóm đang có, khoá nguồn -> mục, id đã dùng (dựng một lần cho cả lô — tránh O(n²) khi thêm hàng nghìn file). */
const ctxOf = cur => ({ gids: new Set(cur.groups.map(g => g.id)), keys: new Map(cur.items.map(x => [keyOf(x), x])), used: new Set(cur.items.map(x => x.id)) });

/** Thêm vào `cur` (ĐÃ chuẩn hoá, được sửa tại chỗ) + `ctx`. Trả { item, reason }. */
function addInto(cur, ctx, spec, mk) {
  const it = build(spec, ctx.gids);
  if (!it) return { item: null, reason: 'INVALID' };
  const k = keyOf(it), dup = ctx.keys.get(k);
  if (dup) return { item: dup, reason: 'DUP' };
  if (cur.items.length >= MAX_ITEMS) return { item: null, reason: 'FULL' };
  let id = mk(); for (let i = 0; ctx.used.has(id) && i < 10; i++) id = mk();
  if (ctx.used.has(id) || !ITEM_ID_OK.test(id)) return { item: null, reason: 'INVALID' };
  const item = { id, ...it };
  cur.items.push(item); ctx.used.add(id); ctx.keys.set(k, item);
  return { item, reason: null };
}

/** Thêm một mục. reason: INVALID (dữ liệu hỏng) · DUP (đã có cùng nguồn — trả mục đang có) · FULL (đủ 2000). */
function add(lib, spec, opts) {
  const cur = normalize(lib), r = addInto(cur, ctxOf(cur), spec, idMaker(opts, 'item'));
  return { lib: cur, item: r.item, reason: r.reason };
}

/** Thêm nhiều mục (vd. dò thư mục): đếm số thêm được / trùng / hỏng / vượt trần. Chuẩn hoá kho đúng một lần. */
function addMany(lib, specs, opts) {
  const cur = normalize(lib), ctx = ctxOf(cur), mk = idMaker(opts, 'item'), r = { added: [], dup: 0, invalid: 0, full: 0 };
  for (const s of Array.isArray(specs) ? specs : []) {
    const x = addInto(cur, ctx, s, mk);
    if (!x.reason) r.added.push(x.item); else if (x.reason === 'DUP') r.dup++; else if (x.reason === 'FULL') r.full++; else r.invalid++;
  }
  return { lib: cur, ...r };
}

/** Bỏ mục khỏi thư viện (KHÔNG xoá file). */
function remove(lib, ids) {
  const cur = normalize(lib), drop = new Set(Array.isArray(ids) ? ids : [ids]), n = cur.items.length;
  cur.items = cur.items.filter(x => !drop.has(x.id));
  return { lib: cur, removed: n - cur.items.length };
}

/**
 * Sửa một mục: name · groupId (null = bỏ nhóm) · trim (null = bỏ; chỉ video) · companions (null/[] = bỏ) · duration (chỉ video).
 * Khoá nguồn (file, fxId…) không sửa ở đây (đường dẫn đổi qua relinkOne). reason: NOTFOUND · NOGROUP.
 */
function update(lib, id, patch) {
  const cur = normalize(lib), i = cur.items.findIndex(x => x.id === id), p = isObj(patch) ? patch : {};
  if (i < 0) return { lib: cur, item: null, reason: 'NOTFOUND' };
  const it = { ...cur.items[i] };
  if (has(p, 'groupId')) {
    if (p.groupId === null) delete it.groupId;
    else if (typeof p.groupId === 'string' && cur.groups.some(g => g.id === p.groupId)) it.groupId = p.groupId;
    else return { lib: cur, item: it, reason: 'NOGROUP' };
  }
  if (has(p, 'name')) { const nm = clean(p.name, MAX_NAME); if (nm) it.name = nm; }
  if (it.type === 'video') {
    if (has(p, 'duration')) { const d = num(p.duration, 0, MAX_SECONDS); if (d > 0) it.duration = round2(d); else if (p.duration === null) delete it.duration; }
    if (has(p, 'trim')) { const t = normTrim(p.trim, it.duration); if (t) it.trim = t; else delete it.trim; }
    else if (it.trim) { const t = normTrim(it.trim, it.duration); if (t) it.trim = t; else delete it.trim; }   // thời lượng mới có thể làm điểm cắt cũ hết hợp lệ
  }
  if (has(p, 'companions')) { const c = normCompanions(p.companions); if (c) it.companions = c; else delete it.companions; }
  cur.items[i] = it;
  return { lib: cur, item: it, reason: null };
}

/** Đổi nguồn file của mục video/ảnh (tìm lại file mất bằng tay). reason: NOTFOUND · INVALID (sai loại/đường dẫn) · DUP (đã có mục khác dùng file này). */
function relinkOne(lib, id, file) {
  const cur = normalize(lib), i = cur.items.findIndex(x => x.id === id);
  if (i < 0) return { lib: cur, item: null, reason: 'NOTFOUND' };
  const it = cur.items[i];
  if ((it.type !== 'video' && it.type !== 'image') || !isAbs(file) || bgKindOf(file) !== it.type) return { lib: cur, item: it, reason: 'INVALID' };
  const k = fileKey(file);
  if (cur.items.some(x => x.id !== id && (x.type === 'video' || x.type === 'image') && fileKey(x.file) === k)) return { lib: cur, item: it, reason: 'DUP' };
  cur.items[i] = { ...it, file };
  return { lib: cur, item: cur.items[i], reason: null };
}

// ---- nhóm ----

/** Thêm nhóm. reason: INVALID (tên rỗng) · DUP (trùng tên không phân biệt hoa/thường/dấu) · FULL (đủ 50). */
function groupAdd(lib, name, opts) {
  const cur = normalize(lib), nm = clean(name, MAX_GROUP_NAME);
  if (!nm) return { lib: cur, group: null, reason: 'INVALID' };
  const dup = cur.groups.find(g => norm(g.name) === norm(nm));
  if (dup) return { lib: cur, group: dup, reason: 'DUP' };
  if (cur.groups.length >= MAX_GROUPS) return { lib: cur, group: null, reason: 'FULL' };
  const mk = idMaker(opts, 'group'), used = new Set(cur.groups.map(g => g.id));
  let id = mk(); for (let i = 0; used.has(id) && i < 10; i++) id = mk();
  if (used.has(id) || !GROUP_ID_OK.test(id)) return { lib: cur, group: null, reason: 'INVALID' };
  const group = { id, name: nm };
  cur.groups.push(group);
  return { lib: cur, group, reason: null };
}

/** Đổi tên nhóm. reason: NOTFOUND · INVALID · DUP (trùng tên nhóm khác). */
function groupRename(lib, id, name) {
  const cur = normalize(lib), i = cur.groups.findIndex(g => g.id === id), nm = clean(name, MAX_GROUP_NAME);
  if (i < 0) return { lib: cur, group: null, reason: 'NOTFOUND' };
  if (!nm) return { lib: cur, group: cur.groups[i], reason: 'INVALID' };
  if (cur.groups.some(g => g.id !== id && norm(g.name) === norm(nm))) return { lib: cur, group: cur.groups[i], reason: 'DUP' };
  cur.groups[i] = { id, name: nm };
  return { lib: cur, group: cur.groups[i], reason: null };
}

/** Xoá nhóm: các mục trong nhóm quay về "chưa nhóm" (KHÔNG bị xoá). */
function groupRemove(lib, id) {
  const cur = normalize(lib), n = cur.groups.length;
  cur.groups = cur.groups.filter(g => g.id !== id);
  let moved = 0;
  cur.items = cur.items.map(x => { if (x.groupId !== id) return x; moved++; const { groupId, ...rest } = x; return rest; });
  return { lib: cur, removed: n - cur.groups.length, moved };
}

/** Đưa nhiều mục vào một nhóm (groupId = null: bỏ nhóm). reason: NOGROUP nếu nhóm không có. */
function setGroup(lib, ids, groupId) {
  const cur = normalize(lib), set = new Set(Array.isArray(ids) ? ids : [ids]);
  if (groupId !== null && !cur.groups.some(g => g.id === groupId)) return { lib: cur, moved: 0, reason: 'NOGROUP' };
  let moved = 0;
  cur.items = cur.items.map(x => {
    if (!set.has(x.id) || (x.groupId || null) === groupId) return x;
    moved++;
    if (groupId === null) { const { groupId: _g, ...rest } = x; return rest; }
    return { ...x, groupId };
  });
  return { lib: cur, moved, reason: null };
}

// ---- tìm / lọc / đếm ----

const natural = new Intl.Collator('vi', { numeric: true, sensitivity: 'base' });
const haystack = it => norm(it.name + ' ' + (it.file ? path.basename(it.file) : ''));

/**
 * Tìm + lọc. opts: q (không dấu cũng khớp, nhiều từ = phải khớp đủ), type (một loại hoặc mảng; bỏ trống = mọi loại),
 * groupId (bỏ trống/undefined = mọi nhóm; null = chưa nhóm; id = nhóm đó), sort ('name' = theo tên; mặc định = thứ tự thêm vào).
 */
function search(lib, opts) {
  const cur = normalize(lib), o = isObj(opts) ? opts : {};
  const words = norm(o.q).split(/\s+/).filter(Boolean);
  const types = o.type == null || o.type === '' || o.type === 'all' ? null : (Array.isArray(o.type) ? o.type : [o.type]);
  let out = cur.items.filter(it => {
    if (types && !types.includes(it.type)) return false;
    if (o.groupId !== undefined && (it.groupId || null) !== o.groupId) return false;
    if (!words.length) return true;
    const h = haystack(it);
    return words.every(w => h.includes(w));
  });
  if (o.sort === 'name') out = out.slice().sort((a, b) => natural.compare(a.name, b.name));
  return out;
}

/** Số đếm cho cây nhóm "Tất cả (n)" và ô lọc loại; q = đếm trong kết quả tìm kiếm hiện tại (bỏ trống = toàn kho). */
function counts(lib, opts) {
  const cur = normalize(lib), items = search(cur, { q: isObj(opts) ? opts.q : '' });
  const r = { all: items.length, ungrouped: 0, byType: {}, byGroup: {} };
  for (const t of TYPES) r.byType[t] = 0;
  for (const g of cur.groups) r.byGroup[g.id] = 0;
  for (const it of items) { r.byType[it.type]++; if (it.groupId) r.byGroup[it.groupId]++; else r.ungrouped++; }
  return r;
}

// ---- file mất ----

const fileExists = p => { try { return fs.statSync(p).isFile(); } catch (e) { return false; } };

/**
 * Thêm cờ `missing` (bản sao, không lưu): file video/ảnh không còn · hiệu ứng/mẫu không còn (khi đưa vào opts.hasFx / opts.hasTpl).
 * opts.exists(file) thay được cách kiểm tra file (để test). Màu và camera không bao giờ bị gắn cờ ở đây (camera kiểm lúc chạy — U10.5).
 */
function annotate(lib, opts) {
  const cur = normalize(lib), o = isObj(opts) ? opts : {}, ex = typeof o.exists === 'function' ? o.exists : fileExists;
  return cur.items.map(it => {
    let miss = false;
    if (it.type === 'video' || it.type === 'image') miss = !ex(it.file);
    else if (it.type === 'fx' && typeof o.hasFx === 'function') miss = !o.hasFx(it.fxId);
    else if (it.type === 'tpl' && typeof o.hasTpl === 'function') miss = !o.hasTpl(it.tplId);
    return miss ? { ...it, missing: true } : { ...it };
  });
}
const findMissing = (lib, opts) => annotate(lib, opts).filter(x => x.missing).map(x => x.id);

/** Dò một thư mục (kể cả thư mục con, ≤ 6 cấp, ≤ 5000 file) lấy các file video/ảnh. Thư mục không đọc được -> bỏ qua. */
function scanDir(dir, out, depth) {
  out = out || []; depth = depth || 0;
  if (!isAbs(dir) || out.length >= SCAN_FILES || depth > SCAN_DEPTH) return out;
  let ents; try { ents = fs.readdirSync(dir, { withFileTypes: true }); } catch (e) { return out; }
  ents.sort((a, b) => natural.compare(a.name, b.name));
  for (const e of ents) {
    if (out.length >= SCAN_FILES) break;
    const full = path.join(dir, e.name);
    if (e.isDirectory()) { if (!SKIP_DIR.test(e.name)) scanDir(full, out, depth + 1); }
    else if (e.isFile() && bgKindOf(e.name)) out.push(full);
  }
  return out;
}

/**
 * Tìm lại file mất THEO TÊN trong một thư mục: mỗi mục video/ảnh đang mất được nối lại nếu thư mục có ĐÚNG MỘT file cùng tên (không phân biệt hoa/thường)
 * và cùng loại. Nhiều file cùng tên -> `ambiguous` (không đoán). File đã thuộc mục khác -> `dup`. opts.files (mảng đường dẫn) thay cho việc dò thư mục; opts.exists như annotate.
 */
function relink(lib, dir, opts) {
  const cur = normalize(lib), o = isObj(opts) ? opts : {};
  const files = Array.isArray(o.files) ? o.files.filter(isAbs) : scanDir(dir);
  const by = new Map();
  for (const f of files) { const b = path.basename(f).toLowerCase(); if (!by.has(b)) by.set(b, []); by.get(b).push(f); }
  const miss = new Set(findMissing(cur, o)), r = { relinked: [], notFound: [], ambiguous: [], dup: [] };
  let next = cur;
  for (const it of cur.items) {
    if (!miss.has(it.id) || (it.type !== 'video' && it.type !== 'image')) continue;
    const c = (by.get(path.basename(it.file).toLowerCase()) || []).filter(f => bgKindOf(f) === it.type);
    if (!c.length) { r.notFound.push(it.id); continue; }
    if (c.length > 1) { r.ambiguous.push(it.id); continue; }
    const x = relinkOne(next, it.id, c[0]);
    if (x.reason === 'DUP') r.dup.push(it.id);
    else if (x.reason) r.notFound.push(it.id);
    else { next = x.lib; r.relinked.push({ id: it.id, file: c[0] }); }
  }
  return { lib: next, ...r };
}

module.exports = {
  VERSION, TYPES, MAX_ITEMS, MAX_GROUPS, MAX_NAME, MAX_GROUP_NAME, MAX_COMP, MAX_LAYER, SCAN_DEPTH, SCAN_FILES,
  empty, normalize, serialize, normColor, normTrim, normCompanions, keyOf, build,
  add, addMany, remove, update, relinkOne, groupAdd, groupRename, groupRemove, setGroup,
  search, counts, annotate, findMissing, scanDir, relink, clone
};
