'use strict';
// Chạy MỘT lần trên máy của bạn: node scripts/make-update-keys.js <thư mục NGOÀI dự án>
const fs = require('fs'), path = require('path'), crypto = require('crypto');
const dir = process.argv[2] && path.resolve(process.argv[2]), root = path.resolve(__dirname, '..');
if (!dir || dir === root || dir.startsWith(root + path.sep)) { console.error('Chỉ định một thư mục NGOÀI dự án.'); process.exit(1); }
fs.mkdirSync(dir, { recursive: true });
const k = crypto.generateKeyPairSync('ed25519', { publicKeyEncoding: { type: 'spki', format: 'pem' }, privateKeyEncoding: { type: 'pkcs8', format: 'pem' } });
fs.writeFileSync(path.join(dir, 'update-private.pem'), k.privateKey, { flag: 'wx', mode: 0o600 });   // wx: không ghi đè khoá cũ
fs.writeFileSync(path.join(dir, 'update-public.pem'), k.publicKey, { flag: 'wx' });
console.log('Đã tạo 2 file trong ' + dir);
