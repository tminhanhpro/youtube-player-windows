'use strict';
// U4.4 (node) — điều khiển phát RIÊNG từng lớp SMIX: trạng thái tạm dừng/lặp đi theo kế hoạch vẽ, lệnh chạy lại/tua được kiểm trước khi gửi cửa sổ Output,
// clip trước/kế trong hàng, lọc số liệu báo ngược, dọn khi dừng/xoá/chạy clip mới, kế hoạch cũ không đổi (R2), đường nối ở main/TV/cửa sổ SMIX, không có đường từ điện thoại (R3).
const assert = require('assert'), fs = require('fs'), path = require('path');
const K = require('../main/kmix');
const { Kmix } = K;
const mem = () => { const m = {}; return { get: (k, d) => (m[k] === undefined ? d : m[k]), set: (k, v) => { m[k] = JSON.parse(JSON.stringify(v)); }, raw: m }; };
const mk = () => new Kmix(mem(), { clipHas: () => true });
const clipOf = id => ({ id, kind: 'video', url: 'http://x/' + id, loop: true });
const rowOf = (km, layerId) => km.plan(clipOf, true).layers.find(l => l.id === layerId);

// ---- normTransportCmd (thuần)
const LID = 'lAAAAAA';
assert.deepEqual(K.normTransportCmd(LID, 'restart'), { reason: null, cmd: { layerId: LID, op: 'restart', t: 0 } });
assert.deepEqual(K.normTransportCmd(LID, 'seek', 12.345), { reason: null, cmd: { layerId: LID, op: 'seek', t: 12.35 } }, 'làm tròn 0,01 giây');
assert.equal(K.normTransportCmd(LID, 'seek', '30').cmd.t, 30, 'chuỗi số vẫn nhận');
assert.equal(K.normTransportCmd(LID, 'seek', -5).cmd.t, 0, 'âm -> 0'); assert.equal(K.normTransportCmd(LID, 'seek', 1e9).cmd.t, 86400, 'quá lớn -> kẹp');
for (const bad of [undefined, NaN, 'abc', null, {}, Infinity]) assert.equal(K.normTransportCmd(LID, 'seek', bad).reason, 'INVALID', 'seek số lạ: ' + String(bad));
assert.equal(K.normTransportCmd(LID, 'rewind').reason, 'INVALID'); assert.equal(K.normTransportCmd(LID, 'seek', '').reason, 'INVALID');
assert.equal(K.normTransportCmd('x', 'restart').reason, 'NOTFOUND'); assert.equal(K.normTransportCmd(5, 'restart').reason, 'NOTFOUND');
assert.deepEqual([...K.TP_OPS], ['restart', 'seek']);

// ---- filterTransportReport (thuần): chỉ lớp có thật, số hợp lệ, trần 16, không trùng
const ids = ['lAAAAAA', 'lBBBBBB'];
assert.deepEqual(K.filterTransportReport([{ id: 'lAAAAAA', t: 3.456, d: 10, state: 'play' }, { id: 'lBBBBBB', t: 0, d: 0, state: 'static' }], ids),
  [{ id: 'lAAAAAA', t: 3.46, d: 10, state: 'play' }, { id: 'lBBBBBB', t: 0, d: 0, state: 'static' }]);
assert.deepEqual(K.filterTransportReport([{ id: 'lKhacLa', t: 1, d: 2, state: 'play' }], ids), [], 'lớp lạ bị bỏ');
assert.deepEqual(K.filterTransportReport([{ id: 'lAAAAAA', t: -1, d: NaN, state: 'bay' }], ids), [{ id: 'lAAAAAA', t: 0, d: 0, state: 'static' }], 'số hỏng -> 0, trạng thái lạ -> static');
assert.deepEqual(K.filterTransportReport([{ id: 'lAAAAAA', t: 1, d: 5, state: 'pause' }, { id: 'lAAAAAA', t: 2, d: 5, state: 'play' }], ids), [{ id: 'lAAAAAA', t: 1, d: 5, state: 'pause' }], 'trùng id: lấy dòng đầu');
assert.deepEqual(K.filterTransportReport([{ id: 'lAAAAAA', t: 1e12, d: 1e12, state: 'play' }], ids), [{ id: 'lAAAAAA', t: 86400, d: 86400, state: 'play' }], 'kẹp 86400');
for (const bad of [null, undefined, 'x', 5, {}, [null, 3, 'a']]) assert.deepEqual(K.filterTransportReport(bad, ids), [], 'đầu vào hỏng không ném lỗi');
const many = Array.from({ length: 40 }, (_, i) => ({ id: 'l' + String(i).padStart(6, 'x'), t: 0, d: 0, state: 'play' }));
assert.equal(K.filterTransportReport(many, many.map(x => x.id)).length, 16, 'tối đa 16 mục');

