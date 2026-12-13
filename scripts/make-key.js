'use strict';
// Công cụ của NGƯỜI BÁN. Khoá riêng nằm ngoài dự án, đừng gửi cho ai.
//   node scripts/make-key.js init
//   node scripts/make-key.js sign XXXX-XXXX-XXXX-XXXX [YYYY-MM-DD]
const crypto = require('crypto'), fs = require('fs'), os = require('os'), path = require('path');
const { makeKey } = require('../main/licensekey');
const file = process.env.SLED_PRIVATE_KEY || path.join(os.homedir(), 'sled-private-key.pem');
const [cmd, code, until] = process.argv.slice(2);
if (cmd === 'init') {
  const k = crypto.generateKeyPairSync('ed25519');
  fs.writeFileSync(file, k.privateKey.export({ type: 'pkcs8', format: 'pem' }), { flag: 'wx', mode: 0o600 });
  const pub = k.publicKey.export({ type: 'spki', format: 'pem' });
  fs.writeFileSync(path.join(__dirname, '..', 'main', 'license-pub.js'), "'use strict';\nmodule.exports = " + JSON.stringify(pub) + ';\n');
  console.log('Khoá riêng: ' + file + ' (sao lưu cẩn thận). Đã ghi main/license-pub.js, hãy commit rồi build.');
} else if (cmd === 'sign' && /^([0-9A-F]{4}-){3}[0-9A-F]{4}$/.test(code || '') && (!until || /^\d{4}-\d{2}-\d{2}$/.test(until))) {
  console.log(makeKey(code, fs.readFileSync(file, 'utf8'), until));
} else if (cmd === 'doc' && /^SLEDX-[A-Za-z0-9_-]+$/.test(code || '')) {
  // Mã chuyển do máy khách tự khai, không có chữ ký: đối chiếu với Mã máy bạn đã bán.
  console.log(Buffer.from(code.slice(6), 'base64url').toString('utf8'));
} else { console.log('Dùng: init | sign <Mã máy> [YYYY-MM-DD] | doc <mã chuyển>'); process.exitCode = 1; }
