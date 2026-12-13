'use strict';
// node scripts/sign-manifest.js <file.json>  — khoá riêng lấy từ biến môi trường UPDATE_PRIVATE_KEY; ghi <file.json>.sig
const fs = require('fs'), crypto = require('crypto');
function sign(data, privatePem) {
  const key = crypto.createPrivateKey(privatePem);
  if (key.asymmetricKeyType !== 'ed25519') throw new Error('khoá không phải Ed25519');
  return crypto.sign(null, Buffer.from(data), key).toString('base64');
}
module.exports = { sign };
if (require.main === module) {
  const f = process.argv[2], k = process.env.UPDATE_PRIVATE_KEY;
  try {
    if (!f || !k) throw new Error('cần tên file và biến UPDATE_PRIVATE_KEY');
    fs.writeFileSync(f + '.sig', sign(fs.readFileSync(f), k) + '\n');
    console.log('OK ' + f + '.sig');
  } catch (e) { console.error('Lỗi ký: ' + e.message); process.exit(1); }   // không in nội dung khoá
}
