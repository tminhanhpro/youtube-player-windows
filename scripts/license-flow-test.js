'use strict';
// K22 — Test tổng: Free → dùng thử → Pro → hết hạn → lùi giờ, chạy bằng khoá tạm sinh trong thư mục tạm.
const assert = require('assert'), fs = require('fs'), os = require('os'), path = require('path');
const K = require('./make-key'), L = require('../main/licensekey'), M = require('../main/license'), G = require('../main/licensegate');
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'sled-flow-'));
const p = { key: path.join(dir, 'k.seed'), ledger: path.join(dir, 'so.csv'), pub: path.join(dir, 'license-pub.js') };
try {
  K.init(p);
  const pub = require(p.pub), file = path.join(dir, 'license.json'), machine = M.readMachine(file);
  const DAY = 864e5, t0 = Date.UTC(2027, 0, 10, 5);
  const at = now => { const k = L.status(file, machine, pub, now); return G.state({ pub, licensed: k.ok, reason: k.reason, trial: L.trial(file, now) }); };
  const isFree = st => st.locked && st.tier === 'free' && Object.keys(G.LIMITS).every(n => G.limit(st, n) === G.LIMITS[n]);
  const isOpen = st => !st.locked && Object.keys(G.LIMITS).every(n => G.limit(st, n) === Infinity);

  assert(isFree(at(t0)), 'máy mới là Free');
  L.startTrial(file, t0);
  assert(isOpen(at(t0)) && at(t0).tier === 'trial', 'đang dùng thử thì mở hết');
  const t1 = t0 + G.TRIAL_DAYS * DAY;
  assert(isFree(at(t1)), 'hết dùng thử về Free');

  const sold = K.sign(p, machine, '0900000000', '2027-02-28', 1, t1);
  assert(L.activate(file, sold.key, machine, pub, t1).ok);
  assert(isOpen(at(t1)) && at(t1).tier === 'pro', 'kích hoạt thì thành Pro');
  assert(G.modeAllowed(at(t1), 'SMIX', 'FULL'));

  const last = Date.UTC(2027, 1, 28, 5);
  assert(isOpen(at(last)), 'đúng ngày hết hạn vẫn còn Pro');
  const after = last + DAY;
  assert.strictEqual(L.status(file, machine, pub, after).reason, 'expired');
  assert(isFree(at(after)), 'hết hạn về Free');
  assert(!G.modeAllowed(at(after), 'SMIX', 'FULL') && G.modeAllowed(at(after), 'SMIX', 'SMIX'), 'không cắt thứ đang chiếu');

  const renew = K.sign(p, machine, '0900000000', 'vinhvien', 1, after);
  assert(renew.serial > sold.serial);
  assert(L.activate(file, renew.key, machine, pub, after).ok);
  assert(isOpen(at(after)), 'gia hạn thì mở lại');
  assert.strictEqual(L.status(file, machine, pub, after - 3 * DAY).reason, 'clock_back');
  assert(isFree(at(after - 3 * DAY)), 'lùi giờ 3 ngày về Free');
  assert(isOpen(at(after)), 'chỉnh giờ đúng lại thì mở lại');
  const main = fs.readFileSync(path.join(__dirname, '..', 'main', 'main.js'), 'utf8');
  assert(main.includes("const LIC_CONTACT = 'tanvodlk@gmail.com';"), 'email liên hệ mua Key');
  console.log('license-flow-test: OK');
} finally { fs.rmSync(dir, { recursive: true, force: true }); }
