'use strict';
// U21.3 — cổng tính năng Pro (thuần). Chưa có khoá công khai thì KHÔNG khoá gì (tránh khoá mà không kích hoạt được).
const PRO = { kmixOpen: 1, fxovOn: 1, fxbdOn: 1, fxscOn: 1, recStart: 1, liveStart: 1 };
const WHY = 'Tính năng Pro (SMIX, LED FX, Ghi hình, Phát trực tiếp). Hãy dùng thử hoặc nhập Key.';
const isPro = (method, args) => !!PRO[method] || (method === 'setMode' && /^(SMIX|KMIX)$/i.test(String((args || [])[0])));
function state({ pub, licensed, trial }) {
  if (!pub || licensed) return { locked: false, label: '' };
  const on = !!trial && trial.started && trial.left > 0;
  return { locked: !on, label: on ? 'Dùng thử: còn ' + trial.left + ' ngày' : 'Bản Free' };
}
module.exports = { PRO, WHY, isPro, state };
