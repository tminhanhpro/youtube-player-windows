'use strict';
// U19.4 — rà phân tầng: sổ lệnh khớp bảng kiểm kê; Chat/Hỗ trợ ở Tầng 2, không hiện ở KARAOKE; việc nguy hiểm không ở Tầng 1.
const assert = require('assert'), fs = require('fs'), path = require('path');
const C = require('../renderer/commands.js');
const root = path.join(__dirname, '..'), read = f => fs.readFileSync(path.join(root, f), 'utf8');
const inv = JSON.parse(read('docs/ux-inventory.json'));
const rows = Object.values(inv).filter(Array.isArray).flat().filter(r => r.scope === 'dash');
const byId = new Map(rows.map(r => [r.id, r])), bad = [];
for (const c of C.DEFAULTS) {
  if (![1, 2, 3].includes(c.tier)) bad.push(c.id + ': tầng lạ');
  if (c.danger && c.tier === 1) bad.push(c.id + ': nguy hiểm ở Tầng 1');
  const r = c.el && byId.get(c.el);
  if (r && r.tier && r.tier !== c.tier) bad.push(`${c.id}: sổ lệnh tầng ${c.tier} ≠ bảng tầng ${r.tier}`);
}
assert.deepStrictEqual(bad, []);
for (const id of ['chat', 'support']) {
  const c = C.DEFAULTS.find(x => x.id === id);
  assert.strictEqual(c.tier, 2, id); assert.ok(!c.modes.includes('KARAOKE'), id);
}
const doc = read('HUONG_DAN_WINDOWS.md');
for (const s of ['U19.3', 'U19.4', 'Chat', 'Hỗ trợ']) assert.ok(doc.includes(s), 'tài liệu thiếu ' + s);
console.log(`u19-doc-test: OK (${C.DEFAULTS.length} lệnh)`);
