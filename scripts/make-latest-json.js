'use strict';
// U20.1 — tạo latest.json cho bản phát hành: { version, url, sha256, notes, size }.
// Dùng: node scripts/make-latest-json.js <file.exe> <version> <url https> [notes] [file ra]
const fs = require('fs'), crypto = require('crypto');
function make(exe, version, url, notes) {
  if (!/^\d+\.\d+\.\d+$/.test(String(version))) throw new Error('version phải dạng 1.N.0');
  if (!/^https:\/\/\S+$/.test(String(url))) throw new Error('url phải là https');
  const buf = fs.readFileSync(exe);
  if (!buf.length) throw new Error('file rỗng');
  return { version: String(version), url: String(url), sha256: crypto.createHash('sha256').update(buf).digest('hex'), notes: String(notes || '').slice(0, 2000), size: buf.length };
}
module.exports = { make };
if (require.main === module) {
  const [exe, version, url, notes, out] = process.argv.slice(2);
  try { fs.writeFileSync(out || 'latest.json', JSON.stringify(make(exe, version, url, notes), null, 2) + '\n'); console.log('OK ' + (out || 'latest.json')); }
  catch (e) { console.error('Lỗi: ' + e.message); process.exit(1); }
}
