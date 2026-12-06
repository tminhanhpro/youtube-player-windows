'use strict';
// UX.7b (logic thuần) — cảnh báo lỗi lúc đang diễn: sự kiện lỗi → cảnh báo + hành động; MỖI LỖI CHỈ BÁO MỘT LẦN cho tới khi hết lỗi; KARAOKE không bao giờ hiện / bíp (R15);
// bíp mặc định TẮT; về Màn chờ khi cắm lại màn Output; không lộ khoá luồng (R6); giá trị lạ không làm hỏng (R4); phần nối ở main + dashboard.
const assert = require('assert'), fs = require('fs'), path = require('path');
const A = require('../renderer/showalerts.js');
const read = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');

// 1) nội dung từng loại lỗi + hành động đúng như plan UX.7b
let s = A.fileMissing({ name: 'Mở màn', kind: 'card', canSkip: true });
assert.equal(s.level, 'bad'); assert.ok(/Mở màn/.test(s.title) && /mất file/.test(s.title));
assert.deepEqual(s.actions.map(a => a.id), ['sub-bg', 'skip-card'], 'clip/bài mất file → Phát nền thay thế + Bỏ qua lá này');
assert.equal(s.actions[0].label, 'Phát nền thay thế'); assert.equal(s.actions[1].label, 'Bỏ qua lá này');
assert.deepEqual(A.fileMissing({ name: 'x', kind: 'clip' }).actions.map(a => a.id), ['sub-bg'], 'clip trong lưới: không có «Bỏ qua lá» (không phải lá bài)');
assert.ok(/Clip/.test(A.fileMissing({ name: 'a', kind: 'clip' }).title) && /Bài nhạc/.test(A.fileMissing({ name: 'a', kind: 'track' }).title));

s = A.netLost({ offlineCount: 2, hasNext: true });
assert.deepEqual(s.actions.map(a => a.id), ['offline-switch', 'next-track'], 'mất mạng + có bài tải sẵn → Chuyển sang bài đã tải sẵn, Bài kế');
assert.equal(s.actions[0].label, 'Chuyển sang bài đã tải sẵn'); assert.equal(s.actions[0].primary, true);
s = A.netLost({ offlineCount: 0, hasNext: true });
assert.deepEqual(s.actions.map(a => a.id), ['next-track'], 'không có bài tải sẵn → chỉ «Bài kế»'); assert.equal(s.actions[0].primary, true);
assert.deepEqual(A.netLost({ offlineCount: 0, hasNext: false }).actions, [], 'không có gì để bấm thì không bày nút vô dụng');
assert.deepEqual(A.netLost({ offlineCount: -3, hasNext: true }).actions.map(a => a.id), ['next-track'], 'số âm = không có');

s = A.outputLost({ canReopen: true }); assert.deepEqual(s.actions.map(a => a.id), ['reopen-led']); assert.equal(s.actions[0].label, 'Mở lại LED'); assert.ok(/HDMI/.test(s.title));
s = A.recFailed({ why: 'write' }); assert.deepEqual(s.actions.map(a => a.id), ['rec-retry']); assert.ok(/ổ đĩa/.test(s.detail));
s = A.liveFailed({ msg: 'Máy chủ từ chối' }); assert.deepEqual(s.actions.map(a => a.id), ['live-retry']); assert.ok(/thử lại một cú/.test(s.detail));

// 2) MỖI LỖI CHỈ BÁO MỘT LẦN cho tới khi hết lỗi (không nhấp nháy)
let e = A.create();
assert.equal(e.set('net', A.netLost({ offlineCount: 1 })), 'raised');
for (let i = 0; i < 20; i++) assert.equal(e.set('net', A.netLost({ offlineCount: 1 })), 'kept', 'lỗi vẫn còn → không báo lại');
assert.equal(e.size(), 1); assert.equal(e.list().items.length, 1);
assert.equal(e.set('net', A.netLost({ offlineCount: 0 })), 'kept', 'đổi hành động tại chỗ, không tính báo mới');
assert.deepEqual(e.list().items[0].actions.map(a => a.id), ['next-track'], 'nhưng nội dung được cập nhật');
e.dismiss('net'); assert.equal(e.list().items.length, 0, 'bấm ✕ → ẩn');
assert.equal(e.set('net', A.netLost({ offlineCount: 1 })), 'kept', 'lỗi còn thì ✕ rồi không tự hiện lại'); assert.equal(e.list().items.length, 0);
assert.equal(e.set('net', null), 'cleared', 'hết lỗi'); assert.equal(e.size(), 0); assert.equal(e.set('net', null), 'none');
assert.equal(e.set('net', A.netLost({ offlineCount: 1 })), 'raised', 'hết rồi lỗi lại → báo lại (lỗi mới)'); assert.equal(e.list().items.length, 1, 'và hiện lại dù lần trước đã ✕');