// ---- kế hoạch cũ KHÔNG đổi khi chưa đặt gì (R2): không có trường paused/loop
let km = mk(); let s = km.get(); const [A, B, C] = s.layers.map(l => l.id), deck = s.deck;
km.cellSet(deck, 0, 0, 'a0'); km.cellSet(deck, 0, 2, 'a2'); km.cellSet(deck, 0, 4, 'a4'); km.cellSet(deck, 1, 1, 'b1');
assert.equal(km.runCell(0, 0).reason, null);
let r = rowOf(km, A); assert.equal(r.state, 'play'); assert.ok(!('paused' in r) && !('loop' in r), 'chưa đặt -> không thêm trường');
assert.deepEqual(km.view().transport, {}, 'view có transport rỗng');

// ---- transportSet: tạm dừng / lặp
assert.deepEqual(km.transportSet(A, { paused: true }), { reason: null, paused: true, loop: null });
r = rowOf(km, A); assert.equal(r.paused, true); assert.ok(!('loop' in r)); assert.equal(r.state, 'play', 'tạm dừng riêng KHÔNG đổi state của kế hoạch (clip vẫn giữ)');
assert.deepEqual(km.view().transport[A], { paused: true, loop: null });
assert.deepEqual(km.transportSet(A, { loop: false }), { reason: null, paused: true, loop: false }, 'đặt loop giữ nguyên paused');
r = rowOf(km, A); assert.equal(r.paused, true); assert.equal(r.loop, false, 'loop=false là ghi đè (phát một lần)');
assert.deepEqual(km.transportSet(A, { paused: false }), { reason: null, paused: false, loop: false });
r = rowOf(km, A); assert.ok(!('paused' in r)); assert.equal(r.loop, false);
assert.deepEqual(km.transportSet(A, { loop: true }), { reason: null, paused: false, loop: true }); assert.equal(rowOf(km, A).loop, true);
assert.deepEqual(km.transportSet(A, { loop: null }), { reason: null, paused: false, loop: null }, 'null = theo clip');
assert.deepEqual(km.view().transport, {}, 'về mặc định thì xoá khỏi bộ nhớ');
r = rowOf(km, A); assert.ok(!('paused' in r) && !('loop' in r));
// giá trị sai -> INVALID, KHÔNG đổi gì
km.transportSet(A, { paused: true });
for (const bad of [{ paused: 'yes' }, { paused: 1 }, { loop: 'x' }, { loop: 0 }, {}, null, 'x', [], { paused: false, loop: 'x' }]) assert.equal(km.transportSet(A, bad).reason, 'INVALID', JSON.stringify(bad));
assert.deepEqual(km.view().transport[A], { paused: true, loop: null }, 'INVALID không đổi gì (kể cả khi patch có một nửa hợp lệ)');
assert.equal(km.transportSet('lKhongCo', { paused: true }).reason, 'NOTFOUND');
assert.equal(km.transportSet(B, { paused: true }).reason, 'NOTRUNNING', 'lớp chưa chạy clip: chưa tạm dừng được');
assert.deepEqual(km.view().transport[B], undefined);

