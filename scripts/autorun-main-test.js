'use strict';
// 21A.2 — nối Tự chạy vào main: lệnh bắt đầu/dừng/sang mục kế, nhận `ended` từ cửa sổ TV (chỉ cửa sổ chủ), tự dừng khi bài karaoke mới bắt đầu (13.8),
// khoá khi MC đang bấm M, chỉ từ cửa sổ máy tính. Đồng hồ + Bàn LED giả; phần nối trong main/cửa sổ kiểm tĩnh. Không cần Electron/mạng.
const fs = require('fs'), path = require('path'), assert = require('assert');
const root = path.join(__dirname, '..'), rd = f => fs.readFileSync(path.join(root, f), 'utf8');
const A = require('../main/autorun'), { createAutoRunCtl } = require('../main/autorunctl'), { Mixer } = require('../main/mixer');
const { normQuickFx } = require('../main/store');

function clock() {
  let t = 1000, id = 0; const q = new Map();
  return {
    now: () => t, setTimer: (fn, ms) => { q.set(++id, { at: t + ms, fn }); return id; }, clearTimer: i => q.delete(i), pending: () => q.size,
    advance(ms) { const end = t + ms; for (;;) { let best = null; for (const [i, x] of q) if (x.at <= end && (!best || x.at < best[1].at)) best = [i, x]; if (!best) break; q.delete(best[0]); t = Math.max(t, best[1].at); best[1].fn(); } t = end; }
  };
}
// lưới clip giả: video (không lặp / lặp), ảnh, nền fx, clip mất file
const GRID = {
  kvid01: { type: 'local', loop: false }, kvid02: { type: 'local', loop: true }, kimg01: { type: 'image', loop: true }, kfx001: { type: 'fx', loop: true }, kgone1: null
};
// Bàn LED thật (main/mixer.js) để thấy đúng lệnh phát ra + trạng thái lên sóng
function rig(cfg, extra) {
  const c = clock(), cmds = [], states = [], skips = [], mixer = new Mixer(cmd => cmds.push(cmd));
  const env = Object.assign({
    getConfig: () => cfg, setConfig: v => { cfg = A.normConfig(v, normQuickFx); return cfg; }, normFx: normQuickFx,
    resolve: id => { const g = GRID[id]; return g ? { type: g.type, clip: { id, kind: g.type === 'image' ? 'image' : 'video', loop: g.loop, url: 'http://127.0.0.1:1/' + id, name: id, path: '', audio: false } } : null; },
    onAir: () => { const st = mixer.state(); return st.onAir === 'CLIP' ? st.program.clipId : ''; },
    toK: () => mixer.toK({ type: 'cut', ms: 0 }),
    play: (clip, fx) => mixer.quickPlay(clip, fx, 1, () => null, null),
    isMcOn: () => env.mc === true, getMode: () => env.mode,
    onState: v => states.push(v), onSkip: o => skips.push(o), now: c.now, setTimer: c.setTimer, clearTimer: c.clearTimer, seed: 5, mc: false, mode: 'FULL'
  }, extra || {});
  const ar = createAutoRunCtl(env);
  return { c, ar, env, cmds, states, skips, mixer, takes: () => cmds.filter(x => x.type === 'take' || x.type === 'cut').map(x => x.clip.id) };
}
const item = (clipId, sec) => ({ clipId, sec });