// 3) sắp xếp: nặng trước, cùng mức thì mới trước; trần số dòng
e = A.create();
e.set('a', { level: 'warn', title: 'A', detail: '', actions: [] }); e.set('b', { level: 'bad', title: 'B', detail: '', actions: [] });
e.set('c', { level: 'bad', title: 'C', detail: '', actions: [] }); e.set('d', { level: 'warn', title: 'D', detail: '', actions: [] });
let l = e.list(); assert.deepEqual(l.items.map(x => x.key), ['c', 'b', 'd'], 'bad trước warn; cùng mức: mới trước; tối đa 3'); assert.equal(l.more, 1);
assert.deepEqual(e.list(10).items.map(x => x.key), ['c', 'b', 'd', 'a']); assert.equal(e.list(10).more, 0);
assert.equal(A.MAX_SHOW, 3);

// 4) KARAOKE không bao giờ hiện / bíp (R15); bíp mặc định TẮT
assert.equal(A.shouldShow('KARAOKE'), false); assert.equal(A.shouldShow('FULL'), true); assert.equal(A.shouldShow('SMIX'), true); assert.equal(A.shouldShow(undefined), false);
assert.equal(A.normPrefs().beep, false, 'bíp mặc định TẮT'); assert.equal(A.normPrefs({ beep: 'yes' }).beep, false, 'phải đúng là true'); assert.equal(A.normPrefs({ beep: true }).beep, true);
assert.equal(A.shouldBeep({}, 1, 'FULL'), false, 'mặc định không bíp'); assert.equal(A.shouldBeep({ beep: true }, 1, 'FULL'), true);
assert.equal(A.shouldBeep({ beep: true }, 0, 'FULL'), false, 'không có lỗi mới thì không bíp'); assert.equal(A.shouldBeep({ beep: true }, 2, 'KARAOKE'), false, 'KARAOKE không bíp');

// 5) mất màn Output: chỉ khi rút cáp, không phải người dùng chủ động tắt
assert.equal(A.outputFacts({ active: true }, { active: false, hasTarget: false, mode: 'AUTO' }).lost, true, 'đang xuất → hết màn ngoài → mất màn');
assert.equal(A.outputFacts({ active: true }, { active: false, hasTarget: true, mode: 'AUTO' }).lost, false, 'màn ngoài vẫn còn (bấm Tắt LED) → không phải mất màn');
assert.equal(A.outputFacts({ active: true }, { active: false, hasTarget: false, mode: 'OFF' }).lost, false, 'Tắt Output chủ động → không báo');
assert.equal(A.outputFacts({ active: false }, { active: false, hasTarget: false, mode: 'AUTO' }).lost, false, 'chưa từng xuất → không có gì để mất');
assert.equal(A.outputFacts(null, undefined).lost, false);
assert.equal(A.outputBackTarget({}, 'LIVE'), 'STANDBY', 'cắm lại → về Màn chờ (mặc định)'); assert.equal(A.outputBackTarget({}, 'BLACK'), null, 'đang Blackout/Màn chờ thì giữ nguyên'); assert.equal(A.outputBackTarget({}, 'STANDBY'), null);
assert.equal(A.outputBackTarget({ standbyOnReplug: false }, 'LIVE'), null, 'tắt được');

// 6) lý do Ghi/Live dừng: chủ động ≠ lỗi
for (const w of ['recorder', 'write', 'cut', 'lost']) assert.equal(A.recWhyBad(w), true, w);
for (const w of ['user', 'mode', '', undefined, 5]) assert.equal(A.recWhyBad(w), false, String(w));
for (const w of ['net', 'drop', 'refused', 'exit', 'spawn', 'noh264', 'overflow', 'badin', 'write', 'lost']) assert.equal(A.liveWhyBad(w), true, w);
for (const w of ['user', 'mode', 'quit', 'idle', '', undefined, 3]) assert.equal(A.liveWhyBad(w), false, String(w));

