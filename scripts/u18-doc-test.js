'use strict';
// U18.3 (node) — tài liệu Card đồ hoạ đủ ý (có «CHỜ BẠN XÁC NHẬN», cách đọc %, các bước thử); tệp được nhắc có thật; test đã vào package.json; kế hoạch đã tick U18.
const assert = require('assert'), fs = require('fs'), path = require('path');
const root = path.join(__dirname, '..');
const rd = f => fs.readFileSync(path.join(root, f), 'utf8');
const doc = rd('HUONG_DAN_WINDOWS.md');
const sec = doc.slice(doc.indexOf('### U18.3 —'));
assert.ok(sec.length > 1800, 'thiếu mục U18.3');
for (const k of ['CHỜ BẠN XÁC NHẬN', 'Trình quản lý tác vụ', 'gần đúng', '≥ 4.095 MB', 'Hiệu năng cao', 'Tiết kiệm điện', 'Tắt giải mã bằng phần cứng', 'Khởi động lại', 'Báo lại cho tôi', 'U18 — tổng kết']) assert.ok(sec.includes(k), 'tài liệu thiếu: ' + k);
for (const f of ['main/gpulist.js', 'main/gpupref.js', 'renderer/settings.js']) { assert.ok(fs.existsSync(path.join(root, f)), 'thiếu tệp ' + f); assert.ok(sec.includes(f), 'tài liệu không nhắc ' + f); }
const pkg = JSON.parse(rd('package.json'));
for (const t of ['gpu-list-test', 'gpu-pref-test', 'u18-doc-test']) { assert.ok(pkg.scripts.check.includes(t + '.js'), t + ' chưa vào check'); assert.ok(sec.includes(t), 'tài liệu không nhắc ' + t); }
for (const t of ['gpu-list-ui-test', 'gpu-settings-ui-test']) { assert.ok(pkg.scripts['check:ui'].includes(t + '.js'), t + ' chưa vào check:ui'); assert.ok(sec.includes(t), 'tài liệu không nhắc ' + t); }
assert.ok(!/gpuPref/.test(rd('main/server.js')), 'điện thoại không có đường tới ưu tiên GPU');
const plan = rd('plan_updater_v2.md');
for (const id of ['U18.1', 'U18.2', 'U18.3']) assert.ok(new RegExp('- \\[x\\] \\*\\*' + id.replace('.', '\\.') + ' —').test(plan), 'plan chưa tick ' + id);
console.log('u18-doc-test: OK');
