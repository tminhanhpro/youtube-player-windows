'use strict';
/**
 * GĐ20.3 — Gói media vào thư mục dự án. KHÔNG đụng Electron (chỉ dùng module `fs`/`path` của node, có thể thay bằng `deps.fs` khi test).
 * Ý tưởng: dự án `D:\Tiec\A.ytp.json` + thư mục `D:\Tiec\media\` chứa bản copy các file nhạc/clip được dùng; trong file dự án ghi đường dẫn TƯƠNG ĐỐI
 * (`media/ten-file.mp4`, luôn dấu `/`, luôn đúng 2 đoạn). Mang cả hai sang máy khác (cùng thư mục) thì không mất file.
 *
 *   collectMedia(data)        -> [đường dẫn tuyệt đối duy nhất] của lá bài `local` (bộ bài) và clip `local`/`image` (lưới clip)
 *   rewriteMedia(data, map)   -> bản sao của `data` với các đường dẫn trong `map` (tuyệt đối -> 'media/…') được thay
 *   resolveRelative(rel, base)-> đường dẫn tuyệt đối trong `<base>/media/`, hoặc null nếu KHÔNG hợp lệ (đi ra ngoài thư mục, có `..`, ký tự cấm…)
 *   pack({ files, dir, ... }) -> { ok:true, map, copied, reused, missing[], bytes } | { ok:false, reason:'CANCEL'|'NO_SPACE'|'COPY' }
 *
 * An toàn: chép ra `<tên>.part` rồi đổi tên (không bao giờ có file media dở); file đã có trong media/ mà CÙNG dung lượng + CÙNG ngày sửa với file nguồn thì dùng lại
 * (lưu lần hai gần như tức thì), khác thì cấp tên mới `tên (2).ext` — KHÔNG BAO GIỜ ghi đè file có sẵn; huỷ/lỗi giữa chừng thì xoá đúng những gì lần này đã tạo
 * (file chép dở, file mới, và thư mục media nếu chính lần này tạo ra và còn trống). File nguồn không còn thì giữ nguyên đường dẫn tuyệt đối (ô hiện \"Bị mất\" như cũ).
 */
const nodefs = require('fs');
const path = require('path');
const { pipeline } = require('stream/promises');

const MEDIA_DIR = 'media', MAX_NAME = 120, SPACE_MARGIN = 64 * 1024 * 1024, MTIME_SLOP_MS = 2500;   // FAT/exFAT lưu giờ sửa tròn 2 giây
const isObj = v => !!v && typeof v === 'object' && !Array.isArray(v);
const keyOf = p => (process.platform === 'win32' ? String(p).toLowerCase() : String(p));

/** Mọi file media trong dữ liệu dự án đã làm sạch (6 khoá): lá bài `local` ở bộ bài, clip có `file` ở lưới clip. Mỗi file một lần. */
function collectMedia(data) {
  const out = [], seen = new Set();
  const add = f => { if (typeof f === 'string' && f && path.isAbsolute(f) && !seen.has(keyOf(f))) { seen.add(keyOf(f)); out.push(f); } };
  for (const d of isObj(data) && Array.isArray(data.decks) ? data.decks : []) for (const c of isObj(d) && Array.isArray(d.cards) ? d.cards : []) if (isObj(c) && c.type === 'local') add(c.file);
  const tabs = isObj(data) && isObj(data.clips) && Array.isArray(data.clips.tabs) ? data.clips.tabs : [];
  for (const t of tabs) for (const c of isObj(t) && Array.isArray(t.slots) ? t.slots : []) if (isObj(c) && (c.type === 'local' || c.type === 'image')) add(c.file);
  for (const m of isObj(data) && Array.isArray(data.fxMine) ? data.fxMine : []) if (isObj(m)) add(m.file);   // U11.11c: file «Của tôi» (LED FX) cũng được gói
  for (const m of isObj(data) && Array.isArray(data.fonts) ? data.fonts : []) if (isObj(m)) add(m.file);   // U12.2d: font nạp từ máy cũng được gói
  for (const m of isObj(data) && Array.isArray(data.images) ? data.images : []) if (isObj(m)) add(m.file);   // U12.2b.d: ảnh của lớp «Hình ảnh» cũng được gói
  return out;
}

