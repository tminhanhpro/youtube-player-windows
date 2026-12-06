'use strict';
// UX.1 — sổ lệnh (renderer/commands.js, thuần): đăng ký/từ chối, lọc theo tầng/chế độ, lệnh danger không ở Tầng 1,
// lệnh khẩn cấp không confirm, chạy lệnh (chế độ, xác nhận, lỗi), DEFAULTS khớp docs/ux-inventory.json và dashboard.html, bindDom bấm đúng nút.
const assert = require('assert'), fs = require('fs'), path = require('path');
const C = require('../renderer/commands.js'), read = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
const ok = (id, o) => Object.assign({ id, label: 'Lệnh ' + id, tier: 2, group: 'G', modes: ['FULL', 'SMIX'], run() {} }, o || {});

// 1) đăng ký + từ chối
const r = C.create();
assert.equal(r.register(ok('a')), true); assert.equal(r.register(ok('a')), false, 'trùng id bị từ chối');
for (const bad of [null, 5, {}, ok('B!'), ok(''), ok('x', { label: '' }), ok('x', { run: null }), ok('x', { tier: 4 }), ok('x', { tier: 0 }), ok('x', { modes: [] }), ok('x', { modes: ['LED'] }), ok('x', { modes: 'FULL' })]) assert.equal(r.register(bad), false, 'từ chối ' + JSON.stringify(bad && bad.id));
assert.equal(r.register(ok('d1', { tier: 1, danger: true })), false, 'danger không bao giờ ở Tầng 1');
assert.equal(r.register(ok('d2', { tier: 3, danger: true, confirm: true })), true);
assert.equal(r.register(ok('blackout', { tier: 1, confirm: true })), false, 'khẩn cấp không bị hỏi xác nhận');
assert.equal(r.register(ok('standby', { tier: 1, confirm: true })), false);
assert.equal(r.register(ok('blackout', { tier: 1 })), true); assert.equal(r.size(), 3);
assert.throws(() => { r.get('a').label = 'x'; }, 'lệnh đã đăng ký bị đóng băng'); assert.equal(r.get('zzz'), null); assert.equal(r.has('a'), true);
// 2) lọc
r.register(ok('k1', { tier: 1, modes: ['KARAOKE', 'FULL', 'SMIX'], group: 'Nhạc', label: 'Phát / Dừng' })); r.register(ok('s1', { tier: 3, modes: ['SMIX'] }));
assert.deepEqual(r.list({ tier: 1 }).map(c => c.id), ['blackout', 'k1']);
assert.deepEqual(r.list({ mode: 'KARAOKE' }).map(c => c.id), ['k1'], 'KARAOKE chỉ thấy lệnh có KARAOKE');
assert.deepEqual(r.list({ mode: 'SMIX', tier: 3 }).map(c => c.id), ['d2', 's1']);
assert.deepEqual(r.list({ danger: true }).map(c => c.id), ['d2']); assert.deepEqual(r.list({ group: 'Nhạc' }).map(c => c.id), ['k1']);
assert.deepEqual(r.list({ q: 'dừng' }).map(c => c.id), ['k1']); assert.equal(r.list().length, 5); assert.deepEqual(r.list({ tier: 2, mode: 'KARAOKE' }), []);
// 3) chạy
let n = 0; const rr = C.create();
rr.register(ok('go', { modes: ['FULL'], run: ctx => { n++; assert.equal(ctx.mode, 'FULL'); } })); rr.register(ok('del', { tier: 3, danger: true, confirm: true, run: () => { n += 10; } })); rr.register(ok('boom', { run: () => { throw new Error('hỏng'); } }));
assert.deepEqual(rr.run('go', { mode: 'FULL' }), { ok: true }); assert.equal(n, 1);
assert.deepEqual(rr.run('go', { mode: 'KARAOKE' }), { ok: false, reason: 'mode' }); assert.equal(n, 1, 'sai chế độ thì không chạy');
assert.deepEqual(rr.run('nope'), { ok: false, reason: 'unknown' });
assert.deepEqual(rr.run('del', {}), { ok: false, reason: 'confirm' }); assert.equal(n, 1, 'chưa xác nhận thì không chạy'); assert.equal(rr.run('del', { confirmed: true }).ok, true); assert.equal(n, 11);
const b = rr.run('boom'); assert.equal(b.ok, false); assert.equal(b.reason, 'error'); assert.equal(b.error, 'hỏng', 'lỗi không ném ra ngoài (R4)');
// 4) DEFAULTS: hợp lệ, khớp bảng kiểm kê và dashboard.html
const inv = JSON.parse(read('docs/ux-inventory.json')).rows.filter(x => x.scope === 'dash'), html = read('renderer/dashboard.html');
const full = C.create(); for (const d of C.DEFAULTS) assert.equal(full.register(Object.assign({}, d, { run() {} })), true, 'DEFAULTS hợp lệ: ' + d.id);
assert.equal(full.size(), C.DEFAULTS.length, 'không trùng id trong DEFAULTS');
const secIds = require('../main/settingswin').SECTIONS.map(s => s.id);
for (const d of C.DEFAULTS) {
  if (d.sec) { assert.ok(secIds.includes(d.sec), d.id + ': mục Cài đặt «' + d.sec + '» có thật'); assert.equal(d.el, undefined, d.id + ': lệnh mở mục Cài đặt, không gắn nút ở cửa sổ chính (UX.5b)'); assert.ok(d.tier >= 2 && (!d.danger || d.confirm), d.id + ': lệnh Cài đặt không ở Tầng 1, việc nguy hiểm phải có xác nhận'); continue;   // UX.5d: proj-pack chỉ là công tắc, không nguy hiểm
 }
  const row = inv.find(x => x.id === d.el); assert.ok(row, d.id + ': nút ' + d.el + ' có trong bảng kiểm kê'); assert.equal(row.cmd, d.id, d.id + ' khớp mã lệnh'); assert.equal(row.tier, d.tier, d.id + ' khớp tầng'); assert.deepEqual(row.modes, d.modes, d.id + ' khớp chế độ');
  assert.ok(new RegExp('<button\\b[^>]*\\bid="' + d.el + '"').test(html), d.id + ': <button id="' + d.el + '"> có trong dashboard.html');
  if (/nguy hiểm/i.test(row.note || '')) assert.ok(d.danger && d.confirm, d.id + ' nguy hiểm phải có danger+confirm');
}
for (const id of ['blackout', 'standby', 'karaoke-led', 'ftb', 'led-replay', 'cheer', 'tpl-event', 'map-led', 'autorun', 'play', 'next']) assert.equal(full.get(id).tier, 1, id + ' ở Tầng 1');
assert.equal(full.get('blackout').el, 'scrOff'); assert.ok(!full.get('blackout').confirm && !full.get('standby').confirm);
for (const id of ['reset-defaults', 'led-close', 'proj-open', 'tab-del', 'clip-del']) assert.ok(full.get(id).danger && full.get(id).tier >= 2, id + ' nguy hiểm, không ở Tầng 1');
// 5) bindDom: run = bấm đúng nút; nút thiếu/disabled không ném lỗi
const clicks = [], cls = new Set(['m-full']);
const doc = { body: { classList: { contains: c => cls.has(c) } }, getElementById: id => id === 'scrOff' ? { click: () => clicks.push(id) } : id === 'scrStandby' ? { disabled: true, click: () => clicks.push('X') } : null };
const bound = C.bindDom(C.create(), doc), mode = C.curMode(doc); assert.equal(mode, 'FULL');
assert.equal(bound.run('blackout', { mode }).ok, true); assert.deepEqual(clicks, ['scrOff']); assert.equal(bound.run('standby', { mode }).ok, true); assert.equal(bound.run('ftb', { mode }).ok, true); assert.deepEqual(clicks, ['scrOff'], 'nút disabled/thiếu: không bấm, không lỗi');
cls.clear(); cls.add('m-kmix'); assert.equal(C.curMode(doc), 'SMIX'); cls.clear(); assert.equal(C.curMode(doc), 'KARAOKE'); assert.equal(C.curMode(null), 'KARAOKE');
assert.equal(bound.run('ftb', { mode: 'KARAOKE' }).reason, 'mode', 'KARAOKE không chạy lệnh Bàn LED');
// 5b) UX.9: onRun — gọi sau lệnh chạy THÀNH CÔNG (không gọi khi bị từ chối/lỗi), running() đúng trong lúc chạy, người nghe lỗi không làm hỏng lệnh, huỷ đăng ký được
{
  const r = C.create(), seen = []; let inside = null;
  r.register({ id: 'a1', label: 'A', tier: 2, group: 'G', modes: ['FULL'], run: () => { inside = r.running(); } });
  r.register({ id: 'b1', label: 'B', tier: 2, group: 'G', modes: ['FULL'], confirm: true, run: () => {} });
  r.register({ id: 'c1', label: 'C', tier: 2, group: 'G', modes: ['FULL'], run: () => { throw new Error('boom'); } });
  const off = r.onRun(e => seen.push(e.id)); r.onRun(() => { throw new Error('người nghe lỗi'); });
  assert.equal(r.running(), false); assert.equal(r.run('a1', { mode: 'FULL' }).ok, true); assert.equal(inside, true); assert.equal(r.running(), false);
  assert.equal(r.run('a1', { mode: 'KARAOKE' }).reason, 'mode'); assert.equal(r.run('b1', { mode: 'FULL' }).reason, 'confirm'); assert.equal(r.run('c1', { mode: 'FULL' }).reason, 'error'); assert.equal(r.run('zz', {}).reason, 'unknown');
  assert.deepEqual(seen, ['a1'], 'chỉ lần chạy thành công được báo'); assert.equal(r.running(), false, 'lệnh lỗi vẫn thả cờ running');
  assert.equal(r.run('b1', { mode: 'FULL', confirmed: true }).ok, true); assert.deepEqual(seen, ['a1', 'b1']);
  off(); r.run('a1', { mode: 'FULL' }); assert.deepEqual(seen, ['a1', 'b1'], 'đã huỷ đăng ký'); assert.equal(typeof r.onRun('không phải hàm'), 'function');
}
// 6) dashboard nạp commands.js trước dashboard.js và đăng ký sổ
assert.ok(html.indexOf('commands.js') > 0 && html.indexOf('commands.js') < html.indexOf('dashboard.js"'));
assert.ok(/window\.ytpCmds\s*=\s*ytpCommands\.bindDom\(/.test(read('renderer/dashboard.js')));
console.log('commands-test: OK (' + C.DEFAULTS.length + ' lệnh mặc định)');
