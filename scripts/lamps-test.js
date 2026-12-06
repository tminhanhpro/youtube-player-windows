'use strict';
// UX.4a (logic thuần) — đèn GHI / LIVE ngoài mặt: chỉ hiện khi đang chạy, đồng hồ mm:ss, trạng thái LIVE (kết nối / đang phát / nối lại),
// hộp xác nhận dừng, dữ liệu lạ không làm hỏng (R4), không bao giờ chứa khoá luồng.
const assert = require('assert'), fs = require('fs'), path = require('path');
const L = require('../renderer/lamps.js');
const read = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');

// 1) đồng hồ
assert.equal(L.fmtClock(0), '00:00'); assert.equal(L.fmtClock(65000), '01:05'); assert.equal(L.fmtClock(59999), '00:59');
assert.equal(L.fmtClock(3600000), '1:00:00'); assert.equal(L.fmtClock(3723000), '1:02:03');
for (const bad of [undefined, null, 'x', -5, NaN, {}, []]) assert.equal(L.fmtClock(bad), '00:00', 'giá trị lạ -> 00:00: ' + String(bad));

// 2) đèn GHI: chỉ hiện khi đang ghi
assert.equal(L.recLamp({ running: false, ms: 5000 }).show, false); assert.equal(L.recLamp(undefined).show, false); assert.equal(L.recLamp({ running: 'yes' }).show, false, 'running phải đúng là true');
let r = L.recLamp({ running: true, ms: 65000 }); assert.equal(r.show, true); assert.equal(r.text, '● GHI 01:05'); assert.ok(/dừng/.test(r.tip) && /hỏi lại/.test(r.tip));

// 3) đèn LIVE: ba trạng thái
assert.equal(L.liveLamp({ running: false }, { status: 'live' }).show, false);
let v = L.liveLamp({ running: true, ms: 4000 }, null); assert.equal(v.show, true); assert.equal(v.kind, 'wait'); assert.ok(/KẾT NỐI/.test(v.text));
v = L.liveLamp({ running: true, ms: 4000 }, { status: 'live', liveMs: 3723000 }); assert.equal(v.kind, 'live'); assert.equal(v.text, '● LIVE 1:02:03');
v = L.liveLamp({ running: true, ms: 9000 }, { status: 'live' }); assert.equal(v.text, '● LIVE 00:09', 'chưa có liveMs thì lấy thời gian của bộ phát');
v = L.liveLamp({ running: true }, { status: 'retrying', retries: 2 }); assert.equal(v.kind, 'hold'); assert.ok(/NỐI LẠI/.test(v.text));

// 4) view: any + key đổi khi cần
let w = L.view({}); assert.equal(w.any, false); assert.equal(w.rec.show, false); assert.equal(w.live.show, false);
const a = L.view({ rec: { running: true, ms: 1000 } }), b = L.view({ rec: { running: true, ms: 2000 } }), c = L.view({ rec: { running: true, ms: 2400 } });
assert.equal(a.any, true); assert.notEqual(a.key, b.key, 'đổi giây thì key đổi'); assert.equal(b.key, c.key, 'cùng giây thì khỏi vẽ lại');
w = L.view({ rec: { running: true, ms: 1000 }, live: { running: true }, liveStatus: { status: 'live', liveMs: 1000 } }); assert.ok(w.rec.show && w.live.show);
for (const bad of [undefined, null, 5, 'x', [], true]) { const x = L.view(bad); assert.equal(x.any, false); assert.equal(typeof x.key, 'string'); }

// 5) hộp xác nhận: nút an toàn là «no»; không đoán loại lạ
let q = L.stopAsk('rec'); assert.ok(q.title.includes('ghi hình') && q.yes === 'Dừng ghi' && q.no === 'Tiếp tục ghi' && q.lines.length === 1);
q = L.stopAsk('live'); assert.ok(q.title.includes('phát trực tiếp') && q.yes === 'Dừng phát' && q.no === 'Tiếp tục phát' && /YouTube/.test(q.lines[0]));
for (const bad of ['x', '', null, undefined, 5, {}]) assert.equal(L.stopAsk(bad), null);

// 6) an toàn: không nhận / in khoá luồng
const src = read('renderer/lamps.js'); assert.ok(!/hasKey|streamKey|liveKey|safeStorage/.test(src.replace(/\/\/.*$/gm, '')), 'lamps.js không đụng khoá luồng');

// 7) nối giao diện: file có trong HTML, đèn nằm trong dải LED-only (KARAOKE không thấy, R15), CSS có ở .src.css và đã px2rem
const html = read('renderer/dashboard.html'), js = read('renderer/dashboard.js'), css = read('renderer/dashboard.src.css'), rem = read('renderer/dashboard.css');
assert.ok(html.includes('<script src="lamps.js"></script>'));
const st = html.slice(html.indexOf('id="stateBar"'), html.indexOf('</section>', html.indexOf('id="stateBar"')));
assert.ok(/class="statebar led-only"/.test(html) && st.includes('id="lampRec"') && st.includes('id="lampLive"'), 'đèn nằm trong dải trạng thái led-only');
assert.ok(/id="lampRec"[^>]*\bhidden\b/.test(html) && /id="lampLive"[^>]*\bhidden\b/.test(html), 'mặc định ẩn');
assert.ok(css.includes('.lamp{') && rem.includes('.lamp{') && rem.includes('lampblink'), 'CSS ở .src.css và đã chạy px2rem');
assert.ok(/function lampDraw\(/.test(js) && /lampAskStop\('rec'\)/.test(js) && /lampAskStop\('live'\)/.test(js) && /recMenuSub\(\)[^\n]*lampDraw\(\)/.test(js) && /lvMenuSub\(\)[^\n]*lampDraw\(\)/.test(js), 'dashboard.js vẽ đèn mỗi lần Ghi/Live đổi trạng thái');
assert.ok(!/confirm\(/.test(js.slice(js.indexOf('function lampAskStop'), js.indexOf('$(\'lampRec\').onclick'))), 'không dùng window.confirm');
console.log('lamps-test: OK');
