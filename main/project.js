'use strict';
/**
 * GĐ20.1 — Dự án (lưu / mở), LOGIC THUẦN (không đụng Electron, đĩa, mạng): file `*.ytp.json`.
 *   { v:1, name, savedAt, decks, clips, tplUser, tplEvent, kmix, ledMaps, media:'absolute' }
 * Các khoá dữ liệu là đúng các khoá đã có trong store. Cả lưu lẫn mở đều đi qua ĐÚNG các hàm kiểm tra của decks.js / clips.js / templates.js / kmix.js / outputs.js
 * (dựng một store tạm trong bộ nhớ rồi đọc lại bằng chính các lớp đó), nên dữ liệu hỏng bị bỏ theo đúng luật của từng phần.
 * MỞ DỰ ÁN CHỈ LÀ NẠP DỮ LIỆU: không chạy, không tải, không mở bất cứ thứ gì trong file; > 5 MB bị từ chối; id trùng trong file thì cấp id mới; mục sai bị bỏ và đếm lại.
 *   serialize(store, opts) -> chuỗi JSON       parse(text) -> { ok, project, dropped, droppedTotal } | { ok:false, reason }
 *   apply(store, project)  -> ghi 6 khoá (CHỈ 6 khoá này) vào store       collect(store) -> dữ liệu đã làm sạch của 6 khoá
 * Đường dẫn file nhạc/clip: media:'absolute' = giữ nguyên đường dẫn tuyệt đối; media:'relative' (20.3, "Gói file") = `media/<tên file>` tính từ thư mục chứa file dự án.
 *   Mở file 'relative' cần `parse(text, { baseDir })`; đường dẫn tương đối lạ (đi ra ngoài thư mục media, `..`, ký tự cấm) bị coi là mục sai và bỏ.
 */
const crypto = require('crypto');
const path = require('path');
const { Decks } = require('./decks');
const { Clips } = require('./clips');
const T = require('./templates');
const K = require('./kmix');
const outputs = require('./outputs');
const { normOutputs } = require('./multiout');
const PACK = require('./projectpack');
const FXMINE = require('./fxmine');

const VERSION = 1, MAX_BYTES = 5 * 1024 * 1024, MAX_NAME = 60, DEFAULT_NAME = 'Dự án';
const KEYS = ['decks', 'clips', 'tplUser', 'tplEvent', 'kmix', 'ledMaps', 'outputs'];
const REASONS = ['TOO_BIG', 'BAD_JSON', 'NOT_PROJECT', 'VERSION'];

const clone = v => JSON.parse(JSON.stringify(v));
function memStore(init) { const m = {}; for (const k of Object.keys(init || {})) if (init[k] !== undefined) m[k] = clone(init[k]); return { get: (k, d) => (m[k] === undefined ? d : clone(m[k])), set: (k, v) => { m[k] = clone(v); } }; }
const isObj = v => !!v && typeof v === 'object' && !Array.isArray(v);
function cleanName(v) { const s = typeof v === 'string' ? v.replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim() : ''; return s.slice(0, MAX_NAME).trim() || DEFAULT_NAME; }

/** Dữ liệu thô (từ store hoặc từ file) -> dữ liệu đã làm sạch của 6 khoá, qua đúng các lớp của từng phần. */
function sanitizeAll(raw) {
  raw = isObj(raw) ? raw : {};
  const ms = memStore({ decks: raw.decks, clips: raw.clips, tplUser: raw.tplUser, tplEvent: raw.tplEvent });
  const tabs = new Clips(ms)._load();   // thiếu/hỏng hết -> 3 tab trống mặc định (như lần đầu mở app)
  const ids = new Set(); for (const t of tabs) for (const c of t.slots) if (c) ids.add(c.id);
  const decks = new Decks(ms)._load();
  const tplUser = new T.Templates(ms).userList();
  const tplEvent = T.sanitizeEvent(raw.tplEvent);
  const kmix = K.sanitize(raw.kmix === undefined ? null : raw.kmix, id => ids.has(id));
  const ledMaps = outputs.normMaps(raw.ledMaps);
  const multi = normOutputs(raw.outputs);   // U15.1b: tuỳ chọn, rỗng thì không ghi (file cũ giữ nguyên dạng)
  return { decks, clips: { tabs }, tplUser, tplEvent, kmix, ledMaps, ...(multi.length ? { outputs: multi } : {}) };
}

