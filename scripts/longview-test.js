'use strict';
// 21L.1 — Long View: logic thuần (longview.js) + nối vào giao diện (kiểm tĩnh). Không cần Electron/mạng.
const fs = require('fs'), path = require('path'), assert = require('assert');
const read = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
const L = require('../renderer/longview');

// fmt
assert.equal(L.fmt(0), '00:00'); assert.equal(L.fmt(59999), '00:59'); assert.equal(L.fmt(60000), '01:00'); assert.equal(L.fmt(813000), '13:33');
assert.equal(L.fmt(3600000), '1:00:00'); assert.equal(L.fmt(3725000), '1:02:05'); assert.equal(L.fmt(1058000), '17:38');
for (const bad of [-5, NaN, Infinity, null, undefined, 'x', {}]) assert.equal(L.fmt(bad), '00:00', 'giá trị lạ -> 00:00: ' + String(bad));

// calc: ví dụ trong ảnh KLED (liên khúc 17:38, đã phát 4:06 -> còn 13:32)
const song = { state: 'PLAYING', positionMs: 246000, durationMs: 1058000, nowPlaying: { title: 'Liên khúc', channel: 'A' } };
let v = L.calc(song);
assert.deepEqual([v.active, v.hasDuration, v.paused, v.title], [true, true, false, 'Liên khúc']);
assert.deepEqual([v.totalText, v.elapsedText, v.remainingText], ['17:38', '04:06', '-13:32']);
assert.equal(v.remainingMs, 812000); assert.ok(Math.abs(v.pct - 246000 * 100 / 1058000) < 1e-9);
// tạm dừng: số đứng yên (cùng snap -> cùng kết quả), cờ paused bật
v = L.calc({ ...song, state: 'PAUSED' }); assert.equal(v.paused, true); assert.equal(v.remainingText, '-13:32'); assert.equal(v.active, true);
// số giảm theo position
assert.ok(L.calc({ ...song, positionMs: 300000 }).remainingMs < L.calc(song).remainingMs);
// position vượt duration (trễ nhịp): kẹp, không âm
v = L.calc({ ...song, positionMs: 2000000 }); assert.equal(v.remainingText, '-00:00'); assert.equal(v.pct, 100); assert.equal(v.elapsedMs, 1058000);
// bài live (không biết thời lượng): chỉ ELAPSED
v = L.calc({ state: 'PLAYING', positionMs: 65000, durationMs: 0, nowPlaying: { title: 'Live' } });
assert.deepEqual([v.hasDuration, v.totalText, v.remainingText, v.elapsedText, v.pct], [false, '', '', '01:05', 0]);
// không có bài / dữ liệu lạ
for (const s of [null, undefined, {}, 5, 'x', { state: 'IDLE', positionMs: 5, durationMs: 9 }, { state: 'PLAYING' }, { state: 'ERROR', nowPlaying: { title: 'x' } }])
  assert.equal(L.calc(s).active, false, 'không active: ' + JSON.stringify(s));
v = L.calc({ state: 'PLAYING', positionMs: 'a', durationMs: -3, nowPlaying: { title: 7 } }); assert.deepEqual([v.title, v.hasDuration, v.elapsedText], ['', false, '00:00']);
// không sửa snap đầu vào
const frozen = Object.freeze({ state: 'PLAYING', positionMs: 1, durationMs: 2, nowPlaying: Object.freeze({ title: 't' }) }); L.calc(frozen);

// nối giao diện (kiểm tĩnh)
const html = read('renderer/dashboard.html'), js = read('renderer/dashboard.js'), css = read('renderer/dashboard.src.css');
for (const id of ['lvPop', 'lvTitle', 'lvTotal', 'lvElapsed', 'lvRemain', 'lvFill', 'lvClose']) assert.ok(html.includes('id="' + id + '"'), 'có #' + id);
assert.ok(/id="lvPop"[^>]*\shidden/.test(html), 'Long View mặc định ẨN (R1: giao diện cũ không đổi)');
assert.ok(html.includes('<script src="longview.js">') && html.indexOf('longview.js') < html.indexOf('dashboard.js'), 'longview.js nạp trước dashboard.js');
assert.ok(/id="lvClose"[^>]*class="[^"]*\bnav\b/.test(html) && /id="lvClose"[^>]*title="[^"]*Esc/.test(html), 'nút ✕ có class nav và title tiếng Việt (R7)');
assert.ok(js.includes('function renderLongView') && js.includes('window.LongView.calc(snap'), 'renderLongView dùng LongView.calc');
assert.ok(/if \(!\$\('lvPop'\)\.hidden\) renderLongView\(\)/.test(js), 'chỉ vẽ lại khi đang mở');
assert.ok(/e\.key === 'Escape' && !\$\('lvPop'\)\.hidden/.test(js), 'Escape đóng Long View');
const lvCode = js.slice(js.indexOf('function renderLongView'), js.indexOf('function closeFxPop'));
assert.ok(!/bridge\.call/.test(lvCode), 'Long View không gửi lệnh nào lên main');
assert.ok(css.includes('.lvpop') && read('renderer/dashboard.css').includes('.lvpop'), 'CSS có ở .src.css và đã chạy px2rem');
// chống rối: thanh trên không có thêm nút
const topS = html.indexOf('<header class="top">'), topE = html.indexOf('</header>', topS);
const topHtml = html.slice(topS, topE), pS = topHtml.indexOf('<div id="lvPop"'), pE = topHtml.indexOf('<div id="qrPop"');
assert.ok(pS < 0 || pE > pS, 'lớp phủ Long View là popup riêng (position:fixed), không phải nút trên thanh');
assert.ok(!/lv(Pop|Close)/.test(pS < 0 ? topHtml : topHtml.slice(0, pS) + topHtml.slice(pE)), 'thanh trên không có nút Long View');
assert.ok(/\.lvpop\{position:fixed/.test(css), 'lớp phủ dùng position:fixed (không đổi bố cục)');
console.log('21L.1 Long View: fmt/calc (ví dụ 17:38 → -13:32, tạm dừng, live, dữ liệu lạ, kẹp), lớp phủ ẩn sẵn, không gửi lệnh lên main, không nút mới ở thanh trên: đạt');
