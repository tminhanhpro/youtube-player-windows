'use strict';
// UX.6 (logic thuần) — ĐANG DIỄN: lệnh nguy hiểm bị chặn tới khi giữ đủ thời gian · Tầng 2/3 ẩn · khẩn cấp luôn chạy · KARAOKE không đổi (R15)
// · bộ đếm giữ nút · powerSaveBlocker (bản giả) bật/thả đúng lúc (ĐANG DIỄN ∧ Output mở; tắt LED / tắt ĐANG DIỄN / thoát thì thả).
const assert = require('assert');
const C = require('../renderer/commands'), SM = require('../renderer/showmode'), G = require('../main/showguard');

// ---- sổ lệnh thật, run = ghi lại id
const reg = C.create(), ran = [];
for (const d of C.DEFAULTS) assert.ok(reg.register(Object.assign({}, d, { run: () => ran.push(d.id) })), 'đăng ký ' + d.id);
const sm = SM.create();

// CHUẨN BỊ (mặc định): mọi lệnh 'free', chạy như cũ
assert.equal(sm.isLive(), false);
for (const c of reg.list()) assert.equal(sm.classify(c, 'FULL'), 'free', 'CHUẨN BỊ: ' + c.id + ' tự do');
assert.deepEqual(sm.run(reg, 'cut', { mode: 'FULL' }), { ok: true }); assert.equal(ran.pop(), 'cut');

// ĐANG DIỄN
assert.equal(sm.setLive(true), true);
const V = id => sm.classify(reg.get(id), 'FULL');
// Tầng 1 tự do
for (const id of ['cut', 'fade', 'ftb', 'go', 'play', 'next', 'mc', 'fade-music', 'cheer', 'led-open', 'karaoke-led', 'tpl-event', 'map-led', 'led-replay', 'autorun', 'mode', 'lamp-rec', 'lamp-live']) assert.equal(V(id), 'free', id + ' Tầng 1 phải tự do');
// khẩn cấp LUÔN tự do (R13)
for (const id of SM.EMERGENCY) assert.equal(V(id), 'free', id + ' không bao giờ bị khoá');
// việc nguy hiểm = giữ
for (const id of ['led-close', 'proj-open', 'proj-new', 'reset-defaults', 'proj-undo', 'clip-del', 'tab-del', 'out-fs']) assert.equal(V(id), 'hold', id + ' phải giữ');
// mở Cài đặt (nơi đổi độ phân giải, Về mặc định...) = giữ
for (const id of ['settings-app', 'settings-win']) assert.equal(V(id), 'hold', id + ' phải giữ');
// phần còn lại Tầng 2/3 = ẩn
for (const id of ['download', 'proj-save', 'out-toggle', 'out-refresh', 'prep', 'prep-check', 'qr', 'theme', 'record', 'live', 'tpl-edit', 'clip-loop', 'tab-add', 'led-opts']) assert.equal(V(id), 'hide', id + ' phải ẩn');
// không lệnh nào mà (danger|confirm|sec) lại 'free' hoặc 'hide' khi ĐANG DIỄN, trừ khẩn cấp
for (const c of reg.list()) if ((c.danger || c.confirm || c.sec) && !SM.EMERGENCY.includes(c.id)) assert.equal(sm.classify(c, 'FULL'), 'hold', c.id);

// KARAOKE giữ nguyên (R15): ĐANG DIỄN không áp dụng
for (const c of reg.list()) assert.equal(sm.classify(c, 'KARAOKE'), 'free', 'KARAOKE ' + c.id);

