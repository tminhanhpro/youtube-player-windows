'use strict';
// UX.0 — bảng kiểm kê nút: mọi nút/ô nhập có `id` trong renderer/dashboard.html và web/index.html phải có dòng trong docs/ux-inventory.json
// (không nút mồ côi), và ngược lại không có dòng nào trỏ tới id không còn. Kiểm thêm: tầng hợp lệ, việc nguy hiểm không ở Tầng 1, lệnh khẩn cấp ở Tầng 1,
// lệnh trùng (Blackout/Màn chờ) cùng một mã lệnh, bảng .md khớp bảng .json. Không cần Electron/Chromium.
const assert = require('assert'), fs = require('fs'), path = require('path');
const root = f => path.join(__dirname, '..', f), read = f => fs.readFileSync(root(f), 'utf8');
const inv = JSON.parse(read('docs/ux-inventory.json')), rows = inv.rows;
const ids = html => { const out = []; for (const m of html.matchAll(/<(button|input|select|textarea)\b[^>]*?\bid="([^"]+)"/g)) out.push(m[2]); return out; };
const dash = ids(read('renderer/dashboard.html')), web = ids(read('web/index.html'));
assert.ok(dash.length > 100 && web.length > 30, 'đọc được đủ nút');

// 1) cấu trúc từng dòng
const seen = new Set();
for (const r of rows) {
  assert.ok(r.id && r.label && r.where, 'dòng thiếu id/label/where: ' + JSON.stringify(r));
  assert.ok(r.scope === 'dash' || r.scope === 'remote', 'scope lạ: ' + r.id);
  assert.ok([0, 1, 2, 3].includes(r.tier), 'tầng lạ: ' + r.id);
  assert.ok(Array.isArray(r.modes) && r.modes.length && r.modes.every(m => ['KARAOKE', 'FULL', 'SMIX'].includes(m)), 'chế độ lạ: ' + r.id);
  const k = r.scope + ':' + r.id; assert.ok(!seen.has(k), 'trùng dòng: ' + k); seen.add(k);
}
// 2) không nút mồ côi, không dòng mồ côi
for (const [scope, list] of [['dash', dash], ['remote', web]]) {
  const have = new Set(rows.filter(r => r.scope === scope).map(r => r.id));
  const missing = [...new Set(list)].filter(i => !have.has(i)); assert.deepEqual(missing, [], 'nút chưa có trong bảng (' + scope + '): ' + missing.join(', '));
  const extra = [...have].filter(i => !list.includes(i)); assert.deepEqual(extra, [], 'dòng trỏ tới nút không còn (' + scope + '): ' + extra.join(', '));
}
// 3) R13: việc nguy hiểm không bao giờ ở Tầng 1; việc khẩn cấp luôn ở Tầng 1
const D = id => rows.find(r => r.scope === 'dash' && r.id === id);
for (const r of rows.filter(r => /nguy hiểm/i.test(r.note || ''))) assert.ok(r.tier !== 1, 'việc nguy hiểm không được ở Tầng 1: ' + r.id);
for (const id of ['ledSysOff', 'projOpen', 'clipTabDel', 'clipMDel', 'outFs']) assert.ok(D(id).tier >= 2, id + ' không ở Tầng 1');
const t1cmds = new Set(rows.filter(r => r.scope === 'dash' && r.tier === 1).map(r => r.cmd));
for (const c of ['blackout', 'standby', 'karaoke-led', 'ftb', 'led-replay', 'cheer', 'tpl-event', 'map-led', 'autorun', 'autorun-toggle']) assert.ok(t1cmds.has(c), 'lệnh khẩn cấp phải ở Tầng 1: ' + c);
// 4) lệnh trùng tên: cùng mã lệnh
assert.equal(D('scrOff').cmd, 'blackout'); assert.equal(D('ledSysBlack').cmd, 'blackout'); assert.equal(D('scrStandby').cmd, D('ledSysStandby').cmd);
assert.equal(D('ledSettings').cmd, D('ledSysSettings').cmd); assert.equal(D('projSave').cmd, 'proj-save');   // UX.5d: bản trùng ledProjSave đã bỏ khỏi ⚙ Bàn LED
// 5) quyết định đã chốt 05/12: Template cưới + Map LED ra Tầng 1; Tải sẵn ở Tầng 2; Ghi/Phát trực tiếp bắt đầu ở Tầng 2
assert.equal(D('ledSysMap').tier, 1); assert.equal(D('ledTplEvent').tier, 1); assert.equal(D('t-dl').tier, 2); assert.equal(D('ledSysRec').tier, 2); assert.equal(D('ledSysLive').tier, 2);
// 6) KARAOKE: không dòng FULL/SMIX-only nào bị gán nhầm là chạy ở KARAOKE (các khối .led-only/.full-only/.kmix-only)
const html = read('renderer/dashboard.html');
for (const m of html.matchAll(/<[^>]*\bclass="([^"]*)"[^>]*\bid="([^"]+)"|<[^>]*\bid="([^"]+)"[^>]*\bclass="([^"]*)"/g)) {
  const cls = m[1] || m[4], id = m[2] || m[3], r = D(id); if (!r) continue;
  if (/\bkmix-only\b/.test(cls)) assert.deepEqual(r.modes, ['SMIX'], id + ' chỉ SMIX');
  if (/\bfull-only\b/.test(cls)) assert.deepEqual(r.modes, ['FULL'], id + ' chỉ FULL');
  if (/\bled-only\b/.test(cls)) assert.deepEqual(r.modes, ['FULL', 'SMIX'], id + ' FULL+SMIX');
}
// 7) bảng .md khớp .json (sinh bằng scripts/_ux-inventory-md.js)
const md = read('docs/ux-inventory.md');
for (const r of rows) assert.ok(md.includes('`' + r.id + '`'), 'docs/ux-inventory.md thiếu ' + r.id + ' — chạy: node scripts/_ux-inventory-md.js');
console.log('ui-inventory-test: OK (' + rows.length + ' dòng, ' + dash.length + ' nút dashboard, ' + web.length + ' nút remote)');
