'use strict';
// Công cụ của NGƯỜI BÁN. Khoá riêng và sổ cấp khoá nằm NGOÀI dự án, đừng gửi cho ai.
//   node scripts/make-key.js init
//   node scripts/make-key.js sign <Mã máy> <SĐT khách> [YYYY-MM-DD | vinhvien] [số máy]
//   node scripts/make-key.js doc <mã chuyển SLEDX-…>
// Đổi chỗ cất bằng biến môi trường: SLED_PRIVATE_KEY, SLED_LEDGER.
const crypto = require('crypto'), fs = require('fs'), os = require('os'), path = require('path');
const L = require('../main/licensekey'), C = require('../main/licensecodec');

const ROOT = path.resolve(__dirname, '..');
const HEAD = 'serial,ngay_cap,ma_may,sdt,ma_khach,han,so_may,key';
const DER = Buffer.from('302e020100300506032b657004220420', 'hex');   // PKCS8 Ed25519 = tiền tố cố định + seed 32 byte
const privateFromSeed = hex => {
  if (!/^[0-9a-f]{64}$/i.test(hex)) throw new Error('File khoá riêng không đúng (cần 64 ký tự hex).');
  return crypto.createPrivateKey({ key: Buffer.concat([DER, Buffer.from(hex, 'hex')]), format: 'der', type: 'pkcs8' });
};
const outside = f => { const r = path.relative(ROOT, path.resolve(f)); if (!r.startsWith('..') && !path.isAbsolute(r)) throw new Error('Không được để ' + f + ' bên trong thư mục dự án.'); return f; };
const paths = env => ({
  key: outside(env.SLED_PRIVATE_KEY || path.join(os.homedir(), 'sled-private-key.seed')),
  ledger: outside(env.SLED_LEDGER || path.join(os.homedir(), 'sled-so-cap-khoa.csv')),
  pub: env.SLED_PUB_FILE || path.join(ROOT, 'main', 'license-pub.js')
});

function init(p) {
  let old = '';
  try { old = fs.readFileSync(p.pub, 'utf8'); } catch (e) { if (e.code !== 'ENOENT') throw e; }
  if (/BEGIN PUBLIC KEY/.test(old)) throw new Error('main/license-pub.js đã có khoá công khai. Tạo khoá mới sẽ làm hỏng mọi Key đã bán, nên dừng lại.');
  const seed = crypto.randomBytes(32).toString('hex');
  fs.writeFileSync(p.key, seed + '\n', { flag: 'wx', mode: 0o600 });
  const pub = crypto.createPublicKey(privateFromSeed(seed)).export({ type: 'spki', format: 'pem' });
  fs.writeFileSync(p.pub, "'use strict';\n// Khoá CÔNG KHAI để kiểm Key. Sinh bằng: node scripts/make-key.js init\nmodule.exports = " + JSON.stringify(pub) + ';\n');
}

// Đọc sổ. Dòng nào không đọc được thì DỪNG (đoán sai sẽ cấp trùng serial). Chấp nhận «;» do Excel tiếng Việt lưu lại.
function ledger(file) {
  let text;
  try { text = fs.readFileSync(file, 'utf8'); } catch (e) { if (e.code === 'ENOENT') return []; throw e; }
  return text.replace(/^\uFEFF/, '').split(/\r?\n/).map((l, i) => ({ l, i })).filter(x => x.l.trim() && !/^"?serial"?[,;]/i.test(x.l)).map(({ l, i }) => {
    const c = l.split(/[,;]/).map(v => v.trim().replace(/^"|"$/g, ''));
    if (!/^\d+$/.test(c[0]) || +c[0] > 0xffffffff) throw new Error('Sổ cấp khoá hỏng ở dòng ' + (i + 1) + ': ' + file);
    return { serial: +c[0], date: c[1], machine: c[2], phone: c[3], customer: c[4], until: c[5], seats: c[6], key: c[7] };
  });
}

