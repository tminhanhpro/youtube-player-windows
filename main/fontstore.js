'use strict';
// U12.2a — font nạp từ máy: chép vào <userData>/fonts, sinh user.css cho trang dựng mẫu.
const fs = require('fs'), path = require('path'), crypto = require('crypto');
const MAX_BYTES = 10 * 1024 * 1024, MAX_FONTS = 100;
const FILE_RE = /^U_[0-9a-f]{10}\.(ttf|otf|woff)$/;
function sniff(b) {
  const h = b.slice(0, 4).toString('latin1');
  if (h === 'wOFF') return 'woff';
  if (h === 'OTTO') return 'otf';
  if (h === '\x00\x01\x00\x00' || h === 'true') return 'ttf';
  return null;
}
function createFontStore(dir) {
  const index = path.join(dir, 'index.json');
  function list() {
    try {
      const a = JSON.parse(fs.readFileSync(index, 'utf8'));
      return a.filter(f => f && FILE_RE.test(f.file) && fs.existsSync(path.join(dir, f.file)));
    } catch (_) { return []; }
  }
  function save(a) {
    fs.writeFileSync(index, JSON.stringify(a));
    fs.writeFileSync(path.join(dir, 'user.css'), a.map(f => `@font-face{font-family:"${f.id}";src:url("${f.file}");font-display:block}`).join('\n'));
  }
  function add(src, nameOverride) {
    let buf;
    try {
      if (fs.statSync(src).size > MAX_BYTES) return { ok: false, error: 'Font lớn hơn 10 MB' };
      buf = fs.readFileSync(src);
    } catch (_) { return { ok: false, error: 'Không đọc được file' }; }
    const ext = sniff(buf);
    if (!ext) return { ok: false, error: 'Không phải font TTF/OTF/WOFF' };
    const id = 'U_' + crypto.createHash('sha256').update(buf).digest('hex').slice(0, 10);
    const all = list(), old = all.find(f => f.id === id);
    if (old) return { ok: true, font: old };
    if (all.length >= MAX_FONTS) return { ok: false, error: 'Đã đủ ' + MAX_FONTS + ' font' };
    const font = { id, file: id + '.' + ext, name: (typeof nameOverride === 'string' && nameOverride.replace(/[\u0000-\u001f]/g, '').trim() ? nameOverride.replace(/[\u0000-\u001f]/g, '').trim() : path.basename(String(src)).replace(/\.[^.]*$/, '')).slice(0, 60) };
    fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(path.join(dir, font.file), buf);
    save(all.concat(font));
    return { ok: true, font };
  }
  /** U12.2d: đường dẫn tuyệt đối của file font trong kho (để chép vào gói dự án). */
  const pathOf = f => path.join(dir, f.file);
  /** U12.2d: mở gói dự án -> CHỈ THÊM font vào kho (id = băm nội dung nên mẫu trỏ đúng id cũ); trùng thì bỏ qua, không xoá font đang có. */
  function importItems(items) {
    const added = [], skipped = []; let duplicates = 0;
    for (const raw of Array.isArray(items) ? items : []) {
      const src = raw && typeof raw.file === 'string' ? raw.file : '';
      if (!src || !path.isAbsolute(src)) { skipped.push({ name: '', reason: 'type' }); continue; }
      const before = list().length, r = add(src, raw.name);
      if (!r.ok) { skipped.push({ name: String(raw.name || ''), reason: r.error }); continue; }
      if (list().length > before) added.push(r.font); else duplicates++;
    }
    return { added, duplicates, skipped };
  }
  return { list, add, pathOf, importItems };
}
module.exports = { createFontStore, sniff, FILE_RE };
