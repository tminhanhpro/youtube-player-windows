'use strict';
// GĐ13.13 — FTB dùng thời gian `ftbSec` của cài đặt: mixerFtb ở main (không nói thời gian -> ftbSec, nói rõ -> theo người gọi), setLedQuick/getLedQuick có ftb, Mixer.ftb phát đúng ms. Không đụng nhạc (R11).
const assert = require('assert'), fs = require('fs'), path = require('path'), os = require('os');
const { Mixer } = require('../main/mixer'); const { Store, Settings } = require('../main/store');
const main = fs.readFileSync(path.join(__dirname, '..', 'main', 'main.js'), 'utf8');
const line = n => (main.split('\n').find(l => l.trim().startsWith(n + ':')) || '');

// 1) nối main.js (đọc mã): mixerFtb tự lấy ftbSec khi không có ms; getLedQuick/setLedQuick có ftb; không đụng nhạc
const f = line('mixerFtb'); assert.ok(f.includes('settings.ftbSec') && f.includes('mixer.ftb(') && f.includes('ms == null'), 'mixerFtb dùng ftbSec khi không truyền thời gian');
assert.ok(line('getLedQuick').includes('ftb: settings.ftbSec')); assert.ok(line('setLedQuick').includes('settings.ftbSec = o.ftb'));
for (const n of ['mixerFtb', 'getLedQuick', 'setLedQuick']) assert.ok(!/ctl\.|controller|setScreen|player/.test(line(n)), n + ' không đụng nhạc/hàng đợi/màn hình');

// 2) mô phỏng đúng logic đó với Settings + Mixer thật
const st = new Settings(new Store(fs.mkdtempSync(path.join(os.tmpdir(), 'ytp-ftb-')))), out = [], m = new Mixer(c => out.push(c));
const ftb = (on, ms) => m.ftb(on, ms == null ? Math.round(st.ftbSec * 1000) : ms);
assert.deepEqual(ftb(true), { on: true, ms: 1000 }, 'mặc định 1 giây'); assert.deepEqual(out.pop(), { type: 'ftb', on: true, ms: 1000 });
for (const [sec, ms] of [[0.2, 200], [3, 3000], [10, 10000], [0.5, 500], [99, 10000], [0, 200], ['abc', 1000]]) { st.ftbSec = sec; ftb(false); assert.equal(out.pop().ms, ms, 'ftbSec ' + sec + ' -> ' + ms + ' ms'); }
st.ftbSec = 4; ftb(true, 1500); assert.equal(out.pop().ms, 1500, 'người gọi nói rõ 1,5 giây thì theo người gọi'); ftb(true, 0); assert.equal(out.pop().ms, 0, 'nói rõ 0 ms (tối ngay) thì giữ 0, không bị thay bằng ftbSec');
ftb(false); assert.equal(out.pop().ms, 4000);
// 3) FTB bật/tắt trạng thái, không đổi cảnh đang chiếu
m.ftb(true, 500); assert.equal(m.state().ftb, true); assert.equal(m.state().onAir, 'K'); m.ftb(false, 500); assert.equal(m.state().ftb, false);
// 4) setLedQuick ép ftb
{
  const set = o => { o = o && typeof o === 'object' ? o : {}; if (o.ftb !== undefined) st.ftbSec = o.ftb; return st.ftbSec; };
  assert.equal(set({ ftb: 7 }), 7); assert.equal(set({}), 7, 'không nói ftb thì giữ'); assert.equal(set({ ftb: 'x' }), 1); assert.equal(set({ ftb: 50 }), 10); assert.equal(set(null), 10);
}
console.log('13.13 FTB theo ftbSec (mixerFtb ở main: không nói thời gian -> ftbSec, nói rõ thì theo người gọi kể cả 0; ép 0,2–10; getLedQuick/setLedQuick có ftb; không đụng nhạc): đạt');