// ---- dọn: chạy clip mới / dừng lớp / dừng hết / xoá lớp / clip mất
km.transportSet(A, { paused: true, loop: false }); km.runCell(0, 2);
assert.deepEqual(km.view().transport, {}, 'chạy clip mới -> từ đầu, theo cờ lặp của clip');
km.transportSet(A, { paused: true }); km.runCol(4);
assert.deepEqual(km.view().transport, {}, 'chạy cả cột cũng đặt lại');
km.runCell(0, 0); km.runCell(1, 1); km.transportSet(A, { paused: true }); km.transportSet(B, { loop: true });
assert.deepEqual(Object.keys(km.view().transport).sort(), [A, B].sort());
km.stopLayer(A); assert.deepEqual(Object.keys(km.view().transport), [B], 'dừng lớp xoá trạng thái của lớp đó');
km.stopAll(); assert.deepEqual(km.view().transport, {}, 'dừng hết xoá sạch');
km.runCell(1, 1); km.transportSet(B, { paused: true }); assert.equal(km.layerRemove(B).reason, null); assert.deepEqual(km.view().transport, {}, 'xoá lớp xoá trạng thái');
let gone = false; km = new Kmix(mem(), { clipHas: id => !(gone && id === 'a0') }); s = km.get(); const A2 = s.layers[0].id; km.cellSet(s.deck, 0, 0, 'a0'); km.runCell(0, 0); km.transportSet(A2, { paused: true });
gone = true; assert.deepEqual(km.view().transport, {}, 'clip bị xoá khỏi lưới -> lớp dừng, trạng thái phát cũng dọn');

// ---- hiển thị trong kế hoạch: lớp không có clip phát được thì không mang paused/loop
km = mk(); s = km.get(); const L0 = s.layers[0].id; km.cellSet(s.deck, 0, 0, 'zz'); km.runCell(0, 0); km.transportSet(L0, { paused: true, loop: false });
const none = km.plan(() => null, true).layers[0]; assert.equal(none.state, 'empty'); assert.ok(!('paused' in none) && !('loop' in none), 'lớp trống không mang trạng thái phát');
assert.equal(km.plan(clipOf, false).layers.length, 0, 'rời SMIX: kế hoạch rỗng (trạng thái phát vẫn giữ ở main)'); assert.deepEqual(km.view().transport[L0], { paused: true, loop: false });

// ---- transportCmd: lệnh một lần
km = mk(); s = km.get(); const [P, Q] = s.layers.map(l => l.id); km.cellSet(s.deck, 0, 0, 'a0'); km.runCell(0, 0);
assert.deepEqual(km.transportCmd(P, 'restart'), { reason: null, cmd: { layerId: P, op: 'restart', t: 0 } });
assert.deepEqual(km.transportCmd(P, 'seek', 7.5), { reason: null, cmd: { layerId: P, op: 'seek', t: 7.5 } });
assert.equal(km.transportCmd(P, 'seek', 'x').reason, 'INVALID'); assert.equal(km.transportCmd(P, 'dance').reason, 'INVALID');
assert.equal(km.transportCmd(Q, 'restart').reason, 'NOTRUNNING'); assert.equal(km.transportCmd('lKhongCo', 'restart').reason, 'NOTFOUND');
km.transportSet(P, { paused: true }); assert.equal(km.transportCmd(P, 'seek', 3).reason, null, 'đang tạm dừng vẫn tua được (xem khung hình)');
assert.deepEqual(km.view().transport[P], { paused: true, loop: null }, 'tua/chạy lại không đổi trạng thái tạm dừng');
// khoá lớp: vẫn điều khiển phát được (giống chạy ô), chỉ cấu trúc bị chặn
km.layerLock(P, true); assert.equal(km.transportSet(P, { paused: false }).reason, null); assert.equal(km.transportCmd(P, 'restart').reason, null); assert.equal(km.layerRemove(P).reason, 'LOCKED');

