'use strict';
// GĐ21R.3 — cài đặt Phát lại (main/replayconf.js + Settings.replayBufSec / replayRate): ép khoảng, tốc độ gần nhất, lưu thật xuống đĩa, nối main, điện thoại không có đường vào.
const assert = require('assert'), fs = require('fs'), os = require('os'), path = require('path');
const R = require('../main/replayconf'), BUF = require('../renderer/replaybuf');
const { Store, Settings } = require('../main/store'), SR = require('../main/settingsreset');
const read = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');

// 1) hằng số: khớp bộ đệm 21R.2
assert.equal(R.BUF_MIN, BUF.BUF_MIN); assert.equal(R.BUF_MAX, BUF.BUF_MAX); assert.equal(R.BUF_DEF, BUF.BUF_DEF);
assert.deepEqual(R.RATES, [0.25, 0.5, 0.75, 1]); assert.equal(R.RATE_DEF, 0.5); assert.equal(R.BUF_DEF, 30);

// 2) chuẩn hoá số giây: ép 10–60, làm tròn, chuỗi số nhận, không phải số về mặc định
for (const [v, e] of [[30, 30], [5, 10], [999, 60], [10, 10], [60, 60], [12.6, 13], ['25', 25], ['25,4', 25], [' 40 ', 40], [-3, 10], [null, 30], [undefined, 30], ['', 30], ['abc', 30], [{}, 30], [[], 30], [true, 30], [NaN, 30], [Infinity, 30]]) {
  assert.equal(R.normBufSec(v), e, 'normBufSec(' + JSON.stringify(v) + ')');
}
assert.equal(R.normBufSec('abc', 45), 45, 'giá trị dự phòng do người gọi đặt');
// 3) chuẩn hoá tốc độ: một trong 4 tốc độ gần nhất; hoà thì chậm hơn
for (const [v, e] of [[0.25, 0.25], [0.5, 0.5], [0.75, 0.75], [1, 1], [0.6, 0.5], [0.7, 0.75], [0.9, 1], [3, 1], [0, 0.25], [-1, 0.25], [0.375, 0.25], ['0,75', 0.75], ['0.5', 0.5], ['x', 0.5], [null, 0.5], ['', 0.5], [[], 0.5], [false, 0.5]]) {
  assert.equal(R.normRate(v), e, 'normRate(' + JSON.stringify(v) + ')');
}
assert.equal(R.normRate('x', 1), 1);

// 4) createReplayConfig: get/set, trường không phải số giữ nguyên, ghi đủ hai khoá
{
  let buf = null, rate = null; const writes = [];
  const rc = R.createReplayConfig({ getBufSec: () => buf, setBufSec: v => { buf = v; writes.push(['buf', v]); }, getRate: () => rate, setRate: v => { rate = v; writes.push(['rate', v]); } });
  assert.deepEqual(rc.get(), { bufSec: 30, rate: 0.5, limits: { bufMin: 10, bufMax: 60, rates: [0.25, 0.5, 0.75, 1] } }, 'chưa lưu gì thì ra mặc định');
  assert.equal(writes.length, 0, 'đọc không tự ghi');
  let g = rc.set({ bufSec: 45, rate: 0.25 }); assert.equal(g.bufSec, 45); assert.equal(g.rate, 0.25); assert.equal(buf, 45); assert.equal(rate, 0.25);
  g = rc.set({ bufSec: 'abc', rate: null }); assert.equal(g.bufSec, 45, 'không phải số thì giữ nguyên'); assert.equal(g.rate, 0.25);
  g = rc.set({ bufSec: 1000 }); assert.equal(g.bufSec, 60); assert.equal(g.rate, 0.25, 'thiếu trường thì giữ nguyên');
  g = rc.set({ rate: 0.8 }); assert.equal(g.rate, 0.75); assert.equal(g.bufSec, 60);
  for (const bad of [null, undefined, 5, 'x', [], [1, 2]]) { const before = rc.get(); assert.deepEqual(rc.set(bad), before, 'tham số lạ không đổi gì: ' + JSON.stringify(bad)); }
  const rc2 = R.createReplayConfig({ getBufSec: () => { throw new Error('hỏng'); }, getRate: () => 'rác' }); assert.deepEqual(rc2.get().bufSec, 30); assert.equal(rc2.get().rate, 0.5, 'đọc lỗi/rác thì về mặc định');
  assert.doesNotThrow(() => R.createReplayConfig().set({ bufSec: 20 }), 'thiếu env không ném lỗi');
}

// 5) Settings lưu thật xuống đĩa, đọc lại đúng, giá trị lạ trong file bị ép
{
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ytp-rpconf-')), s1 = new Settings(new Store(dir));
  assert.equal(s1.replayBufSec, 30); assert.equal(s1.replayRate, 0.5);
  assert.equal(s1.s.get('replayBufSec', undefined), undefined, 'đọc không tự ghi'); assert.equal(s1.s.get('replayRate', undefined), undefined);
  s1.replayBufSec = 20; s1.replayRate = 0.75; s1.s.flush();
  const s2 = new Settings(new Store(dir)); assert.equal(s2.replayBufSec, 20); assert.equal(s2.replayRate, 0.75, 'mở lại app vẫn còn');
  s2.replayBufSec = 9999; s2.replayRate = 'nhanh'; assert.equal(s2.replayBufSec, 60); assert.equal(s2.replayRate, 0.5);
  s2.s.set('replayBufSec', 'rác'); s2.s.set('replayRate', { a: 1 }); assert.equal(s2.replayBufSec, 30); assert.equal(s2.replayRate, 0.5, 'file hỏng đọc ra mặc định');
  s1.s.flush(); s2.s.flush(); fs.rmSync(dir, { recursive: true, force: true });
}

// 6) Về mặc định KHÔNG đụng; file Dự án không chứa; điện thoại không có đường vào
assert.ok(SR.KEPT.includes('replayBufSec') && SR.KEPT.includes('replayRate') && !SR.KEYS.includes('replayBufSec') && !SR.KEYS.includes('replayRate'), 'Về mặc định không đụng cài đặt Phát lại');
assert.ok(!/replay/i.test(read('main/project.js')) && !/replay/i.test(read('main/projectio.js')), 'file Dự án không chứa cài đặt Phát lại');
for (const f of ['main/server.js', 'web/app.js']) assert.ok(!/getReplay|setReplay|replayBufSec|replayRate/.test(read(f)), f + ': điện thoại không có đường vào');
const mainJs = read('main/main.js');
assert.ok(mainJs.includes("require('./replayconf')") && /getReplay: \(\) => replayConf\.get\(\)/.test(mainJs) && /setReplay: o => replayConf\.set\(o\)/.test(mainJs), 'main có getReplay / setReplay');
assert.ok(/replayConf = replayconfMod\.createReplayConfig\(/.test(mainJs) && /let captureCtl, recConf, replayConf,/.test(mainJs), 'replayConf được khai báo và tạo');
assert.ok(!/replayConf\.(pickDir|resetDir)/.test(mainJs), 'không có lệnh nào nhận đường dẫn từ ngoài');
console.log('21R.3 cài đặt Phát lại (ép 10–60, tốc độ gần nhất, lưu đĩa, Về mặc định không đụng, Dự án/điện thoại không chạm): đạt');
console.log('replayconf-test: ĐẠT');
