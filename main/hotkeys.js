'use strict';
/** U17.1 — «Phím tắt tuỳ chỉnh»: dữ liệu + kiểm tra xung đột (THUẦN: không Electron, không DOM; test bằng node).
 *
 *  hotkeys: [{ id, action, arg, accel }]  (≤ 60)
 *   · action = một mã trong ACTIONS (Phát clip lưới số N, Phát ô SMIX, Chạy cột SMIX, Cut, Fade, Quick Play, FTB, Blackout, Màn chờ,
 *     Tự chạy sang mục kế / Dừng, Ẩn/hiện lớp, Phát/Dừng lớp, Long View, Tăng/giảm Master).
 *   · arg    = số kèm theo hành động (clip N · lớp/cột · bước %) hoặc null. Số sai khoảng -> bỏ cả phím (R4: không bao giờ chạy nhầm clip/lớp).
 *   · accel  = tổ hợp phím viết kiểu Electron, chuẩn hoá «Ctrl+Alt+Shift+Phím» (vd 'Ctrl+Shift+F5', 'Alt+Q', 'F9', 'Num1').
 *
 *  Phím cố định của app (M, O, W, L, F, I, /, Space, +/−, 1…9, Alt+1…, Ctrl+S/O/F/K, Ctrl+Shift+P, mũi tên, Enter, Esc…) được ƯU TIÊN:
 *  phím tuỳ chỉnh trùng chúng bị báo FIXED và không có hiệu lực. Hai phím tuỳ chỉnh trùng nhau chỉ xung đột khi chế độ dùng được giao nhau
 *  (cùng một phím có thể là «Phát clip 1» ở FULL và «Chạy cột 1» ở SMIX); cái đứng trước thắng.
 *
 *  API: ACTIONS · RESERVED · MAX · parseAccel(s) · normAccel(s) · reservedHit(accel) · actionList() · normEntry(raw) · normList(raw)
 *       describe(entry) · checkList(list) · effective(list) · add(list, spec) · remove(list, id) · clear() · canBeGlobal(accel)
 *       view(list) · REPEAT  (U17.2: bản gửi cho giao diện — danh sách, xung đột, phần có hiệu lực kèm chế độ/lệnh; hành động được giữ phím để lặp)
 */
const MAX = 60, MAX_CLIP = 16, MAX_LAYER = 8, MAX_COL = 16;
const ALL = ['KARAOKE', 'FULL', 'SMIX'];

/** arg: kiểu số kèm theo. cmd: mã trong sổ lệnh (renderer/commands.js) nếu hành động chính là lệnh có sẵn — U17.2 gọi lại đúng lệnh đó (không viết lại logic). */
const ACTIONS = Object.freeze({
  'clip-play': { label: 'Phát clip lưới số N', arg: 'clip', modes: ['FULL'], cmd: null },
  'smix-cell': { label: 'Phát ô SMIX (lớp, cột)', arg: 'cell', modes: ['SMIX'], cmd: null },
  'smix-col': { label: 'Chạy cột SMIX', arg: 'col', modes: ['SMIX'], cmd: null },
  'cut': { label: 'Cut', arg: null, modes: ['FULL'], cmd: 'cut' },
  'fade': { label: 'Fade', arg: null, modes: ['FULL'], cmd: 'fade' },
  'quick-play': { label: 'Quick Play', arg: null, modes: ['FULL'], cmd: 'quick-play' },
  'stop-all': { label: 'Dừng mọi âm thanh', arg: null, modes: ['FULL', 'SMIX'], cmd: 'stop-all' },
  'ftb': { label: 'FTB (Fade To Black)', arg: null, modes: ['FULL'], cmd: 'ftb' },
  'blackout': { label: 'Blackout', arg: null, modes: ALL.slice(), cmd: 'blackout' },
  'standby': { label: 'Màn chờ', arg: null, modes: ALL.slice(), cmd: 'standby' },
  'auto-next': { label: 'Tự chạy: sang mục kế', arg: null, modes: ['FULL'], cmd: null },
  'auto-stop': { label: 'Tự chạy: dừng', arg: null, modes: ['FULL'], cmd: null },
  'layer-hide': { label: 'Ẩn/hiện lớp', arg: 'layer', modes: ['SMIX'], cmd: null },
  'layer-play': { label: 'Phát/Dừng lớp', arg: 'layer', modes: ['SMIX'], cmd: null },
  'rail': { label: 'Thu gọn / mở cột Tìm bài và Playlist', arg: null, modes: ['FULL', 'SMIX'], cmd: null },
  'longview': { label: 'Long View', arg: null, modes: ALL.slice(), cmd: 'longview' },
  'master-up': { label: 'Tăng Master', arg: 'step', modes: ['SMIX'], cmd: null },     // R9: «Master» = độ mờ tổng (Master opacity, U4.6) của cửa sổ SMIX
  'master-down': { label: 'Giảm Master', arg: 'step', modes: ['SMIX'], cmd: null }
});
const ACTION_IDS = Object.keys(ACTIONS);

