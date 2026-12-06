'use strict';
// UX.13 — tài liệu nghiệm thu giao diện: mục «Giao diện theo tầng» có đủ 3 tầng + KARAOKE + đối chiếu bản phác; bảng cú bấm đủ 10 tác vụ + GO; ảnh «sau» đủ; mục LED ▾ chưa xoá phải được ghi rõ lý do.
const fs = require('fs'), path = require('path'), assert = require('assert');
const root = path.join(__dirname, '..'), read = f => fs.readFileSync(path.join(root, f), 'utf8');
const doc = read('HUONG_DAN_WINDOWS.md'), i = doc.indexOf('### Giao diện theo tầng');
assert.ok(i > 0, 'có mục «Giao diện theo tầng»'); const sec = doc.slice(i);
for (const k of ['Tầng 1', 'Tầng 2', 'Tầng 3', 'KARAOKE', 'GO', 'ux-clicks.md', 'bản phác', 'LED ▾']) assert.ok(sec.includes(k), 'mục có nói tới ' + k);
const md = read('docs/nghiem-thu/ux-clicks.md');
for (const t of ['Blackout', 'Màn chờ', 'Cut clip', 'Fade', 'Replay', 'Chữ chào mừng', 'Cổ vũ', 'Bài tiếp', 'Mở Template cưới', 'Bắt đầu Ghi', 'GO chạy hết Kịch Bản mẫu']) assert.ok(md.includes('| ' + t), 'bảng cú bấm có ' + t);
const shots = fs.readdirSync(path.join(root, 'docs/nghiem-thu/ux-sau')).filter(f => /^sau13-(karaoke|full|smix)-(1920x1080|1366x768)\.png$/.test(f));
assert.equal(shots.length, 6, 'ảnh «sau» đủ 3 chế độ × 2 cỡ');
assert.ok(fs.readdirSync(path.join(root, 'docs/nghiem-thu/ux-truoc')).length >= 6, 'có ảnh «trước»');
// mục LED ▾ đang giữ: HTML còn các mục đó thì tài liệu phải nói rõ là chưa xoá
const html = read('renderer/dashboard.html');
if (/id="ledSysBlack"/.test(html)) assert.ok(/chưa xoá/.test(sec), 'LED ▾ còn mục trùng → tài liệu ghi «chưa xoá» + lý do');
console.log('ux-doc-test: OK');
