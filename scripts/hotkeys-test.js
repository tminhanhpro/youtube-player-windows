'use strict';
// U17.1 — main/hotkeys.js: đọc/chuẩn hoá phím, phím cố định được ưu tiên, trùng nhau (chỉ khi chế độ giao nhau), số kèm theo, giới hạn 60,
// thêm/xoá/xoá hết không đổi bản cũ, phím toàn cục. Đối chiếu bảng phím cố định với dashboard.js để bảng không lệch khỏi mã thật.
const fs = require('fs'), path = require('path'), assert = require('assert');
const H = require('../main/hotkeys');
let n = 0; const ok = (c, m) => { assert.ok(c, m); n++; }; const eq = (a, b, m) => { assert.deepStrictEqual(a, b, m); n++; };

// ---- 1) chuẩn hoá phím
eq(H.normAccel('ctrl+shift+f5'), 'Ctrl+Shift+F5', 'chữ thường -> chuẩn');
eq(H.normAccel('Shift+Ctrl+Alt+a'), 'Ctrl+Alt+Shift+A', 'thứ tự bổ trợ cố định');
eq(H.normAccel('Control+Q'), 'Ctrl+Q'); eq(H.normAccel('CmdOrCtrl+Q'), 'Ctrl+Q'); eq(H.normAccel('Option+Q'), 'Alt+Q');
eq(H.normAccel('f9'), 'F9'); eq(H.normAccel('num1'), 'Num1'); eq(H.normAccel('Esc'), 'Escape'); eq(H.normAccel('ArrowUp'), 'Up'); eq(H.normAccel('pgdn'), 'PageDown');
eq(H.normAccel('Ctrl++'), 'Ctrl+Plus', '«Ctrl++» = Ctrl và phím cộng'); eq(H.normAccel('+'), 'Plus');
eq(H.normAccel('Alt+,'), 'Alt+,'); eq(H.normAccel('Ctrl+/'), 'Ctrl+/');
for (const bad of ['', ' ', 'Ctrl', 'Ctrl+', 'Ctrl+Alt', 'Ctrl+Ctrl+A', 'Meta+A', 'Win+A', 'Super+A', 'Ctrl+A+B', 'F25', 'F0', 'Ctrl+Shift+Ctrl+A', 'Ctrl+ä', 'x'.repeat(50), null, undefined, 5, {}, []]) eq(H.normAccel(bad), null, 'phím hỏng: ' + JSON.stringify(bad));
eq(H.normAccel('Ctrl+F24'), 'Ctrl+F24'); eq(H.normAccel('Ctrl+F1'), 'Ctrl+F1');

// ---- 2) phím cố định được ưu tiên — mọi phím cố định đã biết đều bị chặn
const fixed = ['M', 'Shift+M', 'O', 'W', 'L', 'F', 'Shift+F', 'I', '/', 'Ctrl+/', 'Space', 'Alt+Space', 'Plus', '=', '-', 'Ctrl+-', 'NumAdd', 'NumSub',
  '1', '5', '9', 'Num3', 'Ctrl+F', 'Ctrl+Shift+F', 'Ctrl+K', 'Ctrl+S', 'Ctrl+O', 'Ctrl+Shift+P', 'Ctrl+Left', 'Ctrl+Right', 'Up', 'Down', 'Left', 'Right', 'Shift+Up', 'Alt+Left',
  'Delete', 'Enter', 'Ctrl+Enter', 'Escape', 'Tab', 'Alt+1', 'Alt+E', 'Alt+Q', 'Alt+W', 'Alt+F4', 'Ctrl+C', 'Ctrl+V', 'Ctrl+X', 'Ctrl+A', 'Ctrl+Z', 'Ctrl+Y'];
for (const a of fixed) ok(H.reservedHit(a), 'phải là phím cố định: ' + a);
// ...và các phím TỰ DO thì không bị chặn nhầm
const free = ['A', 'B', 'Shift+L', 'Ctrl+L', 'Alt+L', '0', 'Num0', 'Shift+1', 'Ctrl+1', 'Ctrl+Alt+1', 'Alt+Shift+1', 'Ctrl+Shift+F5', 'F5', 'F9', 'Ctrl+Alt+Q', 'Alt+P', 'Ctrl+Shift+S', 'Ctrl+Shift+O',
  'Ctrl+Up', 'Ctrl+Down', 'Ctrl+Alt+P', 'Ctrl+P', 'Shift+P', 'Ctrl+Shift+A', 'Alt+A', 'Home', 'PageUp', 'Backspace', 'Alt+0'.replace('Alt+0', 'Ctrl+0')];