// ---------------------------------------------------------------- phím tắt: đọc / chuẩn hoá
const MOD_ALIAS = { ctrl: 'ctrl', control: 'ctrl', commandorcontrol: 'ctrl', cmdorctrl: 'ctrl', alt: 'alt', option: 'alt', shift: 'shift' };   // Win/Meta/Super: bị từ chối (Windows giữ cho hệ điều hành)
const KEY_ALIAS = {
  esc: 'Escape', escape: 'Escape', return: 'Enter', enter: 'Enter', space: 'Space', spacebar: 'Space', tab: 'Tab', backspace: 'Backspace',
  del: 'Delete', delete: 'Delete', ins: 'Insert', insert: 'Insert', home: 'Home', end: 'End', pageup: 'PageUp', pgup: 'PageUp', pagedown: 'PageDown', pgdn: 'PageDown',
  up: 'Up', arrowup: 'Up', down: 'Down', arrowdown: 'Down', left: 'Left', arrowleft: 'Left', right: 'Right', arrowright: 'Right',
  plus: 'Plus', numadd: 'NumAdd', numsub: 'NumSub', nummult: 'NumMult', nummul: 'NumMult', numdiv: 'NumDiv', numdec: 'NumDec'
};
const PUNCT = '`-=[]\\;\',./';

function normKey(tok) {
  const t = String(tok);
  if (t.length === 1) {
    if (/[a-z]/i.test(t)) return t.toUpperCase();
    if (/[0-9]/.test(t)) return t;
    if (PUNCT.includes(t)) return t;
    return null;
  }
  const l = t.toLowerCase();
  if (KEY_ALIAS[l]) return KEY_ALIAS[l];
  let m = /^f([1-9]|1[0-9]|2[0-4])$/.exec(l); if (m) return 'F' + m[1];
  m = /^num([0-9])$/.exec(l); if (m) return 'Num' + m[1];
  return null;
}

/** 'ctrl+shift+f5' -> { ctrl, alt, shift, key } | null. Chỉ một phím chính; chỉ Ctrl/Alt/Shift là phím bổ trợ; không trùng phím bổ trợ. */
function parseAccel(s) {
  if (typeof s !== 'string') return null;
  let str = s.trim(); if (!str || str.length > 40) return null;
  let keyTok, head;
  if (str === '+') { keyTok = 'Plus'; head = ''; }
  else if (str.endsWith('++')) { keyTok = 'Plus'; head = str.slice(0, -2); }
  else { const i = str.lastIndexOf('+'); keyTok = i < 0 ? str : str.slice(i + 1); head = i < 0 ? '' : str.slice(0, i); }
  const key = normKey(keyTok.trim()); if (!key) return null;
  const out = { ctrl: false, alt: false, shift: false, key };
  if (head.trim() !== '') {
    for (const raw of head.split('+')) {
      const m = MOD_ALIAS[raw.trim().toLowerCase()]; if (!m || out[m]) return null;
      out[m] = true;
    }
  }
  return out;
}
const fmt = p => [p.ctrl && 'Ctrl', p.alt && 'Alt', p.shift && 'Shift', p.key].filter(Boolean).join('+');
/** Chuẩn hoá về 'Ctrl+Alt+Shift+Phím'; không hiểu được -> null. */
function normAccel(s) { const p = parseAccel(s); return p ? fmt(p) : null; }

