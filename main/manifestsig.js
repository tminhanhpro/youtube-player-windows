'use strict';
// U20.2 — kiểm chữ ký Ed25519 của latest.json / templates.json (thuần). Thiếu khoá/chữ ký/sai → false, không ném lỗi.
const crypto = require('crypto');
function verify(data, sigB64, publicPem) {
  try {
    if (typeof sigB64 !== 'string' || typeof publicPem !== 'string' || !publicPem.trim()) return false;
    const sig = Buffer.from(sigB64.trim(), 'base64');
    if (sig.length !== 64) return false;
    const key = crypto.createPublicKey(publicPem);
    return key.asymmetricKeyType === 'ed25519' && crypto.verify(null, Buffer.from(data), key, sig);
  } catch (e) { return false; }
}
module.exports = { verify };
