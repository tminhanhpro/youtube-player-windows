'use strict';
/**
 * GĐ20.6 — "Về mặc định" cài đặt, LOGIC THUẦN (không đụng Electron, đĩa, mạng; hộp xác nhận, ghi file, đẩy giao diện đưa vào qua `deps`).
 * Chỉ xoá một DANH SÁCH KHOÁ CỐ ĐỊNH (KEYS) trong store: Settings đọc khoá thiếu bằng giá trị mặc định, nên "về mặc định" = bỏ khoá.
 * KHÔNG BAO GIỜ đụng dữ liệu của người dùng: bộ bài, lưới clip, mẫu của tôi, thông tin lễ cưới, SMIX, danh sách Map LED (decks, clips, tplUser, tplEvent, kmix, ledMaps),
 * cũng không đụng kho «Của tôi» của LED FX (U11.11c: nằm ở userData/fxmine, không phải khoá trong store, nên Về mặc định không bao giờ chạm tới),
 * cũng không đụng hàng đợi, yêu thích, thể loại, file nhạc trong máy, mã ghép nối điện thoại, chế độ giao diện, dự án gần đây (xem KEPT, test giữ cho danh sách này đúng).
 * Âm lượng đang phát KHÔNG nằm trong danh sách (không ép nhạc đang hát đổi tiếng, R11): "âm lượng" ở đây là mức hạ nhạc khi MC nói, fade vào/ra, khoá Master.
 *   KEYS            -> [{ group, keys:[...] }] theo nhóm để hiện trong hộp xác nhận
 *   current(store)  -> { key: giá trị thô } của các khoá ĐANG được đặt (khoá chưa đặt = đang mặc định, bỏ qua)
 *   serializeBackup(store, { now }) -> chuỗi JSON { v:1, kind:'settings-backup', savedAt, values }
 *   reset(store)    -> số khoá đã bỏ
 *   describe(info)  -> { message, detail } cho hộp xác nhận
 *   createReset(deps) -> { run }   deps = { store, writeFile(p, text), backupFile, confirm(info) -> Promise<boolean>, onApplied(res) }
 *   run() -> { ok:true, changed, backup:true } | { ok:true, changed:0, nothing:true } | { ok:false, reason:'CANCEL'|'BUSY'|'BACKUP' }
 *        Có gì để đặt lại -> hỏi xác nhận -> GHI BẢN SAO LƯU TRƯỚC (không ghi được thì KHÔNG đặt lại) -> bỏ khoá -> onApplied.
 */
const FILE = 'settings.backup.json', VERSION = 1, KIND = 'settings-backup';

const GROUPS = [
  { group: 'Âm thanh', keys: ['duckLevel', 'sfxDuck', 'fadeInSec', 'fadeOutSec', 'masterLock', 'audioSink', 'previewSink', 'previewMonitor'] },
  { group: 'Chuyển cảnh', keys: ['quickPlayFx', 'quickPlaySec', 'ftbSec', 'tbarSlots', 'tbarActive', 'ledAutoK', 'stingers'] },
  { group: 'Màn LED', keys: ['ledCanvas', 'ledMapActive', 'ledTestCab'] },
  { group: 'Dự án', keys: ['projectPack'] }
];
const KEYS = GROUPS.reduce((a, g) => a.concat(g.keys), []);
/** Dữ liệu và thiết lập KHÔNG BAO GIỜ bị Về mặc định đụng tới (test kiểm: không khoá nào ở đây nằm trong KEYS). */
const KEPT = ['decks', 'clips', 'tplUser', 'tplEvent', 'kmix', 'ledMaps', 'outputs', 'queue', 'sung', 'favs', 'cats2', 'localFiles', 'localFolders', 'mediaLib', 'welcomeTemplates', 'standbyTpl', 'standbyKho', 'bgFile',
  'token', 'pins', 'remote', 'uiMode', 'longViewWarn', 'autoRun', 'rec', 'live', 'replayBufSec', 'replayRate', 'ledDrawerOpen', 'projectRecent', 'theme', 'dlDir', 'dlMode', 'searchMaxMin', 'searchStrict', 'backend', 'maxHeight', 'tvOutput', 'outputDisplay', 'tvFullscreen', 'statusBar', 'sectionsConf', 'uiUsage', 'uiLayout', 'uiTopbar', 'karLayout', 'onboarding', 'hotkeys', 'hotkeysGlobal', 'gpuPref'];

const clone = v => JSON.parse(JSON.stringify(v));
/** Các khoá trong KEYS đang được đặt tay (khác undefined) với giá trị thô hiện có. */
function current(store) {
  const out = {};
  for (const k of KEYS) { const v = store.get(k, undefined); if (v !== undefined) out[k] = clone(v); }
  return out;
}
function serializeBackup(store, opts) {
  const o = opts && typeof opts === 'object' ? opts : {};
  const now = o.now instanceof Date ? o.now : new Date();
  return JSON.stringify({ v: VERSION, kind: KIND, savedAt: now.toISOString(), values: current(store) });
}
/** Bỏ từng khoá trong KEYS (đọc lại sẽ ra mặc định). Trả số khoá đã bỏ. */
function reset(store) {
  let n = 0;
  for (const k of KEYS) {
    if (store.get(k, undefined) === undefined) continue;
    if (typeof store.remove === 'function') store.remove(k); else store.set(k, undefined);
    n++;
  }
  return n;
}
function describe(info) {
  const n = info && Number(info.count) > 0 ? Number(info.count) : 0;
  const lines = ['Đặt lại ' + n + ' cài đặt về mặc định: ' + GROUPS.map(g => g.group.toLowerCase()).join(', ') + '. Gồm mức hạ nhạc khi MC nói, fade, khoá Master, loa ra, kiểu và thời gian chuyển cảnh, ô T-Bar, Stinger, cỡ màn LED, Map LED đang dùng, tuỳ chọn gói file khi lưu dự án.'];
  lines.push('GIỮ NGUYÊN: bộ bài, lưới clip, mẫu của tôi, thông tin lễ cưới, SMIX, danh sách Map LED, hàng đợi, yêu thích, thể loại, chế độ giao diện, mã ghép nối điện thoại. Nhạc đang phát và âm lượng hiện tại không đổi.');
  lines.push('Cài đặt cũ được sao lưu vào file «' + FILE + '» cạnh settings.json trước khi đặt lại.');
  return { message: 'Đưa cài đặt về mặc định?', detail: lines.join('\n\n') };
}

function createReset(deps) {
  const d = deps || {};
  let busy = false;
  async function run() {
    if (busy) return { ok: false, reason: 'BUSY' };
    busy = true;
    try {
      const count = Object.keys(current(d.store)).length;
      if (count === 0) return { ok: true, changed: 0, nothing: true };   // đang toàn mặc định: không hỏi, không ghi gì
      if (d.confirm && !(await d.confirm({ count }))) return { ok: false, reason: 'CANCEL' };
      if (d.backupFile) {   // sao lưu TRƯỚC; không ghi được thì không đặt lại (không có đường lùi thì không xoá)
        try { await d.writeFile(d.backupFile, serializeBackup(d.store)); } catch (e) { return { ok: false, reason: 'BACKUP' }; }
      }
      const changed = reset(d.store);
      const res = { ok: true, changed, backup: !!d.backupFile };
      try { if (d.onApplied) d.onApplied(res); } catch (e) { /* giao diện tự cập nhật ở lần đẩy kế */ }
      return res;
    } finally { busy = false; }
  }
  return { run };
}

module.exports = { FILE, VERSION, KIND, GROUPS, KEYS, KEPT, current, serializeBackup, reset, describe, createReset };