// 7) R6: không lộ khoá luồng; R4: dữ liệu lạ không ném lỗi
const leak = A.liveFailed({ msg: 'Lỗi tới rtmp://a.rtmp.youtube.com/live2/abcd-efgh-1234 rồi' });
assert.ok(!/abcd-efgh|rtmp:/.test(JSON.stringify(leak)), 'địa chỉ rtmp (có khoá) bị cắt'); assert.ok(/…/.test(leak.detail));
assert.ok(!/rtmps:\/\//.test(A.liveFailed({ msg: 'rtmps://x/y/KEY' }).detail));
for (const bad of [undefined, null, 5, 'x', [], true]) {
  for (const f of [A.fileMissing, A.netLost, A.outputLost, A.recFailed, A.liveFailed]) { const x = f(bad); assert.ok(x && Array.isArray(x.actions) && typeof x.title === 'string', 'giá trị lạ vẫn ra cảnh báo hợp lệ'); }
  assert.doesNotThrow(() => { const q = A.create(); q.set('k', bad); q.set(bad, bad); q.dismiss(bad); q.list(bad); });
}
e = A.create(); assert.equal(e.set('', { title: 'x' }), 'none', 'khoá rỗng bị bỏ'); assert.equal(e.set('k', { title: 'x'.repeat(500), detail: 'y'.repeat(900), level: 'weird', actions: [{ id: 'a' }, { id: 1 }, null, { id: 'b' }, { id: 'c' }, { id: 'd' }] }), 'raised');
let it = e.list().items[0]; assert.ok(it.title.length <= 80 && it.detail.length <= 220, 'cắt độ dài'); assert.equal(it.level, 'warn', 'mức lạ → vàng'); assert.equal(it.actions.length, 3, 'tối đa 3 nút / dòng');
e.reset(); assert.equal(e.size(), 0);

// 8) phần nối: main (alertOffline), dashboard (hooks, dải, KARAOKE), html/css, không phá cũ
const main = read('main/main.js'), dash = read('renderer/dashboard.js'), html = read('renderer/dashboard.html'), src = read('renderer/dashboard.src.css'), rem = read('renderer/dashboard.css');
assert.ok(/alertOffline: go =>/.test(main), 'main có alertOffline');
const ao = main.slice(main.indexOf('alertOffline: go =>'), main.indexOf('alertOffline: go =>') + 600);
assert.ok(/ctl\.hasOffline\(it\)/.test(ao) && /ctl\.playNow\(it\.itemId\)/.test(ao), 'dùng đúng hàm có sẵn của bộ điều khiển');
assert.ok(/if \(go !== true\) return \{ count: hit\.length \}/.test(ao), 'gọi không kèm true chỉ ĐẾM, không phát gì');
assert.ok(!/(writeFile|unlink|rmSync|store\.set)/.test(ao), 'không ghi gì');
assert.ok(/<section id="alertBar" class="alertbar led-only" role="alert"[^>]*hidden><\/section>/.test(html), 'dải cảnh báo là led-only (KARAOKE ẩn), có role=alert');
assert.ok(/<script src="showalerts\.js"><\/script>/.test(html) && html.indexOf('showalerts.js') < html.indexOf('dashboard.js"'), 'nạp showalerts.js trước dashboard.js');
assert.ok(html.indexOf('id="alertBar"') < html.indexOf('id="showBar"'), 'dải nằm TRONG luồng, phía trên hàng nút Tầng 1 (không che)');
assert.ok(/\.alertbar\{flex:none;display:flex/.test(src) && !/\.alertbar\{[^}]*position:(absolute|fixed)/.test(src), 'CSS: trong luồng, không absolute/fixed');
assert.ok(/\.alertbar\s*\{[^}]*margin-top:0\.625rem/.test(rem) || /\.alertbar\{[^}]*0\.625rem/.test(rem), 'dashboard.css đã sinh lại từ nguồn (R7)');
for (const h of ['rec(info)', 'live(info)', 'file(d)']) assert.ok(dash.includes(h), 'hook ' + h);
assert.ok(/window\.__alHooks\.rec\(info\)/.test(dash) && /window\.__alHooks\.live\(info\)/.test(dash), 'recOnStop / lvOnEnd gọi hook');
assert.ok(/window\.__alHooks\.file\(\{ name: d\.name/.test(dash), 'Tự chạy bỏ qua clip mất file → có cảnh báo');
assert.ok(/'sub-bg'/.test(dash) && /'offline-switch'/.test(dash) && /'rec-retry'/.test(dash) && /'live-retry'/.test(dash) && /'reopen-led'/.test(dash), 'đủ hành động sửa nhanh');
assert.ok(/A\.shouldShow\(curMode\(\)\)/.test(dash), 'chỉ FULL/SMIX');
assert.ok(!/localStorage\.setItem\('alBeep'/.test(dash), 'bíp không tự bật');
console.log('showalerts-test: OK');