// 1) bắt đầu / dừng / sang mục kế đi qua Bàn LED thật (Quick Play), kiểu fx của danh sách
{
  const { c, ar, cmds, mixer, states } = rig({ items: [item('kimg01', 5), item('kfx001', 3), item('kimg01', 2)], fx: 'cut', loop: false, shuffle: false });
  assert.deepEqual(ar.start(), { ok: true }); assert.equal(mixer.state().onAir, 'CLIP'); assert.equal(mixer.state().program.clipId, 'kimg01');
  assert.equal(cmds.filter(x => x.type === 'cut').length, 1, 'fx cut -> lệnh cut'); assert.equal(ar.view().running, true); assert.equal(ar.view().index, 0); assert.equal(ar.view().total, 3);
  assert.deepEqual(ar.start(), { ok: false, reason: 'running' }, 'đang chạy: không chạy hai lần');
  c.advance(5000); assert.equal(mixer.state().program.clipId, 'kfx001');
  assert.deepEqual(ar.next(), { ok: true }); assert.equal(mixer.state().program.clipId, 'kimg01', 'Sang mục kế bỏ phần giờ còn lại');
  assert.deepEqual(ar.stop('stopped'), { ok: true }); assert.equal(c.pending(), 0, 'dừng: không còn hẹn giờ mồ côi'); assert.equal(ar.view().running, false); assert.equal(ar.view().reason, 'stopped');
  assert.equal(mixer.state().onAir, 'CLIP', 'dừng không đổi hình đang chiếu'); const n = cmds.length; c.advance(600000); assert.equal(cmds.length, n, 'dừng rồi không phát thêm lệnh nào');
  assert.deepEqual(ar.stop('stopped'), { ok: false, reason: 'idle' }); assert.deepEqual(ar.next(), { ok: false, reason: 'idle' });
  assert.ok(states.length >= 4 && states.every(s => typeof s.running === 'boolean' && typeof s.mcLocked === 'boolean' && typeof s.holding === 'boolean'), 'mỗi lần đổi đều báo trạng thái đủ trường');
}
// danh sách trống
{ const { ar } = rig({ items: [] }); assert.deepEqual(ar.start(), { ok: false, reason: 'empty' }); assert.equal(ar.view().running, false); }
// kiểu chuyển cảnh lấy từ danh sách (không phải từ nút FADE)
{ const { ar, cmds } = rig({ items: [item('kimg01', 5), item('kfx001', 5)], fx: 'merge' }); ar.start(); const t = cmds.find(x => x.type === 'take'); assert.ok(t && t.trans.type === 'merge', 'fx merge -> chuyển cảnh merge: ' + JSON.stringify(t)); ar.stop('stopped'); }

// 2) video sec=0: chờ `ended` từ cửa sổ TV; ended sai clip / lặp bị bỏ; clip mất file bị bỏ qua và báo
{
  const { c, ar, mixer, skips } = rig({ items: [item('kgone1', 5), item('kvid01', 0), item('kimg01', 4)] });
  ar.start(); assert.deepEqual(skips, [{ clipId: 'kgone1', why: 'missing' }], 'mất file: bỏ qua + báo');
  assert.equal(mixer.state().program.clipId, 'kvid01'); assert.equal(ar.view().waitingEnded, true); c.advance(3600000); assert.equal(mixer.state().program.clipId, 'kvid01', 'chờ bao lâu cũng không tự sang');
  assert.equal(ar.ended('kimg01'), false, 'ended của clip khác bị bỏ'); assert.equal(ar.ended(''), false); assert.equal(ar.ended(7), false);
  assert.equal(ar.ended('kvid01'), true); assert.equal(mixer.state().program.clipId, 'kimg01'); assert.equal(ar.ended('kvid01'), false, 'ended muộn lần hai bị bỏ'); ar.stop('stopped');
}
// clip đã đang lên sóng: ảnh thì giữ nguyên (không bị bỏ qua, không phát lệnh), video không lặp thì về Karaoke rồi lên lại để chạy từ đầu
{
  const a = rig({ items: [item('kimg01', 2)], loop: true }); a.ar.start(); const n = a.cmds.length; a.c.advance(10000);
  assert.equal(a.ar.view().running, true, 'một mục lặp vòng với chính nó vẫn chạy (không bị tính là hỏng)'); assert.equal(a.cmds.length, n, 'ảnh đang hiện: không phát lệnh lặp'); assert.equal(a.skips.length, 0); a.ar.stop('stopped');
  const b = rig({ items: [item('kvid01', 0)], loop: true }); b.ar.start(); const m = b.cmds.length; assert.equal(b.ar.ended('kvid01'), true);
  assert.ok(b.cmds.length > m && b.cmds.some(x => x.type === 'toK'), 'video không lặp chạy lại: có về Karaoke (cắt) rồi lên lại'); assert.equal(b.mixer.state().program.clipId, 'kvid01'); assert.equal(b.ar.view().waitingEnded, true, 'lên lại thì lại chờ ended'); b.ar.stop('stopped');
}