/** Đọc 6 khoá từ store thật, đã làm sạch. */
function collect(store) { const raw = {}; for (const k of KEYS) raw[k] = store.get(k, undefined); return sanitizeAll(raw); }

/**
 * Chuỗi JSON để ghi file từ dữ liệu ĐÃ làm sạch (`collect`). opts: { name, now, mediaMap }.
 * `mediaMap` ({ tuyệt đối: 'media/x' }, do projectpack.pack trả về) có thì ghi media:'relative' và đổi các đường dẫn trong map; không có thì media:'absolute'.
 * Quá 5 MB thì ném lỗi `TOO_BIG` (không ghi file dở).
 */
function serializeData(data, opts) {
  const o = opts && typeof opts === 'object' ? opts : {};
  const now = o.now instanceof Date ? o.now : new Date();
  const rel = !!(o.mediaMap && typeof o.mediaMap === 'object');
  const body = rel ? PACK.rewriteMedia(data, o.mediaMap) : data;
  const text = JSON.stringify({ v: VERSION, name: cleanName(o.name), savedAt: now.toISOString(), ...body, media: rel ? 'relative' : 'absolute' });
  if (Buffer.byteLength(text, 'utf8') > MAX_BYTES) { const e = new Error('Dự án lớn hơn 5 MB'); e.code = 'TOO_BIG'; throw e; }
  return text;
}
/** Như serializeData nhưng tự đọc dữ liệu từ store. */
function serialize(store, opts) { return serializeData(collect(store), opts); }

/**
 * U11.11c — «Của tôi» (LED FX) trong gói dự án: `fxMine:[{ name, blend, file }]` (TUỲ CHỌN, chỉ có ở file gói `media:'relative'`). Không phải khoá trong store (kho nằm ở userData/fxmine),
 * nên KHÔNG thuộc 6 khoá của `apply`; mở dự án chỉ THÊM vào kho (xem projectio.open). Mục sai (không phải object, đuôi lạ, quá 100) bị bỏ; blend lạ -> '' (ép an toàn).
 */
function normFxMine(raw) {
  const out = [];
  for (const m of Array.isArray(raw) ? raw : []) {
    if (out.length >= FXMINE.MAX) break;
    if (!isObj(m) || typeof m.file !== 'string' || !m.file || !path.isAbsolute(m.file)) continue;
    const type = FXMINE.TYPES[path.extname(m.file).toLowerCase()];
    if (!type) continue;
    out.push({ name: String(typeof m.name === 'string' ? m.name : '').replace(/[\u0000-\u001f]/g, '').trim().slice(0, 60) || 'Hiệu ứng', blend: type === 'video' && FXMINE.BLENDS.includes(m.blend) ? m.blend : '', file: m.file });
  }
  return out;
}

/**
 * U12.2d — font nạp từ máy trong gói dự án: `fonts:[{ name, file }]` (TUỲ CHỌN, chỉ ở file gói `media:'relative'`, chỉ font mà mẫu trong dự án đang dùng).
 * Như fxMine: không phải khoá của store; mở dự án chỉ THÊM vào kho font. Mục sai (không object, đuôi lạ, quá 100) bị bỏ.
 */
