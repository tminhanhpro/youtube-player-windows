'use strict';
// node scripts/make-templates-json.js <thư mục> <địa chỉ https nơi đăng thư mục đó>
// Ghi <thư mục>/templates.json cho Thư viện Mẫu (ký tiếp bằng sign-manifest.js).
// Thư mục con = danh mục. Ảnh xem trước = <tên file>.thumb.jpg|png|webp đặt cạnh file; chưa có thì tạo bằng ffmpeg (nếu máy có).
// Chạy lại: giữ nguyên «name», «category» bạn đã sửa tay trong templates.json (khớp theo id).
const fs = require('fs'), path = require('path'), crypto = require('crypto'), { execFileSync } = require('child_process');
const S = require('../main/tplstore');
const EXT = ['mp4', 'webm', 'jpg', 'png'], THUMB = /\.thumb\.(jpg|png|webp)$/i;
const slug = s => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[đĐ]/g, 'd').toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 64).replace(/^-+|-+$/g, '');
function sha(file) {
  const h = crypto.createHash('sha256'), b = Buffer.alloc(1 << 20), fd = fs.openSync(file, 'r');
  try { for (let n; (n = fs.readSync(fd, b, 0, b.length, null)) > 0;) h.update(b.subarray(0, n)); } finally { fs.closeSync(fd); }
  return h.digest('hex');
}
function run(cmd, args) { try { return execFileSync(cmd, args, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }); } catch (e) { return null; } }
function probe(file, video) {
  const out = run('ffprobe', ['-v', 'error', '-select_streams', 'v:0', '-show_entries', 'stream=width,height:format=duration', '-of', 'json', file]);
  if (!out) return {};
  const j = JSON.parse(out), v = (j.streams || [])[0] || {}, sec = Number((j.format || {}).duration);
  return { ...(video && sec > 0 ? { seconds: Math.round(sec * 10) / 10 } : {}), ...(v.width ? { width: v.width, height: v.height } : {}) };
}
function thumbOf(file, video) {
  const stem = file.slice(0, -path.extname(file).length);
  const old = ['jpg', 'png', 'webp'].map(e => stem + '.thumb.' + e).find(f => fs.existsSync(f));
  if (old) return old;
  const out = stem + '.thumb.jpg';
  // video: lấy khung ở giây 1; clip ngắn hơn thì lấy khung đầu
  for (const at of video ? ['1', '0'] : ['0']) {
    run('ffmpeg', ['-v', 'error', '-y', '-ss', at, '-i', file, '-frames:v', '1', '-vf', 'scale=320:180:force_original_aspect_ratio=decrease', '-q:v', '5', out]);
    if (fs.existsSync(out) && fs.statSync(out).size) return out;
  }
  return '';
}
function build(dir, base) {
  if (!/^https:\/\//i.test(base || '')) throw new Error('địa chỉ phải bắt đầu bằng https://');
  const root = base.replace(/\/*$/, '/'), url = rel => root + rel.split(path.sep).map(encodeURIComponent).join('/');
  const json = path.join(dir, 'templates.json');
  let old = [];
  if (fs.existsSync(json)) old = JSON.parse(fs.readFileSync(json, 'utf8')).items || [];   // file hỏng thì dừng, không ghi đè
  const files = [];
  for (const d of fs.readdirSync(dir, { withFileTypes: true })) {
    if (d.isDirectory()) for (const f of fs.readdirSync(path.join(dir, d.name))) files.push([path.join(d.name, f), d.name]);
    else files.push([d.name, 'Khác']);
  }
  const items = [], warn = [], seen = new Map();
  for (const [rel, category] of files.sort((a, b) => a[0].localeCompare(b[0]))) {
    const ext = path.extname(rel).slice(1).toLowerCase(), file = path.join(dir, rel);
    if (!EXT.includes(ext) || THUMB.test(rel) || !fs.statSync(file).isFile() || !fs.statSync(file).size) continue;
    const name = path.basename(rel, path.extname(rel)), id = slug(name);
    if (!id) { warn.push('Bỏ qua (tên không có chữ/số): ' + rel); continue; }
    if (seen.has(id)) throw new Error('trùng tên: ' + seen.get(id) + ' và ' + rel);
    seen.set(id, rel);
    const was = old.find(x => x.id === id) || {}, video = ext === 'mp4' || ext === 'webm';
    const it = { id, name: was.name || name, category: was.category || category, ext, url: url(rel), sha256: sha(file), size: fs.statSync(file).size, ...probe(file, video) };
    const t = thumbOf(file, video);
    if (t && fs.statSync(t).size <= S.THUMB_MAX) Object.assign(it, { thumb: url(path.relative(dir, t)), thumbSha256: sha(t), thumbSize: fs.statSync(t).size });
    else warn.push('Không có ảnh xem trước: ' + rel + (t ? ' (ảnh lớn hơn 300 KB)' : ' (máy chưa có ffmpeg hoặc file lỗi)'));
    if (!S.item(it)) { warn.push('Bỏ qua (địa chỉ quá dài hoặc không hợp lệ): ' + rel); continue; }
    items.push(it);
  }
  const text = JSON.stringify({ items }, null, 1) + '\n';
  if (items.length > 500 || Buffer.byteLength(text) > 512 * 1024) throw new Error('quá 500 mẫu hoặc templates.json quá 512 KB, hãy chia bớt');
  fs.writeFileSync(json, text);
  return { items, warn };
}
module.exports = { build, slug };
if (require.main === module) {
  try {
    const [dir, base] = process.argv.slice(2);
    if (!dir || !base) throw new Error('cách dùng: node scripts/make-templates-json.js <thư mục> <địa chỉ https>');
    const r = build(dir, base);
    r.warn.forEach(w => console.log(w));
    console.log('OK templates.json: ' + r.items.length + ' mẫu. Ký tiếp: node scripts/sign-manifest.js ' + path.join(dir, 'templates.json'));
  } catch (e) { console.error('Lỗi: ' + e.message); process.exit(1); }
}