// run: chặn / giữ / chạy
assert.deepEqual(sm.run(reg, 'download', { mode: 'FULL' }), { ok: false, reason: 'live-hidden' });
assert.deepEqual(sm.run(reg, 'led-close', { mode: 'FULL' }), { ok: false, reason: 'hold' });
assert.deepEqual(sm.run(reg, 'led-close', { mode: 'FULL', held: false }), { ok: false, reason: 'hold' });
assert.deepEqual(sm.run(reg, 'led-close', { mode: 'FULL', held: 'yes' }), { ok: false, reason: 'hold' }, 'chỉ held === true mới tính');
assert.deepEqual(sm.run(reg, 'nope', { mode: 'FULL' }), { ok: false, reason: 'unknown' });
assert.equal(ran.length, 0, 'chưa lệnh nào bị chạy lọt');
assert.deepEqual(sm.run(reg, 'led-close', { mode: 'FULL', held: true }), { ok: true }); assert.equal(ran.pop(), 'led-close', 'giữ đủ = chạy (kể cả lệnh confirm)');
assert.deepEqual(sm.run(reg, 'blackout', { mode: 'FULL' }), { ok: true }); assert.equal(ran.pop(), 'blackout');
assert.deepEqual(sm.run(reg, 'cut', { mode: 'FULL' }), { ok: true }); assert.equal(ran.pop(), 'cut');
assert.deepEqual(sm.run(reg, 'cut', { mode: 'KARAOKE' }), { ok: false, reason: 'mode' }, 'lý do của sổ lệnh vẫn được giữ');
// phím tắt
assert.equal(sm.hotkeyVerdict(reg, 'Ctrl+O', 'FULL'), 'hold', 'Ctrl+O khi ĐANG DIỄN phải giữ');
assert.equal(sm.hotkeyVerdict(reg, 'Ctrl+S', 'FULL'), 'hide', 'Ctrl+S là Tầng 2 -> ẩn khi ĐANG DIỄN');
assert.equal(sm.hotkeyVerdict(reg, 'M', 'FULL'), 'free');
assert.equal(sm.hotkeyVerdict(reg, 'Ctrl+O', 'KARAOKE'), 'free');
assert.equal(sm.hotkeyVerdict(reg, 'Z', 'FULL'), 'free', 'phím không có trong sổ = không đụng');
// setLive chỉ nhận true đúng nghĩa
assert.equal(sm.setLive('true'), false); assert.equal(sm.setLive(1), false); assert.equal(sm.setLive({}), false); assert.equal(sm.isLive(), false);
assert.equal(sm.classify(reg.get('led-close'), 'FULL'), 'free', 'tắt ĐANG DIỄN: về CHUẨN BỊ');

// ---- thời gian giữ
assert.equal(SM.DEFAULT_HOLD_MS, 1500); assert.equal(sm.holdMs, 1500);
assert.equal(SM.normHoldMs('x'), 1500); assert.equal(SM.normHoldMs(10), 500); assert.equal(SM.normHoldMs(99999), 5000); assert.equal(SM.normHoldMs(2000), 2000);
assert.equal(SM.create({ holdMs: 2500 }).holdMs, 2500);
const h = SM.createHold({ ms: 1500 });
assert.equal(h.active(), false); assert.equal(h.progress(100), 0); assert.equal(h.tick(100), false);
h.begin('led-close', 1000);
assert.equal(h.active(), true); assert.equal(h.key(), 'led-close');
assert.equal(h.progress(1000), 0); assert.ok(Math.abs(h.progress(1750) - 0.5) < 1e-9); assert.equal(h.progress(99999), 1);
assert.equal(h.tick(2499), false, '1499 ms chưa đủ');
assert.equal(h.tick(2500), true, '1500 ms đủ');
assert.equal(h.tick(2600), false, 'chỉ báo đúng MỘT lần');
h.cancel(); assert.equal(h.active(), false); assert.equal(h.key(), ''); assert.equal(h.tick(99999), false, 'huỷ rồi thì không còn chạy');
h.begin('a', 0); h.cancel(); h.begin('b', 5000); assert.equal(h.tick(6499), false); assert.equal(h.tick(6500), true, 'bắt đầu lại tính từ mốc mới');
assert.equal(SM.createHold().ms, 1500);

// ---- chống ngủ máy (powerSaveBlocker giả)
function fakeBlocker() { const o = { started: [], stopped: [], fail: false, id: 7, start(t) { if (o.fail) throw new Error('x'); o.started.push(t); return o.id; }, stop(i) { o.stopped.push(i); } }; return o; }
const fb = fakeBlocker(), g = G.createShowGuard({ blocker: fb });
assert.throws(() => G.createShowGuard({}), /blocker/); assert.throws(() => G.createShowGuard({ blocker: { start() {} } }), /blocker/);
assert.deepEqual(g.state(), { live: false, output: false, blocking: false });
g.setOutput(true); assert.equal(fb.started.length, 0, 'Output mở nhưng chưa ĐANG DIỄN: chưa chặn');
g.setOutput(false);
g.setLive(true); assert.equal(fb.started.length, 0, 'ĐANG DIỄN nhưng LED chưa mở: chưa chặn');
let s = g.setOutput(true); assert.deepEqual(fb.started, ['prevent-display-sleep']); assert.equal(s.blocking, true, 'cả hai bật: chặn ngủ màn hình');
g.setOutput(true); g.setLive(true); assert.equal(fb.started.length, 1, 'bật lặp lại không chặn thêm lần nữa');
s = g.setOutput(false); assert.deepEqual(fb.stopped, [7]); assert.equal(s.blocking, false); assert.equal(s.live, true, 'tắt LED: thả chặn, vẫn ĐANG DIỄN');
g.setOutput(true); assert.equal(fb.started.length, 2, 'mở LED lại khi còn ĐANG DIỄN: chặn lại');
s = g.setLive(false); assert.deepEqual(fb.stopped, [7, 7]); assert.equal(s.blocking, false, 'tắt ĐANG DIỄN: thả');
g.setLive(true); assert.equal(fb.started.length, 3);
s = g.release(); assert.deepEqual(s, { live: false, output: false, blocking: false }); assert.equal(fb.stopped.length, 3, 'thoát app: thả hết');
g.release(); assert.equal(fb.stopped.length, 3, 'thả hai lần không dừng hai lần');
g.setLive('true'); g.setOutput(1); assert.equal(g.state().live, false); assert.equal(g.state().output, false, 'giá trị lạ = tắt (R4)');
// blocker lỗi không làm hỏng luồng
const fb2 = fakeBlocker(); fb2.fail = true; const g2 = G.createShowGuard({ blocker: fb2 });
g2.setOutput(true); s = g2.setLive(true); assert.equal(s.blocking, false, 'không chặn được thì báo không chặn, không ném lỗi');
fb2.fail = false; g2.setLive(false); g2.setLive(true); assert.equal(g2.state().blocking, true, 'lần sau chặn được thì chặn');
// id 0 là id hợp lệ
const fb3 = fakeBlocker(); fb3.id = 0; const g3 = G.createShowGuard({ blocker: fb3 }); g3.setLive(true); g3.setOutput(true); g3.setLive(false); assert.deepEqual(fb3.stopped, [0], 'id 0 vẫn được thả');