// 3) chế độ: KARAOKE không có Bàn LED -> từ chối; đang chạy mà đổi sang KARAOKE -> tự dừng
{
  const { c, ar, env, cmds } = rig({ items: [item('kimg01', 5), item('kfx001', 5)] });
  env.mode = 'KARAOKE'; assert.deepEqual(ar.start(), { ok: false, reason: 'nomode' }); assert.equal(cmds.length, 0, 'bị từ chối thì không đụng LED');
  for (const m of ['FULL', 'SMIX']) { env.mode = m; assert.deepEqual(ar.start(), { ok: true }, m); assert.equal(ar.onMode(m), false, 'không phải KARAOKE: không dừng'); ar.stop('stopped'); }
  env.mode = 'FULL'; ar.start(); env.mode = 'KARAOKE'; assert.equal(ar.onMode('KARAOKE'), true); assert.equal(ar.view().running, false); assert.equal(ar.view().reason, 'nomode'); assert.equal(c.pending(), 0);
}

// 4) bài karaoke mới (13.8): dừng đúng bài mới, nạp lại cùng bài / không bật tuỳ chọn / khoá rỗng thì không dừng; dừng TRƯỚC khi Bàn LED về Karaoke
{
  const { c, ar, mixer } = rig({ items: [item('kimg01', 5), item('kfx001', 5)], loop: true });
  assert.equal(ar.onNewSong('song1', true), false, 'chưa chạy: không có gì để dừng'); ar.start();
  assert.equal(ar.onNewSong('song1', true), false, 'nạp lại cùng bài (thử lại/đổi nguồn) không tính là bài mới'); assert.equal(ar.view().running, true);
  assert.equal(ar.onNewSong('', true), false); assert.equal(ar.onNewSong(null, true), false); assert.equal(ar.view().running, true);
  assert.equal(ar.onNewSong('song2', false), false, 'tắt \"Tự về Karaoke\" (13.8) thì Tự chạy cũng không dừng'); assert.equal(ar.view().running, true);
  assert.equal(ar.onNewSong('song3', true), true); assert.equal(ar.view().running, false); assert.equal(ar.view().reason, 'karaoke'); assert.equal(c.pending(), 0);
  // đúng thứ tự như main: Tự chạy dừng trước, rồi mixer.onNewSong mới về Karaoke -> không còn lệnh nào của Tự chạy chen sau
  assert.equal(mixer.onNewSong('song3', true), true, 'LED về Karaoke'); assert.equal(mixer.state().onAir, 'K'); c.advance(600000); assert.equal(mixer.state().onAir, 'K', 'Tự chạy không kéo clip lên lại sau khi về Karaoke');
  ar.start(); assert.equal(ar.view().reason, '', 'chạy lại thì xoá lý do cũ');
}

