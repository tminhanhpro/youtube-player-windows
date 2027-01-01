'use strict';
// S11.7s — khung Console luôn mở Bàn LED (console.css ẩn nút #ledToggle). Bài test cũ bấm nút này để mở bàn: trong khung Console thì bỏ qua cú bấm.
const pw = require('playwright');
const launch = pw.chromium.launch.bind(pw.chromium);
pw.chromium.launch = async (...a) => { const b = await launch(...a), np = b.newPage.bind(b);
  b.newPage = async (...x) => { const p = await np(...x), click = p.click.bind(p);
    p.click = async (s, ...y) => { if (s === '#ledToggle' && await p.evaluate(() => document.body.classList.contains('console'))) return; return click(s, ...y); }; return p; }; return b; };
