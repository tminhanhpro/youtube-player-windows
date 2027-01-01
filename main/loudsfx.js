'use strict';
// T6.4: gói phát hiệu ứng riêng ({ id, url, vol 0–100 }) nhân với hệ số cân độ to; không có hệ số thì giữ nguyên.
const apply = (msg, gain) => (msg && typeof gain === 'number' && gain > 0 && gain < 1 ? { ...msg, vol: Math.round(msg.vol * gain) } : msg);
module.exports = { apply };