const FONT_EXT = /\.(ttf|otf|woff)$/i, FONT_ID = /^U_[0-9a-f]{10}$/;
function normFonts(raw) {
  const out = [];
  for (const m of Array.isArray(raw) ? raw : []) {
    if (out.length >= 100) break;
    if (!isObj(m) || typeof m.file !== 'string' || !m.file || !path.isAbsolute(m.file) || !FONT_EXT.test(m.file)) continue;
    out.push({ name: String(typeof m.name === 'string' ? m.name : '').replace(/[\u0000-\u001f]/g, '').trim().slice(0, 60) || 'Font', file: m.file });
  }
  return out;
}
/** Các id font `U_…` mà dữ liệu dự án đang dùng (khoá `font` ở bất kỳ chỗ nào trong mẫu). */
function fontIdsUsed(data) {
  const ids = new Set(); let n = 0;
  (function walk(v, d) {
    if (d > 12 || n++ > 200000 || !v || typeof v !== 'object') return;
    if (Array.isArray(v)) { for (const x of v) walk(x, d + 1); return; }
    for (const k of Object.keys(v)) { if (k === 'font' && typeof v[k] === 'string' && FONT_ID.test(v[k])) ids.add(v[k]); else walk(v[k], d + 1); }
  })(data, 0);
  return ids;
}
/** `list` = [{ id, file(tuyệt đối), name }] -> chỉ những font dự án dùng, đã làm sạch. */
function fontsForPack(list, data) {
  const used = fontIdsUsed(data);
  return normFonts((Array.isArray(list) ? list : []).filter(f => isObj(f) && used.has(f.id)));
}

/**
 * U12.2b.d — ảnh của lớp «Hình ảnh» trong gói dự án: `images:[{ name, file }]` (TUỲ CHỌN, chỉ ở file gói `media:'relative'`, chỉ ảnh mà mẫu trong dự án đang dùng).
 * Giống `fonts`: không phải khoá của store; mở dự án chỉ THÊM vào kho ảnh. Mục sai (không object, đuôi lạ, quá 60) bị bỏ.
 */
const IMAGE_EXT = /\.(png|jpg)$/i, IMAGE_ID = /^I_[0-9a-f]{10}$/;
function normImages(raw) {
  const out = [];
  for (const m of Array.isArray(raw) ? raw : []) {
    if (out.length >= 60) break;
    if (!isObj(m) || typeof m.file !== 'string' || !m.file || !path.isAbsolute(m.file) || !IMAGE_EXT.test(m.file)) continue;
    out.push({ name: String(typeof m.name === 'string' ? m.name : '').replace(/[\u0000-\u001f]/g, '').trim().slice(0, 60) || 'Ảnh', file: m.file });
  }
  return out;
}
/** Các id ảnh `I_…` mà dữ liệu dự án đang dùng (khoá `src` của lớp ảnh ở bất kỳ chỗ nào trong mẫu). */
function imageIdsUsed(data) {
  const ids = new Set(); let n = 0;
  (function walk(v, d) {
    if (d > 12 || n++ > 200000 || !v || typeof v !== 'object') return;
    if (Array.isArray(v)) { for (const x of v) walk(x, d + 1); return; }
    for (const k of Object.keys(v)) { if (k === 'src' && typeof v[k] === 'string' && IMAGE_ID.test(v[k])) ids.add(v[k]); else walk(v[k], d + 1); }
  })(data, 0);
  return ids;
}
/** `list` = [{ id, file(tuyệt đối), name }] -> chỉ những ảnh dự án dùng, đã làm sạch. */
function imagesForPack(list, data) {
  const used = imageIdsUsed(data);
  return normImages((Array.isArray(list) ? list : []).filter(f => isObj(f) && used.has(f.id)));
}

const newId = prefix => prefix + crypto.randomBytes(6).toString('base64url');
/** Cấp id mới cho mục trùng id TRONG FILE (mục đầu giữ id). Chỉ đụng mục có id là chuỗi; mục không có id để cho hàm kiểm tra bỏ. */
function reid(raw, stats) {
  const fix = (arr, seen, mk) => (Array.isArray(arr) ? arr.map(o => { if (isObj(o) && typeof o.id === 'string') { if (seen.has(o.id)) { stats.reid++; o = { ...o, id: mk() }; } seen.add(o.id); } return o; }) : arr);
  const out = { ...raw };
  const clipSeen = new Set(), deckSeen = new Set(), tabSeen = new Set(), userSeen = new Set();
  out.decks = fix(raw.decks, deckSeen, () => newId('d')).map(d => (isObj(d) ? { ...d, cards: fix(d.cards, new Set(), () => newId('c')) } : d));
  if (isObj(raw.clips)) out.clips = { ...raw.clips, tabs: fix(raw.clips.tabs, tabSeen, () => newId('t')).map(t => (isObj(t) ? { ...t, slots: Array.isArray(t.slots) ? t.slots.map(c => { if (isObj(c) && typeof c.id === 'string') { if (clipSeen.has(c.id)) { stats.reid++; c = { ...c, id: newId('k') }; } clipSeen.add(c.id); } return c; }) : t.slots } : t)) };
  out.tplUser = fix(raw.tplUser, userSeen, () => 'u_' + crypto.randomBytes(5).toString('hex'));
  return out;
}

