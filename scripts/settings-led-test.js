'use strict';
// GĐ13.11 — Settings cho chuyển cảnh Bàn LED: quickPlayFx / quickPlaySec / ftbSec (ép khoảng giá trị, mặc định, đọc không tự ghi, nhớ lại, file cũ vẫn chạy).
const assert = require('assert'), path = require('path'), fs = require('fs'), os = require('os');
const { Store, Settings, QUICK_FX, normQuickFx, normSec } = require('../main/store');
const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'ytp-sled-'));

// 1) mặc định + đọc không tự ghi vào settings.json
{
  const store = new Store(tmp()), st = new Settings(store);
  assert.equal(st.quickPlayFx, 'tbar'); assert.equal(st.quickPlaySec, 1); assert.equal(st.ftbSec, 1);
  for (const k of ['quickPlayFx', 'quickPlaySec', 'ftbSec']) assert.equal(store.get(k, null), null, 'đọc không tự ghi: ' + k);
}
// 2) quickPlayFx: đúng 7 giá trị hợp lệ, giá trị lạ -> 'tbar'
{
  assert.deepEqual(QUICK_FX, ['tbar', 'cut', 'fade', 'merge', 'wipe', 'cubezoom', 'stinger1', 'stinger2']);
  const st = new Settings(new Store(tmp()));
  for (const v of QUICK_FX) { st.quickPlayFx = v; assert.equal(st.quickPlayFx, v, 'nhận ' + v); }
  for (const bad of ['Fade', 'stinger3', '', null, undefined, 0, 1, true, {}, [], ['cut'], 'cut ', '__proto__', 'constructor']) { st.quickPlayFx = 'cut'; st.quickPlayFx = bad; assert.equal(st.quickPlayFx, 'tbar', 'lạ -> tbar: ' + JSON.stringify(bad)); }
  assert.equal(normQuickFx('wipe'), 'wipe');
}
// 3) quickPlaySec: 0,2–5, mặc định 1, tròn 0,1; null/rỗng/chữ/NaN/Infinity -> 1 (không biến thành 0,2)
{
  const st = new Settings(new Store(tmp()));
  const cases = [[0.2, 0.2], [5, 5], [1, 1], [2.5, 2.5], [0.1, 0.2], [0, 0.2], [-3, 0.2], [5.1, 5], [99, 5], [1.26, 1.3], [1.24, 1.2], ['2', 2], [' 3.5 ', 3.5], [1e9, 5], [-1e9, 0.2]];
  for (const [i, o] of cases) { st.quickPlaySec = i; assert.equal(st.quickPlaySec, o, 'quickPlaySec ' + JSON.stringify(i) + ' -> ' + o); }
  for (const bad of [null, undefined, '', '  ', 'abc', NaN, Infinity, -Infinity, [], [2], {}, true, false]) { st.quickPlaySec = 3; st.quickPlaySec = bad; assert.equal(st.quickPlaySec, 1, 'lạ -> 1: ' + JSON.stringify(bad)); }
}
// 4) ftbSec: 0,2–10, mặc định 1
{
  const st = new Settings(new Store(tmp()));
  const cases = [[0.2, 0.2], [10, 10], [1, 1], [7.3, 7.3], [0, 0.2], [-1, 0.2], [10.5, 10], [1000, 10], ['4', 4]];
  for (const [i, o] of cases) { st.ftbSec = i; assert.equal(st.ftbSec, o, 'ftbSec ' + JSON.stringify(i) + ' -> ' + o); }
  for (const bad of [null, undefined, '', 'x', NaN, Infinity, [], {}, true]) { st.ftbSec = 5; st.ftbSec = bad; assert.equal(st.ftbSec, 1, 'lạ -> 1: ' + JSON.stringify(bad)); }
  assert.equal(normSec(3, 1, 0.2, 5), 3);
}
// 5) settings.json sửa tay thành giá trị lạ vẫn đọc ra giá trị hợp lệ (bộ đọc cũng ép, không chỉ bộ ghi)
{
  const store = new Store(tmp()), st = new Settings(store);
  store.set('quickPlayFx', 'hack'); store.set('quickPlaySec', 'abc'); store.set('ftbSec', 9999);
  assert.equal(st.quickPlayFx, 'tbar'); assert.equal(st.quickPlaySec, 1); assert.equal(st.ftbSec, 10);
  store.set('quickPlaySec', null); assert.equal(st.quickPlaySec, 1, 'null không thành 0,2'); store.set('quickPlaySec', -5); assert.equal(st.quickPlaySec, 0.2);
}
// 6) nhớ sau khi mở lại app; file cũ (chưa có key) vẫn chạy và không đổi các key khác
{
  const dir = tmp(); let store = new Store(dir), st = new Settings(store);
  st.quickPlayFx = 'wipe'; st.quickPlaySec = 2.5; st.ftbSec = 3; store.flush();
  store = new Store(dir); st = new Settings(store);
  assert.equal(st.quickPlayFx, 'wipe'); assert.equal(st.quickPlaySec, 2.5); assert.equal(st.ftbSec, 3);
  const old = tmp(); fs.writeFileSync(path.join(old, 'settings.json'), JSON.stringify({ duckLevel: 33, ledAutoK: false, uiMode: 'FULL' })); const s2 = new Settings(new Store(old));
  assert.equal(s2.quickPlayFx, 'tbar'); assert.equal(s2.quickPlaySec, 1); assert.equal(s2.ftbSec, 1);
  assert.equal(s2.duckLevel, 33); assert.equal(s2.ledAutoK, false); assert.equal(s2.uiMode, 'FULL');
  // ghi 3 key mới không làm đổi key cũ
  s2.quickPlaySec = 4; assert.equal(s2.duckLevel, 33); assert.equal(s2.ledAutoK, false);
}
console.log('13.11 Settings chuyển cảnh LED (quickPlayFx 7 giá trị, quickPlaySec 0,2–5, ftbSec 0,2–10, mặc định, giá trị lạ/null/NaN ép đúng, đọc không ghi, nhớ lại, file cũ): đạt');