// ---------------------------------------------------------------- phím cố định (ưu tiên)
// m: 'none' = đúng không phím bổ trợ · 'any' = có hay không đều bị app xử lý · true/false = bắt buộc có/không. Lấy từ dashboard.js (keydown cuối trang) + go.js + palette.js.
const R = (key, ctrl, alt, shift, why) => ({ key, ctrl, alt, shift, why });
const RESERVED = [];
for (const k of ['M', 'O', 'W']) RESERVED.push(R(k, false, false, 'any', 'phím ' + k + ' có sẵn'));
RESERVED.push(R('L', false, false, false, 'phím L (Long View)'));
for (const k of ['F', 'I']) RESERVED.push(R(k, false, false, 'any', 'phím ' + k + ' (toàn màn hình)'));
RESERVED.push(R('/', 'any', 'any', 'any', 'phím / (tìm kiếm)'));
RESERVED.push(R('Space', 'any', 'any', 'any', 'phím Space (phát/tạm dừng)'));
for (const k of ['Plus', '=', '-', 'NumAdd', 'NumSub']) RESERVED.push(R(k, 'any', 'any', 'any', 'phím âm lượng +/−'));
for (let i = 1; i <= 9; i++) { RESERVED.push(R(String(i), false, false, false, 'phím ' + i + ' (hiệu ứng âm thanh)')); RESERVED.push(R('Num' + i, false, false, false, 'phím ' + i + ' (hiệu ứng âm thanh)')); }
RESERVED.push(R('F', true, 'any', 'any', 'Ctrl+F (tìm kiếm)'), R('K', true, 'any', 'any', 'Ctrl+K (tìm kiếm)'));
RESERVED.push(R('S', true, false, false, 'Ctrl+S (lưu dự án)'), R('O', true, false, false, 'Ctrl+O (mở dự án)'));
RESERVED.push(R('P', true, false, true, 'Ctrl+Shift+P (tìm lệnh nhanh)'));
RESERVED.push(R('Left', true, 'any', 'any', 'Ctrl+← (tua lùi 10 giây)'), R('Right', true, 'any', 'any', 'Ctrl+→ (tua tới 10 giây)'));
for (const k of ['Up', 'Down', 'Left', 'Right']) RESERVED.push(R(k, false, 'any', 'any', 'mũi tên (di chuyển chọn)'));
for (const k of ['Delete', 'Enter', 'Escape', 'Tab']) RESERVED.push(R(k, 'any', 'any', 'any', 'phím ' + k + ' (GO / chọn / đóng / chuyển ô)'));
for (const k of ['1', '2', '3', '4', '5', '6', '7', '8', 'Q', 'W', 'E', 'R', 'T', 'Y', 'U', 'I']) RESERVED.push(R(k, false, true, false, 'Alt+' + k + ' (phát ô lưới clip)'));
RESERVED.push(R('F4', 'any', true, 'any', 'Alt+F4 (đóng cửa sổ — Windows)'));
for (const k of ['C', 'X', 'A', 'Y']) RESERVED.push(R(k, true, false, false, 'Ctrl+' + k + ' (sao chép/cắt/chọn hết/làm lại trong ô nhập)'));
for (const k of ['V', 'Z']) RESERVED.push(R(k, true, false, 'any', 'Ctrl+' + k + ' (dán/hoàn tác trong ô nhập)'));   // Ctrl+Shift+V (dán trơn) · Ctrl+Shift+Z (làm lại)
Object.freeze(RESERVED);

const same = (rule, v) => rule === 'any' || rule === v;
/** Phím tuỳ chỉnh (đã chuẩn hoá hay chưa) có trùng phím cố định không -> mục RESERVED trùng, hoặc null. */
function reservedHit(accel) {
  const p = typeof accel === 'string' ? parseAccel(accel) : accel;
  if (!p) return null;
  return RESERVED.find(r => r.key === p.key && same(r.ctrl, p.ctrl) && same(r.alt, p.alt) && same(r.shift, p.shift)) || null;
}

/** Dùng làm phím TOÀN CỤC (globalShortcut, U17.3)? Cần Ctrl hoặc Alt, hoặc phím F1–F24 đứng một mình; không trùng phím cố định. Phím chữ trơn / Shift+chữ sẽ cướp chữ của app khác. */
function canBeGlobal(accel) {
  const p = parseAccel(accel); if (!p) return false;
  if (reservedHit(p)) return false;
  if (p.ctrl || p.alt) return true;
  return /^F([1-9]|1[0-9]|2[0-4])$/.test(p.key);
}

