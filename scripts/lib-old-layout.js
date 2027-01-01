'use strict';
// S11.8: ô tỉ lệ / thanh chia của bố cục cũ chỉ còn khi cửa sổ < 1280 px (≥ 1280 là khung Console).
// Nạp file này để console.js không bật khung Console mà bài vẫn đo ở cỡ cửa sổ của nó.
const { chromium } = require('playwright');
const launch = chromium.launch.bind(chromium);
chromium.launch = async (...a) => {
  const b = await launch(...a), newPage = b.newPage.bind(b);
  b.newPage = async (...x) => { const p = await newPage(...x); await p.addInitScript(() => {
    // chỉ console.js thấy cửa sổ hẹp; bài test và phần còn lại của app vẫn đọc bề rộng thật
    const real = Object.getOwnPropertyDescriptor(window, 'innerWidth').get;
    Object.defineProperty(window, 'innerWidth', { configurable: true, get: () => (/console\.js/.test(new Error().stack) ? 1279 : real.call(window)) });
  }); return p; };
  return b;
};
