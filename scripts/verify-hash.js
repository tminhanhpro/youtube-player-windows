'use strict';
// node scripts/verify-hash.js <file> <file-SHA256> [tên trong danh sách]
const fs = require('fs'), path = require('path'), crypto = require('crypto');
function expected(text, name) {
  const lines = String(text).split(/\r?\n/);
  const hit = lines.find(l => l.trim().split(/\s+\*?/)[1] === name);
  const all = String(text).match(/\b[a-f0-9]{64}\b/gi) || [];
  if (hit) return (/^[a-f0-9]{64}/i.exec(hit.trim()) || [''])[0].toLowerCase();
  return all.length === 1 ? all[0].toLowerCase() : '';
}
function verify(file, sums, name) {
  const want = expected(sums, name || path.basename(file));
  return !!want && crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex') === want;
}
module.exports = { expected, verify };
if (require.main === module) {
  const [file, sums, name] = process.argv.slice(2);
  if (!verify(file, fs.readFileSync(sums, 'utf8').replace(/\0/g, ''), name)) { console.error('SAI SHA-256: ' + file); process.exit(1); }
  console.log('SHA-256 khớp: ' + file);
}