// ---- nối dây ở main (đọc mã: chống bản sửa sau làm rơi nối)
const fs = require('fs'), path = require('path');
const mainSrc = fs.readFileSync(path.join(__dirname, '..', 'main', 'main.js'), 'utf8'), tvSrc = fs.readFileSync(path.join(__dirname, '..', 'main', 'tv.js'), 'utf8');
assert.ok(/powerSaveBlocker[^}]*}\s*=\s*require\('electron'\)/.test(mainSrc), 'main.js lấy powerSaveBlocker từ electron');
assert.ok(/showModeGet:/.test(mainSrc) && /showModeSet:/.test(mainSrc), 'có hai lệnh showModeGet/showModeSet');
assert.ok(/onActive:\s*a\s*=>/.test(mainSrc) && /this\.d\.onActive/.test(tvSrc), 'Output mở/tắt báo cho bộ chống ngủ');
assert.ok(/uiMode === 'KARAOKE' && showGuard\(\)\.state\(\)\.live/.test(mainSrc), 'sang KARAOKE thì ĐANG DIỄN tự tắt');
assert.ok(/_showGuard\.release\(\)/.test(mainSrc), 'thoát app thì thả chống ngủ');
assert.ok(!/showMode/.test(fs.readFileSync(path.join(__dirname, '..', 'main', 'server.js'), 'utf8')), 'không có đường từ điện thoại (R3)');

