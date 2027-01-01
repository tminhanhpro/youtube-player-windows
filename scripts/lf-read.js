'use strict';
// Chỉ dùng khi chạy test (run-check.js nạp bằng -r): đọc file chữ trong dự án luôn ra xuống dòng LF,
// vì nhiều bài test tìm đoạn mã theo "\n" nên báo lỗi oan khi file lưu kiểu Windows (CRLF).
const fs = require('fs'), path = require('path');
const root = path.join(__dirname, '..') + path.sep;
const orig = fs.readFileSync;
fs.readFileSync = function (file, options) {
  const out = orig.apply(this, arguments);
  if (typeof out !== 'string' || typeof file !== 'string') return out;
  const full = path.resolve(file);
  if (!full.startsWith(root) || full.includes('node_modules') || !/\.(js|json|html|css|md|yml)$/i.test(full)) return out;
  return out.replace(/\r\n/g, '\n');
};
