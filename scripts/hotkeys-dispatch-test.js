'use strict';
// U17.2 — Bộ phân phối phím tắt tuỳ chỉnh (renderer/hotkeys-run.js, logic thuần với `env` giả) + phần dữ liệu ở main:
// bàn phím -> chuỗi phím chuẩn (khớp main/hotkeys.js), chọn mục theo chế độ, bỏ qua khi đang gõ/hộp thoại/giữ phím, 16 hành động gọi ĐÚNG lệnh có sẵn,
// view() cho giao diện, lưu ở Settings, kênh IPC chỉ của cửa sổ chủ (không có ở server.js cho điện thoại), 4 phép thử đột biến bị bắt.
const fs = require('fs'), path = require('path'), assert = require('assert');
const H = require('../main/hotkeys'), R = require('../renderer/hotkeys-run');
let n = 0; const ok = (c, m) => { assert.ok(c, m); n++; }; const eq = (a, b, m) => { assert.deepStrictEqual(a, b, m); n++; };
const read = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');

// ---- 1) bàn phím -> chuỗi phím chuẩn (luôn là dạng main/hotkeys.js hiểu và giữ nguyên)
const ev = (o) => Object.assign({ key: '', code: '', ctrlKey: false, altKey: false, shiftKey: false, metaKey: false, getModifierState: () => false }, o);
const cases = [
  [{ key: 'a', code: 'KeyA' }, 'A'], [{ key: 'A', code: 'KeyA', shiftKey: true }, 'Shift+A'], [{ key: 'q', code: 'KeyQ', ctrlKey: true, altKey: true }, 'Ctrl+Alt+Q'],
  [{ key: 'F9', code: 'F9' }, 'F9'], [{ key: 'F5', code: 'F5', ctrlKey: true, shiftKey: true }, 'Ctrl+Shift+F5'], [{ key: 'F24', code: 'F24' }, 'F24'],
  [{ key: '!', code: 'Digit1', shiftKey: true }, 'Shift+1'], [{ key: '1', code: 'Digit1', ctrlKey: true }, 'Ctrl+1'], [{ key: '0', code: 'Digit0' }, '0'],
  [{ key: '1', code: 'Numpad1' }, 'Num1'], [{ key: 'End', code: 'Numpad1' }, 'Num1'], [{ key: '+', code: 'NumpadAdd' }, 'NumAdd'], [{ key: '-', code: 'NumpadSubtract' }, 'NumSub'],
  [{ key: '*', code: 'NumpadMultiply' }, 'NumMult'], [{ key: '/', code: 'NumpadDivide' }, 'NumDiv'], [{ key: '.', code: 'NumpadDecimal' }, 'NumDec'],
  [{ key: ' ', code: 'Space' }, 'Space'], [{ key: 'Enter', code: 'Enter' }, 'Enter'], [{ key: 'Enter', code: 'NumpadEnter' }, 'Enter'], [{ key: 'Escape', code: 'Escape' }, 'Escape'],
  [{ key: 'ArrowUp', code: 'ArrowUp', ctrlKey: true }, 'Ctrl+Up'], [{ key: 'ArrowLeft', code: 'ArrowLeft' }, 'Left'], [{ key: 'PageDown', code: 'PageDown' }, 'PageDown'],
  [{ key: 'Home', code: 'Home', altKey: true }, 'Alt+Home'], [{ key: 'Delete', code: 'Delete' }, 'Delete'], [{ key: 'Backspace', code: 'Backspace' }, 'Backspace'],
  [{ key: ',', code: 'Comma', altKey: true }, 'Alt+,'], [{ key: '/', code: 'Slash', ctrlKey: true }, 'Ctrl+/'], [{ key: '[', code: 'BracketLeft' }, '['], [{ key: '\\', code: 'Backslash' }, '\\'],
  [{ key: '`', code: 'Backquote' }, '`'], [{ key: '\'', code: 'Quote' }, '\''], [{ key: ';', code: 'Semicolon' }, ';'], [{ key: '-', code: 'Minus' }, '-'], [{ key: '=', code: 'Equal' }, '='], [{ key: '.', code: 'Period' }, '.'],
  [{ key: 'ф', code: 'KeyA' }, 'A'],                                  // bố cục không phải Latin: lấy theo vị trí phím
  [{ key: 'q', code: 'KeyA' }, 'Q']                                    // AZERTY: lấy theo ký tự gõ ra
];
for (const [o, want] of cases) { const got = R.eventToAccel(ev(o)); eq(got, want, JSON.stringify(o)); eq(H.normAccel(got), got, 'main/hotkeys.js giữ nguyên «' + got + '»'); }
for (const o of [{ key: 'Control', code: 'ControlLeft', ctrlKey: true }, { key: 'Shift', code: 'ShiftLeft', shiftKey: true }, { key: 'Alt', code: 'AltRight', altKey: true }, { key: 'Meta', code: 'MetaLeft', metaKey: true },
  { key: 'a', code: 'KeyA', metaKey: true }, { key: 'Dead', code: 'KeyE' }, { key: 'CapsLock', code: 'CapsLock' }, { key: 'ContextMenu', code: 'ContextMenu' }, { key: 'MediaPlayPause', code: 'MediaPlayPause' }, { key: 'x', code: '' }])
  eq(R.eventToAccel(ev(o)), o.key === 'x' ? 'X' : null, 'không phải tổ hợp hợp lệ: ' + o.key);