/** Bản sao của `data` với đường dẫn file được đổi theo `map` ({ tuyệt đối: 'media/x' }). Đường dẫn không có trong map giữ nguyên. Không đụng `data` gốc. */
function rewriteMedia(data, map) {
  const m = new Map(); for (const k of Object.keys(map || {})) m.set(keyOf(k), map[k]);
  const sw = f => (typeof f === 'string' && m.has(keyOf(f)) ? m.get(keyOf(f)) : f);
  const out = { ...data };
  if (Array.isArray(data.decks)) out.decks = data.decks.map(d => (isObj(d) && Array.isArray(d.cards) ? { ...d, cards: d.cards.map(c => (isObj(c) && c.type === 'local' ? { ...c, file: sw(c.file) } : c)) } : d));
  if (isObj(data.clips) && Array.isArray(data.clips.tabs)) out.clips = { ...data.clips, tabs: data.clips.tabs.map(t => (isObj(t) && Array.isArray(t.slots) ? { ...t, slots: t.slots.map(c => (isObj(c) && (c.type === 'local' || c.type === 'image') ? { ...c, file: sw(c.file) } : c)) } : t)) };
  if (Array.isArray(data.fxMine)) out.fxMine = data.fxMine.map(m => (isObj(m) ? { ...m, file: sw(m.file) } : m));
  if (Array.isArray(data.fonts)) out.fonts = data.fonts.map(m => (isObj(m) ? { ...m, file: sw(m.file) } : m));
  if (Array.isArray(data.images)) out.images = data.images.map(m => (isObj(m) ? { ...m, file: sw(m.file) } : m));
  return out;
}

