'use strict';
// GĐ15.4 — mô hình đồng hồ mức (thuần, không cần trình duyệt): thanh LIVE rơi mượt, PEAK giữ đúng 1,5 giây rồi rơi, không đo được thì về sàn.
const assert = require('assert');
const { createMeterModel, dbToFrac, fmtDb, FLOOR, HOLD_MS } = require('../renderer/meter.js');

assert.equal(HOLD_MS, 1500, 'PEAK giữ 1,5 giây'); assert.equal(FLOOR, -60);
assert.equal(dbToFrac(0), 1); assert.equal(dbToFrac(-60), 0); assert.equal(dbToFrac(-90), 0, 'dưới sàn kẹp về 0'); assert.equal(dbToFrac(5), 1, 'trên 0 dB kẹp về 1'); assert.equal(dbToFrac(-30), 0.5);
assert.equal(fmtDb(-90), '−∞'); assert.equal(fmtDb(-6.04), '−6.0'); assert.equal(fmtDb(0), '0.0'); assert.equal(fmtDb(-0.01), '0.0');

// im lặng: mọi thứ ở sàn
let m = createMeterModel(), v = m.view(0);
assert.equal(v.live, -90); assert.equal(v.hold, -90); assert.equal(v.ok, false); assert.equal(v.clip, false);
m.push({ ok: false, peak: -3, rms: -3 }, 10); v = m.view(10);
assert.equal(v.live, -90, 'ok=false: bỏ qua số liệu, không hiện mức giả'); assert.equal(v.hold, -90);

// một đỉnh -6 dB: LIVE nhảy lên ngay, PEAK = -6
m = createMeterModel(); m.push({ ok: true, peak: -6, rms: -9 }, 0); v = m.view(0);
assert.equal(v.live, -6); assert.equal(v.hold, -6); assert.equal(v.rms, -9); assert.equal(v.ok, true);
// LIVE rơi 24 dB/giây
v = m.view(500); assert.ok(Math.abs(v.live - (-18)) < 0.01, 'sau 0,5 s LIVE rơi 12 dB: ' + v.live);
// PEAK đứng yên trong 1,5 giây
v = m.view(1400); assert.equal(v.hold, -6, 'còn trong 1,5 s: PEAK đứng yên');
v = m.view(1500); assert.equal(v.hold, -6, 'đúng 1,5 s vẫn giữ');
// hết hạn thì rơi xuống
v = m.view(1900); assert.ok(v.hold < -6, 'qua 1,5 s PEAK bắt đầu rơi: ' + v.hold);
v = m.view(6000); assert.ok(v.hold <= -60, 'rơi hẳn xuống thấp'); v = m.view(10000); assert.equal(v.hold, -90, 'rơi về sàn khi im lặng');

// đỉnh mới cao hơn thì reset đồng hồ giữ; đỉnh thấp hơn thì không kéo PEAK xuống trong lúc đang giữ
m = createMeterModel(); m.push({ ok: true, peak: -12, rms: -15 }, 0); m.push({ ok: true, peak: -20, rms: -22 }, 800);
assert.equal(m.view(800).hold, -12, 'đỉnh thấp hơn không kéo PEAK xuống');
m.push({ ok: true, peak: -3, rms: -6 }, 1200); assert.equal(m.view(1200).hold, -3);
assert.equal(m.view(2600).hold, -3, 'tính lại 1,5 s từ đỉnh mới (đến 2,7 s)'); assert.ok(m.view(2800).hold < -3);

// clip: PEAK ≥ -1 dB báo đỏ; hết giữ thì hết đỏ
m = createMeterModel(); m.push({ ok: true, peak: -0.4, rms: -3 }, 0); assert.equal(m.view(0).clip, true);
assert.equal(m.view(3000).clip, false, 'hết giữ thì tắt cảnh báo');

// không đo được giữa chừng (vd. chuyển sang khung YouTube nhúng): thanh về sàn dần, không kẹt số cũ
m = createMeterModel(); m.push({ ok: true, peak: -6, rms: -9 }, 0); m.push({ ok: false, peak: -90, rms: -90 }, 100);
assert.equal(m.view(100).ok, false); assert.ok(m.view(5000).live <= -90 + 1e-9, 'về sàn');

// giá trị bẩn bị kẹp, không NaN
m = createMeterModel(); m.push({ ok: true, peak: NaN, rms: undefined }, 0); v = m.view(0);
assert.ok(Number.isFinite(v.live) && Number.isFinite(v.hold) && Number.isFinite(v.rms)); m.push({ ok: true, peak: 12, rms: 7 }, 10); assert.equal(m.view(10).live, 0, 'kẹp trên 0 dB');

// reset
m.reset(); v = m.view(20); assert.equal(v.live, -90); assert.equal(v.hold, -90); assert.equal(v.ok, false);

// holdMs tuỳ chọn
m = createMeterModel({ holdMs: 500 }); m.push({ ok: true, peak: -6, rms: -9 }, 0); assert.equal(m.view(400).hold, -6); assert.ok(m.view(800).hold < -6);

console.log('meter-test OK');
