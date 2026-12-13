'use strict';
/**
 * GĐ20.2 — Luồng Lưu dự án / Mở dự án. KHÔNG đụng Electron: hộp chọn file, hộp xác nhận, đọc/ghi file, "báo giao diện" đều đưa vào qua `deps`
 * (main.js nối với dialog.showSaveDialog / showOpenDialog / showMessageBox; test node dùng bản giả). Dữ liệu và cách kiểm tra nằm ở main/project.js (20.1).
 *   deps = { store,                                  // store thật (get/set)
 *            askSave(defaultName) -> Promise<đường dẫn | null>,     askOpen() -> Promise<đường dẫn | null>,
 *            confirmOpen(info) -> Promise<boolean>,  // info = { name, savedAt, counts, dropped, droppedTotal, reid }
 *            readFile(p) -> Promise<Buffer>,  statSize(p) -> Promise<số byte>,  writeFile(p, text) -> Promise<void> (ghi nguyên tử),
 *            onApplied(result),                      // sau khi nạp xong: đẩy lại giao diện
 *            packDir?(file) -> thư mục media (mặc định <thư mục file dự án>/media),  onProgress?(info),  fs?,   // 20.3: gói media
 *            backupFile?, removeFile?(p), confirmUndo?(info) }   // 20.4: sao lưu trước khi mở + hoàn tác (không có backupFile thì không sao lưu, không hoàn tác)
 *   save(name?, { pack? }) -> { ok:true, path, name, bytes, counts, packed? } | { ok:false, reason, stage? }
 *        pack=true (20.3): chép file nhạc/clip được dùng vào <thư mục file dự án>/media/ rồi ghi đường dẫn tương đối; packed = { copied, reused, missing, bytes }.
 *        Huỷ giữa chừng (cancel()) -> { ok:false, reason:'CANCEL', stage:'pack' }: không ghi file dự án, đã xoá những gì chép dở.
 *   cancel()     -> true nếu đang gói media và đã báo dừng, ngược lại false
 *        U11.11c: lưu kèm file (pack) thì thêm `fxMine` (hiệu ứng «Của tôi» còn file) vào gói; res.fxmine = số hiệu ứng đã kèm. deps.fxmineList() -> [{file,name,blend}].
 *        U12.2d: tương tự với `fonts` (font nạp từ máy mà mẫu trong dự án đang dùng); res.fonts = số font đã kèm. deps.fontList() -> [{id,file,name}].
 *   open(path?)  -> { ok:true, path, name, counts, dropped, droppedTotal, reid, missing, undo[, fxmine:{added,duplicates,skipped}] }   (U11.11c: deps.fxmineImport(items) chỉ THÊM vào kho) | { ok:false, reason }
 *        20.4: sau khi người dùng xác nhận và TRƯỚC khi thay dữ liệu, ghi 6 khoá hiện có ra backupFile (main/projectundo.js); không ghi được thì KHÔNG mở ('BACKUP'). undo = có thể hoàn tác.
 *        20.5: open(path) mở thẳng một mục trong "Dự án gần đây" (không hộp chọn file; path lạ -> 'NOT_RECENT', file không còn -> 'MISSING' và bỏ khỏi danh sách). Lưu/Mở thành công thì đưa đường dẫn lên đầu danh sách (store khoá projectRecent, tối đa 5).
 *   newProject() -> { ok:true, name:'Dự án mới', counts, isNew:true, undo } | { ok:false, reason:'BUSY'|'BACKUP' }   (U2.2) nạp dự án TRỐNG: 6 khoá về mặc định (project.sanitizeAll({})); sao lưu như Mở dự án để Hoàn tác được; không hỏi gì (việc hỏi "chưa lưu" nằm ở projectflow.js)
 *   recent()     -> [{ path, name }] mới nhất trước
 *   undoInfo()   -> { has:true, name, savedAt, counts } | { has:false, reason? }     (chỉ đọc, không hỏi gì, không đụng store)
 *   undo()       -> { ok:true, name, counts, undone:true } | { ok:false, reason }   (hỏi xác nhận; xong thì xoá bản sao lưu để không hoàn tác hai lần)
 * reason: 'CANCEL' | 'BUSY' | 'TOO_BIG' | 'BAD_JSON' | 'NOT_PROJECT' | 'VERSION' | 'READ' | 'WRITE' | 'NO_SPACE' | 'COPY' | 'BACKUP' | 'NO_BACKUP' | 'BAD_BACKUP' | 'NOT_RECENT' | 'MISSING'
 * Mở dự án chỉ nạp dữ liệu (project.apply: đúng 6 khoá), không chạy/tải/mở gì trong file.
 */