const count = {
  decks: r => (Array.isArray(r.decks) ? r.decks.length : 0),
  cards: r => (Array.isArray(r.decks) ? r.decks.reduce((n, d) => n + (isObj(d) && Array.isArray(d.cards) ? d.cards.length : 0), 0) : 0),
  clips: r => (isObj(r.clips) && Array.isArray(r.clips.tabs) ? r.clips.tabs.reduce((n, t) => n + (isObj(t) && Array.isArray(t.slots) ? t.slots.filter(c => c != null).length : 0), 0) : 0),
  templates: r => (Array.isArray(r.tplUser) ? r.tplUser.length : 0),
  maps: r => (Array.isArray(r.ledMaps) ? r.ledMaps.length : 0)
};

/**
 * File 'relative' (20.3): đổi `media/<tên>` thành đường dẫn tuyệt đối dưới `<baseDir>/media/` TRƯỚC khi kiểm tra; đường dẫn tương đối không hợp lệ thành '' (bị bỏ như mục sai).
 * Đường dẫn đã là tuyệt đối (file không gói được lúc lưu) giữ nguyên. Không có baseDir thì mọi đường dẫn tương đối bị bỏ.
 */
function resolveMedia(raw, baseDir) {
  const fix = f => (typeof f !== 'string' ? f : (path.isAbsolute(f) || /^[A-Za-z]:[\\/]/.test(f)) ? f : (PACK.resolveRelative(f, baseDir) || ''));
  const out = { ...raw };
  if (Array.isArray(raw.decks)) out.decks = raw.decks.map(d => (isObj(d) && Array.isArray(d.cards) ? { ...d, cards: d.cards.map(c => (isObj(c) && c.type === 'local' ? { ...c, file: fix(c.file) } : c)) } : d));
  if (isObj(raw.clips) && Array.isArray(raw.clips.tabs)) out.clips = { ...raw.clips, tabs: raw.clips.tabs.map(t => (isObj(t) && Array.isArray(t.slots) ? { ...t, slots: t.slots.map(c => (isObj(c) && (c.type === 'local' || c.type === 'image') ? { ...c, file: fix(c.file) } : c)) } : t)) };
  // U11.11c: chỉ nhận `media/<tên>`; đường dẫn tuyệt đối trong fxMine bị bỏ (file dự án lạ không được bắt app chép file tuỳ ý trên máy vào kho)
  if (Array.isArray(raw.fxMine)) out.fxMine = raw.fxMine.map(m => (isObj(m) && typeof m.file === 'string' ? { ...m, file: path.isAbsolute(m.file) || /^[A-Za-z]:[\\/]/.test(m.file) ? '' : (PACK.resolveRelative(m.file, baseDir) || '') } : m));
  if (Array.isArray(raw.fonts)) out.fonts = raw.fonts.map(m => (isObj(m) && typeof m.file === 'string' ? { ...m, file: path.isAbsolute(m.file) || /^[A-Za-z]:[\\/]/.test(m.file) ? '' : (PACK.resolveRelative(m.file, baseDir) || '') } : m));   // U12.2d: như fxMine
  if (Array.isArray(raw.images)) out.images = raw.images.map(m => (isObj(m) && typeof m.file === 'string' ? { ...m, file: path.isAbsolute(m.file) || /^[A-Za-z]:[\\/]/.test(m.file) ? '' : (PACK.resolveRelative(m.file, baseDir) || '') } : m));   // U12.2b.d: như fonts
  return out;
}

