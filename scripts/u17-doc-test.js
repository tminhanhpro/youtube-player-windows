'use strict';
// U17.3d (node) — tài liệu Phím tắt đủ ý; tệp được nhắc có thật; test đã vào package.json; kế hoạch đã tick U17.
const assert = require('assert'), fs = require('fs'), path = require('path');
const root = path.join(__dirname, '..');
const rd = f => fs.readFileSync(path.join(root, f), 'utf8');
const doc = rd('HUONG_DAN_WINDOWS.md');
const sec = doc.slice(doc.indexOf('## U17.3 — Phím tắt tuỳ chỉnh'));
assert.ok(sec.length > 2500, 'thiếu mục U17.3');
for (const k of ['17.3a', '17.3b', '17.3c', 'U17 — tổng kết', 'Mặc định TẮT', 'Ctrl hoặc Alt', 'F1–F24', 'FIXED', 'DUP', 'Esc huỷ', 'Xoá hết', 'bấm lần nữa trong 3 giây', 'Điện thoại không có đường tới phím tắt', 'Về mặc định', 'CHỜ BẠN THỬ', 'KARAOKE không đổi', 'Phím cố định luôn được ưu tiên']) assert.ok(sec.includes(k), 'tài liệu U17.3 thiếu: ' + k);
for (const f of ['main/hotkeys.js', 'main/hotkeysglobal.js', 'renderer/hotkeys-run.js', 'renderer/settings.js']) { assert.ok(fs.existsSync(path.join(root, f)), 'thiếu tệp ' + f); assert.ok(sec.includes(f), 'tài liệu không nhắc ' + f); }
// công tắc + danh sách thuộc KEPT, điện thoại không có đường tới
const reset = rd('main/settingsreset.js');
assert.ok(reset.includes("'hotkeys'") && reset.includes("'hotkeysGlobal'"), 'hotkeys/hotkeysGlobal phải nằm trong KEPT');
const server = rd('main/server.js');
assert.ok(!/hotkeys/i.test(server), 'server.js (điện thoại) không có đường tới phím tắt');
// giao diện dùng đúng IPC có sẵn
const ui = rd('renderer/settings.js');
for (const m of ['hotkeysGet', 'hotkeysAdd', 'hotkeysRemove', 'hotkeysClear', 'hotkeysGlobalSet']) assert.ok(ui.includes("'" + m + "'"), 'settings.js thiếu ' + m);
// test đã vào package.json
const pkg = JSON.parse(rd('package.json'));
for (const t of ['hotkeys-test', 'hotkeys-dispatch-test', 'hotkeys-global-test', 'hotkeys-global-main-test', 'u17-doc-test']) { assert.ok(pkg.scripts.check.includes(t + '.js'), t + ' chưa vào check'); assert.ok(sec.includes(t), 'tài liệu không nhắc ' + t); assert.ok(fs.existsSync(path.join(root, 'scripts', t + '.js')), 'thiếu ' + t); }
for (const t of ['hotkeys-ui-test', 'hotkeys-settings-ui-test']) { assert.ok(pkg.scripts['check:ui'].includes(t + '.js'), t + ' chưa vào check:ui'); assert.ok(sec.includes(t), 'tài liệu không nhắc ' + t); }
// kế hoạch
const plan = rd('plan_updater_v2.md');
for (const id of ['U17.1', 'U17.2', 'U17.3']) assert.ok(new RegExp('- \\[x\\] \\*\\*' + id.replace('.', '\\.') + ' —').test(plan), 'plan chưa tick ' + id);
for (const id of ['U17.3a', 'U17.3b', 'U17.3c', 'U17.3d']) assert.ok(new RegExp('- \\[x\\] \\*\\*' + id + ' —').test(plan), 'plan chưa tick ' + id);
console.log('u17-doc-test: OK');
