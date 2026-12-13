'use strict';
// U11.12b (node) — tài liệu «LED FX lớn — tổng kết» đủ ý, số liệu khớp danh mục thật, và không còn câu «chưa lẫn vào hộp nền động (vẫn 8 mục)».
const assert = require('assert'), fs = require('fs'), path = require('path');
const doc = fs.readFileSync(path.join(__dirname, '..', 'HUONG_DAN_WINDOWS.md'), 'utf8');
assert.ok(doc.includes('### LED FX lớn — tổng kết (U11.12b)'), 'thiếu mục tổng kết');
const sec = doc.slice(doc.indexOf('### LED FX lớn — tổng kết (U11.12b)'));
for (const k of ['269 hiệu ứng', '209 mẫu', 'Visual LED', 'LED Effect', 'LED viền', 'Hiệu ứng màn', 'Của tôi', 'Blackout', 'KARAOKE', 'Về mặc định', '30 khung/giây', '300 hạt', 'An toàn chớp', 'BPM', 'CHỜ BẠN ĐO', 'Thử bằng tay', 'fx-big-all-test', 'fx-big-all-ui-test', 'FXALL_SLICE', 'Chưa kiểm chứng trên Windows thật']) assert.ok(sec.includes(k), 'mục tổng kết thiếu: ' + k);
assert.ok(!/Chưa lẫn vào hộp/.test(doc), 'còn câu cũ «Chưa lẫn vào hộp…»');
// số liệu trong tài liệu khớp danh mục thật
const F = require('../renderer/fx-gen'), P = require('../renderer/fx-particles');
for (const l of ['cuoi', 'letet', 'sankhau', 'anhsang', 'thiennhien', 'vuinhon', 'congnghe']) require('../renderer/fx-lot-' + l).register(F, P);
require('../renderer/fx-lot-vien').register(F, require('../renderer/fx-border')); require('../renderer/fx-lot-man').register(F, require('../renderer/fx-screen'));
assert.equal(F.overlayList().length + F.visualList().length, 269); assert.equal(F.clipList().length, 209);
const pkg = fs.readFileSync(path.join(__dirname, '..', 'package.json'), 'utf8');
for (const t of ['fx-big-all-test.js', 'u11-doc-test.js', 'fx-big-all-ui-test.js']) assert.ok(pkg.includes(t), t + ' chưa vào package.json');
console.log('u11-doc-test: OK');
