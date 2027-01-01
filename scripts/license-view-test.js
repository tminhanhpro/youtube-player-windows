'use strict';
// K20 — chữ trên cửa sổ Bản quyền: 7 mã lỗi, hạn dùng, cảnh báo còn 7 ngày.
const assert = require('assert'), fs = require('fs'), os = require('os'), path = require('path'), crypto = require('crypto');
const { ERRORS, errorText, view } = require('../renderer/license.js'), L = require('../main/licensekey');
const codes = ['not_found', 'bad_signature', 'machine_mismatch', 'customer_mismatch', 'disabled', 'clock_back', 'expired'];
assert.strictEqual(new Set(codes.map(errorText)).size, 7); for (const c of codes) assert(ERRORS[c], c);
const t0 = { started: false, left: 7 };
assert(view({ license: { ok: true, until: '' }, trial: t0 }).title.includes('vĩnh viễn'));
const ok = view({ license: { ok: true, until: '2027-03-05', daysLeft: 60, warn: false } }); assert(ok.title.includes('05/03/2027') && ok.tone === 'ok' && !ok.detail);
assert(view({ license: { ok: true, until: '2027-01-07', daysLeft: 7, warn: true } }).detail.includes('Còn 7 ngày'));
assert(view({ license: { ok: true, until: '2026-12-31', daysLeft: 0, warn: true } }).detail.includes('ngày cuối'));
const ex = view({ license: { ok: false, reason: 'expired', until: '2026-12-01' }, trial: { started: true, left: 0 } });
assert(ex.title.includes('01/12/2026') && ex.title.includes('Bản Free') && !ex.active);
assert(view({ license: { ok: false, reason: 'clock_back' }, trial: { started: true, left: 5 } }).title.includes('Bản Free'), 'lùi giờ = Free dù còn dùng thử');
assert(view({ license: { ok: false, reason: 'NONE' }, trial: t0 }).detail === '', 'chưa nhập khoá thì không báo lỗi');
assert(view({ nopub: true, license: { ok: false, reason: 'NONE' } }).title.includes('chưa khoá'));
// đầu-cuối với lõi khoá thật
const { publicKey, privateKey } = crypto.generateKeyPairSync('ed25519'), code = require('../main/licensecodec').encode(Buffer.alloc(10, 7)).match(/.{4}/g).join('-');
const file = path.join(os.tmpdir(), 'k20-' + process.pid + '.json');
fs.writeFileSync(file, JSON.stringify({ installId: 'x' }));
assert.strictEqual(L.status(file, code, publicKey).reason, 'NONE');
fs.writeFileSync(file, JSON.stringify({ key: L.makeKey(code, privateKey, '2026-01-10', { now: Date.parse('2026-01-01T12:00:00') }) }));
const s = L.status(file, code, publicKey, Date.parse('2026-02-01T12:00:00'));
assert.deepStrictEqual([s.ok, s.reason, s.until], [false, 'expired', '2026-01-10']);
fs.unlinkSync(file);
console.log('license-view-test OK');
