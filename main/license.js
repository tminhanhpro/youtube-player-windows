'use strict';
// U21.1 — Mã máy (thuần). Băm MachineGuid + tên CPU; không gửi đi đâu.
const crypto = require('crypto'), os = require('os');
function machineCode(guid, cpu) {
  const h = crypto.createHash('sha256').update('sled1|' + String(guid || '').trim().toLowerCase() + '|' + String(cpu || '').trim()).digest('hex').slice(0, 16).toUpperCase();
  return h.match(/.{4}/g).join('-');
}
const parseGuid = text => { const m = /MachineGuid\s+REG_SZ\s+([0-9a-fA-F-]{36})/.exec(String(text || '')); return m ? m[1] : ''; };
function readMachine(exec = require('child_process').execFileSync) {
  let guid = '';
  try { guid = parseGuid(exec('reg', ['query', 'HKLM\\SOFTWARE\\Microsoft\\Cryptography', '/v', 'MachineGuid', '/reg:64'], { encoding: 'utf8', windowsHide: true, timeout: 5000 })); } catch (e) { /* không phải Windows hoặc bị chặn */ }
  const c = os.cpus()[0];
  return machineCode(guid || os.hostname(), c ? c.model : '');
}
module.exports = { machineCode, parseGuid, readMachine };
