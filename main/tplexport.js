'use strict';
/**
 * GĐ16.9b — Xuất ảnh PNG của một cảnh Template (1920×1080). Phần thuần (không cần Electron) để test được bằng node:
 *   fileName(tên mẫu, cảnh, số cảnh)  tên file gợi ý hợp lệ trên Windows
 *   RenderData                        kho một-lần: main cất mẫu đã điền, cửa sổ ẩn tpl-render.html lấy ra bằng token rồi token bị huỷ
 *   createExporter(deps)              trình tự: điền chữ -> hỏi nơi lưu (huỷ thì thôi, chưa vẽ gì) -> vẽ -> kiểm PNG -> ghi file
 * Phần Electron (BrowserWindow ẩn + capturePage + showSaveDialog) nằm ở main.js và được đưa vào qua `deps`.
 */
const crypto = require('crypto');

const OUT_W = 1920, OUT_H = 1080, NAME_MAX = 50;
const BAD_CHARS = /[\\/:*?"<>|\u0000-\u001f\u007f]/g;
const RESERVED = /^(con|prn|aux|nul|com[1-9]|lpt[1-9])$/i;
const PNG_SIG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

/** Tên file gợi ý (có .png): bỏ ký tự Windows cấm, gọn khoảng trắng, ≤ 50 ký tự, không tên dành riêng (CON, NUL…); mẫu nhiều cảnh thì thêm " - cảnh N". */
function fileName(name, scene, count) {
  let s = String(name == null ? '' : name).replace(BAD_CHARS, ' ').replace(/\s+/g, ' ').trim().slice(0, NAME_MAX).replace(/[. ]+$/, '').trim();
  if (!s) s = 'template';
  if (RESERVED.test(s)) s = '_' + s;
  if (count > 1 && Number.isInteger(scene) && scene >= 0) s += ' - cảnh ' + (scene + 1);
  return s + '.png';
}
const withPng = p => (/\.png$/i.test(p) ? p : p + '.png');
const isPng = b => Buffer.isBuffer(b) && b.length > 100 && b.subarray(0, 8).equals(PNG_SIG);
/** Kích thước từ khối IHDR của PNG: { w, h } hoặc null. */
const pngSize = b => (isPng(b) && b.length >= 24 ? { w: b.readUInt32BE(16), h: b.readUInt32BE(20) } : null);

class RenderData {
  constructor(ttlMs, now) { this.ttl = ttlMs > 0 ? ttlMs : 60000; this.now = now || Date.now; this.m = new Map(); }
  _purge() { const t = this.now(); for (const [k, v] of this.m) if (t - v.at > this.ttl) this.m.delete(k); }
  put(template) { this._purge(); const k = crypto.randomBytes(8).toString('hex'); this.m.set(k, { at: this.now(), t: template }); return k; }
  /** Lấy ra MỘT lần: lần sau, token sai hoặc quá hạn đều trả null. */
  take(k) { this._purge(); const v = this.m.get(String(k)); if (!v) return null; this.m.delete(String(k)); return v.t; }
  drop(k) { this.m.delete(String(k)); }
  get size() { this._purge(); return this.m.size; }
}

/**
 * deps: resolve(draft) -> mẫu đã điền | null · ask(tênGợiÝ) -> đường dẫn | null (huỷ) · render(mẫu, chỉSốCảnh) -> Buffer PNG · write(đườngDẫn, buffer) -> Promise
 * run(draft, scene) -> { ok:true, path, w, h, bytes } | { ok:false, reason, message? }, reason: BUSY | INVALID | DIALOG | CANCEL | RENDER | WRITE.
 */
function createExporter(deps) {
  let busy = false;
  return {
    isBusy: () => busy,
    async run(draft, scene) {
      if (busy) return { ok: false, reason: 'BUSY' };
      busy = true;
      try {
        let t = null; try { t = deps.resolve(draft); } catch (e) { t = null; }
        if (!t || !Array.isArray(t.scenes) || !t.scenes.length) return { ok: false, reason: 'INVALID' };
        const idx = Number.isInteger(scene) ? Math.max(0, Math.min(scene, t.scenes.length - 1)) : 0;
        let p = null;
        try { p = await deps.ask(fileName(t.name, idx, t.scenes.length)); } catch (e) { return { ok: false, reason: 'DIALOG', message: String(e && e.message || e) }; }
        if (!p) return { ok: false, reason: 'CANCEL' };
        p = withPng(String(p));
        let buf = null;
        try { buf = await deps.render(t, idx); } catch (e) { return { ok: false, reason: 'RENDER', message: String(e && e.message || e) }; }
        if (!isPng(buf)) return { ok: false, reason: 'RENDER', message: 'Ảnh vẽ ra không hợp lệ' };
        try { await deps.write(p, buf); } catch (e) { return { ok: false, reason: 'WRITE', message: String(e && e.message || e), path: p }; }
        const sz = pngSize(buf) || { w: OUT_W, h: OUT_H };
        return { ok: true, path: p, w: sz.w, h: sz.h, bytes: buf.length };
      } finally { busy = false; }
    }
  };
}

module.exports = { fileName, withPng, isPng, pngSize, RenderData, createExporter, OUT_W, OUT_H, NAME_MAX };
