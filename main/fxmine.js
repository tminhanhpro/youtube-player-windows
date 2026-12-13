'use strict';
// U11.11a — LED FX «Của tôi»: kho hiệu ứng nạp từ máy (userData/fxmine/ + index.json).
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const MAX = 100;
const MAX_BYTES = 500 * 1024 * 1024;
const TYPES = { '.png': 'image', '.gif': 'image', '.webp': 'image', '.mp4': 'video', '.webm': 'video' };
const BLENDS = ['', 'screen', 'lighten'];           // '' = giữ nguyên nền
const FILE_RE = /^m[0-9a-f]{12}\.(png|gif|webp|mp4|webm)$/;

const cleanName = (s) => String(typeof s === 'string' ? s : '').replace(/[\u0000-\u001f]/g, '').trim().slice(0, 60);

// Giá trị lạ → bỏ hoặc ép an toàn (R4). Tên file chỉ là file trong fxmine, không nhận đường dẫn.
function normalize(raw) {
  const out = [], seen = new Set();
  for (const it of Array.isArray(raw && raw.items) ? raw.items : []) {
    if (out.length >= MAX) break;
    if (!it || typeof it.file !== 'string' || !FILE_RE.test(it.file) || seen.has(it.file)) continue;
    seen.add(it.file);
    const type = TYPES[path.extname(it.file)];
    out.push({
      id: it.file.split('.')[0], file: it.file, type,
      name: cleanName(it.name) || 'Hiệu ứng',
      blend: type === 'video' && BLENDS.includes(it.blend) ? it.blend : ''
    });
  }
  return { items: out };
}

function create(dir) {
  const index = path.join(dir, 'index.json');

  function read() {
    let text;
    try { text = fs.readFileSync(index, 'utf8'); } catch (e) {
      if (e.code === 'ENOENT') return normalize(null);
      throw e;
    }
    try { return normalize(JSON.parse(text)); } catch (_) {
      fs.copyFileSync(index, path.join(dir, 'index.bad.json'));   // giữ bản hỏng để cứu
      return normalize(null);
    }
  }

  function write(data) {
    fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(index + '.tmp', JSON.stringify(data, null, 2));
    fs.renameSync(index + '.tmp', index);
  }

  const list = () => read().items.map((it) => Object.assign({}, it, {
    path: path.join(dir, it.file),
    missing: !fs.existsSync(path.join(dir, it.file))
  }));

  function add(paths) {
    const data = read(), added = [], skipped = [];
    for (const src of Array.isArray(paths) ? paths : []) {
      const ext = typeof src === 'string' ? path.extname(src).toLowerCase() : '';
      const skip = (reason) => skipped.push({ name: path.basename(String(src)), reason });
      if (!TYPES[ext]) { skip('type'); continue; }
      if (data.items.length >= MAX) { skip('full'); continue; }
      try {
        const st = fs.statSync(src);
        if (!st.isFile()) { skip('read'); continue; }
        if (st.size > MAX_BYTES) { skip('big'); continue; }
        const id = 'm' + crypto.randomBytes(6).toString('hex');
        fs.mkdirSync(dir, { recursive: true });
        fs.copyFileSync(src, path.join(dir, id + ext));
        const item = { id, file: id + ext, type: TYPES[ext], blend: '',
          name: cleanName(path.basename(src, path.extname(src))) || 'Hiệu ứng' };
        data.items.push(item);
        added.push(item);
      } catch (_) { skip('read'); }
    }
    if (added.length) write(data);
    return { added, skipped };
  }

  function update(id, patch) {
    const data = read(), it = data.items.find((x) => x.id === id);
    if (!it) return false;
    const p = patch || {};
    if (cleanName(p.name)) it.name = cleanName(p.name);
    if (it.type === 'video' && BLENDS.includes(p.blend)) it.blend = p.blend;
    write(data);
    return true;
  }

  // Xoá khỏi kho: chỉ xoá bản chép trong fxmine, không đụng file gốc của người dùng.
  function remove(id) {
    const data = read(), i = data.items.findIndex((x) => x.id === id);
    if (i < 0) return false;
    const [it] = data.items.splice(i, 1);
    write(data);
    try { fs.unlinkSync(path.join(dir, it.file)); } catch (_) { /* đã mất sẵn */ }
    return true;
  }

  // U11.11c: nạp từ gói dự án. items = [{ file (đường dẫn tuyệt đối), name, blend }]. Trùng (cùng loại + cùng dung lượng + cùng tên) với mục đã có thì bỏ qua,
  // nên mở lại cùng một dự án không nhân đôi kho. Không bao giờ xoá/ghi đè mục đang có. Trả { added[], duplicates, skipped[{name, reason}] }.
  function importItems(items) {
    const data = read(), added = [], skipped = [];
    let duplicates = 0;
    const have = data.items.map((it) => {
      let size = -1; try { size = fs.statSync(path.join(dir, it.file)).size; } catch (_) { /* mất file thì không so được */ }
      return { type: it.type, name: it.name, size };
    });
    for (const raw of Array.isArray(items) ? items : []) {
      const src = raw && typeof raw.file === 'string' ? raw.file : '';
      const ext = path.extname(src).toLowerCase();
      const name = cleanName(raw && raw.name) || cleanName(path.basename(src, path.extname(src))) || 'Hiệu ứng';
      const skip = (reason) => skipped.push({ name, reason });
      if (!TYPES[ext] || !path.isAbsolute(src)) { skip('type'); continue; }
      if (data.items.length >= MAX) { skip('full'); continue; }
      try {
        const st = fs.statSync(src);
        if (!st.isFile()) { skip('read'); continue; }
        if (st.size > MAX_BYTES) { skip('big'); continue; }
        if (have.some((h) => h.type === TYPES[ext] && h.size === st.size && h.name === name)) { duplicates++; continue; }
        const id = 'm' + crypto.randomBytes(6).toString('hex');
        fs.mkdirSync(dir, { recursive: true });
        fs.copyFileSync(src, path.join(dir, id + ext));
        const type = TYPES[ext];
        const item = { id, file: id + ext, type, name, blend: type === 'video' && BLENDS.includes(raw.blend) ? raw.blend : '' };
        data.items.push(item); added.push(item);
        have.push({ type, name, size: st.size });
      } catch (_) { skip('read'); }
    }
    if (added.length) write(data);
    return { added, duplicates, skipped };
  }

  return { list, add, update, remove, importItems };
}

module.exports = { MAX, MAX_BYTES, TYPES, BLENDS, normalize, create };