/** Nội dung file -> { ok:true, project, media:'absolute'|'relative', dropped:{decks,cards,clips,templates,maps}, droppedTotal, reid } | { ok:false, reason }. Không ném lỗi, không đụng store. opts: { baseDir } (thư mục chứa file dự án, để mở file 'relative'). */
function parse(text, opts) {
  if (typeof text !== 'string' && !Buffer.isBuffer(text)) return { ok: false, reason: 'BAD_JSON' };
  if (Buffer.byteLength(text, typeof text === 'string' ? 'utf8' : undefined) > MAX_BYTES) return { ok: false, reason: 'TOO_BIG' };
  let j; try { j = JSON.parse(String(text).replace(/^\uFEFF/, '')); } catch (e) { return { ok: false, reason: 'BAD_JSON' }; }
  if (!isObj(j) || !KEYS.some(k => k in j)) return { ok: false, reason: 'NOT_PROJECT' };
  if (j.v !== VERSION) return { ok: false, reason: 'VERSION' };
  const relative = j.media === 'relative', baseDir = opts && typeof opts.baseDir === 'string' ? opts.baseDir : '';
  const stats = { reid: 0 }, raw = reid(j, stats), clean = sanitizeAll(relative ? resolveMedia(raw, baseDir) : raw);
  const dropped = {}; let total = 0;
  for (const k of Object.keys(count)) { const inN = count[k](raw), outN = count[k]({ decks: clean.decks, clips: clean.clips, tplUser: clean.tplUser, ledMaps: clean.ledMaps }); dropped[k] = Math.max(0, inN - outN); total += dropped[k]; }
  let fxMine = [];
  if (relative && Array.isArray(raw.fxMine)) {   // U11.11c
    const inN = raw.fxMine.length; fxMine = normFxMine(resolveMedia(raw, baseDir).fxMine);
    const lost = Math.max(0, inN - fxMine.length);
    if (lost > 0) { dropped.fxmine = lost; total += lost; }
  }
  let fonts = [];
  if (relative && Array.isArray(raw.fonts)) {   // U12.2d
    const inN = raw.fonts.length; fonts = normFonts(resolveMedia(raw, baseDir).fonts);
    const lost = Math.max(0, inN - fonts.length);
    if (lost > 0) { dropped.fonts = lost; total += lost; }
  }
  let images = [];
  if (relative && Array.isArray(raw.images)) {   // U12.2b.d
    const inN = raw.images.length; images = normImages(resolveMedia(raw, baseDir).images);
    const lost = Math.max(0, inN - images.length);
    if (lost > 0) { dropped.images = lost; total += lost; }
  }
  // project.media luôn 'absolute': sau khi mở, mọi đường dẫn trong store là tuyệt đối. `media` ở cấp ngoài cho biết file được lưu kiểu nào.
  return { ok: true, media: relative ? 'relative' : 'absolute', project: { v: VERSION, name: cleanName(j.name), savedAt: typeof j.savedAt === 'string' ? j.savedAt.slice(0, 40) : '', media: 'absolute', ...clean, ...(fxMine.length ? { fxMine } : {}), ...(fonts.length ? { fonts } : {}), ...(images.length ? { images } : {}) }, dropped, droppedTotal: total, reid: stats.reid };
}

/** Ghi dự án đã parse vào store: CHỈ 6 khoá dữ liệu (không đụng âm lượng, chuyển cảnh, cài đặt khác). */
function apply(store, project) {
  if (!project || typeof project !== 'object') throw new Error('Dự án không hợp lệ');
  const c = sanitizeAll(project);
  store.set('decks', c.decks); store.set('clips', c.clips); store.set('tplUser', c.tplUser); store.set('tplEvent', c.tplEvent); store.set('kmix', c.kmix); store.set('ledMaps', c.ledMaps); store.set('outputs', c.outputs || []);
  return c;
}

module.exports = { normFxMine, normFonts, fontIdsUsed, fontsForPack, normImages, imageIdsUsed, imagesForPack, VERSION, MAX_BYTES, MAX_NAME, KEYS, REASONS, serialize, serializeData, parse, apply, collect, sanitizeAll, cleanName };
