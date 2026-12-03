'use strict';
// GĐ17.9 (node) — renderer/monitor.js: tỉ lệ khung Program/Preview theo canvas LED; kẹp tỉ lệ cực đoan; Tự động/lạ -> null (16:9 như cũ).
const assert = require('assert'), fs = require('fs'), path = require('path');
const M = require('../renderer/monitor'), O = require('../main/outputs');
const rd = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
const near = (a, b, m) => assert.ok(Math.abs(a - b) < 0.001, (m || '') + ' ' + a + ' ≠ ' + b);

// 1) không có cỡ cụ thể / giá trị lạ -> null (giữ 16:9)
for (const bad of [null, undefined, 0, -1, NaN, Infinity, '1.5', {}, [], true]) assert.equal(M.fit(bad), null, 'null: ' + JSON.stringify(bad));
// 2) 16:9 -> y hệt trước đây
{ const f = M.fit(16 / 9); near(f.slotAr, 16 / 9); assert.equal(f.vbW, 100); assert.equal(f.vbH, 100); near(f.prevAr, 16 / 9); }
// 3) dẹt (1280×384 = 10:3): ô Program ôm đúng tỉ lệ, khung đầy ô, Preview đúng tỉ lệ
{ const f = M.fit(1280 / 384); near(f.slotAr, 1280 / 384); assert.equal(f.vbW, 100); assert.equal(f.vbH, 100); near(f.prevAr, 1280 / 384); }
// 4) vuông / 4:3 / dọc: ô giữ 16:9, khung canh giữa hai bên đúng tỉ lệ (rộng% = a / (16/9))
for (const [w, h] of [[1000, 1000], [1024, 768], [1080, 1920]]) { const a = w / h, f = M.fit(a); near(f.slotAr, 16 / 9); near(f.vbW, a / (16 / 9) * 100, w + '×' + h); assert.equal(f.vbH, 100); near(f.prevAr, a); }
// 5) mọi trường hợp: tỉ lệ khung thật = slotAr × vbW / vbH phải bằng canvas (khi chưa chạm giới hạn kẹp)
for (const [w, h] of [[1920, 1080], [1280, 384], [2560, 1384], [3840, 2160], [1000, 1000], [1024, 768], [640, 480], [1080, 1920], [4096, 512]]) {
  const a = w / h, f = M.fit(a); near(f.slotAr * f.vbW / f.vbH, a, w + '×' + h + ' khung thật = canvas');
}
// 6) cực đoan: ô Program không dẹt hơn 8:1 (dẹt hơn thì chừa viền trên/dưới nhưng vẫn đúng tỉ lệ); Preview kẹp 1:8 – 16:1
{ const f = M.fit(40); assert.equal(f.slotAr, 8); assert.equal(f.vbW, 100); near(f.vbH, 20); near(f.slotAr * f.vbW / f.vbH, 40); assert.equal(f.prevAr, 16); }
{ const f = M.fit(0.01); near(f.slotAr, 16 / 9); assert.ok(f.vbW > 0); assert.equal(f.prevAr, 0.125); }
// 7) khớp với main: aspect của effective() (canvas trong cài đặt hoặc Map đang dùng) đi thẳng vào fit
{
  const e1 = O.effective({ mode: 'custom', w: 1280, h: 384 }, [], ''); near(M.fit(e1.aspect).slotAr, 10 / 3);
  const e2 = O.effective({ mode: 'auto' }, [], ''); assert.equal(e2.aspect, null); assert.equal(M.fit(e2.aspect), null, 'Tự động -> 16:9 như cũ');
  const e3 = O.effective({ mode: 'auto' }, [{ id: 'm', name: 'M', canvas: { w: 1080, h: 1920 }, zones: [] }], 'm'); near(M.fit(e3.aspect).prevAr, 1080 / 1920, 'Map đang dùng thắng');
}
// 8) nối giao diện: chỉ khi không ở KARAOKE (R1/R6), nạp script, đúng biến CSS, test nằm trong chuỗi
{
  const css = rd('renderer/dashboard.src.css'), html = rd('renderer/dashboard.html'), js = rd('renderer/dashboard.js'), pkg = JSON.parse(rd('package.json'));
  assert.ok(/body:not\(\.m-karaoke\) #slot\.ar\{aspect-ratio:var\(--slot-ar\)/.test(css) && /body:not\(\.m-karaoke\) #ledPrev\.ar\{/.test(css), 'CSS chỉ áp khi không ở KARAOKE');
  assert.ok(/#slot\.ar \.vbox:not\(\.full\)/.test(css), 'phóng to toàn màn (.full) không bị đụng');
  assert.ok(html.indexOf('monitor.js') > 0 && html.indexOf('monitor.js') < html.indexOf('dashboard.js"'), 'nạp monitor.js trước dashboard.js');
  assert.ok(/applyLedAspect\(e\)/.test(js) && /function applyLedZones\(i\) \{[^}]*applyLedAspect\(e\)/.test(js), 'đổi canvas/Map thì đổi khung');
  assert.ok(rd('renderer/dashboard.css').includes('--slot-ar'), 'dashboard.css đã chạy px2rem');
  assert.ok(pkg.scripts.check.includes('monitor-test.js') && pkg.scripts['check:ui'].includes('led-aspect-ui-test.js'), 'test mới nằm trong check / check:ui');
}
console.log('17.9 khung Program/Preview theo tỉ lệ canvas (fit, kẹp cực đoan, khớp main, chỉ ngoài KARAOKE, không đụng toàn màn): đạt');