// ---- stepClip: trước/kế trong hàng (các cột có clip ở bộ đang dùng, quay vòng)
km = mk(); s = km.get(); const [R0, R1, R2] = s.layers.map(l => l.id); const dk = s.deck;
km.cellSet(dk, 0, 0, 'a0'); km.cellSet(dk, 0, 2, 'a2'); km.cellSet(dk, 0, 4, 'a4'); km.cellSet(dk, 1, 3, 'b3');
const cur = id => (km.runningList().find(x => x.layerId === id) || {}).clipId || null;
assert.equal(km.stepClip(R0, 'next').reason, null); assert.equal(cur(R0), 'a0', 'chưa chạy gì: kế = ô đầu hàng');
km.stopLayer(R0); assert.equal(km.stepClip(R0, 'prev').reason, null); assert.equal(cur(R0), 'a4', 'chưa chạy gì: trước = ô cuối hàng');
km.runCell(0, 0);
const seq = []; for (let i = 0; i < 4; i++) { km.stepClip(R0, 'next'); seq.push(cur(R0)); } assert.deepEqual(seq, ['a2', 'a4', 'a0', 'a2'], 'kế: bỏ qua cột trống, quay vòng');
const seq2 = []; for (let i = 0; i < 4; i++) { km.stepClip(R0, 'prev'); seq2.push(cur(R0)); } assert.deepEqual(seq2, ['a0', 'a4', 'a2', 'a0'], 'trước: quay vòng ngược');
assert.equal(km.runningList().find(x => x.layerId === R0).col, 0, 'cột hiện tại cập nhật');
km.transportSet(R0, { paused: true, loop: false }); km.stepClip(R0, 'next'); assert.deepEqual(km.view().transport, {}, 'sang clip kế -> phát từ đầu, hết tạm dừng');
assert.equal(km.stepClip(R2, 'next').reason, 'EMPTY', 'hàng không có ô nào'); assert.equal(km.stepClip(R0, 'giua').reason, 'INVALID'); assert.equal(km.stepClip('lKhongCo', 'next').reason, 'NOTFOUND');
km.cellSet(dk, 1, 3, ''); km.stopLayer(R1); km.cellSet(dk, 1, 5, 'b5'); km.runCell(1, 5); assert.equal(km.stepClip(R1, 'next').reason, null); assert.equal(cur(R1), 'b5', 'hàng chỉ có một ô: kế/trước vẫn ở ô đó (chạy lại từ đầu)');
// clip đang chạy không nằm đúng cột ô (vd. chạy từ bộ khác) -> tìm theo clip, không thì coi như chưa chạy
km.stopAll(); km.running[R0] = { clipId: 'a2', col: 9 }; km.stepClip(R0, 'next'); assert.equal(cur(R0), 'a4', 'cột lạ: tìm theo clip');
// cột 16: hàng dài
const mc = mk(); const ms = mc.get(); while (mc.get().decks[0].cols.length < 16) mc.colAdd(ms.deck); mc.cellSet(ms.deck, 0, 15, 'z15'); mc.cellSet(ms.deck, 0, 7, 'z7'); mc.runCell(0, 7); mc.stepClip(ms.layers[0].id, 'next'); assert.equal(mc.runningList()[0].clipId, 'z15');
// bộ khác: chỉ xét hàng của bộ đang dùng
const d2 = mc.deckAdd('Bộ 2').deck.id; mc.cellSet(d2, 0, 1, 'y1'); mc.deckUse(d2); mc.stepClip(ms.layers[0].id, 'next'); assert.equal(mc.runningList()[0].clipId, 'y1', 'dùng bộ đang chọn');

// ---- không phá lưu trữ: transport không nằm trong dữ liệu lưu (chỉ trong bộ nhớ)
const st = mem(); km = new Kmix(st, { clipHas: () => true }); s = km.get(); km.cellSet(s.deck, 0, 0, 'a0'); km.runCell(0, 0); km.transportSet(s.layers[0].id, { paused: true, loop: false });
assert.ok(!JSON.stringify(st.raw).includes('paused'), 'tạm dừng/lặp không ghi vào file (mở lại app thì sạch)');