// ---- UX.6b: công tắc CHUẨN BỊ ⇄ ĐANG DIỄN
{
  const reg2 = C.create(); for (const d of C.DEFAULTS) reg2.register(Object.assign({}, d, { run: () => ran.push(d.id) }));
  const c = reg2.get('show-mode'); assert.ok(c, 'sổ lệnh có show-mode'); assert.equal(c.tier, 1, 'công tắc ở Tầng 1 (ngoài mặt)'); assert.ok(!c.danger && !c.confirm, 'Tầng 1 không được danger/confirm (R13)');
  assert.deepEqual(c.modes, ['FULL', 'SMIX'], 'không có ở KARAOKE (R15)'); assert.equal(c.el, 'liveSw');
  const s2 = SM.create();
  assert.equal(s2.classify(c, 'FULL'), 'free', 'CHUẨN BỊ: vào ĐANG DIỄN chỉ 1 cú bấm');
  s2.setLive(true);
  assert.equal(s2.classify(c, 'FULL'), 'hold', 'ĐANG DIỄN: rời phải giữ nút'); assert.equal(s2.classify(c, 'SMIX'), 'hold'); assert.equal(s2.classify(c, 'KARAOKE'), 'free');
  ran.length = 0; assert.deepEqual(s2.run(reg2, 'show-mode', { mode: 'FULL' }), { ok: false, reason: 'hold' }); assert.equal(ran.length, 0, 'bấm thường không rời được');
  assert.deepEqual(s2.run(reg2, 'show-mode', { mode: 'FULL', held: true }), { ok: true }); assert.deepEqual(ran, ['show-mode'], 'giữ đủ thì chạy');
  assert.deepEqual(SM.LEAVE_IDS, ['show-mode']);
}
// ---- UX.6b: nối dây giao diện (đọc mã, chống bản sửa sau làm rơi nối; chạy thật ở showmode-ui-test.js)
{
  const fs2 = require('fs'), path2 = require('path'), rd2 = f => fs2.readFileSync(path2.join(__dirname, '..', f), 'utf8');
  const html = rd2('renderer/dashboard.html'), js = rd2('renderer/dashboard.js'), css = rd2('renderer/dashboard.src.css'), cssOut = rd2('renderer/dashboard.css');
  assert.ok(/<button id="liveSw" class="[^"]*\bled-only\b/.test(html), 'công tắc có class led-only: KARAOKE không thấy (R15)');
  assert.ok(html.indexOf('showmode.js') > html.indexOf('commands.js') && html.indexOf('showmode.js') < html.indexOf('dashboard.js"'), 'showmode.js nạp sau commands.js, trước dashboard.js');
  assert.ok(/showModeSet', \[!live\]/.test(js) && /showModeGet/.test(js) && /bridge\.on\('show-mode'/.test(js), 'dashboard.js gọi showModeGet/Set và nghe show-mode');
  assert.ok(/classList\.toggle\('m-live', on\)/.test(js) && /active = \(\) => live && mode\(\) !== 'KARAOKE'/.test(js), 'm-live chỉ bật ngoài KARAOKE');
  assert.ok(/reg\.run = \(id, ctx\)/.test(js) && /held: true/.test(js), 'mọi lệnh đi qua luật ĐANG DIỄN; giữ đủ mới chạy');
  assert.ok(/hotkeyVerdict/.test(js), 'phím tắt (Ctrl+O...) cũng qua luật');
  for (const sel of ['body.m-live [data-live="hide"]', 'body.m-live [data-live="hold"]', '.holding', '.livesw']) assert.ok(css.includes(sel), 'CSS nguồn có ' + sel);
  assert.ok(cssOut.includes('m-live') && /\.livesw\{/.test(cssOut), 'dashboard.css đã sinh lại từ dashboard.src.css (R7)');
  // mọi luật m-live trong CSS đều bắt đầu bằng body.m-live (không rò sang KARAOKE: lớp này không bao giờ bật ở KARAOKE)
  for (const m of css.split('\n').filter(l => l.includes('m-live'))) assert.ok(/(^|[,}])\s*body\.m-live\b/.test(m) || m.startsWith('/*'), 'luật m-live phải gắn body.m-live: ' + m.slice(0, 60));
}

// UX.9b — lệnh đã GHIM ra ngoài dùng được khi ĐANG DIỄN (như Tầng 1); lệnh nguy hiểm/Cài đặt không ghim được nên vẫn 'hold'; KARAOKE không đổi
{
  const s3 = SM.create(); s3.setLive(true);
  assert.equal(s3.classify(reg.get('download'), 'FULL'), 'hide', 'chưa ghim: ẩn');
  s3.setPinned(['download', 'tpl-edit']);
  assert.equal(s3.classify(reg.get('download'), 'FULL'), 'free', 'đã ghim: dùng được'); assert.equal(s3.classify(reg.get('tpl-edit'), 'FULL'), 'free'); assert.equal(s3.classify(reg.get('qr'), 'FULL'), 'hide', 'không ghim: vẫn ẩn');
  s3.setPinned(['led-close', 'reset-defaults', 'settings-win', 'show-mode']); for (const id of ['led-close', 'reset-defaults', 'settings-win', 'show-mode']) assert.equal(s3.classify(reg.get(id), 'FULL'), 'hold', id + ' vẫn phải giữ nút dù ai đó nhét vào danh sách ghim');
  s3.setPinned(['download']); const calls = []; const fake = { get: reg.get, list: reg.list, run: (id) => { calls.push(id); return { ok: true }; } };
  assert.deepEqual(s3.run(fake, 'download', { mode: 'FULL' }), { ok: true }); assert.deepEqual(calls, ['download'], 'chạy thật qua sổ');
  assert.equal(s3.run(fake, 'qr', { mode: 'FULL' }).reason, 'live-hidden');
  s3.setPinned('rác'); assert.equal(s3.classify(reg.get('download'), 'FULL'), 'hide', 'giá trị lạ -> không ghim gì'); s3.setPinned([1, null, 'download']); assert.equal(s3.classify(reg.get('download'), 'FULL'), 'free');
  assert.equal(s3.classify(reg.get('download'), 'KARAOKE'), 'free', 'KARAOKE: luôn tự do'); s3.setLive(false); assert.equal(s3.classify(reg.get('qr'), 'FULL'), 'free', 'CHUẨN BỊ: mọi lệnh tự do');
  assert.equal(SM.create().classify(reg.get('download'), 'FULL'), 'free', 'chưa ĐANG DIỄN: tự do (không rò trạng thái giữa các sổ)');
}

console.log('showmode-test: OK');
