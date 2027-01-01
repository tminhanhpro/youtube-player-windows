'use strict';
// K2 — Mã máy theo spec: SHA-256(SLED-MID1|installId|platform|arch|hostname), 10 byte đầu.
const crypto = require('crypto'), os = require('os'), fs = require('fs');
const C = require('./licensecodec');
function machineCode(installId, platform, arch, hostname) {
  const h = crypto.createHash('sha256').update(['SLED-MID1', installId, platform, arch, String(hostname || '').toLowerCase()].join('|')).digest();
  return C.encode(h.subarray(0, 10)).match(/.{4}/g).join('-');
}
function installId(file) {
  let s = {};
  try { s = JSON.parse(fs.readFileSync(file, 'utf8')) || {}; }
  catch (e) { if (e.code !== 'ENOENT' && !(e instanceof SyntaxError)) throw e; }   // đọc lỗi tạm thời: không ghi đè
  if (!/^[0-9a-f]{32}$/.test(s.installId || '')) {
    s.installId = crypto.randomBytes(16).toString('hex');
    fs.writeFileSync(file, JSON.stringify(s));
  }
  return s.installId;
}
const readMachine = file => machineCode(installId(file), process.platform, process.arch, os.hostname());
module.exports = { machineCode, installId, readMachine };