eq(R.eventToAccel(ev({ key: 'q', code: 'KeyQ', ctrlKey: true, altKey: true, getModifierState: m => m === 'AltGraph' })), null, 'AltGr (gõ ký tự) không phải phím tắt');
eq(R.eventToAccel(null), null); eq(R.eventToAccel(undefined), null);

// ---- 2) chọn mục theo phím + chế độ
const L1 = H.view([
  { action: 'clip-play', arg: { n: 3 }, accel: 'Ctrl+Alt+3' }, { action: 'smix-col', arg: { col: 3 }, accel: 'Ctrl+Alt+3' },   // cùng phím, hai chế độ khác nhau: được phép
  { action: 'cut', accel: 'F9' }, { action: 'blackout', accel: 'F10' }, { action: 'master-up', arg: { step: 10 }, accel: 'Ctrl+Up' }, { action: 'cut', accel: 'M' }, { action: 'fade', accel: 'F9' }]);
eq(L1.active.map(e => e.id), ['hk1', 'hk2', 'hk3', 'hk4', 'hk5'], 'mục trùng phím cố định (M) và trùng nhau (F9 lần 2) không có hiệu lực');
eq(L1.conflicts.map(c => c.kind).sort(), ['DUP', 'FIXED']);
eq(R.find(L1.active, 'Ctrl+Alt+3', 'FULL').action, 'clip-play'); eq(R.find(L1.active, 'Ctrl+Alt+3', 'SMIX').action, 'smix-col');
eq(R.find(L1.active, 'Ctrl+Alt+3', 'KARAOKE'), null, 'KARAOKE không có hành động nào của FULL/SMIX');
eq(R.find(L1.active, 'F9', 'FULL').cmd, 'cut'); eq(R.find(L1.active, 'F9', 'SMIX'), null, 'Cut chỉ ở FULL');
eq(R.find(L1.active, 'F10', 'KARAOKE').action, 'blackout', 'Blackout dùng được cả 3 chế độ');
eq(R.find(L1.active, 'F11', 'FULL'), null); eq(R.find(null, 'F9', 'FULL'), null); eq(R.find(L1.active, null, 'FULL'), null);
ok(R.find(L1.active, 'Ctrl+Up', 'SMIX').repeat === true && R.find(L1.active, 'F9', 'FULL').repeat === false, 'chỉ Master được lặp khi giữ phím');
eq(H.REPEAT, ['master-up', 'master-down']);
for (const e of L1.active) eq(Object.keys(e).sort(), ['accel', 'action', 'arg', 'cmd', 'id', 'label', 'modes', 'repeat'], 'mục gửi giao diện đủ trường');

