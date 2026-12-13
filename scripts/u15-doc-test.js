'use strict';
// U15.4c (node) — tài liệu TV 2 đủ ý; mọi tệp/lệnh/test được nhắc có thật; test đã vào package.json; kế hoạch đã tick U15.
const assert = require('assert'), fs = require('fs'), path = require('path');
const root = path.join(__dirname, '..');
const doc = fs.readFileSync(path.join(root, 'HUONG_DAN_WINDOWS.md'), 'utf8');
const sec = doc.slice(doc.indexOf('## U15 — TV 2'));
assert.ok(sec.length > 800, 'thiếu mục U15');
assert.ok(!/## U15 — TV 2 \(đang làm\)/.test(doc), 'tiêu đề U15 còn «đang làm»');
for (const k of ['15.1a', '15.2a', '15.2b', '15.3a', '15.3b-a', '15.3b-b', '15.4a', '15.4b-a', '15.4b-b', 'U15 — tổng kết', 'CHỜ BẠN THỬ', 'ít nhất 2 cổng', 'Esc', 'tv2Get', 'tv2Set', 'tv2Toggle', 'Nguồn TV 2', 'Chưa đo CPU']) assert.ok(sec.includes(k), 'tài liệu U15 thiếu: ' + k);
// tệp được nhắc có thật
for (const f of ['main/multiout.js', 'main/multiwin-plan.js', 'main/multiwin.js', 'main/mirrorview.js', 'main/tv2conf.js', 'renderer/mirror.html', 'renderer/mirrorlayout.js']) { assert.ok(sec.includes(f), 'tài liệu không nhắc ' + f); assert.ok(fs.existsSync(path.join(root, f)), 'thiếu tệp ' + f); }
// lệnh có thật ở main và giao diện gọi đúng
const main = fs.readFileSync(path.join(root, 'main', 'main.js'), 'utf8');
for (const c of ['tv2Get', 'tv2Set', 'tv2Toggle', 'tv2State']) assert.ok(new RegExp('\\b' + c + ':').test(main), 'main thiếu lệnh ' + c);
const server = fs.readFileSync(path.join(root, 'main', 'server.js'), 'utf8');
for (const c of ['tv2Get', 'tv2Set', 'tv2Toggle', 'tv2State']) assert.ok(!server.includes(c), 'điện thoại không được gọi ' + c);
// test đã vào package.json
const pkg = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'));
for (const t of ['multiout-test', 'multiwin-plan-test', 'multiwin-test', 'mirrorview-test', 'tv2conf-test', 'u15-doc-test']) { assert.ok(pkg.scripts.check.includes(t + '.js'), t + ' chưa vào check'); assert.ok(sec.includes(t), 'tài liệu không nhắc ' + t); }
for (const t of ['mirror-map-ui-test', 'tv-multi-ui-test']) { assert.ok(pkg.scripts['check:ui'].includes(t + '.js'), t + ' chưa vào check:ui'); assert.ok(fs.existsSync(path.join(root, 'scripts', t + '.js')), 'thiếu ' + t); }
// kế hoạch
const plan = fs.readFileSync(path.join(root, 'plan_updater_v2.md'), 'utf8');
for (const id of ['U15.1', 'U15.2', 'U15.3', 'U15.4']) assert.ok(new RegExp('- \\[x\\] \\*\\*' + id.replace('.', '\\.') + ' —').test(plan), 'plan chưa tick ' + id);
console.log('u15-doc-test: OK');
