'use strict';
// U10.6 (node) — tài liệu «Thư viện Video & Nhóm … Browser» của U10.1 → U10.6c có đủ phần, không còn câu hẹn cũ; test mới đã vào package.json; plan đã tick U10.6.
const assert = require('assert'), fs = require('fs'), path = require('path');
const rd = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
const doc = rd('HUONG_DAN_WINDOWS.md'), pkg = rd('package.json'), plan = rd('plan_updater_v2.md');
for (const h of ['## U10.6a — Clip màu đơn sắc', '## U10.6b — Vẽ clip màu đơn sắc', '## U10.6c-1 — Bảng Browser: tab Generators và Colors', '## U10.6c-2 — Bảng Browser: tab Sources và Files']) assert.ok(doc.includes(h), 'thiếu mục tài liệu: ' + h);
const c2 = doc.slice(doc.indexOf('## U10.6c-2'));
for (const k of ['Effects · Generators · Sources · Colors · Files', 'Quét camera', 'Nạp video/ảnh', 'thả file từ Explorer', 'mất file', 'brwToCell', 'mlToCell', 'camera giả', 'R3']) assert.ok(c2.includes(k), 'mục U10.6c-2 thiếu: ' + k);
assert.ok(!/làm ở U10\.6c cùng bảng Browser/.test(doc), 'không còn câu «làm ở U10.6c cùng bảng Browser»');
assert.ok(!/Tab \*\*Sources\*\* \(camera\) và \*\*Files\*\* làm ở U10\.6c-2/.test(doc), 'không còn câu hẹn Sources/Files ở U10.6c-1');
for (const t of ['browser-main-test.js', 'browser-panel-ui-test.js', 'u10-doc-test.js', 'color-render-test.js']) assert.ok(pkg.includes(t), t + ' đã vào package.json');
assert.ok(/- \[x\] \*\*U10\.6 /.test(plan), 'plan đã tick U10.6');
for (const f of ['scripts/browser-main-test.js', 'scripts/browser-panel-ui-test.js']) assert.ok(fs.existsSync(path.join(__dirname, '..', f)), f);
console.log('u10-doc-test: OK');
