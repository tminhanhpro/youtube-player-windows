'use strict';
/**
 * U10.2a — Bộ điều khiển kho «Thư viện Video & Nhóm»: cầu nối giữa logic thuần `medialib.js` (U10.1) và nơi lưu (`store`, khoá `mediaLib`).
 * KHÔNG phụ thuộc Electron (kiểm thử bằng node). Hộp thoại chọn file/thư mục và việc phát sự kiện nằm ở main.js; ở đây chỉ nhận ĐƯỜNG DẪN đã chọn.
 *  - Kho thuộc về MÁY (như localFiles): không đi theo file Dự án, không bị «Về mặc định» đụng tới (khoá nằm trong KEPT của settingsreset.js).
 *  - Mọi hàm ghi trả { reason, … }: reason === null là thành công; giá trị lạ/rác không ném lỗi (R4).
 *  - «Xoá khỏi thư viện» chỉ bỏ dòng, KHÔNG xoá file thật.
 */
const fs = require('fs');
const path = require('path');
const M = require('./medialib');
const { bgKindOf } = require('./localfiles');

const KEY = 'mediaLib';
const MAX_PATHS = 200;                 // một lần thả/chọn tối đa 200 đường dẫn (thư mục được dò sâu hơn bên trong)
const MAX_CAMS = 8;                     // U10.5c: một lần thêm tối đa 8 camera
const MAX_SPECS = 5000;                // trần số file lấy được từ một lần thêm
const PAGE_DEFAULT = 400, PAGE_MAX = 2000;
const isStr = v => typeof v === 'string';
const isObj = o => !!o && typeof o === 'object' && !Array.isArray(o);
const statOf = p => { try { return fs.statSync(p); } catch (e) { return null; } };

class MediaLibCtl {
  /** opts: exists(file) · hasFx(id) · hasTpl(id) (tuỳ chọn, để đánh dấu mục mất) · newId(kind) (để test). */
  constructor(store, opts) { this.store = store; this.o = isObj(opts) ? opts : {}; }

  lib() { return M.normalize(this.store.get(KEY, null)); }
  _put(lib) { this.store.set(KEY, M.normalize(lib)); }
  _ids() { return typeof this.o.newId === 'function' ? { newId: this.o.newId } : undefined; }
  _ann() { const o = {}; for (const k of ['exists', 'hasFx', 'hasTpl']) if (typeof this.o[k] === 'function') o[k] = this.o[k]; return o; }

  /**
   * Dữ liệu cho hộp thư viện. q = ô tìm (không dấu cũng khớp) · type ('all' hoặc một loại) · groupId (bỏ trống = tất cả; null = chưa nhóm; id = nhóm đó)
   * sort ('name' | mặc định = thứ tự thêm) · limit/offset (phân trang, mặc định 400). Chỉ kiểm file mất cho các mục SẼ HIỆN (không stat cả 2000 file).
   */
  view(opts) {
    const o = isObj(opts) ? opts : {}, lib = this.lib();
    const q = isStr(o.q) ? o.q.slice(0, 200) : '';
    const type = isStr(o.type) && (o.type === 'all' || M.TYPES.includes(o.type)) ? o.type : 'all';
    const gid = o.groupId === null ? null : isStr(o.groupId) && lib.groups.some(g => g.id === o.groupId) ? o.groupId : undefined;
    const found = M.search(lib, { q, type, groupId: gid, sort: o.sort === 'name' ? 'name' : undefined });
    const limit = Math.min(PAGE_MAX, Math.max(1, Number.isInteger(o.limit) ? o.limit : PAGE_DEFAULT));
    const offset = Math.max(0, Number.isInteger(o.offset) ? o.offset : 0);
    const page = found.slice(offset, offset + limit);
    const items = M.annotate({ v: M.VERSION, items: page, groups: lib.groups }, this._ann());
    return {
      items, total: found.length, more: offset + limit < found.length, offset,
      groups: lib.groups.map(g => ({ ...g })), counts: M.counts(lib, { q }),
      size: lib.items.length, max: M.MAX_ITEMS, maxGroups: M.MAX_GROUPS
    };
  }

  /**
   * Thêm theo ĐƯỜNG DẪN: file video/ảnh thì thêm thẳng; thư mục thì dò (≤ 6 cấp). Đuôi lạ bị bỏ (đếm vào skipped).
   * groupId: đưa luôn vào nhóm đó (nhóm không có → để «chưa nhóm»). Trả { reason:null, added, dup, full, skipped, ids:[id mới] }.
   */
  addPaths(paths, groupId) {
    const list = (Array.isArray(paths) ? paths : []).filter(p => isStr(p) && path.isAbsolute(p)).slice(0, MAX_PATHS);
    const specs = []; let skipped = 0;
    for (const p of list) {
      if (specs.length >= MAX_SPECS) break;
      const st = statOf(p);
      if (!st) { skipped++; continue; }
      if (st.isDirectory()) { for (const f of M.scanDir(p)) { if (specs.length >= MAX_SPECS) break; specs.push({ type: bgKindOf(f), file: f }); } }
      else if (st.isFile() && bgKindOf(p)) specs.push({ type: bgKindOf(p), file: p });
      else skipped++;
    }
    const g = isStr(groupId) ? groupId : undefined;
    if (g) for (const s of specs) s.groupId = g;
    const r = M.addMany(this.lib(), specs, this._ids());
    if (r.added.length) this._put(r.lib);
    return { reason: null, added: r.added.length, dup: r.dup, full: r.full, skipped: skipped + r.invalid, ids: r.added.map(x => x.id) };
  }

