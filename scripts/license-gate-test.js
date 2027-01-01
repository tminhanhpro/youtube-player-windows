'use strict';
const assert = require('assert'), fs = require('fs'), path = require('path'), G = require('../main/licensegate');
const root = path.join(__dirname, '..');
// Trạng thái
assert(!G.state({ pub: '', licensed: false }).locked);
assert.strictEqual(G.state({ pub: 'k', licensed: true }).tier, 'pro');
assert(G.state({ pub: 'k', trial: { started: false, left: 7 } }).locked);
const on = G.state({ pub: 'k', trial: { started: true, left: 3 } });
assert.deepStrictEqual(on, { locked: false, tier: 'trial', label: 'Dùng thử: còn 3 ngày' });
// Hết hạn / lùi giờ = Free
assert.strictEqual(G.state({ pub: 'k', reason: 'expired', trial: { started: true, left: 0 } }).tier, 'free');
assert.strictEqual(G.state({ pub: 'k', reason: 'clock_back', trial: { started: true, left: 3 } }).tier, 'free');
// Bảng giới hạn đúng plan mục 1
assert.deepStrictEqual({ ...G.LIMITS }, { queue: 7, cheerPerDay: 50, freeTemplates: 10, downloads: 10, customSfx: 5, scripts: 1, bannerColors: 3 });
assert.strictEqual(G.TRIAL_DAYS, 7);
for (const k of Object.keys(G.LIMITS)) {
  assert.strictEqual(G.limit({ locked: true }, k), G.LIMITS[k]);
  assert.strictEqual(G.limit({ locked: false }, k), Infinity);
}
assert.throws(() => G.limit({ locked: true }, 'nhầm'));
assert.throws(() => { 'use strict'; G.LIMITS.queue = 99; });
// Danh sách Pro
assert.deepStrictEqual(Object.keys(G.FEATURES), ['smix', 'ledfx', 'record', 'live', 'mapled', 'multiout', 'autorun', 'replay', 'tpledit', 'project']);
assert(G.isPro('recStart') && G.isPro('setMode', ['SMIX']) && !G.isPro('setMode', ['KARAOKE']) && !G.isPro('recStop') && !G.isPro('constructor'));
// Không có cờ tắt kiểm tra trong mã sẽ đóng gói (R3)
const BYPASS = /process\s*\.\s*(env|argv)|isPackaged|commandLine/;
for (const f of ['licensegate.js', 'licensekey.js', 'license.js', 'license-pub.js', 'license-blacklist.js', 'licensecodec.js']) assert(!BYPASS.test(fs.readFileSync(path.join(root, 'main', f), 'utf8')), f);
const main = fs.readFileSync(path.join(root, 'main', 'main.js'), 'utf8');
const licState = main.slice(main.indexOf('const licState ='), main.indexOf('const machine ='));
assert(licState.includes('reason: key.reason') && !BYPASS.test(licState));
assert(!require('../package.json').build.files.some(f => /^scripts/.test(f)), 'scripts không được đóng gói');
console.log('license-gate-test OK');