function sign(p, code, phone, until, seats, now = Date.now()) {
  const m = C.decode(code);
  if (!m || m.length !== 10) throw new Error('Mã máy chưa đúng (dạng XXXX-XXXX-XXXX-XXXX).');
  const machine = C.encode(m).match(/.{4}/g).join('-');
  const tel = String(phone || '').replace(/\D/g, '');
  if (!/^[\d\s.()+-]+$/.test(String(phone || '')) || tel.length < 8 || tel.length > 15) throw new Error('Số điện thoại khách chưa đúng (8–15 chữ số).');
  const d = new Date(now), today = d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  let exp = String(until || '').trim();
  if (exp === 'vinhvien' || exp === '-') exp = '';
  if (exp) {
    const t = Date.parse(exp);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(exp) || !Number.isFinite(t) || new Date(t).toISOString().slice(0, 10) !== exp) throw new Error('Hạn phải là ngày có thật dạng YYYY-MM-DD, hoặc vinhvien.');
    if (exp < today) throw new Error('Hạn đã qua.');
    if (exp > '2199-12-31') throw new Error('Hạn quá xa. Dùng vinhvien.');
  }
  const n = seats === undefined || seats === '' ? 1 : Number(seats);
  if (!Number.isInteger(n) || n < 1 || n > 255) throw new Error('Số máy phải từ 1 đến 255.');
  let priv;
  try { priv = privateFromSeed(fs.readFileSync(p.key, 'utf8').trim()); }
  catch (e) { if (e.code === 'ENOENT') throw new Error('Chưa có khoá riêng ở ' + p.key + '. Chạy init trước.'); throw e; }
  const serial = ledger(p.ledger).reduce((a, r) => Math.max(a, r.serial), 0) + 1;
  const customer = L.customerCode(tel);
  const key = L.makeKey(machine, priv, exp, { serial, customer, maxMachines: n, now });
  let cur = '';
  try { cur = fs.readFileSync(p.ledger, 'utf8'); } catch (e) { if (e.code !== 'ENOENT') throw e; }
  const lead = !cur ? HEAD + '\n' : cur.endsWith('\n') ? '' : '\n';
  fs.appendFileSync(p.ledger, lead + [serial, today, machine, tel, customer, exp || 'vinhvien', n, key].join(',') + '\n', { mode: 0o600 });   // ghi sổ xong mới đưa Key ra
  return { key, serial, machine, customer, until: exp, seats: n };
}

function readTransfer(text) {
  const t = String(text || '').replace(/\s+/g, '');
  if (!/^SLEDX-[A-Za-z0-9_-]+$/.test(t)) throw new Error('Mã chuyển phải bắt đầu bằng SLEDX-.');
  let o;
  try { o = JSON.parse(Buffer.from(t.slice(6), 'base64url').toString('utf8')); } catch (e) { o = null; }
  if (!o || typeof o.m !== 'string' || !Number.isInteger(o.s)) throw new Error('Không đọc được mã chuyển.');
  return { machine: o.m, serial: o.s, date: String(o.d || '') };
}

function main(argv, env) {
  const [cmd, ...a] = argv;
  if (cmd === 'init' && !a.length) {
    const p = paths(env); init(p);
    return 'Khoá riêng: ' + p.key + ' (sao lưu cẩn thận, mất là không cấp Key được nữa).\nĐã ghi main/license-pub.js, hãy commit rồi build.';
  }
  if (cmd === 'sign' && a.length >= 2 && a.length <= 4) {
    const p = paths(env), r = sign(p, a[0], a[1], a[2], a[3]);
    return r.key + '\nSerial ' + r.serial + ' · máy ' + r.machine + ' · ' + (r.until ? 'hạn ' + r.until : 'vĩnh viễn') + ' · số máy ' + r.seats + '\nĐã ghi sổ: ' + p.ledger;
  }
  if (cmd === 'doc' && a.length === 1) {
    // Mã chuyển do máy khách tự khai, không có chữ ký: phải đối chiếu với sổ.
    const t = readTransfer(a[0]), row = ledger(paths(env).ledger).find(r => r.serial === t.serial);
    return 'Máy cũ ' + t.machine + ' · serial ' + t.serial + ' · ngày huỷ ' + t.date + '\n' +
      (!row ? 'CẢNH BÁO: sổ không có serial này.' : row.machine !== t.machine ? 'CẢNH BÁO: sổ ghi serial này cho máy ' + row.machine + '.' : 'Khớp sổ: SĐT ' + row.phone + ', hạn ' + row.until + '.');
  }
  throw new Error('Dùng: init | sign <Mã máy> <SĐT khách> [YYYY-MM-DD|vinhvien] [số máy] | doc <mã chuyển>');
}

module.exports = { HEAD, privateFromSeed, init, ledger, sign, readTransfer, main };
if (require.main === module) {
  try { console.log(main(process.argv.slice(2), process.env)); }
  catch (e) { console.error(e.code === 'EEXIST' ? 'Đã có khoá riêng ở ' + e.path + ', không ghi đè.' : e.message); process.exitCode = 1; }
}