  /** Thêm một mục không phải file (màu · hiệu ứng · mẫu · camera) — dùng ở U10.5/U10.6/U11.12. reason: INVALID · DUP · FULL. */
  addSpec(spec) {
    const r = M.add(this.lib(), spec, this._ids());
    if (!r.reason) this._put(r.lib);
    return { reason: r.reason, item: r.item ? { ...r.item } : null };
  }

  /**
   * U10.5c — thêm các camera (do cửa sổ thư viện liệt kê bằng enumerateDevices) vào kho. devices = [{deviceId, label?}], tối đa 8.
   * Cùng thiết bị thêm lần nữa = trùng (bỏ). Nhóm lạ thì bỏ khoá nhóm. Trả { reason:null, added, dup, full, skipped, ids }.
   */
  addCams(devices, groupId) {
    const list = (Array.isArray(devices) ? devices : []).slice(0, MAX_CAMS), g = isStr(groupId) ? groupId : undefined, specs = [];
    let skipped = Array.isArray(devices) ? Math.max(0, devices.length - list.length) : 0;
    for (const d of list) {
      if (!isObj(d) || !isStr(d.deviceId)) { skipped++; continue; }
      const s = { type: 'cam', deviceId: d.deviceId }; if (isStr(d.label) && d.label.trim()) s.name = d.label; if (g) s.groupId = g;
      specs.push(s);
    }
    const r = M.addMany(this.lib(), specs, this._ids());
    if (r.added.length) this._put(r.lib);
    return { reason: null, added: r.added.length, dup: r.dup, full: r.full, skipped: skipped + r.invalid, ids: r.added.map(x => x.id) };
  }

  remove(ids) {
    const list = (Array.isArray(ids) ? ids : [ids]).filter(isStr).slice(0, M.MAX_ITEMS);
    const r = M.remove(this.lib(), list);
    if (r.removed) this._put(r.lib);
    return { reason: null, removed: r.removed };
  }

  /** Sửa tên · nhóm · điểm cắt · phát kèm (xem medialib.update). reason: NOTFOUND · NOGROUP. */
  update(id, patch) {
    const r = M.update(this.lib(), isStr(id) ? id : '', isObj(patch) ? patch : {});
    if (!r.reason) this._put(r.lib);
    return { reason: r.reason, item: r.item ? { ...r.item } : null };
  }

  groupAdd(name) { const r = M.groupAdd(this.lib(), name, this._ids()); if (!r.reason) this._put(r.lib); return { reason: r.reason, group: r.group ? { ...r.group } : null }; }
  groupRename(id, name) { const r = M.groupRename(this.lib(), isStr(id) ? id : '', name); if (!r.reason) this._put(r.lib); return { reason: r.reason }; }
  groupRemove(id) { const r = M.groupRemove(this.lib(), isStr(id) ? id : ''); if (r.removed) this._put(r.lib); return { reason: r.removed ? null : 'NOTFOUND', moved: r.moved }; }
  setGroup(ids, groupId) {
    const list = (Array.isArray(ids) ? ids : [ids]).filter(isStr).slice(0, M.MAX_ITEMS);
    const r = M.setGroup(this.lib(), list, groupId === null ? null : isStr(groupId) ? groupId : '');
    if (!r.reason) this._put(r.lib);
    return { reason: r.reason, moved: r.moved };
  }

  /** Tìm lại file mất theo tên trong một thư mục (xem medialib.relink). Trả { reason:null, relinked:n, notFound:n, ambiguous:n, dup:n }. */
  relink(dir) {
    if (!isStr(dir) || !path.isAbsolute(dir)) return { reason: 'INVALID' };
    const r = M.relink(this.lib(), dir, this._ann());
    if (r.relinked.length) this._put(r.lib);
    return { reason: null, relinked: r.relinked.length, notFound: r.notFound.length, ambiguous: r.ambiguous.length, dup: r.dup.length };
  }

  /**
   * U10.2c-3a — đổi các mục (theo id) thành NGUỒN clip để đưa vào lưới: video -> local · hình -> image · nền động -> fx · mẫu -> tpl · camera -> cam (U10.5).
   * Mục mất file/mất hiệu ứng/mất mẫu -> missing; màu đơn sắc chưa đưa vào lưới được (U10.6) -> unsupported; id lạ -> unknown. Giữ thứ tự đưa vào, tối đa 12, không lặp id.
   */
  clipSrcs(ids) {
    const list = [...new Set((Array.isArray(ids) ? ids : [ids]).filter(isStr))].slice(0, 12), srcs = []; let missing = 0, unsupported = 0, unknown = 0;
    for (const id of list) {
      const it = this.find(id);
      if (!it) { unknown++; continue; }
      if (it.missing) { missing++; continue; }
      if (it.type === 'video') srcs.push({ type: 'local', file: it.file, name: it.name });
      else if (it.type === 'image') srcs.push({ type: 'image', file: it.file, name: it.name });
      else if (it.type === 'fx') srcs.push({ type: 'fx', fxId: it.fxId, name: it.name });
      else if (it.type === 'tpl') srcs.push({ type: 'tpl', tplId: it.tplId, name: it.name });
      else if (it.type === 'cam') srcs.push({ type: 'cam', deviceId: it.deviceId, label: it.name, name: it.name });
      else unsupported++;
    }
    return { srcs, missing, unsupported, unknown };
  }

  /** Tra một mục theo id (đã gắn cờ missing) — U10.2c dùng khi kéo mục vào ô. */
  find(id) { const it = this.lib().items.find(x => x.id === id); return it ? M.annotate({ v: M.VERSION, items: [it], groups: [] }, this._ann())[0] : null; }
}

module.exports = { MediaLibCtl, KEY, MAX_PATHS, MAX_SPECS, PAGE_DEFAULT, PAGE_MAX };