// 5) khoá MC: bắt đầu / sang mục kế bị từ chối khi MC bấm M; đang chạy thì CHỜ tới khi MC thả (không bỏ mục); Dừng luôn dùng được
{
  const { c, ar, env, mixer, cmds } = rig({ items: [item('kimg01', 5), item('kfx001', 5), item('kimg01', 5)] });
  env.mc = true; assert.deepEqual(ar.start(), { ok: false, reason: 'mc' }); assert.equal(cmds.length, 0); assert.equal(ar.view().mcLocked, true);
  env.mc = false; ar.start(); env.mc = true; assert.deepEqual(ar.next(), { ok: false, reason: 'mc' }); assert.equal(mixer.state().program.clipId, 'kimg01');
  c.advance(5000); assert.equal(mixer.state().program.clipId, 'kimg01', 'hết giờ mà MC đang nói: giữ nguyên hình'); assert.equal(ar.view().holding, true); assert.equal(ar.view().running, true);
  c.advance(60000); assert.equal(mixer.state().program.clipId, 'kimg01', 'MC nói bao lâu cũng chờ, không bỏ mục'); assert.equal(ar.view().index, 0);
  env.mc = false; c.advance(200); assert.equal(mixer.state().program.clipId, 'kfx001', 'MC thả -> sang mục kế ngay (trong 0,2 giây)'); assert.equal(ar.view().holding, false);
  c.advance(5000); assert.equal(mixer.state().program.clipId, 'kimg01'); assert.equal(ar.view().index, 2, 'không nhảy cóc mục nào');
  // Dừng khi đang chờ MC: huỷ chờ, không còn hẹn giờ
  env.mc = true; c.advance(5000); assert.equal(ar.view().holding, true); assert.deepEqual(ar.stop('stopped'), { ok: true }); assert.equal(c.pending(), 0, 'dừng khi đang chờ MC: không còn hẹn giờ'); env.mc = false; const n = cmds.length; c.advance(600000); assert.equal(cmds.length, n);
}
// khoá MC cũng áp cho video chờ ended
{
  const { c, ar, env, mixer } = rig({ items: [item('kvid01', 0), item('kimg01', 5)] });
  ar.start(); env.mc = true; assert.equal(ar.ended('kvid01'), true, 'ended vẫn được nhận'); assert.equal(mixer.state().program.clipId, 'kvid01', 'MC đang nói: chưa đổi'); assert.equal(ar.view().holding, true);
  assert.equal(ar.ended('kvid01'), false, 'ended thứ hai trong lúc chờ MC bị bỏ'); env.mc = false; c.advance(200); assert.equal(mixer.state().program.clipId, 'kimg01'); ar.stop('stopped');
}
// isMcOn/getMode/onState hỏng không làm hỏng bộ chạy
{
  const { c, ar } = rig({ items: [item('kimg01', 1), item('kfx001', 1)] }, { isMcOn: () => { throw new Error('x'); }, getMode: () => { throw new Error('x'); }, onState: () => { throw new Error('x'); }, onSkip: () => { throw new Error('x'); } });
  assert.deepEqual(ar.start(), { ok: true }); c.advance(1000); assert.equal(ar.view().index, 1); ar.stop('stopped');
}

// 6) cài đặt: get/set qua Settings.autoRun, set ép giá trị lạ, không đụng đang chạy
{
  const { ar } = rig({ items: [item('kimg01', 5)], fx: 'cut' });
  assert.deepEqual(ar.get().config.items, [item('kimg01', 5)]); assert.equal(ar.get().state.running, false);
  const r = ar.set({ items: [item('kimg01', 9999), { clipId: '../x', sec: 1 }], fx: 'lạ', loop: 1 }); assert.deepEqual(r, { items: [item('kimg01', 600)], fx: 'tbar', loop: false, shuffle: false });
}

