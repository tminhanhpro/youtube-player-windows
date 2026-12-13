'use strict';
// U16.5 (node) — tài liệu Remote đủ ý; mọi tệp được nhắc có thật; test đã vào package.json; kế hoạch đã tick U16.
const assert = require('assert'), fs = require('fs'), path = require('path');
const root = path.join(__dirname, '..');
const doc = fs.readFileSync(path.join(root, 'HUONG_DAN_WINDOWS.md'), 'utf8');
const sec = doc.slice(doc.indexOf('## U16 — Điều khiển điện thoại nâng cấp'));
assert.ok(sec.length > 3000, 'thiếu mục U16');
assert.ok(!/## U16 — Điều khiển điện thoại nâng cấp \(đang làm\)/.test(doc), 'tiêu đề U16 còn «đang làm»');
for (const k of ['16.1', '16.2', '16.3a', '16.3b', '16.4', '16.5', 'U16 — tổng kết (Remote)', 'PIN Admin', 'PIN Operator', '/admin', 'Khóa show', 'ĐANG DIỄN', 'CHỜ BẠN THỬ', 'KARAOKE không đổi', 'Ẩn/Hiện', 'X · Y · Rộng · Cao', 'không tự kéo vùng vào canvas', 'chọn nhóm']) assert.ok(sec.includes(k), 'tài liệu U16 thiếu: ' + k);
// tệp được nhắc có thật
for (const f of ['main/remoteauth.js', 'main/remotecfg.js', 'main/netbt.js', 'main/remoteadmin.js', 'main/server.js', 'web/login.js', 'web/admin.html', 'web/admin.js', 'web/admin.css']) assert.ok(fs.existsSync(path.join(root, f)), 'thiếu tệp ' + f);
for (const f of ['main/remoteadmin.js', 'web/admin.html|js|css']) assert.ok(sec.includes(f), 'tài liệu không nhắc ' + f);
// đường API trong tài liệu khớp mã
const server = fs.readFileSync(path.join(root, 'main', 'server.js'), 'utf8');
for (const k of ["'/admin'", 'adminRoute', "p1 === 'layer'", "p1 === 'zone'", "id === 'active'", "ADMIN_AREAS = new Set(['admin'])"]) assert.ok(server.includes(k), 'server.js thiếu ' + k);
// điện thoại không có đường xoá/tạo Map hay xuất file
const adm = fs.readFileSync(path.join(root, 'main', 'remoteadmin.js'), 'utf8');
for (const k of ['ledMapRemove', 'ledMapExport', 'mapExport', 'kmixLayerRemove', 'kmixLayerAdd']) assert.ok(!adm.includes(k) && !server.includes(k), 'điện thoại không được có ' + k);
// test đã vào package.json
const pkg = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'));
for (const t of ['remoteauth-test', 'remote-pin-test', 'remote-settings-test', 'net-bluetooth-test', 'remote-admin-test', 'u16-doc-test']) { assert.ok(pkg.scripts.check.includes(t + '.js'), t + ' chưa vào check'); assert.ok(sec.includes(t), 'tài liệu không nhắc ' + t); assert.ok(fs.existsSync(path.join(root, 'scripts', t + '.js')), 'thiếu ' + t); }
for (const t of ['remote-pin-ui-test', 'remote-settings-ui-test']) assert.ok(pkg.scripts['check:ui'].includes(t + '.js'), t + ' chưa vào check:ui');
// kế hoạch
const plan = fs.readFileSync(path.join(root, 'plan_updater_v2.md'), 'utf8');
for (const id of ['U16.1', 'U16.2', 'U16.3', 'U16.4', 'U16.5']) assert.ok(new RegExp('- \\[x\\] \\*\\*' + id.replace('.', '\\.') + ' —').test(plan), 'plan chưa tick ' + id);
console.log('u16-doc-test: OK');