for (const a of free) eq(H.reservedHit(a), null, 'phím tự do: ' + a);
ok(H.reservedHit({ ctrl: false, alt: false, shift: false, key: 'M' }), 'nhận cả dạng đã đọc'); eq(H.reservedHit('rác'), null); eq(H.reservedHit(null), null);
ok(Object.isFrozen(H.RESERVED) && Object.isFrozen(H.ACTIONS), 'bảng không bị sửa');

// ---- 2b) đối chiếu với mã thật: phím cố định có trong dashboard.js (bảng lệch khỏi mã là test đỏ)
const dash = fs.readFileSync(path.join(__dirname, '../renderer/dashboard.js'), 'utf8');
const m = /const CLIP_KEY_CODES = \[([^\]]*)\]/.exec(dash); ok(m, 'dashboard.js còn CLIP_KEY_CODES');
const codes = m[1].split(',').map(s => s.trim().replace(/['"]/g, '')).filter(Boolean);
eq(codes.length, H.MAX_CLIP, 'số ô lưới clip = MAX_CLIP');
for (const c of codes) { const key = c.startsWith('Digit') ? c.slice(5) : c.slice(3); ok(H.reservedHit('Alt+' + key), 'Alt+' + key + ' của lưới clip phải được giữ chỗ'); }
for (const k of ['m', 'o', 'l', 'w']) ok(new RegExp("e\\.key === '" + k + "'").test(dash), 'dashboard.js còn xử lý phím ' + k);
ok(/e\.key === '\/'/.test(dash) && /e\.key === ' '/.test(dash), 'dashboard.js còn / và Space');
ok(/String\(e\.key\)\.toLowerCase\(\) !== 'p'/.test(dash), 'dashboard.js còn Ctrl+Shift+P');

// ---- 3) số kèm theo
const A = H.ACTIONS;
eq(Object.keys(A).length, 18, '18 hành động (thêm «rail» S3.4, «stop-all» T2.3)');
for (const id of ['clip-play', 'smix-cell', 'smix-col', 'cut', 'fade', 'quick-play', 'ftb', 'blackout', 'standby', 'auto-next', 'auto-stop', 'layer-hide', 'layer-play', 'longview', 'master-up', 'master-down']) ok(A[id], 'có hành động ' + id);
eq(H.normArg('cut', { x: 1 }), null, 'hành động không cần số -> null'); eq(H.normArg('nope', {}), undefined);
eq(H.normArg('clip-play', { n: 3 }), { n: 3 }); eq(H.normArg('clip-play', { n: '12' }), { n: 12 }, 'chuỗi số hợp lệ được nhận');
for (const bad of [{ n: 0 }, { n: 17 }, { n: -1 }, { n: 1.5 }, { n: 'a' }, { n: '' }, { n: '1e1' }, {}, null, [], 'x', { n: NaN }, { n: Infinity }]) eq(H.normArg('clip-play', bad), undefined, 'clip sai: ' + JSON.stringify(bad));
eq(H.normArg('smix-col', { col: 16 }), { col: 16 }); eq(H.normArg('smix-col', { col: 17 }), undefined); eq(H.normArg('smix-col', { col: 0 }), undefined);
eq(H.normArg('smix-cell', { layer: 8, col: 16 }), { layer: 8, col: 16 }); eq(H.normArg('smix-cell', { layer: 9, col: 1 }), undefined); eq(H.normArg('smix-cell', { layer: 1 }), undefined); eq(H.normArg('smix-cell', { col: 1 }), undefined);
eq(H.normArg('layer-hide', { layer: 1 }), { layer: 1 }); eq(H.normArg('layer-play', { layer: 9 }), undefined);
eq(H.normArg('master-up', null), { step: 5 }, 'Master: bước mặc định 5%'); eq(H.normArg('master-down', { step: 10 }), { step: 10 }); eq(H.normArg('master-up', { step: 26 }), undefined); eq(H.normArg('master-up', { step: 0 }), undefined); eq(H.normArg('master-up', {}), { step: 5 });
eq(H.normArg('clip-play', null), undefined, 'thiếu số của hành động cần số -> bỏ');

// ---- 4) normList: mục hỏng bị bỏ, id duy nhất, ≤ 60, mục trùng vẫn giữ
const raw = [
  { id: 'a1', action: 'cut', accel: 'f5' },
  { id: 'a1', action: 'fade', accel: 'F6' },                       // id trùng -> cấp id mới
  { action: 'clip-play', arg: { n: 2 }, accel: 'ctrl+alt+2' },    // thiếu id
  { action: 'clip-play', arg: { n: 99 }, accel: 'F7' },           // số sai -> bỏ
  { action: 'hack', accel: 'F8' },                                // hành động lạ -> bỏ
  { action: 'cut', accel: 'Meta+X' },                             // phím sai -> bỏ
  { id: 'BAD ID!', action: 'ftb', accel: 'F10' },                 // id xấu -> cấp mới
  { action: 'cut', accel: 'F5' },                                 // trùng phím — vẫn giữ, checkList báo
  null, 5, 'x', [], { action: 'cut' }
];
const L = H.normList(raw);
eq(L.map(e => e.action), ['cut', 'fade', 'clip-play', 'ftb', 'cut'], 'chỉ giữ mục hợp lệ, đúng thứ tự');
eq(new Set(L.map(e => e.id)).size, L.length, 'id duy nhất'); ok(L.every(e => /^[a-z0-9-]+$/.test(e.id)), 'id sạch');
eq(L[2], { id: L[2].id, action: 'clip-play', arg: { n: 2 }, accel: 'Ctrl+Alt+2' }, 'phím được chuẩn hoá');
eq(H.normList(null), []); eq(H.normList('x'), []); eq(H.normList({}), []);
const many = []; for (let i = 0; i < 100; i++) many.push({ action: 'clip-play', arg: { n: 1 + (i % 12) }, accel: 'Ctrl+Shift+F' + (1 + (i % 24)) });
eq(H.normList(many).length, 60, 'trần 60');
eq(H.normList(H.normList(raw)), H.normList(raw), 'chuẩn hoá hai lần không đổi (ổn định)');
const rawCopy = JSON.parse(JSON.stringify(raw)); H.normList(raw); eq(raw, rawCopy, 'không sửa dữ liệu vào');

// ---- 5) xung đột
let c = H.checkList(H.normList([
  { id: 'k1', action: 'cut', accel: 'F5' },
  { id: 'k2', action: 'fade', accel: 'F5' },                      // trùng k1, cùng chế độ FULL
  { id: 'k3', action: 'clip-play', arg: { n: 1 }, accel: 'M' },   // trùng phím cố định
  { id: 'k4', action: 'smix-col', arg: { col: 1 }, accel: 'F5' }, // F5 nhưng chỉ SMIX -> không xung đột với Cut (FULL)
  { id: 'k5', action: 'blackout', accel: 'F5' },                  // mọi chế độ -> trùng k1
  { id: 'k6', action: 'standby', accel: 'F6' },
  { id: 'k7', action: 'cut', accel: 'F6' },                       // k6 phủ mọi chế độ -> trùng
  { id: 'k8', action: 'ftb', accel: 'Alt+1' }
]));
eq(c.map(x => x.id + ':' + x.kind), ['k2:DUP', 'k3:FIXED', 'k5:DUP', 'k7:DUP', 'k8:FIXED'], 'báo đúng mục, đúng loại');
eq(c[0].with, 'k1'); ok(/Trùng/.test(c[0].why) && /Cut/.test(c[0].why), 'câu báo nêu phím đã gán'); ok(/phím M/.test(c[1].why), 'câu báo nêu phím cố định');
eq(H.effective(H.normList([{ id: 'k1', action: 'cut', accel: 'F5' }, { id: 'k2', action: 'fade', accel: 'F5' }, { id: 'k3', action: 'ftb', accel: 'L' }])).map(e => e.id), ['k1'], 'chỉ phần có hiệu lực');
eq(H.checkList([]), []); eq(H.checkList(null), []);
// mục FIXED không chiếm phím của mục sau (hai mục cùng bị FIXED, không báo DUP lẫn)
c = H.checkList(H.normList([{ id: 'x1', action: 'cut', accel: 'M' }, { id: 'x2', action: 'fade', accel: 'M' }]));
eq(c.map(x => x.kind), ['FIXED', 'FIXED']);

// ---- 6) add / remove / clear
let r = H.add([], { action: 'cut', accel: 'ctrl+alt+x' }); ok(r.ok && r.list.length === 1 && r.entry.accel === 'Ctrl+Alt+X' && r.entry.id === 'hk1', 'thêm được');
const base = r.list; const snap = JSON.stringify(base);
r = H.add(base, { action: 'fade', accel: 'Ctrl+Alt+X' }); ok(!r.ok && r.why === 'DUP' && r.with === 'hk1' && /Cut/.test(r.text), 'trùng phím đã gán bị từ chối');
r = H.add(base, { action: 'fade', accel: 'Space' }); ok(!r.ok && r.why === 'FIXED', 'trùng phím cố định bị từ chối');
r = H.add(base, { action: 'zzz', accel: 'F9' }); eq(r.why, 'BAD_ACTION'); r = H.add(base, null); eq(r.why, 'BAD_ACTION');
r = H.add(base, { action: 'clip-play', arg: { n: 40 }, accel: 'F9' }); eq(r.why, 'BAD_ARG'); r = H.add(base, { action: 'clip-play', accel: 'F9' }); eq(r.why, 'BAD_ARG');
r = H.add(base, { action: 'fade', accel: 'Meta+F' }); eq(r.why, 'BAD_ACCEL'); r = H.add(base, { action: 'fade' }); eq(r.why, 'BAD_ACCEL');
eq(JSON.stringify(base), snap, 'danh sách cũ không bị đổi');
r = H.add(base, { action: 'smix-col', arg: { col: 2 }, accel: 'ctrl+alt+x' }); ok(r.ok, 'cùng phím, chế độ không giao nhau (FULL / SMIX) -> được');
let full = []; const mods = ['Ctrl+Alt+', 'Ctrl+Shift+', 'Ctrl+Alt+Shift+']; for (let i = 0; i < 60; i++) { r = H.add(full, { action: 'longview', accel: mods[i % 3] + 'F' + (5 + Math.floor(i / 3) % 20) }); if (r.ok) full = r.list; }   // F5…F24: bỏ F4 (Alt+F4 giữ chỗ cho Windows)
eq(full.length, 60, 'đã dựng đủ 60 phím'); r = H.add(full, { action: 'cut', accel: 'Ctrl+Alt+Shift+F24' }); eq(r.why, 'FULL', 'đầy -> từ chối');
r = H.remove(full, 'hk1'); ok(r.ok && r.list.length === 59 && !r.list.some(e => e.id === 'hk1'), 'xoá được'); eq(H.remove(full, 'nope').why, 'NOTFOUND'); eq(full.length, 60, 'xoá không đổi bản cũ');
eq(H.clear(), [], 'xoá hết');
r = H.add(H.remove(base, 'hk1').list, { action: 'cut', accel: 'Ctrl+Alt+X' }); ok(r.ok && r.entry.id === 'hk1', 'id được cấp lại chỗ trống');

// ---- 7) mô tả + danh sách hành động + phím toàn cục
eq(H.describe({ action: 'clip-play', arg: { n: 3 } }), 'Phát clip lưới số 3'); eq(H.describe({ action: 'smix-cell', arg: { layer: 2, col: 4 } }), 'Phát ô SMIX: lớp 2, cột 4');
eq(H.describe({ action: 'master-up', arg: { step: 5 } }), 'Tăng Master 5%'); eq(H.describe({ action: 'cut', arg: null }), 'Cut'); eq(H.describe({ action: 'x' }), ''); eq(H.describe(null), '');
const al = H.actionList(); eq(al.length, 18); ok(al.every(a => a.id && a.label && Array.isArray(a.modes) && a.modes.length), 'mỗi hành động có tên + chế độ');
ok(al.find(a => a.id === 'blackout').modes.length === 3 && al.find(a => a.id === 'cut').modes.join() === 'FULL', 'chế độ dùng được');
ok(H.canBeGlobal('Ctrl+Alt+X') && H.canBeGlobal('F9') && H.canBeGlobal('Alt+F9') && H.canBeGlobal('Ctrl+Shift+F5'), 'phím toàn cục hợp lệ');
ok(!H.canBeGlobal('A') && !H.canBeGlobal('Shift+A') && !H.canBeGlobal('Ctrl+S') && !H.canBeGlobal('Space') && !H.canBeGlobal('Alt+1') && !H.canBeGlobal('rác') && !H.canBeGlobal('Alt+F4'), 'chữ trơn / phím cố định / hỏng không làm toàn cục');

// ---- 8) mọi hành động trỏ tới lệnh có thật trong sổ lệnh (nếu khai báo cmd)
const cmds = fs.readFileSync(path.join(__dirname, '../docs/ux-inventory.json'), 'utf8');
for (const [id, a] of Object.entries(A)) if (a.cmd) ok(cmds.includes('"cmd": "' + a.cmd + '"') || cmds.includes('"cmd":"' + a.cmd + '"'), 'lệnh ' + a.cmd + ' (hành động ' + id + ') có trong sổ lệnh');

console.log('hotkeys-test: OK (' + n + ' phép kiểm)');