// ---------------------------------------------------------------- hành động + số kèm theo
const toInt = v => (typeof v === 'number' && Number.isInteger(v) ? v : typeof v === 'string' && /^[0-9]{1,3}$/.test(v.trim()) ? Number(v.trim()) : null);
const inRange = (v, lo, hi) => v !== null && v >= lo && v <= hi;

/** Chuẩn hoá `arg` theo hành động. Hợp lệ -> arg chuẩn (null nếu hành động không cần số); sai -> undefined. */
function normArg(action, arg) {
  const a = ACTIONS[action]; if (!a) return undefined;
  const o = arg && typeof arg === 'object' && !Array.isArray(arg) ? arg : null;
  if (a.arg === null) return null;
  if (!o) return a.arg === 'step' ? { step: 5 } : undefined;
  if (a.arg === 'clip') { const n = toInt(o.n); return inRange(n, 1, MAX_CLIP) ? { n } : undefined; }
  if (a.arg === 'col') { const col = toInt(o.col); return inRange(col, 1, MAX_COL) ? { col } : undefined; }
  if (a.arg === 'layer') { const layer = toInt(o.layer); return inRange(layer, 1, MAX_LAYER) ? { layer } : undefined; }
  if (a.arg === 'cell') { const layer = toInt(o.layer), col = toInt(o.col); return inRange(layer, 1, MAX_LAYER) && inRange(col, 1, MAX_COL) ? { layer, col } : undefined; }
  if (a.arg === 'step') { if (o.step === undefined) return { step: 5 }; const step = toInt(o.step); return inRange(step, 1, 25) ? { step } : undefined; }
  return undefined;
}

/** Danh sách hành động cho ô «Chức năng» của Cài đặt: [{ id, label, arg, modes }]. */
function actionList() { return ACTION_IDS.map(id => ({ id, label: ACTIONS[id].label, arg: ACTIONS[id].arg, modes: ACTIONS[id].modes.slice() })); }

const ID_OK = /^[a-z0-9][a-z0-9-]{0,23}$/;
/** Một phím tuỳ chỉnh thô -> { id?, action, arg, accel } chuẩn, hoặc null nếu hành động/số/phím không hợp lệ. (id do normList/add cấp.) */
function normEntry(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const action = typeof raw.action === 'string' ? raw.action : '';
  if (!Object.prototype.hasOwnProperty.call(ACTIONS, action)) return null;
  const arg = normArg(action, raw.arg); if (arg === undefined) return null;
  const accel = normAccel(raw.accel); if (!accel) return null;
  const e = { action, arg, accel };
  if (typeof raw.id === 'string' && ID_OK.test(raw.id)) e.id = raw.id;
  return e;
}

/** Danh sách thô (từ dự án/cấu hình) -> danh sách sạch ≤ 60, id duy nhất. Mục hỏng bị bỏ; mục TRÙNG phím vẫn giữ (checkList báo) để không mất dữ liệu người dùng. */
function normList(raw) {
  const out = [], used = new Set();
  if (!Array.isArray(raw)) return out;
  const free = () => { let n = 1; while (used.has('hk' + n)) n++; return 'hk' + n; };
  for (const r of raw) {
    if (out.length >= MAX) break;
    const e = normEntry(r); if (!e) continue;
    if (!e.id || used.has(e.id)) e.id = free();
    used.add(e.id); out.push({ id: e.id, action: e.action, arg: e.arg, accel: e.accel });
  }
  return out;
}

/** Tên dễ đọc cho danh sách: «Phát clip lưới số 3», «Phát ô SMIX: lớp 2, cột 4»… */
function describe(e) {
  const a = e && ACTIONS[e.action]; if (!a) return '';
  const g = e.arg || {};
  switch (e.action) {
    case 'clip-play': return 'Phát clip lưới số ' + g.n;
    case 'smix-cell': return 'Phát ô SMIX: lớp ' + g.layer + ', cột ' + g.col;
    case 'smix-col': return 'Chạy cột SMIX ' + g.col;
    case 'layer-hide': return 'Ẩn/hiện lớp ' + g.layer;
    case 'layer-play': return 'Phát/Dừng lớp ' + g.layer;
    case 'master-up': return 'Tăng Master ' + g.step + '%';
    case 'master-down': return 'Giảm Master ' + g.step + '%';
    default: return a.label;
  }
}