// 7) bộ chạy: móc `locked` (chờ khi khoá), cùng một mốc bù trôi sau khi mở khoá
{
  const c = clock(), taken = []; let lock = false;
  const r = A.createRunner({ config: { items: [item('kimg01', 5), item('kimg01', 5), item('kimg01', 5)] }, getClip: () => ({ type: 'image' }), take: id => { taken.push(c.now()); return true; }, locked: () => lock, now: c.now, setTimer: c.setTimer, clearTimer: c.clearTimer, seed: 1 });
  r.start(); const t0 = taken[0]; lock = true; c.advance(5000); assert.equal(taken.length, 1); assert.equal(r.state().locked, true); lock = false; c.advance(A.LOCK_POLL_MS); assert.equal(taken.length, 2); assert.equal(r.state().locked, false);
  assert.ok(taken[1] - t0 >= 5000 && taken[1] - t0 <= 5000 + A.LOCK_POLL_MS, 'sang mục kế trong khoảng 0,2 giây sau khi mở khoá');
  r.stop(); assert.equal(c.pending(), 0);
  const r2 = A.createRunner({ config: { items: [item('kimg01', 5)] }, getClip: () => ({ type: 'image' }), take: () => true, locked: () => { throw new Error('x'); }, now: c.now, setTimer: c.setTimer, clearTimer: c.clearTimer }); r2.start(); c.advance(5000); assert.equal(r2.state().running, false, 'locked() ném lỗi: coi như không khoá');
}

