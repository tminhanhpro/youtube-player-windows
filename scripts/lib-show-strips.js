'use strict';
// S11.7h — khung Console ẩn các dải cũ (S3.10); bài test nào kiểm chức năng trên dải thì require file này để tự bấm «Hiện dải» sau khi mở trang.
const pw = require('playwright');
const L = pw.chromium.launch.bind(pw.chromium);
pw.chromium.launch = async (...a) => { const b = await L(...a); const np = b.newPage.bind(b);
  b.newPage = async (...x) => { const p = await np(...x); const g = p.goto.bind(p);
    p.goto = async (...y) => { const r = await g(...y); await p.waitForTimeout(400); await p.evaluate(() => { const s = document.getElementById('stripsBtn'); if (s && !document.body.classList.contains('strips')) s.click(); }); return r; }; return p; }; return b; };