// ---------------------------------------------------------------- xung đột
const modesOverlap = (x, y) => ACTIONS[x].modes.some(m => ACTIONS[y].modes.includes(m));
/** Báo xung đột trong danh sách (đã chuẩn hoá): [{ id, kind:'FIXED'|'DUP', with?, why }]. Cái đứng trước thắng; mục FIXED không chiếm phím của mục sau. */
function checkList(list) {
  const out = [], seen = [];
  for (const e of Array.isArray(list) ? list : []) {
    if (!e || !ACTIONS[e.action]) continue;
    const hit = reservedHit(e.accel);
    if (hit) { out.push({ id: e.id, kind: 'FIXED', why: 'Trùng ' + hit.why }); continue; }
    const first = seen.find(s => s.accel === e.accel && modesOverlap(s.action, e.action));
    if (first) { out.push({ id: e.id, kind: 'DUP', with: first.id, why: 'Trùng phím đã gán cho «' + describe(first) + '»' }); continue; }
    seen.push(e);
  }
  return out;
}
/** Phần có hiệu lực (bỏ các mục bị checkList báo). U17.2 dùng danh sách này để phân phối phím. */
function effective(list) { const bad = new Set(checkList(list).map(c => c.id)); return (Array.isArray(list) ? list : []).filter(e => e && !bad.has(e.id)); }

// ---------------------------------------------------------------- sửa danh sách (trả danh sách MỚI, không đổi bản cũ)
/** Thêm một phím. spec = { action, arg?, accel }. ok:false + why: BAD_ACTION | BAD_ARG | BAD_ACCEL | FULL | FIXED | DUP (+ with, text). */
function add(list, spec) {
  const cur = normList(list), s = spec && typeof spec === 'object' ? spec : {};
  if (typeof s.action !== 'string' || !Object.prototype.hasOwnProperty.call(ACTIONS, s.action)) return { ok: false, why: 'BAD_ACTION' };
  const arg = normArg(s.action, s.arg); if (arg === undefined) return { ok: false, why: 'BAD_ARG' };
  const accel = normAccel(s.accel); if (!accel) return { ok: false, why: 'BAD_ACCEL' };
  if (cur.length >= MAX) return { ok: false, why: 'FULL' };
  const entry = { id: '', action: s.action, arg, accel };
  const used = new Set(cur.map(e => e.id)); let n = 1; while (used.has('hk' + n)) n++; entry.id = 'hk' + n;
  const next = cur.concat(entry), bad = checkList(next).find(c => c.id === entry.id);
  if (bad) return { ok: false, why: bad.kind, with: bad.with || null, text: bad.why };
  return { ok: true, list: next, entry };
}
function remove(list, id) {
  const cur = normList(list), i = cur.findIndex(e => e.id === id);
  if (i < 0) return { ok: false, why: 'NOTFOUND' };
  return { ok: true, list: cur.slice(0, i).concat(cur.slice(i + 1)) };
}
const clear = () => [];

// ---------------------------------------------------------------- U17.2: bản gửi cho giao diện
/** Hành động được phép lặp khi GIỮ phím (chỉnh Master từng nấc); mọi hành động khác chỉ chạy ở lần nhấn đầu (giữ phím không bắn lặp). */
const REPEAT = Object.freeze(['master-up', 'master-down']);
/** Danh sách đã chuẩn hoá -> { list, conflicts, active, max, actions }.
 *  active = phần CÓ HIỆU LỰC, mỗi mục { id, action, arg, accel, modes, cmd, repeat, label } — bộ phân phối phím ở cửa sổ chủ chỉ đọc phần này (không tự kiểm lại xung đột). */
function view(list) {
  const cur = normList(list), conflicts = checkList(cur), bad = new Set(conflicts.map(c => c.id));
  const active = cur.filter(e => !bad.has(e.id)).map(e => ({
    id: e.id, action: e.action, arg: e.arg, accel: e.accel,
    modes: ACTIONS[e.action].modes.slice(), cmd: ACTIONS[e.action].cmd, repeat: REPEAT.includes(e.action), label: describe(e)
  }));
  return { list: cur, conflicts, active, max: MAX, actions: actionList() };
}

module.exports = { REPEAT, view, MAX, MAX_CLIP, MAX_LAYER, MAX_COL, ACTIONS, ACTION_IDS, RESERVED, parseAccel, normAccel, reservedHit, canBeGlobal, normArg, actionList, normEntry, normList, describe, checkList, effective, add, remove, clear };