// 8) phần nối trong main.js: lệnh, ended chỉ từ cửa sổ chủ, bài mới thì dừng trước, đổi chế độ, dọn khi thoát; điện thoại không có đường vào
{
  const main = rd('main/main.js'), lines = main.split('\n');
  assert.ok(/const \{ createAutoRunCtl \} = require\('\.\/autorunctl'\)/.test(main), 'main nạp autorunctl');
  assert.ok(/const \{ Store, Settings, tbarIndex, normQuickFx \} = require\('\.\/store'\)/.test(main), 'main nạp normQuickFx (fx dùng chung quickPlayFx)');
  const cmds = { getAutoRun: 'autorunCtl.get(', setAutoRun: 'autorunCtl.set(', autoRunStart: 'autorunCtl.start(', autoRunStop: 'autorunCtl.stop(', autoRunNext: 'autorunCtl.next(' };
  for (const [name, call] of Object.entries(cmds)) { const l = lines.find(x => new RegExp('^\\s{2}' + name + ':').test(x)); assert.ok(l && l.includes(call), 'methods.' + name + ' gọi ' + call); assert.ok(!/ctl\.|mixer\.|screen|player|tv\./.test(l), name + ' không đụng nhạc/hàng đợi/màn hình (R11)'); }
  const mk = main.indexOf('autorunCtl = createAutoRunCtl('), mkEnd = main.indexOf('searchSvc.setMaxMinutes', mk); assert.ok(mk > 0 && mkEnd > mk, 'dựng autorunCtl');
  const env = main.slice(mk, mkEnd);
  assert.ok(/resolve:[^\n]*clips\.find\(clipId\)[^\n]*gridLedClip\(f\.clip\)/.test(env), 'tra clip trong lưới rồi đi qua gridLedClip (kiểm file thật) như bấm GO');
  assert.ok(/play:[^\n]*mixer\.quickPlay\(c, fx, settings\.quickPlaySec, stingerFor, activeTbarSlot\(\)\)/.test(env), 'đưa lên LED bằng Quick Play');
  assert.ok(/isMcOn:[^\n]*ctl\.duck/.test(env) && /getMode:[^\n]*settings\.uiMode/.test(env), 'khoá MC theo ctl.duck, chế độ theo settings.uiMode');
  assert.ok(/broadcast\('autorun', v\)/.test(env) && /broadcast\('autorun-skip'/.test(env), "kênh 'autorun' (trạng thái) và 'autorun-skip' (clip bị bỏ qua)");
  assert.ok(!/ctl\.(play|skip|load|pause|setDuck|enqueue)|mixer\.(take|cut|toK)\(c/.test(env.replace('mixer.toK({ type', 'X')), 'không đụng nhạc/hàng đợi (R11)');
  const ev = lines.find(x => x.includes("ipcMain.on('mixer-ended'")); assert.ok(ev, "có kênh 'mixer-ended'");
  assert.ok(ev.includes("typeof d.clipId !== 'string'") && ev.includes('e.sender.id !== tv.masterId()') && ev.includes('autorunCtl.ended(d.clipId)'), 'ended: chỉ nhận từ cửa sổ chủ, id phải là chuỗi');
  const pl = lines.find(x => x.includes("c.type === 'load') {") && x.includes('autorunCtl.onNewSong')); assert.ok(pl, 'bài mới -> Tự chạy');
  assert.ok(pl.indexOf('autorunCtl.onNewSong(c.key, settings.ledAutoK)') < pl.indexOf('mixer.onNewSong(c.key, settings.ledAutoK)'), 'Tự chạy dừng TRƯỚC khi Bàn LED về Karaoke');
  assert.ok(/modeApi\.set = m => \{ const r = setA\(m\); if \(autorunCtl\) autorunCtl\.onMode\(settings\.uiMode\); return r; \}/.test(main), 'đổi chế độ -> Tự chạy kiểm KARAOKE');
  assert.ok(/before-quit', \(\) => \{ try \{[^\n]*if \(autorunCtl\) autorunCtl\.dispose\(\)/.test(main), 'thoát app: dọn hẹn giờ');
  // điện thoại / server không có đường vào các lệnh này
  const srv = rd('main/server.js') + rd('main/controller.js'); assert.ok(!/autorun|autoRun/i.test(srv), 'server.js/controller.js không biết Tự chạy (chỉ cửa sổ máy tính gọi được)');
  assert.ok(!/autorun|autoRun/.test(fs.readFileSync(path.join(root, 'main', 'preload.js'), 'utf8')), 'preload không thêm đường riêng');
}

// 9) cửa sổ vẽ: chỉ role program báo ended, chỉ lớp đang lên sóng; tv.js và dashboard.js gửi 'mixer-ended'; các nơi khác (SMIX, Preview) không báo
{
  const mx = rd('renderer/mixer.js'), lo = rd('renderer/ledout.js'), tv = rd('renderer/tv.js'), db = rd('renderer/dashboard.js'), kl = rd('renderer/kmixlayers.js');
  assert.ok(/role === 'program' && typeof opts\.onEnded === 'function'\) el\.addEventListener\('ended', \(\) => \{ if \(!layer\.dead && shown === layer\)/.test(mx), 'mixer.js: chỉ role program, chỉ lớp đang lên sóng (shown)');
  assert.ok(/onEnded: typeof o\.onEnded === 'function' \? o\.onEnded : undefined/.test(lo), 'ledout.js chuyển onEnded xuống bộ vẽ');
  for (const [n, src] of [['tv.js', tv], ['dashboard.js', db]]) assert.ok(/role: 'program', onEnded: clip => \{ if \(clip && typeof clip\.id === 'string'\) bridge\.send\('mixer-ended', \{ clipId: clip\.id \}\); \}/.test(src), n + ' gửi mixer-ended');
  assert.ok(!/onEnded/.test(kl), 'lớp SMIX không báo ended');
  assert.equal((db.match(/createLedOut\(/g) || []).length, 1); assert.ok(!/role: 'preview'[^\n]*onEnded/.test(db), 'khung Preview không báo ended');
}

// 10) module nối là logic thuần; không kéo Electron
for (const f of ['main/autorunctl.js', 'main/autorun.js']) assert.ok(!/require\(['"]electron['"]\)/.test(rd(f)), f + ' không dùng Electron');
console.log('21A.2 Tự chạy nối vào main: bắt đầu/dừng/sang mục kế qua Bàn LED (Quick Play, fx của danh sách), ended chỉ từ cửa sổ chủ, video không lặp chạy lại từ đầu, bài karaoke mới thì dừng trước (13.8), KARAOKE bị từ chối/tự dừng, khoá MC (từ chối + chờ không bỏ mục), điện thoại không có đường vào: đạt');