const nodepath = require('path');
const P = require('./project');
const PACK = require('./projectpack');
const U = require('./projectundo');
const R = require('./projectrecent');

const EXT = '.ytp.json', NEW_NAME = 'Dự án mới';
const isObj = v => !!v && typeof v === 'object' && !Array.isArray(v);

/** Tên dự án -> tên file an toàn trên Windows (bỏ ký tự cấm, dấu chấm/khoảng trắng cuối, tên thiết bị đặc biệt). */
function safeFileName(name) {
  let s = typeof name === 'string' ? name.replace(/[\\/:*?"<>|\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim().replace(/[. ]+$/, '') : '';
  if (/^(con|prn|aux|nul|com[1-9]|lpt[1-9])$/i.test(s)) s = '_' + s;
  return s.slice(0, P.MAX_NAME).trim() || 'Du an';
}
/** Đường dẫn người dùng chọn -> luôn kết thúc bằng .ytp.json (a -> a.ytp.json, a.json -> a.ytp.json, a.ytp.json giữ nguyên). */
function withExt(p) {
  p = String(p || '');
  if (/\.ytp\.json$/i.test(p)) return p;
  if (/\.json$/i.test(p)) return p.replace(/\.json$/i, '') + EXT;
  return p + EXT;
}
/** Tên dự án = tên file bỏ đuôi .ytp.json / .json (đi qua cleanName của project.js để gọn khoảng trắng, cắt độ dài). */
function nameFromPath(p) {
  const base = String(p || '').split(/[\\/]/).pop().replace(/\.ytp\.json$/i, '').replace(/\.json$/i, '');
  return P.cleanName(base);
}
/** Số lượng của một dự án đã làm sạch. */
function counts(project) {
  const decks = Array.isArray(project.decks) ? project.decks : [];
  const tabs = project.clips && Array.isArray(project.clips.tabs) ? project.clips.tabs : [];
  return {
    decks: decks.length,
    cards: decks.reduce((n, d) => n + (isObj(d) && Array.isArray(d.cards) ? d.cards.length : 0), 0),
    clips: tabs.reduce((n, t) => n + (isObj(t) && Array.isArray(t.slots) ? t.slots.filter(c => c != null).length : 0), 0),
    templates: Array.isArray(project.tplUser) ? project.tplUser.length : 0,
    maps: Array.isArray(project.ledMaps) ? project.ledMaps.length : 0
  };
}
/** Câu tóm tắt số lượng: "3 bộ bài (24 lá bài), 18 clip, 2 mẫu của tôi, 1 Map LED" (mục bằng 0 thì bỏ, không có gì thì "chưa có dữ liệu"). */
function countsText(c) {
  const a = [];
  if (c.decks) a.push(c.decks + ' bộ bài' + (c.cards ? ' (' + c.cards + ' lá bài)' : ''));
  if (c.clips) a.push(c.clips + ' clip');
  if (c.templates) a.push(c.templates + ' mẫu của tôi');
  if (c.maps) a.push(c.maps + ' Map LED');
  return a.length ? a.join(', ') : 'chưa có dữ liệu';
}
const pad = n => String(n).padStart(2, '0');
function whenText(iso) {
  const d = new Date(iso); if (typeof iso !== 'string' || !iso || Number.isNaN(d.getTime())) return '';
  return pad(d.getDate()) + '/' + pad(d.getMonth() + 1) + '/' + d.getFullYear() + ' ' + pad(d.getHours()) + ':' + pad(d.getMinutes());
}
/**
 * GĐ20.7 — Đếm ô đang THIẾU FILE sau khi nạp dự án (đã nạp xong, chưa xoá gì): ô clip có file mà file không còn, lá bài nhạc trong máy mà file không còn.
 * Nhận danh sách đã qua Clips.list() / Decks.list() (có cờ `missing`). Mẫu/hiệu ứng/âm thanh bị mất không tính (đó không phải file). Dữ liệu lạ -> 0.
 * Ô thiếu file KHÔNG bị bỏ: vẫn nằm trong dự án và hiện \"Bị mất\" để gán lại file.
 */
function countMissing(clipsList, decksList) {
  const tabs = clipsList && Array.isArray(clipsList.tabs) ? clipsList.tabs : [], decks = Array.isArray(decksList) ? decksList : [];
  let c = 0, k = 0;
  for (const t of tabs) for (const x of (isObj(t) && Array.isArray(t.slots) ? t.slots : [])) if (isObj(x) && x.missing === true && typeof x.file === 'string' && x.file) c++;
  for (const d of decks) for (const x of (isObj(d) && Array.isArray(d.cards) ? d.cards : [])) if (isObj(x) && x.type === 'local' && x.missing === true) k++;
  return { clips: c, cards: k, total: c + k };
}
const normMissing = m => { const n = v => (Number.isInteger(v) && v > 0 ? v : 0); m = isObj(m) ? m : {}; const c = n(m.clips), k = n(m.cards); return { clips: c, cards: k, total: c + k }; };

/** Lời trong hộp xác nhận trước khi mở. */
function describeOpen(info) {
  const lines = ['Dự án có: ' + countsText(info.counts) + '.' + (whenText(info.savedAt) ? ' Lưu lúc ' + whenText(info.savedAt) + '.' : '')];
  lines.push('Mở dự án sẽ THAY bộ bài, lưới clip, mẫu của tôi, thông tin lễ cưới, SMIX và Map LED đang có. Âm lượng, chuyển cảnh và các cài đặt khác giữ nguyên.');
  if (info.media === 'relative') lines.push('Dự án này có gói file: nhạc/clip lấy từ thư mục «media» nằm cạnh file dự án (giữ nguyên thư mục này khi chép sang máy khác).');
  if (info.fxmine > 0) lines.push('Gói có ' + info.fxmine + ' hiệu ứng «Của tôi» (LED FX): sẽ được THÊM vào kho của bạn, không xoá hiệu ứng đang có.');
  if (info.images > 0) lines.push('Gói có ' + info.images + ' hình ảnh của mẫu: sẽ được THÊM vào kho ảnh của bạn, không xoá ảnh đang có.');
  if (info.fonts > 0) lines.push('Gói có ' + info.fonts + ' font nạp từ máy: sẽ được THÊM vào kho font của bạn, không xoá font đang có.');
  if (info.droppedTotal > 0) lines.push('Có ' + info.droppedTotal + ' mục sai trong file sẽ bị bỏ qua.');
  return { message: 'Mở dự án «' + info.name + '»?', detail: lines.join('\n\n') };
}

/** Lời trong hộp xác nhận trước khi hoàn tác (info = { name, savedAt, counts }). */
function describeUndo(info) {
  const when = whenText(info.savedAt);
  const lines = ['Đưa bộ bài, lưới clip, mẫu của tôi, thông tin lễ cưới, SMIX và Map LED về như trước khi mở dự án «' + info.name + '»' + (when ? ' (lúc ' + when + ')' : '') + ': ' + countsText(info.counts) + '.'];
  lines.push('Mọi thay đổi làm sau lúc đó sẽ MẤT. Âm lượng, chuyển cảnh và các cài đặt khác giữ nguyên.');
  return { message: 'Hoàn tác mở dự án «' + info.name + '»?', detail: lines.join('\n\n') };
}

/** Ghi nguyên tử: ghi ra `<file>.tmp` rồi đổi tên; lỗi thì xoá file tạm và ném lại. Không bao giờ để file dự án cũ bị ghi dở. */
async function writeAtomic(fsp, file, text) {
  const tmp = file + '.tmp';
  try { await fsp.writeFile(tmp, text, 'utf8'); await fsp.rename(tmp, file); } catch (e) { try { await fsp.unlink(tmp); } catch (x) { /* không có thì thôi */ } throw e; }
}

function createProjectIO(deps) {
  const d = deps || {};
  let busy = false;
  const guard = fn => async (...a) => { if (busy) return { ok: false, reason: 'BUSY' }; busy = true; try { return await fn(...a); } finally { busy = false; } };

  const getRecent = () => R.normRecent(d.store.get('projectRecent', []));
  const setRecent = list => { try { d.store.set('projectRecent', R.normRecent(list)); } catch (e) { /* danh sách gần đây chỉ để tiện, lỗi thì bỏ qua */ } };
  const recent = () => getRecent().map(p => ({ path: p, name: nameFromPath(p) }));
  let packing = false, cancelFlag = false;
  const save = guard(async (name, sopts) => {
    const want = P.cleanName(name), doPack = !!(sopts && sopts.pack);
    const picked = await d.askSave(safeFileName(want));
    if (!picked) return { ok: false, reason: 'CANCEL' };
    const file = withExt(picked), pname = nameFromPath(file);
    const data = P.collect(d.store);
    let mediaMap = null, packed = null, fxN = 0, fontN = 0, imgN = 0;
    if (doPack) {   // U11.11c: kèm các hiệu ứng «Của tôi» (còn file) vào gói
      try { const fx = d.fxmineList ? P.normFxMine(d.fxmineList()) : []; if (fx.length) { data.fxMine = fx; fxN = fx.length; } } catch (e) { /* kho lỗi thì lưu dự án như cũ, không kèm */ }
    }
    if (doPack) {   // U12.2d: kèm font nạp từ máy mà mẫu trong dự án đang dùng
      try { const fl = d.fontList ? P.fontsForPack(d.fontList(), data) : []; if (fl.length) { data.fonts = fl; fontN = fl.length; } } catch (e) { /* kho font lỗi thì lưu như cũ */ }
    }
    if (doPack) {   // U12.2b.d: kèm ảnh của lớp «Hình ảnh» mà mẫu trong dự án đang dùng
      try { const il = d.imageList ? P.imagesForPack(d.imageList(), data) : []; if (il.length) { data.images = il; imgN = il.length; } } catch (e) { /* kho ảnh lỗi thì lưu như cũ */ }
    }
    if (doPack) {   // 20.3: chép file vào <thư mục dự án>/media TRƯỚC khi ghi file dự án (huỷ/lỗi thì file dự án cũ còn nguyên)
      const dir = d.packDir ? d.packDir(file) : nodepath.join(nodepath.dirname(file), PACK.MEDIA_DIR);
      packing = true; cancelFlag = false;
      let r; try { r = await PACK.pack({ files: PACK.collectMedia(data), dir, fs: d.fs, onProgress: d.onProgress, isCancelled: () => cancelFlag }); } finally { packing = false; }
      if (!r.ok) return r.reason === 'CANCEL' ? { ok: false, reason: 'CANCEL', stage: 'pack' } : { ok: false, reason: r.reason === 'NO_SPACE' ? 'NO_SPACE' : 'COPY', stage: 'pack' };
      mediaMap = r.map; packed = { copied: r.copied, reused: r.reused, missing: r.missing.length, bytes: r.bytes };
    }
    let text;
    try { text = P.serializeData(data, { name: pname, mediaMap }); } catch (e) { return { ok: false, reason: e && e.code === 'TOO_BIG' ? 'TOO_BIG' : 'WRITE' }; }
    try { await d.writeFile(file, text); } catch (e) { return { ok: false, reason: 'WRITE' }; }
    setRecent(R.pushRecent(getRecent(), file));
    const res = { ok: true, path: file, name: pname, bytes: Buffer.byteLength(text, 'utf8'), counts: counts(data) };
    if (packed) res.packed = packed;
    if (packed && fxN) res.fxmine = fxN;
    if (packed && fontN) res.fonts = fontN;
    if (packed && imgN) res.images = imgN;
    return res;
  });
  const cancel = () => { if (!packing) return false; cancelFlag = true; return true; };

  const open = guard(async arg => {
    const fromRecent = typeof arg === 'string' && arg !== '';
    if (fromRecent && !R.hasRecent(getRecent(), arg)) return { ok: false, reason: 'NOT_RECENT' };   // chỉ mở được đường dẫn đang nằm trong danh sách (cửa sổ chủ không mở file tuỳ ý qua đường này)
    const picked = fromRecent ? getRecent().find(p => p.toLowerCase() === arg.toLowerCase()) : await d.askOpen();
    if (!picked) return { ok: false, reason: 'CANCEL' };
    let buf;
    try {
      const size = await d.statSize(picked);
      if (size > P.MAX_BYTES) return { ok: false, reason: 'TOO_BIG' };   // quá 5 MB: từ chối trước khi đọc vào bộ nhớ
      buf = await d.readFile(picked);
    } catch (e) {
      if (fromRecent) { let gone = false; try { await d.statSize(picked); } catch (x) { gone = true; } if (gone) { setRecent(R.removeRecent(getRecent(), picked)); return { ok: false, reason: 'MISSING' }; } }   // file không còn: bỏ khỏi danh sách
      return { ok: false, reason: 'READ' };
    }
    const r = P.parse(buf, { baseDir: nodepath.dirname(picked) });
    if (!r.ok) return { ok: false, reason: r.reason };
    const info = { media: r.media, name: r.project.name, savedAt: r.project.savedAt, counts: counts(r.project), dropped: r.dropped, droppedTotal: r.droppedTotal, reid: r.reid };
    if (r.project.fxMine) info.fxmine = r.project.fxMine.length;   // U11.11c
    if (r.project.fonts) info.fonts = r.project.fonts.length;   // U12.2d
    if (r.project.images) info.images = r.project.images.length;   // U12.2b.d
    if (!(await d.confirmOpen(info))) return { ok: false, reason: 'CANCEL' };
    if (d.backupFile) {   // 20.4: ghi bản sao lưu TRƯỚC khi thay dữ liệu; không ghi được thì không mở (không có đường lùi thì không thay)
      try { await d.writeFile(d.backupFile, U.serialize(d.store, { name: info.name })); } catch (e) { return { ok: false, reason: 'BACKUP' }; }
    }
    P.apply(d.store, r.project);
    let fxmine = null;   // U11.11c: «Của tôi» trong gói CHỈ ĐƯỢC THÊM vào kho (không xoá mục đang có); lỗi thì dự án vẫn mở bình thường
    if (r.project.fxMine && d.fxmineImport) { try { const x = d.fxmineImport(r.project.fxMine); fxmine = { added: x.added.length, duplicates: x.duplicates, skipped: x.skipped.length }; } catch (e) { fxmine = { added: 0, duplicates: 0, skipped: r.project.fxMine.length, error: true }; } }
    let fonts = null;   // U12.2d: font trong gói CHỈ ĐƯỢC THÊM vào kho; lỗi thì dự án vẫn mở
    if (r.project.fonts && d.fontImport) { try { const x = d.fontImport(r.project.fonts); fonts = { added: x.added.length, duplicates: x.duplicates, skipped: x.skipped.length }; } catch (e) { fonts = { added: 0, duplicates: 0, skipped: r.project.fonts.length, error: true }; } }
    let images = null;   // U12.2b.d: ảnh trong gói CHỈ ĐƯỢC THÊM vào kho ảnh; lỗi thì dự án vẫn mở
    if (r.project.images && d.imageImport) { try { const x = d.imageImport(r.project.images); images = { added: x.added.length, duplicates: x.duplicates, skipped: x.skipped.length }; } catch (e) { images = { added: 0, duplicates: 0, skipped: r.project.images.length, error: true }; } }
    setRecent(R.pushRecent(getRecent(), picked));
    let missing = normMissing(null); try { if (d.countMissing) missing = normMissing(d.countMissing()); } catch (e) { /* không đếm được thì coi như 0, không ảnh hưởng việc mở */ }   // 20.7: đếm SAU khi nạp; ô thiếu file được giữ lại
    const res = { ok: true, path: picked, name: info.name, counts: info.counts, dropped: info.dropped, droppedTotal: info.droppedTotal, reid: info.reid, missing, undo: !!d.backupFile };
    if (fxmine) res.fxmine = fxmine;
    if (fonts) res.fonts = fonts;
    if (images) res.images = images;
    try { if (d.onApplied) d.onApplied(res); } catch (e) { /* giao diện tự cập nhật ở lần đẩy kế */ }
    return res;
  });


  /** U2.2: Dự án MỚI = nạp dự án trống (6 khoá về mặc định). Ghi bản sao lưu TRƯỚC (không ghi được thì không thay), rồi thay dữ liệu; không đụng danh sách gần đây, âm lượng, cài đặt khác. */
  const newProject = guard(async () => {
    const name = NEW_NAME;
    if (d.backupFile) {
      try { await d.writeFile(d.backupFile, U.serialize(d.store, { name })); } catch (e) { return { ok: false, reason: 'BACKUP' }; }
    }
    const empty = P.sanitizeAll({});
    P.apply(d.store, empty);
    const res = { ok: true, name, counts: counts(empty), isNew: true, undo: !!d.backupFile };
    try { if (d.onApplied) d.onApplied(res); } catch (e) { /* giao diện tự cập nhật ở lần đẩy kế */ }
    return res;
  });

  /** Đọc bản sao lưu: { ok:true, backup } | { ok:false, reason:'NO_BACKUP'|'BAD_BACKUP'|'READ' }. Không có file = NO_BACKUP; file quá lớn/hỏng = BAD_BACKUP. */
  async function readBackup() {
    if (!d.backupFile) return { ok: false, reason: 'NO_BACKUP' };
    let size; try { size = await d.statSize(d.backupFile); } catch (e) { return { ok: false, reason: 'NO_BACKUP' }; }
    if (size > U.MAX_BYTES) return { ok: false, reason: 'BAD_BACKUP' };
    let buf; try { buf = await d.readFile(d.backupFile); } catch (e) { return { ok: false, reason: 'READ' }; }
    return U.parse(buf);
  }
  const undoInfo = async () => {
    const r = await readBackup();
    return r.ok ? { has: true, name: r.backup.name, savedAt: r.backup.savedAt, counts: counts(r.backup.data) } : { has: false, reason: r.reason };
  };
  const undo = guard(async () => {
    const r = await readBackup();
    if (!r.ok) return { ok: false, reason: r.reason };
    const info = { name: r.backup.name, savedAt: r.backup.savedAt, counts: counts(r.backup.data) };
    if (d.confirmUndo && !(await d.confirmUndo(info))) return { ok: false, reason: 'CANCEL' };
    P.apply(d.store, r.backup.data);
    if (d.removeFile) { try { await d.removeFile(d.backupFile); } catch (e) { /* còn file thì nút Hoàn tác còn hiện; lần mở dự án kế ghi đè */ } }
    const res = { ok: true, name: info.name, counts: info.counts, undone: true };
    try { if (d.onApplied) d.onApplied(res); } catch (e) { /* giao diện tự cập nhật ở lần đẩy kế */ }
    return res;
  });

  return { save, open, newProject, cancel, undoInfo, undo, recent };
}

module.exports = { EXT, NEW_NAME, createProjectIO, countMissing, normMissing, writeAtomic, safeFileName, withExt, nameFromPath, counts, countsText, describeOpen, describeUndo, whenText };