// ---- 3) đang gõ chữ
const el = (tagName, type, extra) => Object.assign({ tagName, type: type || '' }, extra || {});
for (const t of [el('INPUT', 'text'), el('INPUT', 'search'), el('INPUT', 'number'), el('INPUT', 'password'), el('INPUT', ''), el('TEXTAREA'), el('SELECT'), el('DIV', '', { isContentEditable: true })]) ok(R.isTyping(t), 'đang gõ: ' + t.tagName + '/' + t.type);
for (const t of [el('INPUT', 'checkbox'), el('INPUT', 'range'), el('INPUT', 'button'), el('BUTTON'), el('DIV'), el('BODY'), null, undefined]) ok(!R.isTyping(t), 'không phải ô gõ: ' + (t && t.tagName));

// ---- 4) 16 hành động gọi đúng lệnh có sẵn
function fakeEnv(o) {
  o = o || {}; const log = { calls: [], cmds: [], toasts: [], clip: [], lv: 0 };
  const view = o.view || {
    layers: [{ id: 'L1', name: 'Lớp 1', hidden: false }, { id: 'L2', name: 'Lớp 2', hidden: true }, { id: 'L3', name: 'Lớp 3', hidden: false }],
    running: [{ layerId: 'L1', index: 0, clipId: 'c1', col: 0 }, { layerId: 'L3', index: 2, clipId: 'c2', col: 0 }], transport: { L3: { paused: true } }
  };
  const env = {
    mode: () => o.mode || 'FULL',
    call: async (m, a) => { log.calls.push([m, a]); if (o.reply && Object.prototype.hasOwnProperty.call(o.reply, m)) { const r = o.reply[m]; return typeof r === 'function' ? r(a) : r; } return m === 'kmixGet' ? JSON.parse(JSON.stringify(view)) : { reason: null }; },
    toast: t => log.toasts.push(t), cmdRun: (id, ctx) => { log.cmds.push([id, ctx]); return o.cmdResult || { ok: true }; },
    blocked: id => (o.blocked || []).includes(id), longView: () => { log.lv++; }, clipPlay: n => { log.clip.push(n); return o.clipResult || { ok: true }; },
    autoFail: r => 'AUTOFAIL:' + r
  };
  return { env, log };
}
const entryFor = (action, arg, accel) => H.view([{ action, arg, accel: accel || 'F9' }]).active[0];
const run = async (action, arg, o) => { const f = fakeEnv(o), r = await R.createRunner(f.env).run(entryFor(action, arg)); return { r, log: f.log }; };
(async () => {
  let x;
  // lệnh có sẵn trong sổ lệnh
  for (const [a, cmd] of [['cut', 'cut'], ['fade', 'fade'], ['quick-play', 'quick-play'], ['ftb', 'ftb'], ['blackout', 'blackout'], ['standby', 'standby']]) {
    x = await run(a, null, { mode: a === 'blackout' || a === 'standby' ? 'KARAOKE' : 'FULL' }); eq(x.r, { ok: true }); eq(x.log.cmds, [[cmd, { mode: a === 'blackout' || a === 'standby' ? 'KARAOKE' : 'FULL' }]], a + ' -> lệnh «' + cmd + '»'); eq(x.log.calls, []);
  }
  x = await run('cut', null, { blocked: ['cut'] }); eq(x.r, { ok: false, reason: 'live' }); eq(x.log.cmds, []); ok(/ĐANG DIỄN/.test(x.log.toasts[0]), 'nút đang khoá lúc diễn thì báo, không chạy');
  x = await run('fade', null, { cmdResult: { ok: false, reason: 'mode' } }); eq(x.r.ok, false); eq(x.r.reason, 'mode'); eq(x.log.toasts.length, 1);
  // Long View (cả 3 chế độ, dùng đúng hàm của phím L)
  for (const m of ['KARAOKE', 'FULL', 'SMIX']) { x = await run('longview', null, { mode: m }); eq(x.r, { ok: true }); eq(x.log.lv, 1, 'Long View ' + m); eq(x.log.cmds, []); }
  // clip lưới số N
  x = await run('clip-play', { n: 5 }); eq(x.log.clip, [5]); eq(x.r, { ok: true });
  x = await run('clip-play', { n: 2 }, { clipResult: { ok: false, reason: 'empty' } }); eq(x.r, { ok: false, reason: 'empty' });
  // SMIX: ô, cột (người dùng đếm từ 1, kmix đếm từ 0)
  x = await run('smix-cell', { layer: 2, col: 4 }, { mode: 'SMIX' }); eq(x.log.calls, [['kmixRunCell', [1, 3]]]); eq(x.r, { ok: true });
  x = await run('smix-cell', { layer: 1, col: 1 }, { mode: 'SMIX', reply: { kmixRunCell: { reason: 'EMPTY' } } }); eq(x.r, { ok: false, reason: 'EMPTY' }); eq(x.log.toasts, ['Ô này đang trống.']);
  x = await run('smix-cell', { layer: 1, col: 1 }, { mode: 'SMIX', reply: { kmixRunCell: { reason: null, queued: 'bar' } } }); ok(/Chờ nhịp/.test(x.log.toasts[0]));
  x = await run('smix-cell', { layer: 1, col: 1 }, { mode: 'SMIX', reply: { kmixRunCell: null } }); eq(x.r.reason, 'nocall');
  x = await run('smix-col', { col: 7 }, { mode: 'SMIX' }); eq(x.log.calls, [['kmixRunCol', [6]]]);
  x = await run('smix-col', { col: 7 }, { mode: 'SMIX', reply: { kmixRunCol: { reason: 'EMPTY' } } }); eq(x.r.reason, 'EMPTY'); ok(/Cột 7 chưa có clip/.test(x.log.toasts[0]));
  // SMIX: ẩn/hiện lớp (đảo trạng thái hiện tại)
  x = await run('layer-hide', { layer: 1 }, { mode: 'SMIX' }); eq(x.log.calls[1], ['kmixLayerSet', ['L1', { hidden: true }]]); ok(/Đã ẩn Lớp 1/.test(x.log.toasts[0]));
  x = await run('layer-hide', { layer: 2 }, { mode: 'SMIX' }); eq(x.log.calls[1], ['kmixLayerSet', ['L2', { hidden: false }]]); ok(/Đã hiện Lớp 2/.test(x.log.toasts[0]));
  x = await run('layer-hide', { layer: 6 }, { mode: 'SMIX' }); eq(x.r.reason, 'nolayer'); eq(x.log.calls.length, 1, 'lớp 6 không có: không ghi gì'); ok(/Không có lớp 6/.test(x.log.toasts[0]));
  x = await run('layer-hide', { layer: 1 }, { mode: 'SMIX', reply: { kmixLayerSet: { reason: 'LOCKED' } } }); eq(x.r.reason, 'LOCKED'); ok(/khoá/.test(x.log.toasts[0]));
  // SMIX: phát/dừng lớp = tạm dừng / chạy tiếp
  x = await run('layer-play', { layer: 1 }, { mode: 'SMIX' }); eq(x.log.calls[1], ['kmixTransportSet', ['L1', { paused: true }]]); ok(/Tạm dừng Lớp 1/.test(x.log.toasts[0]));
  x = await run('layer-play', { layer: 3 }, { mode: 'SMIX' }); eq(x.log.calls[1], ['kmixTransportSet', ['L3', { paused: false }]]); ok(/Chạy tiếp Lớp 3/.test(x.log.toasts[0]));
  x = await run('layer-play', { layer: 2 }, { mode: 'SMIX' }); eq(x.r.reason, 'NOTRUNNING'); eq(x.log.calls.length, 1, 'lớp chưa chạy clip: không gửi lệnh'); ok(/chưa chạy clip/.test(x.log.toasts[0]));
  // SMIX: Master ± nấc, kẹp 0..100%
  x = await run('master-down', { step: 10 }, { mode: 'SMIX', view: { layers: [], master: 0.55 } }); eq(x.log.calls[1], ['kmixMasterSet', [0.45]]); eq(x.log.toasts, ['Master 45%']);
  x = await run('master-up', { step: 10 }, { mode: 'SMIX', view: { layers: [] } }); eq(x.log.calls.length, 1, 'đang 100%: tăng thêm không gửi lệnh'); eq(x.log.toasts, ['Master 100%']);
  x = await run('master-up', { step: 25 }, { mode: 'SMIX', view: { layers: [], master: 0.9 } }); eq(x.log.calls[1], ['kmixMasterSet', [1]]);
  x = await run('master-down', { step: 25 }, { mode: 'SMIX', view: { layers: [], master: 0.1 } }); eq(x.log.calls[1], ['kmixMasterSet', [0]]);
  x = await run('master-down', { step: 5 }, { mode: 'SMIX', view: { layers: [], master: 0.3 } }); eq(x.log.calls[1], ['kmixMasterSet', [0.25]], 'không lệch số lẻ');
  x = await run('master-up', null, { mode: 'SMIX', view: { layers: [], master: 0.5 } }); eq(x.log.calls[1], ['kmixMasterSet', [0.55]], 'không ghi số nấc thì mặc định 5%');
  // Tự chạy
  x = await run('auto-next', null); eq(x.log.calls, [['autoRunNext', []]]); eq(x.r, { ok: true });
  x = await run('auto-stop', null); eq(x.log.calls, [['autoRunStop', []]]);
  x = await run('auto-next', null, { reply: { autoRunNext: { ok: false, reason: 'EMPTY' } } }); eq(x.r.ok, false); eq(x.log.toasts, ['AUTOFAIL:EMPTY']);
  x = await run('auto-stop', null, { reply: { autoRunStop: null } }); eq(x.r.reason, 'nocall');

  // ---- 5) an toàn của bộ chạy
  { const f = fakeEnv({ mode: 'FULL' }); const en = entryFor('smix-col', { col: 1 }); eq(await R.createRunner(f.env).run(en), { ok: false, reason: 'mode' }); eq(f.log.calls, [], 'sai chế độ: không gọi gì'); }
  { const f = fakeEnv(); eq(await R.createRunner(f.env).run(null), { ok: false, reason: 'bad' }); eq(await R.createRunner(f.env).run({ action: 'nope', modes: ['FULL'] }), { ok: false, reason: 'unknown' }); }
  { const f = fakeEnv({ mode: 'SMIX' }); f.env.call = async () => { throw new Error('boom'); }; const r = await R.createRunner(f.env).run(entryFor('smix-col', { col: 1 })); eq(r.ok, false); ok(f.log.toasts.length >= 1, 'lỗi IPC: báo, không ném'); }
  { const f = fakeEnv({ mode: 'SMIX' }); f.env.cmdRun = () => { throw new Error('boom'); }; f.env.mode = () => 'FULL'; const r = await R.createRunner(f.env).run(entryFor('cut', null)); eq(r, { ok: false, reason: 'error' }); }
  { // đang chạy dở thì bỏ lần bấm dồn
    const f = fakeEnv({ mode: 'SMIX' }); let release; const gate = new Promise(r => { release = r; });
    f.env.call = async (m, a) => { f.log.calls.push([m, a]); if (m === 'kmixRunCol') await gate; return { reason: null }; };
    const rn = R.createRunner(f.env), en = entryFor('smix-col', { col: 2 }), p1 = rn.run(en), r2 = await rn.run(en);
    eq(r2, { ok: false, reason: 'busy' }); release(); eq(await p1, { ok: true }); eq(f.log.calls.filter(c => c[0] === 'kmixRunCol').length, 1, 'chỉ chạy một lần');
    eq(await rn.run(en), { ok: true }, 'xong rồi thì bấm lại được');
  }

  // ---- 6) bộ xử lý keydown
  const mk = (o, extra) => { const e = ev(o); e.target = (extra && extra.target) || el('BODY'); e.repeat = !!(extra && extra.repeat); e.isComposing = !!(extra && extra.isComposing); e.pd = 0; e.sp = 0; e.preventDefault = () => { e.pd++; }; e.stopPropagation = () => { e.sp++; }; return e; };
  const tick = () => new Promise(r => setTimeout(r, 5));
  const ran = []; const handler = (active, mode, blocked) => R.createHandler({ active: () => active, mode: () => mode, blocked: () => !!blocked, run: en => { ran.push(en.id); return Promise.resolve(); } });
  const A = H.view([{ action: 'cut', accel: 'F9' }, { action: 'master-up', arg: { step: 5 }, accel: 'Ctrl+Up' }, { action: 'blackout', accel: 'Ctrl+Alt+B' }]).active;
  let e = mk({ key: 'F9', code: 'F9' }); eq(handler(A, 'FULL')(e), true); eq([e.pd, e.sp], [1, 1], 'phím đã xử lý thì chặn mặc định và không lan tiếp'); await tick(); eq(ran, ['hk1']);
  ran.length = 0; e = mk({ key: 'F9', code: 'F9' }, { repeat: true }); eq(handler(A, 'FULL')(e), true); eq(e.pd, 1, 'giữ phím vẫn chặn mặc định'); await tick(); eq(ran, [], 'nhưng KHÔNG bắn lặp');
  e = mk({ key: 'ArrowUp', code: 'ArrowUp', ctrlKey: true }, { repeat: true }); eq(handler(A, 'SMIX')(e), true); await tick(); eq(ran, ['hk2'], 'Master chạy lặp khi giữ phím');
  ran.length = 0;
  for (const [what, e2, h] of [
    ['danh sách rỗng', mk({ key: 'F9', code: 'F9' }), handler([], 'FULL')],
    ['sai chế độ', mk({ key: 'F9', code: 'F9' }), handler(A, 'SMIX')],
    ['đang gõ vào ô chữ', mk({ key: 'F9', code: 'F9' }, { target: el('INPUT', 'text') }), handler(A, 'FULL')],
    ['đang có hộp thoại', mk({ key: 'F9', code: 'F9' }), handler(A, 'FULL', true)],
    ['đang gõ tiếng Việt (IME)', mk({ key: 'F9', code: 'F9' }, { isComposing: true }), handler(A, 'FULL')],
    ['phím không gán', mk({ key: 'F8', code: 'F8' }), handler(A, 'FULL')],
    ['chỉ bấm phím bổ trợ', mk({ key: 'Control', code: 'ControlLeft', ctrlKey: true }), handler(A, 'FULL')],
    ['phím Windows', mk({ key: 'F9', code: 'F9', metaKey: true }), handler(A, 'FULL')]
  ]) { eq(h(e2), false, what); eq([e2.pd, e2.sp], [0, 0], what + ': không đụng tới sự kiện'); }
  await tick(); eq(ran, [], 'không bị bỏ qua nhầm thành chạy');
  e = mk({ key: 'b', code: 'KeyB', ctrlKey: true, altKey: true }); eq(handler(A, 'KARAOKE')(e), true, 'Blackout bấm được cả ở KARAOKE'); await tick(); eq(ran, ['hk3']);
  { let threw = false; const h = R.createHandler({ active: () => A, mode: () => 'FULL', blocked: () => false, run: () => { throw new Error('x'); } }); try { h(mk({ key: 'F9', code: 'F9' })); await tick(); } catch (er) { threw = true; } ok(!threw, 'lệnh lỗi không làm hỏng bộ xử lý phím'); }

  // ---- 7) dữ liệu ở main: Settings + kênh IPC chỉ của cửa sổ chủ + Về mặc định không đụng + file cài đặt
  const { Settings } = require('../main/store'); const mem = {}; const store = { get: (k, d) => (mem[k] === undefined ? d : JSON.parse(JSON.stringify(mem[k]))), set: (k, v) => { mem[k] = JSON.parse(JSON.stringify(v)); } };
  const S = new Settings(store);
  eq(S.hotkeys, [], 'mặc định rỗng: app y như cũ'); S.hotkeys = [{ action: 'cut', accel: 'ctrl+f5' }, { action: 'rác', accel: 'F9' }, { action: 'clip-play', arg: { n: 99 }, accel: 'F6' }];
  eq(S.hotkeys, [{ id: 'hk1', action: 'cut', arg: null, accel: 'Ctrl+F5' }], 'lưu chuẩn hoá, bỏ mục hỏng'); mem.hotkeys = 'hỏng'; eq(S.hotkeys, [], 'dữ liệu hỏng -> rỗng, không ném lỗi'); mem.hotkeys = undefined;
  const SR = require('../main/settingsreset'); ok(SR.KEPT.includes('hotkeys') && !SR.KEYS.includes('hotkeys'), '«Về mặc định» không xoá phím tắt của người dùng');
  const main = read('main/main.js'), srv = read('main/server.js'), html = read('renderer/dashboard.html'), dash = read('renderer/dashboard.js'), pkg = read('package.json');
  for (const m of ['hotkeysGet', 'hotkeysAdd', 'hotkeysRemove', 'hotkeysClear']) { ok(new RegExp('\\b' + m + ':').test(main), 'main.js có ' + m); ok(!srv.includes(m), 'R3: server.js (điện thoại) không có ' + m); }
  ok(main.includes("broadcast('hotkeys-conf'"), 'đổi danh sách thì báo các cửa sổ'); ok(!/hotkeys/i.test(srv), 'điện thoại không có đường tới phím tắt');
  ok(html.indexOf('hotkeys-run.js') > 0 && html.indexOf('hotkeys-run.js') < html.indexOf('dashboard.js'), 'hotkeys-run.js nạp trước dashboard.js');
  ok(dash.includes("bridge.on('hotkeys-conf'") && dash.includes("bridge.call('hotkeysGet')") && dash.includes("addEventListener('keydown', HR.createHandler"), 'dashboard.js nối bộ xử lý phím');
  ok(pkg.includes('hotkeys-dispatch-test.js') && pkg.includes('hotkeys-ui-test.js'), 'đã vào package.json (check + check:ui)');
  // gọi thật các hàm main bằng một bản chép cùng logic (không cần Electron): thêm / trùng / xoá / xoá hết
  { let list = []; const add = s => { const r = H.add(list, s); if (r.ok) list = r.list; return r; };
    ok(add({ action: 'cut', accel: 'F9' }).ok); eq(add({ action: 'fade', accel: 'F9' }).why, 'DUP'); eq(add({ action: 'fade', accel: 'M' }).why, 'FIXED'); eq(H.view(list).active.length, 1);
    eq(H.remove(list, 'nope').why, 'NOTFOUND'); list = H.remove(list, 'hk1').list; eq(list, []); }

  // ---- 8) đột biến: sửa mã thật rồi chạy lại cùng bộ kiểm — phải bị bắt
  const src = read('renderer/hotkeys-run.js');
  const mutate = (from, to) => { assert.ok(src.includes(from), 'đột biến không tìm thấy: ' + from); const m = { exports: {} }; new Function('module', 'window', src.replace(from, to))(m, undefined); return m.exports; };
  const probe = async M => {   // bộ kiểm rút gọn đủ phân biệt từng đột biến
    const bad = [];
    if (M.eventToAccel(ev({ key: 'F9', code: 'F9', ctrlKey: true, altKey: true, shiftKey: true })) !== 'Ctrl+Alt+Shift+F9') bad.push('accel');
    if (M.eventToAccel(ev({ key: 'q', code: 'KeyQ', ctrlKey: true, altKey: true, getModifierState: m => m === 'AltGraph' })) !== null) bad.push('altgr');
    const e1 = mk({ key: 'F9', code: 'F9' }, { repeat: true }), rr = []; M.createHandler({ active: () => A, mode: () => 'FULL', blocked: () => false, run: en => rr.push(en.id) })(e1); await tick(); if (rr.length) bad.push('repeat');
    const e2 = mk({ key: 'F9', code: 'F9' }, { target: el('INPUT', 'text') }); if (M.createHandler({ active: () => A, mode: () => 'FULL', blocked: () => false, run: () => {} })(e2)) bad.push('typing');
    const f = fakeEnv({ mode: 'SMIX' }); await M.createRunner(f.env).run(entryFor('smix-col', { col: 7 })); if (JSON.stringify(f.log.calls) !== '[["kmixRunCol",[6]]]') bad.push('offbyone');
    return bad;
  };
  eq(await probe(R), [], 'mã thật qua bộ kiểm rút gọn');
  ok((await probe(mutate("e.altKey && 'Alt'", "false"))).includes('accel'), 'đột biến: bỏ phím Alt');
  ok((await probe(mutate("if (e.repeat && !en.repeat) return true;", ""))).includes('repeat'), 'đột biến: giữ phím bắn lặp');
  ok((await probe(mutate("if (isTyping(e.target)) return false;", ""))).includes('typing'), 'đột biến: bỏ qua ô gõ chữ');
  ok((await probe(mutate("[c - 1]", "[c]"))).includes('offbyone'), 'đột biến: lệch số cột');

  console.log('hotkeys-dispatch-test: OK (' + n + ' phép kiểm)');
})().catch(err => { console.error(err); process.exit(1); });
