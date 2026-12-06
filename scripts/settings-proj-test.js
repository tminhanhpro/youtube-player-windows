'use strict';
// UX.5c (logic thuần) — Cài đặt → Dự án nhờ cửa sổ chính chạy Hoàn tác / mở lại dự án gần đây.
// (1) settingswin.normProjectRun: chỉ nhận 'undo' hoặc 'open' + số thứ tự 0..4 (R4: giá trị lạ → null, không ném lỗi).
// (2) main.js uiProjectRun (trích nguyên thân hàm, chạy với đồ giả): không nhận đường dẫn từ Cài đặt, tự tra trong danh sách gần đây, KARAOKE/không có cửa sổ chính → false,
//     đóng Cài đặt trước khi gửi, gửi đúng sự kiện 'project-run'.
const assert = require('assert'), fs = require('fs'), path = require('path');
const sw = require('../main/settingswin');

// ---- (1)
assert.deepEqual(sw.normProjectRun('undo'), { kind: 'undo' });
assert.deepEqual(sw.normProjectRun('undo', 3), { kind: 'undo' }, 'undo bỏ qua số thứ tự');
for (let i = 0; i < 5; i++) assert.deepEqual(sw.normProjectRun('open', i), { kind: 'open', index: i });
assert.deepEqual(sw.normProjectRun('open', '2'), { kind: 'open', index: 2 }, 'số dạng chữ qua IPC vẫn nhận');
for (const bad of [-1, 5, 99, 1.5, NaN, Infinity, null, undefined, '', 'x', true, false, [], {}, [1]]) assert.equal(sw.normProjectRun('open', bad), null, 'chỉ số lạ bị từ chối: ' + JSON.stringify(bad));
for (const bad of ['save', 'new', 'reset', 'OPEN', '', null, undefined, 1, {}, ['undo'], '../x']) assert.equal(sw.normProjectRun(bad, 0), null, 'kiểu lạ bị từ chối: ' + JSON.stringify(bad));
assert.equal(sw.MAX_RECENT_RUN, 5);

// ---- (2)
const src = fs.readFileSync(path.join(__dirname, '..', 'main', 'main.js'), 'utf8');
const a = src.indexOf('uiProjectRun: (kind, index) => {'); assert.ok(a > 0, 'main.js có uiProjectRun(kind, index) — KHÔNG có tham số đường dẫn');
const b = src.indexOf('\n  },\n', a); assert.ok(b > a);
const body = src.slice(a + 'uiProjectRun: '.length, b + 4);
assert.ok(!/uiProjectRun: \([^)]*path/i.test(src.slice(a, a + 80)), 'không nhận đường dẫn từ cửa sổ Cài đặt');
const make = env => new Function('settingsWin', 'win', 'settings', 'projectIO', 'settingsMgr', 'return (' + body + ');')(sw, env.win, env.settings, env.projectIO, env.settingsMgr);
function env(over = {}) {
  const log = [];
  const w = { isDestroyed: () => false, isMinimized: () => false, restore() { log.push('restore'); }, show() { log.push('show'); }, focus() { log.push('focus'); }, webContents: { send: (ch, p) => log.push(['send', ch, p]) } };
  return { log, win: 'win' in over ? over.win : w, settings: { uiMode: 'FULL', ...(over.settings || {}) }, projectIO: () => ({ recent: () => { if (over.recentThrows) throw new Error('x'); return over.recent === undefined ? [{ path: 'C:\\a.ytp.json', name: 'A' }, { path: 'C:\\b.ytp.json', name: 'B' }] : over.recent; } }), settingsMgr: { close: () => { log.push('closeSettings'); return true; } } };
}
{ const e = env(); const f = make(e);
  assert.equal(f('undo'), true); assert.deepEqual(e.log.filter(x => Array.isArray(x)), [['send', 'project-run', { kind: 'undo' }]]);
  assert.equal(e.log[0], 'closeSettings', 'đóng Cài đặt TRƯỚC khi đưa cửa sổ chính lên và gửi lệnh'); assert.ok(e.log.indexOf('focus') < e.log.findIndex(x => Array.isArray(x)), 'đưa cửa sổ chính lên trước khi gửi'); }
{ const e = env(); const f = make(e);
  assert.equal(f('open', 1), true); assert.deepEqual(e.log.filter(x => Array.isArray(x)), [['send', 'project-run', { kind: 'open', path: 'C:\\b.ytp.json' }]], 'đường dẫn do main tra theo số thứ tự'); }
{ const e = env(); const f = make(e); assert.equal(f('open', 2), false, 'số thứ tự ngoài danh sách'); assert.equal(f('open', 'C:\\evil.exe'), false, 'đường dẫn gửi từ ngoài bị từ chối'); assert.equal(f('open', -1), false); assert.equal(f('save'), false);
  assert.deepEqual(e.log, [], 'từ chối thì không đóng Cài đặt, không gửi gì'); }
for (const [name, over] of [['danh sách rỗng', { recent: [] }], ['danh sách hỏng', { recent: 'rác' }], ['mục thiếu đường dẫn', { recent: [{ name: 'A' }] }], ['đường dẫn rỗng', { recent: [{ path: '', name: 'A' }] }], ['đọc danh sách ném lỗi', { recentThrows: true }]]) {
  const e = env(over); assert.equal(make(e)('open', 0), false, name); assert.deepEqual(e.log, [], name + ': không gửi gì'); }
{ const e = env({ settings: { uiMode: 'KARAOKE' } }); assert.equal(make(e)('undo'), false, 'KARAOKE không có đường này (R15)'); assert.deepEqual(e.log, []); }
{ const e = env({ win: null }); assert.equal(make(e)('undo'), false, 'chưa có cửa sổ chính'); }
{ const e = env(); e.win.isDestroyed = () => true; assert.equal(make(e)('undo'), false, 'cửa sổ chính đã đóng'); }
{ const e = env(); e.win.isMinimized = () => true; assert.equal(make(e)('undo'), true); assert.ok(e.log.includes('restore'), 'cửa sổ chính đang thu nhỏ thì khôi phục'); }

// ---- (3) renderer nhận lệnh: chỉ qua projectRun, bỏ qua KARAOKE, không tự bấm nút nào
const dash = fs.readFileSync(path.join(__dirname, '..', 'renderer', 'dashboard.js'), 'utf8');
const line = dash.split('\n').find(l => l.includes("bridge.on('project-run'")); assert.ok(line, 'dashboard.js nhận sự kiện project-run');
assert.ok(line.includes('inKaraoke()') && line.includes("projectRun('undo')") && line.includes("projectRun('open', r.path)"), 'KARAOKE bỏ qua; chạy qua projectRun (hộp xác nhận/tiến độ/thông báo dùng chung)');
assert.ok(!/\.click\(\)/.test(line), 'không bấm hộ nút nào');
console.log('settings-proj-test: OK (UX.5c: normProjectRun + uiProjectRun + bộ nhận project-run)');
