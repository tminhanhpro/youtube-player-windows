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
const PACK = require('./projectpack');

const VERSION = 1, MAX_BYTES = 5 * 1024 * 1024, MAX_NAME = 60, DEFAULT_NAME = 'Dự án';
const KEYS = ['decks', 'clips', 'tplUser', 'tplEvent', 'kmix', 'ledMaps'];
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
  return { decks, clips: { tabs }, tplUser, tplEvent, kmix, ledMaps };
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
  // project.media luôn 'absolute': sau khi mở, mọi đường dẫn trong store là tuyệt đối. `media` ở cấp ngoài cho biết file được lưu kiểu nào.
  return { ok: true, media: relative ? 'relative' : 'absolute', project: { v: VERSION, name: cleanName(j.name), savedAt: typeof j.savedAt === 'string' ? j.savedAt.slice(0, 40) : '', media: 'absolute', ...clean }, dropped, droppedTotal: total, reid: stats.reid };
}

/** Ghi dự án đã parse vào store: CHỈ 6 khoá dữ liệu (không đụng âm lượng, chuyển cảnh, cài đặt khác). */
function apply(store, project) {
  if (!project || typeof project !== 'object') throw new Error('Dự án không hợp lệ');
  const c = sanitizeAll(project);
  store.set('decks', c.decks); store.set('clips', c.clips); store.set('tplUser', c.tplUser); store.set('tplEvent', c.tplEvent); store.set('kmix', c.kmix); store.set('ledMaps', c.ledMaps);
  return c;
}

module.exports = { VERSION, MAX_BYTES, MAX_NAME, KEYS, REASONS, serialize, serializeData, parse, apply, collect, sanitizeAll, cleanName };