/** Tên một file trong media/ hợp lệ trên Windows: không ký tự cấm/điều khiển, không dấu chấm/khoảng trắng cuối, không phải tên thiết bị, không '.' '..'. */
function okMediaName(s) {
  return typeof s === 'string' && s.length > 0 && s.length <= 255 && !/[\\/:*?"<>|\u0000-\u001f\u007f]/.test(s) && !/[. ]$/.test(s) && s !== '.' && s !== '..' && !/^(con|prn|aux|nul|com[1-9]|lpt[1-9])(\.|$)/i.test(s);
}

/**
 * Đường dẫn tương đối trong file dự án -> tuyệt đối. CHỈ nhận đúng dạng `media/<tên file>` (2 đoạn, dấu `/`): đường dẫn tuyệt đối, ổ đĩa, `..`, dấu `\`,
 * đoạn rỗng hay tên file lạ đều bị từ chối (null), nên file dự án lạ không thể trỏ ra ngoài thư mục media cạnh nó.
 */
function resolveRelative(rel, baseDir) {
  if (typeof rel !== 'string' || typeof baseDir !== 'string' || !baseDir) return null;
  const parts = rel.split('/');
  if (parts.length !== 2 || parts[0] !== MEDIA_DIR || !okMediaName(parts[1])) return null;
  return path.join(baseDir, MEDIA_DIR, parts[1]);
}

/** Tên gốc đã làm sạch để đặt trong media/ (ký tự cấm -> `_`, bỏ dấu chấm/khoảng trắng cuối, tên thiết bị thêm `_`, rỗng -> `file`). */
function safeBase(base) {
  let b = String(base || '').replace(/[\\/:*?"<>|\u0000-\u001f\u007f]/g, '_').replace(/[. ]+$/, '');
  if (/^(con|prn|aux|nul|com[1-9]|lpt[1-9])(\.|$)/i.test(b)) b = '_' + b;
  return b || 'file';
}
/** Tên thứ n của một tên gốc: n=1 là chính nó, n>=2 là `tên (n).ext`; luôn ≤ 120 ký tự và giữ đuôi. */
function nameAt(b, n) {
  const ext = path.extname(b), stem = b.slice(0, b.length - ext.length), tail = n <= 1 ? ext : ' (' + n + ')' + ext;
  return stem.slice(0, Math.max(1, MAX_NAME - tail.length)) + tail;
}
/** Tên file đích: giữ tên gốc, nếu đã có thì `tên (2).ext`, `tên (3).ext`… (không phân biệt hoa/thường, như Windows). */
function uniqueName(base, taken) {
  const b = safeBase(base); let n = 1, name = nameAt(b, n);
  while (taken.has(name.toLowerCase())) { n++; name = nameAt(b, n); }
  taken.add(name.toLowerCase());
  return name;
}
const MAX_VARIANTS = 99;
/** Các file đã có trong media/ có thể là bản copy của `base` (chính tên đó, `tên (2)`, `tên (3)`…): [tên thật trên đĩa]. */
function variants(base, existing) {
  const b = safeBase(base), out = [];
  for (let n = 1; n <= MAX_VARIANTS; n++) { const have = existing.get(nameAt(b, n).toLowerCase()); if (have) out.push(have); }
  return out;
}

const cancelErr = () => { const e = new Error('cancel'); e.code = 'CANCEL'; return e; };

/**
 * Chép các file vào `<dir>` (thường là `<thư mục file dự án>/media`).
 *   opts = { files:[tuyệt đối], dir, fs?, onProgress?(info), isCancelled?() }
 *   info = { phase:'start'|'copy'|'done', done, total, bytes, totalBytes, file }   (done/total = số file; bytes/totalBytes = số byte cần chép, không tính file dùng lại)
 * Trả về { ok:true, map:{abs:'media/x'}, copied, reused, missing:[abs], bytes } hoặc { ok:false, reason, [detail] }.
 */
async function pack(opts) {
  const o = opts || {}, fs = o.fs || nodefs, fsp = fs.promises, dir = o.dir;
  const cancelled = () => { try { return !!(o.isCancelled && o.isCancelled()); } catch (e) { return false; } };
  const files = Array.isArray(o.files) ? o.files : [];
  const created = [];           // file đích HOÀN CHỈNH mới tạo lần này (huỷ thì xoá)
  let partial = null, madeDir = false, lastTick = 0;
  const cleanup = async () => {
    if (partial) { try { await fsp.unlink(partial); } catch (e) { /* chưa có thì thôi */ } partial = null; }
    for (const f of created.splice(0)) { try { await fsp.unlink(f); } catch (e) { /* thôi */ } }
    if (madeDir) { try { await fsp.rmdir(dir); } catch (e) { /* còn file khác thì để */ } }
  };
  const fail = async (reason, detail) => { await cleanup(); return detail ? { ok: false, reason, detail } : { ok: false, reason }; };

  try {
    // 1) xem file nguồn nào còn, dung lượng bao nhiêu
    const items = [], missing = [];
    for (const src of files) {
      let st = null; try { st = await fsp.stat(src); } catch (e) { st = null; }
      if (st && st.isFile()) items.push({ src, st, size: st.size }); else missing.push(src);
    }
    // 2) xem trong media/ đã có gì (để dùng lại / tránh trùng tên)
    const taken = new Set(), existing = new Map();
    let dirExists = false;
    try { for (const n of await fsp.readdir(dir)) { taken.add(n.toLowerCase()); existing.set(n.toLowerCase(), n); } dirExists = true; } catch (e) { dirExists = false; }
    const plan = [];
    for (const it of items) {   // đã có bản copy y hệt (cùng dung lượng + cùng giờ sửa) ở tên gốc hoặc `tên (n)` thì dùng lại
      let hit = null;
      for (const have of variants(path.basename(it.src), existing)) {
        try { const s2 = await fsp.stat(path.join(dir, have)); if (s2.isFile() && s2.size === it.size && Math.abs(s2.mtimeMs - it.st.mtimeMs) <= MTIME_SLOP_MS) { hit = have; break; } } catch (e) { /* thôi */ }
      }
      plan.push({ ...it, name: hit, reuse: !!hit });
    }
    for (const p of plan) if (!p.reuse) p.name = uniqueName(path.basename(p.src), taken);
    const todo = plan.filter(p => !p.reuse), totalBytes = todo.reduce((n, p) => n + p.size, 0);
    // 3) đủ chỗ trống chưa (ổ đĩa không báo được thì cứ chép)
    if (todo.length && typeof fsp.statfs === 'function') {
      try { const s = await fsp.statfs(dirExists ? dir : path.dirname(dir)); const free = Number(s.bavail) * Number(s.bsize); if (Number.isFinite(free) && free < totalBytes + SPACE_MARGIN) return fail('NO_SPACE', { need: totalBytes, free }); } catch (e) { /* bỏ qua */ }
    }
    if (cancelled()) return fail('CANCEL');
    if (todo.length && !dirExists) { await fsp.mkdir(dir, { recursive: true }); madeDir = true; }

    const total = plan.length; let done = 0, bytes = 0;
    const tick = (phase, file, force) => {
      if (!o.onProgress) return; const now = Date.now();
      if (!force && now - lastTick < 100) return; lastTick = now;
      try { o.onProgress({ phase, done, total, bytes, totalBytes, file: file || '' }); } catch (e) { /* giao diện lỗi không làm hỏng việc chép */ }
    };
    tick('start', '', true);
    const map = {};
    for (const p of plan) {
      if (cancelled()) return fail('CANCEL');
      const dest = path.join(dir, p.name);
      if (!p.reuse) {
        partial = dest + '.part';
        const rs = fs.createReadStream(p.src, { highWaterMark: 1024 * 1024 }), ws = fs.createWriteStream(partial);
        rs.on('data', ch => { bytes += ch.length; tick('copy', path.basename(p.src), false); if (cancelled()) rs.destroy(cancelErr()); });
        await pipeline(rs, ws);
        await fsp.rename(partial, dest); partial = null; created.push(dest);
        try { await fsp.utimes(dest, p.st.atime, p.st.mtime); } catch (e) { /* không đặt được giờ thì lần sau chép lại, không sao */ }
      }
      map[p.src] = MEDIA_DIR + '/' + p.name; done++;
      tick('copy', path.basename(p.src), done === total);
    }
    tick('done', '', true);
    created.length = 0; madeDir = false;   // thành công: giữ lại tất cả
    return { ok: true, map, copied: todo.length, reused: plan.length - todo.length, missing, bytes: totalBytes };
  } catch (e) {
    if (e && e.code === 'CANCEL') return fail('CANCEL');
    return fail(e && e.code === 'ENOSPC' ? 'NO_SPACE' : 'COPY', { code: e && e.code ? String(e.code) : '' });
  }
}

module.exports = { MEDIA_DIR, collectMedia, rewriteMedia, resolveRelative, okMediaName, safeBase, nameAt, uniqueName, variants, pack };