// ---- đường nối ở main / cửa sổ TV / cửa sổ SMIX (đọc mã nguồn)
const root = path.join(__dirname, '..'), rd = f => fs.readFileSync(path.join(root, f), 'utf8');
const main = rd('main/main.js'), tvj = rd('renderer/tv.js'), kxs = rd('renderer/kmixlayers.js'), kmj = rd('renderer/kmix.js'), srv = rd('main/server.js');
assert.ok(/kmixTransportSet: \(id, patch\) => kmixDone\(kmix\.transportSet\(id, patch\)\)/.test(main), 'kmixTransportSet đi qua kmixDone (đẩy kế hoạch vẽ mới)');
assert.ok(/kmixStepClip: \(id, dir\) => kmixDone\(kmix\.stepClip\(id, dir\)\)/.test(main), 'kmixStepClip đi qua kmixDone');
const cmdLine = main.split('\n').find(x => /^\s{2}kmixTransportCmd:/.test(x)); assert.ok(cmdLine && /kmix\.transportCmd\(id, op, arg\)/.test(cmdLine) && /if \(r\.reason\) return \{ reason: r\.reason \}/.test(cmdLine) && /broadcast\('kmix-transport', r\.cmd\)/.test(cmdLine), 'lệnh chỉ phát đi sau khi Kmix kiểm xong (lệnh hỏng không tới cửa sổ Output)');
assert.ok(!/ctl\.|mixer\.|screenApply|setScreen|tv\./.test(['kmixTransportSet', 'kmixTransportCmd', 'kmixStepClip'].map(n => main.split('\n').find(x => new RegExp('^\\s{2}' + n + ':').test(x))).join('\n')), 'không đụng nhạc/hàng đợi/Bàn LED (R11)');
assert.ok(!/kmixTransport|kmixStepClip|kmix-transport|kmix-tp/.test(srv), 'điện thoại (server.js) không có đường tới lệnh phát từng lớp (R3)');
assert.ok(/ipcMain\.on\('kmix-tp', \(e, d\) => \{\s*if \(!kmixTpOn \|\| !kmix \|\| e\.sender\.id !== tv\.masterId\(\)\) return;/.test(main), 'báo ngược chỉ nhận từ cửa sổ chủ và chỉ khi đang xem');
assert.ok(/filterTransportReport\(d, kmix\.get\(\)\.layers\.map\(l => l\.id\)\)/.test(main) && /kmixWin\.webContents\.send\('kmix-tp', rows\)/.test(main), 'lọc rồi chỉ đẩy cho cửa sổ SMIX');
assert.ok(/function kmixTpWatchPush\(\)[\s\S]*?settings\.uiMode === 'SMIX'[\s\S]*?broadcast\('kmix-tp-watch', on\)/.test(main) && /function kmixFpsWatchPush\(\) \{\s*kmixTpWatchPush\(\);/.test(main), 'chỉ đo khi cửa sổ SMIX mở ở chế độ SMIX; bật/tắt cùng chỗ với đồng hồ FPS');
assert.ok(/if \(kmixTpOn\) \{ try \{ e\.sender\.send\('kmix-tp-watch', true\)/.test(main), 'cửa sổ TV vừa mở khi đang xem thì báo ngay');
assert.ok(/bridge\.on\('kmix-transport', c => kx\.command\(c\)\)/.test(tvj) && /setInterval\(\(\) => bridge\.send\('kmix-tp', kx\.transportInfo\(\)\), 500\)/.test(tvj) && /clearInterval\(tpT\)/.test(tvj), 'TV: nhận lệnh + báo ngược mỗi 500 ms, tắt thì dừng hẹn giờ');
assert.deepEqual([...new Set([...tvj.matchAll(/bridge\.call\('(\w+)'/g)].map(m => m[1]))], ['kmixRender', 'fxovGet', 'fxbdGet', 'fxscGet'], 'TV vẫn chỉ gọi một lệnh: kmixRender (+ fxovGet, fxbdGet chỉ đọc, U11.1/U11.9)');
assert.ok(/L\.mx\.setPaused\(p\.state === 'pause' \|\| L\.userPaused\)/.test(kxs) && /applyLoop\(L, p\)/.test(kxs), 'bộ vẽ lớp áp paused/loop theo kế hoạch');
assert.ok(/bridge\.on\('kmix-tp', setTp\)/.test(kmj), 'cửa sổ SMIX nhận kênh kmix-tp');

// ============================================================ U4.5 — ô "Hết clip: Giữ lớp / Xoá lớp" (emptyMode) + tự dừng lớp khi clip một-lần chạy hết
{
  const st5 = mem(), k5 = new Kmix(st5, { clipHas: () => true }), s5 = k5.get(), dk5 = s5.deck, ids = s5.layers.map(l => l.id);
  // mặc định = hành vi cũ: KHÔNG có trường mới trong dữ liệu lưu/đọc (R2)
  assert.ok(!('emptyMode' in k5.get()) && !JSON.stringify(st5.raw).includes('emptyMode'), 'mặc định không ghi emptyMode');
  assert.ok(!('emptyMode' in K.sanitize({ layers: [] })), 'sanitize: không có -> không thêm trường');
  for (const bad of ['xoa', '', null, undefined, 1, true, {}, 'CLEAR']) { assert.equal(k5.setEmptyMode(bad).reason, 'INVALID', 'giá trị lạ: ' + String(bad)); assert.ok(!('emptyMode' in k5.get()), 'giá trị lạ không đổi gì'); }
  assert.equal(K.sanitize({ emptyMode: 'rac' }).emptyMode, undefined, 'dữ liệu file có giá trị lạ -> mặc định (giữ lớp)');
  assert.equal(K.sanitize({ emptyMode: 'clear' }).emptyMode, 'clear', 'dữ liệu file cũ/mới có clear -> giữ');
  k5.cellSet(dk5, 0, 0, 'e0'); k5.cellSet(dk5, 0, 1, 'e1'); k5.cellSet(dk5, 1, 0, 'f0'); k5.runCell(0, 0); k5.runCell(1, 0);
  const ended = (id, clip, extra) => Object.assign({ id, t: 5, d: 5, state: 'ended', clip }, extra || {});

  // Giữ lớp (mặc định): 'ended' không làm gì
  assert.deepEqual(k5.endedLayers([ended(ids[0], 'e0')]), [], 'Giữ lớp: không dừng'); assert.equal(k5.runningList().length, 2);
  // Xoá lớp
  assert.deepEqual(k5.setEmptyMode('clear'), { reason: null, emptyMode: 'clear' }); assert.equal(k5.get().emptyMode, 'clear'); assert.equal(k5.view().emptyMode, 'clear', 'cửa sổ SMIX đọc được qua view()');
  assert.ok(JSON.parse(JSON.stringify(st5.raw.kmix)).emptyMode === 'clear', 'lưu vào file (là cấu hình, như tự chuyển cột)');
  assert.deepEqual(k5.endedLayers([{ id: ids[0], t: 1, d: 5, state: 'play', clip: 'e0' }, { id: ids[0], t: 5, d: 5, state: 'pause', clip: 'e0' }, { id: ids[0], t: 0, d: 0, state: 'loading', clip: 'e0' }, { id: ids[0], t: 0, d: 0, state: 'static', clip: 'e0' }]), [], 'chỉ state=ended mới dừng');
  assert.deepEqual(k5.endedLayers([ended(ids[0], 'clipKhac')]), [], 'báo cáo của clip CŨ (không khớp clip đang chạy) -> không xoá nhầm clip mới');
  assert.deepEqual(k5.endedLayers([{ id: ids[0], t: 5, d: 5, state: 'ended' }]), [], 'thiếu clip -> bỏ qua (an toàn)');
  assert.deepEqual(k5.endedLayers([ended('lKhongCo', 'e0')]), [], 'lớp lạ'); assert.deepEqual(k5.endedLayers([ended(ids[2], 'e0')]), [], 'lớp chưa chạy gì');
  for (const bad of [null, undefined, 'x', 5, {}, [null, 3, 'a', { id: 5 }]]) assert.deepEqual(k5.endedLayers(bad), [], 'đầu vào hỏng không ném lỗi');
  assert.equal(k5.runningList().length, 2, 'các trường hợp trên không dừng lớp nào');
  k5.transportSet(ids[0], { paused: true });
  assert.deepEqual(k5.endedLayers([ended(ids[0], 'e0')]), [], 'lớp đang tạm dừng: không xoá');
  k5.transportSet(ids[0], { paused: false, loop: false });
  assert.deepEqual(k5.endedLayers([ended(ids[0], 'e0'), ended(ids[1], 'f0')]), [ids[0], ids[1]], 'hai lớp cùng hết -> cùng dừng, giữ thứ tự báo');
  assert.deepEqual(k5.runningList(), [], 'lớp đã dừng sạch'); assert.deepEqual(k5.view().transport, {}, 'trạng thái phát của lớp dừng cũng dọn');
  assert.deepEqual(k5.endedLayers([ended(ids[0], 'e0')]), [], 'báo lần hai (lớp đã dừng) không làm gì');
  // lớp khoá vẫn tự dừng khi hết clip (khoá chỉ chặn SỬA lớp, không chặn phát — như U4.4)
  k5.runCell(0, 1); k5.layerSet(ids[0], { locked: true }); assert.deepEqual(k5.endedLayers([ended(ids[0], 'e1')]), [ids[0]], 'lớp khoá vẫn dừng khi hết');
  // về Giữ lớp: xoá trường, không để lại vết
  assert.deepEqual(k5.setEmptyMode('keep'), { reason: null, emptyMode: 'keep' }); assert.ok(!('emptyMode' in k5.get()), 'keep = xoá trường (R2)');
  // bộ nhớ nhịp/auto khác không bị đụng
  assert.equal(k5.get().bpm, K.BPM_DEF);
}
// filterTransportReport: clip là TUỲ CHỌN (đầu ra cũ không đổi), chỉ nhận chuỗi hợp lệ
{
  const ids2 = ['lAAAAAA'];
  assert.deepEqual(K.filterTransportReport([{ id: 'lAAAAAA', t: 1, d: 2, state: 'ended', clip: 'kA1' }], ids2), [{ id: 'lAAAAAA', t: 1, d: 2, state: 'ended', clip: 'kA1' }], 'có clip -> giữ');
  for (const bad of [5, null, {}, 'a b', '', 'x'.repeat(81), '<img>']) assert.ok(!('clip' in K.filterTransportReport([{ id: 'lAAAAAA', t: 1, d: 2, state: 'play', clip: bad }], ids2)[0]), 'clip lạ bị bỏ: ' + String(bad).slice(0, 8));
}
// đường nối U4.5 (đọc mã nguồn)
{
  const m5 = fs.readFileSync(path.join(__dirname, '..', 'main/main.js'), 'utf8'), kx5 = fs.readFileSync(path.join(__dirname, '..', 'renderer/kmixlayers.js'), 'utf8'), sv5 = fs.readFileSync(path.join(__dirname, '..', 'main/server.js'), 'utf8');
  assert.ok(/kmixEmptyModeSet: v => kmixDone\(kmix\.setEmptyMode\(v\)\)/.test(m5), 'kmixEmptyModeSet đi qua kmixDone (đẩy kế hoạch + trạng thái mới)');
  assert.ok(/if \(kmix\.endedLayers\(rows\)\.length\) kmixPush\(\);/.test(m5), 'báo ngược đã lọc -> dừng lớp hết clip rồi đẩy trạng thái');
  assert.ok(/ipcMain\.on\('kmix-tp'[\s\S]*?e\.sender\.id !== tv\.masterId\(\)\) return;[\s\S]*?endedLayers\(rows\)/.test(m5), 'chỉ báo ngược từ cửa sổ chủ mới dẫn tới dừng lớp');
  assert.ok(!/kmixEmptyMode|endedLayers/.test(sv5), 'điện thoại không có đường tới ô Giữ/Xoá lớp (R3)');
  assert.ok(/clip: String\(L\.clipId\)/.test(kx5), 'bộ vẽ kèm id clip trong báo ngược');
}

console.log('kmix-transport-test: OK');
