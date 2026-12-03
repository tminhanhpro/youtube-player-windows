'use strict';
/**
 * GĐ20.4 — Bản sao lưu để HOÀN TÁC việc mở dự án, LOGIC THUẦN (không đụng Electron, đĩa, mạng).
 * Trước khi Mở dự án thay dữ liệu, main ghi lại 6 khoá dữ liệu đang có (decks, clips, tplUser, tplEvent, kmix, ledMaps) ra `project.backup.json`
 * nằm cạnh `settings.json`. Chỉ 6 khoá đó vì chỉ chúng bị Mở dự án thay: hoàn tác không được kéo theo âm lượng, chuyển cảnh, token hay cài đặt khác.
 *   { v:1, kind:'project-backup', name (tên dự án vừa mở), savedAt, decks, clips, tplUser, tplEvent, kmix, ledMaps }
 *   serialize(store, { name, now }) -> chuỗi JSON       parse(text) -> { ok:true, backup:{ name, savedAt, data } } | { ok:false, reason:'BAD_BACKUP' }
 * Dữ liệu đọc lại đi qua P.sanitizeAll (đúng luật của từng phần), nên bản sao lưu hỏng một phần cũng không làm hỏng store.
 */
const P = require('./project');

const FILE = 'project.backup.json', VERSION = 1, KIND = 'project-backup', MAX_BYTES = 32 * 1024 * 1024;
const isObj = v => !!v && typeof v === 'object' && !Array.isArray(v);

/** Dữ liệu 6 khoá đang có trong store (đã làm sạch) + tên dự án sắp mở + giờ sao lưu. Quá 32 MB thì ném lỗi TOO_BIG (không ghi dở). */
function serialize(store, opts) {
  const o = opts && typeof opts === 'object' ? opts : {};
  const now = o.now instanceof Date ? o.now : new Date();
  const text = JSON.stringify({ v: VERSION, kind: KIND, name: P.cleanName(o.name), savedAt: now.toISOString(), ...P.collect(store) });
  if (Buffer.byteLength(text, 'utf8') > MAX_BYTES) { const e = new Error('Bản sao lưu quá lớn'); e.code = 'TOO_BIG'; throw e; }
  return text;
}

/** Nội dung file sao lưu -> { ok:true, backup:{ name, savedAt, data } } | { ok:false, reason:'BAD_BACKUP' }. Không ném lỗi, không đụng store. */
function parse(text) {
  if (typeof text !== 'string' && !Buffer.isBuffer(text)) return { ok: false, reason: 'BAD_BACKUP' };
  if (Buffer.byteLength(text, typeof text === 'string' ? 'utf8' : undefined) > MAX_BYTES) return { ok: false, reason: 'BAD_BACKUP' };
  let j; try { j = JSON.parse(String(text).replace(/^\uFEFF/, '')); } catch (e) { return { ok: false, reason: 'BAD_BACKUP' }; }
  if (!isObj(j) || j.v !== VERSION || j.kind !== KIND || !P.KEYS.some(k => k in j)) return { ok: false, reason: 'BAD_BACKUP' };
  return { ok: true, backup: { name: P.cleanName(j.name), savedAt: typeof j.savedAt === 'string' ? j.savedAt.slice(0, 40) : '', data: P.sanitizeAll(j) } };
}

module.exports = { FILE, VERSION, KIND, MAX_BYTES, serialize, parse };
