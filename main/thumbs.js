'use strict';
/**
 * Ảnh thu nhỏ của clip (GĐ14.4): userData/thumbs/<clipId>.jpg, vẽ ở dashboard (video tua tới 0,5 giây → canvas 160×90 → JPEG) rồi gửi lên main lưu.
 * KHÔNG lưu base64 trong settings.json. Id clip là id duy nhất (đổi file = clip mới = id mới) nên không cần làm mới ảnh cũ.
 * Không phụ thuộc Electron nên kiểm thử được bằng node.
 */
const fs = require('fs');
const path = require('path');

const ID_OK = /^k[A-Za-z0-9_-]{4,14}$/;
const LIB_ID_OK = /^m[A-Za-z0-9_-]{4,14}$/;       // U10.2c-2: id mục của kho «Thư viện Video & Nhóm» (thư mục riêng userData/libthumbs, không lẫn ảnh clip)
const MAX_BYTES = 120 * 1024;                      // ảnh 160×90 JPEG chỉ cỡ vài KB; trên mức này là dữ liệu lạ
const DATA_RE = /^data:image\/jpeg;base64,([A-Za-z0-9+/=]+)$/;

class Thumbs {
  /** idRe: dạng id hợp lệ (mặc định id clip `k…`; kho thư viện truyền LIB_ID_OK). */
  constructor(dir, idRe) { this.dir = dir; this.idRe = idRe instanceof RegExp ? idRe : ID_OK; }
  file(id) { return typeof id === 'string' && this.idRe.test(id) ? path.join(this.dir, id + '.jpg') : null; }
  has(id) { const f = this.file(id); try { return !!f && fs.statSync(f).isFile(); } catch (e) { return false; } }

  /** Lưu từ data URL JPEG. Trả về true nếu đã ghi; id lạ, không phải JPEG thật, quá lớn -> false (không ghi gì). Ghi tmp + rename. */
  save(id, dataUrl) {
    const f = this.file(id); if (!f || typeof dataUrl !== 'string' || dataUrl.length > MAX_BYTES * 2) return false;
    const m = DATA_RE.exec(dataUrl); if (!m) return false;
    const buf = Buffer.from(m[1], 'base64');
    if (buf.length < 4 || buf.length > MAX_BYTES || buf[0] !== 0xFF || buf[1] !== 0xD8 || buf[2] !== 0xFF) return false;   // phải đúng đầu file JPEG
    try {
      fs.mkdirSync(this.dir, { recursive: true });
      const tmp = f + '.tmp'; fs.writeFileSync(tmp, buf); fs.renameSync(tmp, f);
      return true;
    } catch (e) { return false; }
  }

  /** Các id đang có ảnh. */
  ids() {
    try { return fs.readdirSync(this.dir).filter(n => n.endsWith('.jpg')).map(n => n.slice(0, -4)).filter(id => this.idRe.test(id)); } catch (e) { return []; }
  }

  /** Xoá ảnh của clip không còn trong lưới (keep = tập id còn dùng) và file tạm bỏ dở. Trả về số file đã xoá. */
  prune(keep) {
    const k = keep instanceof Set ? keep : new Set(keep || []);
    let n = 0;
    try {
      for (const name of fs.readdirSync(this.dir)) {
        const id = name.replace(/\.jpg(\.tmp)?$/, '');
        if (name.endsWith('.tmp') || !this.idRe.test(id) || !k.has(id)) { try { fs.unlinkSync(path.join(this.dir, name)); n++; } catch (e) { /* bỏ qua */ } }
      }
    } catch (e) { /* chưa có thư mục */ }
    return n;
  }
}

module.exports = { Thumbs, ID_OK, LIB_ID_OK, MAX_BYTES };
