'use strict';
// U12.2b.d — kho ảnh cho lớp «Hình ảnh» của mẫu Template: chép PNG/JPG vào <userData>/tplimg (id = băm NỘI DUNG ĐÃ LƯU, như font 'U_…').
// Ảnh lớn hơn 1920 px được thu nhỏ trước khi lưu (hàm `shrink` do main cấp, dùng nativeImage; thiếu hàm thì lưu nguyên). Ảnh đã ≤ 1920 px KHÔNG
// được mã hoá lại, nên file trong gói dự án nạp lại ra đúng id cũ (mẫu trỏ đúng ảnh). Không phụ thuộc Electron nên kiểm thử được bằng node.
const fs = require('fs'), path = require('path'), crypto = require('crypto');
const MAX_SRC_BYTES = 25 * 1024 * 1024, MAX_BYTES = 8 * 1024 * 1024, MAX_IMAGES = 60, MAX_TOTAL = 160 * 1024 * 1024, MAX_SIDE = 1920;
const ID_RE = /^I_[0-9a-f]{10}$/, FILE_RE = /^I_[0-9a-f]{10}\.(png|jpg)$/;
function sniff(b) {
  if (b.length >= 8 && b.slice(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return 'png';
  if (b.length >= 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return 'jpg';
  return null;
}
const cleanName = s => String(s == null ? '' : s).replace(/[\u0000-\u001f]/g, '').trim().slice(0, 60);
function createImageStore(dir, opts) {
  const shrink = opts && typeof opts.shrink === 'function' ? opts.shrink : null;
  const index = path.join(dir, 'index.json');
  function list() {
    try {
      const a = JSON.parse(fs.readFileSync(index, 'utf8'));
      return a.filter(f => f && ID_RE.test(f.id) && FILE_RE.test(f.file) && fs.existsSync(path.join(dir, f.file)));
    } catch (_) { return []; }
  }
  const save = a => fs.writeFileSync(index, JSON.stringify(a));
  /** Thêm một ảnh từ đường dẫn. Trả { ok, image:{id,file,name,bytes} } | { ok:false, error }. Trùng nội dung (sau khi thu nhỏ) thì trả ảnh cũ. */
  function add(src, nameOverride) {
    let buf;
    try {
      if (fs.statSync(src).size > MAX_SRC_BYTES) return { ok: false, error: 'Ảnh lớn hơn 25 MB' };
      buf = fs.readFileSync(src);
    } catch (_) { return { ok: false, error: 'Không đọc được file' }; }
    let ext = sniff(buf);
    if (!ext) return { ok: false, error: 'Không phải ảnh PNG/JPG' };
    if (shrink) {
      try { const r = shrink(buf, ext); if (r && Buffer.isBuffer(r.buf) && (r.ext === 'png' || r.ext === 'jpg') && sniff(r.buf) === r.ext) { buf = r.buf; ext = r.ext; } else if (r === null) return { ok: false, error: 'Không đọc được ảnh (hỏng?)' }; } catch (_) { return { ok: false, error: 'Không thu nhỏ được ảnh' }; }
    }
    if (buf.length > MAX_BYTES) return { ok: false, error: 'Ảnh vẫn nặng hơn 8 MB sau khi thu nhỏ' };
    const id = 'I_' + crypto.createHash('sha256').update(buf).digest('hex').slice(0, 10);
    const all = list(), old = all.find(f => f.id === id);
    if (old) return { ok: true, image: old };
    if (all.length >= MAX_IMAGES) return { ok: false, error: 'Đã đủ ' + MAX_IMAGES + ' ảnh' };
    if (all.reduce((n, f) => n + (f.bytes || 0), 0) + buf.length > MAX_TOTAL) return { ok: false, error: 'Kho ảnh đã đầy dung lượng' };
    const image = { id, file: id + '.' + ext, name: cleanName(nameOverride) || cleanName(path.basename(String(src), path.extname(String(src)))) || 'Ảnh', bytes: buf.length };
    fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(path.join(dir, image.file), buf);
    save(all.concat(image));
    return { ok: true, image };
  }
  /** Đường dẫn tuyệt đối của file ảnh trong kho (để chép vào gói dự án / để máy chủ phục vụ). */
  const pathOf = f => path.join(dir, f.file);
  /** Tìm file theo id (an toàn: chỉ nhận đúng dạng I_xxxxxxxxxx) -> đường dẫn tuyệt đối | null. */
  function fileOf(id) { if (typeof id !== 'string' || !ID_RE.test(id)) return null; const f = list().find(x => x.id === id); return f ? pathOf(f) : null; }
  /** Mở gói dự án -> CHỈ THÊM ảnh vào kho (id = băm nội dung nên mẫu trỏ đúng id cũ); trùng thì bỏ qua, không xoá ảnh đang có. */
  function importItems(items) {
    const added = [], skipped = []; let duplicates = 0;
    for (const raw of Array.isArray(items) ? items : []) {
      const src = raw && typeof raw.file === 'string' ? raw.file : '';
      if (!src || !path.isAbsolute(src)) { skipped.push({ name: '', reason: 'type' }); continue; }
      const before = list().length, r = add(src, raw.name);
      if (!r.ok) { skipped.push({ name: String(raw.name || ''), reason: r.error }); continue; }
      if (list().length > before) added.push(r.image); else duplicates++;
    }
    return { added, duplicates, skipped };
  }
  return { list, add, pathOf, fileOf, importItems };
}
module.exports = { createImageStore, sniff, ID_RE, FILE_RE, MAX_SIDE, MAX_IMAGES, MAX_BYTES };
